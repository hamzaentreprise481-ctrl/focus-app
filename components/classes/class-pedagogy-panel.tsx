"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { loadClassPedagogy } from "@/app/(teacher)/app/pedagogy-actions";
import type { ClassPedagogyInsights, NeedGroup } from "@/lib/pedagogy/insights";
import { RemediationDetails } from "@/components/students/remediation-details";
import { Button } from "@/components/ui/button";
import { SectionLoading } from "@/components/ui/feedback";
import { formatDate, studentPath } from "@/lib/utils";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n > 1 ? many : one}`;

type Names = (studentId: string) => string;

/** A count cell: a quiet dash for zero, still read as « 0 » by screen readers. */
function count(n: number): ReactNode {
  if (n) return n;
  return (
    <>
      <span aria-hidden="true" className="text-muted">—</span>
      <span className="sr-only">0</span>
    </>
  );
}

/**
 * A shadow on the right edge while more columns sit off-screen: the white
 * band scrolls with the content and covers the shadow once the end is reached.
 */
const SCROLL_CUE: CSSProperties = {
  background:
    "linear-gradient(to left, var(--color-surface) 30%, rgba(255, 255, 255, 0)) right center / 48px 100% no-repeat local, " +
    "radial-gradient(farthest-side at 100% 50%, rgba(18, 23, 34, 0.16), rgba(18, 23, 34, 0)) right center / 14px 100% no-repeat scroll, " +
    "var(--color-surface)",
};

const NUM_HEAD = "px-3 py-3 text-right align-bottom font-medium";
const NUM_CELL = "px-3 py-2.5 text-right tabular-nums";
const ROW_HEAD = "sticky left-0 z-[1] bg-surface px-4 py-2.5 text-left font-normal";
const CORNER_HEAD = "sticky left-0 z-20 bg-surface px-4 py-3 text-left align-bottom font-medium";

function StudentLinks({
  ids,
  classId,
  nameOf,
}: {
  ids: string[];
  classId: string;
  nameOf: Names;
}) {
  const sorted = [...ids].sort((a, b) =>
    nameOf(a).localeCompare(nameOf(b), "fr"),
  );
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {sorted.map((id) => (
        <li key={id}>
          <Link
            href={studentPath(id, classId, "#prochaines-etapes")}
            className="font-medium text-brand underline-offset-2 hover:underline"
          >
            {nameOf(id)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function GroupCard({
  group,
  notReassessedIds,
  wide,
  classId,
  nameOf,
}: {
  group: NeedGroup;
  /** Group students whose confirmed error has not been reassessed yet. */
  notReassessedIds: string[];
  /** Alone in its row: students on the left, remediation on the right. */
  wide: boolean;
  classId: string;
  nameOf: Names;
}) {
  const everyoneToRecheck =
    notReassessedIds.length > 0 && notReassessedIds.length === group.studentIds.length;
  const students = (
    <div>
      <StudentLinks ids={group.studentIds} classId={classId} nameOf={nameOf} />
      {group.persistentStudentIds.length > 0 && (
        <p className="mt-2 text-sm text-ink-soft">
          Dont {group.persistentStudentIds.length} avec une erreur confirmée sur
          plusieurs évaluations.
        </p>
      )}
      {notReassessedIds.length > 0 && (
        <p className="mt-2 text-sm text-ink-soft">
          {everyoneToRecheck
            ? "Pas encore réévalué sur cette notion : à revérifier dans une prochaine évaluation."
            : `Pas encore réévalués sur cette notion : ${notReassessedIds.map(nameOf).sort().join(", ")}.`}
        </p>
      )}
      {group.prerequisitesFirst.map((prerequisite) => (
        <p
          key={prerequisite.code}
          className="mt-3 rounded-lg bg-paper p-2 text-sm"
        >
          Commencer par le prérequis « {prerequisite.title} » pour{" "}
          {prerequisite.studentIds.map(nameOf).sort().join(", ")} : une erreur
          y est aussi confirmée.
        </p>
      ))}
      {group.typicalErrors.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Erreur type relevée
          </p>
          <ul className="mt-1 space-y-1 text-sm">
            {group.typicalErrors.slice(0, 2).map((error) => (
              <li key={error.code}>
                {error.text}{" "}
                <span className="text-ink-soft">
                  ({plural(error.studentCount, "élève", "élèves")})
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
  const remediations = group.remediations.length > 0 && (
    <div className="space-y-3">
      {group.remediations.map((remediation) => (
        <RemediationDetails key={remediation.code} remediation={remediation} />
      ))}
    </div>
  );
  return (
    <article
      className="rounded-xl border border-border bg-surface p-4 sm:p-5"
      data-need-group={group.notionCode}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="font-semibold">{group.notionTitle}</h4>
        <span className="text-sm text-ink-soft">
          {plural(group.studentIds.length, "élève", "élèves")}
        </span>
      </div>
      <div
        className={
          wide && remediations
            ? "mt-3 grid gap-x-8 gap-y-4 lg:grid-cols-2"
            : "mt-3 space-y-4"
        }
      >
        {students}
        {remediations}
      </div>
    </article>
  );
}

export function ClassPedagogyPanel({
  classId,
  studentNames,
}: {
  classId: string;
  studentNames: Record<string, string>;
}) {
  const [insights, setInsights] = useState<ClassPedagogyInsights | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nameOf = useCallback(
    (id: string) => studentNames[id] ?? "Élève",
    [studentNames],
  );

  const load = useCallback(async () => {
    try {
      const result = await loadClassPedagogy(classId);
      if (result.ok) {
        setError(null);
        setInsights(result.insights);
      } else setError(result.error);
    } catch {
      setError("Le pilotage pédagogique n’a pas pu être chargé.");
    }
  }, [classId]);

  useEffect(() => {
    let cancelled = false;
    loadClassPedagogy(classId)
      .then((result) => {
        if (cancelled) return;
        if (result.ok) setInsights(result.insights);
        else setError(result.error);
      })
      .catch(() => {
        if (!cancelled)
          setError("Le pilotage pédagogique n’a pas pu être chargé.");
      });
    return () => {
      cancelled = true;
    };
  }, [classId]);

  const confirmedNotions = insights?.notions.filter(
    (notion) => notion.activeStudentIds.length > 0,
  );
  // A notion that already has a need group says « not reassessed yet » inside
  // its card; only the other notions are listed under « à revérifier ».
  const groupCodes = new Set(insights?.groups.map((group) => group.notionCode));
  const reassessOutsideGroups =
    insights?.reassess.filter((item) => !groupCodes.has(item.code)) ?? [];
  const notReassessedOf = (code: string) =>
    insights?.reassess.find((item) => item.code === code)?.studentIds ?? [];

  return (
    <section aria-labelledby="class-pedagogy-title">
      <h2 id="class-pedagogy-title" className="text-lg font-semibold">
        Pilotage pédagogique
      </h2>
      <p className="mt-1 max-w-3xl text-sm text-ink-soft">
        En mathématiques, à partir de vos décisions sur les copies analysées :
        difficultés partagées, groupes de besoin possibles et notions à
        revérifier. Seules les observations que vous avez confirmées comptent ;
        aucune note n’intervient. Vous restez seul juge des regroupements.
      </p>

      {error && (
        <div role="alert" className="mt-4 rounded-xl border border-border bg-surface p-4 text-sm">
          <p>{error}</p>
          <Button className="mt-3" variant="secondary" onClick={() => void load()}>
            Réessayer
          </Button>
        </div>
      )}
      {!insights && !error && (
        <div className="mt-4 rounded-xl border border-border bg-surface p-4">
          <SectionLoading label="Chargement du pilotage…" />
        </div>
      )}

      {insights && (
        <div className="mt-2 space-y-6">
          {insights.notions.length > 0 && (
            <p className="text-sm text-ink-soft">
              Basé sur {plural(insights.analysedAssessmentCount, "évaluation analysée", "évaluations analysées")}.
              {insights.pendingDecisionCount > 0 &&
                ` ${plural(insights.pendingDecisionCount, "hypothèse attend", "hypothèses attendent")} votre décision et ne compte${insights.pendingDecisionCount > 1 ? "nt" : ""} pas encore.`}
            </p>
          )}

          {!insights.notions.length ? (
            <p className="rounded-xl border border-border bg-surface p-4 text-sm text-ink-soft">
              Rien à piloter pour l’instant : cette lecture apparaît dès que des
              copies de mathématiques ont été analysées et que vous avez
              confirmé ou écarté les hypothèses proposées.{" "}
              <Link href="/app/evaluations" className="font-medium text-brand underline">
                Ouvrir les évaluations
              </Link>
            </p>
          ) : (
            <>
              <div>
                <h3 className="text-base font-semibold">Groupes de besoin proposés</h3>
                <p className="mt-0.5 text-sm text-ink-soft">
                  Proposés dès {insights.rules.minGroupSize} élèves partageant une
                  erreur confirmée encore active sur la même notion. Remédiations
                  issues du catalogue FOCUS, à adapter.
                </p>
                {insights.groups.length ? (
                  <div
                    className={
                      insights.groups.length > 1
                        ? "mt-3 grid gap-4 lg:grid-cols-2"
                        : "mt-3"
                    }
                  >
                    {insights.groups.map((group) => (
                      <GroupCard
                        key={group.notionCode}
                        group={group}
                        notReassessedIds={notReassessedOf(group.notionCode)}
                        wide={insights.groups.length === 1}
                        classId={classId}
                        nameOf={nameOf}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 rounded-xl border border-border bg-surface p-4 text-sm text-ink-soft">
                    Aucune difficulté confirmée n’est partagée par{" "}
                    {insights.rules.minGroupSize} élèves ou plus : le suivi reste
                    individuel (voir les fiches élèves).
                  </p>
                )}
              </div>

              {reassessOutsideGroups.length > 0 && (
                <div>
                  <h3 className="text-base font-semibold">
                    {insights.groups.length
                      ? "Autres notions à revérifier"
                      : "À revérifier dans une prochaine évaluation"}
                  </h3>
                  <p className="mt-0.5 text-sm text-ink-soft">
                    Notions où une erreur confirmée n’a pas encore été
                    réévaluée. Une question sur la notion permettra de voir si
                    l’erreur se maintient.
                  </p>
                  <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-surface">
                    {reassessOutsideGroups.map((item) => (
                      <li key={item.code} className="px-4 py-3">
                        <p className="text-sm font-medium">
                          {item.title}{" "}
                          <span className="font-normal text-ink-soft">
                            · {plural(item.studentIds.length, "élève", "élèves")}
                          </span>
                        </p>
                        <div className="mt-1">
                          <StudentLinks ids={item.studentIds} classId={classId} nameOf={nameOf} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {insights.followUp.length > 0 && (
                <div>
                  <h3 className="text-base font-semibold">Suivi après confirmation</h3>
                  <p className="mt-0.5 text-sm text-ink-soft">
                    Pour chaque notion où une erreur a été confirmée : ce que
                    montrent les copies analysées depuis. Ce suivi ne mesure pas
                    l’effet d’une intervention précise, et « aucune erreur
                    observée » n’est pas une maîtrise.
                  </p>
                  <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-surface">
                    {insights.followUp.map((row) => {
                      const outcomes = [
                        { n: row.withoutErrorSince, label: "sans erreur observée depuis" },
                        { n: row.errorAgain, label: "avec l’erreur de nouveau confirmée" },
                        { n: row.awaitingDecision, label: "avec une nouvelle hypothèse à décider" },
                        {
                          n: row.notReassessed,
                          label: row.notReassessed > 1 ? "pas encore réévalués" : "pas encore réévalué",
                        },
                      ].filter((outcome) => outcome.n > 0);
                      return (
                        <li key={row.code} className="px-4 py-3 text-sm">
                          <p>
                            <span className="font-medium">{row.title}</span>
                            <span className="text-ink-soft">
                              {" "}· erreur confirmée chez{" "}
                              {plural(row.confirmedStudentCount, "élève", "élèves")}
                            </span>
                          </p>
                          {outcomes.length > 0 && (
                            <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-ink-soft">
                              {outcomes.map((outcome) => (
                                <li key={outcome.label}>
                                  <span className="font-semibold tabular-nums text-ink">
                                    {outcome.n}
                                  </span>{" "}
                                  {outcome.label}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <details className="insights-disclosure rounded-xl border border-border bg-surface px-4 sm:px-5">
                <summary className="flex items-center justify-between gap-4 rounded-lg py-3">
                  <span>
                    <span className="block text-base font-semibold">
                      Toutes les notions observées ({insights.notions.length})
                    </span>
                    <span className="mt-0.5 block text-sm font-normal text-ink-soft">
                      {confirmedNotions?.length
                        ? `${plural(confirmedNotions.length, "notion porte", "notions portent")} au moins une erreur confirmée encore active.`
                        : "Aucune erreur confirmée encore active."}
                    </span>
                  </span>
                  <ChevronDown size={20} aria-hidden="true" className="shrink-0 text-ink-soft" />
                </summary>
                <div
                  role="region"
                  aria-label="Notions observées, défilement horizontal et vertical"
                  tabIndex={0}
                  style={SCROLL_CUE}
                  className="mb-4 table-scroll rounded-xl border border-border"
                >
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="sticky top-0 z-10 bg-surface">
                      <tr className="border-b border-border text-[11px] uppercase tracking-[0.06em] text-muted">
                        <th scope="col" className={CORNER_HEAD}>Notion</th>
                        <th scope="col" className={NUM_HEAD}>Erreur confirmée active</th>
                        <th scope="col" className={NUM_HEAD}>Hypothèses à décider</th>
                        <th scope="col" className={NUM_HEAD}>Élèves observés</th>
                        <th scope="col" className="px-3 py-3 text-left align-bottom font-medium">Dernière évaluation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {insights.notions.map((row) => (
                        <tr key={row.code} className="border-b border-border last:border-0">
                          <th scope="row" className={ROW_HEAD}>{row.title}</th>
                          <td className={NUM_CELL}>{count(row.activeStudentIds.length)}</td>
                          <td className={NUM_CELL}>{count(row.pendingStudentIds.length)}</td>
                          <td className={NUM_CELL}>{count(row.observedStudentIds.length)}</td>
                          <td className="px-3 py-2.5">
                            {row.lastAssessmentDate ? formatDate(row.lastAssessmentDate) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </div>
      )}
    </section>
  );
}
