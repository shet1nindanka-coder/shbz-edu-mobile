/**
 * The mocked model of «Изменить с ИИ» for a set of numbers (98 R21): an issued homework, a homework draft and a lesson ask
 * the same interpreter what a request means. It says WHAT is asked, by `homeworkNumberId`; the caller decides what may be
 * done (locked numbers, counted ones, room in the set) with the domain's own rules (`planHomeworkEdit`, …).
 *
 * What it understands (ru and en):
 * - codes after «убери» are removed, codes after «добавь» are added — «убери 121, добавь номера 127 и 130»;
 * - «замени 121 на 127» is «убери 121, добавь 127»; «замени 121 на другую» takes as many other numbers as go;
 * - «добавь две …», «добавь ещё две», «добавь ещё задачу» adds that many unsolved numbers of a topic named in the request,
 *   else of the main topic;
 * - «оставь 519 и 520» — everything else goes; «всего 5 номеров», «только 5», «оставь 5 номеров» — the set is cut to so many from
 *   its end, and the named codes stay among them; it is never made longer by it;
 * - words of a statement (site theme 7: the model now reads the statements of the set) — «убери задачу с параметром»
 *   removes the numbers of the CURRENT set whose statement holds every such word, by a stem of five letters. Only when no
 *   code stands after «убери»: a teacher who names a code means the code.
 */
import { isCountedAsSolved } from "@/domain/homework-solved";
import { stemsOf, tellingStemsOf, topicsMeantIn } from "@/domain/topic-of-set";

import type { MockQueries } from "./queries";

// The mock's name for the domain's rule: the pick of a new set asks it the same way (`members/planner.ts`).
export { topicsMeantIn };

export type SetEditRequest = {
  /** The teacher's own words. */
  instruction: string;
  /** `homeworkNumberId`s of the set now. */
  current: readonly string[];
  studentId: string;
  /** Topic of «добавь две» when the request names none. */
  mainTopicId: string | null;
  /** Numbers the caller will not take out: «всего 5» counts them among the five, or it cut the set by numbers that then stay. */
  locked?: ReadonlySet<string>;
};

/**
 * `homeworkNumberId`s; both may be empty — then nothing was understood. `cut` — the request says how much is to be left: nothing
 * comes in the place of what goes.
 */
export type SetEditPlan = { remove: string[]; add: string[]; cut: boolean };

/** What a teacher may call a problem, before its code or after a count: «номер 121», «две задачи», “4 problems”. */
const PROBLEM = "(?:номер(?:а|ов)?|задач(?:а|у|и)?|задани(?:е|я|й)|пример(?:а|ы|ов)?|problems?|numbers?|exercises?|tasks?)(?!\\p{L})";
const CODES = `((?:(?:(?:the\\s+)?${PROBLEM}\\s*)?№?\\s*\\d{3,6}(?!\\d)(?:\\s*(?:,|и|and)?\\s*))+)`;
const REMOVE_VERB = "(?:убер[иаеё](?:те)?|убрать|удали(?:ть|те)?|remove|drop|delete)";
const ADD_VERB = "(?:добав[ьиеё](?:те)?|добавить|add)";
const REPLACE_VERB = "(?:замени(?:ть|те)?|поменяй(?:те)?|replace|swap)";
const KEEP_VERB = "(?:остав(?:ьте|ь|ить)|keep|leave)(?!\\p{L})";
const ONLY = "(?:только|лишь|only|just)";
/** «добавь ЕЩЁ две», «добавь ВСЕГО две», «убери ТОЛЬКО 112», “add ANOTHER two”: says nothing the verb has not. */
const MORE = `(?:(?:ещ[её]|всего|another|more|${ONLY})\\s+)?`;

const KEEP_CODES = new RegExp(`${KEEP_VERB}\\s*:?\\s*${MORE}${CODES}`, "giu");
const REMOVE_CODES = new RegExp(`${REMOVE_VERB}\\s*:?\\s*${MORE}${CODES}`, "giu");
const ADD_CODES = new RegExp(`${ADD_VERB}\\s*:?\\s*${MORE}${CODES}`, "giu");
const COUNT_WORDS: Record<string, number> = {
  один: 1, одну: 1, одно: 1, одни: 1, два: 2, две: 2, пару: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
const COUNT = `(\\d{1,2}|${Object.keys(COUNT_WORDS).join("|")})(?![\\p{L}\\d])`;
/** «замени 121 на 127», «замени 121 на две …»; anything else after «на» is «на другую». */
const REPLACE = new RegExp(`${REPLACE_VERB}\\s*:?\\s*${CODES}(?:(?:на|with|by|for)\\s+(?:${CODES}|${COUNT}))?`, "giu");
/** «добавь две»; one problem needs no figure: «добавь ещё задачу», “add another problem”. */
const ADD_COUNT = new RegExp(`${ADD_VERB}\\s+${MORE}(?:${COUNT}|(?:a\\s+)?(?:номер|задачу|problem)(?!\\p{L}|\\s*№?\\s*\\d))`, "iu");
/** «4 задачи», «не больше 5 новых номеров», «10 штук», “4 easy problems” in a wish for a new set. */
const PROBLEM_COUNT = new RegExp(`(?<![\\p{L}\\d])${COUNT}\\s+(?:(?:\\p{L}+(?:[ыи][ех]|[ую]ю)|easy|hard|simple|new|more)\\s+)?(?:${PROBLEM}|шт(?:ук[иа]?)?(?!\\p{L}))`, "iu");

/** The count is of problems: «всего 5 номеров», «только 5.» — not «только 2 уровень», «всего 20 минут». */
const OF_PROBLEMS = `(?=\\s*(?:${PROBLEM}|шт|[,.;:!?)]|$|(?:и|and|in\\s+total)(?!\\p{L})))`;
/** «всего 5», «оставь (только) 5», «только 5», “5 in total”, “a total of 5”. */
const TOTALS = [
  `(?:всего|total\\s+of|${KEEP_VERB}\\s+(?:${ONLY}\\s+)?)\\s*:?\\s*${COUNT}${OF_PROBLEMS}`,
  `(?<!\\p{L})${ONLY}\\s+${COUNT}${OF_PROBLEMS}`,
  `(?<![\\p{L}\\d])${COUNT}\\s+(?:${PROBLEM}\\s+)?(?:in\\s+total|altogether|всего)(?!\\p{L})`,
].map((source) => new RegExp(source, "giu"));
/** «добавь», «убери» with no «оставь» after it, up to the end of what is being read. */
const COUNTS_ANOTHER_ACTION = new RegExp(`(?:${ADD_VERB}|${REMOVE_VERB})(?!.*${KEEP_VERB})`, "iu");

const countOf = (raw: string): number => (/^\d+$/.test(raw) ? Number(raw) : (COUNT_WORDS[raw.toLowerCase()] ?? 0));

/** «убери … » up to the end of its clause: a comma, a full stop, a semicolon or the next verb. */
const REMOVE_CLAUSE = new RegExp(`${REMOVE_VERB}\\s*:?\\s*([^,.;]*?)(?=[,.;]|\\s+(?:и|and)?\\s*${ADD_VERB}|$)`, "giu");

const codesIn = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].flatMap((match) => (match[1] ?? "").match(/\d{3,6}/g) ?? []);

/**
 * How many problems a wish for a new set asks for («дискриминант, 4 задачи, без параметра»), null when it does not say. The
 * site's prompt: the number a teacher names is more important than the minutes.
 */
export function problemCountIn(text: string): number | null {
  return countOf(PROBLEM_COUNT.exec(text)?.[1] ?? "0") || null;
}

/**
 * How many numbers the whole set is to have («всего 5 номеров»), null when the request does not say. In the clause of another
 * action the count is of that action, not of the set: «добавь всего 2 номера», «убери только 2» would have thrown the rest out.
 */
function totalIn(text: string): number | null {
  for (const pattern of TOTALS) {
    for (const match of text.matchAll(pattern)) {
      const clause = text.slice(0, match.index).split(/[,.;:!?\n]/).at(-1) ?? "";
      const count = countOf(match[1] ?? "0");
      if (count > 0 && !COUNTS_ANOTHER_ACTION.test(clause)) return count;
    }
  }
  return null;
}

/**
 * What stays of the set by «оставь 519 и 520, всего 5 номеров»: the named ones, the locked ones, and from its beginning as many as
 * the total has room for. Null — the request says nothing of it, or names only codes that the set does not have: those would take
 * everything out.
 */
function keptOf(current: readonly string[], named: readonly string[], total: number | null, added: number, locked: ReadonlySet<string>): Set<string> | null {
  const kept = new Set(current.filter((id) => named.includes(id)));
  if (total === null && kept.size === 0) return null;
  if (total === null) return kept;
  for (const id of current) if (locked.has(id)) kept.add(id);
  for (const id of current) if (kept.size + added < total) kept.add(id);
  return kept;
}

/** Numbers of the current set whose statement holds every word of the request after «убери»; [] when it names none. */
function numbersByStatement(q: MockQueries, instruction: string, current: readonly string[]): string[] {
  const wanted = [...instruction.matchAll(REMOVE_CLAUSE)].map((match) => tellingStemsOf(match[1] ?? "")).filter((stems) => stems.length > 0);
  if (wanted.length === 0) return [];
  return current.filter((id) => {
    const statement = new Set(stemsOf(q.number(id)?.conditionLatex ?? ""));
    return wanted.some((stems) => stems.every((stem) => statement.has(stem)));
  });
}

/**
 * «замени 121 на 127» → «убери 121, добавь 127»; a substitute without a name → «добавь» as many as go. `stays` — the number is locked: what
 * was to come in its place does not come (the site's `62ae8640`), it would only be one problem more.
 */
const withoutReplace = (instruction: string, stays: (code: string) => boolean): string =>
  instruction.replace(REPLACE, (_, from: string, codes?: string, count?: string) => {
    const going = from.match(/\d{3,6}/g) ?? [];
    const staying = going.filter(stays).length;
    const named = codes?.match(/\d{3,6}/g);
    const instead = named ? named.filter((__, index) => !stays(going[index] ?? "")).join(", ") : (count ? countOf(count) : going.length) - staying;
    return instead ? `убери ${from}, добавь ${instead} ` : `убери ${from} `;
  });

export function interpretSetEdit(q: MockQueries, { instruction: request, current, studentId, mainTopicId, locked = NONE }: SetEditRequest): SetEditPlan {
  const inSet = new Set(current);
  const resolve = (code: string) => q.findNumberByLabel(code)?.id ?? [];
  const instruction = withoutReplace(request, (code) => [resolve(code)].flat().some((id) => inSet.has(id) && locked.has(id)));
  const removeCodes = codesIn(instruction, REMOVE_CODES);
  const remove = removeCodes.length > 0 ? removeCodes.flatMap(resolve) : numbersByStatement(q, instruction, current);
  const add = codesIn(instruction, ADD_CODES).flatMap(resolve);

  const countMatch = ADD_COUNT.exec(instruction);
  if (countMatch) {
    const count = countOf(countMatch[1] ?? "1");
    // «убери логарифмы, добавь две по показательным»: the topic of the new ones is looked for after the verb first.
    const [topic = q.topic(mainTopicId)] = [instruction.slice(countMatch.index), instruction].flatMap((text) => topicsMeantIn(text, q.topicsOrdered()));
    const statuses = q.statusMap(studentId);
    if (topic) {
      const free = q.numbersOfTopic(topic.id).filter((number) => !inSet.has(number.id) && !add.includes(number.id) && !isCountedAsSolved(statuses.get(number.id)));
      add.push(...free.slice(0, count).map((number) => number.id));
    }
  }

  const total = totalIn(instruction);
  // «519 и 520, всего 5 номеров»: without a verb the codes are named to stay.
  const keepCodes = total !== null && !namesVerb(instruction) ? (instruction.match(/(?<!\d)\d{3,6}(?!\d)/g) ?? []) : codesIn(instruction, KEEP_CODES);
  const left = current.filter((id) => !remove.includes(id));
  const added = new Set(add.filter((id) => !inSet.has(id))).size;
  const kept = keptOf(left, keepCodes.flatMap(resolve), total, added, locked);
  return { remove: kept ? [...remove, ...left.filter((id) => !kept.has(id))] : remove, add, cut: kept !== null };
}

const NONE: ReadonlySet<string> = new Set();

const ANY_VERB = new RegExp(`${REMOVE_VERB}|${ADD_VERB}|${REPLACE_VERB}|${KEEP_VERB}`, "iu");
const namesVerb = (instruction: string): boolean => ANY_VERB.test(instruction);

/** The request says what is to be done («убери …», «добавь …», «замени …», «оставь …», «всего 5»): a code in it is then no bare mention. */
export function namesEditAction(instruction: string): boolean {
  return namesVerb(instruction) || totalIn(instruction) !== null;
}
