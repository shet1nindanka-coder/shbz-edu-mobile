// Pure rules of «Новое занятие» (93-sync-lessons §2.5; the site's `lesson-kind-switch.tsx`,
// `lesson-form-fields.tsx`, `solo-lesson-compose-form.tsx`, `open-lesson-create-form.tsx`): the kind of the
// lesson, the shared «Когда» fields, the mode of the tasks, the duration stepper, the student chooser's query
// and the request bodies. No React, no RN imports — unit-tested in tests/planner-new-lesson.test.ts.
import type { CreateLessonInput, CreateOpenLessonInput, LessonFormMember, LessonTargetQuery, ScheduleLessonDto } from '@/api/types';
import { META_LIMITS } from '@/api/types/limits';
import { pickerTimeMissing, pickerValueInPast } from '@/domain/datetime-picker-value';
import { OPEN_LESSON_DEFAULT_CAPACITY, OPEN_LESSON_MAX_CAPACITY } from '@/domain/open-lesson';
import { DEVICE_ZONE, parseLocalDateTimeInput, zonedDayKey, type DisplayZone } from '@/domain/time-zone';

// ───────────────────────────── the kind ─────────────────────────────

/** «Одному ученику» · «Открытое, с записью». */
export type LessonKind = 'solo' | 'open';

/** `kind = params.kind === "open" ? "open" : "solo"` — a route param is untrusted: anything else is solo. */
export function lessonKindOf(param: unknown): LessonKind {
  return param === 'open' ? 'open' : 'solo';
}

// ───────────────────────────── «Когда» ─────────────────────────────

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
 * The fields every kind shares (the site's `LessonWhenFields`): the start, the duration and an optional
 * title. One value for the whole screen, so the AI ↔ manual switch keeps what was entered.
 */
export type LessonWhen = {
  /** Device wall clock `YYYY-MM-DDTHH:mm`; a day alone `YYYY-MM-DD` while the time is not picked; "" — empty. */
  startsAt: string;
  durationMinutes: number;
  title: string;
};

/** The site's `EMPTY_LESSON_WHEN`: no start, 60 minutes, no title. */
export const EMPTY_LESSON_WHEN: LessonWhen = { startsAt: '', durationMinutes: DURATION.default, title: '' };

/** Why the start cannot be sent yet: nothing picked, a day without a time, or a time that has passed. */
export type LessonWhenProblem = 'empty' | 'timeMissing' | 'past';

/** The start of a lesson is complete and not in the past (owner 09.12.2026); `now` is the device clock. */
export function lessonWhenProblem(when: Pick<LessonWhen, 'startsAt'>, now: Date = new Date()): LessonWhenProblem | null {
  const value = when.startsAt.trim();
  if (!value) return 'empty';
  if (pickerTimeMissing(value)) return 'timeMissing';
  return pickerValueInPast(value, now) ? 'past' : null;
}

/** The submit of every kind is off until this holds. */
export function lessonWhenReady(when: Pick<LessonWhen, 'startsAt'>, now: Date = new Date()): boolean {
  return lessonWhenProblem(when, now) === null;
}

/**
 * The «Когда» part of a request body: the start as an ISO instant of the device wall clock, the duration in
 * 15..240 (60 when unusable), the title trimmed and left out when empty (the server names the lesson).
 */
export function lessonWhenPayload(when: LessonWhen, zone: DisplayZone = DEVICE_ZONE): { title?: string; startsAt: string; durationMinutes: number } {
  const title = when.title.trim();
  const value = when.startsAt.trim();
  const instant = value ? parseLocalDateTimeInput(value, zone) : null;
  return {
    ...(title ? { title } : {}),
    // A value the form never lets out (empty, a day alone, malformed) goes as typed: the server answers
    // `400 startsAtRequired` / `invalidStartsAt` (94 R11).
    startsAt: instant ? instant.toISOString() : value,
    durationMinutes: clampDuration(when.durationMinutes),
  };
}

/** The time a form has picked, as instants; null until the start is complete. */
export type LessonSlot = { from: number; to: number };

export function lessonSlot(when: Pick<LessonWhen, 'startsAt' | 'durationMinutes'>, zone: DisplayZone = DEVICE_ZONE): LessonSlot | null {
  const value = when.startsAt.trim();
  if (!value || pickerTimeMissing(value)) return null;
  const from = parseLocalDateTimeInput(value, zone)?.getTime();
  return from === undefined ? null : { from, to: from + clampDuration(when.durationMinutes) * 60_000 };
}

/** When a lesson of the schedule ends by its duration. */
export function lessonEndsAt(lesson: Pick<ScheduleLessonDto, 'startsAt' | 'durationMinutes'>): number {
  return Date.parse(lesson.startsAt) + lesson.durationMinutes * 60_000;
}

/**
 * The teacher's own lessons that take a part of the picked time, by their start: he is told, nothing is forbidden. A lesson
 * that begins the minute another ends is no clash; a finished one, somebody else's and the one being moved do not count.
 */
export function overlappingLessons<T extends Pick<ScheduleLessonDto, 'id' | 'startsAt' | 'durationMinutes' | 'status' | 'canOpenBoard'>>(
  slot: LessonSlot | null,
  lessons: readonly T[],
  exceptId?: string,
): T[] {
  if (!slot) return [];
  return lessons
    .filter(
      (lesson) =>
        lesson.canOpenBoard && lesson.status !== 'FINISHED' && lesson.id !== exceptId && Date.parse(lesson.startsAt) < slot.to && slot.from < lessonEndsAt(lesson),
    )
    .sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt));
}

/** The hands of the picker's clock go by five minutes. */
const FREE_STEP_MS = 5 * 60_000;

/**
 * The first start on the same day, not earlier than the picked one, from which the whole lesson fits between the teacher's others:
 * «Свободно с 21:45». Null — the picked time is free itself, or nothing is left of that day.
 */
export function nextFreeStart<T extends Pick<ScheduleLessonDto, 'id' | 'startsAt' | 'durationMinutes' | 'status' | 'canOpenBoard'>>(
  slot: LessonSlot | null,
  lessons: readonly T[],
  exceptId?: string,
  zone: DisplayZone = DEVICE_ZONE,
): number | null {
  if (!slot) return null;
  const length = slot.to - slot.from;
  let from = slot.from;
  for (;;) {
    const inTheWay = overlappingLessons({ from, to: from + length }, lessons, exceptId);
    if (inTheWay.length === 0) break;
    // Every round goes past the end of at least one lesson.
    from = Math.ceil(Math.max(...inTheWay.map(lessonEndsAt)) / FREE_STEP_MS) * FREE_STEP_MS;
  }
  return from === slot.from || zonedDayKey(from, zone) !== zonedDayKey(slot.from, zone) ? null : from;
}

// ───────────────────────────── solo: the tasks ─────────────────────────────

/** «Задания»: the AI picks them, or the teacher ticks them in the number grid. */
export type ComposeMode = 'ai' | 'manual';

/** The site's default: `aiAvailable || topics.length === 0 ? "ai" : "manual"`. */
export function defaultComposeMode(aiAvailable: boolean, topicCount: number): ComposeMode {
  return aiAvailable || topicCount === 0 ? 'ai' : 'manual';
}

/**
 * The mode shown: the teacher's choice unless it became unavailable while the form was open (the form data
 * is re-read) — AI switched off with topics to pick from, or the bank emptied; else the default.
 */
export function composeModeOf(chosen: ComposeMode | null, aiAvailable: boolean, topicCount: number): ComposeMode {
  if (chosen === 'ai' && !aiAvailable && topicCount > 0) return 'manual';
  if (chosen === 'manual' && topicCount === 0) return 'ai';
  return chosen ?? defaultComposeMode(aiAvailable, topicCount);
}

/** Body of `POST /teacher/lessons` for the AI mode: the note in words (no topic picker) and the speed. */
export function buildAiLessonInput(
  input: { studentId: string; teacherNote: string; speed: number | null },
  when: LessonWhen,
  zone: DisplayZone = DEVICE_ZONE,
): CreateLessonInput {
  return {
    studentIds: [input.studentId],
    ...lessonWhenPayload(when, zone),
    teacherNote: input.teacherNote.trim(),
    speeds: { [input.studentId]: input.speed },
  };
}

/** Body of `POST /teacher/lessons` for the manual mode: no AI, the numbers in the order they were picked. */
export function buildManualLessonInput(input: { studentId: string; numberIds: readonly string[] }, when: LessonWhen, zone: DisplayZone = DEVICE_ZONE): CreateLessonInput {
  return {
    studentIds: [input.studentId],
    ...lessonWhenPayload(when, zone),
    topicIds: [],
    teacherNote: '',
    skipPlan: true,
    numberIds: [...input.numberIds],
  };
}

// ───────────────────────────── open ─────────────────────────────

export const CAPACITY_MIN = 1;
export const CAPACITY_MAX = OPEN_LESSON_MAX_CAPACITY;
export const CAPACITY_DEFAULT = OPEN_LESSON_DEFAULT_CAPACITY;

/** Body of `POST /teacher/open-lessons`. A developer may name the leader; a teacher leads it himself. */
export function buildOpenLessonInput(
  input: { capacity: number; teacherId: string | null },
  when: LessonWhen,
  role: 'TEACHER' | 'DEVELOPER',
  zone: DisplayZone = DEVICE_ZONE,
): CreateOpenLessonInput {
  const capacity = Number.isFinite(input.capacity) ? Math.round(input.capacity) : CAPACITY_DEFAULT;
  return {
    ...lessonWhenPayload(when, zone),
    capacity: Math.min(CAPACITY_MAX, Math.max(CAPACITY_MIN, capacity)),
    ...(role === 'DEVELOPER' && input.teacherId ? { teacherId: input.teacherId } : {}),
  };
}

// ───────────────────────────── the student chooser ─────────────────────────────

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

/** The speed the form shows and sends: the profile's CURRENT speed until the teacher picks one for this lesson. */
export function currentSpeed(member: Pick<LessonFormMember, 'speed'>, picked: number | null | undefined): number | null {
  return picked === undefined ? (member.speed ?? null) : picked;
}

// ───────────────────────────── lists of ids ─────────────────────────────

/**
 * Students the draft form sends (§1.2.d, §1.6 "all checked"): every CURRENT member except those the teacher
 * unchecked. The member list is re-read while the form is open (it first renders from the cached answer),
 * so the default is derived from the list on every render instead of being copied once.
 */
export function checkedMemberIds(members: readonly { id: string }[], uncheckedIds: readonly string[]): string[] {
  return members.filter((member) => !uncheckedIds.includes(member.id)).map((member) => member.id);
}

/** Adds or removes an id, keeping the order of selection (it is the order of the lesson). */
export function toggleId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((current) => current !== id) : [...ids, id];
}
