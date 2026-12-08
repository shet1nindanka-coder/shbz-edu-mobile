// Ported from the site (tests/lesson-class-overview.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildClassOverview,
  classOverviewLegend,
  formatLessonTopics,
  formatJoinedClock,
  lessonCardHeadingId,
  lessonTopics,
  overviewSegment,
  showClassOverview,
  type ClassOverviewParticipant
} from "@/domain/lesson-class-overview";
import { fixedOffsetZone } from "@/domain/time-zone";

// Пояс пользователя в этих проверках — московский: даты ниже подобраны под него.
const MSK = fixedOffsetZone(180);

const MINUTE = 60_000;
// Урок начался в 12:00 по Москве; «сейчас» — 23-я минута.
const START = Date.parse("2026-11-13T12:00:00+03:00");
const NOW = START + 23 * MINUTE;
const at = (minute: number) => new Date(START + minute * MINUTE).toISOString();
const LIVE = { live: true, lessonStartedAt: START, warnMinutes: 8, alertMinutes: 15, now: NOW };
const FINISHED = { ...LIVE, live: false };

type Item = ClassOverviewParticipant["items"][number];

// Сдача по умолчанию уже проверена (DONE): без итога это «не распознано» — ждёт отметки учителя.
const item = (result: string | null, submittedMinute: number | null = null, isExtra = false, status = "DONE"): Item => ({
  isExtra,
  result,
  submission: submittedMinute === null ? null : { submittedAt: at(submittedMinute), status }
});

function student(id: string, joinedMinute: number | null, items: Item[]): ClassOverviewParticipant {
  return { id, studentName: `Ученик ${id}`, joinedAt: joinedMinute === null ? null : at(joinedMinute), items };
}

// Тест-группа 8А на 23-й минуте: Артём сдал три номера и всё отмечено, у Полины одна сдача ждёт отметки,
// Кирилл в классе с 1-й минуты и ничего не сдал.
const artem = student("artem", 0, [
  item("SOLVED", 6),
  item("SOLVED", 12),
  item("PARTIAL", 19),
  item(null),
  item(null),
  item(null),
  item(null, null, true)
]);
const polina = student("polina", 3, [item("SOLVED", 8), item(null, 21), item(null), item(null), item(null), item(null), item(null, null, true)]);
const kirill = student("kirill", 1, [item(null), item(null), item(null), item(null), item(null), item(null), item(null, null, true)]);

test("showClassOverview: только групповой урок, который идёт или прошёл", () => {
  assert.equal(showClassOverview("ACTIVE", 3), true);
  assert.equal(showClassOverview("FINISHED", 2), true);
  assert.equal(showClassOverview("ACTIVE", 1), false);
  assert.equal(showClassOverview("FINISHED", 1), false);
  assert.equal(showClassOverview("PLANNED", 3), false);
  assert.equal(showClassOverview("ACTIVE", 0), false);
});

test("lessonCardHeadingId: стабильный id заголовка карточки ученика", () => {
  assert.equal(lessonCardHeadingId("rdp_42"), "lesson-card-rdp_42");
});

test("overviewSegment: итог важнее сдачи, сданное без итога — контур, несданное — пусто", () => {
  assert.equal(overviewSegment(item("SOLVED")), "SOLVED");
  assert.equal(overviewSegment(item("PARTIAL", 3)), "PARTIAL");
  assert.equal(overviewSegment(item("NOT_SOLVED", 3)), "NOT_SOLVED");
  assert.equal(overviewSegment(item("SKIPPED")), "SKIPPED");
  assert.equal(overviewSegment(item(null, 3)), "awaiting");
  assert.equal(overviewSegment(item(null)), "empty");
});

test("overviewSegment: сдача на проверке ИИ — «на проверке», после сбоя проверки — снова ждёт отметки", () => {
  assert.equal(overviewSegment(item(null, 3, false, "PENDING")), "checking");
  assert.equal(overviewSegment(item(null, 3, false, "CHECKING")), "checking");
  assert.equal(overviewSegment(item(null, 3, false, "FAILED")), "awaiting");
  // Учитель отметил раньше, чем пришёл вердикт: итог важнее.
  assert.equal(overviewSegment(item("SOLVED", 3, false, "CHECKING")), "SOLVED");
});

test("buildClassOverview: сдача на проверке не «ждёт отметки» и не поднимает ученика", () => {
  // Артём сдал номер минуту назад, идёт проверка; у Полины «не распознано» ждёт отметки.
  const checkingArtem = student("artem", 0, [item("SOLVED", 6), item(null, 22, false, "CHECKING"), item(null)]);
  const waitingPolina = student("polina", 0, [item(null, 21), item(null)]);
  const quiet = student("quiet", 0, [item("SOLVED", 20), item(null)]);
  const overview = buildClassOverview([checkingArtem, quiet, waitingPolina], LIVE);

  assert.equal(overview.awaiting, 1);
  assert.equal(overview.marked, 2);
  assert.deepEqual(
    overview.rows.map((row) => [row.id, row.signal]),
    [
      ["polina", { kind: "awaiting", count: 1 }],
      ["artem", { kind: "checking", count: 1 }],
      ["quiet", { kind: "submittedMarked" }]
    ]
  );
  assert.deepEqual(overview.rows[1].main, ["SOLVED", "checking", "empty"]);
  assert.equal(overview.rows[1].submitted, 2);
  assert.equal(overview.rows[1].marked, 1);
});

test("buildClassOverview: простой и ждущая отметки сдача важнее проверки", () => {
  // Сдача на проверке с 12-й минуты — простой 11 мин (предупреждение); рядом сдача ждёт отметки.
  const warn = student("warn", 0, [item(null, 12, false, "PENDING")]);
  const both = student("both", 0, [item(null, 22, false, "CHECKING"), item(null, 21)]);
  const [first, second] = buildClassOverview([warn, both], LIVE).rows;

  assert.deepEqual(first.signal, { kind: "awaiting", count: 1 });
  assert.equal(first.id, "both");
  assert.deepEqual(second.signal, { kind: "idleWarn", minutes: 11 });
});

test("buildClassOverview: 23-я минута — сводка «отмечено 4 из 21 · ждёт отметки 1»", () => {
  const overview = buildClassOverview([artem, polina, kirill], LIVE);

  assert.equal(overview.total, 21);
  assert.equal(overview.marked, 4);
  assert.equal(overview.awaiting, 1);
  assert.equal(overview.solved, 4);
});

test("buildClassOverview: порядок «к кому подойти» — простой-тревога, ждёт отметки, остальные", () => {
  const overview = buildClassOverview([artem, polina, kirill], LIVE);

  assert.deepEqual(
    overview.rows.map((row) => row.id),
    ["kirill", "polina", "artem"]
  );
  assert.deepEqual(overview.rows[0].signal, { kind: "idleAlert", minutes: 22 });
  assert.deepEqual(overview.rows[1].signal, { kind: "awaiting", count: 1 });
  assert.deepEqual(overview.rows[2].signal, { kind: "submittedMarked" });
});

test("buildClassOverview: шкала — основные и доп. отдельно, счёт сдач и отметок по ученику", () => {
  const [, polinaRow, artemRow] = buildClassOverview([artem, polina, kirill], LIVE).rows;

  assert.deepEqual(artemRow.main, ["SOLVED", "SOLVED", "PARTIAL", "empty", "empty", "empty"]);
  assert.deepEqual(artemRow.extra, ["empty"]);
  assert.equal(artemRow.submitted, 3);
  assert.equal(artemRow.marked, 3);
  assert.equal(artemRow.total, 7);
  assert.deepEqual(polinaRow.main.slice(0, 2), ["SOLVED", "awaiting"]);
  assert.equal(polinaRow.submitted, 2);
  assert.equal(polinaRow.marked, 1);
});

test("buildClassOverview: простой-предупреждение ниже «ждёт отметки», внутри сигнала — исходный порядок", () => {
  // Последняя активность на 12-й и 13-й минуте — простой 11 и 10 мин (предупреждение с 8, тревога с 15).
  const quietA = student("quietA", 0, [item("SOLVED", 12), item(null)]);
  const quietB = student("quietB", 13, [item(null), item(null)]);
  const waiting = student("waiting", 0, [item(null, 22), item(null)]);
  const busy = student("busy", 0, [item("SOLVED", 21), item(null)]);
  const overview = buildClassOverview([busy, quietA, waiting, quietB], LIVE);

  assert.deepEqual(
    overview.rows.map((row) => row.id),
    ["waiting", "quietA", "quietB", "busy"]
  );
  assert.deepEqual(overview.rows[1].signal, { kind: "idleWarn", minutes: 11 });
  assert.deepEqual(overview.rows[2].signal, { kind: "idleWarn", minutes: 10 });
});

test("buildClassOverview: простой-тревога важнее ждущей сдачи, ждущая сдача — важнее предупреждения", () => {
  const idleWithWaiting = student("a", 0, [item(null, 2), item(null)]);
  const warnWithWaiting = student("b", 0, [item(null, 12), item(null)]);
  const [first, second] = buildClassOverview([warnWithWaiting, idleWithWaiting], LIVE).rows;

  assert.deepEqual(first.signal, { kind: "idleAlert", minutes: 21 });
  assert.deepEqual(second.signal, { kind: "awaiting", count: 1 });
});

test("buildClassOverview: ещё не в классе — простой от начала урока; всё отмечено; пока без сдач", () => {
  const absent = student("absent", null, [item(null), item(null)]);
  const allMarked = student("all", 20, [item("SKIPPED"), item("NOT_SOLVED", 21)]);
  const fresh = student("fresh", 20, [item(null), item(null)]);
  const rows = buildClassOverview([fresh, allMarked, absent], LIVE).rows;

  assert.deepEqual(rows[0].signal, { kind: "idleAlert", minutes: 23 });
  assert.deepEqual(rows[1].signal, { kind: "noSubmissions" });
  assert.deepEqual(rows[2].signal, { kind: "allMarked" });
});

test("buildClassOverview: без времени начала простоя нет", () => {
  const rows = buildClassOverview([kirill, artem], { ...LIVE, lessonStartedAt: null }).rows;

  assert.deepEqual(
    rows.map((row) => row.signal),
    [{ kind: "noSubmissions" }, { kind: "submittedMarked" }]
  );
});

test("buildClassOverview: итоги класса — «решили» = решил + с ошибками, без простоя", () => {
  const a = student("a", 0, [item("SOLVED", 3), item("SOLVED", 9), item("PARTIAL", 15), item("SKIPPED"), item("SOLVED", 30, true)]);
  const b = student("b", 0, [item("NOT_SOLVED", 5), item("SKIPPED"), item("PARTIAL", 40)]);
  const c = student("c", null, []);
  const overview = buildClassOverview([a, b, c], { ...FINISHED, now: START + 300 * MINUTE });

  assert.equal(overview.total, 8);
  assert.equal(overview.marked, 8);
  assert.equal(overview.awaiting, 0);
  assert.equal(overview.solved, 5);
  assert.deepEqual(
    overview.rows.map((row) => row.signal),
    [{ kind: "solved", solved: 4, total: 5 }, { kind: "solved", solved: 1, total: 3 }, null]
  );
});

test("buildClassOverview: в итогах сдача без отметки поднимает ученика наверх", () => {
  const done = student("done", 0, [item("SOLVED", 3)]);
  const pending = student("pending", 0, [item("SOLVED", 3), item(null, 88)]);
  const rows = buildClassOverview([done, pending], FINISHED).rows;

  assert.deepEqual(
    rows.map((row) => [row.id, row.signal]),
    [
      ["pending", { kind: "awaiting", count: 1 }],
      ["done", { kind: "solved", solved: 1, total: 1 }]
    ]
  );
});

test("buildClassOverview: в итогах сдача на проверке — не «ждёт отметки», ученик на своём месте", () => {
  const done = student("done", 0, [item("SOLVED", 3)]);
  const checking = student("checking", 0, [item("SOLVED", 3), item(null, 89, false, "CHECKING")]);
  const overview = buildClassOverview([done, checking], FINISHED);

  assert.equal(overview.awaiting, 0);
  assert.deepEqual(
    overview.rows.map((row) => [row.id, row.signal]),
    [
      ["done", { kind: "solved", solved: 1, total: 1 }],
      ["checking", { kind: "solved", solved: 1, total: 2 }]
    ]
  );
});

test("classOverviewLegend: у идущего урока все шесть, в итогах — только встречающиеся «ждёт» и «не сдано»", () => {
  const live = buildClassOverview([artem, polina], LIVE).rows;
  const finished = buildClassOverview([student("a", 0, [item("SOLVED", 3), item("SKIPPED")])], FINISHED).rows;
  const finishedOpen = buildClassOverview([student("a", 0, [item("SOLVED", 3), item(null)])], FINISHED).rows;

  assert.deepEqual(classOverviewLegend(true, live), ["SOLVED", "PARTIAL", "NOT_SOLVED", "SKIPPED", "awaiting", "empty"]);
  assert.deepEqual(classOverviewLegend(false, finished), ["SOLVED", "PARTIAL", "NOT_SOLVED", "SKIPPED"]);
  assert.deepEqual(classOverviewLegend(false, finishedOpen), ["SOLVED", "PARTIAL", "NOT_SOLVED", "SKIPPED", "empty"]);
});

test("classOverviewLegend: «на проверке» — только когда такие сдачи есть, перед «не сдано»", () => {
  const checking = student("c", 0, [item("SOLVED", 3), item(null, 22, false, "PENDING"), item(null)]);
  const live = buildClassOverview([checking, polina], LIVE).rows;
  const finished = buildClassOverview([checking], FINISHED).rows;

  assert.deepEqual(classOverviewLegend(true, live), [
    "SOLVED",
    "PARTIAL",
    "NOT_SOLVED",
    "SKIPPED",
    "awaiting",
    "checking",
    "empty"
  ]);
  assert.deepEqual(classOverviewLegend(false, finished), ["SOLVED", "PARTIAL", "NOT_SOLVED", "SKIPPED", "checking", "empty"]);
});

test("classOverviewLegend: номеров нет ни у кого — шкал нет, легенды тоже; хватает одного набора", () => {
  const blank = [student("a", 0, []), student("b", null, [])];
  const oneSet = [student("a", 0, []), student("b", 0, [item(null)])];

  assert.deepEqual(classOverviewLegend(true, buildClassOverview(blank, LIVE).rows), []);
  assert.deepEqual(classOverviewLegend(false, buildClassOverview(blank, FINISHED).rows), []);
  assert.deepEqual(classOverviewLegend(true, buildClassOverview(oneSet, LIVE).rows), [
    "SOLVED",
    "PARTIAL",
    "NOT_SOLVED",
    "SKIPPED",
    "awaiting",
    "empty"
  ]);
});

test("formatJoinedClock: время по Москве в ru и en", () => {
  // 05:57 UTC — 08:57 по Москве, в какой бы зоне ни шёл тест.
  assert.equal(formatJoinedClock("2026-11-13T05:57:00.000Z", "ru", MSK), "08:57");
  assert.equal(formatJoinedClock("2026-11-13T05:57:00.000Z", "en", MSK), "08:57");
  assert.equal(formatJoinedClock("2026-11-13T21:05:00.000Z", "ru", MSK), "00:05");
});

test("lessonTopics: темы основной части по порядку набора, без повторов; без основной — доп. часть", () => {
  assert.deepEqual(
    lessonTopics([
      { isExtra: false, topicTitle: "Логарифмы" },
      { isExtra: false, topicTitle: "Неравенства" },
      { isExtra: false, topicTitle: "Логарифмы" },
      { isExtra: true, topicTitle: "Тригонометрия" }
    ]),
    ["Логарифмы", "Неравенства"]
  );
  assert.deepEqual(lessonTopics([{ isExtra: true, topicTitle: "Тригонометрия" }]), ["Тригонометрия"]);
  assert.deepEqual(lessonTopics([{ isExtra: false, topicTitle: "  " }, { isExtra: false }]), []);
  assert.deepEqual(lessonTopics([]), []);
});

test("formatLessonTopics: одна тема — как есть, несколько — первая и «и ещё N», нет — null", () => {
  assert.equal(formatLessonTopics([], "{topic} и ещё {n}"), null);
  assert.equal(formatLessonTopics(["Логарифмы"], "{topic} и ещё {n}"), "Логарифмы");
  assert.equal(formatLessonTopics(["Логарифмы", "Неравенства", "Модуль"], "{topic} и ещё {n}"), "Логарифмы и ещё 2");
});

test("buildClassOverview: строка несёт темы урока ученика", () => {
  const overview = buildClassOverview(
    [
      {
        id: "s",
        studentName: "Ученик s",
        joinedAt: at(0),
        items: [
          { isExtra: false, result: null, submission: null, topicTitle: "Логарифмы" },
          { isExtra: true, result: null, submission: null, topicTitle: "Модуль" }
        ]
      }
    ],
    LIVE
  );

  assert.deepEqual(overview.rows[0].topics, ["Логарифмы"]);
});
