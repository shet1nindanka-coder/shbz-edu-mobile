// Ported 1:1 from the site (lib/lesson-call.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]. The API layer re-exports the role, phase, mode and failure
// types (`src/api/types/lesson-calls.ts`, docs/spec/95-sync-lesson-call.md §3.7). Not `calls` — those are parent calls.
/* eslint-disable @typescript-eslint/array-type -- the site writes `Array<…>`; the body stays verbatim to re-port */
import { deriveLessonStatus, LESSON_OPEN_AFTER_MS, LESSON_OPEN_BEFORE_MS } from "./lesson-status";

/*
 * Видеозвонок занятия — чистые правила (тесты: tests/lesson-call.test.ts; ТЗ — docs/video-calls-tz.md).
 * Звонок не хранится в базе: комната — это среда плюс id занятия, поэтому он появляется вместе с
 * занятием, переезжает при переносе и исчезает при удалении. Доступ и окно считаются из занятия.
 */

export type LessonCallRole = "leader" | "student";
export type LessonCallPhase = "unscheduled" | "upcoming" | "open" | "closed";

/** Всего мест вместе с учителем (решение владельца 22.12.2026). */
export const LESSON_CALL_MAX_PARTICIPANTS = 12;
/** Ученикам — на одно меньше: место ведущего всегда свободно. */
export const LESSON_CALL_MAX_STUDENTS = LESSON_CALL_MAX_PARTICIPANTS - 1;
/** Предел комнаты на видеосервере: с запасом на соведущих и разработчика. */
export const LESSON_CALL_ROOM_CAPACITY = 14;
/** Ведущий может зайти и проверить звонок раньше учеников. */
export const LESSON_CALL_LEADER_BEFORE_MS = 30 * 60_000;

type CallLesson = {
  startsAt: Date | string | null;
  durationMinutes: number;
  status: string;
  finishedAt?: Date | string | null;
};

export function lessonCallWindow(lesson: CallLesson, role: LessonCallRole): { opensAt: Date; closesAt: Date } | null {
  const start = lesson.startsAt ? new Date(lesson.startsAt).getTime() : Number.NaN;

  if (!Number.isFinite(start)) {
    return null;
  }

  const planned = start + Math.max(0, lesson.durationMinutes) * 60_000 + LESSON_OPEN_AFTER_MS;
  const finished = lesson.finishedAt ? new Date(lesson.finishedAt).getTime() : Number.NaN;

  return {
    opensAt: new Date(start - (role === "leader" ? LESSON_CALL_LEADER_BEFORE_MS : LESSON_OPEN_BEFORE_MS)),
    closesAt: new Date(Number.isFinite(finished) ? Math.min(finished, planned) : planned)
  };
}

export function lessonCallPhase(lesson: CallLesson, role: LessonCallRole, now: number = Date.now()): LessonCallPhase {
  const window = lessonCallWindow(lesson, role);

  if (!window) {
    return "unscheduled";
  }

  // «Завершить занятие» закрывает и звонок: статус занятия — та же правда, что у вкладки «Урок».
  if (deriveLessonStatus(lesson, now) === "FINISHED" || now >= window.closesAt.getTime()) {
    return "closed";
  }

  return now < window.opensAt.getTime() ? "upcoming" : "open";
}

const PREFIX_PATTERN = /^[a-z][a-z0-9]{1,15}$/;

/** Имя комнаты: «stage-<id занятия>». Стенд и прод делят один видеосервер и различаются приставкой. */
export function lessonCallRoomName(prefix: string, lessonId: string) {
  if (!PREFIX_PATTERN.test(prefix)) {
    throw new Error("Bad LiveKit room prefix.");
  }

  return `${prefix}-${lessonId}`;
}

/** id занятия из имени комнаты; null — комната другой среды. */
export function lessonIdFromCallRoom(prefix: string, room: string): string | null {
  return room.startsWith(`${prefix}-`) ? room.slice(prefix.length + 1) || null : null;
}

export type LessonCallsMode = "off" | "selected" | "all";
export const LESSON_CALLS_MODES: readonly LessonCallsMode[] = ["off", "selected", "all"];

/** Выключатель в дев-панели: «выбранные учителя» — занятия, где ведёт хоть один из них. */
export function lessonCallsEnabled(
  settings: { lessonCallsMode: LessonCallsMode; lessonCallTeacherIds: string },
  leaderIds: readonly string[]
) {
  if (settings.lessonCallsMode === "all") {
    return true;
  }

  if (settings.lessonCallsMode !== "selected") {
    return false;
  }

  const selected = new Set(parseIdList(settings.lessonCallTeacherIds));

  return leaderIds.some((id) => selected.has(id));
}

/** «id1,id2» → список без мусора и повторов, не длиннее 200. */
export function parseIdList(value: string): string[] {
  return Array.from(new Set(value.split(",").map((part) => part.trim()).filter((part) => /^[A-Za-z0-9_-]{1,64}$/.test(part)))).slice(0, 200);
}

/**
 * Есть ли место. `others` — кто в звонке или уже получил пропуск, без самого входящего: повторный
 * вход и перенос на другое устройство место не занимают.
 */
export function hasCallSeat(role: LessonCallRole, others: ReadonlyArray<{ role: LessonCallRole }>) {
  if (role === "leader") {
    return others.length < LESSON_CALL_ROOM_CAPACITY;
  }

  const students = others.filter((other) => other.role === "student").length;

  return students < LESSON_CALL_MAX_STUDENTS && others.length < LESSON_CALL_MAX_PARTICIPANTS;
}

/** Мест на открытом занятии больше, чем учеников помещается в звонок. Записаться можно и так: занятие бывает очным. */
export function seatsExceedCall(capacity: string | number, callsEnabled: boolean) {
  return callsEnabled && Number(capacity) > LESSON_CALL_MAX_STUDENTS;
}

/**
 * Человек из имени подключения. Сайт входит в комнату ровно под id, но LiveKit с параметром `publish` в адресе
 * сам дописывает к имени «#что-угодно» — такое подключение ведущий не мог ни заглушить, ни удалить.
 */
export function callUserId(identity: string) {
  return identity.split("#", 1)[0];
}

/** Удалённых помним дольше любого занятия, но не навсегда: занятие могли перенести на другой день. */
export const CALL_REMOVAL_TTL_MS = 12 * 60 * 60_000;

export function isCallRemovalActive(removedAt: Date | null, now: number = Date.now()) {
  return removedAt !== null && now - removedAt.getTime() < CALL_REMOVAL_TTL_MS;
}

/**
 * Кого сверка отключает от звонка: подключения, которых сайт не открывал (имя не равно id), посторонних
 * занятию, удалённых ведущим и тех, у кого не осталось ни одного входа на сайт.
 */
export function callIntruders<T extends { id: string; identity: string }>(
  people: readonly T[],
  lesson: {
    leaderIds: readonly string[];
    /** Участники занятия; пусто, пока звонок ученикам закрыт. */
    studentIds: readonly string[];
    removedIds: readonly string[];
    developerIds: readonly string[];
    signedInIds: readonly string[];
  }
): T[] {
  const removed = new Set(lesson.removedIds);
  const allowed = new Set([...lesson.leaderIds, ...lesson.developerIds, ...lesson.studentIds.filter((id) => !removed.has(id))]);
  const signedIn = new Set(lesson.signedInIds);

  return people.filter((person) => person.identity !== person.id || !allowed.has(person.id) || !signedIn.has(person.id));
}

/** Причины, с которыми браузер сообщает о неудавшемся входе; остальное превращается в «other». */
export const LESSON_CALL_FAILURES = [
  "camera_denied",
  "mic_denied",
  "device_busy",
  "device_missing",
  "unsupported",
  "network",
  "server",
  "lost",
  "other"
] as const;
export type LessonCallFailure = (typeof LESSON_CALL_FAILURES)[number];

export function parseCallFailure(value: unknown): LessonCallFailure {
  return LESSON_CALL_FAILURES.includes(value as LessonCallFailure) ? (value as LessonCallFailure) : "other";
}

/** Браузер и система одной строкой для журнала: «Safari 18.1 · iOS 18.1». Полный User-Agent не пишем. */
export function describeBrowser(userAgent: string): string {
  const pick = (pattern: RegExp) => pattern.exec(userAgent)?.[1] ?? null;
  const browsers: Array<[string, RegExp]> = [
    ["Yandex", /YaBrowser\/(\d+(?:\.\d+)?)/],
    ["Edge", /Edg(?:A|iOS)?\/(\d+)/],
    ["Samsung Internet", /SamsungBrowser\/(\d+)/],
    ["Opera", /OPR\/(\d+)/],
    ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/],
    ["Chrome", /(?:Chrome|CriOS)\/(\d+)/],
    ["Safari", /Version\/(\d+(?:\.\d+)?).*Safari/]
  ];
  const browser = browsers.flatMap(([name, pattern]) => {
    const version = pick(pattern);
    return version ? [`${name} ${version}`] : [];
  })[0];
  const ios = pick(/(?:iPhone|iPad|CPU) OS (\d+[_.]\d+)/)?.replace("_", ".");
  const android = pick(/Android (\d+(?:\.\d+)?)/);
  const system = ios
    ? `iOS ${ios}`
    : android
      ? `Android ${android}`
      : /Mac OS X/.test(userAgent)
        ? "macOS"
        : /Windows/.test(userAgent)
          ? "Windows"
          : /Linux/.test(userAgent)
            ? "Linux"
            : null;

  return [browser ?? "?", system].filter(Boolean).join(" · ");
}
