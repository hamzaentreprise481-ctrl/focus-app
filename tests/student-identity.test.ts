import assert from "node:assert/strict";
import test from "node:test";
import { enrollmentsForMembershipSchool } from "../lib/student-identity";

test("student identity keeps only enrollments of the active membership school", () => {
  const kept = enrollmentsForMembershipSchool(
    [
      { class_id: "class-a", school_id: "school-a" },
      { class_id: "class-b", school_id: "school-b" },
      { class_id: "class-a2", school_id: "school-a" },
    ],
    "school-a",
  );
  assert.deepEqual(
    kept.map((row) => row.class_id),
    ["class-a", "class-a2"],
  );
});

test("without an active school membership, no class is attached", () => {
  assert.deepEqual(
    enrollmentsForMembershipSchool(
      [{ class_id: "class-a", school_id: "school-a" }],
      null,
    ),
    [],
  );
});
