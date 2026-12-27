// Ported 1:1 from the site (lib/open-lesson.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
// [MOBILE] `ScheduleLesson` has no `autoTitle` / `subject` (the mock sends the display title, 94 R1) and its
// `topicTitles` is required, `[]` where it does not apply (94 R2).
// Открытые занятия — чистые правила (без БД): места, запись ученика, ведущий.
// Открытое занятие общее для платформы: стоит в календаре, ученик записывается
// сам (запись = LessonParticipant), ведущим становится учитель, который его
// создал или взял. Статус — производный от расписания (lib/lesson-status.ts).

import type { DerivedLessonStatus } from "./lesson-status";

/** Мест по умолчанию в форме создания. */
export const OPEN_LESSON_DEFAULT_CAPACITY = 10;
/** Предел мест: больше не размещает доска урока (как MAX_GROUP_SIZE у группового занятия). */
export const OPEN_LESSON_MAX_CAPACITY = 30;

/**
 * Число мест из формы. null — поле пустое или мусор: вызывающий подставляет значение
 * по умолчанию. Дробное округляется вниз, выход за границы прижимается к ним.
 */
export function normalizeCapacity(raw: unknown): number | null {
  const value = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : Number.NaN;

  if (!Number.isFinite(value)) {
    return null;
  }

  return Math.min(OPEN_LESSON_MAX_CAPACITY, Math.max(1, Math.floor(value)));
}

/** Сколько мест осталось; null — занятие без ограничения мест. */
export function seatsLeft(capacity: number | null, taken: number): number | null {
  if (capacity === null) {
    return null;
  }

  return Math.max(0, capacity - Math.max(0, taken));
}

/** Просьба ученика присоединиться к идущему занятию (LessonJoinRequest.status). */
export type JoinRequestStatus = "PENDING" | "APPROVED" | "DECLINED";

/**
 * Что ученик может сделать с занятием в календаре. До начала записывается сам, после
 * начала — только просит ведущего пустить:
 * - enrolled — записан, до начала может отписаться;
 * - available — занятие не началось, места есть: можно записаться;
 * - full — мест нет;
 * - request — занятие идёт, места есть: можно попроситься;
 * - requested — попросился, ждёт решения ведущего (может отозвать просьбу);
 * - declined — ведущий отказал: на это занятие снова не попроситься;
 * - locked — записан, занятие уже началось или прошло: отписаться нельзя;
 * - closed — не записан, занятие завершено (по расписанию или досрочно).
 */
export type SignupState = "enrolled" | "available" | "full" | "request" | "requested" | "declined" | "locked" | "closed";

export function resolveSignupState(input: {
  status: DerivedLessonStatus;
  capacity: number | null;
  taken: number;
  enrolled: boolean;
  /** Просьба этого ученика присоединиться; null — не просился. */
  joinRequest: JoinRequestStatus | null;
}): SignupState {
  const beforeStart = input.status === "PLANNED";

  if (input.enrolled) {
    return beforeStart ? "enrolled" : "locked";
  }

  const noSeats = seatsLeft(input.capacity, input.taken) === 0;

  if (beforeStart) {
    return noSeats ? "full" : "available";
  }

  if (input.status !== "ACTIVE") {
    return "closed";
  }

  // Ждущая просьба остаётся просьбой, даже если места тем временем кончились: решает ведущий.
  if (input.joinRequest === "PENDING") {
    return "requested";
  }

  if (input.joinRequest === "DECLINED") {
    return "declined";
  }

  return noSeats ? "full" : "request";
}

/**
 * Что учитель может сделать с открытым занятием. Ведущих может быть несколько:
 * - claim — ведущих нет, занятие ещё не прошло: можно взять;
 * - join — ведущие уже есть, занятие ещё не прошло: можно вести вместе с ними;
 * - release — ведёт сам, занятие ещё не началось: можно отказаться;
 * - own — ведёт сам, занятие идёт или прошло: отказаться уже нельзя;
 * - taken — занятие прошло, его вели другие учителя;
 * - none — ведущих нет, занятие уже прошло.
 */
export type LeadState = "claim" | "join" | "release" | "own" | "taken" | "none";

export function resolveLeadState(input: {
  status: DerivedLessonStatus;
  teacherId: string | null;
  /** Соведущие (LessonCoTeacher); не передано — их нет. */
  coTeacherIds?: readonly string[];
  viewerId: string;
}): LeadState {
  const coTeacherIds = input.coTeacherIds ?? [];

  if (input.teacherId === input.viewerId || coTeacherIds.includes(input.viewerId)) {
    return input.status === "PLANNED" ? "release" : "own";
  }

  const hasLeaders = input.teacherId !== null || coTeacherIds.length > 0;

  if (input.status === "FINISHED") {
    return hasLeaders ? "taken" : "none";
  }

  return hasLeaders ? "join" : "claim";
}

/** Занятие в расписании: строка календаря и карточка списка. Собирает lib/open-lessons-data.ts. */
export type ScheduleLesson = {
  id: string;
  title: string;
  /** ISO-строка: в расписание попадают только занятия с назначенным временем. */
  startsAt: string;
  durationMinutes: number;
  status: DerivedLessonStatus;
  /** Урок открыт для работы сейчас — с запасом до начала и после конца (deriveLessonStatus). */
  openForWork: boolean;
  /** false — обычный урок учителя (не для записи): в расписании виден только своим. */
  isOpen: boolean;
  teacherId: string | null;
  teacherName: string | null;
  /** Имена всех ведущих-учителей: основной первым, дальше соведущие. */
  teacherNames: string[];
  /**
   * Ведущие, кроме самого зрителя: себя учитель видит бейджем «Вы ведёте», и «Ведёт …» с его же
   * именем повторяло бы его (решение владельца 09.12.2026). У ученика и разработчика — все ведущие.
   */
  otherTeacherNames: string[];
  /**
   * Ученики обычного (не открытого) урока — вместо «Не для записи». Только учителю и
   * разработчику; ученику и у открытого занятия — пусто.
   */
  studentNames: string[];
  /**
   * Ученику — темы своего занятия: тема урока и темы номеров его набора (без самих номеров,
   * QA 09.12.2026). У чужих занятий и у учителя — пусто.
   */
  topicTitles: string[];
  capacity: number | null;
  taken: number;
  /** Ученику: мест на занятии больше, чем в его видеозвонке, — об этом лучше узнать до записи, а не на входе. */
  callSeatsShort?: boolean;
  /** Для ученика: что можно сделать с занятием; null — зритель не ученик или урок не открытый. */
  signup: SignupState | null;
  /** Ученик — участник (записался сам или назначен учителем). */
  enrolled: boolean;
  /** Для учителя: взять/отказаться; null — зритель не учитель или урок не открытый. */
  lead: LeadState | null;
  /** Учитель-ведущий и разработчик открывают доску урока. */
  canOpenBoard: boolean;
};

export type ScheduleViewerRole = "STUDENT" | "TEACHER" | "DEVELOPER";

/** Имена ведущих без самого зрителя (порядок сохраняется: основной первым). */
export function leaderNamesExceptViewer(leaders: { id: string; name: string }[], viewerId: string) {
  return leaders.filter((leader) => leader.id !== viewerId).map((leader) => leader.name);
}

/** «Моё» занятие: ученик записан, учитель ведёт. Так же отмечается день в календаре. */
export function isOwnScheduleLesson(
  lesson: Pick<ScheduleLesson, "enrolled" | "canOpenBoard">,
  viewerRole: ScheduleViewerRole
) {
  if (viewerRole === "STUDENT") {
    return lesson.enrolled;
  }

  // Разработчик открывает доску любого занятия, но «своих» занятий у него нет.
  return viewerRole === "TEACHER" && lesson.canOpenBoard;
}

/** Подписи двух частей списка занятий. `own` пусто — подписывать нечего: своих нет или только они. */
export type ScheduleListParts = { own: string | null; other: string; otherHint: string | null };

/**
 * Свои занятия и остальные стоят двумя частями: вперемешку чужое принимали за своё (тестировщики, 23.12.2026).
 * «Можно записаться» и «Можно вести» — пока это правда хотя бы для одного; мест нет или отказали — «Открытые занятия».
 */
export function scheduleListParts(
  lessons: readonly Pick<ScheduleLesson, "enrolled" | "canOpenBoard" | "signup" | "lead">[],
  viewerRole: Exclude<ScheduleViewerRole, "DEVELOPER">,
  // [MOBILE] The hints are optional: the staff's schedule says in the sheet of a lesson what leading means (100 R27) and passes none.
  texts: { mine: string; open: string; canSignUp: string; canLead: string; canSignUpHint?: string; canLeadHint?: string }
): ScheduleListParts {
  const others = lessons.filter((lesson) => !isOwnScheduleLesson(lesson, viewerRole));
  const student = viewerRole === "STUDENT";
  const canTake = others.some((lesson) =>
    student
      ? lesson.signup === "available" || lesson.signup === "request" || lesson.signup === "requested"
      : lesson.lead === "claim" || lesson.lead === "join"
  );

  return {
    own: others.length > 0 && others.length < lessons.length ? texts.mine : null,
    other: canTake ? (student ? texts.canSignUp : texts.canLead) : texts.open,
    otherHint: canTake ? ((student ? texts.canSignUpHint : texts.canLeadHint) ?? null) : null
  };
}
