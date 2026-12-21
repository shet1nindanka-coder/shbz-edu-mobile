// Pure logic of the statistics page (`src/screens/stats/logic.ts`, 93-sync-developer §3.5.1, §6): the trend
// row, the teacher figure and label, the risk row, the links into the journal / the page itself, the period
// caption (the site's `describeRanges`) and the footer lines. The rules themselves are tested in
// tests/domain-platform-statistics.test.ts; the reads over the fixtures in tests/mock-stats.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PlatformStatisticsResponse, RiskRow as RiskRowDto } from "@/api/types";
import type { RiskTextContext, TeacherStatsRow } from "@/domain/platform-statistics";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import { stats as statsTexts } from "@/i18n/mobile/stats";
import { hrefFor, parseAppLink } from "@/navigation/routes";
import { createTestMock } from "@/mock/testing";
import {
  countedCaption,
  footerView,
  pulseCards,
  rangeCaption,
  riskFootnotes,
  riskRowFromDto,
  riskRowView,
  statsJournalTarget,
  statsLink,
  statsNow,
  teacherBadge,
  teacherFigure,
  teacherRowFromDto,
  teacherRows,
  trendView,
  type TeacherFigureContext,
} from "@/screens/stats/logic";

const ru = getDictionary("ru");
const en = getDictionary("en");

/** An instant given as Moscow wall-clock time (UTC+3, no DST). */
function msk(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  return new Date(Date.UTC(year, month - 1, day, hour - 3, minute));
}

const NOW = msk(2026, 12, 10, 14, 20);

function teacher(overrides: Partial<TeacherStatsRow> = {}): TeacherStatsRow {
  return {
    id: "usr_t",
    name: "Анна Петрова",
    lessonsHeld: 3,
    homeworkIssued: 2,
    homeworkChecked: 1,
    calls: 4,
    students: 9,
    lastActiveAt: msk(2026, 12, 8, 18, 0),
    ...overrides,
  };
}

function figureContext(locale: "ru" | "en" = "ru"): TeacherFigureContext {
  const dict = locale === "ru" ? ru : en;
  return { now: NOW, locale, zone: SCHOOL_ZONE, relative: dict.students.row, never: dict.planner.statistics.teachers.never };
}

function riskContext(locale: "ru" | "en" = "ru"): RiskTextContext {
  const dict = locale === "ru" ? ru : en;
  return { now: NOW, locale, zone: SCHOOL_ZONE, texts: dict.planner.statistics.risk.reasons };
}

describe("stats logic: trend row", () => {
  it("is an arrow and the signed difference; down uses the minus sign, same is 0", () => {
    assert.deepEqual(trendView({ current: 6, previous: 1, delta: 5, direction: "up" }), { icon: "arrowUp", tone: "up", text: "+5" });
    assert.deepEqual(trendView({ current: 1, previous: 3, delta: -2, direction: "down" }), { icon: "arrowDown", tone: "down", text: "−2" });
    assert.deepEqual(trendView({ current: 4, previous: 4, delta: 0, direction: "same" }), { icon: "forward", tone: "same", text: "0" });
  });
});

describe("stats logic: links", () => {
  it("stats.main leaves the site's defaults out and round-trips through the route", () => {
    assert.deepEqual(statsLink("week", "lessons"), { screen: "stats.main" });
    assert.deepEqual(statsLink("30d", "lessons"), { screen: "stats.main", period: "30d" });
    assert.deepEqual(statsLink("week", "active"), { screen: "stats.main", sort: "active" });
    assert.deepEqual(statsLink("30d", "calls"), { screen: "stats.main", period: "30d", sort: "calls" });
    for (const link of [statsLink("30d", "calls"), statsLink("week", "lessons"), statsLink("week", "students")]) {
      const href = hrefFor(link, "DEVELOPER");
      assert.ok(href);
      assert.deepEqual(parseAppLink({ screen: "stats.main", ...href.params }), link);
    }
  });

  it("the journal of the same period: 30 days only for the 30-day period (statsJournalHref)", () => {
    assert.deepEqual(statsJournalTarget("week", { actor: "usr_anna" }), { screen: "developer.journal", actor: "usr_anna" });
    assert.deepEqual(statsJournalTarget("30d", { actor: "usr_anna" }), { screen: "developer.journal", actor: "usr_anna", days: 30 });
    assert.deepEqual(statsJournalTarget("week", { section: "ai" }), { screen: "developer.journal", section: "ai" });
    assert.deepEqual(statsJournalTarget("30d", { section: "ai" }), { screen: "developer.journal", section: "ai", days: 30 });
    assert.deepEqual(statsJournalTarget("week"), { screen: "developer.journal" });
    assert.deepEqual(hrefFor(statsJournalTarget("30d", { section: "ai" }), "DEVELOPER"), {
      pathname: "/developer/panel/journal",
      params: { section: "ai", days: "30" },
    });
  });
});

describe("stats logic: teachers", () => {
  it("the figure of each sort is the site's column value; active is a relative day or «не было»", () => {
    const row = teacher();
    assert.equal(teacherFigure(row, "lessons", figureContext()), "3");
    assert.equal(teacherFigure(row, "homework", figureContext()), "2");
    assert.equal(teacherFigure(row, "checked", figureContext()), "1");
    assert.equal(teacherFigure(row, "calls", figureContext()), "4");
    assert.equal(teacherFigure(row, "students", figureContext()), "9");
    assert.equal(teacherFigure(row, "active", figureContext()), "2 дня назад");
    assert.equal(teacherFigure(row, "active", figureContext("en")), "2 days ago");
    assert.equal(teacherFigure(teacher({ lastActiveAt: msk(2026, 12, 10, 0, 5) }), "active", figureContext()), "сегодня");
    assert.equal(teacherFigure(teacher({ lastActiveAt: msk(2026, 12, 9, 23, 55) }), "active", figureContext()), "вчера");
    assert.equal(teacherFigure(teacher({ lastActiveAt: null }), "active", figureContext()), "не было");
    assert.equal(teacherFigure(teacher({ lastActiveAt: null }), "active", figureContext("en")), "none");
  });

  it("the one label: teaching now wins over idle; an active teacher has none", () => {
    const idle = teacher({ lessonsHeld: 0, homeworkIssued: 0, homeworkChecked: 0, calls: 0 });
    assert.equal(teacherBadge(idle, new Set()), "idle");
    assert.equal(teacherBadge(idle, new Set(["usr_t"])), "live");
    assert.equal(teacherBadge(teacher(), new Set()), null);
    assert.equal(teacherBadge(teacher(), new Set(["usr_t"])), "live");
  });

  it("DTO rows become domain rows (Date) and are sorted on the client by the current sort", () => {
    const dto = { ...teacher(), lastActiveAt: "2026-12-08T15:00:00.000Z" };
    assert.deepEqual(teacherRowFromDto(dto).lastActiveAt, new Date("2026-12-08T15:00:00.000Z"));
    assert.equal(teacherRowFromDto({ ...dto, lastActiveAt: null }).lastActiveAt, null);
    const data = {
      teachers: {
        rows: [
          { ...dto, id: "a", name: "А", lessonsHeld: 1, calls: 5 },
          { ...dto, id: "b", name: "Б", lessonsHeld: 4, calls: 0 },
        ],
        lessonsWithoutTeacher: 0,
        liveLeaderIds: [],
      },
    } as unknown as PlatformStatisticsResponse;
    assert.deepEqual(teacherRows(data, "lessons").map((row) => row.id), ["b", "a"]);
    assert.deepEqual(teacherRows(data, "calls").map((row) => row.id), ["a", "b"]);
  });
});

describe("stats logic: risk rows", () => {
  const row: RiskRowDto = {
    id: "usr_kirill",
    name: "Кирилл Зайцев",
    urgency: 10,
    level: "danger",
    reasons: [
      { kind: "overdue", count: 2, oldestDeadline: msk(2026, 12, 1, 20, 0).toISOString() },
      { kind: "inactive", since: msk(2026, 11, 21, 20, 0).toISOString() },
    ],
  };

  it("one caption = the first reason, red for overdue / not solved; «+N» for the rest; all reasons are spoken", () => {
    const view = riskRowView(riskRowFromDto(row), riskContext(), statsTexts.ru.risk.moreReasons);
    assert.equal(view.title, "Кирилл Зайцев");
    assert.equal(view.caption, "просрочено 2 ДЗ · срок прошёл 9 дней назад");
    assert.equal(view.tone, "attention");
    assert.equal(view.more, "+1");
    assert.equal(view.level, "danger");
    assert.deepEqual(view.reasons, ["просрочено 2 ДЗ · срок прошёл 9 дней назад", "без активности 19 дней · последний раз 21 нояб."]);
    assert.equal(view.accessibilityLabel, "Кирилл Зайцев. просрочено 2 ДЗ · срок прошёл 9 дней назад. без активности 19 дней · последний раз 21 нояб.");
  });

  it("a quiet reason first is muted; a single reason has no «+N»", () => {
    const quiet: RiskRowDto = { ...row, level: "warn", reasons: [{ kind: "neverStarted", createdAt: msk(2026, 11, 10).toISOString() }] };
    const view = riskRowView(riskRowFromDto(quiet), riskContext("en"), statsTexts.en.risk.moreReasons);
    assert.equal(view.tone, "muted");
    assert.equal(view.more, null);
    assert.equal(view.caption, "no activity yet · account created 30 days ago");
    const red: RiskRowDto = { ...row, reasons: [{ kind: "notSolved", red: 3, marked: 5 }] };
    assert.equal(riskRowView(riskRowFromDto(red), riskContext(), "+{n}").tone, "attention");
  });

  it("dates in the reasons follow the reader's zone", () => {
    const inactive: RiskRowDto = { ...row, reasons: [{ kind: "inactive", since: msk(2026, 11, 21, 20, 0).toISOString() }] };
    const view = riskRowView(riskRowFromDto(inactive), { ...riskContext(), zone: fixedOffsetZone(13 * 60) }, "+{n}");
    assert.equal(view.caption, "без активности 19 дней · последний раз 22 нояб.");
  });

  it("captions with a count, the footnotes", () => {
    assert.equal(countedCaption("Ученики в риске", 6), "Ученики в риске · 6");
    assert.equal(countedCaption("Ученики в риске", 0), "Ученики в риске");
    const t = ru.planner.statistics;
    const risk = { rows: [], total: 0, gone: 0, newcomers: [], newcomersTotal: 0 };
    assert.deepEqual(riskFootnotes(risk, t, "ru"), { shownOf: null, gone: null });
    const full = { ...risk, rows: new Array(15).fill(null) as PlatformStatisticsResponse["risk"]["rows"], total: 18, gone: 2 };
    assert.deepEqual(riskFootnotes(full, t, "ru"), {
      shownOf: "Показаны 15 самых срочных из 18.",
      gone: "Ещё 2 ученика не занимаются больше 60 дней — в список не попали.",
    });
  });
});

describe("stats logic: period caption", () => {
  const week = {
    current: { from: msk(2026, 12, 14).toISOString(), to: msk(2026, 12, 16, 15, 20).toISOString() },
    previous: { from: msk(2026, 12, 7).toISOString(), to: msk(2026, 12, 9, 15, 20).toISOString() },
  };
  const days30 = {
    current: { from: msk(2026, 11, 20, 14, 20).toISOString(), to: msk(2026, 12, 20, 14, 20).toISOString() },
    previous: { from: msk(2026, 10, 21, 14, 20).toISOString(), to: msk(2026, 11, 20, 14, 20).toISOString() },
  };

  it("says the week and the same part of last week, the end with its time (the site's describeRanges)", () => {
    assert.equal(
      rangeCaption(week, "week", ru.planner.statistics, "ru", SCHOOL_ZONE, ru.student.weekdaysShort),
      "Неделя с пн, 14 дек. по сейчас. Сравнение — с тем же отрезком прошлой недели: пн, 7 дек. — ср, 9 дек., 15:20.",
    );
    assert.equal(
      rangeCaption(week, "week", en.planner.statistics, "en", SCHOOL_ZONE, en.student.weekdaysShort),
      "The week from Mon 14 Dec until now. Compared with the same part of last week: Mon 7 Dec – Wed 9 Dec, 15:20.",
    );
  });

  it("the 30 days without the time, and no double dot after «нояб.»", () => {
    assert.equal(
      rangeCaption(days30, "30d", ru.planner.statistics, "ru", SCHOOL_ZONE, ru.student.weekdaysShort),
      "Последние 30 дней: пт, 20 нояб. — сейчас. Сравнение — с 30 днями до них: ср, 21 окт. — пт, 20 нояб.",
    );
  });

  it("is in the reader's zone", () => {
    // 14 Dec 00:00 Moscow is 13 Dec 21:00 UTC: still Sunday 13 Dec for a reader at UTC−1.
    assert.match(rangeCaption(week, "week", en.planner.statistics, "en", fixedOffsetZone(-60), en.student.weekdaysShort), /^The week from Sun 13 Dec/);
  });
});

describe("stats logic: over the fixtures", () => {
  async function read(period: "week" | "30d"): Promise<PlatformStatisticsResponse> {
    const mock = createTestMock();
    await mock.signIn("dev@example.com");
    return mock.api.stats.getPlatformStatistics({ period });
  }

  it("four pulse cards in the site's order with the site's labels and notes", async () => {
    const data = await read("week");
    const t = ru.planner.statistics;
    const cards = pulseCards(data, t, statsTexts.ru.pulse.short, "ru");
    assert.deepEqual(cards.map((card) => card.key), ["active", "sent", "checked", "lessons"]);
    assert.deepEqual(cards.map((card) => card.short), ["Занимались", "ДЗ с фото", "Проверено ДЗ", "Проведено занятий"]);
    assert.equal(cards[0]?.label, "Занимались за эту неделю");
    assert.equal(cards[0]?.trend, data.pulse.active);
    assert.deepEqual(cards[0]?.notes, [
      `из ${data.pulse.students} учеников`,
      t.pulse.active.note,
      `За 30 дней — ${data.pulse.active30}.`,
    ]);
    assert.equal(cards[0]?.newcomers, `Ещё не начинали: ${data.risk.newcomersTotal}`);
    assert.ok(cards[1]?.notes[0]?.endsWith(`Выдано за это время: ${data.pulse.homeworkIssued.current}.`));
    assert.equal(cards[3]?.live, "сейчас идёт 1");
    assert.deepEqual(cards[3]?.liveLessons, data.pulse.liveLessons);
    assert.equal(cards[1]?.live, null);
    assert.deepEqual(cards[1]?.liveLessons, []);
  });

  it("the 30-day active card has no «За 30 дней» line", async () => {
    const data = await read("30d");
    const cards = pulseCards(data, ru.planner.statistics, statsTexts.ru.pulse.short, "ru");
    assert.equal(cards[0]?.notes.length, 2);
    assert.equal(cards[0]?.label, "Занимались за 30 дней");
  });

  it("the server's «now» is the end of the current range", async () => {
    const data = await read("week");
    assert.equal(statsNow(data).toISOString(), data.ranges.current.to);
  });

  it("the footer: runs and cost, failures and the cost per active student, the bank sentence", async () => {
    const data = await read("week");
    const view = footerView(data, ru.planner.statistics, "ru");
    assert.equal(view.runs, data.footer.ai.totalRuns);
    assert.equal(view.bankTotal, data.footer.bank.total);
    assert.ok(view.runs > 0);
    assert.match(view.aiSentence, /^ИИ за эту неделю: \d+ запуск/);
    assert.match(view.aiLine, /сбо.* · ≈ .* на ученика, который занимался$/);
    assert.equal(view.aiJournalNote, true);
    assert.match(view.bankLine, /^Банк: \d+ номер.*, с условием \d+ \(\d+ %\), с ответом \d+ \(\d+ %\)\.$/);
  });

  it("no AI runs: the site's «не вызывался» line and no journal note", async () => {
    const data = await read("week");
    const quiet: PlatformStatisticsResponse = { ...data, footer: { ...data.footer, ai: { entries: [], totalRuns: 0, totalCostRub: 0 } } };
    const view = footerView(quiet, ru.planner.statistics, "ru");
    assert.equal(view.aiLine, "ИИ за эту неделю не вызывался.");
    assert.equal(view.aiJournalNote, false);
    assert.equal(footerView(quiet, en.planner.statistics, "en").aiLine, "AI was not used this week.");
  });
});
