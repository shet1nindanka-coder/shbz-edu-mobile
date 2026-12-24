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
 * - words of a statement (site theme 7: the model now reads the statements of the set) — «убери задачу с параметром»
 *   removes the numbers of the CURRENT set whose statement holds every such word, by a stem of five letters. Only when no
 *   code stands after «убери»: a teacher who names a code means the code.
 */
import { topicsNamedInInstruction } from "@/domain/homework-topics";
import { isCountedAsSolved } from "@/domain/homework-solved";

import type { MockQueries } from "./queries";

export type SetEditRequest = {
  /** The teacher's own words. */
  instruction: string;
  /** `homeworkNumberId`s of the set now. */
  current: readonly string[];
  studentId: string;
  /** Topic of «добавь две» when the request names none. */
  mainTopicId: string | null;
};

/** `homeworkNumberId`s; both may be empty — then nothing was understood. */
export type SetEditPlan = { remove: string[]; add: string[] };

/** What a teacher may call a problem, before its code or after a count: «номер 121», «две задачи», “4 problems”. */
const PROBLEM = "(?:номер(?:а|ов)?|задач(?:а|у|и)?|задани(?:е|я|й)|пример(?:а|ы|ов)?|problems?|numbers?|exercises?|tasks?)(?!\\p{L})";
const CODES = `((?:(?:(?:the\\s+)?${PROBLEM}\\s*)?№?\\s*\\d{3,6}(?!\\d)(?:\\s*(?:,|и|and)?\\s*))+)`;
const REMOVE_VERB = "(?:убер[иаеё](?:те)?|убрать|удали(?:ть|те)?|remove|drop|delete)";
const ADD_VERB = "(?:добав[ьиеё](?:те)?|добавить|add)";
const REPLACE_VERB = "(?:замени(?:ть|те)?|поменяй(?:те)?|replace|swap)";
/** «добавь ЕЩЁ две», “add ANOTHER two”: says nothing the verb has not. */
const MORE = "(?:(?:ещ[её]|another|more)\\s+)?";

const REMOVE_CODES = new RegExp(`${REMOVE_VERB}\\s*:?\\s*${CODES}`, "giu");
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

const countOf = (raw: string): number => (/^\d+$/.test(raw) ? Number(raw) : (COUNT_WORDS[raw.toLowerCase()] ?? 0));

/** «убери … » up to the end of its clause: a comma, a full stop, a semicolon or the next verb. */
const REMOVE_CLAUSE = new RegExp(`${REMOVE_VERB}\\s*:?\\s*([^,.;]*?)(?=[,.;]|\\s+(?:и|and)?\\s*${ADD_VERB}|$)`, "giu");

const STEM_LENGTH = 5;
/** Words of a request that name neither a statement nor a topic: «убери задачу, которая …», “remove the problem with …”. */
const FILLER_STEMS = new Set(["задач", "задан", "номер", "приме", "котор", "после", "перво", "самую", "самые", "лишни", "probl", "numbe", "about", "which", "exerc", "tasks", "every"]);

const codesIn = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].flatMap((match) => (match[1] ?? "").match(/\d{3,6}/g) ?? []);

/** Stems of the words of five letters and more, «ё» as «е». */
function stemsOf(text: string): string[] {
  const words = text.toLowerCase().replace(/ё/g, "е").match(/\p{L}+/gu) ?? [];
  return words.filter((word) => word.length >= STEM_LENGTH).map((word) => word.slice(0, STEM_LENGTH));
}

/** The stems of a request that say something about its problems. */
const tellingStemsOf = (text: string): string[] => stemsOf(text).filter((stem) => !FILLER_STEMS.has(stem));

/**
 * The topics a teacher means in his own words, where the site asks a cheap model (`resolveNamedTopicsWithModel`): the ones
 * named by their titles, else the ones a word of which only their title has — «по логарифмам» is «Логарифмические уравнения»,
 * «уравнения» alone is nobody's, and «4 задачи» is a count, not «Текстовые задачи».
 */
export function topicsMeantIn<T extends { id: string; title: string }>(text: string, topics: readonly T[]): T[] {
  const named = topicsNamedInInstruction(text, topics);
  if (named.length > 0) return named;
  const stems = new Set(tellingStemsOf(text));
  const titles = topics.map((topic) => ({ topic, stems: new Set(stemsOf(topic.title)) }));
  return titles.filter((entry) => [...entry.stems].some((stem) => stems.has(stem) && titles.every((other) => other === entry || !other.stems.has(stem)))).map((entry) => entry.topic);
}

/**
 * How many problems a wish for a new set asks for («дискриминант, 4 задачи, без параметра»), null when it does not say. The
 * site's prompt: the number a teacher names is more important than the minutes.
 */
export function problemCountIn(text: string): number | null {
  return countOf(PROBLEM_COUNT.exec(text)?.[1] ?? "0") || null;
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

/** «замени 121 на 127» → «убери 121, добавь 127»; a substitute without a name → «добавь» as many as go. */
const withoutReplace = (instruction: string): string =>
  instruction.replace(REPLACE, (_, from: string, codes?: string, count?: string) => `убери ${from}, добавь ${codes ?? count ?? from.match(/\d{3,6}/g)?.length} `);

export function interpretSetEdit(q: MockQueries, { instruction: request, current, studentId, mainTopicId }: SetEditRequest): SetEditPlan {
  const instruction = withoutReplace(request);
  const inSet = new Set(current);
  const resolve = (code: string) => q.findNumberByLabel(code)?.id ?? [];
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
  return { remove, add };
}

/** The request says what is to be done («убери …», «добавь …», «замени …»): a code in it is then no bare mention. */
export function namesEditAction(instruction: string): boolean {
  return new RegExp(`${REMOVE_VERB}|${ADD_VERB}|${REPLACE_VERB}`, "iu").test(instruction);
}
