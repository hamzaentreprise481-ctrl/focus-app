import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { todayInFrance } from "../lib/school-calendar";

test("the school day follows Europe/Paris, not the UTC calendar", () => {
  // 00:30 in Paris on 20 December is still 19 December in UTC.
  const afterParisMidnight = new Date("2026-12-19T23:30:00.000Z");
  assert.equal(afterParisMidnight.toISOString().slice(0, 10), "2026-12-19");
  assert.equal(todayInFrance(afterParisMidnight), "2026-12-20");

  // 23:30 in Paris on 19 December is still the same school day.
  assert.equal(todayInFrance(new Date("2026-12-19T22:30:00.000Z")), "2026-12-19");

  // Summer time: 00:30 in Paris on 2 July is 22:30 UTC on 1 July.
  assert.equal(todayInFrance(new Date("2026-07-01T22:30:00.000Z")), "2026-07-02");
});

test("student loaders hide future assessments with the French school day", () => {
  const source = readFileSync(new URL("../lib/student-data.ts", import.meta.url), "utf8");
  assert.match(source, /todayInFrance\(/);
  assert.doesNotMatch(source, /toISOString\(\)\.slice\(0,\s*10\)/);
});
