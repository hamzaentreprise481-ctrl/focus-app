# AI usage, cost guard and budget design

## What is recorded (implemented)

Every analysis request writes one row to `public.ai_usage_events` through
`focus_record_ai_usage` (migration `20260927100000`) and one JSON log line
`{"event":"focus.ai_usage", …}`:

| Field | Meaning |
| --- | --- |
| `model`, `reasoning_effort` | model used; effort sent (`FOCUS_AI_REASONING_EFFORT`, default `low`) |
| `outcome` | `errors_found`, `no_error_observed`, `insufficient_evidence`, `reused`, `model_error`, `timeout`, `invalid_output`, `persistence_error` |
| `model_called` | false for a reuse of the current result or a copy with no answer |
| `latency_ms` | model call duration (also for failed calls) |
| `input_tokens`, `output_tokens`, `reasoning_tokens`, `total_tokens` | provider usage, null when not reported |
| `rejected_candidates` | findings refused by the FOCUS checks |
| `school_id`, `teacher_id`, `assessment_id`, `analysis_run_id` | attribution |

Never recorded: student identifiers, answers, prompts, model output text,
provider error bodies, keys. Teachers read their own rows, school admins
their school's; nobody can write them directly.

## Emergency guard (implemented)

`FOCUS_AI_HOURLY_LIMIT` (default 150): model calls per teacher in the last
hour, counted from `ai_usage_events` where `model_called` — failed calls
count, reuses do not.

Readings of scanned or photographed copies share this limit: it is checked
before the file is sent and again before the model is called. One reading
counts as one call, whatever the number of pages.

- A failed reading is recorded in `ai_usage_events` (`model_error`, `timeout`
  or `invalid_output`).
- A **successful** reading is not: the table has no outcome for it, and adding
  one needs a migration. It is counted in the server process
  (`lib/pedagogy/scan-readings.ts`), so each serverless instance keeps its own
  count and a restart forgets it. Its tokens are in the `focus.scan_import`
  log line, not in the per-school query below.

The Student assistant has its own brake (20 questions per 10 minutes, also per
server process) and records no usage.

### Recording successful readings (proposal, not applied)

`supabase/proposals/20261010110000_scan_reading_usage.sql` adds the outcome
`transcribed` to `ai_usage_events`: the limit then holds across server
instances and restarts, and the tokens of readings enter the cost query below.
Nothing uses it yet. To adopt it, on the owner's decision:

1. Move the two files to `supabase/migrations/` and `supabase/rollback/`, with
   a version later than the newest migration. Update what is pinned to that
   version: `REQUIRED_SCHEMA_VERSION`, `supabase/staging/verify.sql`,
   `scripts/test-local-supabase.mjs` and their tests; add the pair to
   `tests/migration-rollback.test.ts`.
2. Apply it on staging before deploying code that requires it: until then that
   code reports its database as out of date. The current app keeps working on
   the new schema.
3. In the app, return the token usage from `transcribeScan`, record
   `transcribed` in `readStack` (`scan-actions.ts`) and uncount the reading
   once it is recorded, otherwise it counts twice. The count in the server
   process then covers only the readings in progress, and those whose record
   failed.

The rollback refuses to run while readings are recorded; it never deletes
them. Going back to a previous version of the app does not need it.

## Cost per school and day

```sql
select school_id, date_trunc('day', created_at at time zone 'Europe/Paris') as day,
       count(*) filter (where model_called) as model_calls,
       count(*) filter (where outcome = 'reused') as reuses,
       sum(input_tokens) as input_tokens, sum(output_tokens) as output_tokens,
       percentile_cont(0.5) within group (order by latency_ms) filter (where model_called) as median_latency_ms
from public.ai_usage_events
group by 1, 2 order by 2 desc, 1;
```

Multiply by the provider's current per-token prices for the model in use
(not stored here: prices change).

## Per-school daily budget (design, not implemented)

Needed before more than one school uses FOCUS:

1. `ai_school_budgets(school_id primary key, daily_token_limit integer,
   daily_call_limit integer, updated_by, updated_at)`, written by service
   role only.
2. `focus_ai_budget_reserve(p_assessment_id, p_estimated_tokens)` —
   SECURITY DEFINER: takes a per-school advisory lock, sums today's
   `total_tokens` (Europe/Paris day) plus open reservations, refuses with a
   clear error when the budget would be exceeded, otherwise inserts a
   reservation row. The estimate is the input size plus the maximum output.
3. The server action reserves before calling the model and
   `focus_record_ai_usage` settles the reservation with the real tokens
   (a failed call releases it).
4. The dashboard shows the teacher that the school's daily analysis budget
   is reached, instead of a generic failure.

The advisory lock makes concurrent requests of one school serialise at the
reservation step only; the model call itself is not serialised.
