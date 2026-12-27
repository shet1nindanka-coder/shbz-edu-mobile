// Ported from the site (tests/student-overview.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { buildStudentOverview, lessonHistoryForModel, resolveWorkingLevel, type OverviewInput } from "@/domain/student-overview";

// Вторник, 1 декабря 2026, 12:00 по Москве.
const NOW = new Date("2026-12-01T12:00:00+03:00");
const daysAgo = (days: number, hour = 10) => new Date(NOW.getTime() - days * 86_400_000 + (hour - 12) * 3_600_000);

type Status = "GREEN" | "YELLOW" | "RED" | null;
const num = (number: string, status: Status = null, changedDaysAgo: number | null = null) => ({
  number,
  status,
  statusChangedAt: changedDaysAgo === null ? null : daysAgo(changedDaysAgo)
});

function input(overrides: Partial<OverviewInput> = {}): OverviewInput {
  return {
    now: NOW,
    speed: 6,
    topics: [],
    errorProfile: [],
    errorKinds: [],
    recentMistakes: [],
    lessonHistory: [],
    homeworkHistory: [],
    attendance: [],
    activityTimes: [],
    lastActivityAt: null,
    ...overrides
  };
}

test("пустой ученик: данных нет — сводка это честно говорит", () => {
  const overview = buildStudentOverview(input({ speed: null, topics: [{ id: "t", title: "Логарифмы", numbers: [num("281001")] }] }));

  assert.equal(overview.isEmpty, true);
  assert.deepEqual(overview.current.topics, []);
  assert.equal(overview.level.cleanPercent, null);
  assert.equal(overview.level.lessonAverage, null);
  assert.equal(overview.discipline.daysSinceActivity, null);
  assert.equal(overview.discipline.activeDays30, 0);
});

test("что решает сейчас: темы по свежести, уровень и прогресс", () => {
  const overview = buildStudentOverview(
    input({
      topics: [
        {
          id: "logs",
          title: "Логарифмы",
          numbers: [num("281001", "GREEN", 9), num("281002", "YELLOW", 8), num("281003", "RED", 8), num("282001"), num("283001")]
        },
        { id: "percent", title: "Проценты", numbers: [num("051001", "GREEN", 2), num("052001", "GREEN", 1), num("053001")] },
        { id: "untouched", title: "Тригонометрия", numbers: [num("301001")] }
      ]
    })
  );

  // Тема, с которой работал вчера, стоит первой; нетронутая тема в список не попадает.
  assert.deepEqual(
    overview.current.topics.map((topic) => topic.title),
    ["Проценты", "Логарифмы"]
  );

  const [percent, logs] = overview.current.topics;
  assert.equal(percent.workingLevel, 2);
  assert.equal(percent.maxSolvedLevel, 2);
  assert.equal(percent.solvedPercent, 67);
  assert.equal(percent.daysSinceActivity, 1);
  assert.equal(logs.workingLevel, 1);
  assert.equal(logs.maxSolvedLevel, 1);
  assert.deepEqual([logs.green, logs.yellow, logs.red, logs.total], [1, 1, 1, 5]);
});

test("рабочий уровень темы — уровень последних отметок; следующий номер сводка не называет", () => {
  // Решал только третий уровень: базовый он уже знает.
  const onlyHard = [num("051001"), num("051002"), num("052001"), num("053001", "GREEN", 3), num("053002", "RED", 2), num("053003")];
  assert.equal(resolveWorkingLevel(onlyHard), 3);

  // Учитель вернул ученика на уровень ниже — считаем от последних отметок, а не от максимума.
  const steppedBack = [num("051001", "GREEN", 30), num("052001", "GREEN", 1), num("052002"), num("053001", "GREEN", 20)];
  assert.equal(resolveWorkingLevel(steppedBack), 2);

  // Проверка ДЗ отметила номера одним моментом — берём уровень повыше.
  assert.equal(resolveWorkingLevel([num("051001", "GREEN", 1), num("053001", "GREEN", 1)]), 3);

  // Номера без уровня в коде или без отметок — уровня нет.
  assert.equal(resolveWorkingLevel([num("1", "GREEN", 1), num("2")]), null);
  assert.equal(resolveWorkingLevel([num("051001"), num("052001")]), null);

  const overview = buildStudentOverview(input({ topics: [{ id: "f", title: "Дроби", numbers: onlyHard }] }));
  const [topic] = overview.current.topics;
  assert.deepEqual([topic.workingLevel, topic.maxSolvedLevel], [3, 3]);
  // Что решать дальше, определяет учитель: «следующего номера» в сводке нет.
  assert.equal("nextNumber" in topic, false);
});

test("уровень и темп: доля решённого верно, решено по неделям, среднее на занятие", () => {
  const overview = buildStudentOverview(
    input({
      topics: [
        {
          id: "logs",
          title: "Логарифмы",
          numbers: [
            num("281001", "GREEN", 0),
            num("281002", "GREEN", 1),
            num("281003", "YELLOW", 9),
            num("281004", "RED", 9),
            num("281005", "GREEN", 40)
          ]
        }
      ],
      lessonHistory: [
        { title: "Урок 2", date: daysAgo(1), topics: ["Логарифмы"], total: 6, solved: 3, partial: 1, notSolved: 2, skipped: 0, unmarked: 0 },
        { title: "Урок 1", date: daysAgo(8), topics: ["Логарифмы"], total: 4, solved: 2, partial: 0, notSolved: 0, skipped: 2, unmarked: 0 },
        // Урок без единой отметки (ещё не прошёл) в среднее не идёт.
        { title: "Будущий", date: daysAgo(0), topics: [], total: 5, solved: 0, partial: 0, notSolved: 0, skipped: 0, unmarked: 5 }
      ]
    })
  );

  assert.deepEqual([overview.level.green, overview.level.yellow, overview.level.red], [3, 1, 1]);
  assert.equal(overview.level.cleanPercent, 60);
  assert.equal(overview.level.solvedLast7Days, 2);
  assert.equal(overview.level.solvedLast30Days, 3);
  assert.equal(overview.level.solvedByWeek.length, 4);
  // Текущая неделя (с понедельника 30 ноября): сегодня и вчера.
  assert.equal(overview.level.solvedByWeek.at(-1), 2);
  assert.equal(
    overview.level.solvedByWeek.reduce((sum, count) => sum + count, 0),
    3
  );
  assert.deepEqual(overview.level.lessonAverage, { lessons: 2, total: 5, solved: 3 });
  assert.equal(overview.weak.lessonNotSolved, 2);
});

test("среднее за занятие: занятие, где решения ещё не отмечены, не считается — непроверенное не «не решено»", () => {
  const lesson = { title: "Урок", date: daysAgo(1), topics: ["Логарифмы"], total: 7, solved: 2, partial: 0, notSolved: 0, skipped: 0, unmarked: 5 };
  const marked = { ...lesson, date: daysAgo(8), solved: 5, partial: 1, notSolved: 1, unmarked: 0 };

  assert.equal(buildStudentOverview(input({ lessonHistory: [lesson] })).level.lessonAverage, null);
  assert.deepEqual(buildStudentOverview(input({ lessonHistory: [lesson, marked] })).level.lessonAverage, { lessons: 1, total: 7, solved: 6 });
});

test("ошибки и слабые места: свёртка ошибок, темы с красными, разборы", () => {
  const overview = buildStudentOverview(
    input({
      topics: [
        { id: "a", title: "Проценты", numbers: [num("051001", "RED", 3), num("051002", "RED", 3), num("051003", "GREEN", 3)] },
        { id: "b", title: "Логарифмы", numbers: [num("281001", "RED", 5)] },
        { id: "c", title: "Степени", numbers: [num("111001", "GREEN", 5)] }
      ],
      errorProfile: [
        { topic: "Логарифмы", conceptual: 4, technical: 1, incomplete: 0, checks: 2 },
        { topic: "Проценты", conceptual: 0, technical: 2, incomplete: 1, checks: 1 }
      ],
      errorKinds: [
        { kind: "ARITHMETIC", count: 1 },
        { kind: "FORMULA", count: 4 },
        { kind: "SIGN", count: 2 },
        { kind: "INCOMPLETE", count: 1 },
        { kind: "BRACKETS", count: 0 },
        { kind: "METHOD", count: 1 }
      ],
      recentMistakes: [
        { topic: "Логарифмы", number: "281001", note: " Путает основание и аргумент " },
        { topic: "Проценты", number: "051001", note: null },
        { topic: "Проценты", number: "051002", note: "Считает процент от нового числа" }
      ]
    })
  );

  // Ошибки названы конкретным видом, от частых к редким; не больше четырёх, нулевые не идут.
  assert.deepEqual(overview.weak.mistakes, [
    { kind: "FORMULA", count: 4 },
    { kind: "SIGN", count: 2 },
    { kind: "ARITHMETIC", count: 1 },
    { kind: "INCOMPLETE", count: 1 }
  ]);
  assert.deepEqual(overview.weak.errorTopics, [
    { topic: "Логарифмы", count: 5 },
    { topic: "Проценты", count: 3 }
  ]);
  assert.deepEqual(overview.weak.redTopics, [
    { id: "a", title: "Проценты", red: 2 },
    { id: "b", title: "Логарифмы", red: 1 }
  ]);
  assert.deepEqual(
    overview.weak.notes.map((entry) => entry.note),
    ["Путает основание и аргумент", "Считает процент от нового числа"]
  );
});

test("дисциплина: посещаемость и ДЗ за два месяца, активные дни за 30", () => {
  const overview = buildStudentOverview(
    input({
      // Последняя отметка давно, а вчера было занятие без номеров: «занимался» — это не только отметки.
      topics: [{ id: "a", title: "Проценты", numbers: [num("051004", "GREEN", 45)] }],
      activityTimes: [daysAgo(1, 9), daysAgo(1), daysAgo(4)],
      lastActivityAt: daysAgo(1),
      attendance: [
        { startsAt: daysAgo(2), attendance: "PRESENT" },
        { startsAt: daysAgo(9), attendance: "LATE" },
        { startsAt: daysAgo(16), attendance: "ABSENT" },
        { startsAt: daysAgo(23), attendance: "EXCUSED" },
        // Не отмечено, слишком давно и ещё не прошло — в сводку не идут.
        { startsAt: daysAgo(30), attendance: "UNKNOWN" },
        { startsAt: daysAgo(90), attendance: "PRESENT" },
        { startsAt: daysAgo(-2), attendance: "PRESENT" }
      ],
      homeworkHistory: [
        // Срок ещё не прошёл: текущее ДЗ «в процессе» в дисциплине считается, но не как просроченное.
        { topic: "Проценты", issuedAt: daysAgo(1), deadlineAt: daysAgo(-5), total: 5, green: 1, yellow: 0, red: 0, untouched: 4 },
        { topic: "Проценты", issuedAt: daysAgo(10), deadlineAt: daysAgo(3), total: 4, green: 3, yellow: 1, red: 0, untouched: 0 },
        { topic: "Логарифмы", issuedAt: daysAgo(20), deadlineAt: daysAgo(13), total: 4, green: 1, yellow: 0, red: 1, untouched: 2 },
        { topic: "Логарифмы", issuedAt: daysAgo(30), deadlineAt: daysAgo(23), total: 3, green: 0, yellow: 0, red: 0, untouched: 3 }
      ]
    })
  );

  assert.deepEqual(overview.discipline.attendance, { present: 1, late: 1, absent: 1, excused: 1, total: 4 });
  assert.deepEqual(overview.discipline.homework, { total: 4, done: 1, partial: 2, untouched: 1, overdue: 2 });
  // Вчера (дважды за день) и 4 дня назад.
  assert.equal(overview.discipline.activeDays30, 2);
  assert.equal(overview.discipline.daysSinceActivity, 1);
  // [MOBILE] The instant goes to the client, which counts the days itself.
  assert.deepEqual(overview.discipline.lastActivityAt, daysAgo(1));
  assert.deepEqual(
    overview.current.homeworks.map((entry) => [entry.state, entry.overdue]),
    [
      ["partial", false],
      ["done", false],
      ["partial", true]
    ]
  );
  assert.equal(overview.isEmpty, false);
});

test("buildStudentOverview: одно начатое ДЗ со сроком впереди — «частично», а не пустая дисциплина", () => {
  const overview = buildStudentOverview(
    input({
      homeworkHistory: [
        { topic: "Одночлены", issuedAt: daysAgo(2), deadlineAt: daysAgo(-5), total: 6, green: 2, yellow: 0, red: 0, untouched: 4 },
        { topic: "Дроби", issuedAt: daysAgo(12), deadlineAt: daysAgo(5), total: 4, green: 4, yellow: 0, red: 0, untouched: 0 },
        // Только «не решил» — за ДЗ уже брался, это тоже «частично».
        { topic: "Дроби", issuedAt: daysAgo(20), deadlineAt: null, total: 3, green: 0, yellow: 0, red: 1, untouched: 2 },
        // Срок был больше двух месяцев назад — в сводку не идёт.
        { topic: "Проценты", issuedAt: daysAgo(100), deadlineAt: daysAgo(90), total: 3, green: 0, yellow: 0, red: 0, untouched: 3 }
      ]
    })
  );

  // Просроченных нет: у начатых ДЗ срок впереди или не задан.
  assert.deepEqual(overview.discipline.homework, { total: 3, done: 1, partial: 2, untouched: 0, overdue: 0 });
});

test("buildStudentOverview: «ДЗ за 2 месяца» — все ДЗ, сколько бы их ни было; в «Решает сейчас» — последние", () => {
  const overview = buildStudentOverview(
    input({
      homeworkHistory: Array.from({ length: 17 }, (_, index) => ({
        topic: `Тема ${index + 1}`,
        issuedAt: daysAgo(index * 3 + 5),
        deadlineAt: daysAgo(index * 3 + 2),
        total: 8,
        green: 0,
        yellow: 0,
        red: 0,
        untouched: 8
      }))
    })
  );

  assert.deepEqual(overview.discipline.homework, { total: 17, done: 0, partial: 0, untouched: 17, overdue: 17 });
  assert.deepEqual(overview.current.homeworks.map((entry) => entry.topic), ["Тема 1", "Тема 2", "Тема 3"]);
});

test("hasWorkFacts: новому ученику выдали ДЗ и назначили урок — фактов о работе ещё нет", () => {
  const fresh = input({
    speed: null,
    topics: [{ id: "t", title: "Линейные уравнения", numbers: [num("112"), num("113"), num("118")] }],
    homeworkHistory: [
      { topic: "Линейные уравнения", issuedAt: daysAgo(0), deadlineAt: daysAgo(-3), total: 3, green: 0, yellow: 0, red: 0, untouched: 3 }
    ],
    // Урок начался, итогов ещё нет.
    lessonHistory: [
      { title: "Урок", date: daysAgo(0), topics: ["Линейные уравнения"], total: 2, solved: 0, partial: 0, notSolved: 0, skipped: 0, unmarked: 2 }
    ]
  });
  const overview = buildStudentOverview(fresh);

  // Сводка показывает ДЗ и урок, а резюме ИИ писать не о чем.
  assert.equal(overview.isEmpty, false);
  assert.equal(overview.hasWorkFacts, false);

  // Любой настоящий факт включает резюме.
  const withMark = buildStudentOverview({
    ...fresh,
    topics: [{ id: "t", title: "Линейные уравнения", numbers: [num("112", "RED", 0), num("113"), num("118")] }]
  });
  assert.equal(withMark.hasWorkFacts, true);

  const overdue = buildStudentOverview({
    ...fresh,
    homeworkHistory: [
      { topic: "Линейные уравнения", issuedAt: daysAgo(5), deadlineAt: daysAgo(1), total: 3, green: 0, yellow: 0, red: 0, untouched: 3 }
    ]
  });
  assert.equal(overdue.hasWorkFacts, true);

  const lessonWithResults = buildStudentOverview({
    ...fresh,
    lessonHistory: [
      { title: "Урок", date: daysAgo(1), topics: ["Линейные уравнения"], total: 2, solved: 0, partial: 0, notSolved: 0, skipped: 2, unmarked: 0 }
    ]
  });
  assert.equal(lessonWithResults.hasWorkFacts, true);

  const attended = buildStudentOverview({ ...fresh, attendance: [{ startsAt: daysAgo(1), attendance: "ABSENT" }] });
  assert.equal(attended.hasWorkFacts, true);
});

test("lessonHistoryForModel: модели уходит история без названий — они только для показа, в них бывает имя ученика", () => {
  const startsAt = new Date("2026-12-09T10:18:00+03:00");
  const [entry] = lessonHistoryForModel([
    {
      title: "Maths, Wednesday 10:18",
      titleSource: { autoTitle: true, subject: "MATH", startsAt },
      date: startsAt,
      topics: ["Линейные уравнения"],
      total: 2,
      solved: 1,
      partial: 1,
      notSolved: 0,
      skipped: 0,
      unmarked: 0
    }
  ]);

  for (const shown of ["title", "titleSource", "nameNearTime"]) assert.equal(shown in entry, false, shown);
  assert.equal(entry.total, 2);
});

test("занятие без номеров — тоже занятие: в «Последних» оно есть, в материал для ИИ и средние не идёт", () => {
  const withNumbers = {
    title: "Разбор", date: daysAgo(5), topics: ["Логарифмы"], total: 4, solved: 3, partial: 0, notSolved: 1, skipped: 0, unmarked: 0
  };
  const overview = buildStudentOverview(
    input({
      lessonHistory: [withNumbers],
      lessonsWithoutNumbers: [
        { title: "У доски", date: daysAgo(1) },
        { title: "Давнее", date: daysAgo(30) }
      ]
    })
  );

  assert.deepEqual(overview.current.lessons.map((lesson) => [lesson.title, lesson.total]), [["У доски", 0], ["Разбор", 4], ["Давнее", 0]]);
  assert.deepEqual(overview.current.lessonsWithNumbers, [withNumbers]);
  assert.deepEqual(overview.level.lessonAverage, { lessons: 1, total: 4, solved: 3 });
  // Кроме таких занятий, об ученике ничего нет — рассказать уже есть о чём.
  assert.equal(buildStudentOverview(input({ lessonsWithoutNumbers: [{ title: "У доски", date: daysAgo(1) }] })).isEmpty, false);
});
