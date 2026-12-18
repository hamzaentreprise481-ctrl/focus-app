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
    <div
      id="prochaines-etapes"
      className="scroll-mt-6 rounded-xl border border-border bg-paper p-4"
      aria-labelledby="next-steps-title"
      role="region"
    >
      <h3 id="next-steps-title" className="text-base font-semibold">
        Prochaines étapes proposées
      </h3>
      <p className="mt-0.5 text-xs text-ink-soft">
        Ordonnées à partir des observations que vous avez confirmées : erreurs
        confirmées à plusieurs reprises d’abord, prérequis avant les notions
        qui en dépendent. Une proposition, pas une décision.
      </p>

      {plan.toDecide.length > 0 && (
        <p className="mt-3 text-sm">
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
        <ol className="mt-3 space-y-3">
          {plan.priorities.map((priority, index) => (
            <li
              key={priority.notionCode}
              className="rounded-lg border border-border bg-surface p-3"
              data-priority={priority.notionCode}
            >
              <p className="text-sm font-semibold">
                {index + 1}. {priority.notionTitle}
              </p>
              <p className="text-xs text-ink-soft">
                {NOTION_STATUS_LABEL[priority.status]}
                {priority.reappeared &&
                  " · revenue après une question sans erreur observée"}
                {priority.pendingSinceConfirmed &&
                  " · une hypothèse plus récente attend votre décision"}
              </p>
              {priority.beforeNotions.length > 0 && (
                <p className="mt-1 text-sm">
                  Prérequis à reprendre avant «{" "}
                  {priority.beforeNotions.join(" », « ")} ».
                </p>
              )}
              <p className="mt-1 text-xs text-ink-soft">
                Fondé sur :{" "}
                {priority.because
                  .map(
                    (item) =>
                      `${item.assessmentTitle} (${formatDate(item.assessmentDate)})`,
                  )
                  .join(" · ")}
              </p>
              {priority.typicalErrors[0] && (
                <p className="mt-2 text-sm">
                  <span className="font-medium">Erreur type :</span>{" "}
                  {priority.typicalErrors[0].text}
                </p>
              )}
              {priority.remediations[0] && (
                <div className="mt-2">
                  <RemediationDetails remediation={priority.remediations[0]} />
                </div>
              )}
              <p className="mt-2 text-xs text-ink-soft">
                Pour vérifier : l’exercice de vérification s’il existe, puis une
                question sur cette notion dans une prochaine évaluation.
              </p>
            </li>
          ))}
        </ol>
      )}
      {plan.otherActiveCount > 0 && (
        <p className="mt-2 text-xs text-ink-soft">
          Et {plural(plan.otherActiveCount, "autre notion", "autres notions")}{" "}
          avec une erreur confirmée, à reprendre ensuite.
        </p>
      )}

      {plan.withoutErrorSince.length > 0 && (
        <div className="mt-3">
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
    </div>
  );
}
