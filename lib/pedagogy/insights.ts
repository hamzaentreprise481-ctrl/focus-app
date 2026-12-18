// Pedagogical decision support: what the teacher's own decisions on the
// analysed copies say about a notion, a student and a class.
//
// Pure and deterministic. It never reads a grade, never creates a finding and
// never calls a model: its only inputs are the per-notion events FOCUS already
// keeps (an error the teacher confirmed, a hypothesis still waiting for the
// teacher, a question on the notion analysed without an observed error) and
// the curated catalogue of the official programme. Rules, all explicit:
//
// - Only a CONFIRMED error counts as a difficulty. A pending hypothesis is a
//   decision to take, never a difficulty; a dismissed one is ignored.
// - "No error observed since" is never mastery: it is reported as such, with
//   the number of assessments it rests on, and always "to confirm".
// - A needs-based group is proposed when at least MIN_GROUP_SIZE students
//   share an active confirmed difficulty on the same notion. It is a
//   proposal: the teacher composes the actual group.
// - A prerequisite comes first when the student (or students of a group) also
//   has an active confirmed difficulty on it.

import type { PedagogicalSnapshot } from "@/lib/pedagogy/types";

export const MIN_GROUP_SIZE = 2;
/** At most this many priorities are put forward for one student. */
export const MAX_STUDENT_PRIORITIES = 3;

export type NotionEventKind = "error" | "no_error";

/** One fact on one notion for one student, from one analysed assessment. */
export interface NotionEvent {
  studentId: string;
  notionCode: string;
  assessmentId: string;
  /** ISO date of the assessment. */
  assessmentDate: string;
  kind: NotionEventKind;
  /** For an error: the teacher's decision; null while it waits for one. */
  decision: "validated" | "dismissed" | null;
  /** The catalogue's typical error the analysis matched, if any. */
  catalogueErrorCode?: string | null;
}

export interface NotionInfo {
  code: string;
  title: string;
  /** Codes of the notions that are prerequisite_of this one. */
  prerequisiteCodes: string[];
}

export interface CatalogueRemediation {
  code: string;
  title: string;
  /** The steps, already joined for reading. */
  text: string;
  /** Typical-error codes this remediation answers ([] when unknown). */
  targets: string[];
  check: { prompt: string; expectedAnswer: string | null } | null;
}

export interface NotionCatalogue {
  typicalErrors: Array<{ code: string; text: string }>;
  remediations: CatalogueRemediation[];
}

export interface AssessmentInfo {
  id: string;
  title: string;
  date: string;
}

export interface PedagogyInsightInput {
  studentIds: string[];
  assessments: AssessmentInfo[];
  notions: Record<string, NotionInfo>;
  catalogue: Record<string, NotionCatalogue>;
  events: NotionEvent[];
}

/**
 * Where one student stands on one notion, from the teacher's decisions only.
 * - persistante: confirmed on two assessments or more, not followed by a
 *   question without an observed error only;
 * - a_reevaluer: confirmed once, to check again (not assessed since, or a new
 *   hypothesis on it waits for the teacher);
 * - sans_erreur_depuis: confirmed before, then only questions without an
 *   observed error (not mastery);
 * - a_decider: only hypotheses waiting for the teacher;
 * - sans_erreur_observee: assessed, never an error kept.
 */
export type NotionStatus =
  | "persistante"
  | "a_reevaluer"
  | "sans_erreur_depuis"
  | "a_decider"
  | "sans_erreur_observee";

export const NOTION_STATUS_LABEL: Record<NotionStatus, string> = {
  persistante: "Erreur confirmée sur plusieurs évaluations",
  a_reevaluer: "Erreur confirmée, à revérifier",
  sans_erreur_depuis: "Aucune erreur observée depuis la confirmation",
  a_decider: "Hypothèse en attente de votre décision",
  sans_erreur_observee: "Aucune erreur observée",
};

export interface DatedAssessment {
  assessmentId: string;
  assessmentTitle: string;
  assessmentDate: string;
}

export interface StudentNotionState {
  studentId: string;
  notionCode: string;
  notionTitle: string;
  status: NotionStatus;
  confirmed: DatedAssessment[];
  pending: DatedAssessment[];
  /** Assessments without an observed error after the last confirmed error. */
  withoutErrorSince: DatedAssessment[];
  /** An error was confirmed again after a question without an observed error. */
  reappeared: boolean;
  /** A hypothesis on the notion, after the last confirmed error, waits for the teacher. */
  pendingSinceConfirmed: boolean;
  /** Typical errors matched on the confirmed errors, most frequent first. */
  matchedErrorCodes: string[];
}

// --- ordering ---------------------------------------------------------------

function assessmentOrder(assessments: AssessmentInfo[]) {
  const sorted = [...assessments].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
  return new Map(sorted.map((assessment, index) => [assessment.id, index]));
}

function dated(
  assessmentId: string,
  byId: Map<string, AssessmentInfo>,
  fallbackDate: string,
): DatedAssessment {
  const assessment = byId.get(assessmentId);
  return {
    assessmentId,
    assessmentTitle: assessment?.title ?? "Évaluation",
    assessmentDate: assessment?.date ?? fallbackDate,
  };
}

const uniqueByAssessment = (items: DatedAssessment[]) => {
  const seen = new Set<string>();
  return items.filter((item) =>
    seen.has(item.assessmentId) ? false : (seen.add(item.assessmentId), true),
  );
};

function rankCodes(codes: Array<string | null | undefined>) {
  const counts = new Map<string, number>();
  for (const code of codes) if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code]) => code);
}

// --- per student, per notion -------------------------------------------------

/** The state of every (student, notion) pair that has at least one usable event. */
export function notionStates(input: PedagogyInsightInput): StudentNotionState[] {
  const order = assessmentOrder(input.assessments);
  const byId = new Map(input.assessments.map((assessment) => [assessment.id, assessment]));
  const position = (event: NotionEvent) =>
    order.get(event.assessmentId) ?? Number.MAX_SAFE_INTEGER;

  const groups = new Map<string, NotionEvent[]>();
  for (const event of input.events) {
    // A dismissed hypothesis is the teacher's "no": it is not a difficulty,
    // and it is not evidence of the absence of one either.
    if (event.kind === "error" && event.decision === "dismissed") continue;
    const key = `${event.studentId}|${event.notionCode}`;
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }

  const states: StudentNotionState[] = [];
  for (const events of groups.values()) {
    const { studentId, notionCode } = events[0];
    // Same date: assessment order; same assessment: the error wins over a
    // "no error" on the same notion (the reader already avoids both).
    const sorted = [...events].sort(
      (a, b) =>
        a.assessmentDate.localeCompare(b.assessmentDate) ||
        position(a) - position(b) ||
        (a.kind === b.kind ? 0 : a.kind === "no_error" ? -1 : 1),
    );
    const errorAssessments = new Set(
      sorted.filter((event) => event.kind === "error").map((event) => event.assessmentId),
    );
    const timeline = sorted.filter(
      (event) => event.kind === "error" || !errorAssessments.has(event.assessmentId),
    );
    const toDated = (event: NotionEvent) => dated(event.assessmentId, byId, event.assessmentDate);

    const confirmedEvents = timeline.filter(
      (event) => event.kind === "error" && event.decision === "validated",
    );
    const pendingEvents = timeline.filter(
      (event) => event.kind === "error" && event.decision === null,
    );
    const confirmed = uniqueByAssessment(confirmedEvents.map(toDated));
    const pending = uniqueByAssessment(pendingEvents.map(toDated));
    const lastConfirmedIndex = timeline.findLastIndex(
      (event) => event.kind === "error" && event.decision === "validated",
    );
    const after = lastConfirmedIndex >= 0 ? timeline.slice(lastConfirmedIndex + 1) : [];
    const withoutErrorSince = uniqueByAssessment(
      after.filter((event) => event.kind === "no_error").map(toDated),
    );
    // A confirmed error, then a question without error, then a confirmed
    // error again: the notion came back.
    let reappeared = false;
    let sawNoErrorAfterConfirmed = false;
    let sawConfirmed = false;
    for (const event of timeline) {
      if (event.kind === "error" && event.decision === "validated") {
        if (sawNoErrorAfterConfirmed) reappeared = true;
        sawConfirmed = true;
      } else if (event.kind === "no_error" && sawConfirmed) sawNoErrorAfterConfirmed = true;
    }

    const pendingSinceConfirmed = after.some(
      (event) => event.kind === "error" && event.decision === null,
    );

    let status: NotionStatus;
    if (!confirmed.length) status = pending.length ? "a_decider" : "sans_erreur_observee";
    // A new hypothesis after a clean question: the teacher decides before
    // FOCUS calls the notion resolved.
    else if (withoutErrorSince.length && !pendingSinceConfirmed) status = "sans_erreur_depuis";
    else status = confirmed.length >= 2 ? "persistante" : "a_reevaluer";

    states.push({
      studentId,
      notionCode,
      notionTitle: input.notions[notionCode]?.title ?? notionCode,
      status,
      confirmed,
      pending,
      withoutErrorSince,
      reappeared,
      pendingSinceConfirmed,
      matchedErrorCodes: rankCodes(confirmedEvents.map((event) => event.catalogueErrorCode)),
    });
  }
  return states.sort(
    (a, b) =>
      a.notionTitle.localeCompare(b.notionTitle, "fr") ||
      a.studentId.localeCompare(b.studentId),
  );
}

/** A confirmed difficulty the teacher has not seen resolved yet. */
export const isActiveDifficulty = (state: StudentNotionState) =>
  state.status === "persistante" || state.status === "a_reevaluer";

// --- catalogue ---------------------------------------------------------------

export interface SuggestedRemediation {
  code: string;
  title: string;
  text: string;
  check: { prompt: string; expectedAnswer: string | null } | null;
  /** True when it answers a typical error matched on the confirmed errors. */
  targetsMatchedError: boolean;
}

/** Remediations of the notion, the ones answering the matched typical errors first. */
export function remediationsFor(
  catalogue: NotionCatalogue | undefined,
  matchedErrorCodes: string[],
  limit = 2,
): SuggestedRemediation[] {
  if (!catalogue) return [];
  // matchedErrorCodes is ranked (most frequent first): a remediation ranks
  // by the best-ranked error it answers.
  const rankOf = new Map(matchedErrorCodes.map((code, index) => [code, index]));
  return catalogue.remediations
    .map((remediation, index) => ({
      remediation,
      index,
      rank: Math.min(
        Number.MAX_SAFE_INTEGER,
        ...remediation.targets.map((code) => rankOf.get(code) ?? Number.MAX_SAFE_INTEGER),
      ),
    }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, limit)
    .map(({ remediation, rank }) => ({
      code: remediation.code,
      title: remediation.title,
      text: remediation.text,
      check: remediation.check,
      targetsMatchedError: rank !== Number.MAX_SAFE_INTEGER,
    }));
}

function typicalErrorsFor(catalogue: NotionCatalogue | undefined, codes: string[]) {
  if (!catalogue) return [];
  const byCode = new Map(catalogue.typicalErrors.map((error) => [error.code, error]));
  return codes.flatMap((code) => {
    const error = byCode.get(code);
    return error ? [error] : [];
  });
}

// --- class level -------------------------------------------------------------

export interface ClassNotionRow {
  code: string;
  title: string;
  /** Students with an active confirmed difficulty (persistent or not reassessed). */
  activeStudentIds: string[];
  persistentStudentIds: string[];
  /** Confirmed before, no error observed since. */
  withoutErrorSinceStudentIds: string[];
  /** Students with at least one hypothesis waiting for the teacher. */
  pendingStudentIds: string[];
  /** Students with at least one usable fact on the notion. */
  observedStudentIds: string[];
  lastAssessmentDate: string;
}

export interface NeedGroup {
  notionCode: string;
  notionTitle: string;
  studentIds: string[];
  persistentStudentIds: string[];
  /** Typical errors matched in the group's confirmed errors, most frequent first. */
  typicalErrors: Array<{ code: string; text: string; studentCount: number }>;
  remediations: SuggestedRemediation[];
  /** Prerequisites on which some of the group also have an active confirmed difficulty. */
  prerequisitesFirst: Array<{ code: string; title: string; studentIds: string[] }>;
}

export interface FollowUpRow {
  code: string;
  title: string;
  /** Students with at least one confirmed error on the notion. */
  confirmedStudentCount: number;
  withoutErrorSince: number;
  /** Confirmed on two assessments or more, still the latest fact. */
  errorAgain: number;
  /** Assessed again since, with a hypothesis waiting for the teacher. */
  awaitingDecision: number;
  notReassessed: number;
}

export interface ReassessmentItem {
  code: string;
  title: string;
  /** Students whose confirmed difficulty has not been assessed again. */
  studentIds: string[];
}

export interface ClassPedagogyInsights {
  /** Analysed assessments the insights rest on. */
  analysedAssessmentCount: number;
  notions: ClassNotionRow[];
  groups: NeedGroup[];
  followUp: FollowUpRow[];
  reassess: ReassessmentItem[];
  pendingDecisionCount: number;
  rules: { minGroupSize: number };
}

const byTitle = <T extends { title: string }>(a: T, b: T) => a.title.localeCompare(b.title, "fr");

export function classInsights(input: PedagogyInsightInput): ClassPedagogyInsights {
  const enrolled = new Set(input.studentIds);
  const states = notionStates(input).filter((state) => enrolled.has(state.studentId));
  const byNotion = new Map<string, StudentNotionState[]>();
  for (const state of states)
    byNotion.set(state.notionCode, [...(byNotion.get(state.notionCode) ?? []), state]);
  const activeByStudentNotion = new Set(
    states.filter(isActiveDifficulty).map((state) => `${state.studentId}|${state.notionCode}`),
  );
  const titleOf = (code: string) => input.notions[code]?.title ?? code;
  const lastObservedDate = new Map<string, string>();
  for (const event of input.events)
    if (enrolled.has(event.studentId) && !(event.kind === "error" && event.decision === "dismissed"))
      lastObservedDate.set(
        event.notionCode,
        [lastObservedDate.get(event.notionCode) ?? "", event.assessmentDate].sort().at(-1)!,
      );

  const notions: ClassNotionRow[] = [...byNotion.entries()].map(([code, list]) => ({
    code,
    title: titleOf(code),
    activeStudentIds: list.filter(isActiveDifficulty).map((state) => state.studentId),
    persistentStudentIds: list.filter((state) => state.status === "persistante").map((state) => state.studentId),
    withoutErrorSinceStudentIds: list
      .filter((state) => state.status === "sans_erreur_depuis")
      .map((state) => state.studentId),
    pendingStudentIds: list.filter((state) => state.pending.length > 0).map((state) => state.studentId),
    observedStudentIds: list.map((state) => state.studentId),
    lastAssessmentDate: lastObservedDate.get(code) ?? "",
  }));
  notions.sort(
    (a, b) =>
      b.activeStudentIds.length - a.activeStudentIds.length ||
      b.pendingStudentIds.length - a.pendingStudentIds.length ||
      byTitle(a, b),
  );

  const groups: NeedGroup[] = [];
  for (const [code, list] of byNotion) {
    const members = list.filter(isActiveDifficulty);
    if (members.length < MIN_GROUP_SIZE) continue;
    const errorCounts = new Map<string, number>();
    for (const member of members)
      for (const errorCode of new Set(member.matchedErrorCodes))
        errorCounts.set(errorCode, (errorCounts.get(errorCode) ?? 0) + 1);
    const rankedErrors = [...errorCounts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
    const catalogue = input.catalogue[code];
    const typicalErrors = typicalErrorsFor(
      catalogue,
      rankedErrors.map(([errorCode]) => errorCode),
    ).map((error) => ({ ...error, studentCount: errorCounts.get(error.code) ?? 0 }));
    const prerequisitesFirst = (input.notions[code]?.prerequisiteCodes ?? [])
      .map((prerequisite) => ({
        code: prerequisite,
        title: titleOf(prerequisite),
        studentIds: members
          .map((member) => member.studentId)
          .filter((studentId) => activeByStudentNotion.has(`${studentId}|${prerequisite}`)),
      }))
      .filter((item) => item.studentIds.length > 0)
      .sort((a, b) => b.studentIds.length - a.studentIds.length || byTitle(a, b));
    groups.push({
      notionCode: code,
      notionTitle: titleOf(code),
      studentIds: members.map((member) => member.studentId),
      persistentStudentIds: members
        .filter((member) => member.status === "persistante")
        .map((member) => member.studentId),
      typicalErrors,
      remediations: remediationsFor(
        catalogue,
        rankedErrors.map(([errorCode]) => errorCode),
      ),
      prerequisitesFirst,
    });
  }
  groups.sort(
    (a, b) =>
      b.studentIds.length - a.studentIds.length ||
      b.persistentStudentIds.length - a.persistentStudentIds.length ||
      a.notionTitle.localeCompare(b.notionTitle, "fr"),
  );

  const followUp: FollowUpRow[] = [...byNotion.entries()]
    .map(([code, list]) => {
      const confirmed = list.filter((state) => state.confirmed.length > 0);
      return {
        code,
        title: titleOf(code),
        confirmedStudentCount: confirmed.length,
        withoutErrorSince: confirmed.filter((state) => state.status === "sans_erreur_depuis").length,
        errorAgain: confirmed.filter(
          (state) => state.status === "persistante" && !state.pendingSinceConfirmed,
        ).length,
        awaitingDecision: confirmed.filter(
          (state) => isActiveDifficulty(state) && state.pendingSinceConfirmed,
        ).length,
        notReassessed: confirmed.filter(
          (state) => state.status === "a_reevaluer" && !state.pendingSinceConfirmed,
        ).length,
      };
    })
    .filter((row) => row.confirmedStudentCount > 0)
    .sort((a, b) => b.confirmedStudentCount - a.confirmedStudentCount || byTitle(a, b));

  const reassess: ReassessmentItem[] = [...byNotion.entries()]
    .map(([code, list]) => ({
      code,
      title: titleOf(code),
      studentIds: list
        .filter((state) => state.status === "a_reevaluer" && !state.pendingSinceConfirmed)
        .map((state) => state.studentId),
    }))
    .filter((item) => item.studentIds.length > 0)
    .sort((a, b) => b.studentIds.length - a.studentIds.length || byTitle(a, b));

  const pendingKeys = new Set(
    input.events
      .filter(
        (event) =>
          enrolled.has(event.studentId) && event.kind === "error" && event.decision === null,
      )
      .map((event) => `${event.studentId}|${event.assessmentId}|${event.notionCode}`),
  );
  const analysed = new Set(
    input.events.filter((event) => enrolled.has(event.studentId)).map((event) => event.assessmentId),
  );

  return {
    analysedAssessmentCount: analysed.size,
    notions,
    groups,
    followUp,
    reassess,
    pendingDecisionCount: pendingKeys.size,
    rules: { minGroupSize: MIN_GROUP_SIZE },
  };
}

// --- student level -----------------------------------------------------------

export interface StudentPriority {
  notionCode: string;
  notionTitle: string;
  status: NotionStatus;
  /** The confirmed errors the priority rests on. */
  because: DatedAssessment[];
  reappeared: boolean;
  /** A newer hypothesis on the notion waits for the teacher. */
  pendingSinceConfirmed: boolean;
  /** Set when this prerequisite should come before the listed notions. */
  beforeNotions: string[];
  typicalErrors: Array<{ code: string; text: string }>;
  remediations: SuggestedRemediation[];
}

export interface StudentPlan {
  priorities: StudentPriority[];
  /** Active difficulties beyond the ones put forward. */
  otherActiveCount: number;
  /** Notions with hypotheses still waiting for the teacher. */
  toDecide: Array<{ notionCode: string; notionTitle: string; count: number }>;
  /** Confirmed before, no error observed since (never presented as mastery). */
  withoutErrorSince: Array<{
    notionCode: string;
    notionTitle: string;
    since: DatedAssessment;
    assessmentCount: number;
  }>;
}

export function studentPlan(input: PedagogyInsightInput, studentId: string): StudentPlan {
  const states = notionStates(input).filter((state) => state.studentId === studentId);
  const active = states.filter(isActiveDifficulty);
  const activeCodes = new Set(active.map((state) => state.notionCode));
  const lastDate = (state: StudentNotionState) => state.confirmed.at(-1)?.assessmentDate ?? "";

  // Persistent first, then the most confirmations, then the most recent.
  const ranked = [...active].sort(
    (a, b) =>
      Number(b.status === "persistante") - Number(a.status === "persistante") ||
      Number(b.reappeared) - Number(a.reappeared) ||
      b.confirmed.length - a.confirmed.length ||
      lastDate(b).localeCompare(lastDate(a)) ||
      a.notionTitle.localeCompare(b.notionTitle, "fr"),
  );
  // A prerequisite with its own active difficulty moves just before the
  // first notion that depends on it.
  const dependants = new Map<string, string[]>();
  for (const state of active)
    for (const prerequisite of input.notions[state.notionCode]?.prerequisiteCodes ?? [])
      if (activeCodes.has(prerequisite) && prerequisite !== state.notionCode)
        dependants.set(prerequisite, [...(dependants.get(prerequisite) ?? []), state.notionCode]);
  const ordered: StudentNotionState[] = [];
  const placed = new Set<string>();
  const place = (state: StudentNotionState, depth = 0) => {
    if (placed.has(state.notionCode) || depth > 8) return;
    for (const prerequisite of input.notions[state.notionCode]?.prerequisiteCodes ?? []) {
      const prerequisiteState = active.find((item) => item.notionCode === prerequisite);
      if (prerequisiteState) place(prerequisiteState, depth + 1);
    }
    if (placed.has(state.notionCode)) return;
    placed.add(state.notionCode);
    ordered.push(state);
  };
  for (const state of ranked) place(state);

  const priorities = ordered.slice(0, MAX_STUDENT_PRIORITIES).map((state) => {
    const catalogue = input.catalogue[state.notionCode];
    return {
      notionCode: state.notionCode,
      notionTitle: state.notionTitle,
      status: state.status,
      because: state.confirmed,
      reappeared: state.reappeared,
      pendingSinceConfirmed: state.pendingSinceConfirmed,
      beforeNotions: (dependants.get(state.notionCode) ?? []).map(
        (code) => input.notions[code]?.title ?? code,
      ),
      typicalErrors: typicalErrorsFor(catalogue, state.matchedErrorCodes),
      remediations: remediationsFor(catalogue, state.matchedErrorCodes, 1),
    };
  });

  return {
    priorities,
    otherActiveCount: Math.max(0, ordered.length - priorities.length),
    toDecide: states
      .filter((state) => state.pending.length > 0)
      .map((state) => ({
        notionCode: state.notionCode,
        notionTitle: state.notionTitle,
        count: state.pending.length,
      })),
    withoutErrorSince: states
      .filter((state) => state.status === "sans_erreur_depuis")
      .map((state) => ({
        notionCode: state.notionCode,
        notionTitle: state.notionTitle,
        since: state.confirmed.at(-1)!,
        assessmentCount: state.withoutErrorSince.length,
      })),
  };
}

// --- from the student file ---------------------------------------------------

/**
 * The student file's snapshot as engine input: hypotheses and decisions from
 * the recommendation views, "no error observed" from the notion timelines,
 * the catalogue the views already carry.
 */
export function insightInputFromSnapshot(
  snapshot: Pick<PedagogicalSnapshot, "active" | "history" | "notions" | "assessments">,
  studentId: string,
): PedagogyInsightInput {
  const assessments = new Map<string, AssessmentInfo>();
  const notions: Record<string, NotionInfo> = {};
  const catalogue: Record<string, NotionCatalogue> = {};
  const events: NotionEvent[] = [];
  const addNotion = (code: string, title: string, prerequisiteCodes: string[] = []) => {
    const known = notions[code];
    notions[code] = {
      code,
      title: known?.title ?? title,
      prerequisiteCodes: [...new Set([...(known?.prerequisiteCodes ?? []), ...prerequisiteCodes])],
    };
  };
  for (const item of snapshot.assessments)
    assessments.set(item.assessmentId, { id: item.assessmentId, title: item.title, date: item.date });

  const views = [...snapshot.active, ...snapshot.history].filter((view) => view.status !== "superseded");
  for (const view of views) {
    if (!assessments.has(view.assessmentId))
      assessments.set(view.assessmentId, { id: view.assessmentId, title: view.assessmentTitle, date: view.assessmentDate });
    const prerequisites = view.prerequisiteNodes ?? [];
    addNotion(view.curriculumNodeCode, view.curriculumNodeTitle, prerequisites.map((item) => item.code));
    for (const prerequisite of prerequisites) addNotion(prerequisite.code, prerequisite.title);
    const matchedError = view.catalogue.find((item) => item.kind === "typical_error" && item.matched);
    events.push({
      studentId,
      notionCode: view.curriculumNodeCode,
      assessmentId: view.assessmentId,
      assessmentDate: view.assessmentDate,
      kind: "error",
      decision: view.status === "pending" ? null : view.status === "validated" ? "validated" : "dismissed",
      catalogueErrorCode: matchedError?.code ?? null,
    });
    // The view lists remediations for its matched error only: they target it.
    const entry = (catalogue[view.curriculumNodeCode] ??= { typicalErrors: [], remediations: [] });
    for (const item of view.catalogue) {
      if (item.kind === "typical_error") {
        if (!entry.typicalErrors.some((error) => error.code === item.code))
          entry.typicalErrors.push({ code: item.code, text: item.text });
        continue;
      }
      const targets = item.matched && matchedError ? [matchedError.code] : [];
      const known = entry.remediations.find((remediation) => remediation.code === item.code);
      if (known) known.targets = [...new Set([...known.targets, ...targets])];
      else
        entry.remediations.push({
          code: item.code,
          title: item.title,
          text: item.text,
          targets,
          check: item.check ?? null,
        });
    }
  }
  for (const timeline of snapshot.notions) {
    addNotion(timeline.code, timeline.title);
    for (const observation of timeline.observations) {
      if (observation.kind !== "no_error") continue;
      if (!assessments.has(observation.assessmentId))
        assessments.set(observation.assessmentId, {
          id: observation.assessmentId,
          title: observation.assessmentTitle,
          date: observation.assessmentDate,
        });
      events.push({
        studentId,
        notionCode: timeline.code,
        assessmentId: observation.assessmentId,
        assessmentDate: observation.assessmentDate,
        kind: "no_error",
        decision: null,
      });
    }
  }
  return { studentIds: [studentId], assessments: [...assessments.values()], notions, catalogue, events };
}
