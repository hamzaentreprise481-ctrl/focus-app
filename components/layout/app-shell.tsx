import { Sidebar } from "@/components/layout/sidebar";
import { TeacherProvider } from "@/components/layout/teacher-context";
import { SupabaseDataProvider } from "@/lib/supabase-data-context";
import type { SupabaseSchoolData } from "@/lib/supabase-school-data";

export function AppShell({
  children,
  teacherName,
  teacherId,
  schoolData,
  dataError,
}: {
  children: React.ReactNode;
  teacherName: string;
  teacherId: string;
  schoolData: SupabaseSchoolData;
  dataError: string | null;
}) {
  const content = (
    <div className="teacher-shell">
      <a href="#main-content" className="skip-link">
        Aller au contenu
      </a>
      <Sidebar teacherName={teacherName} />
      <main id="main-content" className="teacher-main" tabIndex={-1}>
        <div className="mx-auto w-full max-w-[1180px] px-4 py-5 sm:px-8 sm:py-10 lg:px-10">
          {children}
        </div>
      </main>
    </div>
  );

  return (
    <TeacherProvider name={teacherName} id={teacherId}>
      <SupabaseDataProvider initialData={schoolData} initialError={dataError}>
        {content}
      </SupabaseDataProvider>
    </TeacherProvider>
  );
}
