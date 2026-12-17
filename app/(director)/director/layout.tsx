import { loadDirectorSchools } from "@/lib/director/schools";
import { selectDirectorSchool } from "./school-actions";
import { DirectorShell } from "@/components/director/director-shell";
import { requireDirector } from "@/lib/auth/server";
import { loadDirectorWorkspace } from "@/lib/director/data";

export const dynamic = "force-dynamic";

export default async function DirectorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireDirector();
  const [workspace, schools] = await Promise.all([loadDirectorWorkspace(), loadDirectorSchools()]);
  return (
    <DirectorShell
      directorName={workspace.directorName}
      schoolName={workspace.school.name}
      yearName={workspace.year?.name ?? null}
    >
      {schools.options.length > 1 && <form action={selectDirectorSchool} className="mx-auto flex max-w-[1220px] flex-wrap items-end gap-3 px-5 pt-5 sm:px-8">
        <label className="space-y-1 text-sm font-medium">Établissement affiché
          <select name="school" defaultValue={schools.selected.id} className="block rounded-lg border border-border-strong bg-white px-3 py-2">
            {schools.options.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-white">Afficher</button>
      </form>}
      {children}
    </DirectorShell>
  );
}
