"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createAuthClient, requireTeacher } from "@/lib/auth/server";
import { toAiCurriculum } from "@/lib/curriculum/graph";
import { evidenceOnlyOutcomes, validateModelAnalysis, type ValidatedQuestionOutcome } from "@/lib/pedagogy/analysis";
import {
  analyzePedagogicalEvidence,
  pedagogicalAiConfigured,
  pedagogicalAiModel,
} from "@/lib/pedagogy/openai";
import { ModelCallError, pedagogicalAiHourlyLimit, pedagogicalReasoningEffort, type ModelUsage } from "@/lib/pedagogy/openai-client";
import { classifyProviderFailure, providerFailureLog, providerFailureMessage } from "@/lib/pedagogy/provider-errors";
import { buildAnalysisPersistence } from "@/lib/pedagogy/pipeline";
import { engineSigningKey, signEngineEnvelope, type EngineEnvelope } from "@/lib/pedagogy/engine-signature";
import { isSchemaOutdated, SCHEMA_OUTDATED_MESSAGE, SchemaOutdatedError } from "@/lib/supabase-errors";
import { pickNextEvidenceSet } from "@/lib/pedagogy/queue";
import type { AnalysisFailureCode } from "@/lib/pedagogy/batch";
import { classPedagogyInput } from "@/lib/pedagogy/class-insights-server";
import { classInsights, type ClassPedagogyInsights } from "@/lib/pedagogy/insights";
import {
  AccessError,
  assessmentAccess,
  questionOutcomeViews,
  assessmentReview,
  catalogueErrorsByCode,
  currentRuns,
  curriculumGraph,
  ensureOk,
  evidenceRows,
  notionOptions,
  relatedCodesFor,
  runStatus,
  studentMathContext,
  studentPedagogy,
  teacherWorkQueue,
  toNumber,
  UUID_RE,
  type SupabaseClient,
} from "@/lib/pedagogy/server";
import type {
  AssessmentDefinitionDraft,
  AssessmentDefinitionView,
  PedagogicalRecommendationView,
  PedagogicalSnapshot,
  ResponseOverviewRow,
  StudentEvidenceView,
  StudentResponseDraft,
  TeacherWorkQueue,
} from "@/lib/pedagogy/types";

type Failure = { ok: false; error: string };

const GENERIC_ERROR = "L’opération n’a pas pu aboutir. Réessayez ; si le problème persiste, rechargez la page.";

function failure(error: unknown, fallback = GENERIC_ERROR): Failure {
  if (error instanceof AccessError) return { ok: false, error: error.message };
  console.error("FOCUS pedagogy action failed", error instanceof Error ? error.message : error);
  return { ok: false, error: error instanceof SchemaOutdatedError ? SCHEMA_OUTDATED_MESSAGE : fallback };
}

type UsageOutcome =
  | "errors_found"
  | "no_error_observed"
  | "insufficient_evidence"
  | "reused"
  | "model_error"
  | "timeout"
  | "invalid_output"
  | "persistence_error";

/**
 * One usage row and one log line per analysis request: model, latency,
 * tokens, outcome. No student identifier or content. Recording never
 * changes the analysis result.
 */
async function recordUsage(
  supabase: SupabaseClient,
  event: {
    assessmentId: string;
    runId: string | null;
    model: string;
    outcome: UsageOutcome;
    modelCalled: boolean;
    latencyMs?: number | null;
    usage?: ModelUsage | null;
    rejectedCandidates?: number;
  },
) {
  const reasoningEffort = event.modelCalled ? pedagogicalReasoningEffort() : null;
  const line = {
    event: "focus.ai_usage",
    model: event.model,
    reasoningEffort,
    outcome: event.outcome,
    reused: event.outcome === "reused",
    modelCalled: event.modelCalled,
    latencyMs: event.latencyMs ?? null,
    inputTokens: event.usage?.inputTokens ?? null,
    outputTokens: event.usage?.outputTokens ?? null,
    reasoningTokens: event.usage?.reasoningTokens ?? null,
    totalTokens: event.usage?.totalTokens ?? null,
    rejectedCandidates: event.rejectedCandidates ?? 0,
  };
  console.info(JSON.stringify(line));
  const { error } = await supabase.rpc("focus_record_ai_usage", {
    p_assessment_id: event.assessmentId,
    p_analysis_run_id: event.runId,
    p_model: event.model,
    p_reasoning_effort: reasoningEffort,
    p_outcome: event.outcome,
    p_model_called: event.modelCalled,
    p_latency_ms: event.latencyMs == null ? null : Math.min(Math.round(event.latencyMs), 600_000),
    p_input_tokens: line.inputTokens,
    p_output_tokens: line.outputTokens,
    p_reasoning_tokens: line.reasoningTokens,
    p_total_tokens: line.totalTokens,
    p_rejected_candidates: Math.min(line.rejectedCandidates, 100),
  });
  if (error) console.error("FOCUS AI usage not recorded", { code: error.code });
}

async function session() {
  const teacher = await requireTeacher();
  const supabase = await createAuthClient();
  if (!supabase) throw new AccessError("Le service de données n’est pas configuré.");
  return { teacher, supabase };
}

/** What is waiting for the teacher across their mathematics assessments. */
export async function loadTeacherWorkQueue(): Promise<{ ok: true; queue: TeacherWorkQueue } | Failure> {
  try {
    const { supabase } = await session();
    return { ok: true, queue: { assessments: await teacherWorkQueue(supabase), aiConfigured: pedagogicalAiConfigured() } };
  } catch (error) {
    return failure(error, "Impossible de charger les copies à traiter.");
  }
}

// ---------------------------------------------------------------------------
// Assessment definition: subject, questions, correction, rubric, notions
// ---------------------------------------------------------------------------

export async function loadAssessmentDefinition(
  assessmentId: string,
): Promise<{ ok: true; definition: AssessmentDefinitionView } | Failure> {
  try {
    const { teacher, supabase } = await session();
    const access = await assessmentAccess(supabase, teacher.id, assessmentId);
    const { materials, questions, responses, tags } = await evidenceRows(supabase, [assessmentId]);
    const graph = await curriculumGraph(supabase, access.classLevel);
    const answersByQuestion: Record<string, number> = {};
    for (const response of responses)
      if (response.response_text.trim() || response.awarded_points !== null)
        answersByQuestion[response.question_id] = (answersByQuestion[response.question_id] ?? 0) + 1;
    return {
      ok: true,
      definition: {
        assessmentId,
        editable: access.editable,
        contextText: materials[0]?.context_text ?? "",
        instructionsText: materials[0]?.instructions_text ?? "",
        questions: questions.map((question) => ({
          id: question.id,
          prompt: question.prompt,
          correctionText: question.correction_text,
          rubricText: question.rubric?.text ?? "",
          maxPoints: question.max_points === null ? "" : String(Number(question.max_points)),
          nodeCodes: tags.filter((tag) => tag.question_id === question.id).map((tag) => tag.code).sort(),
        })),
        notions: access.isMath ? notionOptions(graph) : [],
        answersByQuestion,
      },
    };
  } catch (error) {
    return failure(error, "Impossible de charger le sujet et le corrigé.");
  }
}

function invalidDefinition(input: AssessmentDefinitionDraft): string | null {
  if (!input || !UUID_RE.test(input.assessmentId)) return "Évaluation invalide.";
  if ((input.contextText ?? "").length > 12_000 || (input.instructionsText ?? "").length > 12_000)
    return "Le sujet ou les consignes dépassent 12 000 caractères.";
  if (!Array.isArray(input.questions) || input.questions.length > 40) return "40 questions au maximum.";
  const ids = new Set<string>();
  for (const [index, question] of input.questions.entries()) {
    const label = `Question ${index + 1}`;
    if (!question || !UUID_RE.test(question.id) || ids.has(question.id)) return `${label} : identifiant invalide.`;
    ids.add(question.id);
    if (!question.prompt?.trim()) return `${label} : l’énoncé est obligatoire.`;
    if (!question.correctionText?.trim()) return `${label} : le corrigé attendu est obligatoire.`;
    if (question.prompt.length > 12_000 || question.correctionText.length > 12_000) return `${label} : texte trop long.`;
    if ((question.rubricText ?? "").length > 8_000) return `${label} : barème trop long.`;
    const max = question.maxPoints?.trim().replace(",", ".");
    if (max && !(/^\d+(\.\d{1,2})?$/.test(max) && Number(max) > 0 && Number(max) <= 1000))
      return `${label} : les points maximum doivent être un nombre positif (1000 au plus).`;
    if (!Array.isArray(question.nodeCodes) || question.nodeCodes.length > 6 || question.nodeCodes.some((code) => typeof code !== "string"))
      return `${label} : 6 notions au plus.`;
  }
  return null;
}

export async function saveAssessmentDefinition(
  input: AssessmentDefinitionDraft,
  options: { confirmResponseDeletion?: boolean } = {},
): Promise<
  | { ok: true; changed: boolean; supersededAnalyses: number; deletedAnswers: number }
  | (Failure & { needsConfirmation?: number })
> {
  const invalid = invalidDefinition(input);
  if (invalid) return { ok: false, error: invalid };
  try {
    const { supabase } = await session();
    const { data, error } = await supabase.rpc("focus_save_assessment_questions", {
      p_assessment_id: input.assessmentId,
      p_context_text: input.contextText ?? "",
      p_instructions_text: input.instructionsText ?? "",
      p_questions: input.questions.map((question) => ({
        id: question.id,
        prompt: question.prompt.trim(),
        correctionText: question.correctionText.trim(),
        rubricText: (question.rubricText ?? "").trim(),
        maxPoints: question.maxPoints?.trim().replace(",", ".") ?? "",
        nodeCodes: question.nodeCodes,
      })),
      p_confirm_response_deletion: options.confirmResponseDeletion === true,
    });
    if (error) {
      const deleted = error.message.match(/deletes (\d+) student answers/);
      if (error.code === "55000" && deleted)
        return {
          ok: false,
          needsConfirmation: Number(deleted[1]),
          error:
            Number(deleted[1]) > 1
              ? `Supprimer ces questions effacera ${deleted[1]} réponses d’élèves déjà saisies.`
              : `Supprimer ces questions effacera ${deleted[1]} réponse d’élève déjà saisie.`,
        };
      console.error("FOCUS assessment definition save failed", { code: error.code, message: error.message });
      return {
        ok: false,
        error: isSchemaOutdated(error)
          ? SCHEMA_OUTDATED_MESSAGE
          : error.code === "42501"
            ? "Vous n’avez pas les droits nécessaires pour modifier cette évaluation."
            : error.code === "23514"
              ? "Des points déjà attribués dépassent le nouveau maximum d’une question. Ajustez d’abord les points des élèves."
              : "Enregistrement impossible. Vérifiez les questions et réessayez.",
      };
    }
    const result = data as { changed: boolean; supersededAnalyses: number; deletedAnswers: number };
    revalidatePath(`/app/evaluations/${input.assessmentId}`);
    return { ok: true, ...result };
  } catch (error) {
    return failure(error);
  }
}

// ---------------------------------------------------------------------------
// One student's evidence
// ---------------------------------------------------------------------------

async function analysisStateFor(supabase: SupabaseClient, assessmentId: string, studentId: string, questionCount: number, answered: number) {
  const runs = await currentRuns(supabase, [assessmentId], studentId);
  const run = runs[0];
  let active = 0;
  if (run?.status === "completed") {
    const count = await supabase
      .from("pedagogical_recommendations")
      .select("id", { count: "exact", head: true })
      .eq("analysis_run_id", run.id)
      .is("superseded_at", null);
    ensureOk(count.error, "Recommandations");
    active = count.count ?? 0;
  }
  return { run, status: runStatus(run, active), questionCount, answered };
}

export async function loadStudentEvidence(
  assessmentId: string,
  studentId: string,
): Promise<{ ok: true; evidence: StudentEvidenceView } | Failure> {
  try {
    const { teacher, supabase } = await session();
    if (!UUID_RE.test(studentId)) throw new AccessError("Élève invalide.");
    const access = await assessmentAccess(supabase, teacher.id, assessmentId);
    const enrolled = await supabase
      .from("student_enrollments")
      .select("student_id")
      .eq("student_id", studentId)
      .eq("class_id", access.assessment.class_id)
      .limit(1);
    ensureOk(enrolled.error, "Inscription élève");
    if (!(enrolled.data ?? []).length) throw new AccessError("Cet élève n’est pas inscrit dans la classe de l’évaluation.");
    const { questions, responses } = await evidenceRows(supabase, [assessmentId], studentId);
    const byQuestion = new Map(responses.map((row) => [row.question_id, row]));
    const answered = responses.filter((row) => row.response_text.trim()).length;
    const state = await analysisStateFor(supabase, assessmentId, studentId, questions.length, answered);
    return {
      ok: true,
      evidence: {
        assessmentId,
        studentId,
        editable: access.editable,
        questions: questions.map((question) => ({
          id: question.id,
          position: question.position,
          prompt: question.prompt,
          correctionText: question.correction_text,
          maxPoints: toNumber(question.max_points),
        })),
        responses: questions.map((question) => {
          const row = byQuestion.get(question.id);
          return {
            questionId: question.id,
            responseText: row?.response_text ?? "",
            awardedPoints: row?.awarded_points === null || row?.awarded_points === undefined ? "" : String(Number(row.awarded_points)),
            teacherAnnotation: row?.teacher_annotation ?? "",
            ...(row ? { source: row.source ?? "manual", legibility: row.legibility ?? null, transcriptionVerified: row.transcription_verified !== false } : {}),
          };
        }),
        analysis: {
          assessmentId,
          title: access.assessment.title,
          date: access.assessment.date,
          questionCount: questions.length,
          answeredCount: answered,
          status: state.status,
          reason: state.run?.failure_reason ?? null,
          analyzedAt: state.run?.created_at ?? null,
          needsAnalysis: answered > 0 && !state.run,
          questionOutcomes: questionOutcomeViews(state.run, questions),
        },
      },
    };
  } catch (error) {
    return failure(error, "Impossible de charger la copie de cet élève.");
  }
}

export async function saveStudentEvidence(
  assessmentId: string,
  studentId: string,
  responses: StudentResponseDraft[],
): Promise<{ ok: true; changed: boolean; supersededAnalyses: number } | Failure> {
  if (!UUID_RE.test(assessmentId) || !UUID_RE.test(studentId) || !Array.isArray(responses) || responses.length > 40)
    return { ok: false, error: "Les données saisies sont invalides." };
  for (const [index, response] of responses.entries()) {
    const label = `Question ${index + 1}`;
    if (!response || !UUID_RE.test(response.questionId)) return { ok: false, error: `${label} : question invalide.` };
    if ((response.responseText ?? "").length > 20_000) return { ok: false, error: `${label} : réponse trop longue (20 000 caractères au plus).` };
    if ((response.teacherAnnotation ?? "").length > 5_000) return { ok: false, error: `${label} : annotation trop longue (5 000 caractères au plus).` };
    const points = (response.awardedPoints ?? "").trim().replace(",", ".");
    if (points && !/^\d+(\.\d{1,2})?$/.test(points)) return { ok: false, error: `${label} : points invalides.` };
  }
  try {
    const { supabase } = await session();
    const { data, error } = await supabase.rpc("focus_save_student_responses", {
      p_assessment_id: assessmentId,
      p_student_id: studentId,
      p_responses: responses.map((response) => ({
        questionId: response.questionId,
        responseText: (response.responseText ?? "").trim(),
        awardedPoints: (response.awardedPoints ?? "").trim().replace(",", "."),
        teacherAnnotation: (response.teacherAnnotation ?? "").trim(),
      })),
    });
    if (error) {
      console.error("FOCUS student evidence save failed", { code: error.code, message: error.message });
      return {
        ok: false,
        error: isSchemaOutdated(error)
          ? SCHEMA_OUTDATED_MESSAGE
          : error.code === "42501"
            ? "Vous n’avez pas les droits nécessaires pour modifier cette copie."
            : /points/.test(error.message)
              ? "Des points dépassent le maximum de la question."
              : "Enregistrement impossible. Vérifiez les réponses et réessayez.",
      };
    }
    revalidatePath(`/app/evaluations/${assessmentId}`);
    revalidatePath(`/app/eleves/${studentId}`);
    return { ok: true, ...(data as { changed: boolean; supersededAnalyses: number }) };
  } catch (error) {
    return failure(error);
  }
}

/**
 * The teacher confirms that the automatic reading of a scanned copy is right
 * as it is ([illisible] passages stay unread). The analysis of that copy is
 * replaced, since the evidence it rests on changed status.
 */
export async function verifyScannedTranscription(
  assessmentId: string,
  studentId: string,
): Promise<{ ok: true; verified: number } | Failure> {
  if (!UUID_RE.test(assessmentId) || !UUID_RE.test(studentId)) return { ok: false, error: "Copie invalide." };
  try {
    const { supabase } = await session();
    const { data, error } = await supabase.rpc("focus_verify_transcription", { p_assessment_id: assessmentId, p_student_id: studentId });
    if (error) {
      console.error("FOCUS transcription verification failed", { code: error.code });
      return {
        ok: false,
        error: isSchemaOutdated(error)
          ? SCHEMA_OUTDATED_MESSAGE
          : error.code === "42501"
            ? "Vous n’avez pas les droits nécessaires pour modifier cette copie."
            : "La vérification n’a pas pu être enregistrée.",
      };
    }
    revalidatePath(`/app/evaluations/${assessmentId}`);
    revalidatePath(`/app/eleves/${studentId}`);
    return { ok: true, verified: Number(data ?? 0) };
  } catch (error) {
    return failure(error);
  }
}

export async function loadResponseOverview(
  assessmentId: string,
): Promise<
  | { ok: true; rows: ResponseOverviewRow[]; questionCount: number; analysisAvailable: boolean; analysisUnavailableReason: string | null }
  | Failure
> {
  try {
    const { teacher, supabase } = await session();
    const access = await assessmentAccess(supabase, teacher.id, assessmentId);
    // The pedagogical AI V1 analyses mathematics copies only, and its output
    // belongs to the teachers of the subject (also enforced by RLS).
    const analysisAvailable = access.isMath && access.teachesSubject;
    const none = Promise.resolve({ data: [] as unknown[], error: null });
    const [{ questions, responses }, runs, pending] = await Promise.all([
      evidenceRows(supabase, [assessmentId]),
      analysisAvailable ? currentRuns(supabase, [assessmentId]) : Promise.resolve([]),
      analysisAvailable
        ? supabase
            .from("pedagogical_recommendations")
            .select("student_id,analysis_run_id")
            .eq("assessment_id", assessmentId)
            .is("superseded_at", null)
            .is("teacher_decision", null)
        : none,
    ]);
    ensureOk(pending.error, "Recommandations");
    const allActive = analysisAvailable
      ? await supabase
          .from("pedagogical_recommendations")
          .select("analysis_run_id")
          .eq("assessment_id", assessmentId)
          .is("superseded_at", null)
      : await none;
    ensureOk(allActive.error, "Recommandations");
    const activeByRun = new Map<string, number>();
    for (const row of (allActive.data ?? []) as Array<{ analysis_run_id: string }>)
      activeByRun.set(row.analysis_run_id, (activeByRun.get(row.analysis_run_id) ?? 0) + 1);
    const students = new Map<string, ResponseOverviewRow>();
    const row = (studentId: string) => {
      const existing = students.get(studentId) ?? { studentId, answeredCount: 0, analysisStatus: null, needsAnalysis: false, pendingRecommendations: 0 };
      students.set(studentId, existing);
      return existing;
    };
    for (const response of responses) if (response.response_text.trim()) row(response.student_id).answeredCount++;
    const seenRun = new Set<string>();
    for (const run of runs) {
      // A failed run analysed nothing: the copy still needs an analysis.
      if (run.status === "failed" || seenRun.has(run.student_id)) continue;
      seenRun.add(run.student_id);
      row(run.student_id).analysisStatus = runStatus(run, activeByRun.get(run.id) ?? 0);
    }
    for (const item of (pending.data ?? []) as Array<{ student_id: string }>) row(item.student_id).pendingRecommendations++;
    for (const value of students.values())
      value.needsAnalysis = analysisAvailable && value.answeredCount > 0 && !seenRun.has(value.studentId);
    return {
      ok: true,
      rows: [...students.values()],
      questionCount: questions.length,
      analysisAvailable,
      analysisUnavailableReason: analysisAvailable
        ? null
        : !access.isMath
          ? "L’analyse pédagogique automatique porte pour l’instant sur les copies de mathématiques : ces copies restent enregistrées pour votre suivi."
          : "L’analyse des copies et ses hypothèses sont réservées aux professeurs de cette matière dans la classe.",
    };
  } catch (error) {
    return failure(error, "Impossible de charger l’état des copies.");
  }
}

/** The current hypotheses and decisions of one assessment, every student. */
export async function loadAssessmentReview(
  assessmentId: string,
): Promise<{ ok: true; items: Array<{ studentId: string; recommendation: PedagogicalRecommendationView }> } | Failure> {
  try {
    const { teacher, supabase } = await session();
    const access = await assessmentAccess(supabase, teacher.id, assessmentId);
    // AI output belongs to the teachers of the subject (also enforced by RLS).
    if (!access.isMath || !access.teachesSubject) return { ok: true, items: [] };
    return { ok: true, items: await assessmentReview(supabase, access) };
  } catch (error) {
    return failure(error, "Impossible de charger les hypothèses de cette évaluation.");
  }
}

// ---------------------------------------------------------------------------
// Analysis
// ---------------------------------------------------------------------------

export async function loadPedagogicalSnapshot(
  studentId: string,
): Promise<{ ok: true; snapshot: PedagogicalSnapshot } | Failure> {
  try {
    const { teacher, supabase } = await session();
    const context = await studentMathContext(supabase, teacher.id, studentId);
    const pedagogy = await studentPedagogy(supabase, context, studentId);
    return { ok: true, snapshot: { ...pedagogy, aiConfigured: pedagogicalAiConfigured() } };
  } catch (error) {
    return failure(error, "Impossible de charger le suivi pédagogique de cet élève.");
  }
}

/**
 * Decision support for one class: shared confirmed difficulties, proposed
 * needs-based groups, follow-up after confirmation and notions to reassess.
 * Read-only; computed from the teacher's own decisions on analysed copies.
 */
export async function loadClassPedagogy(
  classId: string,
): Promise<{ ok: true; insights: ClassPedagogyInsights } | Failure> {
  try {
    const { teacher, supabase } = await session();
    const input = await classPedagogyInput(supabase, teacher.id, classId);
    return { ok: true, insights: classInsights(input) };
  } catch (error) {
    return failure(error, "Impossible de charger le pilotage pédagogique de cette classe.");
  }
}

type AnalysisOutcome =
  | {
      ok: true;
      assessmentId: string;
      assessmentTitle: string;
      recommendationCount: number;
      reused: boolean;
      analysisStatus: "errors_found" | "no_error_observed" | "insufficient_evidence";
      insufficientReason: string;
      rejectedCandidates: number;
    }
  | (Failure & { code?: AnalysisFailureCode });

export async function generatePedagogicalAnalysis(studentId: string, assessmentId?: string): Promise<AnalysisOutcome> {
  let teacherId: string;
  let supabase: SupabaseClient;
  let context: Awaited<ReturnType<typeof studentMathContext>>;
  try {
    const current = await session();
    teacherId = current.teacher.id;
    supabase = current.supabase;
    context = await studentMathContext(supabase, teacherId, studentId);
  } catch (error) {
    // Not this teacher's student, or no mathematics: no other copy will do better.
    return error instanceof AccessError ? { ...failure(error), code: "not_available" } : failure(error, "Analyse impossible.");
  }
  if (assessmentId !== undefined && !context.assessments.some((assessment) => assessment.id === assessmentId))
    return {
      ok: false,
      code: "not_available",
      error: "Cette évaluation n’est pas une évaluation de mathématiques de la classe de l’élève.",
    };

  try {
    const candidates = assessmentId ? context.assessments.filter((assessment) => assessment.id === assessmentId) : context.assessments;
    // Read BEFORE the evidence: if the copy, the subject or the notions change
    // after this point, the database refuses to record the analysis.
    const versions = await supabase.rpc("focus_analysis_evidence_versions", {
      p_student_id: studentId,
      p_assessment_ids: candidates.map((a) => a.id),
    });
    ensureOk(versions.error, "Version des preuves");
    const evidenceVersionOf = new Map(
      ((versions.data ?? []) as Array<{ assessment_id: string; evidence_version: string }>).map((row) => [row.assessment_id, row.evidence_version]),
    );
    const { materials, questions, responses, tags } = await evidenceRows(supabase, candidates.map((a) => a.id), studentId);
    const graph = await curriculumGraph(supabase, context.classLevel);
    const catalogue = await catalogueErrorsByCode(supabase, graph);
    const aiCurriculum = toAiCurriculum(graph.summaries, catalogue);
    const catalogueCodes = new Map([...catalogue].map(([code, entries]) => [code, new Set(entries.map((entry) => entry.code))]));
    const model = pedagogicalAiModel();
    const materialByAssessment = new Map(materials.map((material) => [material.assessment_id, material]));
    const responsesByQuestion = new Map(responses.map((response) => [response.question_id, response]));
    const tagsByQuestion = new Map<string, string[]>();
    for (const tag of tags) tagsByQuestion.set(tag.question_id, [...(tagsByQuestion.get(tag.question_id) ?? []), tag.code].sort());
    const runs = await currentRuns(supabase, candidates.map((a) => a.id), studentId);

    const prepared = candidates.flatMap((assessment) => {
      const assessmentQuestions = questions
        .filter((question) => question.assessment_id === assessment.id)
        .sort((a, b) => a.position - b.position);
      if (!assessmentQuestions.length) return [];
      const material = materialByAssessment.get(assessment.id);
      const aiInput = {
        // Only evidence the version check covers reaches the model: the
        // title is not evidence (renaming does not supersede an analysis).
        assessment: {
          id: assessment.id,
          contextText: material?.context_text ?? null,
          instructionsText: material?.instructions_text ?? null,
        },
        questions: assessmentQuestions.map((question) => {
          const response = responsesByQuestion.get(question.id);
          return {
            assessmentId: assessment.id,
            questionId: question.id,
            prompt: question.prompt,
            correctionText: question.correction_text,
            rubricText: question.rubric?.text ?? "",
            maxPoints: toNumber(question.max_points),
            responseText: response?.response_text ?? "",
            awardedPoints: toNumber(response?.awarded_points),
            teacherAnnotation: response?.teacher_annotation ?? null,
            assessedNotions: tagsByQuestion.get(question.id) ?? [],
            // Where the answer comes from and how reliably it was read: the
            // model must not build on a machine reading as on typed text.
            transcription: response
              ? { source: response.source ?? "manual", verified: response.transcription_verified !== false, legibility: response.legibility ?? null }
              : { source: "manual", verified: true, legibility: null },
          };
        }),
        curriculum: aiCurriculum,
      };
      const inputHash = createHash("sha256").update(JSON.stringify({ model, aiInput })).digest("hex");
      const run = runs.find((item) => item.assessment_id === assessment.id);
      const existing = run && run.status !== "failed" ? { run, sameInput: false } : null;
      return [{ assessment, aiInput, inputHash, existing }];
    });

    if (!prepared.length)
      return { ok: false, error: "Ajoutez d’abord le sujet, le corrigé et au moins une réponse de l’élève à une évaluation." };

    // Newest evidence set without a current analysis first; once all are
    // analysed, re-running reuses the current result.
    const target = pickNextEvidenceSet(prepared);
    if (!target) return { ok: false, error: "Aucune évaluation ne contient de preuves exploitables." };
    const { assessment, aiInput, inputHash } = target;

    const existing = await supabase
      .from("ai_analysis_runs")
      .select("id,status,failure_reason")
      .eq("teacher_id", teacherId)
      .eq("student_id", studentId)
      .eq("assessment_id", assessment.id)
      .eq("input_hash", inputHash)
      .in("status", ["completed", "no_evidence"])
      .is("superseded_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    ensureOk(existing.error, "Historique d’analyse");
    if (existing.data) {
      // Same evidence, same model: the current result stands, including the
      // teacher's decisions on it (a dismissed recommendation stays dismissed).
      const run = existing.data as { id: string; status: "completed" | "no_evidence"; failure_reason: string | null };
      const count = await supabase
        .from("pedagogical_recommendations")
        .select("id", { count: "exact", head: true })
        .eq("analysis_run_id", run.id)
        .is("superseded_at", null);
      ensureOk(count.error, "Recommandations réutilisées");
      await recordUsage(supabase, { assessmentId: assessment.id, runId: run.id, model, outcome: "reused", modelCalled: false });
      return {
        ok: true,
        assessmentId: assessment.id,
        assessmentTitle: assessment.title,
        recommendationCount: count.count ?? 0,
        reused: true,
        analysisStatus: run.status === "no_evidence" ? "insufficient_evidence" : (count.count ?? 0) > 0 ? "errors_found" : "no_error_observed",
        insufficientReason: run.failure_reason ?? "",
        rejectedCandidates: 0,
      };
    }

    // Everything recorded from here on is signed by this server for the
    // evidence version read above (see lib/pedagogy/engine-signature.ts).
    const signingKey = engineSigningKey();
    if (!signingKey)
      return {
        ok: false,
        code: "ai_not_configured",
        error: "Le moteur d’analyse n’est pas configuré sur ce serveur (clé de signature absente). Aucune analyse n’a été enregistrée.",
      };
    const evidenceVersion = evidenceVersionOf.get(assessment.id);
    if (!evidenceVersion) throw new AccessError("Cette copie n’est pas analysable depuis ce compte.");
    const envelopeBase = {
      teacherId,
      schoolId: context.schoolId,
      studentId,
      assessmentId: assessment.id,
      inputHash,
      evidenceVersion,
    };
    const record = async (envelope: EngineEnvelope) => {
      const { data, error } = await supabase.rpc("focus_record_engine_analysis", signEngineEnvelope(envelope, signingKey));
      if (!error) return { ok: true as const, runId: typeof data === "string" ? data : null };
      console.error("FOCUS analysis not recorded", { code: error.code, message: error.message });
      return { ok: false as const, failure: recordFailure(error) };
    };
    const persistNoEvidence = async (reason: string, usedModel: string, questionOutcomes: ValidatedQuestionOutcome[]) => {
      const recorded = await record({ ...envelopeBase, kind: "no_evidence", model: usedModel, reason, questionOutcomes });
      if (!recorded.ok) throw new RecordRefused(recorded.failure);
      return recorded.runId;
    };

    const validationInput = aiInput.questions.map((question) => ({
      assessmentId: assessment.id,
      questionId: question.questionId,
      responseText: question.responseText,
      correctionText: question.correctionText,
      maxPoints: question.maxPoints,
      awardedPoints: question.awardedPoints,
      assessedCodes: question.assessedNotions,
      legibility: question.transcription.legibility,
    }));
    const decidedByEvidence = evidenceOnlyOutcomes(validationInput);
    if (decidedByEvidence) {
      // Nothing written, illegible or absent from the image for every
      // question: the model is not called at all.
      const reason = aiInput.questions.some((question) => question.responseText.trim())
        ? "Passages manuscrits insuffisamment lisibles pour conclure : aucune réponse exploitable."
        : "Aucune réponse exploitable de l’élève n’est enregistrée pour cette évaluation.";
      const runId = await persistNoEvidence(reason, model, decidedByEvidence);
      await recordUsage(supabase, { assessmentId: assessment.id, runId, model, outcome: "insufficient_evidence", modelCalled: false });
      revalidatePath(`/app/eleves/${studentId}`);
      return {
        ok: true,
        assessmentId: assessment.id,
        assessmentTitle: assessment.title,
        recommendationCount: 0,
        reused: false,
        analysisStatus: "insufficient_evidence",
        insufficientReason: reason,
        rejectedCandidates: 0,
      };
    }

    const limit = pedagogicalAiHourlyLimit();
    // Every model call counts, including failed ones; reuses do not.
    const recent = await supabase
      .from("ai_usage_events")
      .select("id", { count: "exact", head: true })
      .eq("teacher_id", teacherId)
      .eq("model_called", true)
      .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
    ensureOk(recent.error, "Analyses récentes");
    if ((recent.count ?? 0) >= limit)
      return {
        ok: false,
        code: "rate_limited",
        error: `Limite de ${limit} analyses par heure atteinte. Vos copies sont enregistrées ; relancez l’analyse un peu plus tard.`,
      };

    let modelResult: Awaited<ReturnType<typeof analyzePedagogicalEvidence>>;
    try {
      modelResult = await analyzePedagogicalEvidence(aiInput);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "OPENAI_API_KEY_MISSING")
        return {
          ok: false,
          code: "ai_not_configured",
          error: "L’IA n’est pas encore configurée sur ce serveur (clé d’API absente). Aucune analyse n’a été enregistrée.",
        };
      const providerCode = error instanceof ModelCallError ? error.providerCode : null;
      // Credit, configuration, provider or unusable answer: never confused,
      // logged as one JSON line without any student data.
      const failure = classifyProviderFailure(message, providerCode);
      console.error(
        providerFailureLog("analysis", failure, {
          code: message,
          providerCode,
          model,
          attempts: error instanceof ModelCallError ? error.attempts : null,
          latencyMs: error instanceof ModelCallError ? error.latencyMs : null,
        }),
      );
      await recordUsage(supabase, {
        assessmentId: assessment.id,
        runId: null,
        model,
        outcome: message === "OPENAI_TIMEOUT" ? "timeout" : /INVALID_OUTPUT|EMPTY_OUTPUT/.test(message) ? "invalid_output" : "model_error",
        modelCalled: true,
        latencyMs: error instanceof ModelCallError ? error.latencyMs : null,
      });
      const code =
        failure.kind === "quota_exhausted"
          ? "quota_exhausted"
          : failure.kind === "rate_limited"
            ? "provider_busy"
            : failure.family === "configuration"
              ? "ai_misconfigured"
              : undefined;
      return { ok: false, ...(code ? { code } : {}), error: providerFailureMessage(failure, "analysis") } as const;
    }

    // Only notions of the class's programme may carry a recommendation;
    // prior-level prerequisites are context for the model, not targets.
    const validated = validateModelAnalysis(
      modelResult.analysis,
      validationInput,
      graph.mappableNotionIdsByCode,
      { relatedCodes: relatedCodesFor(graph), catalogueCodes },
    );
    if (validated.rejected.length)
      console.warn("FOCUS model candidates rejected", validated.rejected.map((item) => item.reason));

    const called = { model: modelResult.model, modelCalled: true, latencyMs: modelResult.latencyMs, usage: modelResult.usage, rejectedCandidates: validated.rejected.length };
    if (validated.status === "insufficient_evidence") {
      const runId = await persistNoEvidence(validated.insufficientReason, modelResult.model, validated.questionOutcomes);
      await recordUsage(supabase, { assessmentId: assessment.id, runId, outcome: "insufficient_evidence", ...called });
      revalidatePath(`/app/eleves/${studentId}`);
      return {
        ok: true,
        assessmentId: assessment.id,
        assessmentTitle: assessment.title,
        recommendationCount: 0,
        reused: false,
        analysisStatus: "insufficient_evidence",
        insufficientReason: validated.insufficientReason,
        rejectedCandidates: validated.rejected.length,
      };
    }

    // Confidence is recomputed by the database from the evidence history.
    const payload = buildAnalysisPersistence({
      validated: validated.errors,
      responseIdByQuestion: new Map(responses.map((response) => [response.question_id, response.id])),
      priorErrors: [],
    });
    const recorded = await record({
      ...envelopeBase,
      kind: "analysis",
      model: modelResult.model,
      errors: payload.errors,
      recommendations: payload.recommendations,
      questionOutcomes: validated.questionOutcomes,
    });
    if (!recorded.ok) {
      await recordUsage(supabase, { assessmentId: assessment.id, runId: null, outcome: "persistence_error", ...called });
      return recorded.failure;
    }
    await recordUsage(supabase, {
      assessmentId: assessment.id,
      runId: recorded.runId,
      outcome: payload.recommendations.length > 0 ? "errors_found" : "no_error_observed",
      ...called,
    });
    revalidatePath(`/app/eleves/${studentId}`);
    revalidatePath(`/app/evaluations/${assessment.id}`);
    return {
      ok: true,
      assessmentId: assessment.id,
      assessmentTitle: assessment.title,
      recommendationCount: payload.recommendations.length,
      reused: false,
      analysisStatus: payload.recommendations.length > 0 ? "errors_found" : "no_error_observed",
      insufficientReason: "",
      rejectedCandidates: validated.rejected.length,
    };
  } catch (error) {
    if (error instanceof RecordRefused) return error.failure;
    return failure(error, "L’analyse n’a pas pu être préparée. Aucune recommandation n’a été enregistrée.");
  }
}

class RecordRefused extends Error {
  constructor(readonly failure: { ok: false; error: string; code?: AnalysisFailureCode }) {
    super("analysis not recorded");
  }
}

/** Why public.focus_record_engine_analysis refused, in the teacher's terms. */
function recordFailure(error: { code?: string; message?: string }): { ok: false; error: string; code?: AnalysisFailureCode } {
  const message = error.message ?? "";
  if (error.code === "40001")
    return {
      ok: false,
      error: "La copie, le sujet ou le corrigé a changé pendant l’analyse : rien n’a été enregistré. Relancez l’analyse de cette copie.",
    };
  if (error.code === "55000" && /engine key/.test(message))
    return {
      ok: false,
      code: "ai_not_configured",
      error: "Le moteur d’analyse n’est pas configuré dans la base (clé de signature absente). Aucune analyse n’a été enregistrée.",
    };
  if (error.code === "42501" && /not signed/.test(message))
    return {
      ok: false,
      code: "ai_not_configured",
      error: "La clé de signature de ce serveur ne correspond pas à celle de la base. Aucune analyse n’a été enregistrée.",
    };
  if (error.code === "42501" && /expired/.test(message))
    return {
      ok: false,
      error: "L’analyse a dépassé son délai d’enregistrement (ou l’horloge du serveur est décalée) : rien n’a été enregistré. Relancez l’analyse.",
    };
  if (isSchemaOutdated(error)) return { ok: false, error: SCHEMA_OUTDATED_MESSAGE };
  return { ok: false, error: "L’analyse a été produite mais n’a pas pu être enregistrée de façon sûre. Aucune recommandation n’a été conservée." };
}

// ---------------------------------------------------------------------------
// Teacher review
// ---------------------------------------------------------------------------

export async function reviewPedagogicalRecommendation(
  recommendationId: string,
  decision: "validate" | "dismiss",
  note = "",
): Promise<{ ok: true } | Failure> {
  if (!UUID_RE.test(recommendationId) || !["validate", "dismiss"].includes(decision))
    return { ok: false, error: "Décision invalide." };
  if (typeof note !== "string" || note.length > 1000) return { ok: false, error: "La note est limitée à 1 000 caractères." };
  try {
    const { supabase } = await session();
    const { data, error } = await supabase.rpc("focus_review_pedagogical_recommendation", {
      p_recommendation_id: recommendationId,
      p_decision: decision,
      p_note: note.trim(),
    });
    if (error) {
      console.error("FOCUS recommendation review failed", { code: error.code, message: error.message });
      return {
        ok: false,
        error:
          error.code === "55000"
            ? "Cette recommandation a été remplacée : les preuves de l’élève ont changé depuis l’analyse. Relancez l’analyse."
            : error.code === "42501"
              ? "Vous n’avez pas les droits nécessaires pour décider de cette recommandation."
              : "La décision n’a pas pu être enregistrée.",
      };
    }
    const row = data as { studentId: string; assessmentId: string };
    revalidatePath(`/app/eleves/${row.studentId}`);
    revalidatePath(`/app/evaluations/${row.assessmentId}`);
    revalidatePath("/app");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}
