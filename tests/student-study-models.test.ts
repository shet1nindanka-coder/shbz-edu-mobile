// Pure rules of the student study screens (02 S1, S3, S4): upcoming homeworks, the state of a homework row
// of a calendar day, the streak texts and the note editor's decisions. The schedule's month and lesson rows
// are covered by tests/student-schedule-model.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { HomeworkDeadlineSummary, StudentStreak } from "../src/api/types";
import { getDictionary } from "../src/i18n/get-dictionary";
import { markToneOf, moreHomeworks, selectUpcoming, toDeadlineItems } from "../src/screens/student/study/deadline-model";
import { correctedNow } from "@/domain/server-clock";
import {
  NOTE_MAX_LENGTH,
  adoptServerNote,
  initialNoteText,
  isNoteDirty,
  isSavedNote,
  normalizeNoteDraft,
  noteStatus,
} from "../src/screens/student/study/note-model";
import { streakTexts, weekCells } from "../src/screens/student/study/streak-model";

const ru = getDictionary("ru");
const en = getDictionary("en");

function homework(patch: Partial<HomeworkDeadlineSummary> & { id: string }): HomeworkDeadlineSummary {
  return { title: null, orderInTopic: 1, mainTopicTitle: "Логарифмы", topicTitle: "Логарифмы", deadlineAt: "2026-11-20T20:59:00.000Z", totalNumbers: 8, solvedCount: 0, mistakesCount: 0, ...patch };
}

describe("upcoming homeworks (S1)", () => {
  const items = toDeadlineItems(
    [
      homework({ id: "done", deadlineAt: "2026-11-10T17:00:00.000Z", solvedCount: 8 }),
      homework({ id: "late", deadlineAt: "2026-11-12T17:00:00.000Z", solvedCount: 3, orderInTopic: 2 }),
      homework({ id: "none", deadlineAt: null }),
      homework({ id: "c", deadlineAt: "2026-11-25T17:00:00.000Z", title: "Подготовка к контрольной" }),
      homework({ id: "a", deadlineAt: "2026-11-18T17:00:00.000Z" }),
      homework({ id: "b", deadlineAt: "2026-11-21T17:00:00.000Z" }),
      homework({ id: "d", deadlineAt: "2026-11-28T17:00:00.000Z" }),
      homework({ id: "e", deadlineAt: "2026-11-30T17:00:00.000Z" }),
    ],
    "ru",
  );

  it("drops homeworks without a deadline and builds the label in the UI language", () => {
    assert.equal(items.some((item) => item.id === "none"), false);
    assert.equal(items.find((item) => item.id === "late")?.label, "ДЗ 2 · Логарифмы");
    assert.equal(items.find((item) => item.id === "c")?.label, "Подготовка к контрольной · Логарифмы");
    const english = toDeadlineItems([homework({ id: "x", orderInTopic: 3 })], "en");
    assert.equal(english[0]?.label, "Homework 3 · Логарифмы");
  });

  const now = Date.parse("2026-11-16T09:00:00.000Z");

  it("takes the four to hand in next; the overdue one stands after them, a done one never appears", () => {
    assert.deepEqual(
      selectUpcoming(items, now).map((item) => item.id),
      ["a", "b", "c", "d"],
    );
    assert.deepEqual(
      selectUpcoming(items, now, 10).map((item) => item.id),
      ["a", "b", "c", "d", "e", "late"],
    );
    // A deadline exactly now is still ahead; a minute later the homework is overdue and moves down.
    const edge = Date.parse("2026-11-18T17:00:00.000Z");
    assert.equal(selectUpcoming(items, edge)[0]?.id, "a");
    assert.equal(selectUpcoming(items, edge + 60_000)[0]?.id, "b");
  });

  // The server sends them in the order they were set; the list of homeworks puts the newer first, and so does the overview.
  it("of two with one deadline the newer stands first", () => {
    const same = toDeadlineItems([homework({ id: "older", deadlineAt: "2026-11-18T17:00:00.000Z" }), homework({ id: "newer", deadlineAt: "2026-11-18T17:00:00.000Z" })], "ru");
    assert.deepEqual(selectUpcoming(same, now).map((item) => item.id), ["newer", "older"]);
  });

  it("«Все ДЗ»: only when not every one fits, with the overdue ones of the whole list", () => {
    assert.deepEqual(moreHomeworks(items, now), { overdue: 1 });
    assert.deepEqual(moreHomeworks(items, Date.parse("2026-11-22T00:00:00.000Z")), { overdue: 3 });
    assert.equal(moreHomeworks(items, now, 6), null);
    assert.equal(moreHomeworks([], now), null);
    assert.deepEqual(moreHomeworks(items.filter((item) => item.id !== "late"), now), { overdue: 0 });
  });
});

describe("server clock", () => {
  it("corrects the device clock by the server's", () => {
    const received = 1_000_000;
    // The device is 5 minutes behind the server.
    const serverNow = new Date(received + 300_000).toISOString();
    assert.equal(correctedNow(serverNow, received, received + 60_000), received + 360_000);
    assert.equal(correctedNow(null, received, 42), 42);
    assert.equal(correctedNow("garbage", received, 42), 42);
    assert.equal(correctedNow(serverNow, 0, 42), 42);
  });
});

describe("homework row of a calendar day", () => {
  const [late, done] = toDeadlineItems(
    [
      homework({ id: "late", deadlineAt: "2026-11-20T20:59:00.000Z", solvedCount: 3 }),
      homework({ id: "done", deadlineAt: "2026-11-21T20:59:00.000Z", solvedCount: 8 }),
    ],
    "ru",
  );

  it("turns an unfinished homework red at the instant its deadline passes; a done one never", () => {
    assert.ok(late && done);
    assert.equal(markToneOf(late, Date.parse("2026-11-20T20:58:00.000Z")), "due");
    assert.equal(markToneOf(late, Date.parse("2026-11-20T21:00:00.000Z")), "late");
    assert.equal(markToneOf(done, Date.parse("2026-12-20T00:00:00.000Z")), "done");
  });
});

describe("streak block (S1)", () => {
  function streak(patch: Partial<StudentStreak>): StudentStreak {
    return {
      currentStreak: 0,
      bestStreak: 0,
      solvedToday: 0,
      solvedThisWeek: 0,
      mistakesThisWeek: 0,
      activeDaysThisWeek: 0,
      dailyActivity: [
        { date: "2026-11-10", dayLabel: "x", count: 0 },
        { date: "2026-11-11", dayLabel: "x", count: 1 },
        { date: "2026-11-12", dayLabel: "x", count: 1 },
        { date: "2026-11-13", dayLabel: "x", count: 0 },
        { date: "2026-11-14", dayLabel: "x", count: 2 },
        { date: "2026-11-15", dayLabel: "x", count: 1 },
        { date: "2026-11-16", dayLabel: "x", count: 0 },
      ],
      ...patch,
    };
  }

  it("writes the texts of a running streak", () => {
    const texts = streakTexts(streak({ currentStreak: 3, solvedToday: 2, solvedThisWeek: 5 }), ru.student.weekly, "ru");
    assert.equal(texts.headline, "3\u00a0дня подряд");
    assert.equal(texts.solvedToday, "Сегодня сделано 2\u00a0номера");
    assert.equal(texts.goalTitle, "Цель — 10\u00a0дней подряд");
    assert.equal(texts.goalHint, "Тогда огонёк сменит цвет");
    assert.equal(texts.weekSummary, "За 7 дней решено 5");
  });

  it("writes the texts of an empty streak, in English too", () => {
    const empty = streakTexts(streak({}), ru.student.weekly, "ru");
    assert.equal(empty.headline, "Зажги первый день");
    assert.equal(empty.solvedToday, "Сегодня пока ни одного номера");
    assert.equal(empty.goalTitle, "Цель — 10\u00a0дней подряд");
    assert.equal(empty.weekSummary, "За 7 дней ни одного номера");
    const english = streakTexts(streak({ currentStreak: 1, solvedToday: 1, solvedThisWeek: 1 }), en.student.weekly, "en");
    assert.equal(english.headline, "1 day in a row");
    assert.equal(english.solvedToday, "1\u00a0problem done today");
    assert.equal(english.goalTitle, "Goal: 10 days in a row");
  });

  it("has no next goal at the top colour", () => {
    const top = streakTexts(streak({ currentStreak: 1000 }), ru.student.weekly, "ru");
    assert.equal(top.goalTitle, "Максимальный цвет");
    assert.equal(top.goalHint, null);
  });

  it("derives the weekday labels from the dates and marks the last cell as today", () => {
    const cells = weekCells(streak({}), ru.student.weekdaysShort, ru.student.weekly);
    assert.deepEqual(cells.map((cell) => cell.label), ["Вт", "Ср", "Чт", "Пт", "Сб", "Вс", "Пн"]);
    assert.deepEqual(cells.map((cell) => cell.active), [false, true, true, false, true, true, false]);
    assert.deepEqual(cells.map((cell) => cell.isToday), [false, false, false, false, false, false, true]);
    assert.equal(cells[4]?.accessibilityLabel, "Сб: закрыто номеров — 2");
    assert.equal(cells[6]?.accessibilityLabel, "Пн: нет закрытых номеров");
    assert.equal(weekCells(streak({}), en.student.weekdaysShort, en.student.weekly)[0]?.label, "Tue");
  });
});

describe("personal note (S3)", () => {
  it("is dirty only when the trimmed draft differs from the saved value", () => {
    assert.equal(isNoteDirty("  спросить про корень ", "спросить про корень"), false);
    assert.equal(isNoteDirty("", "   "), false);
    assert.equal(isNoteDirty("", "спросить"), true);
    assert.equal(isNoteDirty("спросить!", "спросить"), true);
  });

  // Софья, 26.12.2026: after a return nothing said whether the question had arrived.
  it("a text the server has is saved on every visit, an empty field is not", () => {
    assert.equal(isSavedNote("почему минус?", "почему минус?"), true);
    assert.equal(isSavedNote(" почему минус? ", "почему минус?"), true);
    assert.equal(isSavedNote("почему минус", "почему минус?"), false);
    assert.equal(isSavedNote("", ""), false);
  });

  it("normalises a draft like the server: trim, then cut to 240", () => {
    assert.equal(normalizeNoteDraft("  abc  "), "abc");
    assert.equal(normalizeNoteDraft(` ${"я".repeat(300)} `).length, NOTE_MAX_LENGTH);
    assert.equal(normalizeNoteDraft("   "), "");
  });

  it("starts the field with a draft that still waits for a connection", () => {
    assert.equal(initialNoteText("с сервера", null), "с сервера");
    assert.equal(initialNoteText("с сервера", undefined), "с сервера");
    assert.equal(initialNoteText("с сервера", "черновик"), "черновик");
    // A queued clearing is a draft too.
    assert.equal(initialNoteText("с сервера", ""), "");
  });

  it("shows one status at a time: saving, then queued, then the saved flash", () => {
    assert.equal(noteStatus({ saving: true, queued: true, savedFlash: true }), "saving");
    assert.equal(noteStatus({ saving: false, queued: true, savedFlash: true }), "queued");
    assert.equal(noteStatus({ saving: false, queued: false, savedFlash: true }), "saved");
    assert.equal(noteStatus({ saving: false, queued: false, savedFlash: false }), null);
  });

  it("a waiting draft on an online device is «retrying», not «will save when online»", () => {
    assert.equal(noteStatus({ saving: false, queued: true, savedFlash: false, online: true }), "retrying");
    assert.equal(noteStatus({ saving: false, queued: true, savedFlash: false, online: false }), "queued");
    assert.equal(noteStatus({ saving: true, queued: true, savedFlash: false, online: true }), "saving");
    assert.equal(noteStatus({ saving: false, queued: false, savedFlash: true, online: true }), "saved");
  });

  describe("a note that changed on the server under an open editor", () => {
    const idle = { saved: "", draft: "", writing: false, typing: false };

    it("replaces the text of an untouched field (a stale cached render followed by the refetch)", () => {
      assert.deepEqual(adoptServerNote(idle, "Заметка перед уходом"), { saved: "Заметка перед уходом", draft: "Заметка перед уходом" });
      // A note removed elsewhere empties an untouched field too.
      assert.deepEqual(adoptServerNote({ ...idle, saved: "старая", draft: "старая" }, ""), { saved: "", draft: "" });
    });

    it("keeps what the student has typed and only moves the baseline", () => {
      assert.deepEqual(adoptServerNote({ ...idle, draft: "пишу" }, "с сервера"), { saved: "с сервера", draft: "пишу" });
      // A typing pause that is still running counts as typed text, even when the draft equals the baseline again.
      assert.deepEqual(adoptServerNote({ ...idle, saved: "а", draft: "а", typing: true }, "б"), { saved: "б", draft: "а" });
    });

    it("ignores its own save coming back, so the field is never rewritten while typing", () => {
      // Saved "abc" (trimmed by the server); the field still holds the trailing space.
      assert.equal(adoptServerNote({ ...idle, saved: "abc", draft: "abc " }, "abc"), null);
      assert.equal(adoptServerNote({ ...idle, saved: "abc", draft: "abc" }, " abc "), null);
    });

    it("ignores the news while a write of this editor is in flight or queued", () => {
      assert.equal(adoptServerNote({ ...idle, draft: "новая", writing: true }, "с сервера"), null);
    });
  });
});
