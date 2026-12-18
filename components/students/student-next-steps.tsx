"use client";

import { useMemo } from "react";
import {
  insightInputFromSnapshot,
  NOTION_STATUS_LABEL,
  studentPlan,
} from "@/lib/pedagogy/insights";
import type { PedagogicalSnapshot } from "@/lib/pedagogy/types";
import { RemediationDetails } from "@/components/students/remediation-details";
import { formatDate } from "@/lib/utils";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n > 1 ? many : one}`;

/**
 * The student's next steps, ordered from the teacher's own decisions:
 * persistent confirmed difficulties first, a prerequisite before the notions
 * that depend on it, each with the catalogue remediation and its check.
 */
export function StudentNextSteps({
  snapshot,
  studentId,
}: {
  snapshot: PedagogicalSnapshot;
  studentId: string;
}) {
  const plan = useMemo(
    () => studentPlan(insightInputFromSnapshot(snapshot, studentId), studentId),
    [snapshot, studentId],
  );
  if (
    !plan.priorities.length &&
    !plan.toDecide.length &&
    !plan.withoutErrorSince.length
  )
    return null;

  return (
    <section
      id="prochaines-etapes"
      aria-labelledby="next-steps-title"
      className="scroll-mt-6"
    >
      <h3 id="next-steps-title" className="text-sm font-semibold text-ink">
        Prochaines étapes proposées
      </h3>
      <p className="mt-0.5 text-xs text-ink-soft">
        Ordonnées à partir des observations que vous avez confirmées : erreurs
        confirmées à plusieurs reprises d’abord, prérequis avant les notions
        qui en dépendent. Une proposition, pas une décision.
      </p>

      {plan.toDecide.length > 0 && (
        <p className="mt-2 text-sm">
          <span className="font-medium">À décider d’abord :</span>{" "}
          {plan.toDecide
            .map(
              (item) =>
                `${plural(item.count, "hypothèse", "hypothèses")} sur « ${item.notionTitle} »`,
            )
            .join(" · ")}
          .{" "}
          <a href="#hypotheses-a-examiner" className="font-medium text-brand underline">
            Voir les hypothèses
          </a>
        </p>
      )}

      {plan.priorities.length > 0 && (
        <>
          <ol className="mt-2 divide-y divide-border rounded-[var(--radius-md)] border border-border">
            {plan.priorities.map((priority, index) => (
              <li
                key={priority.notionCode}
                className="px-4 py-3 text-sm"
                data-priority={priority.notionCode}
              >
                <p className="font-medium text-ink">
                  {index + 1}. {priority.notionTitle}
                </p>
                <p className="text-ink-soft">
                  {NOTION_STATUS_LABEL[priority.status]}
                  {priority.reappeared &&
                    " · revenue après une question sans erreur observée"}
                  {priority.pendingSinceConfirmed &&
                    " · une hypothèse plus récente attend votre décision"}
                </p>
                <p className="mt-1 text-ink-soft">
                  Fondé sur :{" "}
                  {priority.because
                    .map(
                      (item) =>
                        `${item.assessmentTitle} (${formatDate(item.assessmentDate)})`,
                    )
                    .join(" · ")}
                </p>
                {priority.beforeNotions.length > 0 && (
                  <p className="mt-2">
                    Prérequis à reprendre avant «{" "}
                    {priority.beforeNotions.join(" », « ")} ».
                  </p>
                )}
                {priority.typicalErrors[0] && (
                  <p className="mt-2">
                    <span className="font-medium">Erreur type :</span>{" "}
                    {priority.typicalErrors[0].text}
                  </p>
                )}
                {priority.remediations[0] && (
                  <div className="mt-2 border-l-2 border-border pl-3">
                    <RemediationDetails remediation={priority.remediations[0]} />
                  </div>
                )}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-ink-soft">
            Pour vérifier une piste : l’exercice de vérification s’il existe,
            puis une question sur la notion dans une prochaine évaluation.
          </p>
        </>
      )}
      {plan.otherActiveCount > 0 && (
        <p className="mt-2 text-sm text-ink-soft">
          Et {plural(plan.otherActiveCount, "autre notion", "autres notions")}{" "}
          avec une erreur confirmée, à reprendre ensuite.
        </p>
      )}

      {plan.withoutErrorSince.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-medium">Aucune erreur observée depuis la confirmation</p>
          <ul className="mt-1 space-y-0.5 text-sm text-ink-soft">
            {plan.withoutErrorSince.map((item) => (
              <li key={item.notionCode}>
                {item.notionTitle} : depuis {item.since.assessmentTitle} (
                {formatDate(item.since.assessmentDate)}), sur{" "}
                {plural(item.assessmentCount, "évaluation", "évaluations")}.
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-ink-soft">
            À confirmer : ce n’est pas une maîtrise acquise.
          </p>
        </div>
      )}
    </section>
  );
}
