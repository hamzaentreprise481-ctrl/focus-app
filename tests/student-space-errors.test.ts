import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const studentError = readFileSync("app/(student)/student/error.tsx", "utf8");
const studentSpaceError = readFileSync("app/(student)/error.tsx", "utf8");
const studentNotFound = readFileSync("app/(student)/student/not-found.tsx", "utf8");
const rootError = readFileSync("app/error.tsx", "utf8");

test("a student page error stays inside the student space", () => {
  assert.match(studentError, /href="\/student"/);
  assert.doesNotMatch(studentError, /href="\/connexion"/);
  assert.doesNotMatch(studentError, /href="\/app"/);
});

test("a student layout error offers the student login, not the teacher login", () => {
  assert.match(studentSpaceError, /href="\/connexion-eleve"/);
  assert.match(studentSpaceError, /href="\/student"/);
  assert.doesNotMatch(studentSpaceError, /href="\/connexion"/);
  assert.match(rootError, /href="\/connexion"/);
});

test("an unknown student URL returns to the student home", () => {
  assert.match(studentNotFound, /href="\/student"/);
  assert.doesNotMatch(studentNotFound, /href="\/"/);
  assert.doesNotMatch(studentNotFound, /Choisir mon espace/);
});
