// Ported 1:1 from the site (lib/lesson-class-overview.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]: times are formatted with the `dates.ts` tables
// in a `DisplayZone` instead of `Intl` with an IANA zone name.
import { format } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locale";

import type { AttendanceValue } from "./attendance";
import { formatClockTime } from "./dates";
import { computeIdleLevel, openLessonWork, type IdleLevel } from "./lesson-live";
import { DEVICE_ZONE, type DisplayZone } from "./time-zone";

/*
 * «Класс сейчас» на пульте урока: по каждому ученику — шкала итогов по номерам и сигнал «к кому подойти»,
 * по классу — сводка отметок. Чистая логика без React и prisma, тесты — tests/lesson-class-overview.test.ts.
 * Повод подойти считает liveSignal — и для строки пульта, и для чипа в шапке карточки ниже: слова и минуты у них
 * всегда одни.
 */

type OverviewItem = {
  isExtra: boolean;
  /** Итог урока (SOLVED / PARTIAL / NOT_SOLVED / SKIPPED), null — ещё не отмечен. */
  result: string | null;
  /** Последняя сдача номера на уроке, null — ученик его не сдавал. status — статус проверки ИИ. */
  submission: { submittedAt: string; status: string; verdict?: string | null; checkSkipped?: boolean } | null;
  /** Тема номера; не передана — тема под именем не показывается. */
  topicTitle?: string | null;
  /** Когда номер попал в набор: до этого ученику нечего было сдавать, и молчание не простой. */
  createdAt?: string;
  /** Когда поставлен итог; null или нет — неизвестно. */
  markedAt?: string | null;
};

export type ClassOverviewParticipant = {
  id: string;
  studentName: string;
  joinedAt: string | null;
  /** Когда ученик появился в занятии: опоздавшего пустили на 20-й минуте — он не «20 мин не в классе». */
  addedAt?: string;
  /** Отметка посещаемости: поставленной учителем плашка не противоречит. */
  attendance?: AttendanceValue;
  items: OverviewItem[];
};

/**
 * Сегмент шкалы: итог номера, «сдано и ждёт отметки» (контур), «сдано, на проверке» (тихий контур:
 * итог поставит проверка ИИ) или «не сдано» (пустая дорожка).
 */
export type ClassOverviewSegment = "SOLVED" | "PARTIAL" | "NOT_SOLVED" | "SKIPPED" | "awaiting" | "checking" | "empty";

/** Сигнал справа в строке ученика; null — сказать нечего (в наборе нет номеров у завершённого урока). */
export type ClassOverviewSignal =
  | { kind: "idleAlert"; minutes: number }
  /** urgent — самая старая сдача ждёт отметки дольше порога тревоги: строка красная и наверху. */
  | { kind: "awaiting"; count: number; urgent: boolean }
  /** Ученик на занятии, а номеров ему ещё не дали: ход за учителем. */
  | { kind: "noNumbers" }
  | { kind: "idleWarn"; minutes: number }
  | { kind: "checking"; count: number }
  | { kind: "allMarked" }
  | { kind: "submittedMarked" }
  | { kind: "noSubmissions" }
  /** Учитель отметил «не был» или «по уважительной»: тревожиться не о чем. */
  | { kind: "away"; attendance: "ABSENT" | "EXCUSED" }
  | { kind: "solved"; solved: number; total: number }
  | null;

export type ClassOverviewRow = {
  id: string;
  studentName: string;
  joinedAt: string | null;
  /** На занятии: вошёл сам или так отметил учитель (ученик решает на бумаге и сайт не открывал). */
  present: boolean;
  /** Темы урока ученика по порядку набора — см. lessonTopics. */
  topics: string[];
  main: ClassOverviewSegment[];
  extra: ClassOverviewSegment[];
  total: number;
  submitted: number;
  marked: number;
  signal: ClassOverviewSignal;
};

export type ClassOverview = {
  /** Строки в порядке «к кому подойти»; карточки на доске этот порядок не повторяют. */
  rows: ClassOverviewRow[];
  total: number;
  marked: number;
  /** Сдано, итога нет и проверка уже не идёт: «не распознано» или сбой проверки — ждёт учителя. */
  awaiting: number;
  /** «Решили» в итогах класса — «решил» и «с ошибками». */
  solved: number;
};

const RESULTS = new Set(["SOLVED", "PARTIAL", "NOT_SOLVED", "SKIPPED"]);
/** Порядок светофора — для легенды и счёта словами. */
const SEGMENT_ORDER: readonly ClassOverviewSegment[] = ["SOLVED", "PARTIAL", "NOT_SOLVED", "SKIPPED", "awaiting", "checking", "empty"];
const SOLVED_RESULTS = new Set(["SOLVED", "PARTIAL"]);

/** Блок нужен классу: у индивидуального урока всё видно в единственной карточке, у запланированного нечего показывать. */
export function showClassOverview(status: string, participantsCount: number) {
  return status !== "PLANNED" && participantsCount >= 2;
}

/**
 * Темы, которые ученик решает на уроке: темы основной части в порядке набора, без повторов.
 * Основной части нет — темы доп. части.
 */
export function lessonTopics(items: readonly Pick<OverviewItem, "isExtra" | "topicTitle">[]): string[] {
  const main = items.filter((item) => !item.isExtra);
  const source = main.length > 0 ? main : items;
  const topics: string[] = [];

  for (const item of source) {
    const title = item.topicTitle?.trim();

    if (title && !topics.includes(title)) {
      topics.push(title);
    }
  }

  return topics;
}

/**
 * Подпись темы под именем: первая тема и «и ещё N» (moreTemplate: {topic}, {n}); тем нет — null. Частями —
 * чтобы длинное название обрезалось, а «и ещё N» оставалось видно.
 */
export function formatLessonTopics(topics: readonly string[], moreTemplate: string): { topic: string; more: string | null } | null {
  if (topics.length === 0) {
    return null;
  }

  const [, tail = ""] = moreTemplate.split("{topic}");

  return { topic: topics[0], more: topics.length > 1 ? format(tail, { n: topics.length - 1 }).trim() : null };
}

/** id заголовка карточки ученика на доске: строка «Класс сейчас» прокручивает к ней и ставит на него фокус. */
export function lessonCardHeadingId(participantId: string) {
  return `lesson-card-${participantId}`;
}

export function overviewSegment(item: OverviewItem): ClassOverviewSegment {
  if (item.result && RESULTS.has(item.result)) {
    return item.result as ClassOverviewSegment;
  }

  if (!item.submission) {
    return "empty";
  }

  // Пока идёт проверка, итог поставит вердикт ИИ (строка доски — «проверяется»): учителю отмечать нечего.
  return item.submission.status === "PENDING" || item.submission.status === "CHECKING" ? "checking" : "awaiting";
}

function toMs(iso: string | null | undefined) {
  return iso ? new Date(iso).getTime() : Number.NEGATIVE_INFINITY;
}

/** Номера, которые ученик ещё может сдать, — правило общее с его вкладкой «Занятие». */
function openWork(participant: ClassOverviewParticipant) {
  return openLessonWork(
    participant.items.map((item) => ({
      isExtra: item.isExtra,
      result: item.result,
      latestVerdict: item.submission?.status === "DONE" ? (item.submission.verdict ?? null) : null,
      checkSkipped: item.submission?.checkSkipped ?? false,
      submissionStatus: item.submission?.status ?? null,
      createdAt: item.createdAt,
      markedAt: item.markedAt
    }))
  );
}

/**
 * С какого момента ученику есть что сдавать: номер — с выдачи, «не решил» — с самой отметки (до неё он ждал
 * учителя), доп. часть — не раньше, чем закрыта основная. По самому старому из таких номеров: новый номер или
 * отметка другого не обнуляют простой тому, кто давно молчит над прежним.
 */
function workGivenAt(participant: ClassOverviewParticipant) {
  const open = openWork(participant);

  if (open.length === 0) {
    return Number.NEGATIVE_INFINITY;
  }

  const extraOpenedAt = Math.max(
    Number.NEGATIVE_INFINITY,
    ...participant.items
      .filter((item) => !item.isExtra)
      .map((item) => Math.max(toMs(item.markedAt), toMs(item.submission?.submittedAt)))
  );

  return Math.min(
    ...open.map((item) =>
      Math.max(
        toMs(item.createdAt),
        item.result === "NOT_SOLVED" ? toMs(item.markedAt) : Number.NEGATIVE_INFINITY,
        item.isExtra ? extraOpenedAt : Number.NEGATIVE_INFINITY
      )
    )
  );
}

/** Ученик на занятии: вошёл сам или так отметил учитель. */
export function isParticipantPresent(participant: Pick<ClassOverviewParticipant, "joinedAt" | "attendance">) {
  return participant.joinedAt !== null || participant.attendance === "PRESENT" || participant.attendance === "LATE";
}

/**
 * Учитель отметил, что ученика нет. «По уважительной» — всегда: он мог и прийти, и уйти. «Не был» — только пока тот
 * не вошёл и ничего не сдал: при входе сама отметка не меняется.
 */
function markedAway(participant: ClassOverviewParticipant): "ABSENT" | "EXCUSED" | null {
  const { attendance } = participant;

  if (attendance === "EXCUSED") {
    return attendance;
  }

  return attendance === "ABSENT" && participant.joinedAt === null && participant.items.every((item) => item.submission === null)
    ? attendance
    : null;
}

type IdleOptions = {
  lessonStartedAt: number | null;
  /** Конец урока по расписанию: после него (время на досдачу) простой не считается. */
  lessonEndsAt?: number | null;
  warnMinutes: number;
  alertMinutes: number;
  now: number;
};

function idleSince(since: number, options: IdleOptions) {
  return options.lessonStartedAt === null
    ? null
    : computeIdleLevel(
        {
          lastActivityAt: Number.isFinite(since) ? since : null,
          lessonStartedAt: options.lessonStartedAt,
          lessonEndsAt: options.lessonEndsAt,
          warnMinutes: options.warnMinutes,
          alertMinutes: options.alertMinutes
        },
        options.now
      );
}

/**
 * Сколько минут ученик молчит: от входа, последней сдачи, появления в занятии или от того, как ему стало что
 * сдавать, — что позже. Номер, отмеченный без сдачи, — тоже его работа: он решал на бумаге и показал учителю.
 */
function participantSilence(participant: ClassOverviewParticipant, options: IdleOptions) {
  return idleSince(
    Math.max(
      toMs(participant.joinedAt),
      toMs(participant.addedAt),
      workGivenAt(participant),
      ...participant.items.map((item) => (item.submission ? toMs(item.submission.submittedAt) : toMs(item.markedAt)))
    ),
    options
  );
}

/**
 * Простой ученика — повод подойти. Не простой: решил всё или ждёт отметки (сдавать нечего), номеров ещё не дали,
 * учитель сам отметил, что ученика нет. Кто не вошёл — «не в классе», пока у него есть хоть один номер без итога;
 * отмеченный учителем как бывший работает без сайта, и считать ему нечего.
 */
export function participantIdle(
  participant: ClassOverviewParticipant,
  options: IdleOptions
): { level: IdleLevel; idleMinutes: number; absent: boolean } | null {
  const silence = participantSilence(participant, options);

  if (!silence || markedAway(participant)) {
    return null;
  }

  if (participant.joinedAt === null) {
    const expected = !isParticipantPresent(participant) && (participant.items.length === 0 || participant.items.some((item) => !item.result));

    return expected ? { ...silence, absent: true } : null;
  }

  return openWork(participant).length > 0 ? { ...silence, absent: false } : null;
}

// Порядок «к кому подойти»: простой-тревога и заждавшиеся отметки, затем ход за учителем (отметить, дать номера),
// простой-предупреждение, остальные (в том числе «на проверке»: проверка идёт сама), в конце — отмеченные как
// отсутствующие.
function signalRank(signal: ClassOverviewSignal) {
  switch (signal?.kind) {
    case "idleAlert":
      return 0;
    case "awaiting":
      return signal.urgent ? 0 : 1;
    case "noNumbers":
      return 1;
    case "idleWarn":
      return 2;
    case "away":
      return 4;
    default:
      return 3;
  }
}

/**
 * Что сказать об ученике на идущем занятии — одно: то, что требует учителя. Сдача без отметки важнее простоя: чем
 * дольше она ждёт, тем заметнее строка (раньше через 15 минут её вытесняло «без сдач»).
 */
export function liveSignal(participant: ClassOverviewParticipant, options: IdleOptions): ClassOverviewSignal {
  const segments = participant.items.map(overviewSegment);
  const count = (kind: ClassOverviewSegment) => segments.filter((segment) => segment === kind).length;
  const awaiting = participant.items.filter((_, index) => segments[index] === "awaiting");
  const checking = count("checking");

  if (awaiting.length > 0) {
    const oldest = Math.min(...awaiting.map((item) => toMs(item.submission?.submittedAt)));

    return { kind: "awaiting", count: awaiting.length, urgent: idleSince(oldest, options)?.level === "alert" };
  }

  const away = markedAway(participant);

  if (away) {
    return { kind: "away", attendance: away };
  }

  const idle = participantIdle(participant, options);

  if (idle?.level === "alert") {
    return { kind: "idleAlert", minutes: idle.idleMinutes };
  }

  if (idle?.level === "warn") {
    return { kind: "idleWarn", minutes: idle.idleMinutes };
  }

  if (segments.length === 0) {
    return isParticipantPresent(participant) ? { kind: "noNumbers" } : { kind: "noSubmissions" };
  }

  if (checking > 0) {
    return { kind: "checking", count: checking };
  }

  if (count("empty") === 0) {
    return { kind: "allMarked" };
  }

  return participant.items.some((item) => item.submission) ? { kind: "submittedMarked" } : { kind: "noSubmissions" };
}

/** Сводка класса. У завершённого урока простоя нет, справа — сколько решено. */
export function buildClassOverview(
  participants: ClassOverviewParticipant[],
  options: IdleOptions & { live: boolean }
): ClassOverview {
  const summary = { total: 0, marked: 0, awaiting: 0, solved: 0 };
  const rows = participants.map((participant): ClassOverviewRow => {
    const main: ClassOverviewSegment[] = [];
    const extra: ClassOverviewSegment[] = [];
    let submitted = 0;
    let marked = 0;
    let awaiting = 0;
    let solved = 0;

    for (const item of participant.items) {
      const segment = overviewSegment(item);

      (item.isExtra ? extra : main).push(segment);
      submitted += item.submission ? 1 : 0;
      marked += segment !== "awaiting" && segment !== "checking" && segment !== "empty" ? 1 : 0;
      awaiting += segment === "awaiting" ? 1 : 0;
      solved += item.result && SOLVED_RESULTS.has(item.result) ? 1 : 0;
    }

    const total = participant.items.length;

    summary.total += total;
    summary.marked += marked;
    summary.awaiting += awaiting;
    summary.solved += solved;

    const signal: ClassOverviewSignal = options.live
      ? liveSignal(participant, options)
      : awaiting > 0
        ? { kind: "awaiting", count: awaiting, urgent: false }
        : total > 0
          ? { kind: "solved", solved, total }
          : null;

    return {
      id: participant.id,
      studentName: participant.studentName,
      joinedAt: participant.joinedAt,
      present: isParticipantPresent(participant),
      topics: lessonTopics(participant.items),
      main,
      extra,
      total,
      submitted,
      marked,
      signal
    };
  });

  // Внутри одного сигнала — исходный порядок (как карточки ниже): строки не перемешиваются без причины.
  const ordered = rows
    .map((row, index) => ({ row, index }))
    .sort((left, right) => signalRank(left.row.signal) - signalRank(right.row.signal) || left.index - right.index)
    .map(({ row }) => row);

  return { rows: ordered, ...summary };
}

/**
 * Легенда шкалы — только то, что сейчас есть на шкалах (решение владельца 22.12.2026: шесть подписей под
 * каждым классом были шумом). Пустая дорожка «не сдано» понятна без подписи и в легенду не входит.
 * Номеров нет ни у кого, никто ещё ничего не сдал или на шкалах один цвет — легенды нет: одинокая
 * подпись «решил» под зелёными сегментами ничего не объясняет.
 */
export function classOverviewLegend(rows: ClassOverviewRow[]): ClassOverviewSegment[] {
  const present = SEGMENT_ORDER.filter(
    (segment) => segment !== "empty" && rows.some((row) => row.main.includes(segment) || row.extra.includes(segment))
  );

  return present.length >= 2 ? present : [];
}

/**
 * Шкала ученика словами: «решил 2, с ошибками 1, не сдано 3». Цвета сегментов различают не все, а программа
 * чтения шкалу не видит: видимого текста это не добавляет — только подсказка и скрытая подпись.
 */
export function describeSegments(
  row: Pick<ClassOverviewRow, "main" | "extra">,
  labelOf: (segment: ClassOverviewSegment) => string
): string {
  const segments = [...row.main, ...row.extra];

  return SEGMENT_ORDER.flatMap((segment) => {
    const count = segments.filter((entry) => entry === segment).length;

    return count > 0 ? [`${labelOf(segment)} ${count}`] : [];
  }).join(", ");
}

/** «08:57» в поясе пользователя — как «в классе с …» в шапке карточки ученика. */
export function formatJoinedClock(iso: string, locale: Locale, zone: DisplayZone = DEVICE_ZONE) {
  return formatClockTime(iso, locale, zone);
}
