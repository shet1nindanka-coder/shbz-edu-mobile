// Ported from the site (tests/number-level.test.ts): the number-level cases. [MOBILE] The cases of
// trimToTopicHeads / buildPlanCandidates (lib/lesson-plan.ts) wait for the planner's lesson-plan re-port.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { applyLevelRequest, numberLevel, parseLevelRequest, SITE_GLOSSARY_NOTE } from "@/domain/number-level";

// [MOBILE] the candidate shape of lib/lesson-plan.ts, inlined: these cases only read `number` / `topicId`.
type AvailableNumber = {
  id: string;
  number: string;
  topicId: string;
  topicTitle: string;
  topicDisplayOrder: number;
  displayOrder: number;
  estimatedMinutes: number | null;
  conditionLatex: string | null;
  status: "GREEN" | "YELLOW" | "RED" | null;
  note: string | null;
  deadlineAt: Date | null;
  statusChangedAt: Date | null;
  assignedBefore: boolean;
  attemptedInLesson: boolean;
};

function candidate(number: string, extra: Partial<AvailableNumber> = {}): AvailableNumber {
  return {
    id: number,
    number,
    topicId: number.slice(0, 2),
    topicTitle: `Тема ${number.slice(0, 2)}`,
    topicDisplayOrder: 1,
    displayOrder: Number(number),
    estimatedMinutes: 10,
    conditionLatex: null,
    status: null,
    note: null,
    deadlineAt: null,
    statusChangedAt: null,
    assignedBefore: false,
    attemptedInLesson: false,
    ...extra
  };
}

/** Тема 28 как на сайте: 24 номера первого уровня, 40 второго, 17 третьего. */
function topic28() {
  const range = (level: number, count: number) =>
    Array.from({ length: count }, (_, index) => candidate(`28${level}${String(index + 1).padStart(3, "0")}`));

  return [...range(1, 24), ...range(2, 40), ...range(3, 17)];
}

/** Только разобранные уровни: признак unclear проверяется отдельными тестами. */
function levelsOf(note: string | null) {
  const { include, exclude } = parseLevelRequest(note);

  return { include, exclude };
}

test("numberLevel: уровень — третья цифра шестизначного кода номера", () => {
  assert.equal(numberLevel("281001"), 1);
  assert.equal(numberLevel("283017"), 3);
  assert.equal(numberLevel("052104"), 2);
  assert.equal(numberLevel(" 343036 "), 3);
  // Номера другого формата уровня не имеют.
  assert.equal(numberLevel("112"), null);
  assert.equal(numberLevel("12а"), null);
  assert.equal(numberLevel("280001"), null);
  assert.equal(numberLevel("2830171"), null);
});

test("parseLevelRequest: как учителя пишут про уровни в комментарии", () => {
  const levels = levelsOf;

  // Фраза из жалобы владельца 27.11.2026.
  assert.deepEqual(levels("сложные номера из 3 уровня"), { include: [3], exclude: [] });
  assert.deepEqual(levels("уровень 3"), { include: [3], exclude: [] });
  assert.deepEqual(levels("Дать 3-й уровень, логарифмы"), { include: [3], exclude: [] });
  assert.deepEqual(levels("из 3-го уровня"), { include: [3], exclude: [] });
  assert.deepEqual(levels("2 и 3 уровень"), { include: [2, 3], exclude: [] });
  assert.deepEqual(levels("уровни 2, 3"), { include: [2, 3], exclude: [] });
  assert.deepEqual(levels("1–3 уровни"), { include: [1, 2, 3], exclude: [] });
  assert.deepEqual(levels("уровень: 2"), { include: [2], exclude: [] });
  assert.deepEqual(levels("level 3 only"), { include: [3], exclude: [] });
  assert.deepEqual(levels("ТРЕТИЙ уровень"), { include: [], exclude: [] });
});

test("parseLevelRequest: исключения и текст без уровней", () => {
  assert.deepEqual(levelsOf("без 3 уровня"), { include: [], exclude: [3] });
  assert.deepEqual(levelsOf("кроме уровня 1"), { include: [], exclude: [1] });
  assert.deepEqual(levelsOf("не давать 3 уровень, только 2 уровень"), { include: [2], exclude: [3] });
  assert.deepEqual(levelsOf("разобрать логарифмы, без задач с параметром"), { include: [], exclude: [] });
  assert.deepEqual(levelsOf("3 задачи на проценты"), { include: [], exclude: [] });
  assert.deepEqual(levelsOf(""), { include: [], exclude: [] });
  assert.deepEqual(levelsOf(null), { include: [], exclude: [] });
});

test("parseLevelRequest: отрицание после упоминания уровня", () => {
  assert.deepEqual(levelsOf("3 уровень не давай"), { include: [], exclude: [3] });
  assert.deepEqual(levelsOf("уровень 3 не нужен"), { include: [], exclude: [3] });
  assert.deepEqual(levelsOf("только не 3 уровень"), { include: [], exclude: [3] });
  assert.deepEqual(levelsOf("3 уровень пока рано, не давать"), { include: [], exclude: [3] });
  assert.deepEqual(levelsOf("уровень 2 не нужен, только 3 уровень"), { include: [3], exclude: [2] });
  assert.deepEqual(levelsOf("2 уровень а 3 уровень не давай"), { include: [2], exclude: [3] });
  // «рано» перед уровнем — тоже запрет, а не просьба (ревью 04.12.2026: давало «только 3 уровень»).
  assert.deepEqual(levelsOf("рано давать 3 уровень"), { include: [], exclude: [3] });
  assert.deepEqual(levelsOf("пока рано 3 уровень, дай 2 уровень"), { include: [2], exclude: [3] });
  // «не больше» — про количество, а не запрет уровня.
  assert.deepEqual(levelsOf("из 3 уровня не больше 5 номеров"), { include: [3], exclude: [] });
});

test("parseLevelRequest: отрицание из соседней части фразы к уровню не относится", () => {
  assert.deepEqual(levelsOf("не давай красные, дай 3 уровень"), { include: [3], exclude: [] });
  assert.deepEqual(levelsOf("без пробелов, только 2 уровень"), { include: [2], exclude: [] });
  assert.deepEqual(levelsOf("не надо повторений. 2 уровень"), { include: [2], exclude: [] });
  assert.deepEqual(levelsOf("2 уровень, красные не давай"), { include: [2], exclude: [] });
});

test("parseLevelRequest: количество и другие числа — не уровни", () => {
  assert.deepEqual(levelsOf("из 2 уровня 3 номера"), { include: [2], exclude: [] });
  assert.deepEqual(levelsOf("уровень 2, 5 номеров"), { include: [2], exclude: [] });
  assert.deepEqual(levelsOf("2 уровня 10 номеров"), { include: [2], exclude: [] });
  assert.deepEqual(levelsOf("он на уровне 7 класса"), { include: [], exclude: [] });
  assert.deepEqual(levelsOf("дай 5 номеров 3 уровня"), { include: [3], exclude: [] });
  assert.deepEqual(levelsOf("5 задач уровня 3"), { include: [3], exclude: [] });
  assert.deepEqual(levelsOf("уровень 2 и 3, 4 задачи"), { include: [2, 3], exclude: [] });
  assert.deepEqual(levelsOf("12 уровень"), { include: [], exclude: [] });
  assert.deepEqual(levelsOf("на 2 урока"), { include: [], exclude: [] });
});

test("parseLevelRequest: простое «дай уровень N» — однозначная просьба", () => {
  for (const note of [
    "сложные номера из 3 уровня",
    "логарифмы, 2 уровень, без задач с параметром",
    "2 и 3 уровень",
    "без 3 уровня",
    "3 уровень не давай",
    "из 3 уровня не больше 5 номеров",
    "не давай красные, дай 3 уровень",
    "2 уровень а 3 уровень не давай",
    "уровень 2 — 5 штук",
    "разобрать логарифмы, без задач с параметром",
    ""
  ]) {
    assert.equal(parseLevelRequest(note).unclear, false, note);
  }

  // «2 — 5 штук»: пятёрка — количество, диапазон 2–4 раскрывать нельзя.
  assert.deepEqual(levelsOf("уровень 2 — 5 штук"), { include: [2], exclude: [] });
});

test("parseLevelRequest: сравнения, сделанное, части набора и слова без цифры код не толкует", () => {
  // Разбор 03.12.2026: каждая из этих фраз раньше оставляла ученику «только этот уровень».
  for (const note of [
    "1 уровень он уже прошёл, давай посложнее",
    "закончили 2 уровень, идём дальше",
    "сложнее 2 уровня",
    "выше 1 уровня",
    "не ниже 2 уровня",
    "до 2 уровня включительно",
    "начиная со 2 уровня",
    "с 2 уровня",
    "в доп дай 3 уровень",
    "основная часть 2 уровень, в доп пару номеров 3 уровня",
    "после 1 уровня переходим ко второму",
    "уровень как на прошлом уроке, 3 уровень пока не трогаем",
    "сначала 1 уровень потом 2 уровень",
    "если справится, 3 уровень",
    // Оценка уровня, а не просьба его дать (ревью 04.12.2026).
    "3 уровень слишком сложный для него",
    "2 уровень он знает",
    "2 уровень умеет, 3 уровень не тянет",
    "с 3 уровнем не справляется",
    // Об уровне сказано без цифры.
    "второй уровень",
    "посложнее",
    "только базовые"
  ]) {
    assert.equal(parseLevelRequest(note).unclear, true, note);
  }
});

test("applyLevelRequest: неоднозначная фраза кандидатов не отсекает — её разбирает модель", () => {
  const all = topic28();
  const result = applyLevelRequest(all, parseLevelRequest("1 уровень он уже прошёл, давай посложнее"));

  assert.equal(result.candidates, all);
  assert.equal(result.levels, null);
  assert.equal(result.unparsed, true);
  assert.equal(applyLevelRequest(all, parseLevelRequest("из 3 уровня")).unparsed, false);
});

test("applyLevelRequest: оставляет номера запрошенного уровня", () => {
  const all = topic28();

  const third = applyLevelRequest(all, parseLevelRequest("сложные номера из 3 уровня"));
  assert.deepEqual(third.levels, [3]);
  assert.equal(third.unavailable, false);
  assert.equal(third.candidates.length, 17);
  assert.ok(third.candidates.every((entry) => entry.number.startsWith("283")));

  const withoutThird = applyLevelRequest(all, parseLevelRequest("без 3 уровня"));
  assert.deepEqual(withoutThird.levels, [1, 2]);
  assert.equal(withoutThird.candidates.length, 64);

  // Учитель про уровни не писал — кандидаты не трогаем.
  const plain = applyLevelRequest(all, parseLevelRequest("без задач с параметром"));
  assert.equal(plain.levels, null);
  assert.equal(plain.candidates, all);
});

test("applyLevelRequest: номеров уровня не осталось — набор собирается из остального с пометкой", () => {
  const onlyFirst = topic28().filter((entry) => entry.number.startsWith("281"));
  const result = applyLevelRequest(onlyFirst, parseLevelRequest("уровень 3"));

  assert.deepEqual(result.levels, [3]);
  assert.equal(result.unavailable, true);
  assert.equal(result.candidates, onlyFirst);
});

test("applyHomeworkClassLevel: на уроке решали уровень 3 — домой идут уровни 1–2", async () => {
  const { applyHomeworkClassLevel } = await import("@/domain/number-level");
  const all = topic28();
  const noGaps = () => false;

  const result = applyHomeworkClassLevel(all, 3, noGaps);
  assert.equal(result.allowedMaxLevel, 2);
  assert.equal(result.exhausted, false);
  assert.equal(result.candidates.length, 64);
  assert.ok(result.candidates.every((entry) => !entry.number.startsWith("283")));
});

test("applyHomeworkClassLevel: класс шёл по первому уровню — дома тот же уровень, не выше", async () => {
  const { applyHomeworkClassLevel } = await import("@/domain/number-level");
  const result = applyHomeworkClassLevel(topic28(), 1, () => false);

  assert.equal(result.allowedMaxLevel, 1);
  assert.equal(result.candidates.length, 24);
  assert.ok(result.candidates.every((entry) => entry.number.startsWith("281")));
});

test("applyHomeworkClassLevel: простые уровни пройдены — остаётся уровень урока, выше не даём", async () => {
  const { applyHomeworkClassLevel } = await import("@/domain/number-level");
  // Первый уровень решён целиком (кандидатов нет), на уроке шёл второй.
  const withoutFirst = topic28().filter((entry) => !entry.number.startsWith("281"));
  const result = applyHomeworkClassLevel(withoutFirst, 2, () => false);

  assert.equal(result.allowedMaxLevel, 2);
  assert.equal(result.exhausted, false);
  assert.equal(result.candidates.length, 40);
});

test("applyHomeworkClassLevel: пробел возвращается в работу при любом уровне", async () => {
  const { applyHomeworkClassLevel } = await import("@/domain/number-level");
  const all = topic28();
  // №283002 разбирали на уроке и не решили — это пробел, а не «новый сложный номер».
  const result = applyHomeworkClassLevel(all, 3, (entry) => entry.number === "283002");

  assert.equal(result.allowedMaxLevel, 2);
  assert.deepEqual(
    result.candidates.filter((entry) => entry.number.startsWith("283")).map((entry) => entry.number),
    ["283002"]
  );
});

test("applyHomeworkClassLevel: простых номеров не осталось — набор собирается, но с пометкой", async () => {
  const { applyHomeworkClassLevel } = await import("@/domain/number-level");
  const onlyThird = topic28().filter((entry) => entry.number.startsWith("283"));
  const result = applyHomeworkClassLevel(onlyThird, 2, () => false);

  assert.equal(result.exhausted, true);
  assert.equal(result.candidates, onlyThird);
});

test("applyHomeworkClassLevel: тему на уроках не разбирали или номера без уровня — правило молчит", async () => {
  const { applyHomeworkClassLevel } = await import("@/domain/number-level");
  const all = topic28();
  const untouched = applyHomeworkClassLevel(all, null, () => false);

  assert.equal(untouched.allowedMaxLevel, null);
  assert.equal(untouched.candidates, all);

  // Номера другого формата уровня не имеют и из ДЗ не выпадают.
  const plain = [candidate("112"), candidate("113"), candidate("281001")];
  assert.equal(applyHomeworkClassLevel(plain, 1, () => false).candidates.length, 3);
});

test("applyHomeworkClassLevels: в ДЗ из нескольких тем правило применяется к каждой теме отдельно", async () => {
  const { applyHomeworkClassLevels } = await import("@/domain/number-level");
  // Тема 28: на уроках решали уровень 3 — домой идут уровни 1–2. Тема 05: на уроках не разбирали.
  const other = ["051001", "052001", "053001"].map((number) => candidate(number));
  const all = [...topic28(), ...other];
  const result = applyHomeworkClassLevels(all, { "28": 3 }, () => false);

  assert.deepEqual(result.levels, [{ topicId: "28", classMaxLevel: 3, allowedMaxLevel: 2, exhausted: false }]);
  assert.equal(result.candidates.filter((entry) => entry.topicId === "28").length, 64);
  assert.ok(result.candidates.every((entry) => !entry.number.startsWith("283")));
  // Тема без классного уровня остаётся целиком, включая третий уровень; порядок кандидатов сохранён.
  assert.deepEqual(
    result.candidates.filter((entry) => entry.topicId === "05").map((entry) => entry.number),
    ["051001", "052001", "053001"]
  );
  assert.equal(result.candidates.at(-1)?.number, "053001");

  // Уровни заданы обеим темам — у каждой своя граница.
  const both = applyHomeworkClassLevels(all, { "28": 3, "05": 2 }, () => false);
  assert.deepEqual(
    both.candidates.filter((entry) => entry.topicId === "05").map((entry) => entry.number),
    ["051001"]
  );
  assert.equal(both.levels.length, 2);
});

test("словарь промптов подбора: номер без условия называется «у номера нет условия в банке» (QA 09.12.2026)", () => {
  assert.match(SITE_GLOSSARY_NOTE, /у номера нет условия в банке/);
});
