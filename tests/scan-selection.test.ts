import "./helpers/dom";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ScanSelection } from "../components/evaluations/scan-selection";
import { MAX_SCAN_IMAGES } from "../lib/scan-import-core";

afterEach(cleanup);

function mount(success = true) {
  const calls: string[][] = [];
  render(createElement(ScanSelection, {
    busy: false,
    onImport: async (files: File[]) => {
      calls.push(files.map(({ name }) => name));
      return success;
    },
  }));
  return calls;
}

const photo = (n: number) => new File(["sample"], `${n}.jpg`, { type: "image/jpeg" });
const pdf = new File(["sample"], "pile.pdf", { type: "application/pdf" });
function choose(...files: File[]) {
  fireEvent.change(screen.getByLabelText("PDF ou photos des copies"), { target: { files } });
}
function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

test("les images restent locales et seul l’ordre confirmé est envoyé", async () => {
  const calls = mount();
  choose(photo(1), photo(2));
  choose(photo(3));
  click("Monter la page 3");
  click("Descendre la page 1");
  click("Retirer la page 2");
  assert.deepEqual(calls, []);
  click("Envoyer et lire les copies");
  await waitFor(() => assert.ok(!screen.queryByText("Tout retirer")));
  assert.deepEqual(calls, [["3.jpg", "2.jpg"]]);
});

test("erreur de format, limite et retrait ne lancent aucun envoi", () => {
  const calls = mount();
  choose(photo(1));
  choose(pdf);
  assert.match(screen.getByRole("alert").textContent!, /un seul PDF/);
  choose(...Array.from({ length: MAX_SCAN_IMAGES }, (_, i) => photo(i)));
  assert.match(screen.getByRole("alert").textContent!, /Limite/);
  assert.equal(screen.getAllByRole("listitem").length, 1);
  click("Tout retirer");
  choose(new File([], "vide.pdf"));
  assert.match(screen.getByRole("alert").textContent!, /vide/);
  assert.equal(screen.queryByText("Envoyer et lire les copies"), null);
  assert.deepEqual(calls, []);
});

test("un PDF attend confirmation et reste disponible après échec", async () => {
  const calls = mount(false);
  choose(pdf);
  assert.deepEqual(calls, []);
  click("Envoyer et lire les copies");
  await waitFor(() => assert.deepEqual(calls, [["pile.pdf"]]));
  assert.ok(screen.getByText("pile.pdf"));
  click("Tout retirer");
  assert.equal(screen.queryByText("pile.pdf"), null);
});
