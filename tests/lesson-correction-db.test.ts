// Correction of a declared lesson (migration 20261011100000,
// focus_update_declared_lesson) on the real schema in PGlite with every
// migration: the owner corrects date, summary, class and competencies
// atomically; another teacher, a student, the direction, a disabled teacher
// and anon cannot; invalid input leaves the lesson untouched; the rollback
// removes the function and keeps the lessons.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { createMigratedDatabase } from "./helpers/pg";

const ROLLBACK = path.join(__dirname, "..", "supabase", "rollback", "20261011100000_update_declared_lesson.down.sql");
const DECLARE = "select public.focus_declare_lesson($1, $2, $3::date, $4, $5::uuid[]) as id";
const UPDATE = "select public.focus_update_declared_lesson($1, $2, $3, $4::date, $5, $6::uuid[]) as id";

describe("lesson correction on every migration", () => {
  let db: PGlite;
  const ids = {} as Record<
    "school" | "other" | "year" | "classA" | "classB" | "classC" | "math" | "physics" | "teacher" | "coTeacher" |
    "student" | "director" | "comp1" | "comp2" | "comp3" | "physicsComp" | "otherComp" | "otherClass" | "otherMath" | "lesson",
    string
  >;
  const one = async (sql: string, params: unknown[] = []) => (await db.query<{ id: string }>(sql, params)).rows[0].id;
  async function as<T = Record<string, unknown>>(userId: string, sql: string, params: unknown[] = []) {
    await db.exec("begin");
    try {
      await db.exec("set local role authenticated");
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
      const { rows } = await db.query<T>(sql, params);
      await db.exec("commit");
      return rows;
    } catch (error) {
      await db.exec("rollback");
      throw error;
    }
  }
  const snapshot = async (lessonId: string) => {
    const lesson = (await db.query<{ class_id: string; subject_id: string; date: string; summary: string; teacher_id: string }>(
      "select class_id, subject_id, date::text as date, summary, teacher_id from public.lessons where id = $1", [lessonId])).rows[0];
    const links = (await db.query<{ competency_id: string }>(
      "select competency_id from public.lesson_competencies where lesson_id = $1 order by competency_id", [lessonId])).rows.map(r => r.competency_id);
    return { ...lesson, links };
  };

  before(async () => {
    db = await createMigratedDatabase();
    ids.school = await one("insert into public.schools(name) values ('Lycée (fictif)') returning id");
    ids.other = await one("insert into public.schools(name) values ('Autre lycée (fictif)') returning id");
    ids.year = await one("insert into public.academic_years(school_id, name, starts_at, ends_at, active) values ($1, '2026-2027', '2026-09-01', '2027-07-04', true) returning id", [ids.school]);
    for (const key of ["classA", "classB", "classC"] as const)
      ids[key] = await one("insert into public.classes(school_id, academic_year_id, name, level) values ($1, $2, $3, 'Seconde') returning id", [ids.school, ids.year, "2nde " + key.slice(-1)]);
    ids.math = await one("insert into public.subjects(school_id, name, code) values ($1, 'Mathématiques', 'MATH') returning id", [ids.school]);
    ids.physics = await one("insert into public.subjects(school_id, name, code) values ($1, 'Physique-chimie', 'PC') returning id", [ids.school]);
    for (const key of ["teacher", "coTeacher", "student", "director"] as const) ids[key] = await one("insert into auth.users default values returning id");
    for (const [key, role] of [["teacher", "teacher"], ["coTeacher", "teacher"], ["student", "student"], ["director", "admin"]] as const)
      await db.query("insert into public.school_memberships(school_id, user_id, role) values ($1, $2, $3)", [ids.school, ids[key], role]);
    for (const [teacher, klass] of [[ids.teacher, ids.classA], [ids.teacher, ids.classB], [ids.coTeacher, ids.classA]])
      await db.query("insert into public.teacher_assignments(school_id, teacher_id, class_id, subject_id) values ($1, $2, $3, $4)", [ids.school, teacher, klass, ids.math]);
    ids.comp1 = await one("insert into public.competencies(school_id, subject_id, name) values ($1, $2, 'Calcul littéral') returning id", [ids.school, ids.math]);
    ids.comp2 = await one("insert into public.competencies(school_id, subject_id, name) values ($1, $2, 'Équations') returning id", [ids.school, ids.math]);
    ids.comp3 = await one("insert into public.competencies(school_id, subject_id, name) values ($1, $2, 'Fonctions') returning id", [ids.school, ids.math]);
    ids.physicsComp = await one("insert into public.competencies(school_id, subject_id, name) values ($1, $2, 'Mesure') returning id", [ids.school, ids.physics]);
    ids.otherMath = await one("insert into public.subjects(school_id, name, code) values ($1, 'Mathématiques', 'MATH') returning id", [ids.other]);
    ids.otherComp = await one("insert into public.competencies(school_id, subject_id, name) values ($1, $2, 'Autre école') returning id", [ids.other, ids.otherMath]);
    const otherYear = await one("insert into public.academic_years(school_id, name, starts_at, ends_at, active) values ($1, '2026-2027', '2026-09-01', '2027-07-04', true) returning id", [ids.other]);
    ids.otherClass = await one("insert into public.classes(school_id, academic_year_id, name, level) values ($1, $2, '2nde Z', 'Seconde') returning id", [ids.other, otherYear]);
    [{ id: ids.lesson }] = await as<{ id: string }>(ids.teacher, DECLARE, [ids.classA, ids.math, "2026-09-15", "Distributivité", [ids.comp1, ids.comp2]]);
  });
  after(async () => {
    await db.close();
  });

  test("the owner corrects date, summary, class and competencies in one call", async () => {
    const [{ id }] = await as<{ id: string }>(ids.teacher, UPDATE,
      [ids.lesson, ids.classB, ids.math, "2026-09-16", "  Identités remarquables ", [ids.comp3, ids.comp2, ids.comp3]]);
    assert.equal(id, ids.lesson);
    assert.deepEqual(await snapshot(ids.lesson), {
      class_id: ids.classB, subject_id: ids.math, date: "2026-09-16", summary: "Identités remarquables", teacher_id: ids.teacher,
      links: [ids.comp2, ids.comp3].sort(),
    });
  });

  test("invalid input is refused and leaves the lesson exactly as it was", async () => {
    const before = await snapshot(ids.lesson);
    const refused = (params: unknown[], pattern: RegExp) => assert.rejects(as(ids.teacher, UPDATE, params), pattern);
    await refused([ids.lesson, ids.classC, ids.math, "2026-09-16", "Classe non affectée", [ids.comp1]], /not assigned/);
    await refused([ids.lesson, ids.classB, ids.physics, "2026-09-16", "Matière non affectée", [ids.physicsComp]], /not assigned/);
    await refused([ids.lesson, ids.otherClass, ids.otherMath, "2026-09-16", "Autre école", [ids.otherComp]], /not assigned/);
    await refused([ids.lesson, ids.classB, ids.math, "2099-01-01", "Future", [ids.comp1]], /must have taken place/);
    await refused([ids.lesson, ids.classB, ids.math, "2026-08-20", "Avant la rentrée", [ids.comp1]], /within the class school year/);
    await refused([ids.lesson, ids.classB, ids.math, "2026-09-16", "   ", [ids.comp1]], /summary/);
    await refused([ids.lesson, ids.classB, ids.math, "2026-09-16", "Sans compétence", []], /one to twenty/);
    await refused([ids.lesson, ids.classB, ids.math, "2026-09-16", "Autre matière", [ids.physicsComp]], /outside the subject/);
    await refused([ids.lesson, ids.classB, ids.math, "2026-09-16", "Autre école", [ids.otherComp]], /outside the subject/);
    assert.deepEqual(await snapshot(ids.lesson), before);
  });

  test("nobody but the owner, with an active membership, corrects a lesson", async () => {
    const before = await snapshot(ids.lesson);
    const params = [ids.lesson, ids.classA, ids.math, "2026-09-17", "Usurpée", [ids.comp1]];
    // A co-teacher of the target class is assigned, but the lesson is not theirs.
    await assert.rejects(as(ids.coTeacher, UPDATE, params), /lesson not owned/);
    await assert.rejects(as(ids.student, UPDATE, params), /not assigned/);
    await assert.rejects(as(ids.director, UPDATE, params), /not assigned/);
    await db.query("update public.school_memberships set status = 'disabled' where user_id = $1", [ids.teacher]);
    await assert.rejects(as(ids.teacher, UPDATE, params), /not assigned/);
    await db.query("update public.school_memberships set status = 'active' where user_id = $1", [ids.teacher]);
    // An unknown lesson id is refused the same way.
    await assert.rejects(as(ids.teacher, UPDATE, ["00000000-0000-4000-8000-000000000000", ...params.slice(1)]), /lesson not owned/);
    assert.deepEqual(await snapshot(ids.lesson), before);
    const anon = await db.query<{ granted: boolean }>(
      "select has_function_privilege('anon', 'public.focus_update_declared_lesson(uuid, uuid, uuid, date, text, uuid[])', 'execute') as granted");
    assert.equal(anon.rows[0].granted, false);
    // Direct table writes stay closed for the owner too.
    await assert.rejects(as(ids.teacher, "update public.lessons set summary = 'Direct' where id = $1", [ids.lesson]), /permission denied/);
  });

  test("the rollback removes the function and keeps the corrected lesson", async () => {
    const before = await snapshot(ids.lesson);
    await db.exec(readFileSync(ROLLBACK, "utf8"));
    const left = await db.query<{ n: number }>("select count(*)::int as n from pg_proc where proname = 'focus_update_declared_lesson'");
    assert.equal(left.rows[0].n, 0);
    assert.deepEqual(await snapshot(ids.lesson), before);
  });
});
