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
    </div>;
  } catch (error) {
    console.error("FOCUS lessons data unavailable", error instanceof Error ? error.message : "unknown");
    return <p role="alert">Impossible de charger les affectations et compétences.</p>;
  }
}
