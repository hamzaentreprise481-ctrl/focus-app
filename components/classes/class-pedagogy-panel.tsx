"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { loadClassPedagogy } from "@/app/(teacher)/app/pedagogy-actions";
import type { ClassPedagogyInsights, NeedGroup } from "@/lib/pedagogy/insights";
import { RemediationDetails } from "@/components/students/remediation-details";
import { Button } from "@/components/ui/button";
import { SectionLoading } from "@/components/ui/feedback";
import { formatDate, studentPath } from "@/lib/utils";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n > 1 ? many : one}`;

type Names = (studentId: string) => string;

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
  classId,
  nameOf,
}: {
  group: NeedGroup;
  classId: string;
  nameOf: Names;
}) {
  return (
    <article
      className="rounded-xl border border-border bg-surface p-4"
      data-need-group={group.notionCode}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-semibold">{group.notionTitle}</h4>
        <span className="text-sm text-ink-soft">
          {plural(group.studentIds.length, "élève", "élèves")}
        </span>
      </div>
      {group.persistentStudentIds.length > 0 && (
        <p className="mt-1 text-xs text-ink-soft">
          Dont {group.persistentStudentIds.length} avec une erreur confirmée sur
          plusieurs évaluations.
        </p>
      )}
      <div className="mt-3">
        <StudentLinks ids={group.studentIds} classId={classId} nameOf={nameOf} />
      </div>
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
      {group.remediations.length > 0 && (
        <div className="mt-3 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Piste de remédiation du catalogue
          </p>
          {group.remediations.map((remediation) => (
            <RemediationDetails key={remediation.code} remediation={remediation} />
          ))}
        </div>
      )}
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

  return (
    <section
      aria-labelledby="class-pedagogy-title"
      className="rounded-xl border border-border bg-surface p-5 sm:p-6"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
        Aide à la décision · Mathématiques
      </p>
      <h2 id="class-pedagogy-title" className="mt-2 text-xl font-medium">
        Pilotage pédagogique de la classe
      </h2>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-soft">
        Ce que vos décisions sur les copies analysées disent de la classe :
        difficultés partagées, groupes de besoin possibles et notions à
        revérifier. Seules les observations que vous avez confirmées comptent ;
        aucune note n’intervient. Vous restez seul juge des regroupements.
      </p>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-border p-4 text-sm">
          <p>{error}</p>
          <Button className="mt-3" variant="secondary" onClick={() => void load()}>
            Réessayer
          </Button>
        </div>
      )}
      {!insights && !error && (
        <div className="mt-4">
          <SectionLoading label="Chargement du pilotage…" />
        </div>
      )}

      {insights && (
        <div className="mt-5 space-y-7">
          {insights.notions.length > 0 && (
          <p className="text-xs text-ink-soft">
            Basé sur {plural(insights.analysedAssessmentCount, "évaluation analysée", "évaluations analysées")}.
            {insights.pendingDecisionCount > 0 &&
              ` ${plural(insights.pendingDecisionCount, "hypothèse attend", "hypothèses attendent")} votre décision et ne compte${insights.pendingDecisionCount > 1 ? "nt" : ""} pas encore.`}
          </p>
          )}

          {!insights.notions.length ? (
            <p className="rounded-lg bg-paper p-3 text-sm text-ink-soft">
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
                <p className="mt-0.5 text-xs text-ink-soft">
                  Proposés dès {insights.rules.minGroupSize} élèves partageant une
                  erreur confirmée encore active sur la même notion. Remédiations
                  issues du catalogue FOCUS, à adapter.
                </p>
                {insights.groups.length ? (
                  <div className="mt-3 grid gap-4 lg:grid-cols-2">
                    {insights.groups.map((group) => (
                      <GroupCard
                        key={group.notionCode}
                        group={group}
                        classId={classId}
                        nameOf={nameOf}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-ink-soft">
                    Aucune difficulté confirmée n’est partagée par{" "}
                    {insights.rules.minGroupSize} élèves ou plus : le suivi reste
                    individuel (voir les fiches élèves).
                  </p>
                )}
              </div>

              {insights.reassess.length > 0 && (
                <div>
                  <h3 className="text-base font-semibold">À revérifier dans une prochaine évaluation</h3>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    Notions où une erreur confirmée n’a pas encore été
                    réévaluée. Une question sur la notion permettra de voir si
                    l’erreur se maintient.
                  </p>
                  <ul className="mt-3 divide-y divide-border rounded-[var(--radius-md)] border border-border">
                    {insights.reassess.map((item) => (
                      <li key={item.code} className="p-3">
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
                  <p className="mt-0.5 text-xs text-ink-soft">
                    Pour chaque élève dont une erreur a été confirmée : ce que
                    montrent les copies analysées depuis. Ce suivi ne mesure pas
                    l’effet d’une intervention précise, et « aucune erreur
                    observée » n’est pas une maîtrise.
                  </p>
                  <div
                    role="region"
                    aria-label="Suivi après confirmation, défilement horizontal et vertical"
                    tabIndex={0}
                    className="mt-3 table-scroll rounded-[var(--radius-lg)] border border-border bg-surface"
                  >
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead className="sticky top-0 z-10 bg-surface">
                        <tr className="border-b border-border text-[11px] uppercase tracking-[0.06em] text-muted">
                          <th scope="col" className="px-4 py-3 font-medium">Notion</th>
                          <th scope="col" className="px-3 py-3 font-medium">Erreur confirmée</th>
                          <th scope="col" className="px-3 py-3 font-medium">Aucune erreur observée depuis</th>
                          <th scope="col" className="px-3 py-3 font-medium">Erreur de nouveau confirmée</th>
                          <th scope="col" className="px-3 py-3 font-medium">Nouvelle hypothèse à décider</th>
                          <th scope="col" className="px-3 py-3 font-medium">Pas encore réévalué</th>
                        </tr>
                      </thead>
                      <tbody>
                        {insights.followUp.map((row) => (
                          <tr key={row.code} className="border-b border-border last:border-0">
                            <th scope="row" className="px-4 py-2.5 text-left font-normal">{row.title}</th>
                            <td className="px-3 py-2.5">{plural(row.confirmedStudentCount, "élève", "élèves")}</td>
                            <td className="px-3 py-2.5">{row.withoutErrorSince}</td>
                            <td className="px-3 py-2.5">{row.errorAgain}</td>
                            <td className="px-3 py-2.5">{row.awaitingDecision}</td>
                            <td className="px-3 py-2.5">{row.notReassessed}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <details className="insights-disclosure border-t border-border pt-3">
                <summary className="cursor-pointer rounded-lg py-2 text-base font-semibold">
                  Toutes les notions observées ({insights.notions.length})
                </summary>
                <p className="mt-1 text-xs text-ink-soft">
                  {confirmedNotions?.length
                    ? `${plural(confirmedNotions.length, "notion porte", "notions portent")} au moins une erreur confirmée encore active.`
                    : "Aucune erreur confirmée encore active."}
                </p>
                <div
                  role="region"
                  aria-label="Notions observées, défilement horizontal et vertical"
                  tabIndex={0}
                  className="mt-3 table-scroll rounded-[var(--radius-lg)] border border-border bg-surface"
                >
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="sticky top-0 z-10 bg-surface">
                      <tr className="border-b border-border text-[11px] uppercase tracking-[0.06em] text-muted">
                        <th scope="col" className="px-4 py-3 font-medium">Notion</th>
                        <th scope="col" className="px-3 py-3 font-medium">Erreur confirmée active</th>
                        <th scope="col" className="px-3 py-3 font-medium">Hypothèses à décider</th>
                        <th scope="col" className="px-3 py-3 font-medium">Élèves observés</th>
                        <th scope="col" className="px-3 py-3 font-medium">Dernière évaluation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {insights.notions.map((row) => (
                        <tr key={row.code} className="border-b border-border last:border-0">
                          <th scope="row" className="px-4 py-2.5 text-left font-normal">{row.title}</th>
                          <td className="px-3 py-2.5">{row.activeStudentIds.length}</td>
                          <td className="px-3 py-2.5">{row.pendingStudentIds.length}</td>
                          <td className="px-3 py-2.5">{row.observedStudentIds.length}</td>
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
