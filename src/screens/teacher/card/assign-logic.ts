// Pure rules of the "Assign homework" segment of the student card (docs/spec/04-teacher-students.md S5,
// §3.4). No React, no RN imports — unit-tested in tests/teacher-card.test.ts.
import type { AssignBoardTopic, IssueHomeworkRequest } from '@/api/types';
import { LIMITS } from '@/api/types/limits';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { DEVICE_ZONE, parseLocalDateTimeInput, type DisplayZone } from '@/domain/time-zone';

export const ASSIGN_TITLE_MAX = LIMITS.maxTitleLength;

export type AssignNumber = AssignBoardTopic['numbers'][number];

/** The topic shown on the board: the chosen one while it still exists, else the first (the site's default). */
export function pickTopic(topics: readonly AssignBoardTopic[], topicId: string | null): AssignBoardTopic | null {
  return topics.find((topic) => topic.id === topicId) ?? topics[0] ?? null;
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

/** The assign button is live only with at least one number and a deadline. */
export function canAssign(selectedCount: number, deadline: string): boolean {
  return selectedCount > 0 && deadline.trim() !== '';
}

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
