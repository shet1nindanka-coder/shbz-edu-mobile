// The pure logic of the statistics screens (src/screens/stats/logic.ts): what a card, a row and a sheet of a phone show,
// in both languages (95-sync-developer C1 – C4, §3.6). The rules behind the figures are tested in tests/domain-*.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PlatformStatisticsResponse, StatsStudentRow, StatsTopicStep, TeacherHoursSummary } from "@/api/types";
import { statsRanges, trendOf } from "@/domain/stats-period";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import { hrefFor, hrefToPath, type AppLink } from "@/navigation/routes";
import {
  countedCaption,
  footerView,
  hoursCards,
  isSchoolYear,
  hoursFootnotes,
  hoursRows,
  howToText,
  journeyRowView,
  journeySteps,
  levelView,
  notCreditedLines,
  progressCards,
  rangeCaption,
  schoolYearDays,
  rangesFromDto,
  reasonTexts,
  statsJournalTarget,
  statsLink,
  stepWhen,
  studentsListHead,
  teacherFigure,
  teacherRowFromDto,
  teacherRows,
  topicFigures,
  topicRowView,
  trendView,
  type StatsTextContext,
} from "@/screens/stats/logic";
import { markedCounts } from "@/screens/teacher/card/about-logic";

const DAY = 24 * 60 * 60_000;
/** Monday 21 December 2026, 14:20 Moscow. */
const NOW = new Date("2026-12-21T11:20:00.000Z");
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
const dicts = { ru: getDictionary("ru"), en: getDictionary("en") };
const ru = dicts.ru.planner.statistics;
const en = dicts.en.planner.statistics;
const context: StatsTextContext = { now: NOW, locale: "ru", zone: SCHOOL_ZONE, texts: ru };

/** The dictionary keeps figures together with no-break spaces; the expectations below are typed with plain ones. */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value).replace(/[\u00a0\u2009\u202f]/g, " ")) as T;

const bucket = (minutes: number, lessons: number) => ({ minutes, lessons });
const totals = (group: [number, number], individual: [number, number]) => ({
  group: bucket(...group),
  individual: bucket(...individual),
  all: bucket(group[0] + individual[0], group[1] + individual[1]),
});
const hours = (overrides: Partial<TeacherHoursSummary> = {}): TeacherHoursSummary => ({
  rows: [
    { id: "anna", name: "Анна", isDeveloper: false, group: bucket(360, 6), individual: bucket(255, 5), total: bucket(615, 11) },
    { id: "dev", name: "Дима", isDeveloper: true, group: bucket(0, 0), individual: bucket(5, 1), total: bucket(5, 1) },
  ],
  idleTeachers: [{ id: "olga", name: "Ольга" }, { id: "petr", name: "Пётр" }],
  total: totals([360, 6], [260, 6]),
  previous: totals([420, 7], [110, 2]),
  withoutLeader: bucket(60, 1),
  notCredited: { absent: bucket(60, 1), unmarked: bucket(45, 1), empty: bucket(0, 0) },
  live: 2,
  ...overrides,
});

const step = (overrides: Partial<StatsTopicStep> & Pick<StatsTopicStep, "topicId">): StatsTopicStep => ({
  title: overrides.topicId,
  numberCount: 10,
  green: 0,
  yellow: 0,
  red: 0,
  level: null,
  firstAt: ago(20),
  lastAt: ago(10),
  trouble: false,
  isCurrent: false,
  ...overrides,
});
const student = (overrides: Partial<StatsStudentRow> = {}): StatsStudentRow => ({
  id: "s1",
  name: "Маша",
  lastActiveAt: ago(1),
  attention: [],
  steps: [
    step({ topicId: "log", title: "Логарифмы", green: 3, level: 2 }),
    step({ topicId: "quad", title: "Квадратные функции", green: 1, red: 4, trouble: true, isCurrent: true }),
  ],
  ...overrides,
});

const mobile = getMobileDictionary("ru").stats.progress;
const rowView = (row: StatsStudentRow, mode: Parameters<typeof journeyRowView>[1], topicId: string | null) => journeyRowView(row, mode, topicId, context, mobile.rowCurrent);

describe("statistics: links and the period", () => {
  const path = (link: AppLink) => {
    const href = hrefFor(link, "DEVELOPER");
    return href && hrefToPath(href);
  };

  it("leave the defaults out of the address", () => {
    assert.equal(path(statsLink({ preset: "month" }, "homework")), "/developer/panel/statistics");
    assert.equal(path(statsLink({ preset: "prev-week" }, "calls")), "/developer/panel/statistics?period=prev-week&sort=calls");
    assert.equal(
      path(statsLink({ preset: "custom", from: "2026-12-01", to: "2026-12-10" }, "homework")),
      "/developer/panel/statistics?period=custom&from=2026-12-01&to=2026-12-10",
    );
  });

  it("the journal opens for the days since the start of the period; seven are its default", () => {
    const month = statsRanges({ preset: "month" }, NOW);
    assert.deepEqual(statsJournalTarget(month, NOW, { section: "ai" }), { screen: "developer.journal", section: "ai", days: 21 });
    const week = statsRanges({ preset: "custom", from: "2026-12-15", to: "2026-12-21" }, NOW);
    assert.deepEqual(statsJournalTarget(week, NOW, { actor: "anna" }), { screen: "developer.journal", actor: "anna" });
  });

  it("the caption names both stretches by Moscow days; the year only outside the current one", () => {
    assert.equal(plain(rangeCaption(statsRanges({ preset: "month" }, NOW), NOW, ru, "ru")), "1–21 дек. · сравнение с 1–21 нояб.");
    assert.match(plain(rangeCaption(statsRanges({ preset: "month" }, NOW), NOW, en, "en")), /1 – 21 Dec/);
    const january = new Date("2027-01-11T09:00:00.000Z");
    assert.match(plain(rangeCaption(statsRanges({ preset: "prev-month" }, january), january, ru, "ru")), /1–31 дек\. 2026 г\. · сравнение с 1–30 нояб\. 2026 г/);
  });

  it("the school year is asked for as two dates, called by its name and compared with nothing (round 9)", () => {
    const year = schoolYearDays(NOW);
    assert.deepEqual(year, { preset: "custom", from: "2026-09-01", to: "2026-12-21" });
    assert.equal(isSchoolYear(year, NOW), true);
    assert.equal(isSchoolYear({ ...year, to: "2026-12-20" }, NOW), false);
    assert.equal(isSchoolYear({ preset: "month" }, NOW), false);
    assert.equal(schoolYearDays(new Date("2027-05-10T09:00:00.000Z")).from, "2026-09-01");
    assert.equal(plain(rangeCaption(statsRanges(year, NOW), NOW, ru, "ru", false)), "1 сент. – 21 дек.");
    const [total] = hoursCards(hours(), ru, "ru", false);
    assert.equal(total!.trend, null);
    assert.doesNotMatch(total!.accessibilityLabel, /было/);
  });

  it("the ranges come back from the wire as they were sent", () => {
    const ranges = statsRanges({ preset: "prev-week" }, NOW);
    const dto = {
      current: { from: ranges.current.from.toISOString(), to: ranges.current.to.toISOString() },
      previous: { from: ranges.previous.from.toISOString(), to: ranges.previous.to.toISOString() },
      running: ranges.running,
    };
    assert.deepEqual(rangesFromDto(dto), ranges);
  });

  it("a count stands in the caption only when there is one", () => {
    assert.equal(countedCaption("Требуют внимания", 5), "Требуют внимания · 5");
    assert.equal(countedCaption("Требуют внимания", 0), "Требуют внимания");
  });
});

describe("statistics: trends", () => {
  it("an arrow and the signed difference; without a change the arrow alone; the sentence is spoken", () => {
    assert.deepEqual(trendView(trendOf(12, 9), ru), { icon: "arrowUp", tone: "up", text: "+3", spoken: "+3 · было 9" });
    assert.deepEqual(trendView(trendOf(4, 6), ru), { icon: "arrowDown", tone: "down", text: "−2", spoken: "−2 · было 6" });
    assert.deepEqual(trendView(trendOf(5, 5), ru), { icon: "forward", tone: "same", text: null, spoken: "без изменений" });
  });
});

describe("statistics: «Часы занятий»", () => {
  it("three figures in hours and minutes, each with its lessons and a trend in the same format", () => {
    const [total, group, individual] = plain(hoursCards(hours(), ru, "ru"));
    assert.equal(total.label, "Всего");
    assert.equal(total.hours, "10 ч 20 мин");
    assert.equal(total.lessons, "12 занятий");
    assert.equal(total.trend?.text, "+1 ч 30 мин");
    assert.equal(total.accessibilityLabel, "Всего: 10 ч 20 мин, 12 занятий. +1 ч 30 мин · было 8 ч 50 мин");
    assert.deepEqual([group.hours, group.trend?.tone, group.trend?.text], ["6 ч", "down", "−1 ч"]);
    assert.deepEqual([individual.hours, individual.trend?.tone, individual.trend?.text], ["4 ч 20 мин", "up", "+2 ч 30 мин"]);
  });

  it("a row is measured against the longest one; a short one is still visible; a developer is named", () => {
    const [anna, dev] = plain(hoursRows(hours(), ru, "ru"));
    assert.equal(anna.bar, 100);
    assert.equal(anna.developer, null);
    assert.equal(anna.total, "10 ч 15 мин");
    assert.equal(anna.accessibilityLabel, "Анна: 10 ч 15 мин, 11 занятий");
    assert.equal(dev.bar, 2);
    assert.equal(dev.developer, "разработчик");
    assert.equal(dev.accessibilityLabel, "Дима, разработчик: 5 мин, 1 занятие");
    // The sheet: a kind without lessons is a dash, not «0 мин».
    assert.deepEqual(
      dev.figures.map((figure) => [figure.key, figure.hours, figure.lessons]),
      [
        ["group", "—", null],
        ["individual", "5 мин", "1 занятие"],
        ["total", "5 мин", "1 занятие"],
      ],
    );
    assert.deepEqual(hoursRows(hours({ rows: [] }), ru, "ru"), []);
  });

  it("«Не засчитано»: the number of lessons and a line per reason; nothing when every lesson counted", () => {
    assert.deepEqual(plain(notCreditedLines(hours(), ru, "ru")), {
      count: 2,
      lines: [
        { key: "absent", text: "1 занятие (1 ч) — никто не пришёл" },
        { key: "unmarked", text: "1 занятие (45 мин) — присутствие не отмечено" },
      ],
    });
    const none = { absent: bucket(0, 0), unmarked: bucket(0, 0), empty: bucket(0, 0) };
    assert.equal(notCreditedLines(hours({ notCredited: none }), ru, "ru"), null);
  });

  it("the lines under the teachers appear only when there is something to say; live only while the period runs", () => {
    const keys = (value: TeacherHoursSummary, running: boolean) => hoursFootnotes(value, running, ru, "ru").map((note) => note.key);
    assert.deepEqual(keys(hours(), true), ["withoutLeader", "idle", "live"]);
    assert.deepEqual(keys(hours(), false), ["withoutLeader", "idle"]);
    assert.deepEqual(keys(hours({ withoutLeader: bucket(0, 0), idleTeachers: [], live: 0 }), true), []);
    const texts = plain(hoursFootnotes(hours(), true, ru, "ru").map((note) => note.text));
    assert.equal(texts[0], "Ещё 1 занятие без ведущего (1 ч) — учтено во «Всего».");
    assert.equal(texts[1], "Без занятий: Ольга, Пётр.");
    assert.equal(texts[2], "Идут 2 занятия — засчитаются после конца.");
  });
});

describe("statistics: «Прогресс учеников»", () => {
  it("three figures; only «Занимались» has «из N»; the others say the students aloud", () => {
    const cards = progressCards(
      { studentsTotal: 15, active: trendOf(9, 3), startedTopic: trendOf(8, 3), leveledUp: trendOf(1, 1), topics: [], attention: { rows: [], total: 0 } },
      ru,
      "ru",
    );
    assert.deepEqual(cards.map((card) => [card.key, card.value, card.suffix]), [["active", 9, "из 15"], ["started", 8, null], ["leveled", 1, null]]);
    assert.equal(cards[0].accessibilityLabel, "Занимались: 9 из 15. +6 · было 3");
    assert.equal(cards[2].accessibilityLabel, "Поднялись на уровень: 1 ученик. без изменений");
  });

  const topic = { topicId: "quad", title: "Квадратные функции", order: 1, worked: 7, current: 3, mastered: 0, stuck: 2 };

  it("a topic row draws «Застряли» only when somebody is, a dash for nobody, and speaks all four figures", () => {
    const row = topicRowView(topic, ru, mobile);
    assert.deepEqual([row.stuck, row.current], ["Застряли: 2", "3"]);
    assert.equal(row.accessibilityLabel, "Ученики темы «Квадратные функции». Учеников: 7. Сейчас, за 30\u00a0дней: 3. До 3 уровня: 0. Застряли: 2");
    const quiet = topicRowView({ ...topic, stuck: 0, current: 0 }, ru, mobile);
    assert.deepEqual([quiet.stuck, quiet.current], [null, "—"]);
    assert.deepEqual(topicFigures(topic, ru, mobile.topicCurrent).map((figure) => figure.value), [7, 3, 0, 2]);
  });

  it("dots: a known level, or nothing solved; solved numbers without a level draw none", () => {
    assert.deepEqual(levelView({ level: 2, green: 1, yellow: 0 }, ru), { level: 2, label: "уровень 2 из 3" });
    assert.deepEqual(levelView({ level: null, green: 0, yellow: 0 }, ru), { level: 0, label: "решённых нет" });
    assert.equal(levelView({ level: null, green: 0, yellow: 1 }, ru), null);
    assert.equal(levelView(undefined, ru), null);
  });

  it("«Требуют внимания»: the first reason, red for homework and for «не решено»; every reason is spoken", () => {
    const row = student({
      attention: [
        { kind: "overdue", count: 2, oldestDeadline: ago(9) },
        { kind: "inactive", since: ago(18) },
      ],
    });
    const view = rowView(row, "attention", null);
    assert.deepEqual(view.facts, [{ text: "просрочено 2 ДЗ", tone: "attention" }]);
    // The dots are those of the topic he is on: solved numbers without a level draw none.
    assert.equal(view.level, null);
    // The list is opened for the reason: dots under it were a riddle (test people, round 7). The level is still spoken.
    const known = rowView(student({ attention: [{ kind: "inactive", since: ago(18) }], steps: [step({ topicId: "log", isCurrent: true, green: 3, level: 2 })] }), "attention", null);
    assert.equal(known.level, null);
    assert.match(known.accessibilityLabel, /уровень 2 из 3/);
    for (const reason of reasonTexts(row, context)) assert.ok(view.accessibilityLabel.includes(reason));
    assert.equal(reasonTexts(row, context).length, 2);
    const idle = rowView(student({ attention: [{ kind: "inactive", since: ago(18) }] }), "attention", null);
    assert.deepEqual(idle.facts, [{ text: "не занимается 18 дней", tone: "muted" }]);
  });

  // «Решают — 3» over a list with two «сейчас» in it: the third was on the topic too, and had «трудно» alone (round 7).
  it("the list of a topic: who is on it, in the word of the figure over it, who is stuck, else nothing — and the dots of that topic", () => {
    const stuck = rowView(student(), "topic", "quad");
    assert.deepEqual(stuck.facts, [{ text: "решает", tone: "muted" }, { text: "трудно", tone: "attention" }]);
    assert.equal(stuck.accessibilityLabel.startsWith("Маша. решает. трудно"), true);
    const past = rowView(student(), "topic", "log");
    assert.deepEqual([past.facts, past.level?.level], [[], 2]);
    assert.equal(past.accessibilityLabel, "Маша. Логарифмы, уровень 2 из 3");
    const now = rowView(student({ steps: [step({ topicId: "log", isCurrent: true })] }), "topic", "log");
    assert.deepEqual(now.facts, [{ text: "решает", tone: "muted" }]);
  });

  it("a search says the topic the student is on, or that there is none", () => {
    assert.equal(rowView(student(), "search", null).facts[0]?.text, "Квадратные функции");
    assert.equal(rowView(student({ steps: [] }), "search", null).facts[0]?.text, "Ещё не занимался темами");
  });

  it("when a topic was worked on: since, a span, one date; the year only when it is far (98 R8); the reader's zone", () => {
    const when = (firstAt: string | null, lastAt: string | null, isCurrent = false, zone = SCHOOL_ZONE) =>
      stepWhen({ firstAt, lastAt, isCurrent }, { ...context, zone });
    assert.equal(when("2026-12-01T12:00:00Z", "2026-12-20T12:00:00Z", true), "с 1 дек.");
    assert.equal(when("2026-11-03T12:00:00Z", "2026-12-12T12:00:00Z"), "3 нояб. — 12 дек.");
    assert.equal(when("2026-12-10T06:00:00Z", "2026-12-10T15:00:00Z"), "10 дек.");
    assert.equal(when("2025-12-28T12:00:00Z", "2026-01-03T12:00:00Z"), "28 дек. 2025 — 3 янв. 2026");
    assert.equal(when("2025-12-28T12:00:00Z", "2026-06-03T12:00:00Z"), "28 дек. 2025 — 3 июн.");
    assert.equal(when(null, null), "");
    assert.equal(when("2026-12-09T22:30:00Z", null), "10 дек.");
    assert.equal(when("2026-12-09T22:30:00Z", null, false, fixedOffsetZone(60)), "9 дек.");
  });

  it("the steps keep the order of the wire; the bar and its words are those of the student's card (test people, round 7)", () => {
    const marks = (counts: Parameters<typeof markedCounts>[0]) => markedCounts(counts, dicts.ru.students.about, getMobileDictionary("ru").teacher.card.countsOf);
    const [log, quad] = journeySteps(student({ steps: [step({ topicId: "log", title: "Логарифмы" }), step({ topicId: "quad", title: "Квадратные функции", numberCount: 8, green: 1, yellow: 0, red: 4, trouble: true, isCurrent: true, firstAt: "2026-12-01T12:00:00Z", level: null })] }), context, marks);
    assert.deepEqual([log.title, log.trouble], ["Логарифмы", null]);
    assert.equal(quad.trouble, "трудно");
    // Of all numbers of the topic: one red of six filled the bar.
    assert.deepEqual(quad.counts, { green: 1, yellow: 0, red: 4, none: 3 });
    assert.equal(quad.marks, "решено 1, не решено 4 · из 8");
    assert.equal(quad.accessibilityLabel, "Квадратные функции. сейчас. трудно. с 1 дек.. решено 1, не решено 4 · из 8");
  });

  it("nothing stands over the list but what the page does not say; the count is spoken (98 §3)", () => {
    assert.deepEqual(studentsListHead({ mode: "search", total: 3 }, ru, "ru"), { title: null, found: "Найдено 3 ученика", label: "Найдено 3 ученика" });
    // The title of the page is the topic, its first figure is «Учеников».
    assert.deepEqual(studentsListHead({ mode: "topic", total: 12 }, ru, "ru"), { title: null, found: null, label: "12 учеников" });
    assert.deepEqual(studentsListHead({ mode: "attention", total: 5 }, ru, "ru"), { title: "Требуют внимания", found: null, label: "Требуют внимания · 5" });
  });

  it("«Как считаем» is the block's own rules; the progress names the three numbers", () => {
    assert.equal(howToText("hours", ru, "ru"), ru.hours.rules);
    assert.equal(howToText("work", en, "en"), en.work.rules);
    assert.match(howToText("progress", ru, "ru"), /не решено 3 номера и больше/);
    assert.doesNotMatch(howToText("progress", en, "en"), /[{}]/);
  });
});

describe("statistics: «Работа учителей»", () => {
  const row = { id: "anna", name: "Анна", homeworkIssued: 3, homeworkChecked: 1, calls: 5, students: 10, lastActiveAt: ago(3) };
  const figures = { now: NOW, locale: "ru" as const, zone: SCHOOL_ZONE, relative: dicts.ru.students.row, never: ru.work.never };

  it("the figure of a row is the one the list is sorted by", () => {
    const domain = teacherRowFromDto(row);
    assert.deepEqual(
      (["homework", "checked", "calls", "students", "active"] as const).map((sort) => teacherFigure(domain, sort, figures)),
      ["3", "1", "5", "10", "3 дня назад"],
    );
    assert.equal(teacherFigure({ ...domain, lastActiveAt: null }, "active", figures), "не было");
    // Beyond a month the day is named, not counted (round 9).
    const longAgo = new Date(figures.now.getTime() - 40 * DAY);
    assert.match(teacherFigure({ ...domain, lastActiveAt: longAgo }, "active", figures), /^\d{1,2} [а-я]+$/);
  });

  it("a new order is applied at once, without a request", () => {
    const rows = [row, { ...row, id: "igor", name: "Игорь", homeworkIssued: 0, calls: 9 }];
    assert.deepEqual(teacherRows(rows, "homework").map((item) => item.id), ["anna", "igor"]);
    assert.deepEqual(teacherRows(rows, "calls").map((item) => item.id), ["igor", "anna"]);
  });
});

describe("statistics: AI and the bank", () => {
  const data = (footer: Partial<PlatformStatisticsResponse["footer"]>): Pick<PlatformStatisticsResponse, "footer" | "selection"> => ({
    selection: { preset: "month" },
    footer: {
      ai: { entries: [{ kind: "homeworkChecks", runs: 16, failed: 3, costRub: 59.9 }], totalRuns: 16, totalCostRub: 59.9 },
      aiExpiredDays: null,
      bank: { total: 87, withCondition: 80, withAnswer: 84 },
      ...footer,
    },
  });

  const shares = "С условием {conditionPercent} %, с ответом {answerPercent} %";

  it("the runs are the figure, their cost and the failures a line of their own, the site's sentence spoken", () => {
    const view = plain(footerView(data({}), ru, "ru", shares));
    assert.equal(view.runs, 16);
    // Not in one line with the runs: «16 59,90 ₽» read as one amount.
    assert.equal(view.aiLine, "59,90 ₽ · 3 сбоя");
    assert.match(view.aiSentence, /^ИИ за месяц: 16 запусков, .*₽, 3 сбоя$/);
    assert.equal(view.bankSentence, "Банк: 87 номеров, с условием 92 %, с ответом 97 %.");
    // The box already says how many: the line does not repeat it.
    assert.equal(view.bankLine, "С условием 92 %, с ответом 97 %");
  });

  it("no runs is a zero; a spend that is not kept any more is said, never «не вызывался»", () => {
    const flawless = plain(footerView(data({ ai: { entries: [], totalRuns: 25, totalCostRub: 100 } }), ru, "ru", shares));
    assert.equal(flawless.aiLine, "100 ₽");
    const none = footerView(data({ ai: { entries: [], totalRuns: 0, totalCostRub: 0 } }), ru, "ru", shares);
    assert.deepEqual([none.runs, none.aiLine], [0, null]);
    assert.equal(none.aiSentence, "ИИ за месяц не вызывался.");
    const expired = footerView(data({ ai: { entries: [], totalRuns: 0, totalCostRub: 0 }, aiExpiredDays: 90 }), ru, "ru", shares);
    assert.equal(expired.runs, null);
    assert.equal(expired.aiLine, "Расход ИИ старше 90 дней не хранится.");
  });
});
