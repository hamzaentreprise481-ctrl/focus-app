"use client";

import { analyzeClass } from "@/lib/analysis";
import { DataLoadState } from "@/components/evaluations/data-load-state";
import { useSchoolData } from "@/lib/school-data-context";
import { StudentRoster } from "@/components/students/student-roster";
import { PageHeader } from "@/components/ui/page-header";

export default function ElevesPage() {
  const { dataset, loaded, storageError } = useSchoolData();
  const studentAnalyses = dataset.classes.flatMap((c) => analyzeClass(c.id, dataset).studentAnalyses);

  if (!loaded || storageError) return <DataLoadState />;

  return (
    <div className="space-y-6">
      <DataLoadState />
      <PageHeader
        title="Élèves"
        description={`Les élèves de ${dataset.classes.length > 1 ? `vos ${dataset.classes.length} classes` : "votre classe"}, avec leur suivi pédagogique.`}
      />
      <section aria-label="Liste des élèves" className="panel">
        <StudentRoster analyses={studentAnalyses} skills={dataset.skills} />
      </section>
    </div>
  );
}

