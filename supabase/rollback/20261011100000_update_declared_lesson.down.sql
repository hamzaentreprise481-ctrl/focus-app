-- Rollback of 20261011100000_update_declared_lesson: removes the function only.
-- Corrections already made stay as ordinary rows of public.lessons and
-- public.lesson_competencies.
drop function if exists public.focus_update_declared_lesson(uuid, uuid, uuid, date, text, uuid[]);
