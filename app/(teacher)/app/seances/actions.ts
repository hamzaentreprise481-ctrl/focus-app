"use server";

import { revalidatePath } from "next/cache";
import { createAuthClient, requireTeacher } from "@/lib/auth/server";

export type LessonState = { ok: boolean; message: string };

export async function declareLesson(
  _previous: LessonState,
  form: FormData,
): Promise<LessonState> {
  await requireTeacher();
  const supabase = await createAuthClient();
  if (!supabase) return { ok: false, message: "Service de données indisponible." };
  const assignment = String(form.get("assignment") ?? "").split("|");
  const lessonId = String(form.get("lessonId") ?? "");
  const date = String(form.get("date") ?? "");
  const summary = String(form.get("summary") ?? "").trim();
  const ids = [...new Set(form.getAll("competency").map(String))];
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (assignment.length !== 2 || !assignment.every(id => uuid.test(id)) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !summary || summary.length > 2000 ||
      (lessonId !== "" && !uuid.test(lessonId)) || !ids.length || ids.length > 20 || !ids.every(id => uuid.test(id))) {
    return { ok: false, message: "Vérifiez la classe, la date, le résumé et les compétences." };
  }
  const { error } = await supabase.rpc(lessonId ? "focus_update_declared_lesson" : "focus_declare_lesson", {
    ...(lessonId ? { p_lesson_id: lessonId } : {}),
    p_class_id: assignment[0],
    p_subject_id: assignment[1],
    p_date: date,
    p_summary: summary,
    p_competency_ids: ids,
  });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883")
      return { ok: false, message: "La déclaration de séances nécessite la migration dédiée." };
    if (error.code === "42501")
      return { ok: false, message: "Vous n’êtes pas affecté à cette classe et cette matière." };
    if (error.code === "22023" || error.code === "22007" || error.code === "22008")
      return { ok: false, message: "Date ou compétences invalides pour cette séance." };
    return { ok: false, message: "La séance n’a pas pu être enregistrée." };
  }
  revalidatePath("/app/seances");
  revalidatePath("/director", "layout");
  return { ok: true, message: lessonId ? "Séance corrigée." : "Séance déclarée. La Direction peut consulter les compétences travaillées." };
}
