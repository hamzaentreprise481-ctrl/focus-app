import { test } from "node:test";
import assert from "node:assert/strict";
import { countScanReading, failedReadingOutcome, recentScanReadings } from "../lib/pedagogy/scan-readings";

const HOUR = 60 * 60 * 1000;
const NOW = Date.parse("2026-12-19T10:00:00Z");

test("readings are counted per teacher, for one hour", () => {
  countScanReading("teacher-a", NOW);
  countScanReading("teacher-a", NOW + 1000);
  countScanReading("teacher-b", NOW);
  assert.equal(recentScanReadings("teacher-a", NOW + 2000), 2);
  assert.equal(recentScanReadings("teacher-b", NOW + 2000), 1);
  assert.equal(recentScanReadings("teacher-c", NOW + 2000), 0);
  assert.equal(recentScanReadings("teacher-a", NOW + HOUR), 1, "the first one is an hour old");
  assert.equal(recentScanReadings("teacher-a", NOW + HOUR + 1000), 0);
});

test("a reading is uncounted once, and never another one's", () => {
  const first = countScanReading("teacher-d", NOW);
  countScanReading("teacher-d", NOW);
  first();
  first();
  assert.equal(recentScanReadings("teacher-d", NOW), 1);
});

test("only a reading that reached the model is recorded as a failure", () => {
  assert.equal(failedReadingOutcome("SCAN_MODEL_TIMEOUT"), "timeout");
  for (const code of ["SCAN_MODEL_EMPTY", "SCAN_MODEL_INVALID_OUTPUT"]) assert.equal(failedReadingOutcome(code), "invalid_output");
  for (const code of ["SCAN_MODEL_QUOTA", "SCAN_MODEL_RATE_LIMITED", "SCAN_MODEL_NETWORK", "SCAN_MODEL_HTTP_503"])
    assert.equal(failedReadingOutcome(code), "model_error", code);
  for (const code of ["OPENAI_API_KEY_MISSING", "EMPTY_ROSTER", "NO_ASSESSMENT_QUESTIONS", "SCAN_FILE_SIZE", ""])
    assert.equal(failedReadingOutcome(code), null, code);
});
