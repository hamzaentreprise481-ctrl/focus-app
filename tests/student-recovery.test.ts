import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { recoverySpace, recoverySpaceCopy } from "../lib/auth/recovery-space";

test("a student recovery request returns to the student login", () => {
  assert.equal(recoverySpace("eleve"), "student");
  assert.equal(recoverySpaceCopy("student").loginHref, "/connexion-eleve");
  assert.equal(recoverySpaceCopy("student").label, "FOCUS Student");
  assert.equal(recoverySpace("https://evil.test"), "teacher");
  assert.equal(recoverySpace("/connexion-eleve"), "teacher");
});

test("an expired link names no space: the e-mail does not say whose it was", () => {
  assert.equal(recoverySpace(undefined, true), "unknown");
  assert.equal(recoverySpace("https://evil.test", true), "unknown");
  assert.equal(recoverySpace("eleve", true), "student");
  assert.deepEqual(recoverySpaceCopy("unknown"), {
    label: "FOCUS",
    loginHref: "/#espaces",
    loginLabel: "Choisir mon espace",
    emailLabel: "Adresse e-mail",
  });
});

test("the student login asks for recovery in the student space", () => {
  const form = readFileSync("components/auth/student-login-form.tsx", "utf8");
  assert.match(form, /mot-de-passe-oublie\?espace=eleve/);
  assert.doesNotMatch(form, /href="\/connexion\/mot-de-passe-oublie"/);
});

test("the recovery page can render the student space from a known query", () => {
  const page = readFileSync("app/(auth)/connexion/mot-de-passe-oublie/page.tsx", "utf8");
  assert.match(page, /recoverySpace/);
  assert.match(page, /espace/);
});

test("a missing recovery address is not described as a professional teacher e-mail", () => {
  const actions = readFileSync("app/(auth)/connexion/password-actions.ts", "utf8");
  assert.match(actions, /Renseignez votre adresse e-mail\./);
  assert.doesNotMatch(actions, /adresse e-mail professionnelle/);
});

test("the new-password page no longer assumes a teacher account", () => {
  const page = readFileSync("app/(auth)/connexion/nouveau-mot-de-passe/page.tsx", "utf8");
  assert.match(page, /getStudent\(\)/);
  assert.match(page, /FOCUS Student/);
  assert.doesNotMatch(page, />FOCUS Teacher</);
});
