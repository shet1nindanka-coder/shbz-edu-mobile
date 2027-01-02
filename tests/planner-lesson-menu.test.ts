// The one lesson menu (99 §6.3): its rows, their order and the cause of every grey one; the same rows out of the three answers of the
// server; the place of the board's own rows; the questions of «Отказаться вести» (99 R10) and of the deletion; whom the school writes to.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { DerivedLessonStatus, LessonBoardModel, LessonListItem, LessonManageAccess, ScheduleLessonDto } from "@/api/types";
import { getDictionary } from "@/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import {
  deleteQuestion,
  leaveQuestion,
  lessonMenuRows,
  menuLessonOfBoard,
  menuLessonOfListItem,
  menuLessonOfSchedule,
  withBoardRows,
  type LessonMenuRow,
} from "@/screens/planner/shared/lesson-menu";
import { toldLine } from "@/screens/planner/shared/told";

const ru = getDictionary("ru");
const en = getDictionary("en");
const own = getMobileDictionary("ru").planner;
const KEPT = "2026-12-17T15:00:00.000Z";
const STATUSES: readonly DerivedLessonStatus[] = ["PLANNED", "ACTIVE", "FINISHED"];

const PRIMARY: LessonManageAccess = { canDelete: true, leave: null, primaryName: "Анна Петрова", hasNumbers: true };
/** The lesson of these tests begins at 18:00 Moscow time, and it is the morning of that day. */
const START = "2026-12-18T15:00:00.000Z";
const NOW = Date.parse("2026-12-18T07:00:00.000Z");

type Patch = { status?: DerivedLessonStatus; startsAt?: string | null; boardPdfUntil?: string | null; manage?: Partial<LessonManageAccess> };
function rowsOf(patch: Patch = {}, waits?: Parameters<typeof lessonMenuRows>[4], now = NOW, [texts, mobile]: readonly [typeof ru, typeof own] = [ru, own]): LessonMenuRow[] {
  const { status = "PLANNED", startsAt = START, boardPdfUntil = null } = patch;
  return lessonMenuRows({ status, startsAt, boardPdfUntil, manage: { ...PRIMARY, ...patch.manage } }, texts, mobile, now, waits);
}
/** What the eye reads in a row: the label, or the cause in its place; a cause under the label after « / ». */
const read = (rows: readonly LessonMenuRow[]): string[] =>
  rows.map((row) => (row.disabled ? `[${row.disabledLabel ?? row.label}${row.reason ? ` / ${row.reason}` : ""}]` : row.label));

describe("lessonMenuRows", () => {
  it("an individual lesson of the primary leader: documents, «Перенести», then the deletion — nothing to step down from", () => {
    assert.deepEqual(rowsOf().map((row) => row.key), ["handout", "answers", "board-pdf", "move", "delete"]);
    assert.deepEqual(read(rowsOf()), ["Задания (PDF)", "Ответы (PDF)", "[PDF доски появится после занятия]", "Перенести", "Удалить занятие"]);
    assert.deepEqual(rowsOf().map((row) => row.icon), ["fileDown", "fileDown", "fileDown", "calendar", "trash"]);
    // The hairline of the sheet is drawn before the first red row.
    assert.deepEqual(rowsOf().filter((row) => row.tone === "danger").map((row) => row.key), ["delete"]);
  });

  it("an open lesson: «Отказаться вести» stands before the deletion, for the primary leader too", () => {
    const rows = rowsOf({ manage: { leave: "can" } });
    assert.deepEqual(rows.map((row) => row.key), ["handout", "answers", "board-pdf", "move", "leave", "delete"]);
    assert.equal(rows[4]?.label, "Отказаться вести");
    assert.equal(rows[4]?.disabled, undefined);
    assert.equal(rows[4]?.tone, undefined);
  });

  it("«Перенести» goes by the clock, as the server does: until the minute the lesson begins, its open door of five minutes included", () => {
    const moveAt = (now: number, patch: Patch = {}) => read(rowsOf(patch, undefined, now))[3];
    const begins = Date.parse(START);
    // Five minutes before the start the lesson is open for its students, and the server still moves it.
    assert.equal(moveAt(begins - 60_000, { status: "ACTIVE" }), "Перенести");
    // The answer may be old: its status says «ahead», the clock says it is on.
    assert.equal(moveAt(begins, { status: "PLANNED" }), "[Перенести можно до начала]");
    assert.equal(moveAt(begins + 60_000, { status: "ACTIVE" }), "[Перенести можно до начала]");
    assert.equal(moveAt(begins - 60_000, { status: "FINISHED" }), "[Перенести можно до начала]");
    // Without a time there is nothing to move: the button beside «⋯» sets one.
    assert.equal(moveAt(NOW, { startsAt: null }), "[Перенести / Время не назначено]");
    assert.equal(moveAt(NOW, { startsAt: null, status: "FINISHED" }), "[Перенести можно до начала]");
    // Whoever leads it moves it, and who may not delete it too.
    assert.equal(moveAt(NOW, { manage: { canDelete: false, leave: "can" } }), "Перенести");
  });

  it("every grey row names its cause, in place of the label when the cause names the action", () => {
    assert.deepEqual(read(rowsOf({ status: "ACTIVE", manage: { canDelete: false, leave: "late", hasNumbers: false } }, undefined, Date.parse(START))), [
      "[Задания (PDF) / Пока в наборе нет номеров]",
      "[Ответы (PDF) / Пока в наборе нет номеров]",
      "[PDF доски появится после занятия]",
      "[Перенести можно до начала]",
      "[Отказаться можно до начала]",
      "[Удалить может только Анна Петрова]",
    ]);
    assert.equal(read(rowsOf({ status: "FINISHED" }))[2], "[PDF доски нет]");
    assert.equal(read(rowsOf({ status: "FINISHED", boardPdfUntil: KEPT }))[2], "PDF доски");
    assert.equal(read(rowsOf({ manage: { canDelete: false, primaryName: null } })).at(-1), "[Удалить может только основной ведущий]");
  });

  it("the number of rows is set by the kind of the lesson and the role, never by the status", () => {
    for (const leave of [null, "can", "late"] as const) {
      for (const canDelete of [true, false]) {
        for (const hasNumbers of [true, false]) {
          const keys = STATUSES.flatMap((status) =>
            [null, START].flatMap((startsAt) => [null, KEPT].map((boardPdfUntil) => rowsOf({ status, startsAt, boardPdfUntil, manage: { leave, canDelete, hasNumbers } }).map((row) => row.key).join())),
          );
          assert.equal(new Set(keys).size, 1);
          assert.equal(keys[0]?.split(",").length, leave === null ? 5 : 6);
        }
      }
    }
  });

  it("a cool-down greys only its own rows and says when; a lasting cause comes first", () => {
    const waits = { handout: "через 12 с", move: "через 20 с", leave: "через 30 с", remove: "через 40 с" };
    assert.deepEqual(read(rowsOf({ boardPdfUntil: KEPT, manage: { leave: "can" } }, waits)), [
      "[Задания (PDF) / через 12 с]",
      "[Ответы (PDF) / через 12 с]",
      "PDF доски",
      "[Перенести / через 20 с]",
      "[Отказаться вести / через 30 с]",
      "[Удалить занятие / через 40 с]",
    ]);
    assert.deepEqual(read(rowsOf({ manage: { leave: "late", canDelete: false, hasNumbers: false } }, waits)).slice(0, 1), ["[Задания (PDF) / Пока в наборе нет номеров]"]);
    assert.deepEqual(read(rowsOf({ status: "FINISHED", manage: { leave: "late", canDelete: false } }, waits)).slice(3), ["[Перенести можно до начала]", "[Отказаться можно до начала]", "[Удалить может только Анна Петрова]"]);
    assert.equal(read(rowsOf({ startsAt: null }, waits))[3], "[Перенести / Время не назначено]");
  });

  it("the causes are short in both languages: one line of a sheet", () => {
    for (const [dict, mobile] of [[ru, own], [en, getMobileDictionary("en").planner]] as const) {
      const { board, card } = { board: dict.planner.lessonBoard, card: dict.schedule.card };
      for (const text of [board.pdfNoNumbers, card.boardPdfNone, card.boardPdfLater, mobile.lessonMenu.moveLate, mobile.lessonMenu.stopLeadingLate, mobile.lessonBoard.homeworkLater, board.manage.deleteOnlyPrimaryNoName]) {
        assert.ok(text.length <= 42, `${text} (${text.length})`);
      }
    }
  });
});

describe("the same lesson out of the list, the schedule and the board", () => {
  const manage: LessonManageAccess = { canDelete: false, leave: "can", primaryName: "Анна Петрова", hasNumbers: true };
  const naming = { title: "Открытое занятие · Логарифмы, пт, 18 дек., 18:30", autoTitle: true, nameNearTime: "Открытое занятие · Логарифмы" };
  const common = { id: "les", ...naming, durationMinutes: 60, isOpen: true, hasTeacher: true, boardPdfUntil: null, manage, status: "PLANNED" as const, startsAt: "2026-12-18T15:30:00.000Z" };
  const leaders = [{ id: "usr_anna", name: "Анна Петрова" }, { id: "usr_igor", name: "Игорь Волков" }];
  const list: LessonListItem = { ...common, createdAt: "2026-12-01T09:00:00.000Z", soloStudentName: null, leaders, participantsCount: 2, readyCount: 2, failedCount: 0, pendingCount: 0 };
  const schedule: ScheduleLessonDto = {
    ...common,
    openForWork: false,
    teacherNames: leaders.map((leader) => leader.name),
    capacity: 10,
    taken: 2,
    signup: null,
    enrolled: false,
    lead: "release",
    canOpenBoard: true,
    otherTeacherNames: ["Анна Петрова"],
    studentNames: [],
    topicTitles: [],
    callSeatsShort: false,
  };
  const participant = (id: string, items: number) => ({ id, studentName: id, items: Array.from({ length: items }, (_, index) => ({ id: `${id}-${index}` })) });
  const board = { ...common, createdAt: list.createdAt, leaders, participants: [participant("Илья", 1), participant("Софья", 0)] } as unknown as LessonBoardModel;

  it("shows the same rows and asks the same question", () => {
    const [fromList, fromSchedule, fromBoard] = [menuLessonOfListItem(list, "usr_igor"), menuLessonOfSchedule(schedule)!, menuLessonOfBoard(board, "usr_igor")];
    for (const other of [fromSchedule, fromBoard]) {
      assert.deepEqual(lessonMenuRows(other, ru, own, NOW), lessonMenuRows(fromList, ru, own, NOW));
      assert.equal(other.durationMinutes, 60);
      assert.equal(leaveQuestion(other, "завтра, 18:30", ru.schedule.card), leaveQuestion(fromList, "завтра, 18:30", ru.schedule.card));
      assert.deepEqual([other.id, other.title, other.date], [fromList.id, fromList.title, fromList.date]);
    }
  });

  it("the page of a lesson knows who its only student is, the lists know nothing of it: they ask when the time is picked", () => {
    assert.equal(menuLessonOfListItem({ ...list, isOpen: false, soloStudentName: "Илья Смирнов", participantsCount: 1 }, "usr_igor").student, undefined);
    assert.equal(menuLessonOfSchedule(schedule)?.student, undefined);
    assert.equal(menuLessonOfBoard(board, "usr_igor").student, null);
    const alone = { ...board, participants: [{ ...board.participants[0], studentId: "usr_ilya" }] } as unknown as LessonBoardModel;
    assert.deepEqual(menuLessonOfBoard(alone, "usr_igor").student, { id: "usr_ilya", name: "Илья" });
  });

  it("a lesson without a time is dated by the day it was made", () => {
    assert.equal(menuLessonOfListItem({ ...list, startsAt: null }, "usr_igor").date, list.createdAt);
  });

  it("the only student names the file; a lesson led by others has no menu in the schedule", () => {
    assert.deepEqual(menuLessonOfListItem({ ...list, isOpen: false, soloStudentName: "Илья Смирнов" }, "usr_igor").studentNames, ["Илья Смирнов"]);
    assert.equal(menuLessonOfSchedule({ ...schedule, manage: null, canOpenBoard: false }), null);
  });

  it("once its page is read, the menu of an open lesson in the schedule knows who has signed up", () => {
    assert.deepEqual(menuLessonOfSchedule(schedule)?.studentNames, []);
    const named = menuLessonOfSchedule(schedule, ["Софья Орлова"]);
    assert.deepEqual([named?.studentNames, named?.taken], [["Софья Орлова"], 1]);
  });

  it("a number added on the board opens the documents before the board is read again", () => {
    const empty = { ...board, manage: { ...manage, hasNumbers: false } };
    assert.equal(lessonMenuRows(menuLessonOfBoard(empty, "usr_igor"), ru, own, NOW)[0]?.disabled, undefined);
    const cleared = { ...board, participants: board.participants.map((row) => ({ ...row, items: [] })) };
    assert.equal(lessonMenuRows(menuLessonOfBoard(cleared, "usr_igor"), ru, own, NOW)[0]?.reason, "Пока в наборе нет номеров");
  });
});

describe("withBoardRows", () => {
  const boardRows = { homework: { key: "homework" }, leaders: { key: "leaders" } };
  const keys = (rows: readonly { key: string }[]) => rows.map((row) => row.key);

  it("puts the board's own rows on both sides of «Перенести»: the homework before it, the leaders after it", () => {
    assert.deepEqual(keys(withBoardRows<{ key: string }>(rowsOf({ manage: { leave: "can" } }), boardRows, false)), ["handout", "answers", "board-pdf", "homework", "move", "leaders", "leave", "delete"]);
    assert.deepEqual(keys(withBoardRows<{ key: string }>(rowsOf(), boardRows, false)), ["handout", "answers", "board-pdf", "homework", "move", "leaders", "delete"]);
    assert.deepEqual(keys(withBoardRows<{ key: string }>(rowsOf(), { ...boardRows, homework: null }, false)), ["handout", "answers", "board-pdf", "move", "leaders", "delete"]);
  });

  it("does not repeat the handout while it is the button of the page", () => {
    assert.deepEqual(keys(withBoardRows<{ key: string }>(rowsOf(), { homework: null, leaders: null }, true)), ["answers", "board-pdf", "move", "delete"]);
  });
});

describe("leaveQuestion", () => {
  const ask = (taken: number, otherLeaders: boolean) => leaveQuestion({ nameNearTime: "Разбор олимпиады", taken, otherLeaders }, "завтра, 18:30", ru.schedule.card);

  it("names the lesson, who has signed up and whether it is left without a teacher", () => {
    assert.equal(ask(3, true), "«Разбор олимпиады», завтра, 18:30. Вы перестанете его вести. Записались: 3.");
    assert.equal(ask(0, true), "«Разбор олимпиады», завтра, 18:30. Вы перестанете его вести.");
    assert.equal(ask(1, false), "«Разбор олимпиады», завтра, 18:30. Вы перестанете его вести. Записались: 1. Других ведущих нет — занятие останется без учителя.");
  });
});

describe("deleteQuestion", () => {
  const START = "2026-12-28T15:00:00.000Z";
  const BEFORE = Date.parse("2026-12-26T13:30:00.000Z");
  const AFTER = Date.parse("2026-12-28T15:20:00.000Z");
  const lesson = { nameNearTime: "Математика", startsAt: START as string | null, status: "PLANNED" as DerivedLessonStatus, studentNames: [] as readonly string[], taken: 0, manage: { ...PRIMARY, hasNumbers: false } };
  const ask = (patch: Partial<typeof lesson> = {}, now = BEFORE, when = "пн, 28 декабря, 18:00") =>
    deleteQuestion({ ...lesson, ...patch }, when, now, { own, card: ru.schedule.card, locale: "ru" });

  it("names the lesson, its day and whom the school writes to: by name when they are known and few", () => {
    assert.equal(ask({ taken: 3 }), "«Математика», пн, 28 декабря, 18:00. 3 ученика получат уведомление. Вернуть нельзя.");
    assert.equal(ask({ taken: 1, studentNames: ["Вера Гришина"] }), "«Математика», пн, 28 декабря, 18:00. Вера Гришина получит уведомление. Вернуть нельзя.");
    assert.equal(ask({ taken: 2, studentNames: ["Артём Кузнецов", "Кирилл Зайцев"] }), "«Математика», пн, 28 декабря, 18:00. Артём Кузнецов, Кирилл Зайцев получат уведомление. Вернуть нельзя.");
    const four = ["Аня", "Боря", "Вера", "Глеб"];
    assert.equal(ask({ taken: 4, studentNames: four }), "«Математика», пн, 28 декабря, 18:00. 4 ученика получат уведомление. Вернуть нельзя.");
  });

  it("says nothing that is not true of this lesson: no students, no numbers — neither sentence", () => {
    assert.equal(ask(), "«Математика», пн, 28 декабря, 18:00. Вернуть нельзя.");
    assert.equal(ask({ manage: PRIMARY }), "«Математика», пн, 28 декабря, 18:00. Набор номеров удалится. Вернуть нельзя.");
  });

  it("once it has begun, or without a time, nobody is written to: whose lesson it is, and the marks stay", () => {
    const vera = { taken: 1, studentNames: ["Вера Гришина"], manage: PRIMARY };
    // Open for work five minutes before the start: the school still writes.
    assert.match(ask({ ...vera, status: "ACTIVE" }), /Вера Гришина получит уведомление\. Набор номеров удалится\. /);
    assert.equal(ask({ ...vera, status: "ACTIVE" }, AFTER), "«Математика», пн, 28 декабря, 18:00. Ученик: Вера Гришина. Набор номеров удалится, отметки останутся. Вернуть нельзя.");
    assert.match(ask({ taken: 2, studentNames: ["Артём", "Кирилл"], status: "FINISHED" }), /Ученики: Артём, Кирилл\. Вернуть/);
    assert.match(ask({ taken: 3, status: "FINISHED" }), /Записались: 3\. Вернуть/);
    assert.equal(ask({ taken: 1, studentNames: ["Вера Гришина"], startsAt: null }, BEFORE, "время не назначено"), "«Математика», время не назначено. Ученик: Вера Гришина. Вернуть нельзя.");
  });

  it("speaks English too", () => {
    const english = { own: getMobileDictionary("en").planner, card: en.schedule.card, locale: "en" } as const;
    assert.equal(
      deleteQuestion({ ...lesson, taken: 1, manage: PRIMARY }, "Mon, 28 December, 18:00", BEFORE, english),
      "“Математика”, Mon, 28 December, 18:00. 1 student will be notified. The set of problems will be deleted. This cannot be undone.",
    );
  });
});

describe("toldLine", () => {
  it("names up to three, counts the rest, and is silent about nobody", () => {
    const line = (names: string[], count = names.length, most?: number) => toldLine({ names, count }, own.told, "ru", most);
    assert.equal(line([]), null);
    assert.equal(line(["Кирилл Зайцев"]), "Кирилл Зайцев получит уведомление");
    assert.equal(line(["Аня", "Боря"]), "Аня, Боря получат уведомление");
    assert.equal(line(["Аня", "Боря"], 2, 1), "2 ученика получат уведомление");
    assert.equal(line([], 5), "5 учеников получат уведомление");
  });
});
