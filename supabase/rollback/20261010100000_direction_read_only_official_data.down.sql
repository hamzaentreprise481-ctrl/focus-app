-- Rollback of 20261010100000_direction_read_only_official_data.
-- 1. Drops its restrictive policies; the permissive policies of the base
--    schema are untouched (same statements as the proposal's rollback).
-- 2. Restores focus_review_pedagogical_recommendation exactly as
--    20261002120000_access_integrity_hardening defined it (assigned teacher
--    OR school admin), copied verbatim from that migration.
drop policy if exists assessments_owner_update on public.assessments;
drop policy if exists assessments_owner_delete on public.assessments;
drop policy if exists assessment_results_owner_insert on public.assessment_results;
drop policy if exists assessment_results_owner_update on public.assessment_results;
drop policy if exists assessment_results_owner_delete on public.assessment_results;
drop policy if exists competency_results_owner_insert on public.competency_results;
drop policy if exists competency_results_owner_update on public.competency_results;
drop policy if exists competency_results_owner_delete on public.competency_results;
drop policy if exists student_responses_owner_insert on public.student_responses;
drop policy if exists student_responses_owner_update on public.student_responses;
drop policy if exists student_responses_owner_delete on public.student_responses;
drop policy if exists assessment_questions_owner_insert on public.assessment_questions;
drop policy if exists assessment_questions_owner_update on public.assessment_questions;
drop policy if exists assessment_questions_owner_delete on public.assessment_questions;
drop policy if exists assessment_materials_owner_insert on public.assessment_materials;
drop policy if exists assessment_materials_owner_update on public.assessment_materials;
drop policy if exists assessment_materials_owner_delete on public.assessment_materials;
drop policy if exists question_curriculum_nodes_owner_insert on public.question_curriculum_nodes;
drop policy if exists question_curriculum_nodes_owner_update on public.question_curriculum_nodes;
drop policy if exists question_curriculum_nodes_owner_delete on public.question_curriculum_nodes;
drop policy if exists school_memberships_not_self_insert on public.school_memberships;
drop policy if exists school_memberships_not_self_update on public.school_memberships;
drop policy if exists school_memberships_not_self_delete on public.school_memberships;
drop policy if exists teacher_assignments_not_self_insert on public.teacher_assignments;
drop policy if exists teacher_assignments_not_self_update on public.teacher_assignments;
drop policy if exists teacher_assignments_not_self_delete on public.teacher_assignments;

create or replace function public.focus_review_pedagogical_recommendation(
  p_recommendation_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rec public.pedagogical_recommendations%rowtype;
  v_assessment public.assessments%rowtype;
  v_decision text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  v_decision := case p_decision when 'validate' then 'validated' when 'dismiss' then 'dismissed' end;
  if v_decision is null then
    raise exception 'invalid decision' using errcode = '22023';
  end if;
  if char_length(coalesce(v_note, '')) > 1000 then
    raise exception 'note longer than 1000 characters' using errcode = '22023';
  end if;

  select * into v_rec from public.pedagogical_recommendations where id = p_recommendation_id for update;
  if found then
    select * into v_assessment from public.assessments where id = v_rec.assessment_id;
  end if;
  if not found or not (
    public.teaches_class_subject(v_assessment.class_id, v_assessment.subject_id)
    or public.is_school_admin(v_rec.school_id)
  ) then
    raise exception 'recommendation not writable' using errcode = '42501';
  end if;
  if v_rec.superseded_at is not null then
    raise exception 'recommendation superseded by newer evidence' using errcode = '55000';
  end if;

  update public.pedagogical_recommendations
  set teacher_decision = v_decision,
      teacher_decided_at = now(),
      teacher_decided_by = auth.uid(),
      teacher_note = v_note,
      teacher_validated = (v_decision = 'validated'),
      dismissed_at = case when v_decision = 'dismissed' then now() end
  where id = p_recommendation_id;

  update public.error_observations
  set teacher_decision = v_decision,
      verified_by_teacher = (v_decision = 'validated')
  where analysis_run_id = v_rec.analysis_run_id
    and curriculum_node_id = v_rec.curriculum_node_id
    and student_id = v_rec.student_id
    and assessment_id = v_rec.assessment_id;

  insert into public.pedagogical_review_events (recommendation_id, school_id, student_id, decision, note, decided_by)
  values (p_recommendation_id, v_rec.school_id, v_rec.student_id, v_decision, v_note, auth.uid());

  return jsonb_build_object('decision', v_decision, 'studentId', v_rec.student_id, 'assessmentId', v_rec.assessment_id);
end;
$$;
revoke all on function public.focus_review_pedagogical_recommendation(uuid, text, text) from public, anon;
grant execute on function public.focus_review_pedagogical_recommendation(uuid, text, text) to authenticated;
