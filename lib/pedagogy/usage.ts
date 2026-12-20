import "server-only";

// AI usage of a teacher: one row and one log line per request, and the hourly
// limit shared by the analyses and the readings of scanned copies.

import { pedagogicalReasoningEffort, type ModelUsage, type ReasoningEffort } from "@/lib/pedagogy/openai-client";
import { recentScanReadings } from "@/lib/pedagogy/scan-readings";
import { ensureOk, type SupabaseClient } from "@/lib/pedagogy/server";

export type UsageOutcome =
  | "errors_found"
  | "no_error_observed"
  | "insufficient_evidence"
  | "reused"
  | "model_error"
  | "timeout"
  | "invalid_output"
  | "persistence_error";

/**
 * One usage row and one log line per request: model, latency, tokens, outcome.
 * No student identifier or content. Recording never changes the result.
 */
export async function recordUsage(
  supabase: SupabaseClient,
  event: {
    assessmentId: string;
    runId: string | null;
    model: string;
    outcome: UsageOutcome;
    modelCalled: boolean;
    /** Effort sent to the model (the analysis effort by default); ignored when it was not called. */
    reasoningEffort?: ReasoningEffort;
    latencyMs?: number | null;
    usage?: ModelUsage | null;
    rejectedCandidates?: number;
    stage?: "analysis" | "scan";
  },
) {
  const reasoningEffort = event.modelCalled ? (event.reasoningEffort ?? pedagogicalReasoningEffort()) : null;
  const line = {
    event: "focus.ai_usage",
    stage: event.stage ?? "analysis",
    model: event.model,
    reasoningEffort,
    outcome: event.outcome,
    reused: event.outcome === "reused",
    modelCalled: event.modelCalled,
    latencyMs: event.latencyMs ?? null,
    inputTokens: event.usage?.inputTokens ?? null,
    outputTokens: event.usage?.outputTokens ?? null,
    reasoningTokens: event.usage?.reasoningTokens ?? null,
    totalTokens: event.usage?.totalTokens ?? null,
    rejectedCandidates: event.rejectedCandidates ?? 0,
  };
  console.info(JSON.stringify(line));
  const { error } = await supabase.rpc("focus_record_ai_usage", {
    p_assessment_id: event.assessmentId,
    p_analysis_run_id: event.runId,
    p_model: event.model,
    p_reasoning_effort: reasoningEffort,
    p_outcome: event.outcome,
    p_model_called: event.modelCalled,
    p_latency_ms: event.latencyMs == null ? null : Math.min(Math.round(event.latencyMs), 600_000),
    p_input_tokens: line.inputTokens,
    p_output_tokens: line.outputTokens,
    p_reasoning_tokens: line.reasoningTokens,
    p_total_tokens: line.totalTokens,
    p_rejected_candidates: Math.min(line.rejectedCandidates, 100),
  });
  if (error) console.error("FOCUS AI usage not recorded", { code: error.code });
}

/** Model calls of this teacher in the last hour: failed calls count, reuses do not. */
export async function modelCallsLastHour(supabase: SupabaseClient, teacherId: string): Promise<number> {
  const recorded = await supabase
    .from("ai_usage_events")
    .select("id", { count: "exact", head: true })
    .eq("teacher_id", teacherId)
    .eq("model_called", true)
    .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  ensureOk(recorded.error, "Appels récents à l’IA");
  return (recorded.count ?? 0) + recentScanReadings(teacherId);
}
