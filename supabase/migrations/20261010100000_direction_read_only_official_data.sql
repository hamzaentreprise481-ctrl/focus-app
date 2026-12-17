-- Release candidate migration. Apply only after staging and backup review.
-- FOCUS Direction uses the existing school_memberships role 'admin'. The
-- Direction app only reads, but the database still grants that role, through
-- the permissive policies of the base schema, direct writes that the product
-- contract does not give the direction:
--   * official pedagogical data of any assessment of the school: assessments
--     (update, delete), results, competency levels, recorded answers,
--     questions and corrections, subject files, question notions;
--   * self-escalation: an admin can add a 'teacher' membership for their own
--     account (the unique key is school × user × role) and assign themselves
--     to any class and subject, which opens the Teacher space and its writes.
--
-- This proposal adds RESTRICTIVE policies for `authenticated` (ANDed with the
-- existing permissive ones, which are not restated):
--   * official pedagogical data: only the assessment's own teacher writes —
--     exactly what the permissive policies already allow teachers, without
--     the "or is_school_admin" branch;
--   * school_memberships and teacher_assignments: no one writes a row about
--     their own account. The admin keeps managing everyone else's.
-- service_role (provisioning scripts) and SECURITY DEFINER functions are not
-- concerned. Unchanged and reported: the audited
-- focus_review_pedagogical_recommendation still lets the school admin
-- confirm or dismiss a hypothesis (Teacher contract), and the admin still
-- administers the school structure (classes, subjects, référentiel,
-- enrollments, other accounts' memberships and assignments).
--
-- Independent of the pending Teacher migrations (20261007090000,
-- 20261007130000, 20261009120000); tested on every migration and on the live
-- head 20261004090000 by tests/direction-read-only-proposal-db.test.ts.
-- Rollback: supabase/proposals/20261010100000_direction_read_only_official_data.down.sql.
-- Included in this release candidate; original proposal retained for reference.

-- Assessments: the permissive INSERT already requires teacher_id = auth.uid().
create policy assessments_owner_update on public.assessments
  as restrictive for update to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));
create policy assessments_owner_delete on public.assessments
  as restrictive for delete to authenticated
  using (teacher_id = (select auth.uid()));

-- Results.
create policy assessment_results_owner_insert on public.assessment_results
  as restrictive for insert to authenticated
  with check (exists (select 1 from public.assessments a
                      where a.id = assessment_id and a.teacher_id = (select auth.uid())));
create policy assessment_results_owner_update on public.assessment_results
  as restrictive for update to authenticated
  using (exists (select 1 from public.assessments a
                 where a.id = assessment_id and a.teacher_id = (select auth.uid())))
  with check (exists (select 1 from public.assessments a
                      where a.id = assessment_id and a.teacher_id = (select auth.uid())));
create policy assessment_results_owner_delete on public.assessment_results
  as restrictive for delete to authenticated
  using (exists (select 1 from public.assessments a
                 where a.id = assessment_id and a.teacher_id = (select auth.uid())));

-- Competency levels.
create policy competency_results_owner_insert on public.competency_results
  as restrictive for insert to authenticated
  with check (exists (select 1 from public.assessment_results ar
                      join public.assessments a on a.id = ar.assessment_id
                      where ar.id = assessment_result_id and a.teacher_id = (select auth.uid())));
create policy competency_results_owner_update on public.competency_results
  as restrictive for update to authenticated
  using (exists (select 1 from public.assessment_results ar
                 join public.assessments a on a.id = ar.assessment_id
                 where ar.id = assessment_result_id and a.teacher_id = (select auth.uid())))
  with check (exists (select 1 from public.assessment_results ar
                      join public.assessments a on a.id = ar.assessment_id
                      where ar.id = assessment_result_id and a.teacher_id = (select auth.uid())));
create policy competency_results_owner_delete on public.competency_results
  as restrictive for delete to authenticated
  using (exists (select 1 from public.assessment_results ar
                 join public.assessments a on a.id = ar.assessment_id
                 where ar.id = assessment_result_id and a.teacher_id = (select auth.uid())));

-- Recorded answers, questions and corrections, subject files.
create policy student_responses_owner_insert on public.student_responses
  as restrictive for insert to authenticated
  with check (exists (select 1 from public.assessments a
                      where a.id = assessment_id and a.teacher_id = (select auth.uid())));
create policy student_responses_owner_update on public.student_responses
  as restrictive for update to authenticated
  using (exists (select 1 from public.assessments a
                 where a.id = assessment_id and a.teacher_id = (select auth.uid())))
  with check (exists (select 1 from public.assessments a
                      where a.id = assessment_id and a.teacher_id = (select auth.uid())));
create policy student_responses_owner_delete on public.student_responses
  as restrictive for delete to authenticated
  using (exists (select 1 from public.assessments a
                 where a.id = assessment_id and a.teacher_id = (select auth.uid())));

create policy assessment_questions_owner_insert on public.assessment_questions
  as restrictive for insert to authenticated
  with check (exists (select 1 from public.assessments a
                      where a.id = assessment_id and a.teacher_id = (select auth.uid())));
create policy assessment_questions_owner_update on public.assessment_questions
  as restrictive for update to authenticated
  using (exists (select 1 from public.assessments a
                 where a.id = assessment_id and a.teacher_id = (select auth.uid())))
  with check (exists (select 1 from public.assessments a
                      where a.id = assessment_id and a.teacher_id = (select auth.uid())));
create policy assessment_questions_owner_delete on public.assessment_questions
  as restrictive for delete to authenticated
  using (exists (select 1 from public.assessments a
                 where a.id = assessment_id and a.teacher_id = (select auth.uid())));

create policy assessment_materials_owner_insert on public.assessment_materials
  as restrictive for insert to authenticated
  with check (exists (select 1 from public.assessments a
                      where a.id = assessment_id and a.teacher_id = (select auth.uid())));
create policy assessment_materials_owner_update on public.assessment_materials
  as restrictive for update to authenticated
  using (exists (select 1 from public.assessments a
                 where a.id = assessment_id and a.teacher_id = (select auth.uid())))
  with check (exists (select 1 from public.assessments a
                      where a.id = assessment_id and a.teacher_id = (select auth.uid())));
create policy assessment_materials_owner_delete on public.assessment_materials
  as restrictive for delete to authenticated
  using (exists (select 1 from public.assessments a
                 where a.id = assessment_id and a.teacher_id = (select auth.uid())));

-- Notions assessed by each question.
create policy question_curriculum_nodes_owner_insert on public.question_curriculum_nodes
  as restrictive for insert to authenticated
  with check (exists (select 1 from public.assessment_questions q
                      join public.assessments a on a.id = q.assessment_id
                      where q.id = question_id and a.teacher_id = (select auth.uid())));
create policy question_curriculum_nodes_owner_update on public.question_curriculum_nodes
  as restrictive for update to authenticated
  using (exists (select 1 from public.assessment_questions q
                 join public.assessments a on a.id = q.assessment_id
                 where q.id = question_id and a.teacher_id = (select auth.uid())))
  with check (exists (select 1 from public.assessment_questions q
                      join public.assessments a on a.id = q.assessment_id
                      where q.id = question_id and a.teacher_id = (select auth.uid())));
create policy question_curriculum_nodes_owner_delete on public.question_curriculum_nodes
  as restrictive for delete to authenticated
  using (exists (select 1 from public.assessment_questions q
                 join public.assessments a on a.id = q.assessment_id
                 where q.id = question_id and a.teacher_id = (select auth.uid())));

-- No self-escalation: nobody writes a membership or an assignment of their
-- own account (per command, so reading one's own rows is unaffected).
create policy school_memberships_not_self_insert on public.school_memberships
  as restrictive for insert to authenticated
  with check (user_id <> (select auth.uid()));
create policy school_memberships_not_self_update on public.school_memberships
  as restrictive for update to authenticated
  using (user_id <> (select auth.uid()))
  with check (user_id <> (select auth.uid()));
create policy school_memberships_not_self_delete on public.school_memberships
  as restrictive for delete to authenticated
  using (user_id <> (select auth.uid()));

create policy teacher_assignments_not_self_insert on public.teacher_assignments
  as restrictive for insert to authenticated
  with check (teacher_id <> (select auth.uid()));
create policy teacher_assignments_not_self_update on public.teacher_assignments
  as restrictive for update to authenticated
  using (teacher_id <> (select auth.uid()))
  with check (teacher_id <> (select auth.uid()));
create policy teacher_assignments_not_self_delete on public.teacher_assignments
  as restrictive for delete to authenticated
  using (teacher_id <> (select auth.uid()));

-- Direction must also be read-only through SECURITY DEFINER RPCs.
-- An active class/subject teacher may review; school admin alone is insufficient.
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
  if not found or v_assessment.school_id is distinct from v_rec.school_id
     or not coalesce(public.teaches_class_subject(v_assessment.class_id, v_assessment.subject_id), false) then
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

