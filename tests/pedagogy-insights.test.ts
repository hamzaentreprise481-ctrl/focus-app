import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classInsights,
  insightInputFromSnapshot,
  MIN_GROUP_SIZE,
  NOTION_STATUS_LABEL,
  notionStates,
  remediationsFor,
  studentPlan,
  type NotionEvent,
  type PedagogyInsightInput,
} from "../lib/pedagogy/insights";
import type { PedagogicalRecommendationView } from "../lib/pedagogy/types";

// Fictitious identifiers only.
const A1 = { id: "a1", title: "Calcul littéral", date: "2026-09-20" };
const A2 = { id: "a2", title: "Équations", date: "2026-10-10" };
const A3 = { id: "a3", title: "Fonctions", date: "2026-11-15" };

const DIST = "MATH.ALG.DISTRIBUTIVITE";
const EQ = "MATH.ALG.EQUATIONS";
const FRAC = "MATH.NUM.FRACTIONS";

function input(events: NotionEvent[], studentIds = ["s1", "s2", "s3"]): PedagogyInsightInput {
  return {
    studentIds,
    assessments: [A3, A1, A2],
    notions: {
      [DIST]: { code: DIST, title: "Distributivité", prerequisiteCodes: [] },
      [EQ]: { code: EQ, title: "Équations du premier degré", prerequisiteCodes: [DIST] },
      [FRAC]: { code: FRAC, title: "Fractions", prerequisiteCodes: [] },
    },
    catalogue: {
      [EQ]: {
        typicalErrors: [
          { code: "EQ-E1", text: "Ajoute au lieu de soustraire de chaque côté." },
          { code: "EQ-E2", text: "Divise un seul membre." },
        ],
        remediations: [
          { code: "EQ-R1", title: "Balance", text: "Modéliser → isoler", targets: ["EQ-E1"], check: { prompt: "Résoudre 2x+3=7", expectedAnswer: "x=2" } },
          { code: "EQ-R2", title: "Opérations inverses", text: "Lister → appliquer", targets: ["EQ-E2"], check: null },
        ],
      },
      [DIST]: {
        typicalErrors: [{ code: "DI-E1", text: "Oublie de distribuer au second terme." }],
        remediations: [{ code: "DI-R1", title: "Aire du rectangle", text: "Dessiner → développer", targets: ["DI-E1"], check: null }],
      },
    },
    events,
  };
}

const ev = (
  studentId: string,
  notionCode: string,
  assessment: { id: string; date: string },
  kind: NotionEvent["kind"],
  decision: NotionEvent["decision"] = null,
  catalogueErrorCode: string | null = null,
): NotionEvent => ({
  studentId,
  notionCode,
  assessmentId: assessment.id,
  assessmentDate: assessment.date,
  kind,
  decision,
  catalogueErrorCode,
});

const stateOf = (data: PedagogyInsightInput, studentId: string, code: string) =>
  notionStates(data).find((state) => state.studentId === studentId && state.notionCode === code);

test("a single confirmed error that was not assessed again is to check again, and listed to reassess", () => {
  const data = input([ev("s1", EQ, A1, "error", "validated")]);
  const state = stateOf(data, "s1", EQ)!;
  assert.equal(state.status, "a_reevaluer");
  assert.deepEqual(state.confirmed.map((item) => item.assessmentId), ["a1"]);
  const insights = classInsights(data);
  assert.deepEqual(insights.reassess, [{ code: EQ, title: "Équations du premier degré", studentIds: ["s1"] }]);
  assert.equal(insights.followUp[0].notReassessed, 1);
});

test("no error observed after a confirmed error is reported as such, never as mastery", () => {
  const data = input([ev("s1", EQ, A1, "error", "validated"), ev("s1", EQ, A2, "no_error"), ev("s1", EQ, A3, "no_error")]);
  const state = stateOf(data, "s1", EQ)!;
  assert.equal(state.status, "sans_erreur_depuis");
  assert.deepEqual(state.withoutErrorSince.map((item) => item.assessmentId), ["a2", "a3"]);
  const plan = studentPlan(data, "s1");
  assert.equal(plan.priorities.length, 0);
  assert.deepEqual(plan.withoutErrorSince, [
    { notionCode: EQ, notionTitle: "Équations du premier degré", since: { assessmentId: "a1", assessmentTitle: "Calcul littéral", assessmentDate: "2026-09-20" }, assessmentCount: 2 },
  ]);
  const follow = classInsights(data).followUp[0];
  assert.deepEqual([follow.withoutErrorSince, follow.errorAgain, follow.notReassessed], [1, 0, 0]);
  for (const label of Object.values(NOTION_STATUS_LABEL)) assert.doesNotMatch(label, /ma[iî]tris/i);
});

test("an error confirmed again after a clean question is persistent and marked as reappeared", () => {
  const data = input([
    ev("s1", EQ, A1, "error", "validated"),
    ev("s1", EQ, A2, "no_error"),
    ev("s1", EQ, A3, "error", "validated"),
  ]);
  const state = stateOf(data, "s1", EQ)!;
  assert.equal(state.status, "persistante");
  assert.equal(state.reappeared, true);
  assert.equal(classInsights(data).followUp[0].errorAgain, 1);
});

test("pending hypotheses are decisions to take, never difficulties; dismissed ones are ignored", () => {
  const data = input([
    ev("s1", EQ, A1, "error", null),
    ev("s2", EQ, A1, "error", null),
    ev("s3", EQ, A1, "error", "dismissed"),
  ]);
  assert.equal(stateOf(data, "s1", EQ)!.status, "a_decider");
  assert.equal(stateOf(data, "s3", EQ), undefined);
  const insights = classInsights(data);
  assert.equal(insights.groups.length, 0, "no group is built on hypotheses");
  assert.equal(insights.pendingDecisionCount, 2);
  assert.deepEqual(insights.notions[0].pendingStudentIds, ["s1", "s2"]);
  assert.deepEqual(insights.notions[0].activeStudentIds, []);
  assert.deepEqual(studentPlan(data, "s1").toDecide, [{ notionCode: EQ, notionTitle: "Équations du premier degré", count: 1 }]);
});

test("a hypothesis after a confirmed error waits for the teacher before anything is concluded", () => {
  const data = input([
    ev("s1", EQ, A1, "error", "validated"),
    ev("s1", EQ, A2, "no_error"),
    ev("s1", EQ, A3, "error", null),
  ]);
  const state = stateOf(data, "s1", EQ)!;
  assert.equal(state.status, "a_reevaluer");
  assert.equal(state.pendingSinceConfirmed, true);
  const insights = classInsights(data);
  assert.deepEqual(insights.reassess, [], "already reassessed: decide first");
  const priority = studentPlan(data, "s1").priorities[0];
  assert.equal(priority.notionCode, EQ);
  assert.equal(priority.pendingSinceConfirmed, true);
  assert.deepEqual(
    [insights.followUp[0].withoutErrorSince, insights.followUp[0].awaitingDecision, insights.followUp[0].notReassessed],
    [0, 1, 0],
  );
});

test("an error and a clean question on the same assessment and notion keep the error", () => {
  const data = input([ev("s1", EQ, A1, "no_error"), ev("s1", EQ, A1, "error", "validated")]);
  const state = stateOf(data, "s1", EQ)!;
  assert.equal(state.status, "a_reevaluer");
  assert.deepEqual(state.withoutErrorSince, []);
});

test(`a needs-based group needs ${MIN_GROUP_SIZE} students sharing a confirmed difficulty, with the shared typical error first`, () => {
  const alone = classInsights(input([ev("s1", EQ, A1, "error", "validated", "EQ-E2")]));
  assert.equal(alone.groups.length, 0);

  const data = input([
    ev("s1", EQ, A1, "error", "validated", "EQ-E2"),
    ev("s2", EQ, A1, "error", "validated", "EQ-E2"),
    ev("s2", EQ, A2, "error", "validated", "EQ-E1"),
    ev("s3", EQ, A1, "error", null, "EQ-E1"),
    ev("s1", FRAC, A1, "error", "validated"),
  ]);
  const insights = classInsights(data);
  assert.equal(insights.groups.length, 1);
  const group = insights.groups[0];
  assert.equal(group.notionCode, EQ);
  assert.deepEqual(group.studentIds, ["s1", "s2"]);
  assert.deepEqual(group.persistentStudentIds, ["s2"]);
  assert.deepEqual(
    group.typicalErrors.map((error) => [error.code, error.studentCount]),
    [["EQ-E2", 2], ["EQ-E1", 1]],
  );
  assert.equal(group.remediations[0].code, "EQ-R2", "remediation of the most shared error first");
  assert.equal(group.remediations[0].targetsMatchedError, true);
});

test("a group flags a prerequisite on which some of its students also have a confirmed difficulty", () => {
  const data = input([
    ev("s1", EQ, A2, "error", "validated"),
    ev("s2", EQ, A2, "error", "validated"),
    ev("s1", DIST, A1, "error", "validated"),
  ]);
  const group = classInsights(data).groups.find((item) => item.notionCode === EQ)!;
  assert.deepEqual(group.prerequisitesFirst, [{ code: DIST, title: "Distributivité", studentIds: ["s1"] }]);
});

test("a student's plan puts a prerequisite with its own confirmed difficulty first", () => {
  const data = input([
    ev("s1", EQ, A1, "error", "validated", "EQ-E1"),
    ev("s1", EQ, A2, "error", "validated", "EQ-E1"),
    ev("s1", DIST, A2, "error", "validated", "DI-E1"),
    ev("s1", FRAC, A3, "error", "validated"),
  ]);
  const plan = studentPlan(data, "s1");
  assert.deepEqual(plan.priorities.map((item) => item.notionCode), [DIST, EQ, FRAC]);
  assert.deepEqual(plan.priorities[0].beforeNotions, ["Équations du premier degré"]);
  assert.equal(plan.priorities[1].status, "persistante");
  assert.deepEqual(plan.priorities[1].typicalErrors.map((error) => error.code), ["EQ-E1"]);
  assert.equal(plan.priorities[1].remediations[0].code, "EQ-R1");
  assert.deepEqual(plan.priorities[1].remediations[0].check, { prompt: "Résoudre 2x+3=7", expectedAnswer: "x=2" });
  assert.equal(plan.otherActiveCount, 0);
});

test("only enrolled students count in the class insights", () => {
  const data = input([ev("s1", EQ, A1, "error", "validated"), ev("other", EQ, A1, "error", "validated")], ["s1"]);
  const insights = classInsights(data);
  assert.deepEqual(insights.notions[0].activeStudentIds, ["s1"]);
  assert.equal(insights.groups.length, 0);
});

test("insights do not depend on the order of the facts", () => {
  const events = [
    ev("s1", EQ, A1, "error", "validated", "EQ-E1"),
    ev("s2", EQ, A1, "error", "validated", "EQ-E2"),
    ev("s1", EQ, A2, "no_error"),
    ev("s2", DIST, A2, "error", "validated"),
    ev("s3", FRAC, A3, "error", null),
  ];
  const forward = classInsights(input(events));
  const backward = classInsights(input([...events].reverse()));
  assert.deepEqual(backward, forward);
});

test("remediations answering a matched typical error come first", () => {
  const catalogue = input([]).catalogue[EQ];
  assert.deepEqual(remediationsFor(catalogue, ["EQ-E2"]).map((item) => item.code), ["EQ-R2", "EQ-R1"]);
  assert.deepEqual(remediationsFor(catalogue, []).map((item) => item.code), ["EQ-R1", "EQ-R2"]);
  assert.deepEqual(remediationsFor(undefined, ["EQ-E2"]), []);
});

function view(overrides: Partial<PedagogicalRecommendationView>): PedagogicalRecommendationView {
  return {
    id: "r1",
    assessmentId: "a1",
    assessmentTitle: "Calcul littéral",
    assessmentDate: "2026-09-20",
    curriculumNodeCode: EQ,
    curriculumNodeTitle: "Équations du premier degré",
    difficulty: "",
    evidence: [],
    confidence: "limitee",
    explanation: "",
    recommendedAction: "",
    sourceLocator: "",
    sourceUrl: "",
    prerequisites: ["Distributivité"],
    prerequisiteNodes: [{ code: DIST, title: "Distributivité" }],
    competencies: [],
    status: "validated",
    decidedAt: null,
    teacherNote: null,
    createdAt: "2026-09-21T00:00:00Z",
    catalogue: [
      { kind: "typical_error", code: "EQ-E1", title: "Erreur type", text: "Ajoute au lieu de soustraire.", matched: true },
      { kind: "remediation", code: "EQ-R1", title: "Balance", text: "Modéliser → isoler", matched: true, check: { prompt: "2x+3=7", expectedAnswer: "x=2" } },
    ],
    ...overrides,
  };
}

test("the student file snapshot becomes engine input without losing decisions or the catalogue", () => {
  const data = insightInputFromSnapshot(
    {
      active: [view({}), view({ id: "r2", assessmentId: "a2", assessmentDate: "2026-10-10", assessmentTitle: "Équations", status: "pending" })],
      history: [
        view({ id: "r3", curriculumNodeCode: FRAC, curriculumNodeTitle: "Fractions", status: "dismissed", prerequisiteNodes: [] }),
        view({ id: "r4", status: "superseded" }),
      ],
      notions: [
        {
          code: DIST,
          title: "Distributivité",
          observations: [{ assessmentId: "a3", assessmentTitle: "Fonctions", assessmentDate: "2026-11-15", kind: "no_error", teacherDecision: null }],
        },
      ],
      assessments: [],
    },
    "s1",
  );
  assert.deepEqual(
    data.events.map((event) => [event.notionCode, event.assessmentId, event.kind, event.decision, event.catalogueErrorCode ?? null]),
    [
      [EQ, "a1", "error", "validated", "EQ-E1"],
      [EQ, "a2", "error", null, "EQ-E1"],
      [FRAC, "a1", "error", "dismissed", "EQ-E1"],
      [DIST, "a3", "no_error", null, null],
    ],
  );
  assert.deepEqual(data.notions[EQ].prerequisiteCodes, [DIST]);
  assert.deepEqual(data.catalogue[EQ].remediations[0].targets, ["EQ-E1"]);
  const state = notionStates(data).find((item) => item.notionCode === EQ)!;
  assert.equal(state.status, "a_reevaluer");
  assert.equal(state.pendingSinceConfirmed, true);
});
