import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createAuthClient, requireDirector } from "@/lib/auth/server";
import { selectAll, selectAllIn } from "@/lib/supabase-pages";

export const DIRECTOR_SCHOOL_COOKIE = "focus-director-school";

export const loadDirectorSchools = cache(async () => {
  const director = await requireDirector();
  const db = await createAuthClient();
  if (!db) throw new Error("Supabase n’est pas configuré.");
  const memberships = await selectAll<{ id: string; school_id: string; created_at: string }>(
    "Établissements de direction", (from, to) => db.from("school_memberships")
      .select("id,school_id,created_at", { count: "exact" })
      .eq("user_id", director.id).eq("role", "admin").eq("status", "active")
      .order("created_at").order("id").range(from, to));
  const ids = [...new Set(memberships.map(m => m.school_id))];
  const schools = await selectAllIn<{ id: string; name: string }>("Établissements", ids,
    (chunk, from, to) => db.from("schools").select("id,name", { count: "exact" })
      .in("id", chunk).order("id").range(from, to));
  const names = new Map(schools.map(s => [s.id, s.name]));
  const options = ids.filter(id => names.has(id)).map(id => ({ id, name: names.get(id)! }));
  if (!options.length) throw new Error("Aucun établissement de direction actif.");
  const requested = (await cookies()).get(DIRECTOR_SCHOOL_COOKIE)?.value;
  const selected = options.find(s => s.id === requested) ?? options[0];
  return { options, selected };
});
