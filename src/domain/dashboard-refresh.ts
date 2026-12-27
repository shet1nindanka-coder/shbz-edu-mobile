// Ported 1:1 from the site (lib/dashboard-refresh.ts). Re-port instead of hand-editing; anything the app changes on
// purpose is marked [MOBILE]: `RealtimeEvent` has no `connected` frame (the client swallows it), exactly as the API
// type of the same name (`src/api/types/shared.ts`; tests/contract-drift.test.ts pins the pair). The app's URLs equal
// the site's paths, so the rules apply as they are.
import type { UserRole } from "./enums";

/*
 * Когда открытой вкладке перечитать страницу по живому событию — чистые правила, тесты в
 * tests/dashboard-refresh.test.ts. Сами события раздаёт lib/dashboard-realtime.ts, слушает
 * components/dashboard-realtime-listener.tsx.
 *
 * Перечитать страницу — это 5–85 мс процессора сервера, а процесс один на всех. Поэтому:
 * - обновляется только страница, на которой изменение видно;
 * - событие, которое приходит сразу всем (правка задачи в банке), вкладки разбирают не в одну
 *   секунду, а в случайные моменты: 100 одновременных обновлений занимали сервер на 2 с (22.12.2026);
 * - живое занятие обновляется быстро, обзорные страницы — не чаще раза в 10 секунд.
 */

export type RealtimeEvent = // [MOBILE]
  | { kind: "students-changed"; occurredAt: string }
  | { kind: "topic-content-changed"; occurredAt: string; topicId?: string }
  | { kind: "student-progress-changed"; occurredAt: string; studentId: string; topicId?: string }
  | { kind: "student-deadlines-changed"; occurredAt: string; studentId: string; topicId?: string }
  | { kind: "lesson-activity"; occurredAt: string; lessonId: string; teacherId: string | null; studentId?: string }
  | { kind: "schedule-changed"; occurredAt: string; lessonId?: string }
  | { kind: "notifications-changed"; occurredAt: string; userId: string };

export type RefreshPlan = {
  /** Через сколько перечитать страницу: события за это время сливаются в одно обновление. */
  delayMs: number;
  /** Не чаще, чем раз в столько: следующее обновление ждёт. */
  minGapMs: number;
};

/** Пауза, за которую соседние события одного действия сливаются в одно обновление. */
const SETTLE_MS = 1_500;
const OVERVIEW_GAP_MS = 10_000;

type RefreshInput = {
  role: UserRole;
  userId: string;
  pathname: string;
  event: RealtimeEvent;
  random?: () => number;
};

/** Раздел кабинета без роли: /teacher/lessons и /developer/lessons — одна страница. */
function sectionOf(pathname: string) {
  const [, , ...rest] = pathname.split("/");

  return `/${rest.join("/")}`;
}

function planForStudent(section: string, userId: string, event: RealtimeEvent, random: () => number): RefreshPlan | null {
  switch (event.kind) {
    // Условия и файлы тем: приходит каждому ученику платформы.
    case "topic-content-changed":
      return /^\/(theory|numbers\/|homeworks|lesson)/.test(section)
        ? { delayMs: SETTLE_MS + random() * 30_000, minGapMs: OVERVIEW_GAP_MS }
        : null;
    case "schedule-changed":
      return section === "/deadlines" ? { delayMs: SETTLE_MS + random() * 4_000, minGapMs: OVERVIEW_GAP_MS } : null;
    // Свои события: ДЗ, вердикт, итог, «тебя пустили». Живой урок — обычное обновление страницы.
    case "student-progress-changed":
    case "student-deadlines-changed":
    case "lesson-activity":
      return event.studentId === userId ? { delayMs: SETTLE_MS, minGapMs: 0 } : null;
    default:
      return null;
  }
}

function planForStaff(section: string, event: RealtimeEvent, isDeveloper: boolean, random: () => number): RefreshPlan | null {
  // [MOBILE] «Согласия родителей» is a page beside the students, not a student of this name: on the site no event reaches it, and the answer
  // of a parent who has just been written to never appeared on the open page.
  const onConsents = section === "/students/consents";
  const lessonId = /^\/lessons\/([^/]+)$/.exec(section)?.[1];
  const studentId = onConsents ? undefined : /^\/students\/([^/]+)/.exec(section)?.[1];
  // «new» — форма создания: перерисовывать её под руками незачем.
  const onLesson = lessonId !== undefined && lessonId !== "new";
  const live: RefreshPlan = { delayMs: SETTLE_MS, minGapMs: 0 };
  const overview: RefreshPlan = { delayMs: SETTLE_MS + random() * 2_000, minGapMs: OVERVIEW_GAP_MS };

  switch (event.kind) {
    case "topic-content-changed":
      return onLesson || /^\/(topics|homework-plans\/)/.test(section) || studentId
        ? { delayMs: SETTLE_MS + random() * 10_000, minGapMs: OVERVIEW_GAP_MS }
        : null;
    case "schedule-changed":
      return section === "/schedule" || section === "/lessons" ? overview : null;
    case "students-changed":
      return onConsents || /^\/(students|accounts|calls)$/.test(section) || (section === "/" && !isDeveloper) ? overview : null; // [MOBILE] onConsents
    case "lesson-activity":
      if (onLesson) {
        return event.lessonId === lessonId ? live : null;
      }

      if (studentId) {
        // Завершение и перенос занятия приходят без ученика: касаются ли они этого, браузер не знает.
        return event.studentId === studentId ? live : event.studentId === undefined ? overview : null;
      }

      return (section === "/" || section === "/lessons") && !isDeveloper ? overview : null;
    case "student-progress-changed":
    case "student-deadlines-changed":
      if (studentId) {
        return event.studentId === studentId ? live : null;
      }

      // [MOBILE] A changed answer about the AI comes as this event (100 R31); a mark of somebody is not the page's matter.
      if (onConsents) {
        return event.kind === "student-deadlines-changed" ? overview : null;
      }

      // На доске занятия видны ДЗ и отметки участников; кто участник, браузер не знает — обновляемся реже.
      if (onLesson) {
        return isDeveloper ? null : overview;
      }

      // Обзорные страницы учителя. Разработчик видит всю платформу: по действиям каждого ученика
      // его «Статистика» и «Темы» обновлялись бы непрерывно.
      return !isDeveloper && (section === "/" || section === "/students") ? overview : null;
    default:
      return null;
  }
}

export function planRefresh({ role, userId, pathname, event, random = Math.random }: RefreshInput): RefreshPlan | null {
  const section = sectionOf(pathname);

  return role === "STUDENT"
    ? planForStudent(section, userId, event, random)
    : planForStaff(section, event, role === "DEVELOPER", random);
}

/**
 * Поток восстановился после обрыва: события за это время потеряны, страницу перечитываем один раз.
 * После перезапуска сервера так делают все вкладки сразу — разносим их по времени; живое занятие ждёт меньше.
 */
export function reconnectRefreshDelay(pathname: string, random: () => number = Math.random): number {
  return SETTLE_MS + random() * (/^\/(student\/lesson|(teacher|developer)\/lessons\/)/.test(pathname) ? 2_000 : 12_000);
}

/**
 * Пауза перед новой попыткой открыть поток. Сам браузер переподключается только после обрыва сети;
 * ответ с ошибкой (502 при перезапуске сайта, 429 у третьей вкладки) закрывает поток навсегда.
 */
export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(60_000, 4_000 * 2 ** Math.min(attempt, 4));

  return base * (0.6 + random() * 0.8);
}
