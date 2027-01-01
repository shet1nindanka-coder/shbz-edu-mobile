// Pure decisions of the parent-calls screen (src/screens/calls/logic.ts): the chip, the caption and the
// spoken texts of a student row, the day of a history entry and the paging of the history sheet.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import type { ParentCallEntry, ParentCallStudentOverview } from "@/api/types";
import { getDictionary } from "@/i18n/get-dictionary";
import {
  CALL_DAY_CHOICES,
  HISTORY_PAGE_SIZE,
  agoLabel,
  attentionChip,
  callMetaLine,
  callMetaParts,
  callMomentToSend,
  callNamesakes,
  callRowCaption,
  callsSummaryLine,
  earlierHistoryCursor,
  historyEntryDay,
  historyEntryTime,
  isCallDateError,
  mergeHistory,
  reminderStateLabel,
} from "@/screens/calls/logic";
import { changedCallDraft, emptyCallDraft, isCallDraftKept, lostSaveArrived, openedCallDraft, CALL_DRAFTS_KEY, type CallDraft } from "@/screens/calls/sheets/call-draft";
import { fixedOffsetZone } from "@/domain/time-zone";
import { ru as dictRu } from "@/lib/i18n/dictionaries/ru";
import { calls as callsStrings } from "@/i18n/mobile/calls";
import { isPersistableQueryKey } from "@/services/query/persist-policy";

const ru = getDictionary("ru").planner.calls;
const en = getDictionary("en").planner.calls;
const texts = callsStrings.ru.row;
/** Moscow and Vladivostok as the device zone: dates are read in the user's zone. */
const msk = fixedOffsetZone(180);
const vvo = fixedOffsetZone(600);
/** «Сейчас» of the year rule. */
const NOW = "2026-11-24T09:00:00.000Z";

function entry(id: string, calledAt = "2026-11-05T15:30:00.000Z"): ParentCallEntry {
  return { id, outcome: "REACHED", comment: null, calledAt, teacherName: "Анна Петрова" };
}

function student(patch: Partial<ParentCallStudentOverview> = {}): ParentCallStudentOverview {
  return {
    studentId: "usr_1",
    studentName: "Кирилл Орлов",
    studentLogin: "kirill@example.com",
    consentPending: false,
    reminder: { state: "ok", daysSinceAnchor: 0, daysUntilDue: 30, hasReachedCall: true },
    studentCreatedAt: "2026-08-01T09:00:00.000Z",
    lastReachedAt: null,
    attemptAfterLastReached: false,
    attemptDaysAgo: null,
    totalCalls: 0,
    history: [],
    ...patch,
  };
}

// ───────────────────────────── a student row ─────────────────────────────

test("agoLabel: today for 0, yesterday for 1, a plural form otherwise", () => {
  assert.equal(agoLabel(0, ru, "ru"), "сегодня");
  assert.equal(agoLabel(1, ru, "ru"), "вчера");
  assert.equal(agoLabel(2, ru, "ru"), "2 дня назад");
  assert.equal(agoLabel(3, ru, "ru"), "3 дня назад");
  assert.equal(agoLabel(5, ru, "ru"), "5 дней назад");
  assert.equal(agoLabel(21, ru, "ru"), "21 день назад");
  assert.equal(agoLabel(0, en, "en"), "today");
  assert.equal(agoLabel(1, en, "en"), "yesterday");
  assert.equal(agoLabel(3, en, "en"), "3 days ago");
  // A negative count (a clock a little ahead) is still «today».
  assert.equal(agoLabel(-1, ru, "ru"), "сегодня");
});

test("reminderStateLabel: only a state that asks for a call has a word (98 O3)", () => {
  assert.equal(reminderStateLabel({ state: "overdue" }, ru), "Просрочено");
  assert.equal(reminderStateLabel({ state: "due" }, ru), "Пора позвонить");
  assert.equal(reminderStateLabel({ state: "due" }, en), en.due);
  assert.equal(reminderStateLabel({ state: "ok" }, ru), null);
});

test("callMetaParts: last reached call with the server's day count, in the user's zone", () => {
  const row = student({
    // 21:30 UTC on 4 November is already 5 November in Moscow.
    lastReachedAt: "2026-11-04T21:30:00.000Z",
    reminder: { state: "due", daysSinceAnchor: 31, daysUntilDue: 0, hasReachedCall: true },
  });
  assert.deepEqual(callMetaParts(row, ru, "ru", msk, NOW), ["Последний звонок: 5 ноября (31 день назад)"]);
  assert.deepEqual(callMetaParts(row, en, "en", msk, NOW), ["Last call: 5 November (31 days ago)"]);
  // The same instant in a zone of UTC−5 is still 4 November.
  assert.deepEqual(callMetaParts(row, ru, "ru", fixedOffsetZone(-300), NOW), ["Последний звонок: 4 ноября (31 день назад)"]);
});

test("callMetaParts: a call made today", () => {
  const row = student({ lastReachedAt: "2026-11-05T10:00:00.000Z" });
  assert.deepEqual(callMetaParts(row, ru, "ru", msk, NOW), ["Последний звонок: 5 ноября (сегодня)"]);
});

test("callMetaParts: no successful call yet names the day the student was added", () => {
  assert.deepEqual(callMetaParts(student(), ru, "ru", msk, NOW), ["Звонков ещё не было · ученик добавлен 1 августа"]);
});

test("callMetaLine: an unanswered attempt after the last reached call is appended", () => {
  const row = student({
    lastReachedAt: "2026-09-16T09:00:00.000Z",
    reminder: { state: "overdue", daysSinceAnchor: 50, daysUntilDue: 0, hasReachedCall: true },
    attemptAfterLastReached: true,
    attemptDaysAgo: 3,
  });
  assert.equal(callMetaLine(row, ru, "ru", msk, NOW), "Последний звонок: 16 сентября (50 дней назад) · Пытались дозвониться 3 дня назад");
});

test("callMetaParts: the attempt is not shown without its day count", () => {
  const row = student({ attemptAfterLastReached: true, attemptDaysAgo: null });
  assert.equal(callMetaParts(row, ru, "ru", msk, NOW).length, 1);
});

const shortChips = { due: "пора", overdue: "просрочено" };

test("attentionChip: one word for the eye, the site's label for the ear, nothing for a recent call", () => {
  assert.deepEqual(attentionChip("overdue", ru, shortChips), { tone: "red", label: "просрочено", full: "Просрочено" });
  assert.deepEqual(attentionChip("due", ru, shortChips), { tone: "yellow", label: "пора", full: "Пора позвонить" });
  assert.equal(attentionChip("ok", en, shortChips), null);
});

/** The caption as it reads: «3 дня назад» is held together by no-break spaces. */
const captionOf = (...args: Parameters<typeof callRowCaption>) => callRowCaption(...args).replaceAll("\u00a0", " ");

test("callRowCaption: a due row says how long ago the talk was and the unanswered try after it, however old (test people, round 10)", () => {
  const due = student({
    lastReachedAt: "2026-10-05T09:00:00.000Z",
    reminder: { state: "overdue", daysSinceAnchor: 50, daysUntilDue: 0, hasReachedCall: true },
  });
  assert.equal(captionOf(due, ru, texts, "ru"), "50 дней назад");
  // Кирилл: «50 дней назад» alone, though nobody had answered three days ago.
  const tried = { ...due, attemptAfterLastReached: true, attemptDaysAgo: 3 };
  assert.equal(captionOf(tried, ru, texts, "ru"), "50 дней назад · не дозвонились 3 дня назад");
  assert.equal(captionOf({ ...tried, consentPending: true }, ru, texts, "ru", { consentNote: "согласия ещё нет" }), "50 дней назад · не дозвонились 3 дня назад · согласия ещё нет");
  assert.equal(captionOf({ ...tried, attemptDaysAgo: 0 }, ru, texts, "ru"), "50 дней назад · не дозвонились сегодня");
  assert.equal(captionOf(tried, en, callsStrings.en.row, "en"), "50 days ago · no answer 3 days ago");
  // «3 дня назад» is one piece.
  assert.ok(callRowCaption(tried, ru, texts, "ru").includes("3\u00a0дня\u00a0назад"));
  const never = student({ reminder: { state: "overdue", daysSinceAnchor: 50, daysUntilDue: 0, hasReachedCall: false } });
  assert.equal(captionOf(never, ru, texts, "ru"), "родителям не звонили");
});

test("callRowCaption: a calm row is never silent — «15 дней назад» and «никогда» looked alike (test people, rounds 5, 7 and 10)", () => {
  const calm = (daysSinceAnchor: number) => ({ state: "ok", daysSinceAnchor, daysUntilDue: 30 - daysSinceAnchor, hasReachedCall: true }) as const;
  const reached = (days: number) => student({ lastReachedAt: "2026-11-05T10:00:00.000Z", reminder: calm(days) });
  // Лев, Тимур: added lately and never called.
  assert.equal(captionOf(student({ reminder: { ...calm(12), hasReachedCall: false } }), ru, texts, "ru"), "родителям не звонили");
  // Артём, Ева: talked to half a month ago.
  assert.equal(captionOf(reached(15), ru, texts, "ru"), "15 дней назад");
  assert.equal(captionOf(reached(1), ru, texts, "ru"), "вчера");
  assert.equal(captionOf(reached(28), en, callsStrings.en.row, "en"), "28 days ago");
  // Илья: talked to, tried since, not answered: the latest of the two alone.
  assert.equal(captionOf({ ...reached(20), attemptAfterLastReached: true, attemptDaysAgo: 10 }, ru, texts, "ru"), "не дозвонились 10 дней назад");
});

test("callRowCaption: a full namesake begins with the login, whatever the state (95 §2.1 item 5), and says what the others say (round 9)", () => {
  const due = student({ reminder: { state: "due", daysSinceAnchor: 35, daysUntilDue: 0, hasReachedCall: false } });
  assert.equal(callRowCaption(due, ru, texts, "ru", { namesake: true }), "kirill@example.com · родителям не звонили");
  assert.equal(callRowCaption(student(), ru, texts, "ru", { namesake: true }), "kirill@example.com · родителям не звонили");
  assert.equal(callRowCaption(due, ru, texts, "ru", { namesake: false }), "родителям не звонили");
});

test("callNamesakes: names that look the same among all the rows shown", () => {
  const rows = [
    student({ studentId: "a", studentName: "Егор Лебедев" }),
    student({ studentId: "b", studentName: "Кирилл Орлов" }),
    // Another order, case, «ё» and a Latin letter do not make another person.
    student({ studentId: "c", studentName: "лебедёв  Eгор" }),
  ];
  assert.deepEqual([...callNamesakes(rows)].sort(), ["a", "c"]);
  assert.equal(callNamesakes(rows.slice(0, 2)).size, 0);
  // The server knows of one who is not in the list.
  assert.deepEqual([...callNamesakes([{ ...rows[0]!, isNamesake: true }, rows[1]!])], ["a"]);
});

// ───────────────────────────── history ─────────────────────────────

test("earlierHistoryCursor: null while the overview carries the whole history", () => {
  assert.equal(earlierHistoryCursor({ history: [], totalCalls: 0 }), null);
  assert.equal(earlierHistoryCursor({ history: [entry("c2"), entry("c1")], totalCalls: 2 }), null);
});

test("earlierHistoryCursor: the oldest shown call when the total is larger", () => {
  const history = Array.from({ length: HISTORY_PAGE_SIZE }, (_item, index) => entry(`c${HISTORY_PAGE_SIZE - index}`));
  assert.equal(earlierHistoryCursor({ history, totalCalls: 23 }), "c1");
});

test("mergeHistory: overview entries, then earlier pages, each call once", () => {
  const merged = mergeHistory([entry("c5"), entry("c4")], [[entry("c4"), entry("c3")], [entry("c2")]]);
  assert.deepEqual(
    merged.map((item) => item.id),
    ["c5", "c4", "c3", "c2"],
  );
});

test("mergeHistory: nothing loaded yet", () => {
  assert.deepEqual(mergeHistory([entry("c1")], []).map((item) => item.id), ["c1"]);
});

test("callsSummaryLine: only over a part of the selection, without zeros (98 §3.7)", () => {
  assert.equal(callsSummaryLine({ overdue: 2, due: 3, total: 40 }, 30, ru), "Просрочено: 2 · Пора позвонить: 3");
  assert.equal(callsSummaryLine({ overdue: 0, due: 3, total: 40 }, 30, ru), "Пора позвонить: 3");
  assert.equal(callsSummaryLine({ overdue: 1, due: 0, total: 40 }, 30, en), "Overdue: 1");
  // Nothing to say, and everybody is on the screen.
  assert.equal(callsSummaryLine({ overdue: 0, due: 0, total: 40 }, 30, ru), null);
  assert.equal(callsSummaryLine({ overdue: 2, due: 3, total: 30 }, 30, ru), null);
  // Rows kept from an earlier portion: more of them than the answer counts.
  assert.equal(callsSummaryLine({ overdue: 2, due: 3, total: 30 }, 31, ru), null);
});

test("historyEntryDay: the day alone, with the year only for a far call", () => {
  assert.equal(historyEntryDay(entry("c1"), "2026-11-24T09:00:00.000Z", "ru", msk), "5 нояб.");
  assert.equal(historyEntryDay(entry("c1"), "2026-11-24T09:00:00.000Z", "en", msk), "5 Nov");
  // In January a call of November is no riddle; ten months later it has its year (`yearMatters`).
  assert.equal(historyEntryDay(entry("c1"), "2027-01-10T09:00:00.000Z", "ru", msk), "5 нояб.");
  assert.equal(historyEntryDay(entry("c1"), "2027-10-10T09:00:00.000Z", "ru", msk), "5 нояб. 2026");
});

test("historyEntryTime: the wall clock of the user's zone", () => {
  // 15:30 UTC = 18:30 in Moscow, 01:30 next day in Vladivostok.
  assert.equal(historyEntryTime(entry("c1"), "ru", msk), "5 ноября в 18:30");
  assert.equal(historyEntryTime(entry("c1"), "en", msk), "5 November at 18:30");
  assert.equal(historyEntryTime(entry("c1"), "ru", vvo), "6 ноября в 01:30");
});


// ───────────────────────────── the day of a call ─────────────────────────────

test("CALL_DAY_CHOICES: today, yesterday, another date — the site's order", () => {
  assert.deepEqual([...CALL_DAY_CHOICES], ["today", "yesterday", "custom"]);
});

// The device's wall clock (the tests run with TZ=Europe/Moscow): 21 December 2026, 15:30.
const deviceNow = new Date(2026, 11, 21, 15, 30, 12);

test("callMomentToSend: «Сегодня» sends no moment — the server's now", () => {
  assert.deepEqual(callMomentToSend("today", "", deviceNow), { ok: true, calledAt: undefined });
  // A day left in the date field from an earlier choice does not matter.
  assert.deepEqual(callMomentToSend("today", "2026-12-01", deviceNow), { ok: true, calledAt: undefined });
});

test("callMomentToSend: «Вчера» is yesterday at the current time of day", () => {
  assert.deepEqual(callMomentToSend("yesterday", "", deviceNow), { ok: true, calledAt: new Date(2026, 11, 20, 15, 30).toISOString() });
  // Across a month boundary.
  assert.deepEqual(callMomentToSend("yesterday", "", new Date(2026, 11, 1, 9, 5)), {
    ok: true,
    calledAt: new Date(2026, 10, 30, 9, 5).toISOString(),
  });
});

test("callMomentToSend: another day is its noon; today's day is now", () => {
  assert.deepEqual(callMomentToSend("custom", "2026-12-01", deviceNow), { ok: true, calledAt: new Date(2026, 11, 1, 12, 0, 0, 0).toISOString() });
  assert.deepEqual(callMomentToSend("custom", "2026-12-21", deviceNow), { ok: true, calledAt: deviceNow.toISOString() });
  // The lower bound: exactly 60 days back is allowed.
  assert.deepEqual(callMomentToSend("custom", "2026-10-22", deviceNow), { ok: true, calledAt: new Date(2026, 9, 22, 12, 0, 0, 0).toISOString() });
});

test("callMomentToSend: no day, a day outside the last 60 days or in the future is refused before the server", () => {
  assert.deepEqual(callMomentToSend("custom", "", deviceNow), { ok: false });
  assert.deepEqual(callMomentToSend("custom", "2026-10-21", deviceNow), { ok: false });
  assert.deepEqual(callMomentToSend("custom", "2026-12-22", deviceNow), { ok: false });
  assert.deepEqual(callMomentToSend("custom", "21.12.2026", deviceNow), { ok: false });
});

test("isCallDateError: the three day refusals go under the day choice, nothing else does", () => {
  assert.equal(isCallDateError("callDateInvalid"), true);
  assert.equal(isCallDateError("callDateFuture"), true);
  assert.equal(isCallDateError("callDateTooOld"), true);
  assert.equal(isCallDateError("outcomeRequired"), false);
  assert.equal(isCallDateError("rateLimited"), false);
  assert.equal(isCallDateError("network"), false);
});

// ───────────────────────────── the answer to «Сохранить» (test people, round 5) ─────────────────────────────

test("callRowCaption: a calm row answers what was done today", () => {
  const today = "2026-11-24T08:00:00.000Z";
  assert.equal(callRowCaption(student({ lastReachedAt: today }), ru, texts, "ru"), "сегодня");
  const yesterday = student({ lastReachedAt: "2026-11-23T08:00:00.000Z", reminder: { state: "ok", daysSinceAnchor: 1, daysUntilDue: 29, hasReachedCall: true } });
  assert.equal(callRowCaption(yesterday, ru, texts, "ru"), "вчера");
  // Added today and not called: «сегодня» would be a call.
  assert.equal(callRowCaption(student(), ru, texts, "ru"), "родителям не звонили");
  assert.equal(callRowCaption({ ...yesterday, attemptAfterLastReached: true, attemptDaysAgo: 0 }, ru, texts, "ru"), "не дозвонились сегодня");
  assert.equal(callRowCaption({ ...yesterday, attemptAfterLastReached: true, attemptDaysAgo: 1 }, ru, texts, "ru"), "не дозвонились вчера");
});

test("callRowCaption: who was never reached and was tried is not «не звонили»", () => {
  const due = student({ reminder: { state: "due", daysSinceAnchor: 50, daysUntilDue: 0, hasReachedCall: false }, attemptAfterLastReached: true, attemptDaysAgo: 0 });
  assert.equal(captionOf(due, ru, texts, "ru"), "не дозвонились сегодня");
  assert.equal(captionOf({ ...due, attemptDaysAgo: 2 }, ru, texts, "ru"), "не дозвонились 2 дня назад");
  assert.equal(captionOf(due, en, callsStrings.en.row, "en"), "no answer today");
});

test("callRowCaption: a call that is typed and not logged goes before the days, after the login of a namesake", () => {
  assert.equal(callRowCaption(student(), ru, texts, "ru", { unsaved: true }), "звонок не записан");
  assert.equal(callRowCaption(student(), ru, texts, "ru", { unsaved: true, namesake: true }), "kirill@example.com · звонок не записан");
});

// ───────────────────────────── what is typed and not logged ─────────────────────────────

const NOON = new Date(2026, 10, 24, 12);
const draft = (patch: Partial<CallDraft> = {}): CallDraft => ({ ...emptyCallDraft(NOON), ...patch });

test("the drafts of calls never go to the disk: a comment about parents is personal data (06 §1.4)", () => {
  assert.equal(isPersistableQueryKey(CALL_DRAFTS_KEY), false);
});

test("isCallDraftKept: a comment, or a press that did not get through; a chosen chip alone is nothing", () => {
  assert.equal(isCallDraftKept(draft()), false);
  assert.equal(isCallDraftKept(draft({ outcome: "NO_ANSWER", comment: "  " })), false);
  assert.equal(isCallDraftKept(draft({ comment: "Перезвонить" })), true);
  assert.equal(isCallDraftKept(draft({ outcome: "NO_ANSWER", lost: { outcome: "NO_ANSWER", comment: "", knownIds: [] } })), true);
});

test("changedCallDraft: a refused call is called off by wiping its words out", () => {
  const refused = draft({ comment: "Перезвонить", lost: { outcome: "REACHED", comment: "Перезвонить", knownIds: [] } });
  assert.equal(isCallDraftKept(changedCallDraft(refused, { comment: "" })), false);
  assert.notEqual(changedCallDraft(refused, { comment: "Перезвонить в среду" }).lost, null);
  const silent = draft({ outcome: "NO_ANSWER", lost: { outcome: "NO_ANSWER", comment: "", knownIds: [] } });
  assert.equal(isCallDraftKept(changedCallDraft(silent, { day: "yesterday" })), true);
  assert.equal(isCallDraftKept(changedCallDraft(silent, { outcome: "REACHED" })), false);
});

test("openedCallDraft: «Сегодня» of an evening is that day the next morning", () => {
  const next = new Date(2026, 10, 25, 9);
  assert.deepEqual(openedCallDraft(undefined, NOON), emptyCallDraft(NOON));
  assert.equal(openedCallDraft(draft({ comment: "а" }), NOON).day, "today");
  const { day, customDay } = openedCallDraft(draft({ comment: "а" }), next);
  assert.deepEqual([day, customDay], ["custom", "2026-11-24"]);
  assert.equal(openedCallDraft(draft({ comment: "а", day: "yesterday" }), next).customDay, "2026-11-23");
  assert.equal(openedCallDraft(draft({ comment: "а", day: "custom", customDay: "2026-11-10" }), next).customDay, "2026-11-10");
});

test("lostSaveArrived: only a new record of this teacher with the very words that were sent", () => {
  const sent = draft({ comment: "Мама обещала ", lost: { outcome: "REACHED", comment: "Мама обещала ", knownIds: ["old"] } });
  const journal = (...history: ParentCallEntry[]) => student({ history });
  const mine: ParentCallEntry = { ...entry("new"), comment: "Мама обещала" };
  assert.equal(lostSaveArrived(sent, journal(mine), "Анна Петрова"), true);
  assert.equal(lostSaveArrived(sent, journal({ ...mine, id: "old" }), "Анна Петрова"), false);
  assert.equal(lostSaveArrived(sent, journal(mine), "Игорь Соколов"), false);
  assert.equal(lostSaveArrived(sent, journal({ ...mine, outcome: "NO_ANSWER" }), "Анна Петрова"), false);
  assert.equal(lostSaveArrived(sent, journal({ ...mine, comment: null }), "Анна Петрова"), false);
  // Something was added after the press: the form is not thrown away with it.
  assert.equal(lostSaveArrived({ ...sent, comment: "Мама обещала помочь" }, journal(mine), "Анна Петрова"), false);
  assert.equal(lostSaveArrived(draft({ comment: "Мама обещала " }), journal(mine), "Анна Петрова"), false);
});

test("the caption ends with «согласия ещё нет» while the parent has not answered about the AI (100 §6.7)", () => {
  const consentNote = dictRu.consent.teacher.callsNote;
  assert.equal(consentNote.replace(/\u00a0/g, " "), "согласия ещё нет");
  const caption = (row: ParentCallStudentOverview, state: { namesake?: boolean; unsaved?: boolean } = {}) => captionOf(row, ru, texts, "ru", { ...state, consentNote: "согласия ещё нет" });
  const calm = { state: "ok", daysSinceAnchor: 10, daysUntilDue: 20, hasReachedCall: true } as const;
  const due = student({ consentPending: true, lastReachedAt: "2026-10-25T10:00:00.000Z", reminder: { state: "due", daysSinceAnchor: 30, daysUntilDue: 0, hasReachedCall: true } });
  assert.equal(caption(due), "30 дней назад · согласия ещё нет");
  assert.equal(caption(due, { namesake: true }), "kirill@example.com · 30 дней назад · согласия ещё нет");
  assert.equal(caption(due, { unsaved: true }), "звонок не записан · согласия ещё нет");
  assert.equal(caption(student({ consentPending: true, lastReachedAt: "2026-11-14T10:00:00.000Z", reminder: calm })), "10 дней назад · согласия ещё нет");
  // The parent has answered.
  assert.equal(caption(student({ lastReachedAt: "2026-11-14T10:00:00.000Z", reminder: calm })), "10 дней назад");
});
