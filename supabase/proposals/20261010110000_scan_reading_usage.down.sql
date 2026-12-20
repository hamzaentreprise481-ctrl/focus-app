-- Rollback of the scan-reading usage PROPOSAL: restores the previous outcome
-- check. It refuses to run while readings are recorded, and never deletes or
-- relabels them: no other outcome describes them truthfully. An app that does
-- not know 'transcribed' works on the new schema, so going back to a previous
-- version of the app does not need this rollback.
do $$
declare
  v_count bigint;
begin
  select count(*) into v_count from public.ai_usage_events where outcome = 'transcribed';
  if v_count > 0 then
    raise exception '% recorded reading(s) would not fit the previous schema: rollback refused, nothing changed', v_count
      using errcode = '55000';
  end if;
end;
$$;

alter table public.ai_usage_events
  drop constraint ai_usage_events_transcribed_check,
  drop constraint ai_usage_events_outcome_check,
  add constraint ai_usage_events_outcome_check check (outcome in (
    'errors_found', 'no_error_observed', 'insufficient_evidence', 'reused',
    'model_error', 'timeout', 'invalid_output', 'persistence_error'
  ));
