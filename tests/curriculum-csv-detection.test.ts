import { test } from "node:test";
import assert from "node:assert/strict";
import { detectDelimiter, parseCsvTable } from "../lib/curriculum/csv";

test("detects semicolons after empty records and preserves line numbers", () => {
  const input = '\uFEFF\r\n""\r\n\ncode;title\r\nMATH.A;Titre\r\n';
  assert.equal(detectDelimiter(input), ";");
  const table = parseCsvTable(input);
  assert.deepEqual(table.header, ["code", "title"]);
  assert.deepEqual(table.rows, [{ line: 5, values: { code: "MATH.A", title: "Titre" } }]);
});

test("detects the separator after a multiline quoted header", () => {
  const input = '"code ;, ""ref""\n suite";title\nMATH.A;Titre\n';
  assert.equal(detectDelimiter(input), ";");
  const table = parseCsvTable(input);
  assert.deepEqual(table.header, ['code ;, "ref"\n suite', "title"]);
  assert.equal(table.rows[0].line, 3);
  assert.equal(table.rows[0].values.title, "Titre");
});
