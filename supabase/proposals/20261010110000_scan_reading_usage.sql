-- PROPOSAL — NOT IN supabase/migrations, NOT APPLIED ANYWHERE.
-- Every outcome of public.ai_usage_events describes an ANALYSIS. The reading
-- of scanned or photographed copies calls the model too: a failed reading
-- fits (model_error, timeout, invalid_output), a successful one does not. The
-- app therefore counts successful readings in the server process only
-- (lib/pedagogy/scan-readings.ts): each serverless instance has its own
-- count, a restart forgets it, and their tokens are missing from the cost per
-- school (docs/AI_USAGE.md).
--
-- This proposal adds one outcome, 'transcribed': the model read the copies
-- and its output passed the checks. It says nothing about the legibility of
-- the copies nor about the answers. Such a row always has model_called, and
-- never an analysis run or rejected candidates.
--
-- Unchanged: the columns, the existing rows, RLS and grants, and
-- focus_record_ai_usage, still the only way to write (it passes the outcome
-- through and checks that the caller teaches that assessment).
--
-- Order: database first. The current app works on this schema without any
-- change; an app that records 'transcribed' needs this schema.
-- Adoption steps: docs/AI_USAGE.md.
--
-- Independent of the two other proposals; tested on every migration and on
-- the live head 20261004090000 by tests/scan-reading-usage-proposal-db.test.ts.
-- Rollback: supabase/proposals/20261010110000_scan_reading_usage.down.sql.
-- To adopt it, the owner moves it into supabase/migrations (staging first).

-- One statement: the table is never without its outcome check.
alter table public.ai_usage_events
  drop constraint ai_usage_events_outcome_check,
  add constraint ai_usage_events_outcome_check check (outcome in (
    'errors_found', 'no_error_observed', 'insufficient_evidence', 'reused',
    'model_error', 'timeout', 'invalid_output', 'persistence_error',
    'transcribed'
  )),
  add constraint ai_usage_events_transcribed_check check (
    outcome <> 'transcribed'
    or (model_called and analysis_run_id is null and rejected_candidates = 0)
  );
