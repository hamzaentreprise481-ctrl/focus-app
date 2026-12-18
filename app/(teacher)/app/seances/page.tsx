import Link from "next/link";
import { createAuthClient, requireTeacher } from "@/lib/auth/server";
import { selectAll, selectAllIn } from "@/lib/supabase-pages";
import LessonForm from "./form";

type Assignment = { class_id: string; subject_id: string; school_id: string };
type Named = { id: string; name: string };
type Competency = Named & { subject_id: string; school_id: string | null };
type LessonRow = { id: string; class_id: string; subject_id: string; date: string; summary: string };
type Db = NonNullable<Awaited<ReturnType<typeof createAuthClient>>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Data loading only: the page renders outside any try/catch so that a
// rendering error reaches the error boundary instead of being swallowed.
async function loadLessons(db: Db, teacherId: string, requested: string | undefined) {
  const assignments = await selectAll<Assignment>("Affectations", (from, to) =>
    db.from("teacher_assignments").select("class_id,subject_id,school_id", { count: "exact" })
      .eq("teacher_id", teacherId).order("class_id").order("subject_id").range(from, to));
  const classes = await selectAllIn<Named>("Classes", assignments.map(a => a.class_id), (ids, from, to) =>
    db.from("classes").select("id,name", { count: "exact" }).in("id", ids).order("id").range(from, to));
  const subjects = await selectAllIn<Named>("Matières", assignments.map(a => a.subject_id), (ids, from, to) =>
    db.from("subjects").select("id,name", { count: "exact" }).in("id", ids).order("id").range(from, to));
  const competencies = await selectAllIn<Competency>("Compétences", assignments.map(a => a.subject_id), (ids, from, to) =>
    db.from("competencies").select("id,name,subject_id,school_id", { count: "exact" })
      .in("subject_id", ids).order("id").range(from, to));
  const recent = await db.from("lessons").select("id,class_id,subject_id,date,summary")
    .eq("teacher_id", teacherId).order("date", { ascending: false }).order("id").limit(20);
  const recentRows = recent.error ? [] : (recent.data ?? []) as LessonRow[];
  const editing = requested && UUID.test(requested)
    ? await db.from("lessons").select("id,class_id,subject_id,date,summary")
        .eq("id", requested).eq("teacher_id", teacherId).maybeSingle()
    : null;
  const lesson = editing?.data as LessonRow | null | undefined;
  const links = lesson ? await selectAllIn<{ competency_id: string }>("Compétences de la séance", [lesson.id], (ids, from, to) =>
    db.from("lesson_competencies").select("competency_id", { count: "exact" })
      .in("lesson_id", ids).order("competency_id").range(from, to)) : [];
  return { assignments, classes, subjects, competencies, recentError: !!recent.error, recentRows, lesson, links };
}

export default async function LessonsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const teacher = await requireTeacher();
  const db = await createAuthClient();
  if (!db) return <p>Service de données indisponible.</p>;
  const requested = (await searchParams).edit;
  let data: Awaited<ReturnType<typeof loadLessons>> | null = null;
  try {
    data = await loadLessons(db, teacher.id, requested);
  } catch (error) {
    console.error("FOCUS lessons data unavailable", error instanceof Error ? error.message : "unknown");
  }
  if (!data) return <p role="alert">Impossible de charger les affectations et compétences.</p>;

  const { assignments, classes, subjects, competencies, recentError, recentRows, lesson, links } = data;
  const editAssignment = lesson ? lesson.class_id + "|" + lesson.subject_id : "";
  const classNames = new Map(classes.map(c => [c.id, c.name]));
  const subjectNames = new Map(subjects.map(s => [s.id, s.name]));
  const options = [...new Map(assignments.map(a => [a.class_id + "|" + a.subject_id, {
    value: a.class_id + "|" + a.subject_id,
    label: (classNames.get(a.class_id) ?? "Classe") + " · " + (subjectNames.get(a.subject_id) ?? "Matière"),
    subjectId: a.subject_id,
    schoolId: a.school_id,
  }])).values()];
  const editable = lesson && options.some(o => o.value === editAssignment) ? lesson : null;
  return <div className="space-y-6">
    <header><h1 className="text-2xl font-semibold">Déclarer une séance</h1>
      <p className="mt-2 text-sm text-ink-soft">Indiquez les compétences travaillées pendant une séance passée. Cette déclaration ne mesure pas leur maîtrise par les élèves.</p>
    </header>
    {options.length ? <LessonForm key={editable?.id ?? "new"} options={options} competencies={competencies}
        initialLesson={editable ? { id: editable.id, assignment: editAssignment, date: editable.date,
          summary: editable.summary, competencyIds: links.map(l => l.competency_id) } : undefined} /> :
      <p>Aucune classe et matière ne vous sont affectées.</p>}
    {requested && !editable && <p role="status">Cette séance ne peut pas être modifiée.</p>}
    {editable && <Link href="/app/seances" className="text-brand underline">Créer une nouvelle séance</Link>}
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Mes dernières séances</h2>
      {recentError ? <p role="status">Historique indisponible.</p> :
        recentRows.length ? <ul className="divide-y divide-border rounded-xl border border-border bg-white">
          {recentRows.map(row => <li key={row.id} className="p-4">
            <p className="font-medium">{row.date} · {classNames.get(row.class_id) ?? "Classe"} · {subjectNames.get(row.subject_id) ?? "Matière"}</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-ink-soft">{row.summary}</p>
            <Link href={"/app/seances?edit=" + row.id} className="mt-2 inline-block text-sm text-brand underline">Modifier</Link>
          </li>)}
        </ul> : <p className="text-sm text-ink-soft">Aucune séance enregistrée.</p>}
    </section>
  </div>;
}
