import { StudentShell } from "@/components/student/student-shell";
import { requireStudent } from "@/lib/auth/server";
import { loadStudentIdentity } from "@/lib/student-data";

export const dynamic = "force-dynamic";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireStudent();
  const identity = await loadStudentIdentity();
  return (
    <StudentShell
      studentName={identity.name}
      schoolName={identity.schoolName}
      className={identity.className}
    >
      {children}
    </StudentShell>
  );
}
