"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DIRECTOR_SCHOOL_COOKIE, loadDirectorSchools } from "@/lib/director/schools";

export async function selectDirectorSchool(form: FormData) {
  const { options } = await loadDirectorSchools();
  const requested = String(form.get("school") ?? "");
  if (!options.some(s => s.id === requested)) redirect("/director");
  (await cookies()).set(DIRECTOR_SCHOOL_COOKIE, requested, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/director", maxAge: 60 * 60 * 24 * 30,
  });
  revalidatePath("/director", "layout");
  redirect("/director");
}
