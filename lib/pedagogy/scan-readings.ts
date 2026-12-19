// Copy readings (scan or photos) of the last hour, per teacher, so that they
// share the hourly limit of model calls with the analyses.
//
// A FAILED reading is a row of public.ai_usage_events, like a failed analysis.
// A reading that SUCCEEDED has no truthful outcome in that table (its outcomes
// describe an analysis), and adding one needs a migration: until then it is
// counted here, in the server process. Each serverless instance keeps its own
// count, so this bounds a burst, not a school's budget (docs/AI_USAGE.md).

const WINDOW_MS = 60 * 60 * 1000;

// On globalThis: the analysis and the import actions may be bundled apart.
const STORE = Symbol.for("focus.scan-readings");
const holder = globalThis as unknown as Record<symbol, Map<string, number[]> | undefined>;
const readings = (holder[STORE] ??= new Map<string, number[]>());

const recent = (teacherId: string, now: number) => (readings.get(teacherId) ?? []).filter((time) => now - time < WINDOW_MS);

export function recentScanReadings(teacherId: string, now = Date.now()): number {
  return recent(teacherId, now).length;
}

/**
 * Counts a reading BEFORE the model is called, so that simultaneous imports
 * see each other. The returned function uncounts it, once: for a reading that
 * never reached the model, or that is recorded in the database instead.
 */
export function countScanReading(teacherId: string, now = Date.now()): () => void {
  readings.set(teacherId, [...recent(teacherId, now), now]);
  if (readings.size > 5000)
    for (const [key, times] of readings) if (!times.some((time) => now - time < WINDOW_MS)) readings.delete(key);
  let counted = true;
  return () => {
    if (!counted) return;
    counted = false;
    const times = readings.get(teacherId) ?? [];
    const index = times.indexOf(now);
    if (index >= 0) readings.set(teacherId, [...times.slice(0, index), ...times.slice(index + 1)]);
  };
}

export type FailedReadingOutcome = "timeout" | "invalid_output" | "model_error";

/**
 * How a failed reading is recorded, from the reader's code; null when the
 * model was never called (missing key, empty class, no question, file size).
 */
export function failedReadingOutcome(code: string): FailedReadingOutcome | null {
  if (!code.startsWith("SCAN_MODEL_")) return null;
  if (code === "SCAN_MODEL_TIMEOUT") return "timeout";
  return code === "SCAN_MODEL_EMPTY" || code === "SCAN_MODEL_INVALID_OUTPUT" ? "invalid_output" : "model_error";
}
