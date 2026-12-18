"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CONFIDENCE_LABEL,
  type ClassOverview,
  type StudentAnalysis,
} from "@/lib/analysis";
import type { EvaluationDataset } from "@/lib/types";
import { formatDate, plural, studentPath } from "@/lib/utils";

const EVALUATION_LIMIT = 5;

const GROUPS: {
  key: keyof ClassOverview["groups"];
  title: string;
  hint: string;
  empty: string;
}[] = [
  {
    key: "toExamine",
    title: "À examiner",
    hint: "Un signal précis à vérifier avec l’élève.",
    empty: "Aucun signal à examiner dans les données actuelles.",
  },
  {
    key: "toFollow",
    title: "À suivre",
    hint: "Un changement à confirmer à la prochaine évaluation.",
    empty: "Rien de particulier à suivre pour l’instant.",
  },
  {
    key: "improving",
    title: "En progrès",
    hint: "Une amélioration récente, à valoriser et à confirmer.",
    empty: "Aucune progression nette encore visible.",
  },
  {
    key: "insufficient",
    title: "Recul insuffisant",
    hint: "Moins de deux évaluations notées : pas encore de lecture.",
    empty: "Chaque élève a au moins deux évaluations notées.",
  },
];

/** Why a student is listed: the rising competencies when the pattern
 *  itself (e.g. "stable") does not say it. */
function reasonFor(
  group: keyof ClassOverview["groups"],
  analysis: StudentAnalysis,
) {
  if (group !== "improving" || analysis.pattern === "progression_recente")
    return analysis.summary;
  const rising = analysis.skillMasteries.filter(
    (m) => m.trend === "hausse" && m.testedCount >= 2,
  );
  return `Niveau en hausse entre la première et la dernière observation : ${rising.map((m) => `« ${m.name} »`).join(", ")}.`;
}

function StudentLine({
  analysis,
  reason,
}: {
  analysis: StudentAnalysis;
  reason: string;
}) {
  return (
    <li>
      <Link
        href={studentPath(analysis.studentId, analysis.classId)}
        className="block rounded-md px-2 py-1.5 hover:bg-paper focus-visible:bg-paper"
      >
        <span className="font-medium text-brand">{analysis.name}</span>
        <span className="block text-xs leading-relaxed text-ink-soft">
          {reason}
        </span>
      </Link>
    </li>
  );
}

export function ClassStudentGroups({ overview }: { overview: ClassOverview }) {
  const [expanded, setExpanded] = useState<string[]>([]);
  return (
    <section aria-labelledby="groups-title" className="panel">
      <h2 id="groups-title" className="text-lg font-semibold">
        Où porter son attention
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        Regroupements issus de règles explicites sur les notes et les
        compétences renseignées, sans classement des élèves. À confirmer avec
        votre connaissance de la classe.
      </p>
      {/* items-start: an empty group keeps its own, short height. */}
      <div className="mt-4 grid items-start gap-4 md:grid-cols-2">
        {GROUPS.map(({ key, title, hint, empty }) => {
          const list = overview.groups[key];
          const isExpanded = expanded.includes(key);
          const shown = isExpanded ? list : list.slice(0, 5);
          return (
            <div
              key={key}
              className={
                list.length
                  ? "rounded-md border border-border p-4"
                  : "rounded-md border border-dashed border-border px-4 py-3"
              }
              data-group={key}
            >
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-[15px] font-semibold">{title}</h3>
                <span className="text-sm text-ink-soft">
                  {plural(list.length, "élève", "élèves")}
                </span>
              </div>
              {list.length > 0 && (
                <p className="mt-1 text-xs text-ink-soft">{hint}</p>
              )}
              {shown.length ? (
                <ul
                  id={`class-group-${key}`}
                  className="mt-3 -mx-2 space-y-0.5 text-sm"
                >
                  {shown.map((analysis) => (
                    <StudentLine
                      key={analysis.studentId}
                      analysis={analysis}
                      reason={reasonFor(key, analysis)}
                    />
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-ink-soft">{empty}</p>
              )}
              {list.length > 5 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-3 mt-1"
                  aria-expanded={isExpanded}
                  aria-controls={`class-group-${key}`}
                  onClick={() =>
                    setExpanded((previous) =>
                      isExpanded
                        ? previous.filter((item) => item !== key)
                        : [...previous, key],
                    )
                  }
                >
                  {isExpanded
                    ? "Réduire la liste"
                    : `Voir les ${list.length} élèves`}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ClassSkillSignals({
  overview,
  dataset,
}: {
  overview: ClassOverview;
  dataset: EvaluationDataset;
}) {
  const nameOf = new Map(
    overview.studentAnalyses.map((a) => [a.studentId, a.name]),
  );
  const signals = overview.skillSignals
    .filter((signal) => signal.fragileNow > 0)
    .slice(0, 6);
  const documentedSkills = overview.skillSignals.length;
  const classSkills = new Set(
    dataset.evaluations
      .filter((e) => e.classId === overview.classInfo.id)
      .flatMap((e) => e.skillIds),
  );
  return (
    <section aria-labelledby="skills-signal-title" className="panel">
      <h2 id="skills-signal-title" className="text-lg font-semibold">
        Points à travailler dans la classe
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        Uniquement à partir des niveaux de compétence saisis, jamais déduits des
        notes. Un niveau manquant n’est pas un niveau faible.
      </p>
      {!documentedSkills ? (
        <p className="mt-4 rounded-md bg-paper p-4 text-sm text-ink-soft">
          {classSkills.size
            ? "Des compétences sont associées aux évaluations, mais aucun niveau n’a encore été saisi. Renseignez-les dans une évaluation pour faire apparaître les points à travailler."
            : "Associez des compétences à vos évaluations et renseignez les niveaux observés pour faire apparaître les points à travailler."}
        </p>
      ) : !signals.length ? (
        <p className="mt-4 rounded-md bg-paper p-4 text-sm text-ink-soft">
          Aucun niveau fragile ou non maîtrisé dans les dernières observations
          saisies (
          {plural(
            documentedSkills,
            "compétence documentée",
            "compétences documentées",
          )}
          ).
        </p>
      ) : (
        <ul className="-mx-5 -mb-5 mt-4 divide-y divide-border border-t border-border sm:-mx-6 sm:-mb-6">
          {signals.map((signal) => {
            const concerned = signal.concernedStudentIds;
            return (
              <li
                key={signal.skillId}
                className="px-5 py-4 text-sm sm:px-6"
                data-skill={signal.name}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-semibold">{signal.name}</h3>
                  <span className="text-xs text-ink-soft">
                    {CONFIDENCE_LABEL[signal.confidence]} ·{" "}
                    {plural(
                      signal.evaluationCount,
                      "évaluation",
                      "évaluations",
                    )}
                  </span>
                </div>
                <p className="mt-1 text-ink-soft">
                  {signal.fragileNow} sur{" "}
                  {plural(
                    signal.documented,
                    "élève documenté",
                    "élèves documentés",
                  )}{" "}
                  au dernier niveau fragile ou non maîtrisé
                  {signal.persistent
                    ? `, dont ${signal.persistent} sur deux observations consécutives`
                    : ""}
                  .
                  {signal.improving
                    ? ` ${plural(signal.improving, "élève progresse", "élèves progressent")} sur cette compétence.`
                    : ""}
                </p>
                <p className="mt-2 text-xs text-ink-soft">
                  <span className="font-medium text-ink">
                    Élèves concernés :{" "}
                  </span>
                  {concerned.slice(0, 8).map((id, index) => (
                    <Fragment key={id}>
                      {index > 0 && ", "}
                      <Link
                        href={studentPath(id, overview.classInfo.id)}
                        className="font-medium text-brand hover:underline"
                      >
                        {nameOf.get(id) ?? "Élève"}
                      </Link>
                    </Fragment>
                  ))}
                  {concerned.length > 8
                    ? `, et ${plural(concerned.length - 8, "autre", "autres")}`
                    : ""}
                </p>
                <p className="mt-2 text-xs text-ink-soft">
                  {signal.persistent >= 2
                    ? "Piste : un temps de reprise en petit groupe sur cette notion, puis une vérification à la prochaine évaluation qui la mobilise."
                    : "Piste : vérifier la notion avec les élèves concernés, puis comparer à la prochaine évaluation qui la mobilise."}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function ClassRecentEvaluations({
  overview,
  dataset,
}: {
  overview: ClassOverview;
  dataset: EvaluationDataset;
}) {
  const [showAll, setShowAll] = useState(false);
  const classId = overview.classInfo.id;
  const total = overview.classInfo.studentIds.length;
  const inClass = new Set(overview.classInfo.studentIds);
  const evaluations = dataset.evaluations
    .filter((e) => e.classId === classId)
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || a.name.localeCompare(b.name, "fr"),
    );
  const shown = showAll ? evaluations : evaluations.slice(0, EVALUATION_LIMIT);
  return (
    <section
      aria-labelledby="class-evaluations-title"
      className="panel overflow-hidden"
    >
      <h2 id="class-evaluations-title" className="text-lg font-semibold">
        Évaluations de la classe
      </h2>
      {evaluations.length ? (
        <div className="-mx-5 -mb-5 mt-4 border-t border-border sm:-mx-6 sm:-mb-6">
          <ul id="class-evaluations-list" className="divide-y divide-border">
            {shown.map((evaluation) => {
              const grades = dataset.rawGrades.filter(
                (g) =>
                  g.evaluationId === evaluation.id && inClass.has(g.studentId),
              );
              const absent = grades.filter((g) => g.absent).length;
              const withLevels = grades.filter(
                (g) =>
                  !g.absent && Object.values(g.skillLevels ?? {}).some(Boolean),
              ).length;
              const missing = Math.max(0, total - grades.length);
              return (
                <li key={evaluation.id}>
                  <Link
                    href={`/app/evaluations/${evaluation.id}`}
                    className="group flex items-center justify-between gap-4 px-5 py-3.5 text-sm hover:bg-paper sm:px-6"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium text-ink">
                        {evaluation.name}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-soft">
                        {formatDate(evaluation.date)} ·{" "}
                        {plural(grades.length - absent, "saisie", "saisies")} sur{" "}
                        {total}
                        {absent
                          ? ` · ${plural(absent, "absence", "absences")}`
                          : ""}
                        {missing
                          ? ` · ${plural(missing, "élève sans saisie", "élèves sans saisie")}`
                          : ""}
                        {evaluation.skillIds.length
                          ? ` · compétences renseignées pour ${plural(withLevels, "élève", "élèves")}`
                          : " · aucune compétence associée"}
                      </span>
                    </span>
                    <ChevronRight
                      size={16}
                      aria-hidden="true"
                      className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
          {evaluations.length > EVALUATION_LIMIT && (
            <button
              type="button"
              aria-expanded={showAll}
              aria-controls="class-evaluations-list"
              onClick={() => setShowAll(!showAll)}
              className="w-full border-t border-border px-5 py-3 text-left text-sm font-medium text-brand hover:bg-paper sm:px-6"
            >
              {showAll
                ? "Réduire la liste"
                : `Voir les ${evaluations.length} évaluations`}
            </button>
          )}
        </div>
      ) : (
        <p className="mt-3 text-sm text-ink-soft">
          Aucune évaluation pour cette classe. Ajoutez-en une pour commencer le
          suivi : notes, absences et compétences observées.
        </p>
      )}
    </section>
  );
}
