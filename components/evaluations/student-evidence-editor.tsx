"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  generatePedagogicalAnalysis,
  loadResponseOverview,
  loadStudentEvidence,
  saveStudentEvidence,
  verifyScannedTranscription,
} from "@/app/(teacher)/app/pedagogy-actions";
import type {
  ResponseOverviewRow,
  StudentEvidenceView,
  StudentResponseDraft,
} from "@/lib/pedagogy/types";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { useUnsavedChangesWarning } from "@/components/evaluations/assessment-definition-editor";
import {
  ANALYSIS_STATUS_LABEL,
  analysisOutcomeMessage,
  QUESTION_OUTCOME_LABEL,
} from "@/components/students/pedagogy-labels";
import { LEGIBILITY_LABEL } from "@/lib/scan-import-core";
import { ClassAnalysisPanel } from "@/components/evaluations/class-analysis-panel";
import { Feedback, SectionLoading } from "@/components/ui/feedback";
import { formatScore, plural } from "@/lib/utils";

const textarea =
  "mt-1 w-full rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft";

/** Where one student's copy stands, in sentence case like every status. */
function CopyStatus({ row }: { row: ResponseOverviewRow | undefined }) {
  if (!row?.answeredCount)
    return <span className="shrink-0 text-xs text-muted">À saisir</span>;
  if (row.needsAnalysis)
    return (
      <span className="shrink-0 text-xs font-medium text-ink">À analyser</span>
    );
  if (row.pendingRecommendations)
    return (
      <span className="shrink-0 text-xs font-medium text-hypothesis">
        {row.pendingRecommendations} à examiner
      </span>
    );
  return (
    <span className="shrink-0 text-xs text-muted">
      {row.analysisStatus
        ? "Analysée"
        : plural(row.answeredCount, "réponse", "réponses")}
    </span>
  );
}

export function StudentEvidenceEditor({
  assessmentId,
  students,
  definitionVersion,
  decisionVersion = 0,
  initialStudentId,
  onAnalysed,
  onEvidenceSaved,
  onAvailability,
}: {
  assessmentId: string;
  students: { id: string; name: string }[];
  /** Changes when the definition was saved, to reload the questions. */
  definitionVersion: number;
  /** Changes after a teacher decision, to refresh the counts (not the copy being edited). */
  decisionVersion?: number;
  /** Student to open first (dashboard links), when in this class. */
  initialStudentId?: string;
  /** Called after any analysis, so the review list reloads. */
  onAnalysed?: () => void;
  /** Refresh the review after saved proof replaces an earlier analysis. */
  onEvidenceSaved?: () => void;
  onAvailability?: (available: boolean) => void;
}) {
  const [studentId, setStudentId] = useState(
    students.some((student) => student.id === initialStudentId)
      ? initialStudentId!
      : (students[0]?.id ?? ""),
  );
  const [overview, setOverview] = useState<Map<string, ResponseOverviewRow>>(
    new Map(),
  );
  const [questionCount, setQuestionCount] = useState<number | null>(null);
  const [analysisAvailable, setAnalysisAvailable] = useState(false);
  const [analysisUnavailableReason, setAnalysisUnavailableReason] = useState<
    string | null
  >(null);
  const [evidence, setEvidence] = useState<StudentEvidenceView | null>(null);
  const [draft, setDraft] = useState<StudentResponseDraft[]>([]);
  const [saved, setSaved] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
    link?: boolean;
  } | null>(null);
  const [busy, setBusy] = useState<"save" | "analyze" | "verify" | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const lock = useRef(false);
  const scrolled = useRef(false);
  // The student on screen, read when a slow save or analysis completes: its
  // reload must never be applied to another student's form.
  const shownStudent = useRef(studentId);
  useEffect(() => {
    shownStudent.current = studentId;
  }, [studentId]);

  const applyOverview = useCallback(
    (result: Awaited<ReturnType<typeof loadResponseOverview>>) => {
      if (result.ok) {
        setOverviewError(null);
        setOverview(new Map(result.rows.map((row) => [row.studentId, row])));
        setQuestionCount(result.questionCount);
        setAnalysisAvailable(result.analysisAvailable);
        onAvailability?.(result.analysisAvailable);
        setAnalysisUnavailableReason(result.analysisUnavailableReason);
      } else setOverviewError(result.error);
    },
    [onAvailability],
  );
  const refreshOverview = useCallback(async () => {
    try {
      applyOverview(await loadResponseOverview(assessmentId));
    } catch {
      setOverviewError("L’état des copies n’a pas pu être chargé.");
    }
  }, [applyOverview, assessmentId]);

  const applyEvidence = useCallback(
    (result: Awaited<ReturnType<typeof loadStudentEvidence>>) => {
      if (!result.ok) {
        setLoadError(result.error);
        return;
      }
      setLoadError(null);
      setEvidence(result.evidence);
      setDraft(result.evidence.responses);
      setSaved(JSON.stringify(result.evidence.responses));
      // Opened from a dashboard link: the section only has its height now.
      if (!scrolled.current && window.location.hash === "#copies") {
        scrolled.current = true;
        requestAnimationFrame(() =>
          document.getElementById("copies")?.scrollIntoView({ block: "start" }),
        );
      }
    },
    [],
  );
  const loadStudent = useCallback(
    async (id: string) => {
      try {
        const result = await loadStudentEvidence(assessmentId, id);
        if (id !== shownStudent.current) return;
        applyEvidence(result);
      } catch {
        if (id !== shownStudent.current) return;
        setLoadError(
          "La copie n’a pas pu être chargée. Réessayez pour retrouver les réponses enregistrées.",
        );
      }
    },
    [applyEvidence, assessmentId],
  );

  useEffect(() => {
    let cancelled = false;
    loadResponseOverview(assessmentId)
      .then((result) => {
        if (!cancelled) applyOverview(result);
      })
      .catch(() => {
        if (!cancelled)
          setOverviewError("L’état des copies n’a pas pu être chargé.");
      });
    return () => {
      cancelled = true;
    };
  }, [applyOverview, assessmentId, definitionVersion, decisionVersion]);
  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    loadStudentEvidence(assessmentId, studentId)
      .then((result) => {
        if (!cancelled) applyEvidence(result);
      })
      .catch(() => {
        if (!cancelled)
          setLoadError(
            "La copie n’a pas pu être chargée. Réessayez pour retrouver les réponses enregistrées.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [applyEvidence, assessmentId, studentId, definitionVersion]);

  const dirty = evidence !== null && JSON.stringify(draft) !== saved;
  useUnsavedChangesWarning(dirty || batchRunning);

  const change = (index: number, patch: Partial<StudentResponseDraft>) =>
    setDraft((current) =>
      current.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );

  const selectStudent = (id: string) => {
    if (id === studentId) return;
    if (batchRunning || busy !== null) return;
    if (
      dirty &&
      !window.confirm(
        "Les modifications de cette copie ne sont pas enregistrées. Changer d’élève quand même ?",
      )
    )
      return;
    setMessage(null);
    setEvidence(null);
    setStudentId(id);
  };

  async function save(thenNext = false) {
    if (!evidence || lock.current) return;
    lock.current = true;
    setBusy("save");
    setMessage(null);
    try {
      const result = await saveStudentEvidence(assessmentId, studentId, draft);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setSaved(JSON.stringify(draft));
      await Promise.all([refreshOverview(), loadStudent(studentId)]);
      if (result.changed) onEvidenceSaved?.();
      const text = !result.changed
        ? "Aucune modification à enregistrer."
        : `Copie enregistrée.${result.supersededAnalyses ? " L’analyse précédente de cette copie est remplacée : relancez l’analyse." : ""}`;
      if (thenNext) {
        const index = students.findIndex((student) => student.id === studentId);
        const next = students[index + 1];
        if (next) {
          setEvidence(null);
          setStudentId(next.id);
          setMessage({
            tone: "ok",
            text: `${text} Élève suivant : ${next.name}.`,
          });
          return;
        }
      }
      setMessage({ tone: "ok", text });
    } catch {
      setMessage({
        tone: "error",
        text: "La copie n’a pas pu être enregistrée. Vos saisies sont conservées ; réessayez.",
      });
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  async function analyze() {
    if (lock.current) return;
    lock.current = true;
    setBusy("analyze");
    setMessage(null);
    try {
      const result = await generatePedagogicalAnalysis(studentId, assessmentId);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setMessage({
        tone: "ok",
        text: analysisOutcomeMessage(result),
        link: true,
      });
      await Promise.all([refreshOverview(), loadStudent(studentId)]);
      onAnalysed?.();
    } catch {
      setMessage({
        tone: "error",
        text: "L’analyse n’a pas abouti. Rechargez l’état des copies avant de réessayer ; une analyse déjà enregistrée sera conservée.",
      });
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  async function verify() {
    if (lock.current) return;
    lock.current = true;
    setBusy("verify");
    setMessage(null);
    try {
      const result = await verifyScannedTranscription(assessmentId, studentId);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      await Promise.all([refreshOverview(), loadStudent(studentId)]);
      onEvidenceSaved?.();
      setMessage({
        tone: "ok",
        text: "Transcription confirmée telle quelle. Les passages marqués [illisible] restent non lus ; relancez l’analyse de cette copie.",
      });
    } catch {
      setMessage({ tone: "error", text: "La vérification n’a pas pu être enregistrée. Réessayez." });
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  if (!students.length)
    return (
      <p className="text-sm text-ink-soft">
        Aucun élève n’est inscrit dans la classe de cette évaluation.
      </p>
    );

  const current = overview.get(studentId);
  const studentName =
    students.find((student) => student.id === studentId)?.name ?? "l’élève";

  return (
    <section
      id="copies"
      aria-labelledby="copies-title"
      className="panel scroll-mt-6"
    >
      <h2 id="copies-title" className="text-lg font-semibold text-ink">
        Copies des élèves
      </h2>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-soft">
        Les copies importées (scan ou photos) apparaissent ici automatiquement. Vous
        pouvez aussi saisir ou corriger manuellement la réponse exacte de
        l’élève, les points attribués et votre annotation. Une copie vide n’est
        jamais interprétée comme une erreur.
      </p>

      {overviewError && (
        <div className="mt-4">
          <Feedback tone="error">
            <p>{overviewError}</p>
            <Button
              className="mt-3"
              variant="secondary"
              onClick={() =>
                void refreshOverview().catch(() =>
                  setOverviewError(
                    "L’état des copies reste indisponible. Réessayez dans un instant.",
                  ),
                )
              }
            >
              Recharger l’état des copies
            </Button>
          </Feedback>
        </div>
      )}
      {questionCount === 0 ? (
        <p className="mt-4 rounded-md bg-paper p-3 text-sm text-ink-soft">
          Ajoutez d’abord les questions et le corrigé ci-dessus, puis revenez
          saisir les copies.{" "}
          <a href="#sujet" className="font-medium text-brand underline">
            Compléter le sujet
          </a>
        </p>
      ) : (
        <>
          {questionCount !== null &&
            !analysisAvailable &&
            analysisUnavailableReason && (
              <p className="mt-4 rounded-md bg-paper p-3 text-sm text-ink-soft">
                {analysisUnavailableReason}
              </p>
            )}
          {questionCount !== null && analysisAvailable && (
            <ClassAnalysisPanel
              assessmentId={assessmentId}
              students={students}
              overview={overview}
              blockedReason={
                dirty
                  ? "Enregistrez d’abord la copie en cours."
                  : busy !== null
                    ? "Une autre action est en cours."
                    : null
              }
              onRunningChange={(running) => {
                setBatchRunning(running);
                if (running) setMessage(null);
                else {
                  void loadStudent(studentId);
                  onAnalysed?.();
                }
              }}
              onProgress={async () => {
                await refreshOverview();
                onAnalysed?.();
              }}
            />
          )}
          <div className="mt-5 grid gap-5 lg:grid-cols-[260px_1fr]">
            <div>
              <Label htmlFor="copy-student">Élève</Label>
              <select
                id="copy-student"
                aria-label="Élève dont la copie est affichée"
                className="h-10 w-full rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 text-sm lg:hidden"
                value={studentId}
                disabled={batchRunning || busy !== null}
                onChange={(event) => selectStudent(event.target.value)}
              >
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name}
                    {overview.get(student.id)?.answeredCount
                      ? ` · ${plural(overview.get(student.id)!.answeredCount, "réponse", "réponses")}`
                      : ""}
                  </option>
                ))}
              </select>
              <ul
                className="hidden max-h-[520px] overflow-y-auto rounded-[var(--radius-md)] border border-border lg:block"
                aria-label="Élèves de la classe"
              >
                {students.map((student) => {
                  const row = overview.get(student.id);
                  return (
                    <li key={student.id}>
                      <button
                        type="button"
                        disabled={batchRunning || busy !== null}
                        aria-current={
                          student.id === studentId ? "true" : undefined
                        }
                        className={`flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-left text-sm last:border-b-0 hover:bg-paper ${student.id === studentId ? "bg-brand-soft font-medium text-brand-ink" : "text-ink"}`}
                        onClick={() => selectStudent(student.id)}
                      >
                        <span className="min-w-0">{student.name}</span>
                        <CopyStatus row={row} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              {loadError && (
                <div
                  role="alert"
                  className="rounded-md border border-border p-4 text-sm"
                >
                  <p>{loadError}</p>
                  <Button
                    className="mt-3"
                    variant="secondary"
                    onClick={() => void loadStudent(studentId)}
                  >
                    Réessayer
                  </Button>
                </div>
              )}
              {!loadError && !evidence && (
                <SectionLoading label="Chargement de la copie…" />
              )}
              {evidence && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void save(false);
                  }}
                >
                  <fieldset disabled={busy !== null || batchRunning}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-[15px] font-semibold text-ink">
                        Copie de {studentName}
                      </h3>
                      <span
                        role="status"
                        className={`text-xs ${dirty ? "font-medium text-ink" : "text-ink-soft"}`}
                      >
                        {dirty
                          ? "Modifications non enregistrées"
                          : current?.answeredCount
                            ? "Réponses enregistrées"
                            : "Aucune réponse saisie"}
                      </span>
                      {evidence.analysis?.status && (
                        <span className="text-xs text-ink-soft">
                          Analyse actuelle :{" "}
                          {ANALYSIS_STATUS_LABEL[evidence.analysis.status]}
                        </span>
                      )}
                      {evidence.analysis?.needsAnalysis && (
                        <span className="text-xs font-medium text-ink">
                          Copie non analysée depuis la dernière saisie
                        </span>
                      )}
                    </div>
                    {evidence.responses.some((item) => item.source === "scan") && (
                      <div className="mt-3 rounded-[var(--radius-md)] border border-border bg-paper p-3 text-sm text-ink-soft">
                        <p>
                          Copie lue automatiquement sur un scan ou une photo.
                          Les passages marqués <strong>[illisible]</strong>{" "}
                          n’ont pas été lus et <strong>[?…]</strong> signale une
                          lecture incertaine : FOCUS ne tire aucune conclusion
                          de ces passages. Corrigez la transcription si besoin.
                        </p>
                        {evidence.editable &&
                          evidence.responses.some((item) => item.source === "scan" && item.transcriptionVerified === false) && (
                            <Button
                              className="mt-2"
                              variant="secondary"
                              disabled={busy !== null || batchRunning || dirty}
                              title={dirty ? "Enregistrez d’abord la copie" : undefined}
                              onClick={() => void verify()}
                            >
                              {busy === "verify" ? "Enregistrement…" : "J’ai vérifié : la transcription est conforme à la copie"}
                            </Button>
                          )}
                      </div>
                    )}
                    <ol className="mt-3 space-y-4">
                      {evidence.questions.map((question, index) => {
                        const response = draft[index];
                        if (!response) return null;
                        const stored = evidence.responses[index];
                        const outcome = evidence.analysis?.questionOutcomes?.find((item) => item.questionId === question.id);
                        return (
                          <li
                            key={question.id}
                            className="rounded-[var(--radius-md)] border border-border bg-paper p-4"
                          >
                            <details>
                              <summary className="cursor-pointer text-sm font-semibold text-ink">
                                Question {question.position}
                                {question.maxPoints !== null && (
                                  <span className="font-normal text-ink-soft">
                                    {" "}
                                    · sur {formatScore(question.maxPoints)}{" "}
                                    {/* French: singular below 2 (« 1,5 point »). */}
                                    {question.maxPoints >= 2 ? "points" : "point"}
                                  </span>
                                )}
                                <span className="ml-2 font-normal text-ink-soft">
                                  {question.prompt.slice(0, 80)}
                                  {question.prompt.length > 80 ? "…" : ""}
                                </span>
                              </summary>
                              <p className="mt-2 whitespace-pre-wrap text-sm text-ink">
                                {question.prompt}
                              </p>
                              <p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">
                                <span className="font-medium">Corrigé : </span>
                                {question.correctionText}
                              </p>
                            </details>
                            <Label
                              htmlFor={`response-${question.id}`}
                              className="mt-3"
                            >
                              Réponse de l’élève
                            </Label>
                            {stored?.source === "scan" && (
                              <p className="mt-1 text-xs text-ink-soft" data-testid={`provenance-${question.position}`}>
                                Lu sur la copie
                                {stored.legibility ? ` · ${LEGIBILITY_LABEL[stored.legibility]}` : ""}
                                {stored.transcriptionVerified ? " · vérifié par vous" : " · lecture non vérifiée"}
                              </p>
                            )}
                            <textarea
                              id={`response-${question.id}`}
                              rows={3}
                              className={textarea}
                              value={response.responseText}
                              maxLength={20000}
                              disabled={!evidence.editable}
                              placeholder="Laisser vide si l’élève n’a pas répondu"
                              onChange={(event) =>
                                change(index, {
                                  responseText: event.target.value,
                                })
                              }
                            />
                            <div className="mt-3 grid gap-3 sm:grid-cols-[160px_1fr]">
                              <div>
                                <Label htmlFor={`points-${question.id}`}>
                                  Points attribués
                                </Label>
                                <Input
                                  id={`points-${question.id}`}
                                  inputMode="decimal"
                                  value={response.awardedPoints}
                                  disabled={!evidence.editable}
                                  onChange={(event) =>
                                    change(index, {
                                      awardedPoints: event.target.value,
                                    })
                                  }
                                />
                              </div>
                              <div>
                                <Label htmlFor={`annotation-${question.id}`}>
                                  Votre annotation (facultatif)
                                </Label>
                                <textarea
                                  id={`annotation-${question.id}`}
                                  rows={2}
                                  className={textarea}
                                  value={response.teacherAnnotation}
                                  maxLength={5000}
                                  disabled={!evidence.editable}
                                  onChange={(event) =>
                                    change(index, {
                                      teacherAnnotation: event.target.value,
                                    })
                                  }
                                />
                              </div>
                            </div>
                            {outcome && !evidence.analysis?.needsAnalysis && (
                              <p
                                className="mt-3 rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2 text-sm"
                                data-testid={`outcome-${question.position}`}
                              >
                                <span className="font-medium text-ink">
                                  Analyse : {QUESTION_OUTCOME_LABEL[outcome.outcome]}
                                </span>
                                {outcome.excerpt && (
                                  <span className="text-ink-soft"> · extrait « {outcome.excerpt} »</span>
                                )}
                                {outcome.note && <span className="block text-ink-soft">{outcome.note}</span>}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                    {evidence.editable ? (
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <Button
                          type="submit"
                          disabled={busy !== null || batchRunning || !dirty}
                        >
                          {busy === "save"
                            ? "Enregistrement…"
                            : "Enregistrer la copie"}
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={busy !== null || batchRunning || !dirty}
                          onClick={() => void save(true)}
                        >
                          Enregistrer et passer à l’élève suivant
                        </Button>
                        {analysisAvailable && (
                          <Button
                            variant="secondary"
                            disabled={
                              busy !== null ||
                              batchRunning ||
                              dirty ||
                              !current?.answeredCount
                            }
                            title={
                              dirty ? "Enregistrez d’abord la copie" : undefined
                            }
                            onClick={() => void analyze()}
                          >
                            {busy === "analyze"
                              ? "Analyse en cours…"
                              : "Analyser cette copie"}
                          </Button>
                        )}
                      </div>
                    ) : (
                      <p className="mt-4 text-sm text-ink-soft">
                        Lecture seule : cette évaluation appartient à un autre
                        professeur.
                      </p>
                    )}
                  </fieldset>
                </form>
              )}
              {message && (
                <div className="mt-4">
                  <Feedback
                    tone={message.tone === "error" ? "error" : "success"}
                  >
                    {message.text}
                    {message.link && (
                      <>
                        {" "}
                        <Link
                          className="font-medium text-brand underline"
                          href="#hypotheses"
                        >
                          Examiner les hypothèses de cette évaluation
                        </Link>
                      </>
                    )}
                  </Feedback>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
