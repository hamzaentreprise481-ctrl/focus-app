import { createAuthClient, requireTeacher } from "@/lib/auth/server";
import { selectAll, selectAllIn } from "@/lib/supabase-pages";
import { ensureOk } from "@/lib/supabase-errors";
import LessonForm from "./form";

type Assignment = { class_id: string; subject_id: string };
type Named = { id: string; name: string };
type Competency = Named & { subject_id: string };

export default async function LessonsPage() {
  const teacher = await requireTeacher();
  const db = await createAuthClient();
  if (!db) return <p>Service de données indisponible.</p>;
  try {
    const assignments = await selectAll<Assignment>("Affectations", (from, to) =>
      db.from("teacher_assignments").select("class_id,subject_id", { count: "exact" })
        .eq("teacher_id", teacher.id).order("class_id").order("subject_id").range(from, to));
    const classes = await selectAllIn<Named>("Classes", assignments.map(a => a.class_id), (ids, from, to) =>
      db.from("classes").select("id,name", { count: "exact" }).in("id", ids).order("id").range(from, to));
    const subjects = await selectAllIn<Named>("Matières", assignments.map(a => a.subject_id), (ids, from, to) =>
      db.from("subjects").select("id,name", { count: "exact" }).in("id", ids).order("id").range(from, to));
    const competencies = await selectAllIn<Competency>("Compétences", assignments.map(a => a.subject_id), (ids, from, to) =>
      db.from("competencies").select("id,name,subject_id", { count: "exact" })
        .in("subject_id", ids).order("id").range(from, to));
    const recent = await db.from("lessons").select("id,class_id,subject_id,date,summary")
      .eq("teacher_id", teacher.id).order("date", { ascending: false }).order("id").limit(20);
    const recentRows = recent.error ? [] : (recent.data ?? []) as Array<{
      id: string; class_id: string; subject_id: string; date: string; summary: string;
    }>;
    const classNames = new Map(classes.map(c => [c.id, c.name]));
    const subjectNames = new Map(subjects.map(s => [s.id, s.name]));
    const options = [...new Map(assignments.map(a => [a.class_id + "|" + a.subject_id, {
      value: a.class_id + "|" + a.subject_id,
      label: (classNames.get(a.class_id) ?? "Classe") + " · " + (subjectNames.get(a.subject_id) ?? "Matière"),
      subjectId: a.subject_id,
    }])).values()];
    return <div className="space-y-6">
      <header><h1 className="text-2xl font-semibold">Déclarer une séance</h1>
        <p className="mt-2 text-sm text-ink-soft">Indiquez les compétences travaillées pendant une séance passée. Cette déclaration ne mesure pas leur maîtrise par les élèves.</p>
      </header>
      {options.length ? <LessonForm options={options} competencies={competencies} /> :
        <p>Aucune classe et matière ne vous sont affectées.</p>}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Mes dernières séances</h2>
        {recent.error ? <p role="status">Historique indisponible.</p> :
          recentRows.length ? <ul className="divide-y divide-border rounded-xl border border-border bg-white">
            {recentRows.map(row => <li key={row.id} className="p-4">
              <p className="font-medium">{row.date} · {classNames.get(row.class_id) ?? "Classe"} · {subjectNames.get(row.subject_id) ?? "Matière"}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-ink-soft">{row.summary}</p>
            </li>)}
          </ul> : <p className="text-sm text-ink-soft">Aucune séance enregistrée.</p>}
      </section>
    </div>;
  } catch (error) {
    console.error("FOCUS lessons data unavailable", error instanceof Error ? error.message : "unknown");
    return <p role="alert">Impossible de charger les affectations et compétences.</p>;
  }
}
