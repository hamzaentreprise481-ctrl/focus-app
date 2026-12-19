export type StudentMasteryLevel =
  | "mastered"
  | "developing"
  | "fragile"
  | "not_mastered";

export type StudentCompetencyObservation = {
  competencyId: string;
  name: string;
  subject: string;
  level: StudentMasteryLevel;
  assessmentId: string;
  assessmentTitle: string;
  assessmentDate: string;
};

export type StudentLatestCompetency = Omit<StudentCompetencyObservation, "assessmentId">;

function isLaterObservation(
  candidate: StudentCompetencyObservation,
  previous: StudentCompetencyObservation,
) {
  const byDate = candidate.assessmentDate.localeCompare(previous.assessmentDate);
  if (byDate !== 0) return byDate > 0;
  // Same calendar day: keep a stable winner instead of the query order.
  return candidate.assessmentId.localeCompare(previous.assessmentId) > 0;
}

/** One explicit level per competency: the latest dated observation. */
export function selectLatestCompetencyProgress(
  observations: StudentCompetencyObservation[],
): StudentLatestCompetency[] {
  const latest = new Map<string, StudentCompetencyObservation>();
  for (const item of observations) {
    const previous = latest.get(item.competencyId);
    if (!previous || isLaterObservation(item, previous)) latest.set(item.competencyId, item);
  }
  return [...latest.values()]
    .map((item) => ({
      competencyId: item.competencyId,
      name: item.name,
      subject: item.subject,
      level: item.level,
      assessmentTitle: item.assessmentTitle,
      assessmentDate: item.assessmentDate,
    }))
    .sort(
      (a, b) =>
        b.assessmentDate.localeCompare(a.assessmentDate) ||
        a.name.localeCompare(b.name, "fr"),
    );
}
