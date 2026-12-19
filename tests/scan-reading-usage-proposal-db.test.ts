// The scan-reading usage PROPOSAL (supabase/proposals, not a migration),
// applied on the real schema in PGlite on top of every migration and of the
// live head: what a successful reading records, who can record and read it,
// what stays refused, that the current app's records are unaffected, and that
// the rollback restores the exact schema without ever deleting a record.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { createMigratedDatabase, seedSchoolFixture, type SchoolFixtureIds } from "./helpers/pg";

const ROOT = path.join(__dirname, "..");
const PROPOSAL = path.join(ROOT, "supabase", "proposals", "20261010110000_scan_reading_usage.sql");
const up = readFileSync(PROPOSAL, "utf8");
const down = readFileSync(PROPOSAL.replace(/\.sql$/, ".down.sql"), "utf8");
const FINGERPRINT = readFileSync(path.join(ROOT, "scripts", "schema-fingerprint.sql"), "utf8");
const LIVE_HEAD = "20261004090000_engine_signed_analyses.sql";
/** The outcomes the current app writes (lib/pedagogy/usage.ts). */
const CURRENT_OUTCOMES = ["errors_found", "no_error_observed", "insufficient_evidence", "reused", "model_error", "timeout", "invalid_output", "persistence_error"];

const fingerprint = async (db: PGlite) =>
  (await db.query<{ object: string; hash: string }>(FINGERPRINT)).rows.map((row) => `${row.object}\t${row.hash}`);

for (const upTo of [undefined, LIVE_HEAD])
  describe(upTo ? "on the live head schema" : "on every migration", () => {
    let db: PGlite;
    let ids: SchoolFixtureIds;
    let assessmentId: string;
    let otherTeacher: string;
    let director: string;
    let original: string[];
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
    const record = (user: string, patch: { outcome?: string; called?: boolean; run?: string | null; tokens?: number | null; rejected?: number } = {}) => {
      const values = { outcome: "transcribed", called: true, run: null, tokens: 2000, rejected: 0, ...patch };
      return as<{ id: string }>(
        user,
        "select public.focus_record_ai_usage($1, $2, 'reader-model', 'high', $3, $4, 5000, $5, $5, null, $5, $6) as id",
        [assessmentId, values.run, values.outcome, values.called, values.tokens, values.rejected],
      );
    };
    const outcomes = async () =>
      (await db.query<{ outcome: string }>("select outcome from public.ai_usage_events order by outcome")).rows.map((row) => row.outcome);

    before(async () => {
      db = await createMigratedDatabase(upTo ? { upTo } : {});
      ids = await seedSchoolFixture(db);
      otherTeacher = await one("insert into auth.users default values returning id");
      director = await one("insert into auth.users default values returning id");
      await db.query("insert into public.school_memberships(school_id, user_id, role) values ($1, $2, 'teacher'), ($1, $3, 'admin')", [ids.school, otherTeacher, director]);
      assessmentId = await one(
        "insert into public.assessments(school_id, class_id, subject_id, teacher_id, title, date) values ($1, $2, $3, $4, 'Contrôle (fictif)', '2026-10-01') returning id",
        [ids.school, ids.classId, ids.subject, ids.teacher],
      );
      original = await fingerprint(db);
    });
    after(async () => {
      await db.close();
    });

    test("without the proposal a successful reading is refused, which is why the app counts it in memory", async () => {
      await assert.rejects(record(ids.teacher), /ai_usage_events_outcome_check/);
      await record(ids.teacher, { outcome: "errors_found" });
      assert.deepEqual(await outcomes(), ["errors_found"]);
    });

    test("it changes that table only and keeps the rows already recorded", async () => {
      const rows = (await db.query("select * from public.ai_usage_events")).rows;
      await db.exec(up);
      assert.deepEqual((await db.query("select * from public.ai_usage_events")).rows, rows);
      const changed = (await fingerprint(db)).filter((line) => !original.includes(line));
      assert.deepEqual(changed.map((line) => line.split("\t")[0]), ["table ai_usage_events"]);
      assert.equal((await fingerprint(db)).length, original.length, "no object added or removed");
    });

    test("everything the current app records is still accepted", async () => {
      for (const outcome of CURRENT_OUTCOMES)
        await record(ids.teacher, outcome === "reused" ? { outcome, called: false, tokens: null } : { outcome });
      await assert.rejects(record(ids.teacher, { outcome: "great_success" }), /ai_usage_events_outcome_check/);
    });

    test("a successful reading is one model call of the hour and of the school's cost", async () => {
      const calls = async () =>
        // The two reads that must see it: the hourly limit (lib/pedagogy/usage.ts)
        // and the cost per school (docs/AI_USAGE.md).
        (await as<{ calls: number; tokens: number }>(
          ids.teacher,
          "select count(*)::int as calls, sum(total_tokens)::int as tokens from public.ai_usage_events where teacher_id = $1 and model_called and created_at >= now() - interval '1 hour'",
          [ids.teacher],
        ))[0];
      const previous = await calls();
      const [{ id }] = await record(ids.teacher);
      assert.deepEqual(await calls(), { calls: previous.calls + 1, tokens: previous.tokens + 2000 });
      const { rows } = await db.query("select school_id, teacher_id, assessment_id, analysis_run_id, model_called from public.ai_usage_events where id = $1", [id]);
      assert.deepEqual(rows, [{ school_id: ids.school, teacher_id: ids.teacher, assessment_id: assessmentId, analysis_run_id: null, model_called: true }]);
    });

    test("a reading without a model call, with an analysis run or with rejected candidates is refused", async () => {
      await assert.rejects(record(ids.teacher, { called: false, tokens: null }), /ai_usage_events_transcribed_check/);
      await assert.rejects(record(ids.teacher, { rejected: 1 }), /ai_usage_events_transcribed_check/);
      await assert.rejects(record(ids.teacher, { run: randomUUID() }), /run not accessible/);
      const run = await one(
        "insert into public.ai_analysis_runs(school_id, teacher_id, student_id, assessment_id, model, input_hash, status) values ($1, $2, $3, $4, 'm', repeat('a', 64), 'completed') returning id",
        [ids.school, ids.teacher, ids.students[0], assessmentId],
      );
      await assert.rejects(record(ids.teacher, { run }), /ai_usage_events_transcribed_check/);
    });

    test("who writes and who reads does not change", async () => {
      const before = await outcomes();
      await assert.rejects(record(otherTeacher), /not accessible/);
      await assert.rejects(record(ids.students[0]), /not accessible/);
      await assert.rejects(
        as(ids.teacher, "insert into public.ai_usage_events(school_id, teacher_id, model, outcome, model_called) values ($1, $2, 'm', 'transcribed', true)", [ids.school, ids.teacher]),
        /permission denied/,
      );
      assert.deepEqual(await outcomes(), before);
      const readable = async (user: string) => (await as(user, "select 1 from public.ai_usage_events where outcome = 'transcribed'")).length;
      assert.equal(await readable(ids.teacher), 1);
      assert.equal(await readable(director), 1);
      assert.equal(await readable(otherTeacher), 0);
      assert.equal(await readable(ids.students[0]), 0);
    });

    test("deleting the assessment keeps the reading in the cost, without the link", async () => {
      await db.exec("begin");
      await db.query("delete from public.ai_analysis_runs where assessment_id = $1", [assessmentId]);
      await db.query("delete from public.assessments where id = $1", [assessmentId]);
      const { rows } = await db.query("select assessment_id, total_tokens from public.ai_usage_events where outcome = 'transcribed'");
      await db.exec("rollback");
      assert.deepEqual(rows, [{ assessment_id: null, total_tokens: 2000 }]);
    });

    test("the rollback refuses to lose a recorded reading, then restores the exact schema", async () => {
      const applied = await fingerprint(db);
      const recorded = await outcomes();
      await assert.rejects(db.exec(down), /1 recorded reading\(s\) would not fit the previous schema: rollback refused/);
      assert.deepEqual(await fingerprint(db), applied, "a refused rollback changes nothing");
      assert.deepEqual(await outcomes(), recorded);

      await db.exec("delete from public.ai_usage_events where outcome = 'transcribed'");
      await db.exec(down);
      assert.deepEqual(await fingerprint(db), original);
      await assert.rejects(record(ids.teacher), /ai_usage_events_outcome_check/);
      // And it applies again on top of its rollback.
      await db.exec(up);
      assert.deepEqual(await fingerprint(db), applied);
    });
  });
