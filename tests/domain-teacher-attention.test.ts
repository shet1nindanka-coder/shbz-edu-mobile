// Ported from the site (tests/teacher-attention.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { HomeworkNumberStatus } from "@/domain/enums";
import { en } from "@/lib/i18n/dictionaries/en";
import { ru } from "@/lib/i18n/dictionaries/ru";
import {
  buildAttentionQueue,
  describeAttentionItem,
  describeWaitingLine,
  isLessonDoubtAwaitingTeacher,
  shortStudentNames,
  summarizeCalls,
  summarizeStudentAttention,
  type AttentionHomeworkInput,
  type AttentionStudentInput
} from "@/domain/teacher-attention";

// Пятница, 13 ноября 2026, 02:49 по Москве.
const NOW = Date.parse("2026-11-13T02:49:00+03:00");
const DUE_OCT_23 = "2026-10-23T20:00:00+03:00";
const { GREEN, YELLOW, RED } = HomeworkNumberStatus;

type Status = HomeworkNumberStatus | null;


function homework(
  topicTitle: string,
  deadlineAt: string | null,
  statuses: Status[],
  extra: {
    check?: AttentionHomeworkInput["latestCheck"];
    changedAt?: (string | null)[];
    createdAt?: string;
    handedIn?: boolean;
  } = {}
): AttentionHomeworkInput {
  return {
    topicTitle,
    createdAt: extra.createdAt ?? "2026-10-17T12:00:00+03:00",
    deadlineAt,
    numbers: statuses.map((status, index) => ({
      homeworkNumberId: `${topicTitle}-${index + 1}`,
      status,
      statusChangedAt: extra.changedAt?.[index] ?? null
    })),
    latestCheck: extra.check ?? null,
    handedIn: extra.handedIn
  };
}

function student(id: string, name: string, extra: Partial<AttentionStudentInput> = {}): AttentionStudentInput {
  return { id, name, homeworks: [], redCount: 0, lessonReview: null, ...extra };
}

// Как в сиде аудита: у Кирилла три ДЗ не решены к сроку, у Полины и Даши — одно.
const kirill = student("kirill", "Кирилл Тестовый", {
  redCount: 3,
  homeworks: [
    homework("Линейные уравнения", DUE_OCT_23, [RED, YELLOW, GREEN, GREEN]),
    homework("Квадратные функции", "2026-11-04T20:00:00+03:00", [YELLOW, RED, GREEN, RED]),
    homework("Квадратные функции", "2026-11-09T20:36:00+03:00", [YELLOW, RED, GREEN])
  ]
});
const polina = student("polina", "Полина Тестовая", {
  redCount: 1,
  lessonReview: { count: 1, lessonId: "rd_live_group" },
  homeworks: [
    homework("Линейные уравнения", DUE_OCT_23, [GREEN, GREEN, GREEN, RED]),
    homework("Квадратные функции", "2026-11-04T20:00:00+03:00", [GREEN, GREEN, GREEN, YELLOW])
  ]
});
const dasha = student("dasha", "Даша Тестовая", {
  redCount: 1,
  homeworks: [homework("Линейные уравнения", DUE_OCT_23, [RED, GREEN, GREEN, YELLOW])]
});
const artem = student("artem", "Артём Тестовый", {
  homeworks: [homework("Линейные уравнения", DUE_OCT_23, [GREEN, GREEN, GREEN, YELLOW])]
});
// Как в сиде: все четверо созданы в один день, звонков ещё не было — 42 дня, «пора позвонить».
const calls = ["Артём Тестовый", "Даша Тестовая", "Кирилл Тестовый", "Полина Тестовая"].map((studentName) => ({
  studentName,
  state: "due" as const,
  daysSinceAnchor: 42
}));

test("summarizeStudentAttention: просрочка — по самому давнему ДЗ, дни по московскому календарю", () => {
  const item = summarizeStudentAttention(kirill, NOW);

  assert.equal(item?.reason, "overdue");
  assert.equal(item?.level, "danger");
  assert.deepEqual(item?.overdue, { count: 3, days: 21, topicTitle: "Линейные уравнения", solved: 3, total: 4 });
  assert.equal(item?.red, 3);
  assert.equal(item?.inProgress, 0);
});

test("summarizeStudentAttention: выполненное ДЗ с прошедшим сроком — не сигнал, ученик без сигналов не в очереди", () => {
  assert.equal(summarizeStudentAttention(artem, NOW), null);
});

test("summarizeStudentAttention: сданное вовремя после срока не просрочено, но из очереди не пропадает", () => {
  const sent = homework("Дроби", DUE_OCT_23, [null, null, GREEN, RED], { handedIn: true });
  const item = summarizeStudentAttention(student("a", "Алла", { homeworks: [sent] }), NOW);

  assert.deepEqual([item?.reason, item?.level, item?.overdue, item?.review, item?.reviewLessonId], ["review", "warn", null, 3, null]);
  assert.equal(describeAttentionItem(item!, "ru", ru.teacherHome).chip, "на проверку · 3 номера");
  assert.equal(describeAttentionItem(item!, "ru", ru.teacherHome).href, "/teacher/students/a/review");
  // Учитель всё отметил — ждать нечего.
  const marked = homework("Дроби", DUE_OCT_23, [GREEN, YELLOW, GREEN, GREEN], { handedIn: true });
  assert.equal(summarizeStudentAttention(student("a", "Алла", { homeworks: [marked] }), NOW), null);
});

test("summarizeStudentAttention: поздний вечер вчера по Москве — уже 1 день, сегодняшний срок — 0", () => {
  const lateYesterday = student("a", "А", { homeworks: [homework("Т", "2026-11-12T23:30:00+03:00", [RED])] });
  const earlierToday = student("b", "Б", { homeworks: [homework("Т", "2026-11-13T00:10:00+03:00", [null])] });

  assert.equal(summarizeStudentAttention(lateYesterday, NOW)?.overdue?.days, 1);
  assert.equal(summarizeStudentAttention(earlierToday, NOW)?.overdue?.days, 0);
});

test("summarizeStudentAttention: «не уверен» ждёт учителя, пока статус номера не меняли после проверки", () => {
  const check = {
    status: "DONE",
    checkedAt: "2026-11-12T18:00:00+03:00",
    results: [
      { homeworkNumberId: "Т-1", verdict: "UNCERTAIN" },
      { homeworkNumberId: "Т-2", verdict: "UNCERTAIN" },
      { homeworkNumberId: "Т-3", verdict: "CORRECT" }
    ]
  };
  const due = "2026-11-20T20:00:00+03:00";
  // № 1 не отмечен, № 2 красный ещё до проверки — оба сомнения ждут учителя.
  const waiting = student("a", "А", {
    homeworks: [homework("Т", due, [null, RED, GREEN], { check, changedAt: [null, "2026-11-01T10:00:00+03:00", null] })]
  });
  // Учитель поставил статусы после проверки — сомнений больше нет.
  const resolved = student("b", "Б", {
    homeworks: [
      homework("Т", due, [RED, RED, GREEN], { check, changedAt: ["2026-11-12T19:00:00+03:00", "2026-11-12T19:01:00+03:00", null] })
    ]
  });
  // Идёт перепроверка: старые сомнения не считаются, как в списках ДЗ.
  const rechecking = student("c", "В", {
    homeworks: [homework("Т", due, [null, null, GREEN], { check: { ...check, status: "CHECKING", checkedAt: null } })]
  });

  const item = summarizeStudentAttention(waiting, NOW);

  assert.equal(item?.reason, "review");
  assert.equal(item?.level, "warn");
  assert.equal(item?.review, 2);
  assert.equal(item?.inProgress, 1);
  // Сомнения в ДЗ разбираются в карточке ученика, а не на доске урока.
  assert.equal(item?.reviewLessonId, null);
  assert.equal(summarizeStudentAttention(resolved, NOW), null);
  assert.equal(summarizeStudentAttention(rechecking, NOW), null);
});

test("summarizeStudentAttention: сомнения только на уроке — строка ведёт на доску урока", () => {
  const item = summarizeStudentAttention(student("a", "А", { lessonReview: { count: 2, lessonId: "lesson-1" } }), NOW);

  assert.equal(item?.reason, "review");
  assert.equal(item?.review, 2);
  assert.equal(item?.reviewLessonId, "lesson-1");
  assert.equal(describeAttentionItem(item!, "ru", ru.teacherHome).href, "/teacher/lessons/lesson-1");
});

test("summarizeStudentAttention: только красные номера — сигнал без срочности", () => {
  const item = summarizeStudentAttention(student("a", "А", { redCount: 2 }), NOW);

  assert.equal(item?.reason, "red");
  assert.equal(item?.level, "none");
});

test("isLessonDoubtAwaitingTeacher: урок идёт или итоги закрыты — ждёт; кончился без закрытия — нет", () => {
  const startsAt = "2026-11-13T01:22:00+03:00";
  const lesson = { status: "ACTIVE", startsAt, durationMinutes: 90, finishedAt: null };

  // Идёт 87-я минута: учитель отмечает номер на доске.
  assert.equal(isLessonDoubtAwaitingTeacher(lesson, NOW), true);
  // Кончился по расписанию, но ученики ещё досдают (20 минут после конца) — урок открыт.
  assert.equal(isLessonDoubtAwaitingTeacher(lesson, Date.parse("2026-11-13T02:53:00+03:00")), true);
  // Вышло и время на досдачу, итоги ещё не закрыты: закрытие само поставит «не решил».
  assert.equal(isLessonDoubtAwaitingTeacher(lesson, Date.parse("2026-11-13T03:13:00+03:00")), false);
  // Итоги закрыты, а проверка вернулась позже с «не уверен» — итог за учителем.
  assert.equal(
    isLessonDoubtAwaitingTeacher({ ...lesson, status: "FINISHED" }, Date.parse("2026-11-13T03:10:00+03:00")),
    true
  );
  // Завершён досрочно, но закрытие не дошло до конца — тоже решит само.
  assert.equal(isLessonDoubtAwaitingTeacher({ ...lesson, finishedAt: "2026-11-13T02:00:00+03:00" }, NOW), false);
});

test("isLessonDoubtAwaitingTeacher: решение без проверки ИИ ждёт учителя всегда — закрытие занятия его не трогает", () => {
  const lesson = { status: "ACTIVE", startsAt: "2026-11-13T01:22:00+03:00", durationMinutes: 90, finishedAt: null };
  const closedNotYet = Date.parse("2026-11-13T03:13:00+03:00");

  assert.equal(isLessonDoubtAwaitingTeacher(lesson, closedNotYet), false);
  assert.equal(isLessonDoubtAwaitingTeacher(lesson, closedNotYet, true), true);
});

test("summarizeCalls: просроченные звонки важнее «пора позвонить», имена по первому слову", () => {
  assert.equal(summarizeCalls([{ studentName: "Артём Тестовый", state: "ok", daysSinceAnchor: 3 }]), null);
  assert.deepEqual(summarizeCalls(calls), {
    kind: "calls",
    level: "warn",
    due: 4,
    overdue: 0,
    names: ["Артём", "Даша", "Кирилл", "Полина"]
  });

  const mixed = summarizeCalls([
    { studentName: "Артём Тестовый", state: "due", daysSinceAnchor: 31 },
    { studentName: "Кирилл Тестовый", state: "overdue", daysSinceAnchor: 50 }
  ]);

  assert.equal(mixed?.level, "danger");
  assert.deepEqual(mixed?.names, ["Кирилл", "Артём"]);
});

test("summarizeCalls: внутри срочности первыми — дольше всех без звонка, при равенстве порядок входа", () => {
  const item = summarizeCalls([
    { studentName: "Артём Тестовый", state: "due", daysSinceAnchor: 31 },
    { studentName: "Борис Тестовый", state: "due", daysSinceAnchor: 40 },
    { studentName: "Вера Тестовая", state: "overdue", daysSinceAnchor: 46 },
    { studentName: "Глеб Тестовый", state: "overdue", daysSinceAnchor: 60 },
    { studentName: "Даша Тестовая", state: "due", daysSinceAnchor: 31 }
  ]);

  assert.deepEqual(item?.names, ["Глеб", "Вера", "Борис", "Артём", "Даша"]);
});

test("buildAttentionQueue: сначала просрочка (дни, затем красные), сомнения ИИ, звонки в конце своей срочности", () => {
  const reviewOnly = student("vera", "Вера", { lessonReview: { count: 1, lessonId: "l" } });
  const redOnly = student("boris", "Борис", { redCount: 5 });
  const fresher = student("gleb", "Глеб", {
    redCount: 9,
    homeworks: [homework("Т", "2026-11-11T20:00:00+03:00", [RED])]
  });
  const queue = buildAttentionQueue([redOnly, artem, dasha, reviewOnly, fresher, polina, kirill], calls, NOW);

  assert.deepEqual(
    queue.map((item) => (item.kind === "calls" ? "calls" : item.id)),
    // Кирилл, Полина, Даша — по 21 дню: больше красных выше, при равенстве — сомнения ИИ.
    ["kirill", "polina", "dasha", "gleb", "vera", "calls", "boris"]
  );
});

test("buildAttentionQueue: просроченные звонки — среди срочного, но после учеников", () => {
  const queue = buildAttentionQueue(
    [dasha, student("vera", "Вера", { redCount: 1 })],
    [{ studentName: "Вера", state: "overdue", daysSinceAnchor: 50 }],
    NOW
  );

  assert.deepEqual(
    queue.map((item) => (item.kind === "calls" ? "calls" : item.id)),
    ["dasha", "calls", "vera"]
  );
});

test("describeAttentionItem: подписи строк по-русски", () => {
  const [kirillRow, polinaRow, dashaRow, callsRow] = buildAttentionQueue([kirill, polina, dasha, artem], calls, NOW).map(
    (item) => describeAttentionItem(item, "ru", ru.teacherHome)
  );

  assert.deepEqual(kirillRow, {
    key: "kirill",
    // «Требует внимания» ведёт на проверку ДЗ: первая вкладка ученика теперь «Об ученике».
    href: "/teacher/students/kirill/review",
    level: "danger",
    title: "Кирилл Тестовый",
    chip: "ДЗ просрочено · 21 дн.",
    chipTone: "red",
    details: ["3 ДЗ просрочены", "3 номера не решены"]
  });
  // Не больше трёх фактов: группа уходит первой; «решено 3 из 4» склеено неразрывными пробелами.
  // Сомнение с занятия названо местом: строка ведёт в карточку ученика, а отметить номер можно на доске.
  // Тот же сигнал, что у чипа «на проверку», назван так же.
  assert.deepEqual(polinaRow.details, ["«Линейные уравнения»: решено\u00a03\u00a0из\u00a04", "1 номер с занятия на\u00a0проверку", "1 номер не решён"]);
  assert.equal(polinaRow.href, "/teacher/students/polina/review");
  assert.deepEqual(dashaRow.details, ["«Линейные уравнения»: решено\u00a03\u00a0из\u00a04", "1 номер не решён"]);
  assert.deepEqual(callsRow, {
    key: "calls",
    href: "/teacher/calls",
    level: "warn",
    title: "Звонки родителям",
    chip: "пора позвонить · 4",
    chipTone: "yellow",
    details: ["Артём, Даша, Кирилл и ещё 1"]
  });
});

test("describeAttentionItem: главная причина — в чипе, в подробностях не повторяется", () => {
  const review = summarizeStudentAttention(student("a", "А", { redCount: 2, lessonReview: { count: 3, lessonId: "l" } }), NOW)!;
  const red = summarizeStudentAttention(student("b", "Б", { redCount: 1 }), NOW)!;
  const today = summarizeStudentAttention(student("c", "В", { homeworks: [homework("Т", "2026-11-13T00:10:00+03:00", [null])] }), NOW)!;

  assert.deepEqual(
    [describeAttentionItem(review, "ru", ru.teacherHome).chip, describeAttentionItem(review, "ru", ru.teacherHome).details],
    ["на проверку · 3 номера", ["2 номера не решены"]]
  );
  assert.equal(describeAttentionItem(review, "ru", ru.teacherHome).chipTone, "yellow");
  assert.deepEqual(
    [describeAttentionItem(red, "ru", ru.teacherHome).chip, describeAttentionItem(red, "ru", ru.teacherHome).details],
    ["не решено · 1", []]
  );
  assert.equal(describeAttentionItem(today, "ru", ru.teacherHome).chip, "ДЗ просрочено");
});

test("describeAttentionItem: подробности — не больше трёх фактов по приоритету, сомнения в ДЗ без «с урока»", () => {
  const check = {
    status: "DONE",
    checkedAt: "2026-11-01T18:00:00+03:00",
    results: [{ homeworkNumberId: "Новая-1", verdict: "UNCERTAIN" }]
  };
  const busy = summarizeStudentAttention(
    student("a", "А", {
      redCount: 4,
      homeworks: [
        homework("Старая", DUE_OCT_23, [RED, null]),
        homework("Новая", "2026-11-20T20:00:00+03:00", [null, GREEN], { check })
      ]
    }),
    NOW
  )!;

  assert.equal(busy.inProgress, 1);
  // «1 ДЗ в работе» не помещается: подробности — одна строка.
  assert.deepEqual(describeAttentionItem(busy, "ru", ru.teacherHome).details, [
    "«Старая»: решено\u00a00\u00a0из\u00a02",
    "1 номер на\u00a0проверку",
    "4 номера не решены"
  ]);
});

test("describeWaitingLine: в «Срочном» — что отложено, до трёх названий; без фильтра — null", () => {
  const rows = buildAttentionQueue(
    [
      kirill,
      student("boris", "Борис Тестовый", { redCount: 2 }),
      student("vera", "Вера Тестовая", { lessonReview: { count: 1, lessonId: "l" } })
    ],
    calls,
    NOW
  ).map((item) => describeAttentionItem(item, "ru", ru.teacherHome));

  // Звонки посреди фразы — со строчной, имена учеников — как есть.
  assert.equal(describeWaitingLine(rows, ru.teacherHome), "Остальное может подождать: Вера Тестовая, звонки родителям, Борис Тестовый.");
  assert.equal(
    describeWaitingLine(
      [...rows, { ...rows[1], key: "gleb", title: "Глеб Тестовый" }],
      en.teacherHome
    ),
    "The rest can wait: Вера Тестовая, parent calls, Борис Тестовый and 1 more."
  );
  // Все строки срочные или срочных нет — фильтра нет, и строки тоже.
  assert.equal(describeWaitingLine(rows.slice(0, 1), ru.teacherHome), null);
  assert.equal(describeWaitingLine(rows.slice(1), ru.teacherHome), null);
});

test("describeAttentionItem: подписи по-английски, звонки — просроченные и «пора»", () => {
  const [kirillRow, polinaRow, callsRow] = buildAttentionQueue(
    [kirill, polina],
    [
      { studentName: "Кирилл Тестовый", state: "overdue", daysSinceAnchor: 50 },
      { studentName: "Даша Тестовая", state: "due", daysSinceAnchor: 42 }
    ],
    NOW
  ).map((item) => describeAttentionItem(item, "en", en.teacherHome));

  assert.equal(kirillRow.chip, "Homework overdue · 21 days");
  assert.deepEqual(kirillRow.details, ["3 overdue assignments", "3 problems marked not solved"]);
  assert.deepEqual(polinaRow.details, ["“Линейные уравнения”: 3\u00a0of\u00a04\u00a0solved", "1 lesson problem to\u00a0review", "1 problem marked not solved"]);
  assert.equal(callsRow.chip, "Overdue · 1");
  assert.equal(callsRow.chipTone, "red");
  assert.deepEqual(callsRow.details, ["time to call: 1", "Кирилл, Даша"]);
});

test("shortStudentNames: first word, the full name when the first word repeats", () => {
  assert.deepEqual(shortStudentNames(["Кирилл Тестовый", "Даша А", "Даша Б", " Глеб "]), ["Кирилл", "Даша А", "Даша Б", "Глеб"]);
});

// [MOBILE] Round 9: «на проверку · 4 номера» led to a homework with three of them, and the lesson with the fourth was named nowhere.
test("lessonReview: the lesson that waits is named also while a homework waits beside it", () => {
  const atLesson = { count: 1, lessonId: "lesson-1" };
  const sent = homework("Логарифмы", "2026-11-12T20:00:00+03:00", [GREEN, null, null, null], { handedIn: true });
  const both = summarizeStudentAttention(student("s", "Полина", { lessonReview: atLesson, homeworks: [sent] }), NOW);
  const lesson = summarizeStudentAttention(student("s", "Полина", { lessonReview: atLesson }), NOW);
  const none = summarizeStudentAttention(student("s", "Полина", { lessonReview: { count: 0, lessonId: "lesson-1" }, redCount: 1 }), NOW);

  assert.deepEqual([both?.review, both?.reviewLessonId, both?.lessonReview], [4, null, atLesson]);
  assert.deepEqual([lesson?.review, lesson?.reviewLessonId, lesson?.lessonReview], [1, "lesson-1", atLesson]);
  assert.deepEqual([none?.reviewLessonId, none?.lessonReview], [null, null]);
});
