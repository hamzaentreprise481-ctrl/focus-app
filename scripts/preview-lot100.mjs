// Drives the teacher space of a FOCUS Preview with the 100 FICTITIOUS copies
// of tests/fixtures/handwriting/lot100.py: real sign-in, real reader, real
// model. The reading is imported exactly as the reader gave it (never
// corrected here), so the database can be compared with the ground truth.
//
//   node scripts/preview-lot100.mjs <url> <lot-dir> <out-dir>
//   env: FOCUS_E2E_EMAIL, FOCUS_E2E_PASSWORD, VERCEL_AUTOMATION_BYPASS_SECRET,
//        LOT_EVALS (E1,E2,E3,E4), LOT_LIMIT (copies per evaluation), LOT_BATCH
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [base, lot, out] = process.argv.slice(2);
const { FOCUS_E2E_EMAIL: email, FOCUS_E2E_PASSWORD: password } = process.env;
if (!base || !lot || !out || !email || !password) { console.error("missing argument or secret"); process.exit(2); }
const origin = base.replace(/\/$/, "");
const evals = (process.env.LOT_EVALS || "E1,E2,E3,E4").split(",");
const limit = Number(process.env.LOT_LIMIT || 25);
const size = Number(process.env.LOT_BATCH || 5);
const spec = JSON.parse(readFileSync(path.join(lot, "spec.json"), "utf8"));
const { copies } = JSON.parse(readFileSync(path.join(lot, "manifest.json"), "utf8"));
mkdirSync(out, { recursive: true });
const result = { origin, startedAt: new Date().toISOString(), evals: [] };
const save = () => writeFileSync(path.join(out, "result.json"), JSON.stringify(result, null, 1));
const FAIL = /crédit du fournisseur|erreur de configuration|injoignable|saturé|dépassé le délai|n’a pas abouti|inexploitable|stockage temporaire|n’est pas configuré|n’ont pas pu être préparées|Aucune copie d’élève|appels à l’IA par heure atteinte|L’import a échoué|trop sombre|trop floue|refus|illisible par/;
const FATAL = /crédit du fournisseur|erreur de configuration|n’est pas configuré|par heure atteinte/;

const browser = await chromium.launch(process.env.FOCUS_E2E_CHROMIUM ? { executablePath: process.env.FOCUS_E2E_CHROMIUM } : {});
const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
const context = await browser.newContext({
  viewport: { width: 1366, height: 900 },
  bypassCSP: process.env.FOCUS_E2E_BYPASS_CSP === "1",
  extraHTTPHeaders: bypass ? { "x-vercel-protection-bypass": bypass, "x-vercel-set-bypass-cookie": "true" } : {},
});
const page = await context.newPage();
page.on("dialog", (d) => void d.accept());
const shot = (n) => page.screenshot({ path: path.join(out, `${n}.png`), fullPage: true }).catch(() => undefined);

/** One import of up to 12 photos; resolves with the reader's error, if any. */
async function readBatch(batch, record) {
  const section = page.locator("#scan-import");
  const started = Date.now();
  const clear = section.getByRole("button", { name: "Tout retirer" });
  if (await clear.count()) await clear.click();
  await page.getByLabel("PDF ou photos des copies").setInputFiles(batch.map((c) => path.join(lot, c.image)));
  const send = section.getByRole("button", { name: "Envoyer et lire les copies" });
  await send.click();
  await section.getByText(/^(Préparation|Envoi sécurisé|FOCUS lit)/).first().waitFor({ timeout: 15_000 }).catch(() => undefined);
  const done = section.getByText(/copies? importées? automatiquement/);
  const failure = section.getByRole("alert").or(section.getByText(FAIL));
  const which = await Promise.race([
    done.first().waitFor({ timeout: 320_000 }).then(() => "done", () => "timeout"),
    failure.first().waitFor({ timeout: 320_000 }).then(() => "error", () => "timeout"),
  ]);
  const entry = { copies: batch.map((c) => c.id), ms: Date.now() - started, status: which };
  record.batches.push(entry);
  if (which !== "done") {
    entry.error = which === "error" ? (await failure.first().textContent())?.trim() : "timeout";
    save();
    return entry.error;
  }
  entry.summary = (await done.first().textContent())?.trim();
  const warnings = section.getByTestId("scan-warnings");
  if (await warnings.count()) entry.warnings = (await warnings.locator("p").allTextContents());
  entry.review = [];
  const articles = section.getByRole("article");
  for (let i = 0; i < (await articles.count()); i++) {
    const card = articles.nth(i);
    const head = (await card.locator("p").first().textContent()) ?? "";
    const truth = batch[Number(head.match(/\d+/)?.[0]) - 1] ?? null;
    const select = page.locator(`#scan-student-${i}`);
    const options = await select.locator("option").evaluateAll((nodes) => nodes.map((n) => ({ value: n.value, label: n.textContent?.trim() })));
    const chosen = await select.inputValue();
    const read = {
      copy: truth?.id ?? null, pages: head.trim(),
      studentProposed: options.find((o) => o.value && o.value === chosen)?.label ?? null,
      studentTruth: truth?.studentName ?? null,
      readLine: (await card.locator("p").nth(1).textContent())?.trim(),
      reason: (await card.locator("p").nth(2).textContent())?.trim(),
      score: await page.locator(`#scan-score-${i}`).inputValue(),
      responses: [],
    };
    for (let q = 0; (await page.locator(`#scan-response-${i}-${q}`).count()) > 0; q++)
      read.responses.push({
        text: await page.locator(`#scan-response-${i}-${q}`).inputValue(),
        legibility: (await page.getByTestId(`scan-legibility-${i}-${q}`).textContent())?.trim(),
        points: await page.locator(`#scan-points-${i}-${q}`).inputValue(),
        annotation: await page.locator(`#scan-annotation-${i}-${q}`).inputValue(),
      });
    entry.review.push(read);
    // The student is the only thing the "teacher" fixes, so the copy is filed.
    const right = options.find((o) => o.value && o.label === truth?.studentName);
    if (!right) { read.imported = "élève introuvable dans la classe"; continue; }
    if (right.value !== chosen) await select.selectOption(right.value);
    for (let attempt = 0; attempt < 2; attempt++) {
      const button = card.getByRole("button", { name: /importer cette copie|Remplacer la copie/ });
      if (!(await button.count())) break;
      await button.click();
      await Promise.race([
        card.getByText("Importée", { exact: true }).waitFor({ timeout: 60_000 }),
        card.getByRole("alert").waitFor({ timeout: 60_000 }),
      ]).catch(() => undefined);
    }
    read.imported = (await card.getByText("Importée", { exact: true }).count()) ? true : (await card.getByRole("alert").textContent().catch(() => "?"));
  }
  save();
  return null;
}

let code = 0;
try {
  await page.goto(`${origin}/connexion`);
  await page.getByLabel(/e-mail/i).fill(email);
  await page.getByLabel(/mot de passe/i).fill(password);
  await page.getByRole("button", { name: /se connecter/i }).click();
  await page.waitForURL(`${origin}/app`, { timeout: 30_000 });
  for (const key of evals) {
    const assessment = spec.assessments[key];
    const todo = copies.filter((c) => c.assessment === key).slice(0, limit);
    const record = { key, title: `LOT100 ${key} — ${new Date().toISOString().slice(0, 16).replace("T", " ")}`, batches: [] };
    result.evals.push(record);
    await page.goto(`${origin}/app/evaluations/nouvelle`);
    await page.getByLabel("Nom de l’évaluation").fill(record.title);
    await page.getByLabel("Date").fill(assessment.date);
    await page.getByRole("button", { name: "Enregistrer l’évaluation" }).click();
    await page.getByRole("heading", { name: "Évaluation enregistrée" }).waitFor({ timeout: 30_000 });
    await page.getByRole("link", { name: "Ajouter le sujet et les copies" }).click();
    await page.waitForURL(/\/app\/evaluations\/[0-9a-f-]{36}/);
    record.url = page.url().split("#")[0];
    for (const [i, q] of assessment.questions.entries()) {
      await page.getByRole("button", { name: "Ajouter une question" }).click();
      await page.getByLabel("Énoncé").nth(i).fill(q.prompt);
      await page.getByLabel("Corrigé attendu").nth(i).fill(q.correction);
      await page.getByLabel("Points maximum (facultatif)").nth(i).fill(String(q.maxPoints));
      await page.getByLabel("Notions évaluées (recommandé)").nth(i).selectOption(q.notions[0]);
    }
    await page.getByRole("button", { name: "Enregistrer le sujet et le corrigé" }).click();
    await page.getByRole("list", { name: "Élèves de la classe" }).waitFor({ timeout: 30_000 });
    for (let i = 0; i < todo.length; i += size) {
      const batch = todo.slice(i, i + size);
      await page.goto(record.url);
      await page.getByRole("heading", { name: "Importer des copies (scan ou photos)" }).waitFor();
      let error = await readBatch(batch, record);
      if (error && FATAL.test(error)) throw new Error(error);
      if (error && batch.length > 1)
        for (const one of batch) {
          await page.goto(record.url);
          await page.getByRole("heading", { name: "Importer des copies (scan ou photos)" }).waitFor();
          error = await readBatch([one], record);
          if (error && FATAL.test(error)) throw new Error(error);
        }
      console.log(key, `${Math.min(i + size, todo.length)}/${todo.length}`, error ?? "ok");
    }
    await page.goto(record.url);
    const run = page.getByRole("button", { name: /^Analyser (les \d+ copies|la copie) non analysées?/ });
    await run.waitFor({ timeout: 30_000 });
    const started = Date.now();
    await run.click();
    await page.getByRole("button", { name: "Analyse en cours…" }).waitFor({ timeout: 10_000 }).catch(() => undefined);
    await page.getByRole("button", { name: "Analyse en cours…" }).waitFor({ state: "detached", timeout: 45 * 60_000 });
    record.analysis = { ms: Date.now() - started, text: await page.locator('[aria-labelledby="class-analysis-title"]').innerText() };
    await shot(`${key}-analyse`);
    save();
    console.log(key, "analyse", record.analysis.text.replace(/\n+/g, " | "));
    if (FATAL.test(record.analysis.text)) throw new Error("analysis stopped");
  }
  result.verdict = "TERMINE";
} catch (error) {
  result.verdict = "INTERROMPU";
  result.error = String(error?.message ?? error).slice(0, 500);
  await shot("echec");
  code = 1;
} finally {
  result.finishedAt = new Date().toISOString();
  save();
  console.log(result.verdict, result.error ?? "");
  await browser.close();
}
process.exit(code);
