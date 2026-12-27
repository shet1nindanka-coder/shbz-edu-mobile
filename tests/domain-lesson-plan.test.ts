// Ported from the site (tests/lesson-plan.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  collectAvailableNumbers,
  editSummary,
  MAX_PLAN_ITEMS,
  MAX_SHORTLIST,
  normalizePlanParams,
  normalizeSpeed,
  parseLessonPlanResponse,
  parseShortlistResponse,
  plannedItemEffect,
  type PlannedItemFact
} from "@/domain/lesson-plan";
import { getDictionary } from "@/i18n/get-dictionary";

function buildNumber(id: string, number: string, displayOrder: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    number,
    displayOrder,
    estimatedMinutes: null,
    conditionLatex: null,
    status: null,
    note: null,
    deadlineAt: null,
    statusChangedAt: null,
    assignedBefore: false,
    attemptedInLesson: false,
    ...extra
  } as never;
}

const context = {
  topics: [
    {
      id: "topic-b",
      title: "Тема Б",
      displayOrder: 2,
      numbers: [buildNumber("n3", "30", 1), buildNumber("n4", "40", 2)]
    },
    {
      id: "topic-a",
      title: "Тема А",
      displayOrder: 1,
      numbers: [
        buildNumber("n2", "20", 2),
        buildNumber("n1", "10", 1, { status: "GREEN", statusChangedAt: new Date() })
      ]
    }
  ],
  excludedNumberIds: [] as string[]
};

test("collectAvailableNumbers excludes lesson/homework numbers and filters topics", () => {
  const withExclusions = { ...context, excludedNumberIds: ["n1", "n4"] };

  const available = collectAvailableNumbers(withExclusions, {});

  assert.deepEqual(
    available.map((entry) => entry.id),
    ["n2", "n3"]
  );

  const filtered = collectAvailableNumbers(context, { topicIds: ["topic-b"] });

  assert.deepEqual(
    filtered.map((entry) => entry.id),
    ["n3", "n4"]
  );
});

test("collectAvailableNumbers is neutral: solved-number exclusion is the context builder's job (excludedNumberIds)", () => {
  // Сама чистая функция статусы не фильтрует — getLessonPlanContext кладёт
  // прорешанные (GREEN/YELLOW) номера в excludedNumberIds, и они отсеиваются
  // как любые другие исключения.
  const available = collectAvailableNumbers(context, {});

  assert.ok(available.some((entry) => entry.id === "n1" && entry.status === "GREEN"));

  const withGreenExcluded = { ...context, excludedNumberIds: ["n1"] };

  assert.ok(!collectAvailableNumbers(withGreenExcluded, {}).some((entry) => entry.id === "n1"));
});

test("collectAvailableNumbers passes assignedBefore through", () => {
  const withFlag = {
    ...context,
    topics: [
      {
        id: "topic-c",
        title: "Тема В",
        displayOrder: 3,
        numbers: [buildNumber("n5", "50", 1, { assignedBefore: true }), buildNumber("n6", "60", 2)]
      }
    ]
  };

  const available = collectAvailableNumbers(withFlag, { topicIds: ["topic-c"] });

  assert.deepEqual(
    available.map((entry) => [entry.id, entry.assignedBefore]),
    [
      ["n5", true],
      ["n6", false]
    ]
  );
});

test("collectAvailableNumbers passes attemptedInLesson through", () => {
  // «Не решил» на уроке: контекст-строитель не кладёт номер в excludedNumberIds
  // и помечает его attemptedInLesson — чистая функция просто пробрасывает флаг.
  const withFlag = {
    ...context,
    topics: [
      {
        id: "topic-d",
        title: "Тема Г",
        displayOrder: 4,
        numbers: [
          buildNumber("n7", "70", 1, { attemptedInLesson: true, status: "RED" }),
          buildNumber("n8", "80", 2)
        ]
      }
    ]
  };

  const available = collectAvailableNumbers(withFlag, { topicIds: ["topic-d"] });

  assert.deepEqual(
    available.map((entry) => [entry.id, entry.attemptedInLesson]),
    [
      ["n7", true],
      ["n8", false]
    ]
  );
});

test("collectAvailableNumbers has stable neutral order: topic order, then number order", () => {
  const available = collectAvailableNumbers(context, {});

  assert.deepEqual(
    available.map((entry) => entry.id),
    ["n1", "n2", "n3", "n4"]
  );
});

test("parseShortlistResponse validates indexes and caps at MAX_SHORTLIST", () => {
  assert.deepEqual(parseShortlistResponse('{"indexes":[2,0,2,99,-1,1]}', 3), [2, 0, 1]);
  assert.deepEqual(parseShortlistResponse("не json", 3), []);
  assert.deepEqual(parseShortlistResponse('{"items":[]}', 3), []);

  const many = JSON.stringify({ indexes: Array.from({ length: 200 }, (_, index) => index) });

  assert.equal(parseShortlistResponse(many, 200).length, MAX_SHORTLIST);
});

test("parseLessonPlanResponse parses payload and keeps the model's order", () => {
  const content = `Вот план:\n\`\`\`json\n${JSON.stringify({
    items: [
      { index: 3, reason: "gap", minutes: 12, comment: "закрываем красный номер" },
      { index: 0, reason: "GAP", minutes: 0, comment: "" },
      { index: 3, reason: "NEW" },
      { index: 7, reason: "NEW" },
      { index: 1, reason: "что-то", minutes: 9999, comment: "x".repeat(500) }
    ],
    summary: "s".repeat(1000)
  })}\n\`\`\``;

  const plan = parseLessonPlanResponse(content, 5);

  assert.deepEqual(
    plan.items.map((item) => item.index),
    [3, 0, 1]
  );
  assert.equal(plan.items[0].reason, "GAP");
  assert.equal(plan.items[1].reason, "GAP");
  assert.equal(plan.items[1].minutes, null);
  assert.equal(plan.items[2].reason, "NEW");
  assert.equal(plan.items[2].minutes, 240);
  assert.equal(plan.items[2].comment.length, 200);
  assert.equal(plan.summary.length, 400);
});

test("parseLessonPlanResponse maps the removed REVIEW reason to NEW", () => {
  // REVIEW убран из подбора: старые ответы модели не должны ломать парсер.
  const plan = parseLessonPlanResponse(JSON.stringify({ items: [{ index: 0, reason: "REVIEW" }] }), 3);

  assert.equal(plan.items[0].reason, "NEW");
});

test("parseLessonPlanResponse caps items and never throws on garbage", () => {
  const many = JSON.stringify({
    items: Array.from({ length: 100 }, (_, index) => ({ index, reason: "NEW" }))
  });

  assert.equal(parseLessonPlanResponse(many, 100).items.length, MAX_PLAN_ITEMS);
  assert.deepEqual(parseLessonPlanResponse("модель упала", 5), { items: [], extraItems: [], summary: "" });
  assert.deepEqual(parseLessonPlanResponse('{"summary":"без items"}', 5), { items: [], extraItems: [], summary: "" });
});

test("parseLessonPlanResponse splits main and extra parts without duplicates", () => {
  const content = JSON.stringify({
    items: [
      { index: 0, reason: "GAP" },
      { index: 1, reason: "NEW" }
    ],
    extraItems: [
      { index: 1, reason: "NEW" },
      { index: 2, reason: "GAP", minutes: 6 },
      { index: 99, reason: "NEW" }
    ],
    summary: "основная + запас"
  });

  const plan = parseLessonPlanResponse(content, 5);

  assert.deepEqual(plan.items.map((item) => item.index), [0, 1]);
  assert.deepEqual(plan.extraItems.map((item) => item.index), [2]);
  assert.equal(plan.extraItems[0].reason, "GAP");
});

test("normalizePlanParams clamps every field", () => {
  const params = normalizePlanParams({
    title: `  ${"t".repeat(300)}  `,
    durationMinutes: 999,
    topicIds: ["a", "", "b "],
    teacherNote: "n".repeat(1000)
  });

  assert.equal(params.title.length, 200);
  assert.equal(params.durationMinutes, 240);
  assert.deepEqual(params.topicIds, ["a", "b"]);
  assert.equal(params.teacherNote.length, 500);

  const defaults = normalizePlanParams({});

  assert.equal(defaults.durationMinutes, 60);
  assert.equal(defaults.title, "");

  assert.equal(normalizePlanParams({ durationMinutes: 1 }).durationMinutes, 15);
});

test("normalizeSpeed clamps to 1..10 and passes null through", () => {
  assert.equal(normalizeSpeed(0), 1);
  assert.equal(normalizeSpeed(99), 10);
  assert.equal(normalizeSpeed(7), 7);
  assert.equal(normalizeSpeed("щук"), null);
  assert.equal(normalizeSpeed(null), null);
});

// From the site's tests/plan-teacher-request.test.ts (the prompt texts of that file are server-only).
function fact(extra: Partial<PlannedItemFact> = {}): PlannedItemFact {
  return { participantId: "other", result: null, submitted: false, lessonKind: "LESSON", issued: false, ...extra };
}

test("plannedItemEffect: номер чужого урока или невыданного черновика занят, итог урока решает остальное", () => {
  assert.equal(plannedItemEffect(fact()), "excluded");
  assert.equal(plannedItemEffect(fact({ result: "SOLVED" })), "excluded");
  assert.equal(plannedItemEffect(fact({ result: "PARTIAL" })), "excluded");
  assert.equal(plannedItemEffect(fact({ result: "NOT_SOLVED" })), "attempted");
  assert.equal(plannedItemEffect(fact({ result: "SKIPPED" })), "free");
  // Черновик ДЗ, который ещё не выдан, держит свои номера: два черновика не должны совпасть.
  assert.equal(plannedItemEffect(fact({ lessonKind: "HOMEWORK" })), "excluded");
});

test("plannedItemEffect: сданный номер без отметки ждёт учителя две недели, потом снова свободен", () => {
  const forgotten = { submitted: true, result: null };

  assert.equal(plannedItemEffect(fact(forgotten)), "excluded");
  assert.equal(plannedItemEffect(fact({ ...forgotten, longAgo: true })), "free");
  // Давность сама по себе ничего не решает: отмеченное и несданное — по прежним правилам.
  assert.equal(plannedItemEffect(fact({ longAgo: true })), "excluded");
  assert.equal(plannedItemEffect(fact({ ...forgotten, result: "SOLVED", longAgo: true })), "excluded");
  assert.equal(plannedItemEffect(fact({ ...forgotten, lessonKind: "HOMEWORK", longAgo: true })), "excluded");
});

test("plannedItemEffect: выданный черновик ДЗ номер не занимает — правду о нём хранит само ДЗ", () => {
  // Раньше строки выданного черновика исключали номер навсегда: нерешённое в ИИ-ДЗ
  // никогда не возвращалось в работу как пробел.
  assert.equal(plannedItemEffect(fact({ lessonKind: "HOMEWORK", issued: true })), "free");
});

test("plannedItemEffect: нетронутые номера набора, который подбор заменяет, остаются кандидатами", () => {
  const own = fact({ participantId: "me" });

  assert.equal(plannedItemEffect(own, "me"), "free");
  // Без замены (дописывание, правка) свой набор остаётся занятым.
  assert.equal(plannedItemEffect(own, null), "excluded");
  // Номера, с которыми ученик уже работал, заменой не удаляются — и кандидатами не становятся.
  assert.equal(plannedItemEffect(fact({ participantId: "me", submitted: true }), "me"), "excluded");
  assert.equal(plannedItemEffect(fact({ participantId: "me", result: "SOLVED" }), "me"), "excluded");
  // Чужой набор заменой своего не освобождается.
  assert.equal(plannedItemEffect(fact({ participantId: "other" }), "me"), "excluded");
});

test("текст модели обрезается без половинки эмодзи: её база не принимает, и готовый набор не записался бы", () => {
  const plan = parseLessonPlanResponse(
    JSON.stringify({ items: [{ index: 0, comment: `${"а".repeat(199)}🙂` }], summary: `${"б".repeat(399)}🙂 дальше` }),
    1
  );

  assert.equal(plan.items[0]!.comment, "а".repeat(199));
  assert.equal(plan.summary, "б".repeat(399));
  // Целый значок остаётся, нулевой символ вырезается.
  assert.equal(parseLessonPlanResponse('{"items":[],"summary":"Готово 🙂"}', 1).summary, "Готово 🙂");
  assert.equal(parseLessonPlanResponse('{"items":[],"summary":"а\\u0000б"}', 1).summary, "аб");
});

test("editSummary: без согласия вместо слов модели сказано, какие номера остались", () => {
  const texts = { keptWorked: getDictionary("ru").planner.common.keptWorked, numberSign: getDictionary("ru").common.numberSign };

  assert.equal(editSummary("Заменил 101204.", { consented: true, kept: ["101204"] }, texts), "Заменил 101204.");
  assert.equal(editSummary("Добавил два номера.", { consented: false, kept: [] }, texts), "Добавил два номера.");
  assert.equal(editSummary("", { consented: false, kept: [] }, texts), null);
  assert.equal(
    editSummary("Заменил 101204.", { consented: false, kept: ["101204", "101205"] }, texts),
    "Остались в наборе: № 101204, № 101205 — с ними ученик уже работал."
  );
});
