import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth/server";

/**
 * Any address of the student space that matches no page. Without this route
 * Next.js answers with the public 404; here the student keeps their
 * navigation and student/not-found.tsx.
 */
export default async function UnknownStudentPage() {
  await requireStudent();
  notFound();
}
