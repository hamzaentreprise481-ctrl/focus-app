import "server-only";

// Reads, for one of the teacher's classes, the per-notion facts the decision
// support works from. Same sources and same rules as the student file
// (studentPedagogy): current hypotheses and the teacher's decisions on them,
// and questions on a notion analysed without an observed error. Read with the
// teacher's cookie session: RLS authorizes every row, the checks below only
// give a clear error first. Nothing is written.

import { selectAll, selectAllIn } from "@/lib/supabase-pages";
import {
  AccessError,
  catalogueFor,
  curriculumGraph,
  ensureOk,
  isMathSubject,
  UUID_RE,
  type AssessmentRow,
  type RunRow,
  type SupabaseClient,
} from "@/lib/pedagogy/server";
import type { NotionCatalogue, NotionEvent, NotionInfo, PedagogyInsightInput } from "@/lib/pedagogy/insights";

type RecommendationFact = {
  id: string;
  assessment_id: string;
  student_id: string;
  curriculum_node_id: string;
  teacher_decision: "validated" | "dismissed" | null;
  catalogue_error_id: string | null;
};

export async function classPedagogyInput(
  supabase: SupabaseClient,
  teacherId: string,
  classId: string,
): Promise<PedagogyInsightInput> {
  if (!UUID_RE.test(classId)) throw new AccessError("Classe invalide.");
  const assignmentsResponse = await supabase
    .from("teacher_assignments")
    .select("subject_id")
    .eq("teacher_id", teacherId)
    .eq("class_id", classId);
  ensureOk(assignmentsResponse.error, "Affectations professeur");
  const subjectIds = [
    ...new Set(((assignmentsResponse.data ?? []) as Array<{ subject_id: string }>).map((row) => row.subject_id)),
  ];
  if (!subjectIds.length) throw new AccessError("Cette classe n’est pas affectée à ce compte professeur.");

  const [classResponse, subjectsResponse] = await Promise.all([
    supabase.from("classes").select("level").eq("id", classId).maybeSingle(),
    supabase.from("subjects").select("id,name,code").in("id", subjectIds),
  ]);
  ensureOk(classResponse.error, "Classe");
  ensureOk(subjectsResponse.error, "Matières");
  const mathSubject = ((subjectsResponse.data ?? []) as Array<{ id: string; name: string; code: string | null }>).find(
    isMathSubject,
  );
  if (!mathSubject) throw new AccessError("Le pilotage pédagogique est limité aux mathématiques dans cette version.");
  const classLevel = (classResponse.data as { level: string | null } | null)?.level ?? null;

  const [enrollments, assessments] = await Promise.all([
    selectAll<{ student_id: string }>("Inscriptions", (from, to) =>
      supabase
        .from("student_enrollments")
        .select("student_id", { count: "exact" })
        .eq("class_id", classId)
        .order("student_id")
        .range(from, to),
    ),
    selectAll<AssessmentRow>("Évaluations", (from, to) =>
      supabase
        .from("assessments")
        .select("id,school_id,class_id,subject_id,teacher_id,title,date", { count: "exact" })
        .eq("class_id", classId)
        .eq("subject_id", mathSubject.id)
        .order("date", { ascending: false })
        .order("id")
        .range(from, to),
    ),
  ]);
  const studentIds = [...new Set(enrollments.map((row) => row.student_id))];
  const assessmentIds = assessments.map((assessment) => assessment.id);
  const empty: PedagogyInsightInput = {
    studentIds,
    assessments: assessments.map(({ id, title, date }) => ({ id, title, date })),
    notions: {},
    catalogue: {},
    events: [],
  };
  if (!assessmentIds.length || !studentIds.length) return empty;

  const [questions, runs, recommendations] = await Promise.all([
    selectAllIn<{ id: string; assessment_id: string }>("Questions", assessmentIds, (chunk, from, to) =>
      supabase
        .from("assessment_questions")
        .select("id,assessment_id", { count: "exact" })
        .in("assessment_id", chunk)
        .order("assessment_id")
        .order("position")
        .range(from, to),
    ),
    selectAllIn<RunRow>("Analyses pédagogiques", assessmentIds, (chunk, from, to) =>
      supabase
        .from("ai_analysis_runs")
        .select("id,assessment_id,student_id,status,failure_reason,created_at,question_outcomes", { count: "exact" })
        .in("assessment_id", chunk)
        .is("superseded_at", null)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    selectAllIn<RecommendationFact>("Hypothèses de la classe", assessmentIds, (chunk, from, to) =>
      supabase
        .from("pedagogical_recommendations")
        .select("id,assessment_id,student_id,curriculum_node_id,teacher_decision,catalogue_error_id", { count: "exact" })
        .in("assessment_id", chunk)
        .is("superseded_at", null)
        .order("id")
        .range(from, to),
    ),
  ]);
  if (!runs.length && !recommendations.length) return empty;

  const tagRows = (await selectAllIn(
    "Notions évaluées",
    questions.map((row) => row.id),
    (chunk, from, to) =>
      supabase
        .from("question_curriculum_nodes")
        .select("question_id,curriculum_node_id,node:curriculum_nodes(code)", { count: "exact" })
        .in("question_id", chunk)
        .eq("relation", "assesses")
        .order("question_id")
        .order("curriculum_node_id")
        .range(from, to),
  )) as unknown as Array<{ question_id: string; node: { code: string } | null }>;

  // Newest current run per copy (runs come newest first).
  const latestRun = new Map<string, RunRow>();
  for (const run of runs) {
    const key = `${run.assessment_id}|${run.student_id}`;
    if (!latestRun.has(key)) latestRun.set(key, run);
  }
  // Runs recorded before per-question outcomes existed: an answered question
  // of a completed analysis without a kept error counts, as in the student file.
  const legacyAssessmentIds = [
    ...new Set(
      [...latestRun.values()]
        .filter((run) => run.status === "completed" && !(Array.isArray(run.question_outcomes) && run.question_outcomes.length))
        .map((run) => run.assessment_id),
    ),
  ];
  const answered = new Set<string>();
  if (legacyAssessmentIds.length) {
    const responses = await selectAllIn<{ question_id: string; student_id: string; response_text: string }>(
      "Réponses élève",
      legacyAssessmentIds,
      (chunk, from, to) =>
        supabase
          .from("student_responses")
          .select("question_id,student_id,response_text", { count: "exact" })
          .in("assessment_id", chunk)
          .order("id")
          .range(from, to),
    );
    for (const row of responses) if (row.response_text.trim()) answered.add(`${row.question_id}|${row.student_id}`);
  }

  const graph = await curriculumGraph(supabase, classLevel);
  // Hypotheses stay readable if an import later deactivated their node.
  const missingNodeIds = [...new Set(recommendations.map((row) => row.curriculum_node_id))].filter(
    (id) => !graph.nodeById.has(id),
  );
  const extraNodes = new Map<string, { code: string; title: string }>();
  if (missingNodeIds.length) {
    const response = await supabase.from("curriculum_nodes").select("id,code,title").in("id", missingNodeIds);
    ensureOk(response.error, "Notions des hypothèses");
    for (const row of (response.data ?? []) as Array<{ id: string; code: string; title: string }>)
      extraNodes.set(row.id, { code: row.code, title: row.title });
  }
  const nodeOf = (id: string) => {
    const node = graph.nodeById.get(id);
    return node ? { code: node.code, title: node.title } : extraNodes.get(id) ?? null;
  };

  const catalogueNodeIds = [...new Set(recommendations.map((row) => row.curriculum_node_id))];
  const assessmentById = new Map(assessments.map((assessment) => [assessment.id, assessment]));
  const enrolled = new Set(studentIds);
  const events: NotionEvent[] = [];
  const errorKeys = new Set<string>();

  for (const row of recommendations) {
    const node = nodeOf(row.curriculum_node_id);
    const assessment = assessmentById.get(row.assessment_id);
    if (!node || !assessment || !enrolled.has(row.student_id)) continue;
    errorKeys.add(`${row.assessment_id}|${row.student_id}|${node.code}`);
    events.push({
      studentId: row.student_id,
      notionCode: node.code,
      assessmentId: row.assessment_id,
      assessmentDate: assessment.date,
      kind: "error",
      decision: row.teacher_decision,
      catalogueErrorCode: row.catalogue_error_id,
    });
  }

  const questionById = new Map(questions.map((question) => [question.id, question]));
  const runsByAssessment = new Map<string, RunRow[]>();
  for (const run of latestRun.values())
    runsByAssessment.set(run.assessment_id, [...(runsByAssessment.get(run.assessment_id) ?? []), run]);
  const noErrorKeys = new Set<string>();
  for (const tag of tagRows) {
    if (!tag.node) continue;
    const question = questionById.get(tag.question_id);
    if (!question) continue;
    const assessment = assessmentById.get(question.assessment_id)!;
    for (const run of runsByAssessment.get(question.assessment_id) ?? []) {
      if (run.status !== "completed" || !enrolled.has(run.student_id)) continue;
      const recorded = Array.isArray(run.question_outcomes) ? run.question_outcomes : [];
      const clean = recorded.length
        ? recorded.find((item) => item.questionId === question.id)?.outcome === "no_error_observed"
        : answered.has(`${question.id}|${run.student_id}`);
      if (!clean) continue;
      const key = `${question.assessment_id}|${run.student_id}|${tag.node.code}`;
      if (errorKeys.has(key) || noErrorKeys.has(key)) continue;
      noErrorKeys.add(key);
      events.push({
        studentId: run.student_id,
        notionCode: tag.node.code,
        assessmentId: question.assessment_id,
        assessmentDate: assessment.date,
        kind: "no_error",
        decision: null,
      });
    }
  }

  const notions: Record<string, NotionInfo> = {};
  const addNotion = (code: string, title: string) => {
    if (notions[code]) return;
    notions[code] = { code, title, prerequisiteCodes: graph.summaryByCode.get(code)?.prerequisites ?? [] };
  };
  const extraTitles = new Map([...extraNodes.values()].map((node) => [node.code, node.title]));
  for (const event of events)
    addNotion(
      event.notionCode,
      graph.nodeByCode.get(event.notionCode)?.title ?? extraTitles.get(event.notionCode) ?? event.notionCode,
    );
  for (const notion of Object.values(notions))
    for (const prerequisite of notion.prerequisiteCodes) {
      const node = graph.nodeByCode.get(prerequisite);
      if (node) addNotion(prerequisite, node.title);
    }

  const catalogueRows = await catalogueFor(supabase, catalogueNodeIds);
  const errorCodeById = new Map<string, string>();
  const catalogue: Record<string, NotionCatalogue> = {};
  for (const nodeId of catalogueNodeIds) {
    const node = nodeOf(nodeId);
    if (!node) continue;
    const errors = catalogueRows.errorsByNode.get(nodeId) ?? [];
    for (const error of errors) errorCodeById.set(error.id, error.code);
    catalogue[node.code] = {
      typicalErrors: errors.map((error) => ({ code: error.code, text: error.description })),
      remediations: (catalogueRows.remediationsByNode.get(nodeId) ?? []).map((remediation) => ({
        code: remediation.code,
        // The catalogue may give no title: the view then names it generically.
        title: remediation.title?.trim() ?? "",
        text: (remediation.steps ?? []).join(" → "),
        targets: (remediation.targets ?? []).flatMap((target) => {
          const code = errors.find((error) => error.id === target.error_id)?.code;
          return code ? [code] : [];
        }),
        check: remediation.check_prompt
          ? { prompt: remediation.check_prompt, expectedAnswer: remediation.check_expected_answer }
          : null,
      })),
    };
  }
  // Events carry the catalogue's error id; the insights speak in codes.
  for (const event of events)
    if (event.catalogueErrorCode) event.catalogueErrorCode = errorCodeById.get(event.catalogueErrorCode) ?? null;

  return { ...empty, notions, catalogue, events };
}
