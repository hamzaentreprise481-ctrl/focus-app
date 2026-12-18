import type { SuggestedRemediation } from "@/lib/pedagogy/insights";

/** A catalogue remediation: title, steps and its check exercise. */
export function RemediationDetails({
  remediation,
}: {
  remediation: SuggestedRemediation;
}) {
  return (
    <div className="text-sm">
      <p>
        <span className="font-medium">{remediation.title}</span>
        <span className="text-ink-soft">
          {remediation.targetsMatchedError
            ? " · cible l’erreur type relevée"
            : " · piste générale pour la notion (aucune erreur type identifiée)"}
        </span>
      </p>
      {remediation.text && (
        <p className="mt-0.5 text-ink-soft">{remediation.text}</p>
      )}
      {remediation.check && (
        <details className="mt-1">
          <summary className="cursor-pointer text-xs font-medium text-brand">
            Exercice de vérification
          </summary>
          <p className="mt-1 text-xs text-ink-soft">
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
