import assert from "node:assert/strict";
import test from "node:test";
import {
  selectLatestCompetencyProgress,
  type StudentCompetencyObservation,
} from "../lib/student-progress";

function observation(
  partial: Partial<StudentCompetencyObservation> &
    Pick<StudentCompetencyObservation, "assessmentId" | "assessmentDate" | "level">,
): StudentCompetencyObservation {
  return {
    competencyId: "comp-calcul",
    name: "Calcul littéral",
    subject: "Mathématiques",
    assessmentTitle: "Contrôle fictif",
    ...partial,
  };
}

test("the latest dated competency observation wins", () => {
  const selected = selectLatestCompetencyProgress([
    observation({
      assessmentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      assessmentDate: "2026-09-10",
      assessmentTitle: "Premier contrôle fictif",
      level: "fragile",
    }),
    observation({
      assessmentId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      assessmentDate: "2026-10-02",
      assessmentTitle: "Second contrôle fictif",
      level: "developing",
    }),
  ]);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].level, "developing");
  assert.equal(selected[0].assessmentTitle, "Second contrôle fictif");
});

test("two observations on the same day keep a stable result, whatever the query order", () => {
  const first = observation({
    assessmentId: "11111111-1111-4111-8111-111111111111",
    assessmentDate: "2026-10-01",
    assessmentTitle: "Contrôle A fictif",
    level: "fragile",
  });
  const second = observation({
    assessmentId: "22222222-2222-4222-8222-222222222222",
    assessmentDate: "2026-10-01",
    assessmentTitle: "Contrôle B fictif",
    level: "mastered",
  });

  const forward = selectLatestCompetencyProgress([first, second]);
  const reverse = selectLatestCompetencyProgress([second, first]);
  assert.deepEqual(forward, reverse);
  assert.equal(forward[0].level, "mastered");
  assert.equal(forward[0].assessmentTitle, "Contrôle B fictif");
});

test("distinct competencies stay separate and sort by date then French name", () => {
  const selected = selectLatestCompetencyProgress([
    observation({
      competencyId: "comp-geo",
      name: "Géométrie",
      assessmentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      assessmentDate: "2026-11-03",
      level: "fragile",
    }),
    observation({
      competencyId: "comp-calc",
      name: "Calcul",
      assessmentId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      assessmentDate: "2026-11-03",
      level: "mastered",
    }),
    observation({
      competencyId: "comp-old",
      name: "Ancienne notion",
      assessmentId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      assessmentDate: "2026-09-01",
      level: "not_mastered",
    }),
  ]);
  assert.deepEqual(
    selected.map((item) => item.name),
    ["Calcul", "Géométrie", "Ancienne notion"],
  );
});
