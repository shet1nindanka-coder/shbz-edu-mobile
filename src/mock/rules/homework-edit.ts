/**
 * The mocked model of «Изменить с ИИ» for a set of numbers (98 R21): an issued homework, a homework draft and a lesson ask
 * the same interpreter what a request means. It says WHAT is asked, by `homeworkNumberId`; the caller decides what may be
 * done (locked numbers, counted ones, room in the set) with the domain's own rules (`planHomeworkEdit`, …).
 *
 * What it understands (ru and en):
 * - codes after «убери» are removed, codes after «добавь» are added — «убери 121, добавь 127 и 130»;
 * - «добавь две …» adds that many unsolved numbers of a topic named in the request, else of the main topic;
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

const CODES = "((?:№?\\s*\\d{3,6}(?:\\s*(?:,|и|and)?\\s*))+)";
const REMOVE_VERB = "(?:убер[иаеё]|убрать|удали(?:ть)?|remove|drop|delete)";
const ADD_VERB = "(?:добав[ьиеё]|добавить|add)";

const REMOVE_CODES = new RegExp(`${REMOVE_VERB}\\s*:?\\s*${CODES}`, "giu");
const ADD_CODES = new RegExp(`${ADD_VERB}\\s*:?\\s*${CODES}`, "giu");
const ADD_COUNT = new RegExp(`${ADD_VERB}\\s+(\\d{1,2}|одн[уио]|один|два|две|три|четыре|пять|one|two|three|four|five)(?!\\d)`, "iu");
const COUNT_WORDS: Record<string, number> = { один: 1, одну: 1, одно: 1, одни: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, one: 1, two: 2, three: 3, four: 4, five: 5 };

/** «убери … » up to the end of its clause: a comma, a full stop, a semicolon or the next verb. */
const REMOVE_CLAUSE = new RegExp(`${REMOVE_VERB}\\s*:?\\s*([^,.;]*?)(?=[,.;]|\\s+(?:и|and)?\\s*${ADD_VERB}|$)`, "giu");

const STEM_LENGTH = 5;
/** Words of a request that name no statement: «убери задачу, которая …», «remove the problem with …». */
const FILLER_STEMS = new Set(["задач", "задан", "номер", "приме", "котор", "после", "перво", "самую", "самые", "лишни", "probl", "numbe", "about", "which", "exerc", "tasks", "every"]);

const codesIn = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].flatMap((match) => (match[1] ?? "").match(/\d{3,6}/g) ?? []);

/** Stems of the words of five letters and more, «ё» as «е». */
function stemsOf(text: string): string[] {
  const words = text.toLowerCase().replace(/ё/g, "е").match(/\p{L}+/gu) ?? [];
  return words.filter((word) => word.length >= STEM_LENGTH).map((word) => word.slice(0, STEM_LENGTH));
}

/**
 * The topics a teacher means in his own words, where the site asks a cheap model (`resolveNamedTopicsWithModel`): the ones
 * named by their titles, else the ones a word of which only their title has — «по логарифмам» is «Логарифмические уравнения»,
 * «уравнения» alone is nobody's.
 */
export function topicsMeantIn<T extends { id: string; title: string }>(text: string, topics: readonly T[]): T[] {
  const named = topicsNamedInInstruction(text, topics);
  if (named.length > 0) return named;
  const stems = new Set(stemsOf(text));
  const titles = topics.map((topic) => ({ topic, stems: new Set(stemsOf(topic.title)) }));
  return titles.filter((entry) => [...entry.stems].some((stem) => stems.has(stem) && titles.every((other) => other === entry || !other.stems.has(stem)))).map((entry) => entry.topic);
}

/** Numbers of the current set whose statement holds every word of the request after «убери»; [] when it names none. */
function numbersByStatement(q: MockQueries, instruction: string, current: readonly string[]): string[] {
  const wanted = [...instruction.matchAll(REMOVE_CLAUSE)].map((match) => stemsOf(match[1] ?? "").filter((stem) => !FILLER_STEMS.has(stem))).filter((stems) => stems.length > 0);
  if (wanted.length === 0) return [];
  return current.filter((id) => {
    const statement = new Set(stemsOf(q.number(id)?.conditionLatex ?? ""));
    return wanted.some((stems) => stems.every((stem) => statement.has(stem)));
  });
}

export function interpretSetEdit(q: MockQueries, { instruction, current, studentId, mainTopicId }: SetEditRequest): SetEditPlan {
  const inSet = new Set(current);
  const resolve = (code: string) => q.findNumberByLabel(code)?.id ?? [];
  const removeCodes = codesIn(instruction, REMOVE_CODES);
  const remove = removeCodes.length > 0 ? removeCodes.flatMap(resolve) : numbersByStatement(q, instruction, current);
  const add = codesIn(instruction, ADD_CODES).flatMap(resolve);

  const countMatch = ADD_COUNT.exec(instruction);
  if (countMatch) {
    const raw = (countMatch[1] ?? "").toLowerCase();
    const count = /^\d+$/.test(raw) ? Number(raw) : (COUNT_WORDS[raw] ?? 0);
    const topic = topicsMeantIn(instruction, q.topicsOrdered())[0] ?? q.topic(mainTopicId);
    const statuses = q.statusMap(studentId);
    if (topic) {
      const free = q.numbersOfTopic(topic.id).filter((number) => !inSet.has(number.id) && !add.includes(number.id) && !isCountedAsSolved(statuses.get(number.id)));
      add.push(...free.slice(0, count).map((number) => number.id));
    }
  }
  return { remove, add };
}
