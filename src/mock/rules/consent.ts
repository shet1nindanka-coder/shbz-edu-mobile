/**
 * Consent to the AI in the mock — the port of the site's `lib/legal/consent-data.ts` (100 §4). The rules themselves are pure and live in
 * `@/domain/consent`; here are the rows: `consentAnswers` (append-only, one open answer of a side) and `consentLinks` (the parent's
 * personal link, one per pupil).
 *
 * Two readers and one writer, nobody else touches a row:
 * - `ctx.ai` — the ONLY «may the AI» of a pupil. `mode` / `off` for a check, a hand-in and every screen of the pupil: the switches of
 *   the panel first, then the answers; `hasConsent` for a pick, an edit and the summary: the answers alone. Ask it twice — before the slot of
 *   a limit is taken and again when the job runs: a job waits for minutes, and a «no» acts at once.
 * - `ctx.consent` — the only writer of answers, what a teacher sees and does, erasing, and the parent of the demo.
 *
 * PRIVACY: `parentToken` is the right to answer for a parent. It goes to the staff in `parentLink` alone — never into an event, a journal
 * row, a notification or an error. There are no journal rows of a consent: the answers are their own journal (100 §7.4).
 */
import type {
  AiMode,
  AiOff,
  ConsentActions,
  ConsentAnswer,
  ConsentAnswerView,
  ConsentCounts,
  ConsentGivenBy,
  ParentState,
  SchoolOffReason,
  StudentAiConsent,
  StudentConsentRow,
  StudentConsentView,
} from "@/api/types";
import {
  CONSENT_TOKEN_ALPHABET,
  CONSENT_TOKEN_LENGTH,
  aiMode,
  aiRefusal,
  answerBefore,
  canStudentAllowAi,
  isEraseDue,
  isOpenAnswer,
  isParentYesBlocked,
  isSamePress,
  knownSigner,
  lastRefusedAt,
  openAnswer,
  parentState,
  studentAiConsentOf,
  wasWrittenWithConsent,
  type ConsentAnswerRow,
  type ConsentEndReason,
} from "@/domain/consent";
import { consentActions, consentUrl, type StudentConsent } from "@/domain/consent-text";
import { consentProofCutoff } from "@/domain/legal-acceptance";
import { mskDayKey } from "@/domain/moscow-time";
import { CONSENT_VERSION } from "@/lib/legal/documents/consent";

import type { MockTimer } from "../clock";
import { parentNameFor } from "../fixtures/parent-names";
import type { MockUser } from "../store/schema";
import type { MockStore } from "../store/store";
import type { MockCore } from "./core";
import type { MockJobs } from "./jobs";
import type { MockQueries } from "./queries";
import type { RealtimeEventInput } from "./realtime";

/** For which kind of work the AI is asked about: lessons have a switch of their own in the panel. */
export type AiWork = "homework" | "lesson";

export interface MockAi {
  /** May the AI look at this pupil's solutions: the switches of the panel first, then the answers. */
  mode(studentId: string, work: AiWork): AiMode;
  /** Whose word has switched it off for him — null while it is not off, or off for everybody. */
  off(studentId: string): AiOff;
  /** The answers alone (the site's `hasAiConsent`): may anything about him go to the AI — a pick, an edit, the summary. */
  hasConsent(studentId: string): boolean;
  /** The last moment somebody was against it for him — now, while somebody is; null — never. By the answers alone: the switches of the panel have no history. */
  lastRefusedAt(studentId: string): Date | null;
}

/** `missing` — no such pupil, or the link is not his any more; `blocked` — «yes» against a «no» that is above it. */
export type ConsentRecordResult = "saved" | "missing" | "blocked";

export type ConsentAnswerInput = {
  studentId: string;
  signerName: string;
  aiAllowed: boolean;
  /** The version of the text he was shown (100 R7). Default: the current one. */
  version?: string;
} & (
  | { givenBy: "student" }
  | {
      givenBy: "parent";
      withdrawal?: boolean;
      /** Answered in a browser the pupil has signed in in: the site knows it by a cookie, here it is an input. */
      studentDevice?: boolean;
      /** The personal link he answers by. */
      token: string;
    }
  | { givenBy: "school"; aiAllowed: false; reason: SchoolOffReason }
);

/** What the parent of a demo pupil may answer (Demo data; `controls.parentAnswer` without the withdrawal). */
export type DemoParentAnswer = "withAi" | "withoutAi" | "withdraw";

export interface MockConsent {
  /** Everything the lines and the lists read about one pupil. */
  of(studentId: string): StudentConsent;
  /** What his own settings show: never a name of a parent or a teacher. */
  ofStudent(studentId: string): StudentAiConsent;
  /** A row of «Согласия родителей», without the link; the login of a namesake (`q.namesakeLogin`). */
  row(student: MockUser): StudentConsentRow;
  /** … with what the teacher can do and the parent's link (made when there is none). */
  view(student: MockUser): StudentConsentView;
  parentStateOf(studentId: string): ParentState;
  /** «Родители ответили: 5 из 9» over these pupils; null — there is nobody to count. */
  counts(studentIds: Iterable<string>): ConsentCounts | null;
  /** The viewer's favourites and the pupils of his lessons of the week; without any — everybody (100 §6.3). */
  countsFor(viewer: MockUser): ConsentCounts | null;
  /** The parent's personal link; makes it when there is none. */
  parentLink(studentId: string): string;
  /**
   * Writes an answer down: it closes the open one of the SAME side; a repeated press writes nothing. Erases what the AI wrote when it is
   * due and tells the pages (`student-deadlines-changed`).
   */
  record(input: ConsentAnswerInput, now?: number): ConsentRecordResult;
  /**
   * A teacher cancels the parent's answer — the earlier one is back in force, the link changes — or the school's «no». False — it has been closed
   * or replaced meanwhile. The pupil's own answer is not his to cancel.
   */
  cancel(studentId: string, answerId: string, byName: string): boolean;
  /** «Сообщение родителю подготовила Анна, 28 дек.» — every teacher sees it. Arms the parent of the demo (100 §4.4). */
  markSent(studentId: string, kind: "link" | "reminder", byName: string): boolean;
  /** The link of a pupil who is being created: call it in the same transaction. */
  newLink(studentId: string): void;
  /**
   * Erases what the AI has written about him when nobody allows it any more (the site's `eraseAiTracesWithoutConsent`). Call it right after a
   * result of the AI was stored: the «no» may have come while it was thinking.
   */
  eraseIfDue(studentId: string, now?: number): void;
  /** The nightly sweep, once a Moscow day; the client calls it before every method. */
  sweepDaily(): void;
  /** One pupil (Demo data, «A week later») or everybody. */
  sweep(now: number, studentId?: string): void;
  /** His account is being deleted: the answers end that day and outlive him (the cascade detaches them, the link goes). Before the delete, in its transaction. */
  endOfDeleted(studentId: string): void;
  /** Demo data: the parent answers now, by the link that is in force. */
  answerAsParent(studentId: string, answer: DemoParentAnswer, options?: { studentDevice?: boolean }): ConsentRecordResult;
  /** Demo data: his parent has an answer in force that he can withdraw. Without one the site has nobody to write a withdrawal down to. */
  canParentWithdraw(studentId: string): boolean;
  /** Demo data: which row of 100 §4.1 he is in, 1 … 12. */
  tableRow(studentId: string): number;
  /** Cancels the timers of the parent of the demo (the client is closed); his answer is a stored job and is not lost. */
  dispose(): void;
}

/** 45 s of the mock clock after the link was sent his parent answers (100 §4.4). */
export const PARENT_ANSWERS_AFTER_MS = 45_000;

const iso = (time: number) => new Date(time).toISOString();
const date = (value: string | null) => (value === null ? null : new Date(value));

/** A new token: random, a secret and not fixture data. */
function newToken(): string {
  const bytes = new Uint8Array(CONSENT_TOKEN_LENGTH);
  const source = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (source?.getRandomValues) source.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (byte) => CONSENT_TOKEN_ALPHABET[byte % CONSENT_TOKEN_ALPHABET.length]).join("");
}

/** The stored answers of a pupil as the pure rules read them, oldest first. */
export function answersOf(store: MockStore, studentId: string): ConsentAnswerRow[] {
  return store.consentAnswers
    .by("studentId", studentId)
    .map((row: ConsentAnswer) => ({
      id: row.id,
      givenBy: row.givenBy,
      signerName: row.signerName,
      aiAllowed: row.aiAllowed,
      withdrawal: row.withdrawal,
      reason: row.reason,
      version: row.version,
      studentDevice: row.studentDevice,
      createdAt: new Date(row.createdAt),
      endedAt: date(row.endedAt),
      endedReason: row.endedReason,
    }))
    .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
}

/** The row of the table of 100 §4.1. */
export function consentTableRow(rows: readonly ConsentAnswerRow[]): number {
  const own = openAnswer(rows, "student");
  const parent = openAnswer(rows, "parent");
  const school = openAnswer(rows, "school");
  if (school) return parent ? (parent.aiAllowed ? 11 : 12) : school.reason === "under-age" ? 10 : 9;
  if (parent) {
    if (!parent.aiAllowed) return parent.withdrawal ? 8 : 7;
    return own ? (own.aiAllowed ? 5 : 6) : 4;
  }
  return own ? (own.aiAllowed ? 2 : 3) : 1;
}

/**
 * Erases what the AI has written about a pupil (the site's `eraseAiTraces`): the summary, «похоже на списанное», the inner analysis of mistakes, what an
 * inscription on a photo said, and the notes to the sets that were picked while the AI knew him. Marks, verdicts, the kind of a mistake,
 * comments and the fact of an inscription stay: that is his schoolwork. True — something was there.
 */
export function eraseAiTraces(store: MockStore, studentId: string, rows: readonly ConsentAnswerRow[]): boolean {
  let erased = false;
  const change = (run: () => void) => {
    run();
    erased = true;
  };
  const aboutHim = (writtenAt: string | null | undefined) => !writtenAt || wasWrittenWithConsent(rows, new Date(writtenAt));

  const profile = store.profiles.findUnique("userId", studentId);
  if (profile && profile.aiPortrait !== null) change(() => store.profiles.update(profile.id, { aiPortrait: null, portraitUpdatedAt: null }));

  for (const homework of store.homeworks.by("studentId", studentId)) {
    for (const check of store.homeworkChecks.by("assignmentId", homework.id)) {
      for (const result of store.homeworkCheckResults.by("checkId", check.id)) {
        if (!result.copySuspected && result.copyReason === null && result.errorNote === null && result.injectionNote === null) continue;
        change(() => store.homeworkCheckResults.update(result.id, { copySuspected: false, copyReason: null, errorNote: null, injectionNote: null }));
      }
    }
    // The outcome of an AI edit of an issued homework lies inside the edit itself.
    const edit = homework.aiEdit;
    if (edit && edit.summary !== null && aboutHim(edit.requestedAt)) change(() => store.homeworks.update(homework.id, { aiEdit: { ...edit, summary: null } }));
  }

  for (const participant of store.participants.by("studentId", studentId)) {
    const items = store.lessonItems.by("participantId", participant.id);
    // Numbers were added without a consent: the set has a new date and the old note — its older numbers give it away.
    if (participant.planSummary !== null && [participant.planGeneratedAt, ...items.map((item) => item.createdAt)].some(aboutHim)) {
      change(() => store.participants.update(participant.id, { planSummary: null }));
    }
    for (const item of items) {
      if (item.comment !== null && aboutHim(item.createdAt)) change(() => store.lessonItems.update(item.id, { comment: null }));
      for (const submission of store.submissions.by("itemId", item.id)) {
        if (submission.errorNote === null && submission.injectionNote === null) continue;
        change(() => store.submissions.update(submission.id, { errorNote: null, injectionNote: null }));
      }
    }
  }
  return erased;
}

/** Nobody allows the AI any more, and it is time to erase what it wrote. */
const eraseDue = (rows: readonly ConsentAnswerRow[], now: number) => isEraseDue(rows, new Date(now)) || aiMode(rows) === "ask";

export function createAi(core: MockCore): MockAi {
  const { store } = core;
  const switchedOn = (work: AiWork) => store.settings.aiEnabled && (work === "homework" || store.settings.lessonCheckEnabled);

  return {
    mode: (studentId, work) => (switchedOn(work) ? aiMode(answersOf(store, studentId)) : "off"),
    off(studentId) {
      if (!switchedOn("homework")) return null;
      const refusal = aiRefusal(answersOf(store, studentId));
      if (!refusal) return null;
      if (refusal.givenBy === "student") return { by: "student" };
      return { by: refusal.reason === "under-age" ? "underAge" : "parent" };
    },
    hasConsent: (studentId) => aiMode(answersOf(store, studentId)) === "on",
    lastRefusedAt: (studentId) => lastRefusedAt(answersOf(store, studentId), core.nowDate()),
  };
}

export function createConsent(
  core: MockCore,
  deps: { q: MockQueries; ai: MockAi; jobs: MockJobs; emit: (event: RealtimeEventInput) => void; sweepLegal: (now: number) => void },
): MockConsent {
  const { store } = core;
  const { q, ai, jobs, emit } = deps;
  let sweptOn: string | null = null;
  const timers = new Set<MockTimer>();

  const linkOf = (studentId: string) => store.consentLinks.get(studentId);

  const newLink = (studentId: string): void => {
    if (linkOf(studentId)) return;
    store.consentLinks.insert({ id: studentId, studentId, parentToken: newToken(), sentAt: null, sentByName: null, remindedAt: null, createdAt: core.nowIso() });
  };

  /** The link of a pupil who has none yet is made on the way; undefined — he is not a pupil. */
  const ensureLink = (studentId: string) => {
    if (!q.student(studentId)) return undefined;
    newLink(studentId);
    return linkOf(studentId);
  };

  const of = (studentId: string): StudentConsent => {
    const rows = answersOf(store, studentId);
    const link = linkOf(studentId);
    const sent = link ? { sentAt: date(link.sentAt), sentByName: link.sentByName, remindedAt: date(link.remindedAt) } : null;
    return { ai: aiMode(rows), parent: parentState(rows, sent, core.nowDate()), rows, link: sent };
  };

  /** Event of a homework and not of a mark: on a mark a pupil's page reads only his flame again. */
  const tell = (studentId: string) => emit({ kind: "student-deadlines-changed", studentId });

  const end = (rows: readonly ConsentAnswerRow[], reason: ConsentEndReason, byName: string | null, now: number): void => {
    for (const row of rows) store.consentAnswers.update(row.id, { endedAt: iso(now), endedReason: reason, endedByName: byName });
  };

  /**
   * After a change: what the AI wrote goes at once when it is due. `permissionGone` — a permission may have ended without a refusal (it was
   * cancelled): when nobody allows it now, the same.
   */
  const settle = (studentId: string, now: number, permissionGone: boolean): void => {
    const rows = answersOf(store, studentId);
    if (isEraseDue(rows, new Date(now)) || (permissionGone && aiMode(rows) === "ask")) eraseAiTraces(store, studentId, rows);
  };

  const record: MockConsent["record"] = (input, now = core.now()) => {
    const { studentId, givenBy, signerName, aiAllowed } = input;
    const student = q.student(studentId);
    const link = givenBy === "parent" ? linkOf(studentId) : ensureLink(studentId);
    if (!student || !link) return "missing";
    // «Отменить ответ родителя» was pressed while he had the page open: the old link is dead.
    if (givenBy === "parent" && input.token !== link.parentToken) return "missing";

    const rows = answersOf(store, studentId);
    const studentDevice = givenBy === "parent" && (input.studentDevice ?? false);
    const blocked = givenBy === "student" ? !canStudentAllowAi(rows) : studentDevice && isParentYesBlocked(rows);
    if (aiAllowed && blocked) return "blocked";

    const answer = {
      givenBy: givenBy as ConsentGivenBy,
      signerName,
      aiAllowed,
      withdrawal: givenBy === "parent" && (input.withdrawal ?? false),
      reason: givenBy === "school" ? input.reason : null,
      studentDevice,
      version: input.version ?? CONSENT_VERSION,
    };
    const previous = rows.filter((row) => row.endedAt === null && row.givenBy === givenBy);
    if (previous.some((row) => isSamePress(row, answer, new Date(now)))) return "saved";

    store.transaction(() => {
      end(previous, answer.withdrawal ? "withdrawn" : "replaced", signerName, now);
      // He allowed it before he was 14: such a permission does not count — turned on again, he is asked anew.
      if (answer.reason === "under-age") end(rows.filter((row) => row.endedAt === null && row.givenBy === "student" && row.aiAllowed), "cancelled", signerName, now);
      store.consentAnswers.insert({
        ...answer,
        id: store.nextId("cns"),
        studentId,
        studentName: student.name,
        studentLogin: student.email,
        createdAt: iso(now),
        linkSentAt: givenBy === "parent" ? link.sentAt : null,
        linkSentByName: givenBy === "parent" ? link.sentByName : null,
        endedAt: null,
        endedReason: null,
        endedByName: null,
      });
      settle(studentId, now, false);
    });
    tell(studentId);
    return "saved";
  };

  const parentLink = (studentId: string): string => {
    const link = ensureLink(studentId);
    if (!link) throw core.errors.notFound("studentNotFound");
    return consentUrl(link.parentToken);
  };

  const toView = (row: ConsentAnswerRow): ConsentAnswerView => ({
    id: row.id,
    givenBy: row.givenBy as ConsentGivenBy,
    signerName: row.signerName,
    aiAllowed: row.aiAllowed,
    withdrawal: row.withdrawal,
    reason: row.reason as SchoolOffReason | null,
    version: row.version,
    studentDevice: row.studentDevice,
    createdAt: row.createdAt.toISOString(),
  });

  const row = (student: MockUser): StudentConsentRow => {
    const consent = of(student.id);
    return {
      id: student.id,
      name: student.name,
      login: q.namesakeLogin(student.id),
      ai: consent.ai,
      parent: consent.parent,
      answers: consent.rows.filter((entry) => isOpenAnswer(entry)).map(toView),
      link: consent.link && {
        sentAt: consent.link.sentAt?.toISOString() ?? null,
        sentByName: consent.link.sentByName,
        remindedAt: consent.link.remindedAt?.toISOString() ?? null,
      },
      answeredBefore: consent.rows.some((entry) => entry.givenBy === "parent" && !isOpenAnswer(entry)),
    };
  };

  const counts = (studentIds: Iterable<string>): ConsentCounts | null => {
    const states = Array.from(new Set(studentIds), (id) => of(id).parent);
    return states.length === 0 ? null : { answered: states.filter((state) => state === "answered").length, total: states.length };
  };

  const canParentWithdraw = (studentId: string): boolean => {
    const open = openAnswer(answersOf(store, studentId), "parent");
    return open !== null && !open.withdrawal;
  };

  const answerAsParent: MockConsent["answerAsParent"] = (studentId, answer, { studentDevice = false } = {}) => {
    const student = q.student(studentId);
    const link = ensureLink(studentId);
    if (!student || !link) return "missing";
    const rows = answersOf(store, studentId);
    // A withdrawal has no name of its own: it is written down to the one who had answered (the site's `saveAnswer`), and without him it is refused.
    if (answer === "withdraw" && !canParentWithdraw(studentId)) return "missing";
    const before =
      answer === "withdraw" ? (knownSigner(rows, studentDevice) ?? knownSigner(rows, !studentDevice)) : openAnswer(rows, "parent");
    return record({
      studentId,
      givenBy: "parent",
      // The same person answers again; a first answer is signed by his parent of the fixtures.
      signerName: before?.signerName ?? parentNameFor(student),
      aiAllowed: answer === "withAi",
      withdrawal: answer === "withdraw",
      studentDevice,
      token: link.parentToken,
    });
  };

  const sweep: MockConsent["sweep"] = (now, onlyStudentId) => {
    const refused = store.consentAnswers.filter(
      (entry) =>
        entry.studentId !== null &&
        (onlyStudentId === undefined || entry.studentId === onlyStudentId) &&
        entry.endedAt === null &&
        !entry.aiAllowed &&
        (entry.givenBy === "student" || entry.studentDevice),
    );
    for (const studentId of new Set(refused.map((entry) => entry.studentId!))) eraseIfDue(studentId, now);
    if (onlyStudentId !== undefined) return;
    // An answer is kept three years after it ended; a pupil who went without `endOfDeleted` ended it today.
    for (const entry of store.consentAnswers.filter((candidate) => candidate.studentId === null && candidate.endedAt === null)) {
      store.consentAnswers.update(entry.id, { endedAt: iso(now), endedReason: "account-deleted" });
    }
    const cutoff = consentProofCutoff(new Date(now)).toISOString();
    store.consentAnswers.deleteWhere((entry) => entry.endedAt !== null && entry.endedAt <= cutoff);
    deps.sweepLegal(now);
  };

  function eraseIfDue(studentId: string, now: number = core.now()): void {
    const rows = answersOf(store, studentId);
    if (!eraseDue(rows, now)) return;
    if (store.transaction(() => eraseAiTraces(store, studentId, rows))) tell(studentId);
  }

  // The parent of the demo: once, only one who has not answered, only by the link that was sent.
  jobs.handle("parentAnswer", (job) => {
    const answer = store.controls.parentAnswer;
    if (answer === "silent" || linkOf(job.refId)?.parentToken !== job.payload.token) return;
    if (openAnswer(answersOf(store, job.refId), "parent")) return;
    answerAsParent(job.refId, answer);
  });

  return {
    of,
    ofStudent(studentId) {
      const { decidedAt, ...consent } = studentAiConsentOf(answersOf(store, studentId));
      // Switched off for everybody — he is asked when it is switched on again.
      return { ...consent, decidedAt: decidedAt?.toISOString() ?? null, asksAtEntry: ai.mode(studentId, "homework") === "ask" };
    },
    row,
    view(student) {
      const link = parentLink(student.id);
      const actions: ConsentActions = consentActions(of(student.id), core.nowDate());
      return { ...row(student), actions, parentLink: link };
    },
    parentStateOf: (studentId) => of(studentId).parent,
    counts,
    countsFor(viewer) {
      const focus = q.callsFocusIds(viewer);
      return counts(focus.size > 0 ? focus : q.allStudents().map((student) => student.id));
    },
    parentLink,
    record,
    cancel(studentId, answerId, byName) {
      const rows = answersOf(store, studentId);
      const answer = rows.find((entry) => entry.id === answerId && entry.endedAt === null && entry.givenBy !== "student");
      if (!answer) return false;
      const now = core.now();
      store.transaction(() => {
        end([answer], "cancelled", byName, now);
        if (answer.givenBy === "parent") {
          const before = answerBefore(rows, answer);
          if (before) store.consentAnswers.update(before.id, { endedAt: null, endedReason: null, endedByName: null });
          jobs.cancel(studentId, "parentAnswer");
          store.consentLinks.update(studentId, { parentToken: newToken(), sentAt: null, sentByName: null, remindedAt: null });
        }
        settle(studentId, now, true);
      });
      tell(studentId);
      return true;
    },
    markSent(studentId, kind, byName) {
      const link = ensureLink(studentId);
      if (!link) return false;
      store.consentLinks.update(studentId, kind === "reminder" ? { remindedAt: core.nowIso() } : { sentAt: core.nowIso(), sentByName: byName });
      jobs.cancel(studentId, "parentAnswer");
      if (store.controls.parentAnswer !== "silent" && of(studentId).parent !== "answered") {
        jobs.schedule("parentAnswer", studentId, PARENT_ANSWERS_AFTER_MS, { token: link.parentToken });
        // Deferred work runs inside the next call; the card that is open must say it without a touch.
        const timer = core.clock.setTimeout(() => {
          timers.delete(timer);
          jobs.runDue();
        }, PARENT_ANSWERS_AFTER_MS);
        timers.add(timer);
      }
      return true;
    },
    newLink,
    eraseIfDue,
    sweepDaily() {
      const today = mskDayKey(core.now());
      if (sweptOn === today) return;
      sweptOn = today;
      sweep(core.now());
    },
    sweep,
    endOfDeleted(studentId) {
      const now = core.now();
      jobs.cancel(studentId, "parentAnswer");
      end(answersOf(store, studentId).filter((entry) => entry.endedAt === null), "account-deleted", null, now);
    },
    answerAsParent,
    canParentWithdraw,
    tableRow: (studentId) => consentTableRow(answersOf(store, studentId)),
    dispose() {
      for (const timer of timers) timer.cancel();
      timers.clear();
    },
  };
}
