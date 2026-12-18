"use client";

import { Children, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  ClipboardList,
  FileSearch,
  UserCheck,
} from "lucide-react";
import type { ClassWorkItems } from "@/lib/pedagogy/work-queue";
import { Button } from "@/components/ui/button";
import { Feedback } from "@/components/ui/feedback";
import { plural } from "@/lib/utils";

const LIMIT = 4;

function Row({
  href,
  title,
  detail,
}: {
  href: string;
  title: string;
  detail: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="group flex items-center justify-between gap-4 px-4 py-3 hover:bg-paper"
      >
        <span className="min-w-0">
          <span className="block text-sm font-medium text-ink">{title}</span>
          <span className="mt-0.5 block text-xs text-ink-soft">{detail}</span>
        </span>
        <ChevronRight
          size={16}
          aria-hidden="true"
          className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
        />
      </Link>
    </li>
  );
}

function Group({
  id,
  icon: Icon,
  iconClassName = "text-brand",
  title,
  hint,
  total,
  children,
}: {
  id: string;
  icon: typeof UserCheck;
  iconClassName?: string;
  title: string;
  hint: string;
  total: number;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const rows = Children.toArray(children);
  return (
    <div className="overflow-hidden rounded-md border border-border bg-surface">
      <div className="flex items-start gap-3 border-b border-border bg-paper/60 px-4 py-3">
        <Icon
          size={18}
          aria-hidden="true"
          className={`mt-0.5 shrink-0 ${iconClassName}`}
        />
        <div>
          <h3 id={id} className="text-[15px] font-semibold">
            {title}
          </h3>
          <p className="mt-0.5 text-xs text-ink-soft">{hint}</p>
        </div>
      </div>
      <ul aria-labelledby={id} className="divide-y divide-border">
        {expanded ? rows : rows.slice(0, LIMIT)}
      </ul>
      {total > LIMIT && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="w-full border-t border-border px-4 py-3 text-left text-sm font-medium text-brand"
        >
          {expanded ? "Réduire la liste" : `Voir les ${total} évaluations`}
        </button>
      )}
    </div>
  );
}

function QueueSection({
  children,
  intro,
}: {
  children: React.ReactNode;
  intro?: string;
}) {
  return (
    <section aria-labelledby="queue-title" className="panel">
      <h2 id="queue-title" className="text-lg font-semibold">
        À traiter
      </h2>
      {intro && <p className="mt-1 text-sm text-ink-soft">{intro}</p>}
      {children}
    </section>
  );
}

/** The next pedagogical steps of the class, most decisive first. Each
 *  assessment appears once, in its most decisive group; the other steps it
 *  still needs are named in its row. */
export function WorkQueue({
  items,
  aiConfigured,
  error,
}: {
  items: ClassWorkItems | null;
  aiConfigured: boolean;
  error?: string;
}) {
  if (error)
    return (
      <QueueSection>
        <div className="mt-3">
          <Feedback tone="error">
            <p>La liste des tâches n’a pas pu être chargée.</p>
            <p className="mt-1">{error}</p>
            <Button
              className="mt-3"
              variant="secondary"
              onClick={() => window.location.reload()}
            >
              Recharger les tâches
            </Button>
          </Feedback>
        </div>
      </QueueSection>
    );
  if (!items?.tracked)
    return (
      <QueueSection>
        <p className="mt-2 text-sm text-ink-soft">
          Aucune évaluation de mathématiques à suivre ici pour le moment. Créez
          une évaluation, puis ajoutez le sujet et une première copie. L’analyse
          des copies est disponible en mathématiques dans cette V1.
        </p>
      </QueueSection>
    );
  const empty =
    !items.review.length && !items.analyse.length && !items.evidence.length;
  // One row per assessment: its page lists every hypothesis, grouped by student.
  const reviews: Array<{
    evaluationId: string;
    evaluationName: string;
    count: number;
    students: string[];
  }> = [];
  for (const item of items.review) {
    const row = reviews.find(
      (entry) => entry.evaluationId === item.evaluationId,
    );
    if (row) {
      row.count += item.count;
      row.students.push(item.studentName);
    } else
      reviews.push({
        evaluationId: item.evaluationId,
        evaluationName: item.evaluationName,
        count: item.count,
        students: [item.studentName],
      });
  }
  const reviewed = new Set(reviews.map((row) => row.evaluationId));
  const analyses = items.analyse.filter(
    (item) => !reviewed.has(item.evaluationId),
  );
  const listed = new Set([
    ...reviewed,
    ...analyses.map((item) => item.evaluationId),
  ]);
  const evidence = items.evidence.filter(
    (item) => !listed.has(item.evaluationId),
  );
  /** The later steps of an assessment already listed in an earlier group. */
  const laterSteps = (evaluationId: string, from: "review" | "analyse") => {
    const steps: string[] = [];
    const analyse = items.analyse.find(
      (item) => item.evaluationId === evaluationId,
    );
    if (from === "review" && analyse)
      steps.push(
        plural(
          analyse.studentIds.length,
          "copie à analyser",
          "copies à analyser",
        ),
      );
    const missing = items.evidence.find(
      (item) => item.evaluationId === evaluationId,
    );
    if (missing?.kind === "subject") steps.push("sujet à compléter");
    else if (missing)
      steps.push(
        plural(
          missing.expected - missing.entered,
          "copie reste à saisir",
          "copies restent à saisir",
        ),
      );
    return steps.map((step) => ` · ${step}`).join("");
  };
  return (
    <QueueSection intro="Examinez les hypothèses, lancez les analyses, puis complétez les preuves manquantes.">
      {empty ? (
        <p className="mt-4 rounded-md bg-paper p-4 text-sm text-ink-soft">
          Rien en attente : les copies saisies sont analysées et chaque
          hypothèse a reçu votre décision.
        </p>
      ) : (
        <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] items-start gap-4">
          {reviews.length > 0 && (
            <Group
              id="queue-review"
              icon={UserCheck}
              iconClassName="text-hypothesis"
              title="Hypothèses IA à examiner"
              hint="Confirmez ou écartez chaque hypothèse ; rien n’entre dans le suivi sans votre décision."
              total={reviews.length}
            >
              {reviews.map((item) => (
                <Row
                  key={item.evaluationId}
                  href={`/app/evaluations/${item.evaluationId}#hypotheses`}
                  title={item.evaluationName}
                  detail={`${
                    item.students.length === 1
                      ? `${item.students[0]} · ${plural(item.count, "hypothèse", "hypothèses")}`
                      : `${plural(item.count, "hypothèse", "hypothèses")} · ${plural(item.students.length, "élève", "élèves")}`
                  }${laterSteps(item.evaluationId, "review")}`}
                />
              ))}
            </Group>
          )}
          {analyses.length > 0 && (
            <Group
              id="queue-analyse"
              icon={FileSearch}
              title="Copies saisies, pas encore analysées"
              hint={
                aiConfigured
                  ? "L’analyse compare chaque réponse au corrigé et aux notions visées."
                  : "L’analyse IA n’est pas configurée sur cet environnement."
              }
              total={analyses.length}
            >
              {analyses.map((item) => (
                <Row
                  key={item.evaluationId}
                  href={`/app/evaluations/${item.evaluationId}?eleve=${item.studentIds[0]}#copies`}
                  title={item.evaluationName}
                  detail={`${plural(
                    item.studentIds.length,
                    "copie à analyser",
                    "copies à analyser",
                  )}${laterSteps(item.evaluationId, "analyse")}`}
                />
              ))}
            </Group>
          )}
          {evidence.length > 0 && (
            <Group
              id="queue-evidence"
              icon={ClipboardList}
              title="Sujets et copies à compléter"
              hint="Sans sujet ni réponse exacte, aucune analyse n’est possible."
              total={evidence.length}
            >
              {evidence.map((item) =>
                item.kind === "subject" ? (
                  <Row
                    key={item.evaluationId}
                    href={`/app/evaluations/${item.evaluationId}#sujet`}
                    title={item.evaluationName}
                    detail="Sujet, questions et corrigé à ajouter"
                  />
                ) : (
                  <Row
                    key={item.evaluationId}
                    href={`/app/evaluations/${item.evaluationId}?eleve=${item.firstMissingStudentId}#copies`}
                    title={item.evaluationName}
                    detail={`${plural(item.entered, "copie saisie", "copies saisies")} sur ${item.expected}`}
                  />
                ),
              )}
            </Group>
          )}
        </div>
      )}
    </QueueSection>
  );
}
