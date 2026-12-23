// Ported from the site (tests/topic-progress.test.ts): the same cases against the ported module.
// [MOBILE] The site builds dates in the process zone (TZ=Europe/Moscow); here `msk(…)` builds the same Moscow
// wall-clock instants explicitly, so the rules are checked whatever zone the machine runs in.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { statsRanges } from "@/domain/stats-period";
import {
  attentionJourneys,
  buildStudentJourney,
  isTroubleTopic,
  levelUpBetween,
  matchesStudentQuery,
  parseJourneyShow,
  searchJourneys,
  snapshotKey,
  summarizeTopicProgress,
  topicJourneys,
  JOURNEY_PAGE,
  type LevelSnapshots,
  type ProgressStudentInput,
  type ProgressTopic,
  type StudentTopicFacts
} from "@/domain/topic-progress";

/** A Moscow wall-clock instant (UTC+3, no DST); `month` is 0-based like `new Date(…)`. */
function msk(year: number, month: number, day: number, hour = 0, minute = 0) {
  return new Date(Date.UTC(year, month, day, hour - 3, minute));
}

const DAY = 24 * 60 * 60_000;
// Четверг, 10 декабря 2026, 14:20 по Москве.
const NOW = msk(2026, 11, 10, 14, 20);
const ranges = statsRanges({ preset: "month" }, NOW);

function daysAgo(days: number) {
  return new Date(NOW.getTime() - days * DAY);
}

const topics: ProgressTopic[] = [
  { id: "plan", title: "Планиметрия", order: 0, numberCount: 40 },
  { id: "prob", title: "Вероятность", order: 1, numberCount: 30 },
  { id: "log", title: "Логарифмы", order: 2, numberCount: 50 }
];
const topicMap = new Map(topics.map((topic) => [topic.id, topic]));

function facts(overrides: Partial<StudentTopicFacts> & Pick<StudentTopicFacts, "topicId">): StudentTopicFacts {
  return {
    studentId: "s1",
    green: 0,
    yellow: 0,
    red: 0,
    level: null,
    firstAt: daysAgo(30),
    lastAt: daysAgo(20),
    ...overrides
  };
}

function student(overrides: Partial<ProgressStudentInput> = {}): ProgressStudentInput {
  return { id: "s1", name: "Маша", createdAt: daysAgo(120), lastActiveAt: daysAgo(1), attention: [], ...overrides };
}

const noSnapshots: LevelSnapshots = { currentFrom: new Map(), currentTo: null, previousFrom: new Map(), previousTo: null };

test("isTroubleTopic и levelUpBetween", () => {
  assert.equal(isTroubleTopic({ green: 1, yellow: 1, red: 3 }), true);
  assert.equal(isTroubleTopic({ green: 2, yellow: 2, red: 3 }), false);
  assert.equal(isTroubleTopic({ green: 0, yellow: 0, red: 2 }), false);
  assert.deepEqual(levelUpBetween(1, 2), { from: 1, to: 2 });
  // Первое решение в теме — начало, а не подъём уровня.
  assert.equal(levelUpBetween(0, 2), null);
  assert.equal(levelUpBetween(2, 2), null);
});

test("buildStudentJourney: путь по первой работе, начало и «сейчас», трудно, новое и подъём за период", () => {
  const journey = buildStudentJourney({
    student: student(),
    facts: [
      facts({ topicId: "log", green: 2, red: 1, level: 2, firstAt: daysAgo(5), lastAt: daysAgo(1) }),
      facts({ topicId: "plan", green: 18, yellow: 3, red: 1, level: 3, firstAt: daysAgo(60), lastAt: daysAgo(30) }),
      facts({ topicId: "prob", green: 1, red: 4, level: 1, firstAt: daysAgo(40), lastAt: daysAgo(3) }),
      facts({ topicId: "missing" })
    ],
    topics: topicMap,
    ranges,
    snapshots: { ...noSnapshots, currentFrom: new Map([[snapshotKey("s1", "log"), 1]]) }
  });

  assert.deepEqual(
    journey.steps.map((step) => step.topicId),
    ["plan", "prob", "log"]
  );
  assert.equal(journey.start?.topicId, "plan");
  assert.equal(journey.current?.topicId, "log");
  assert.deepEqual(
    journey.steps.map((step) => [step.isCurrent, step.trouble, step.startedInPeriod]),
    [
      [false, false, false],
      [false, true, false],
      [true, false, true]
    ]
  );
  // Уровень в «Логарифмах» на начало месяца был 1, сейчас 2.
  assert.deepEqual(journey.steps[2].levelUp, { from: 1, to: 2 });
  assert.equal(journey.steps[0].levelUp, null);
  assert.deepEqual(journey.lastActiveAt, daysAgo(1));
  assert.equal(journey.needsAttention, false);
});

test("buildStudentJourney: без тем; «ушёл» без других причин — не «требует внимания»", () => {
  const empty = buildStudentJourney({
    student: student({ lastActiveAt: null, attention: [{ kind: "inactive", since: null }] }),
    facts: [],
    topics: topicMap,
    ranges,
    snapshots: noSnapshots
  });

  assert.equal(empty.steps.length, 0);
  assert.equal(empty.start, null);
  assert.equal(empty.current, null);
  assert.equal(empty.needsAttention, false);

  const overdue = buildStudentJourney({
    student: student({ attention: [{ kind: "overdue", count: 1, oldestDeadline: daysAgo(2) }] }),
    facts: [],
    topics: topicMap,
    ranges,
    snapshots: noSnapshots
  });

  assert.equal(overdue.needsAttention, true);
});

test("summarizeTopicProgress: новые темы и подъёмы к прошлому периоду, где сейчас и где застревают", () => {
  const summary = summarizeTopicProgress({
    students: [
      student({ id: "s1", name: "Маша" }),
      student({ id: "s2", name: "Петя", lastActiveAt: daysAgo(2) }),
      // Ушёл давно: в «сейчас» и «застревают» не считается.
      student({ id: "s3", name: "Олег", lastActiveAt: null })
    ],
    facts: [
      facts({ studentId: "s1", topicId: "log", green: 2, level: 2, firstAt: daysAgo(5), lastAt: daysAgo(1) }),
      facts({ studentId: "s1", topicId: "plan", green: 5, level: 3, firstAt: daysAgo(60), lastAt: daysAgo(40) }),
      facts({ studentId: "s2", topicId: "log", green: 1, red: 4, level: 1, firstAt: daysAgo(25), lastAt: daysAgo(2) }),
      facts({ studentId: "s2", topicId: "prob", green: 3, level: 2, firstAt: daysAgo(15), lastAt: daysAgo(3) }),
      facts({ studentId: "s3", topicId: "prob", red: 5, firstAt: daysAgo(200), lastAt: daysAgo(190) }),
      facts({ studentId: "ghost", topicId: "prob", firstAt: daysAgo(2) })
    ],
    topics,
    ranges,
    snapshots: {
      currentFrom: new Map([[snapshotKey("s2", "prob"), 1]]),
      currentTo: null,
      previousFrom: new Map(),
      previousTo: new Map([[snapshotKey("s2", "log"), 1]])
    },
    now: NOW
  });

  // Начали тему в декабре: Маша («Логарифмы»); в 1–10 ноября: Петя («Логарифмы», 15 нояб. — нет; 25 дней назад = 15 нояб.).
  assert.deepEqual(summary.startedTopic, { current: 1, previous: 0, delta: 1, direction: "up" });
  // Подъём в декабре: Петя в «Вероятности» 1 → 2.
  assert.equal(summary.leveledUp.current, 1);
  assert.equal(summary.leveledUp.previous, 0);
  // Таблица тем в порядке банка: работали, сейчас на теме (за 30 дней), дошли до 3 уровня, застряли (из занимавшихся за 60 дней).
  assert.deepEqual(
    summary.topics.map((row) => [row.topicId, row.worked, row.current, row.mastered, row.stuck]),
    [
      ["plan", 1, 0, 1, 0],
      ["prob", 2, 0, 0, 0],
      ["log", 2, 2, 0, 1]
    ]
  );
  assert.equal(summary.journeys.length, 3);
});

test("списки: «Требуют внимания» по срочности, ученики темы, поиск и порции", () => {
  const journey = (input: Partial<ProgressStudentInput>, topicFacts: StudentTopicFacts[] = []) =>
    buildStudentJourney({ student: student(input), facts: topicFacts, topics: topicMap, ranges, snapshots: noSnapshots });
  const journeys = [
    journey({ id: "a", name: "Борис", lastActiveAt: daysAgo(20), attention: [{ kind: "inactive", since: daysAgo(20) }] }, [
      facts({ studentId: "a", topicId: "log", green: 2, level: 2, lastAt: daysAgo(20) })
    ]),
    journey({ id: "b", name: "Анна", lastActiveAt: daysAgo(1), attention: [{ kind: "overdue", count: 1, oldestDeadline: daysAgo(3) }] }, [
      facts({ studentId: "b", topicId: "plan", lastAt: daysAgo(10) }),
      facts({ studentId: "b", topicId: "log", red: 4, lastAt: daysAgo(1) })
    ]),
    journey({ id: "c", name: "Вера", lastActiveAt: null, attention: [{ kind: "inactive", since: null }] }),
    journey({ id: "d", name: "Глеб", lastActiveAt: daysAgo(2) }, [facts({ studentId: "d", topicId: "log", green: 5, level: 3, lastAt: daysAgo(40) }), facts({ studentId: "d", topicId: "prob", lastAt: daysAgo(2) })])
  ];

  // Просрочка срочнее пропажи; «ушёл» больше 60 дней назад без других причин — не в очереди.
  assert.deepEqual(attentionJourneys(journeys, NOW).map((row) => row.id), ["b", "a"]);
  // Ученики темы: сейчас на ней — первыми, потом застрявшие, потом по уровню.
  assert.deepEqual(topicJourneys(journeys, "log").map((row) => row.id), ["b", "a", "d"]);
  assert.deepEqual(topicJourneys(journeys, "plan").map((row) => row.id), ["b"]);
  // Поиск без регистра и «ё», свежие сверху.
  assert.deepEqual(searchJourneys(journeys, "а").map((row) => row.id), ["b", "c"]);
  assert.deepEqual(searchJourneys(journeys, "ГЛЕБ").map((row) => row.id), ["d"]);
  assert.equal(matchesStudentQuery("Королёва Анна", "королева"), true);
  assert.equal(matchesStudentQuery("Королёва Анна", "  анна "), true);
  assert.equal(matchesStudentQuery("Королёва Анна", "петя"), false);
  assert.equal(matchesStudentQuery("Кто угодно", ""), true);
  assert.equal(parseJourneyShow(undefined), JOURNEY_PAGE);
  assert.equal(parseJourneyShow("40"), 40);
  assert.equal(parseJourneyShow("5"), JOURNEY_PAGE);
  assert.equal(parseJourneyShow("100000"), 1000);
});
