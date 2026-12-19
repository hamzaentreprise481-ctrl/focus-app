// scripts/preview-e2e.mjs is what .github/workflows/preview-e2e.yml runs on a
// Preview: the one check that uses the real reader and the real model. It
// follows the screens, so a change of the import or review path breaks it
// silently until a (paid) real run. This test runs the script itself against
// the built app and the local stack, with a SCRIPTED reader and model: it
// proves that the script still follows the product, nothing about quality.
//
//   npm run build && npm run test:e2e

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { LOCAL_TEACHER, startLocalStack, type LocalStack } from "../helpers/local-stack";

const APP_PORT = 3470;
const origin = `http://127.0.0.1:${APP_PORT}`;
/** The script waits minutes for a real reader; the scripted one answers at once. */
const SCRIPT_LIMIT_MS = 120_000;
let stack: LocalStack;
let app: ChildProcess;
let output = "";

const ANSWERS = ["A = 3x + 12", "B = x² + [illisible]", "2/3 + 1/4 = 3/7", "x = 5", "C = (x − 3)(x + 3)"];

before(async () => {
  stack = await startLocalStack({
    supabasePort: 54471,
    modelPort: 54479,
    // The name is not recognised and one answer is partly unread: the copy
    // goes to the teacher's review, as the script expects of a real photo.
    scan: (request) => ({
      pageCount: request.pages,
      isStudentWork: true,
      pages: Array.from({ length: request.pages }, (_, index) => ({ page: index + 1, orientation: 0, quality: "bonne", issues: [] })),
      copies: [
        {
          studentKey: null,
          studentNameRead: "",
          identificationConfidence: 0,
          groupingConfidence: 0.99,
          startPage: 1,
          endPage: request.pages,
          score: null,
          scoreConfidence: 0,
          responses: request.questionKeys.map((questionKey, index) => ({
            questionKey,
            status: index === 1 ? "partielle" : "ecrite",
            responseText: ANSWERS[index] ?? "",
            crossedOut: "",
            awardedPoints: index === 2 ? "0" : "",
            teacherAnnotation: "",
          })),
          warnings: [],
        },
      ],
      unassignedPages: [],
      warnings: [],
    }),
    script: [
      {
        excerpt: "2/3 + 1/4 = 3/7",
        nodeCode: "MATH.NUM.FRACTIONS.OPERATIONS",
        errorType: "concept",
        difficulty: "Additionner des fractions de dénominateurs différents",
        explanation: "Les numérateurs et les dénominateurs sont additionnés séparément.",
        recommendedAction: "Revenir au dénominateur commun avec une représentation en parts.",
      },
    ],
  });
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(APP_PORT), "-H", "127.0.0.1"], {
    env: { ...process.env, ...stack.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  app.stdout?.on("data", (chunk) => (output += chunk));
  app.stderr?.on("data", (chunk) => (output += chunk));
  for (let attempt = 0; ; attempt++) {
    try {
      if ((await fetch(`${origin}/connexion`)).ok) break;
    } catch {
      /* not listening yet */
    }
    if (attempt > 120) throw new Error(`next start did not answer:\n${output}`);
    await delay(250);
  }
});

after(async () => {
  app?.kill("SIGTERM");
  await stack?.close();
});

test("the real Preview check still follows the product, from sign-in to the student file", async () => {
  const out = mkdtempSync(path.join(tmpdir(), "focus-preview-script-"));
  const script = spawn(process.execPath, ["scripts/preview-e2e.mjs", origin, out], {
    env: {
      ...process.env,
      FOCUS_E2E_EMAIL: LOCAL_TEACHER.email,
      FOCUS_E2E_PASSWORD: LOCAL_TEACHER.password,
      // The local Storage stand-in is plain http, which the CSP blocks.
      FOCUS_E2E_BYPASS_CSP: "1",
      VERCEL_AUTOMATION_BYPASS_SECRET: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  script.stdout.on("data", (chunk) => (log += chunk));
  script.stderr.on("data", (chunk) => (log += chunk));
  const limit = setTimeout(() => script.kill("SIGTERM"), SCRIPT_LIMIT_MS);
  const code = await new Promise<number | null>((resolve) => script.on("close", resolve));
  clearTimeout(limit);
  assert.equal(code, 0, `preview-e2e.mjs did not finish (${stack.model.calls.length} model calls):\n${log}`);

  const result = JSON.parse(readFileSync(path.join(out, "result.json"), "utf8"));
  assert.equal(result.verdict, "PASS");
  assert.deepEqual(
    result.steps.map((step: { name: string; ok: boolean }) => [step.name, step.ok]),
    [
      ["sign-in", true],
      ["create-assessment", true],
      ["subject-and-correction", true],
      ["import-photo-real-reader", true],
      ["analyse-real-model", true],
      ["teacher-decision-and-student-file", true],
    ],
  );
  assert.equal(result.reading.legibility.length, 5);
  assert.deepEqual(result.steps[5].detail, { hypotheses: 1, decided: true });
  assert.equal(stack.supabase.storedObjects().size, 0, "no temporary file left behind");
});
