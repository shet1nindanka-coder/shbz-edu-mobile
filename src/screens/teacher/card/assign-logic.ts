// Pure rules of the "Assign homework" segment of the student card (docs/spec/04-teacher-students.md S5,
// §3.4). No React, no RN imports — unit-tested in tests/teacher-card.test.ts.
import type { AssignBoardTopic, IssueHomeworkRequest } from '@/api/types';
import { LIMITS } from '@/api/types/limits';
import { hasNoneFree, pickerRows, type PickerNumber, type PickerView } from '@/components/lesson-number-picker/logic';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { DEVICE_ZONE, parseLocalDateTimeInput, type DisplayZone } from '@/domain/time-zone';

/** The rules every sheet «Добавить номер» goes by as well. */
export { factsInLine, numberNote, numbersOnLessons, openingTopicId, unfinishedHomeworkNumbers, unmarkedLessonNumbers } from '@/components/student-number-facts/logic';
/** The deadline in the answer to «Выдать», here and in a draft. */
export { issuedDeadline } from '@/domain/dates';

export const ASSIGN_TITLE_MAX = LIMITS.maxTitleLength;

export type AssignNumber = AssignBoardTopic['numbers'][number];

/** The topic shown on the board: the chosen one while it still exists, else the first (the site's default). */
export function pickTopic(topics: readonly AssignBoardTopic[], topicId: string | null): AssignBoardTopic | null {
  return topics.find((topic) => topic.id === topicId) ?? topics[0] ?? null;
}

/** How many numbers of the topic are «не решено»: the sheet of the topics says where there is something to give again. */
export function unsolvedCount(topic: Pick<AssignBoardTopic, 'numbers'>): number {
  return topic.numbers.filter((number) => number.status === 'RED').length;
}

/** Tapping a card adds the number to the end of the selection or takes it out (tap order is kept). */
export function toggleSelection(selected: readonly string[], homeworkNumberId: string): string[] {
  return selected.includes(homeworkNumberId)
    ? selected.filter((id) => id !== homeworkNumberId)
    : [...selected, homeworkNumberId];
}

/**
 * Numbers of the selection that can still be issued: a refetch may have removed some from the board, or the student may
 * have solved one meanwhile — a number that already counts as done is not taken into a homework (98 O4). The selection
 * spans topics: switching the topic keeps it (owner decision 01.12.2026 — one homework may hold numbers of
 * several topics).
 */
export function liveSelection(topics: readonly Pick<AssignBoardTopic, 'numbers'>[] | null | undefined, selected: readonly string[]): string[] {
  if (!topics) return [];
  const ids = new Set(topics.flatMap((topic) => topic.numbers.filter((number) => !isCountedAsSolved(number.status)).map((number) => number.id)));
  return selected.filter((id) => ids.has(id));
}

/** How many of the selected numbers belong to each topic (the topic select's «· выбрано N»). */
export function selectedByTopic(topics: readonly Pick<AssignBoardTopic, 'id' | 'numbers'>[], selected: readonly string[]): Map<string, number> {
  const chosen = new Set(selected);
  const counts = new Map<string, number>();
  for (const topic of topics) {
    const n = topic.numbers.filter((number) => chosen.has(number.id)).length;
    if (n > 0) counts.set(topic.id, n);
  }
  return counts;
}

/**
 * Statements of the topic's numbers: the board carries them for the first topic only; for any other
 * topic they come from `GET /topics/{topicId}/conditions` and are merged in when they arrive.
 */
export function withConditions(topic: AssignBoardTopic, conditions: Readonly<Record<string, string | null>> | undefined): AssignNumber[] {
  if (topic.conditionsLoaded || !conditions) return topic.numbers;
  return topic.numbers.map((number) => ({ ...number, conditionLatex: conditions[number.id] ?? number.conditionLatex }));
}

/** A number stands in the grid of a tablet at the left or at the right; on a phone it has the row to itself. */
export type AssignRow =
  | { kind: 'number'; key: string; number: AssignNumber; counted: boolean; column: number }
  /** «Все номера темы уже засчитаны»: there is nothing to choose. */
  | { kind: 'allCounted'; key: string }
  /** «Уже заданы (7)», «Уже засчитаны (5)»: the folds over what he has been given already and over what cannot be issued. */
  | { kind: 'givenToggle' | 'countedToggle'; key: string; count: number; open: boolean };

const pickerNumbers = (numbers: readonly AssignNumber[], isGiven: (homeworkNumberId: string) => boolean): PickerNumber[] =>
  numbers.map(({ id, number, status }) => ({ id, number, counted: isCountedAsSolved(status), given: isGiven(id) }));

/**
 * What a topic has to give: `given` — nothing but what he has been given already («Свободных номеров в теме нет», and that fold is open);
 * `nothing` — not one card of it can be ticked, every number is counted or there are none: the way on is another topic.
 */
export function topicRoom(numbers: readonly AssignNumber[], isGiven: (homeworkNumberId: string) => boolean): 'free' | 'given' | 'nothing' {
  if (numbers.every((number) => isCountedAsSolved(number.status))) return 'nothing';
  return hasNoneFree(pickerNumbers(numbers, isGiven)) ? 'given' : 'free';
}

/**
 * The rows of a topic, in the order of every list a number is chosen from (`pickerRows`): first what there is to give, then — folded — what the
 * student has to solve already, which can be chosen all the same, then what counts as done and only says why it cannot. Mixed with the others
 * in the order of the bank they put the first number to choose a screen and a half down, and one that was given yesterday was given once more (round 9).
 */
export function assignRows(
  numbers: readonly AssignNumber[],
  { isGiven, selected, open }: { isGiven: (homeworkNumberId: string) => boolean; selected: readonly string[]; open: PickerView['open'] },
  columns: number,
): AssignRow[] {
  const byId = new Map(numbers.map((number) => [number.id, number] as const));
  const rows = pickerRows(pickerNumbers(numbers, isGiven), new Set(selected), { open });
  let column = 0;
  return rows.flatMap((row): AssignRow[] => {
    if (row.kind !== 'number') {
      column = 0;
      return row.kind === 'more' ? [] : [row];
    }
    const number = byId.get(row.key);
    return number ? [{ kind: 'number', key: row.key, number, counted: isCountedAsSolved(number.status), column: column++ % columns }] : [];
  });
}

/** So many rows under the topic are in sight without a move. */
const IN_SIGHT_ROWS = 1;

/**
 * Where the page opens when its topic was pressed in «Не решено»: at the first number that is not solved — with the head of «Уже заданы» over it, when it
 * is the first one there. In a topic of a hundred the numbers he had pressed stood under forty free ones. 0 — at the top.
 */
export function unsolvedRowIndex(rows: readonly AssignRow[]): number {
  const found = rows.findIndex((row) => row.kind === 'number' && row.number.status === 'RED');
  const index = rows[found - 1]?.kind === 'givenToggle' ? found - 1 : found;
  return index <= IN_SIGHT_ROWS ? 0 : index;
}

/** The assign button is live only with at least one number and a deadline. */
export function canAssign(selectedCount: number, deadline: string): boolean {
  return selectedCount > 0 && deadline.trim() !== '';
}

/**
 * What is chosen on the tab and not issued. It outlives the tab (`useKeptForm`): every segment of the card is a page of its own, and one
 * look at «ДЗ» emptied it.
 */
export type AssignForm = {
  /** The topic whose numbers are shown. */
  topicId: string | null;
  /** In the order they were pressed, of any topics. */
  selected: readonly string[];
  /** A wall-clock value of the device. */
  deadline: string;
  title: string;
};
export const EMPTY_ASSIGN_FORM: AssignForm = { topicId: null, selected: [], deadline: '', title: '' };

export function isAssignForm(value: unknown): value is AssignForm {
  if (typeof value !== 'object' || value === null) return false;
  const { topicId, selected, deadline, title } = value as Record<string, unknown>;
  return (topicId === null || typeof topicId === 'string') && Array.isArray(selected) && selected.every((id) => typeof id === 'string') && typeof deadline === 'string' && typeof title === 'string';
}

/** A topic that was only looked at is no homework. */
export function isAssignFormEmpty(form: AssignForm): boolean {
  return form.selected.length === 0 && form.deadline === '' && form.title.trim() === '';
}

/** The deadline of a homework begun yesterday may be over by now: it is asked for anew. `openedAt` — when the page was opened. */
export function liveDeadline(deadline: string, openedAt: number, zone: DisplayZone = DEVICE_ZONE): string {
  const at = parseLocalDateTimeInput(deadline, zone);
  return at && at.getTime() > openedAt ? deadline : '';
}

/** Where the begun homework of a student lies. */
export const assignFormOf = (studentId: string) => ({ member: 'teacherStudents', name: 'assign', id: studentId }) as const;

export type AssignDraft = { studentId: string; selected: readonly string[]; deadline: string; title: string };

/**
 * Body of `POST /teacher/homeworks`, or `null` when nothing is selected or the deadline (a wall-clock
 * picker value of the device zone, converted to an instant here — the server gets an ISO with the zone)
 * cannot be read — the site's client-side guard. A blank title is not sent; the topic is not sent either:
 * the numbers may span topics and the server picks the main one.
 */
export function buildIssueRequest(draft: AssignDraft, zone: DisplayZone = DEVICE_ZONE): IssueHomeworkRequest | null {
  if (draft.selected.length === 0) return null;
  const deadline = parseLocalDateTimeInput(draft.deadline, zone);
  if (!deadline) return null;
  const title = draft.title.trim().slice(0, ASSIGN_TITLE_MAX);
  return {
    studentId: draft.studentId,
    homeworkNumberIds: [...draft.selected],
    deadlineAt: deadline.toISOString(),
    ...(title ? { title } : {}),
  };
}
