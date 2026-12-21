// Pure rules of the "new lesson" forms (docs/spec/05-teacher-lessons-plans.md §1.2.d, §1.2.e): topic
// search, the duration stepper, per-student speeds and the request bodies. No React, no RN imports —
// unit-tested in tests/planner-lessons.test.ts.
import type { ComposeBoardTopic, CreateLessonInput, LessonFormMember, LessonTargetQuery, TopicOption } from '@/api/types';
import { META_LIMITS } from '@/api/types/limits';
import { DEVICE_ZONE, parseLocalDateTimeInput, type DisplayZone } from '@/domain/time-zone';

export const DURATION_STEP = 5;

const DURATION = META_LIMITS.lessonDurationMinutes;

/** Keeps a duration inside 15..240; anything unusable becomes the default 60. */
export function clampDuration(value: number): number {
  if (!Number.isFinite(value)) return DURATION.default;
  return Math.min(DURATION.max, Math.max(DURATION.min, Math.round(value)));
}

/** One press of the stepper: ±5 minutes, snapped to the 5-minute grid and clamped to 15..240. */
export function stepDuration(value: number, direction: 1 | -1): number {
  const current = clampDuration(value);
  const snapped = direction > 0 ? Math.floor(current / DURATION_STEP) * DURATION_STEP : Math.ceil(current / DURATION_STEP) * DURATION_STEP;
  return clampDuration(snapped + direction * DURATION_STEP);
}

/**
 * Topics matching the query: case-insensitive substring in the Russian locale, as the site's combobox.
 * An empty query keeps every topic (the phone picker is a full list with a search field).
 */
export function filterTopics<T extends TopicOption>(topics: readonly T[], query: string): T[] {
  const needle = query.trim().toLocaleLowerCase('ru-RU');
  if (!needle) return [...topics];
  return topics.filter((topic) => topic.title.toLocaleLowerCase('ru-RU').includes(needle));
}

/** A pause in typing before the chooser asks the server (it searches every student of the platform). */
export const TARGET_SEARCH_DELAY_MS = 300;

/** What the student chooser shows: `null` — the server's default (favorites if any, else everyone). */
export type TargetState = { scope: 'favorites' | 'all' | null; q: string; show: number | null };

/** `GET /teacher/lessons/new-options` query; defaults are left out. A query searches everyone. */
export function targetQuery(state: TargetState): LessonTargetQuery {
  const query: LessonTargetQuery = {};
  const q = state.q.trim();
  if (q) query.q = q;
  else if (state.scope) query.scope = state.scope;
  if (state.show !== null) query.show = state.show;
  return query;
}

/** Rows matching a search by name. */
export function filterByName<T extends { name: string }>(rows: readonly T[], query: string): T[] {
  const needle = query.trim().toLocaleLowerCase('ru-RU');
  if (!needle) return [...rows];
  return rows.filter((row) => row.name.toLocaleLowerCase('ru-RU').includes(needle));
}

/**
 * Students the form sends (§1.2.d, §1.6 "all checked"): every CURRENT member except those the teacher
 * unchecked. The member list is re-read while the form is open (it first renders from the cached answer),
 * so the default is derived from the list on every render instead of being copied once.
 */
export function checkedMemberIds(members: readonly { id: string }[], uncheckedIds: readonly string[]): string[] {
  return members.filter((member) => !uncheckedIds.includes(member.id)).map((member) => member.id);
}

/**
 * Speeds the form shows and sends: the member's CURRENT profile speed (`null` = "not set") unless the
 * teacher picked another one for this lesson. Picks of students that are no longer on the list are dropped.
 */
export function currentSpeeds(members: readonly LessonFormMember[], picked: Readonly<Record<string, number | null>>): Record<string, number | null> {
  return Object.fromEntries(members.map((member) => [member.id, member.id in picked ? (picked[member.id] ?? null) : (member.speed ?? null)]));
}

export type AiFormState = {
  title: string;
  durationMinutes: number;
  /** Device wall clock `YYYY-MM-DDTHH:mm`, or "" when not set. */
  startsAt: string;
  /** «Тема и пожелания для ИИ»: the topic is written in words, never picked (owner 01.12.2026). */
  teacherNote: string;
  studentIds: string[];
  speeds: Record<string, number | null>;
};

/**
 * `startsAt` on the wire: an ISO instant read from the device wall clock. A lesson always has a start now
 * (owner 09.12.2026, 94 R11): a missing time goes out as "" and the server answers `400 startsAtRequired`.
 */
// SYNC-TODO(planner): the form requires the time (`DateTimeField requireTime`, 93-sync-lessons §2.5), so "" never leaves it.
function startsAtIso(value: string, zone: DisplayZone): string {
  if (!value) return '';
  const instant = parseLocalDateTimeInput(value, zone);
  // A malformed picker value still goes out as typed: the server answers `400 invalidStartsAt`.
  return instant ? instant.toISOString() : value;
}

/** Body of `POST /teacher/lessons` for the AI form. Only the speeds of checked students are sent; no topics. */
export function buildAiLessonInput(state: AiFormState, zone: DisplayZone = DEVICE_ZONE): CreateLessonInput {
  const title = state.title.trim();
  const startsAt = startsAtIso(state.startsAt, zone);
  return {
    studentIds: state.studentIds,
    ...(title ? { title } : {}),
    durationMinutes: clampDuration(state.durationMinutes),
    startsAt,
    teacherNote: state.teacherNote.trim(),
    speeds: Object.fromEntries(state.studentIds.map((studentId) => [studentId, state.speeds[studentId] ?? null])),
  };
}

/** Body of `POST /teacher/lessons` for a manually composed individual lesson (no AI). */
export function buildManualLessonInput(
  input: {
    studentId: string;
    durationMinutes: number;
    startsAt: string;
    numberIds: string[];
  },
  zone: DisplayZone = DEVICE_ZONE,
): CreateLessonInput {
  const startsAt = startsAtIso(input.startsAt, zone);
  return {
    studentIds: [input.studentId],
    durationMinutes: clampDuration(input.durationMinutes),
    startsAt,
    teacherNote: '',
    skipPlan: true,
    numberIds: input.numberIds,
  };
}

/** Adds or removes an id, keeping the order of selection (it is the order of the lesson). */
export function toggleId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((current) => current !== id) : [...ids, id];
}

export type ComposeNumber = ComposeBoardTopic['numbers'][number];

/**
 * Statement of a number on the manual grid (A4 §3.10 rules C2, C4): the inlined one when the topic came
 * with its statements, otherwise the lazily fetched record of that topic (or nothing while it loads).
 */
export function composeStatement(
  topic: Pick<ComposeBoardTopic, 'conditionsLoaded'>,
  number: Pick<ComposeNumber, 'id' | 'conditionLatex'>,
  fetched: Record<string, string | null> | undefined,
): string | null {
  if (topic.conditionsLoaded) return number.conditionLatex ?? null;
  return fetched?.[number.id] ?? null;
}
