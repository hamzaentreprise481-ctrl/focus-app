"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  generatePedagogicalAnalysis,
  loadPedagogicalSnapshot,
  reviewPedagogicalRecommendation,
} from "@/app/(teacher)/app/pedagogy-actions";
import type {
  PedagogicalRecommendationView,
  PedagogicalSnapshot,
} from "@/lib/pedagogy/types";
import { Button } from "@/components/ui/button";
import { Feedback, SectionLoading } from "@/components/ui/feedback";
import { formatDate, formatDateShort } from "@/lib/utils";
import {
  ANALYSIS_STATUS_LABEL,
  analysisOutcomeMessage,
  CONFIDENCE_LABEL,
  RECOMMENDATION_STATUS_LABEL,
} from "@/components/students/pedagogy-labels";
import { StudentNextSteps } from "@/components/students/student-next-steps";

type ObservationState = "confirmed" | "pending" | "dismissed" | "no_error";

function observationState(
  observation: PedagogicalSnapshot["notions"][number]["observations"][number],
): ObservationState {
  if (observation.kind === "no_error") return "no_error";
  if (observation.teacherDecision === "validated") return "confirmed";
  if (observation.teacherDecision === "dismissed") return "dismissed";
  return "pending";
}

/** A confirmed error is the teacher's decision (filled brand dot); a pending
 *  hypothesis is the AI's (violet); « sans erreur observée » stays a hollow,
 *  neutral mark: it is never presented as mastery. */
const OBSERVATION_STYLE: Record<
  ObservationState,
  { label: string; dot: string; chip: string }
> = {
  confirmed: {
    label: "erreur confirmée",
    dot: "bg-brand",
    chip: "border-brand/30 bg-brand-soft font-medium text-brand-ink",
  },
  pending: {
    label: "hypothèse à examiner",
    dot: "bg-hypothesis",
    chip: "border-hypothesis/30 bg-hypothesis-soft text-hypothesis",
  },
  dismissed: {
    label: "hypothèse écartée",
    dot: "border border-dashed border-muted bg-transparent",
    chip: "border-dashed border-border-strong bg-surface text-muted",
  },
  no_error: {
    label: "sans erreur observée",
    dot: "border-[1.5px] border-ink-soft bg-transparent",
    chip: "border-border bg-surface text-ink-soft",
  },
};

const LEGEND_STATES: ObservationState[] = [
  "confirmed",
  "pending",
  "dismissed",
  "no_error",
];

function NotionLegend() {
  return (
    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
      {LEGEND_STATES.map((state) => (
        <span key={state} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${OBSERVATION_STYLE[state].dot}`}
          />
          {OBSERVATION_STYLE[state].label}
        </span>
      ))}
    </p>
  );
}

export function RecommendationCard({
  recommendation,
  onDecide,
  busy,
}: {
  recommendation: PedagogicalRecommendationView;
  onDecide?: (decision: "validate" | "dismiss", note: string) => void;
  busy?: boolean;
}) {
  const [note, setNote] = useState(recommendation.teacherNote ?? "");
  // The note stays folded until the teacher asks for it (or already wrote one).
  const [noteOpen, setNoteOpen] = useState(!!recommendation.teacherNote);
  const confirmed = recommendation.status === "validated";
  const pending = recommendation.status === "pending";
  const noteId = `note-${recommendation.id}`;
  const decisionControls = onDecide ? (
    <div className="mt-4 border-t border-border pt-4">
      <p className="text-sm font-semibold">Votre décision</p>
      {pending && (
        <p className="mt-1 text-xs text-ink-soft">
          Confirmer ajoute l’observation au suivi. Écarter conserve la
          proposition dans l’historique sans la compter comme difficulté
          confirmée.
        </p>
      )}
      {noteOpen && (
        <div className="mt-3">
          <label
            htmlFor={noteId}
            className="block text-xs font-medium text-ink-soft"
          >
            Note (facultatif) — lisible par les professeurs de cette matière
            dans la classe, jamais par l’élève
          </label>
          <textarea
            id={noteId}
            rows={2}
            maxLength={1000}
            value={note}
            disabled={busy}
            onChange={(event) => setNote(event.target.value)}
            className="mt-1 w-full rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 py-2 text-sm"
          />
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!confirmed && (
          <Button disabled={busy} onClick={() => onDecide("validate", note)}>
            Confirmer l’observation
          </Button>
        )}
        {recommendation.status !== "dismissed" && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => onDecide("dismiss", note)}
          >
            Écarter
          </Button>
        )}
        {!noteOpen && (
          <Button
            variant="ghost"
            disabled={busy}
            aria-expanded={false}
            onClick={() => {
              setNoteOpen(true);
              // Focus the field once it is rendered.
              requestAnimationFrame(() =>
                document.getElementById(noteId)?.focus(),
              );
            }}
          >
            Ajouter une note
          </Button>
        )}
        {busy && (
          <span role="status" className="self-center text-sm text-ink-soft">
            Décision en cours…
          </span>
        )}
      </div>
    </div>
  ) : null;
  return (
    <article
      className={`recommendation-${recommendation.status} rounded-[var(--radius-md)] border border-border bg-surface p-4 sm:p-5`}
      aria-label={`${RECOMMENDATION_STATUS_LABEL[recommendation.status]} : ${recommendation.curriculumNodeTitle}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
        <p
          className={`text-sm font-semibold ${confirmed ? "text-brand-ink" : pending ? "text-hypothesis" : "text-ink-soft"}`}
        >
          {RECOMMENDATION_STATUS_LABEL[recommendation.status]}
        </p>
        <p className="text-xs text-ink-soft">
          {recommendation.assessmentTitle} ·{" "}
          {formatDate(recommendation.assessmentDate)}
        </p>
      </div>
      <div className="mt-4 grid gap-5 xl:grid-cols-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
            Preuve · réponse de l’élève
          </h4>
          <div className="mt-2 space-y-2">
            {recommendation.evidence.map((evidence, index) => (
              <blockquote
                key={`${evidence.questionId}-${index}`}
                className="evidence-quote"
              >
                <p className="mb-1 text-xs font-medium text-ink-soft">
                  {evidence.questionLabel}
                </p>
                <p className="text-base text-ink">« {evidence.excerpt} »</p>
              </blockquote>
            ))}
          </div>
          <div className="mt-4">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
              Niveau de preuve
            </h4>
            <p className="mt-1 text-sm">
              {CONFIDENCE_LABEL[recommendation.confidence]}
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              Fondé sur l’historique des observations. Une confiance forte ne
              remplace pas votre décision.
            </p>
          </div>
        </div>
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
            {pending
              ? "Interprétation proposée par FOCUS"
              : confirmed
                ? "Interprétation confirmée par le professeur"
                : "Interprétation conservée dans l’historique"}
          </h4>
          <h3 className="mt-2 text-base font-semibold">
            {recommendation.difficulty}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            {recommendation.explanation}
          </p>
          <dl className="mt-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
              Notion concernée
            </dt>
            <dd className="mt-1 text-sm font-medium">
              {recommendation.curriculumNodeTitle}
            </dd>
          </dl>
          <h4 className="mt-4 text-xs font-semibold uppercase tracking-wide text-ink-soft">
            Piste de travail proposée
          </h4>
          <p className="mt-1 text-sm leading-relaxed">
            {recommendation.recommendedAction}
          </p>
        </div>
      </div>
      {(recommendation.catalogue.length > 0 ||
        recommendation.sourceLocator) && (
        <details className="mt-4 border-t border-border pt-3">
          <summary className="cursor-pointer text-sm font-medium text-brand">
            Repères pédagogiques et source du programme
          </summary>
          {recommendation.catalogue.length > 0 && (
            <>
              <ul className="mt-3 space-y-3 text-sm text-ink-soft">
                {recommendation.catalogue.map((entry) => (
                  <li key={entry.code}>
                    <span className="font-medium text-ink">
                      {entry.kind === "typical_error"
                        ? "Erreur type"
                        : "Remédiation"}{" "}
                      :
                    </span>{" "}
                    {entry.text}
                    {entry.check && (
                      <p className="mt-1 text-xs">
                        Vérification : {entry.check.prompt}
                        {entry.check.expectedAnswer
                          ? ` — attendu : ${entry.check.expectedAnswer}`
                          : ""}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink-soft">
                Propositions éditoriales FOCUS, à adapter par le professeur ;
                aucune fréquence n’a été mesurée.
              </p>
            </>
          )}
          {(recommendation.prerequisites.length > 0 ||
            recommendation.competencies.length > 0) && (
            <p className="mt-3 text-xs text-ink-soft">
              {recommendation.prerequisites.length > 0 &&
                `Prérequis liés : ${recommendation.prerequisites.join(" · ")}. `}
              {recommendation.competencies.length > 0 &&
                `Compétences mobilisées : ${recommendation.competencies.join(" · ")}.`}
            </p>
          )}
          <p className="mt-3 text-xs text-ink-soft">
            Programme officiel : {recommendation.sourceLocator}
            {recommendation.sourceUrl && (
              <>
                {" "}
                ·{" "}
                <a
                  href={recommendation.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  Consulter la source
                </a>
              </>
            )}
          </p>
        </details>
      )}
      {recommendation.teacherNote && !pending && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium text-brand">
            Note du professeur
          </summary>
          <p className="mt-2 whitespace-pre-wrap text-ink-soft">
            {recommendation.teacherNote}
          </p>
        </details>
      )}
      {recommendation.decidedAt && (
        <p className="mt-1 text-xs text-ink-soft">
          Décision du {formatDate(recommendation.decidedAt.slice(0, 10))}
        </p>
      )}
      {pending
        ? decisionControls
        : decisionControls && (
            <details className="mt-4 border-t border-border pt-3">
              <summary className="cursor-pointer text-sm font-medium text-brand">
                Revoir la décision
              </summary>
              {decisionControls}
            </details>
          )}
    </article>
  );
}

export function PedagogicalAiPanel({ studentId }: { studentId: string }) {
  const [snapshot, setSnapshot] = useState<PedagogicalSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const lock = useRef(false);

  const apply = useCallback(
    (result: Awaited<ReturnType<typeof loadPedagogicalSnapshot>>) => {
      if (!result.ok) {
        setLoadError(result.error);
        return;
      }
      setLoadError(null);
      setSnapshot(result.snapshot);
    },
    [],
  );
  const refresh = useCallback(async () => {
    try {
      apply(await loadPedagogicalSnapshot(studentId));
    } catch {
      setLoadError("Le suivi pédagogique n’a pas pu être chargé.");
    }
  }, [apply, studentId]);

  useEffect(() => {
    let cancelled = false;
    loadPedagogicalSnapshot(studentId)
      .then((result) => {
        if (!cancelled) apply(result);
      })
      .catch(() => {
        if (!cancelled)
          setLoadError("Le suivi pédagogique n’a pas pu être chargé.");
      });
    return () => {
      cancelled = true;
    };
  }, [apply, studentId]);

  async function run(key: string, action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusyId(key);
    setMessage(null);
    try {
      await action();
    } catch {
      setMessage({
        tone: "error",
        text: "L’action n’a pas pu être vérifiée. Rechargez le suivi avant de réessayer.",
      });
    } finally {
      lock.current = false;
      setBusyId(null);
    }
  }

  const analyze = (assessmentId?: string) =>
    run(assessmentId ?? "next", async () => {
      const result = await generatePedagogicalAnalysis(studentId, assessmentId);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setMessage({ tone: "ok", text: analysisOutcomeMessage(result) });
      await refresh();
    });

  const decide = (id: string, decision: "validate" | "dismiss", note: string) =>
    run(id, async () => {
      const result = await reviewPedagogicalRecommendation(id, decision, note);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        await refresh();
        return;
      }
      setMessage({
        tone: "ok",
        text:
          decision === "validate"
            ? "Observation confirmée."
            : "Hypothèse écartée : elle ne comptera plus dans l’historique de l’élève.",
      });
      await refresh();
    });

  const pending =
    snapshot?.active.filter((item) => item.status === "pending") ?? [];
  const confirmed =
    snapshot?.active.filter((item) => item.status === "validated") ?? [];
  const toAnalyze =
    snapshot?.assessments.filter((item) => item.needsAnalysis) ?? [];

  return (
    <section
      id="suivi-pedagogique"
      aria-labelledby="pedagogical-ai-title"
      className="panel scroll-mt-6"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
        Suivi fondé sur les copies · Mathématiques
      </p>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="pedagogical-ai-title" className="text-lg font-semibold">
            Ce que montrent les copies
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-soft">
            Chaque piste s’appuie sur un extrait exact d’une réponse de l’élève
            et sur une notion du programme 2026‑2027. Une note seule ne produit
            jamais de recommandation, et vous gardez la décision.
          </p>
        </div>
        {toAnalyze.length > 0 && snapshot?.aiConfigured && (
          <Button disabled={busyId !== null} onClick={() => void analyze()}>
            {busyId === "next"
              ? "Analyse en cours…"
              : `Analyser la copie la plus récente (${toAnalyze.length} en attente)`}
          </Button>
        )}
      </div>

      {loadError && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-border p-4 text-sm"
        >
          <p>{loadError}</p>
          <Button
            className="mt-3"
            variant="secondary"
            onClick={() => void refresh()}
          >
            Réessayer
          </Button>
        </div>
      )}
      {!snapshot && !loadError && (
        <div className="mt-4">
          <SectionLoading label="Chargement du suivi…" />
        </div>
      )}

      {snapshot && (
        <div className="mt-5 space-y-6">
          {!snapshot.aiConfigured && (
            <p className="rounded-md bg-watch-soft p-3 text-sm text-watch">
              L’analyse automatique n’est pas activée sur ce serveur. Les copies
              saisies restent enregistrées et pourront être analysées plus tard.
            </p>
          )}

          <StudentNextSteps snapshot={snapshot} studentId={studentId} />

          {snapshot.notions.length > 0 && (
            <div id="notions-suivies" className="scroll-mt-6">
              <h3 className="text-sm font-semibold text-ink">
                Notions suivies dans le temps
              </h3>
              <p className="mt-0.5 text-xs text-ink-soft">
                « Sans erreur observée » signifie qu’une question portant sur la
                notion a été analysée sans erreur ; ce n’est pas une maîtrise
                acquise.
              </p>
              <NotionLegend />
              <ul className="mt-2 divide-y divide-border rounded-[var(--radius-md)] border border-border">
                {snapshot.notions.map((notion) => (
                  <li
                    key={notion.code}
                    className="grid gap-2 px-4 py-3 text-sm lg:grid-cols-[minmax(0,14rem)_1fr] lg:gap-4"
                  >
                    <p className="font-medium text-ink">{notion.title}</p>
                    <ol className="flex flex-wrap gap-1.5">
                      {notion.observations.map((observation) => {
                        const state = observationState(observation);
                        return (
                          <li
                            key={`${observation.assessmentId}-${observation.kind}`}
                          >
                            <Link
                              title={observation.assessmentTitle}
                              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs hover:border-border-strong hover:bg-paper ${OBSERVATION_STYLE[state].chip}`}
                              href={`/app/evaluations/${observation.assessmentId}?eleve=${studentId}#copies`}
                            >
                              <span
                                aria-hidden="true"
                                className={`h-2 w-2 shrink-0 rounded-full ${OBSERVATION_STYLE[state].dot}`}
                              />
                              <span className="tabular-nums">
                                {formatDateShort(observation.assessmentDate)}
                              </span>
                              <span aria-hidden="true">·</span>
                              {OBSERVATION_STYLE[state].label}
                              <span className="sr-only">
                                {" "}
                                — {observation.assessmentTitle}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ol>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {confirmed.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Observations confirmées ({confirmed.length})
              </h3>
              <div className="mt-3 space-y-3">
                {confirmed.map((item) => (
                  <RecommendationCard
                    key={item.id}
                    recommendation={item}
                    busy={busyId !== null}
                    onDecide={(decision, note) =>
                      void decide(item.id, decision, note)
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {pending.length > 0 && (
            <div id="hypotheses-a-examiner" className="scroll-mt-6">
              <h3 className="text-sm font-semibold text-ink">
                À examiner ({pending.length})
              </h3>
              <p className="mt-0.5 text-xs text-ink-soft">
                Hypothèses proposées par l’IA : elles ne sont pas des constats
                tant que vous ne les confirmez pas.
              </p>
              <div className="mt-3 space-y-3">
                {pending.map((item) => (
                  <RecommendationCard
                    key={item.id}
                    recommendation={item}
                    busy={busyId !== null}
                    onDecide={(decision, note) =>
                      void decide(item.id, decision, note)
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {snapshot.assessments.length === 0 ? (
            <p className="rounded-md bg-paper p-3 text-sm text-ink-soft">
              Aucune copie détaillée pour cet élève. Depuis une évaluation,
              ajoutez le sujet et le corrigé, puis saisissez la réponse de
              l’élève : l’analyse devient alors possible.{" "}
              <Link
                href="/app/evaluations"
                className="font-medium text-brand underline"
              >
                Ouvrir les évaluations
              </Link>
            </p>
          ) : (
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Copies détaillées
              </h3>
              <ul className="mt-2 divide-y divide-border rounded-[var(--radius-md)] border border-border">
                {snapshot.assessments.map((assessment) => (
                  <li
                    key={assessment.assessmentId}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/app/evaluations/${assessment.assessmentId}?eleve=${studentId}#copies`}
                        className="font-medium text-brand hover:underline"
                      >
                        {assessment.title}
                      </Link>
                      <p className="text-xs text-ink-soft">
                        {formatDate(assessment.date)} ·{" "}
                        {assessment.answeredCount > 1
                          ? `${assessment.answeredCount} réponses saisies`
                          : `${assessment.answeredCount} réponse saisie`}{" "}
                        sur {assessment.questionCount} ·{" "}
                        {assessment.answeredCount === 0
                          ? "pas de réponse saisie"
                          : assessment.status
                            ? `analyse : ${ANALYSIS_STATUS_LABEL[assessment.status]}`
                            : "pas encore analysée"}
                      </p>
                      {assessment.status === "insufficient_evidence" &&
                        assessment.reason && (
                          <p className="mt-0.5 text-xs text-ink-soft">
                            {assessment.reason}
                          </p>
                        )}
                    </div>
                    {assessment.needsAnalysis && snapshot.aiConfigured && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId !== null}
                        onClick={() => void analyze(assessment.assessmentId)}
                      >
                        {busyId === assessment.assessmentId
                          ? "Analyse…"
                          : "Analyser"}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {snapshot.history.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-medium text-ink-soft">
                Historique : hypothèses écartées ou remplacées (
                {snapshot.history.length})
              </summary>
              <div className="mt-3 space-y-3">
                {snapshot.history.map((item) => (
                  <RecommendationCard
                    key={item.id}
                    recommendation={item}
                    busy={busyId === item.id}
                    // A dismissal can be revisited; superseded hypotheses are frozen.
                    onDecide={
                      item.status === "dismissed"
                        ? (decision, note) =>
                            void decide(item.id, decision, note)
                        : undefined
                    }
                  />
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {message && (
        <div className="mt-4">
          <Feedback tone={message.tone === "error" ? "error" : "success"}>
            {message.text}
          </Feedback>
        </div>
      )}
    </section>
  );
}
