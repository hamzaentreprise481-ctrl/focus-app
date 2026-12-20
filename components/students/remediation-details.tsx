import { ChevronDown } from "lucide-react";
import type { SuggestedRemediation } from "@/lib/pedagogy/insights";

/**
 * A catalogue remediation: what it targets, its steps and its check exercise.
 * The catalogue does not always title its remediations: a generic label then
 * stands in, never an invented title.
 */
export function RemediationDetails({
  remediation,
}: {
  remediation: SuggestedRemediation;
}) {
  return (
    <div className="text-sm">
      <p className="font-medium">
        {remediation.title || "Piste de remédiation"}
      </p>
      <p className="text-ink-soft">
        {remediation.targetsMatchedError
          ? "Cible l’erreur type relevée."
          : "Piste générale pour la notion : aucune erreur type identifiée."}
      </p>
      {remediation.text && <p className="mt-1.5">{remediation.text}</p>}
      {remediation.check && (
        <details className="insights-disclosure mt-2">
          <summary className="inline-flex items-center gap-1 rounded-md font-medium text-brand">
            Exercice de vérification
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <p className="mt-1 text-ink-soft">
            {remediation.check.prompt}
            {remediation.check.expectedAnswer
              ? ` — attendu : ${remediation.check.expectedAnswer}`
              : ""}
          </p>
        </details>
      )}
    </div>
  );
}
