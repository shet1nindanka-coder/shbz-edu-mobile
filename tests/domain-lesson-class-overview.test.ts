// Ported from the site (tests/lesson-class-overview.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildClassOverview,
  classOverviewLegend,
  describeSegments,
  formatLessonTopics,
  formatJoinedClock,
  lessonCardHeadingId,
  lessonTopics,
  liveSignal,
  overviewSegment,
  participantIdle,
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
      ["polina", { kind: "awaiting", count: 1, urgent: false }],
      ["artem", { kind: "checking", count: 1 }],
      ["quiet", { kind: "submittedMarked" }]
    ]
  );
  assert.deepEqual(overview.rows[1].main, ["SOLVED", "checking", "empty"]);
  assert.equal(overview.rows[1].submitted, 2);
  assert.equal(overview.rows[1].marked, 1);
});

test("buildClassOverview: простой и ждущая отметки сдача важнее проверки", () => {
  // Сдача на проверке с 12-й минуты, второй номер не тронут — простой 11 мин (предупреждение); рядом сдача ждёт отметки.
  const warn = student("warn", 0, [item(null, 12, false, "PENDING"), item(null)]);
  const both = student("both", 0, [item(null, 22, false, "CHECKING"), item(null, 21)]);
  const [first, second] = buildClassOverview([warn, both], LIVE).rows;

  assert.deepEqual(first.signal, { kind: "awaiting", count: 1, urgent: false });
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
  assert.deepEqual(overview.rows[1].signal, { kind: "awaiting", count: 1, urgent: false });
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

test("buildClassOverview: сдача без отметки остаётся в строке, сколько бы ни ждала; заждавшаяся — среди тревог", () => {
  // Раньше на 15-й минуте «1 сдача ждёт отметки» сменялась на «21 мин без сдач»: ход за учителем, а строка корила ученика.
  const longWaiting = student("a", 0, [item(null, 2), item(null)]);
  const waiting = student("b", 0, [item(null, 12), item(null)]);
  const rows = buildClassOverview([waiting, longWaiting], LIVE).rows;

  assert.deepEqual(
    rows.map((row) => [row.id, row.signal]),
    [
      ["a", { kind: "awaiting", count: 1, urgent: true }],
      ["b", { kind: "awaiting", count: 1, urgent: false }]
    ]
  );
});

test("простой — только когда есть что сдавать: решивший всё не краснеет, застрявший на «не решил» — да", () => {
  const signalOf = (participant: ClassOverviewParticipant) => buildClassOverview([participant], LIVE).rows[0].signal;

  // Последняя сдача — на 2-й минуте, сейчас 23-я.
  assert.deepEqual(signalOf(student("done", 0, [item("SOLVED", 1), item("PARTIAL", 2)])), { kind: "allMarked" });
  assert.deepEqual(signalOf(student("skipped", 0, [item("SKIPPED"), item("SKIPPED")])), { kind: "allMarked" });
  assert.deepEqual(signalOf(student("checking", 0, [item(null, 2, false, "CHECKING")])), { kind: "checking", count: 1 });
  // «Не решил» можно перерешать прямо на занятии — ученик застрял.
  assert.deepEqual(signalOf(student("stuck", 0, [item("SOLVED", 1), item("NOT_SOLVED", 2)])), { kind: "idleAlert", minutes: 21 });
  // Доп. часть открылась, а ученик молчит.
  assert.deepEqual(signalOf(student("extra", 0, [item("SOLVED", 2), item(null, null, true)])), { kind: "idleAlert", minutes: 21 });
});

test("запертая доп. часть — не повод для простоя: основная ждёт отметки учителя", () => {
  const waiting = student("a", 0, [item(null, 2), item(null, null, true)]);

  assert.equal(participantIdle(waiting, LIVE), null);
  assert.deepEqual(buildClassOverview([waiting], LIVE).rows[0].signal, { kind: "awaiting", count: 1, urgent: true });
});

test("номеров нет — ход за учителем, а не простой; отсчёт начинается с выдачи", () => {
  const empty = student("empty", 0, []);

  assert.equal(participantIdle(empty, LIVE), null);
  assert.deepEqual(buildClassOverview([artem, empty], LIVE).rows[0].signal, { kind: "noNumbers" });

  // Номера выдали на 20-й минуте: на 23-й это три минуты, а не двадцать три.
  const given = student("given", 0, [{ ...item(null), createdAt: at(20) }]);

  assert.deepEqual(participantIdle(given, LIVE), { level: "ok", idleMinutes: 3, absent: false });

  // Добавили ещё номер — молчание над прежним не обнуляется.
  const more = student("more", 0, [{ ...item(null), createdAt: at(-60) }, { ...item(null), createdAt: at(22) }]);

  assert.deepEqual(participantIdle(more, LIVE), { level: "alert", idleMinutes: 23, absent: false });

  // Прежние решены, новый дали только что — молчание с выдачи нового.
  const next = student("next", 0, [{ ...item("SOLVED", 1), createdAt: at(-60) }, { ...item(null), createdAt: at(21) }]);

  assert.deepEqual(participantIdle(next, LIVE), { level: "ok", idleMinutes: 2, absent: false });
});

test("отметка учителя не превращает ожидание в простой ученика", () => {
  const marked = (result: string | null, submittedMinute: number | null, markedMinute: number | null, isExtra = false): Item => ({
    ...item(result, submittedMinute, isExtra),
    markedAt: markedMinute === null ? null : at(markedMinute)
  });
  const idle = (items: Item[]) => participantIdle(student("s", 0, items), LIVE);

  // Сдал на 1-й, ждал учителя, на 22-й получил «не решил»: перерешивает минуту, а не двадцать две.
  assert.deepEqual(idle([marked("NOT_SOLVED", 1, 22)]), { level: "ok", idleMinutes: 1, absent: false });
  // На 21-й «решил» открыл доп. часть.
  assert.deepEqual(idle([marked("SOLVED", 1, 21), marked(null, null, null, true)]), { level: "ok", idleMinutes: 2, absent: false });
  // Решает на бумаге: учитель отметил номер без сдачи на 20-й.
  assert.deepEqual(idle([marked("SOLVED", null, 20), marked(null, null, null)]), { level: "ok", idleMinutes: 3, absent: false });
  // А вот отметка давно сданного номера молчание над следующим не обнуляет.
  assert.deepEqual(idle([marked("SOLVED", 1, 22), marked(null, null, null)]), { level: "alert", idleMinutes: 22, absent: false });
  assert.deepEqual(idle([marked("NOT_SOLVED", 1, 22), marked(null, null, null)]), { level: "alert", idleMinutes: 22, absent: false });
});

test("заждавшаяся сдача краснеет, даже если ученик работает дальше", () => {
  const working = student("w", 0, [item(null, 2), item("SOLVED", 20), item(null)]);
  const fresh = student("f", 0, [item(null, 15), item("SOLVED", 20), item(null)]);

  assert.deepEqual(liveSignal(working, LIVE), { kind: "awaiting", count: 1, urgent: true });
  assert.deepEqual(liveSignal(fresh, LIVE), { kind: "awaiting", count: 1, urgent: false });
  // Занятие кончилось, идёт досдача — тревог нет.
  assert.deepEqual(liveSignal(working, { ...LIVE, lessonEndsAt: NOW - MINUTE }), { kind: "awaiting", count: 1, urgent: false });
});

test("«по уважительной» успокаивает строку и у того, кто был и ушёл; его сдача всё равно ждёт отметки", () => {
  const left = { ...student("l", 0, [item("SOLVED", 2), item(null)]), attendance: "EXCUSED" as const };

  assert.deepEqual(liveSignal(left, LIVE), { kind: "away", attendance: "EXCUSED" });
  assert.deepEqual(liveSignal({ ...left, items: [item(null, 2), item(null)] }, LIVE), { kind: "awaiting", count: 1, urgent: true });
});

test("опоздавшего пустили на 20-й минуте — он не «23 мин не в классе»", () => {
  const late = { ...student("late", null, [item(null)]), addedAt: at(20) };

  assert.deepEqual(participantIdle(late, LIVE), { level: "ok", idleMinutes: 3, absent: true });
  assert.deepEqual(participantIdle({ ...late, addedAt: at(-60) }, LIVE), { level: "alert", idleMinutes: 23, absent: true });
});

test("плашка не спорит с отметкой посещаемости, которую поставил учитель", () => {
  const absent = (attendance: ClassOverviewParticipant["attendance"]) => ({ ...student("x", null, [item(null)]), attendance });
  const rowOf = (participant: ClassOverviewParticipant) => buildClassOverview([participant], LIVE).rows[0];

  assert.deepEqual(rowOf(absent("UNKNOWN")).signal, { kind: "idleAlert", minutes: 23 });
  assert.deepEqual(rowOf(absent("EXCUSED")).signal, { kind: "away", attendance: "EXCUSED" });
  assert.deepEqual(rowOf(absent("ABSENT")).signal, { kind: "away", attendance: "ABSENT" });
  // Отмечен как бывший, а сайт не открывал — решает на бумаге: ни «не в классе», ни «без сдач».
  assert.deepEqual([rowOf(absent("PRESENT")).signal, rowOf(absent("PRESENT")).present], [{ kind: "noSubmissions" }, true]);
  assert.equal(rowOf(absent("UNKNOWN")).present, false);

  // Отметили «не был», а он пришёл: сама отметка не меняется, но тревога снова живая.
  const came = { ...student("came", 1, [item(null)]), attendance: "ABSENT" as const };

  assert.deepEqual(rowOf(came).signal, { kind: "idleAlert", minutes: 22 });

  // Отмеченные как отсутствующие — в самом низу, под теми, у кого всё в порядке.
  const calm = student("calm", 20, [item(null)]);

  assert.deepEqual(
    buildClassOverview([absent("EXCUSED"), calm], LIVE).rows.map((row) => row.id),
    ["calm", "x"]
  );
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
      ["pending", { kind: "awaiting", count: 1, urgent: false }],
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

test("classOverviewLegend: только то, что есть на шкалах, в порядке светофора; «не сдано» не подписывается", () => {
  // У Артёма «решил» и «с ошибками», у Полины ещё и сдача без отметки; пустые дорожки в легенду не идут.
  const live = buildClassOverview([artem, polina], LIVE).rows;
  const finished = buildClassOverview(
    [student("a", 0, [item("SOLVED", 3), item("NOT_SOLVED", 5), item("SKIPPED"), item(null)])],
    FINISHED
  ).rows;

  assert.deepEqual(classOverviewLegend(live), ["SOLVED", "PARTIAL", "awaiting"]);
  assert.deepEqual(classOverviewLegend(finished), ["SOLVED", "NOT_SOLVED", "SKIPPED"]);
});

test("classOverviewLegend: «на проверке» — после «ждёт отметки», и только когда такие сдачи есть", () => {
  const checking = student("c", 0, [item("SOLVED", 3), item(null, 22, false, "PENDING"), item(null)]);

  assert.deepEqual(classOverviewLegend(buildClassOverview([checking, polina], LIVE).rows), ["SOLVED", "awaiting", "checking"]);
  assert.deepEqual(classOverviewLegend(buildClassOverview([checking], FINISHED).rows), ["SOLVED", "checking"]);
});

test("classOverviewLegend: один цвет на шкалах или пустые шкалы — легенды нет", () => {
  const blank = [student("a", 0, []), student("b", null, [])];
  const untouched = [student("a", 0, []), student("b", 0, [item(null)])];
  const onlySolved = [student("a", 0, [item("SOLVED", 3), item(null)]), student("b", 0, [item("SOLVED", 4)])];

  assert.deepEqual(classOverviewLegend(buildClassOverview(blank, LIVE).rows), []);
  assert.deepEqual(classOverviewLegend(buildClassOverview(blank, FINISHED).rows), []);
  assert.deepEqual(classOverviewLegend(buildClassOverview(untouched, LIVE).rows), []);
  assert.deepEqual(classOverviewLegend(buildClassOverview(onlySolved, LIVE).rows), []);
});

test("classOverviewLegend: цвет доп. части тоже считается", () => {
  const extraOnly = student("a", 0, [item("SOLVED", 3), item("PARTIAL", 9, true)]);

  assert.deepEqual(classOverviewLegend(buildClassOverview([extraOnly], LIVE).rows), ["SOLVED", "PARTIAL"]);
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

test("formatLessonTopics: первая тема и «и ещё N» отдельно — чтобы хвост не срезало длинным названием", () => {
  assert.equal(formatLessonTopics([], "{topic} и ещё {n}"), null);
  assert.deepEqual(formatLessonTopics(["Логарифмы"], "{topic} и ещё {n}"), { topic: "Логарифмы", more: null });
  assert.deepEqual(formatLessonTopics(["Логарифмы", "Неравенства", "Модуль"], "{topic} и ещё {n}"), { topic: "Логарифмы", more: "и ещё 2" });
  assert.deepEqual(formatLessonTopics(["Logarithms", "Inequalities"], "{topic} and {n} more"), { topic: "Logarithms", more: "and 1 more" });
});

test("describeSegments: шкала словами, основная и доп. часть вместе, в порядке светофора", () => {
  const labels: Record<string, string> = { SOLVED: "решил", PARTIAL: "с ошибками", awaiting: "ждёт отметки", empty: "не сдано" };

  assert.equal(
    describeSegments({ main: ["SOLVED", "awaiting", "PARTIAL", "empty"], extra: ["SOLVED", "empty"] }, (segment) => labels[segment]),
    "решил 2, с ошибками 1, ждёт отметки 1, не сдано 2"
  );
  assert.equal(describeSegments({ main: [], extra: [] }, (segment) => segment), "");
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
