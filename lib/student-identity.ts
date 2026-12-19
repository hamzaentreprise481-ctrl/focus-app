/** Keep only the enrollments that belong to the student's active school. */
export function enrollmentsForMembershipSchool<T extends { school_id: string }>(
  enrollments: T[],
  schoolId: string | null | undefined,
): T[] {
  if (!schoolId) return [];
  return enrollments.filter((row) => row.school_id === schoolId);
}
