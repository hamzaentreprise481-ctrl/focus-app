"use client";
import { useState } from "react";
import { DataLoadState } from "@/components/evaluations/data-load-state";
import Link from "next/link";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import {
  analyzeClass,
  CONFIDENCE_LABEL,
  getAttentionFeed,
} from "@/lib/analysis";
import { useSchoolData } from "@/lib/school-data-context";
import { useTeacher } from "@/components/layout/teacher-context";
import { AttentionCard } from "@/components/dashboard/attention-card";
import { WorkQueue } from "@/components/dashboard/work-queue";
import { classWorkItems } from "@/lib/pedagogy/work-queue";
import type { loadTeacherWorkQueue } from "./pedagogy-actions";
import { formatDate, plural } from "@/lib/utils";

export default function DashboardPage({
  workQueue,
}: {
  workQueue: Awaited<ReturnType<typeof loadTeacherWorkQueue>>;
}) {
  const { dataset, loaded, storageError } = useSchoolData();
  const { name } = useTeacher();
  const [selectedClass, setSelectedClass] = useState("");
  const activeClass =
    dataset.classes.find((c) => c.id === selectedClass) ?? dataset.classes[0];
  if (!loaded || storageError) return <DataLoadState />;
  if (!activeClass)
    return (
      <EmptyState
        title="Votre compte attend une classe"
        description="Aucune classe n’est encore affectée à votre espace. Contactez la personne qui vous a invité pour commencer le suivi."
        action={
          <Button variant="secondary" asChild>
            <Link href="/app/parametres">Voir mes affectations</Link>
          </Button>
        }
      />
    );
  const { classInfo, counts, skillSignals } = analyzeClass(
    activeClass.id,
    dataset,
  );
  const signals = skillSignals
    .filter((signal) => signal.fragileNow > 0)
    .slice(0, 3);
  const feed = getAttentionFeed(activeClass.id, 4, dataset);
  const workItems = workQueue.ok
    ? classWorkItems(workQueue.queue, activeClass.id, dataset)
    : null;
  const classEvaluations = dataset.evaluations.filter(
    (e) => e.classId === activeClass.id,
  );
  const recent = [...classEvaluations]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);
  const hasClassChoice = dataset.classes.length > 1;
  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="panel">
        <PageHeader
          title={`Bonjour${name === "Professeur" ? "" : ` ${name}`}.`}
          eyebrow="Votre suivi pédagogique"
          description="Les copies à compléter, les analyses à lancer et les hypothèses qui attendent votre décision."
        />
        <div className="mt-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          {hasClassChoice ? (
            <div className="w-full min-w-0 sm:w-auto">
              <label
                htmlFor="dashboard-class"
                className="mb-1 block text-sm font-medium"
              >
                Classe
              </label>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <select
                  id="dashboard-class"
                  value={activeClass.id}
                  onChange={(event) => setSelectedClass(event.target.value)}
                  className="h-10 w-full min-w-0 max-w-full rounded-md border border-border-strong bg-surface px-3 text-sm sm:w-auto"
                >
                  {dataset.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.subject}
                    </option>
                  ))}
                </select>
                <span className="text-sm text-ink-soft">
                  {plural(counts.total, "élève", "élèves")}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-ink-soft">
              {classInfo.name} · {classInfo.subject} ·{" "}
              {plural(counts.total, "élève", "élèves")}
            </p>
          )}
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Button variant="secondary" asChild className="flex-1 sm:flex-none">
              <Link href={`/app/classes/${classInfo.id}`}>Ouvrir ma classe</Link>
            </Button>
            <Button variant="secondary" asChild className="flex-1 sm:flex-none">
              <Link href={`/app/classes/${classInfo.id}#eleves`}>
                Consulter les élèves
              </Link>
            </Button>
            <Button asChild className="w-full sm:w-auto">
              <Link
                href={`/app/evaluations/nouvelle?classe=${encodeURIComponent(activeClass.id)}`}
              >
                <Plus size={16} aria-hidden="true" />
                Ajouter une évaluation
              </Link>
            </Button>
          </div>
        </div>
      </section>
      <WorkQueue
        items={workItems}
        aiConfigured={workQueue.ok && workQueue.queue.aiConfigured}
        error={workQueue.ok ? undefined : workQueue.error}
      />
      <section aria-labelledby="recent-title" className="panel overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div>
            <h2 id="recent-title" className="text-lg font-semibold">
              Évaluations récentes
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              {plural(classEvaluations.length, "évaluation", "évaluations")}{" "}
              dans cette classe
            </p>
          </div>
          <Link
            href="/app/evaluations"
            className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
          >
            Toutes les évaluations
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="-mx-5 -mb-5 mt-4 border-t border-border sm:-mx-6 sm:-mb-6">
          {recent.length ? (
            <ul className="divide-y divide-border">
              {recent.map((e) => (
                <li key={e.id}>
                  <Link
                    href={`/app/evaluations/${e.id}`}
                    className="group flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-paper sm:px-6"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">
                        {e.name}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-soft">
                        {formatDate(e.date)} ·{" "}
                        {plural(
                          e.skillIds.length,
                          "compétence abordée",
                          "compétences abordées",
                        )}
                      </span>
                    </span>
                    <ChevronRight
                      size={16}
                      aria-hidden="true"
                      className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 py-4 text-sm text-ink-soft sm:px-6">
              <p>
                Votre première évaluation donnera le point de départ du suivi.
              </p>
              <Link
                href={`/app/evaluations/nouvelle?classe=${encodeURIComponent(activeClass.id)}`}
                className="mt-2 inline-block font-medium text-brand underline"
              >
                Créer la première évaluation
              </Link>
            </div>
          )}
        </div>
      </section>
      <section id="suivis" className="panel">
        <details className="insights-disclosure">
          <summary className="flex cursor-pointer items-center justify-between gap-4 rounded-md">
            <div>
              <h2 className="text-lg font-semibold">
                Points à consulter dans la classe
              </h2>
              <p className="mt-1 text-sm font-normal text-ink-soft">
                Indices issus des résultats saisis. Ils ne constituent pas des
                observations confirmées sur les copies.
              </p>
            </div>
            <ChevronDown size={20} aria-hidden="true" className="shrink-0" />
          </summary>
          <div className="mt-6 grid gap-7 xl:grid-cols-2">
            <div>
              <h3 className="mb-3 text-[15px] font-semibold">
                Quelques éléments à regarder
              </h3>
              <div className="space-y-3">
                {feed.length ? (
                  feed.map((a) => (
                    <AttentionCard key={a.studentId} analysis={a} />
                  ))
                ) : (
                  <p className="text-sm text-ink-soft">
                    Aucun point particulier pour le moment.
                  </p>
                )}
              </div>
            </div>
            <div>
              <h3 className="mb-3 text-[15px] font-semibold">
                Compétences à explorer ensemble
              </h3>
              <div className="space-y-5 rounded-md border border-border bg-paper/60 p-4">
                {signals.map((signal) => (
                  <div key={signal.skillId} className="text-sm">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-medium">{signal.name}</span>
                      <span className="text-xs text-ink-soft">
                        {CONFIDENCE_LABEL[signal.confidence]}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">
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
                    </p>
                  </div>
                ))}
                {signals.length ? (
                  <Link
                    href={`/app/classes/${classInfo.id}#competences`}
                    className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
                  >
                    Voir les élèves concernés dans la classe
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                ) : (
                  <p className="text-sm text-ink-soft">
                    Les compétences renseignées fragiles ou non maîtrisées
                    apparaîtront ici.
                  </p>
                )}
              </div>
            </div>
          </div>
        </details>
      </section>
    </div>
  );
}
