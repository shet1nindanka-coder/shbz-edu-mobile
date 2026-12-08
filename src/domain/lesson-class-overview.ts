// Ported 1:1 from the site (lib/lesson-class-overview.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]: times are formatted with the `dates.ts` tables
// in a `DisplayZone` instead of `Intl` with an IANA zone name.
import { format } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locale";

import { formatClockTime } from "./dates";
import { computeIdleLevel } from "./lesson-live";
import { DEVICE_ZONE, type DisplayZone } from "./time-zone";

/*
 * «Класс сейчас» на пульте урока: по каждому ученику — шкала итогов по номерам и сигнал «к кому подойти»,
 * по классу — сводка отметок. Чистая логика без React и prisma, тесты — tests/lesson-class-overview.test.ts.
 * Простой — тот же computeIdleLevel и та же «последняя активность», что у чипа в шапке карточки: от одного
 * «сейчас» строка пульта и карточка ниже показывают одни и те же минуты.
 */

type OverviewItem = {
  isExtra: boolean;
  /** Итог урока (SOLVED / PARTIAL / NOT_SOLVED / SKIPPED), null — ещё не отмечен. */
  result: string | null;
  /** Последняя сдача номера на уроке, null — ученик его не сдавал. status — статус проверки ИИ. */
  submission: { submittedAt: string; status: string } | null;
  /** Тема номера; не передана — тема под именем не показывается. */
  topicTitle?: string | null;
};

export type ClassOverviewParticipant = {
  id: string;
  studentName: string;
  joinedAt: string | null;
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
  | { kind: "awaiting"; count: number }
  | { kind: "idleWarn"; minutes: number }
  | { kind: "checking"; count: number }
  | { kind: "allMarked" }
  | { kind: "submittedMarked" }
  | { kind: "noSubmissions" }
  | { kind: "solved"; solved: number; total: number }
  | null;

export type ClassOverviewRow = {
  id: string;
  studentName: string;
  joinedAt: string | null;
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

/** Подпись темы под именем: первая тема и «и ещё N» (moreTemplate: {topic}, {n}); тем нет — null. */
export function formatLessonTopics(topics: readonly string[], moreTemplate: string): string | null {
  if (topics.length === 0) {
    return null;
  }

  return topics.length === 1 ? topics[0] : format(moreTemplate, { topic: topics[0], n: topics.length - 1 });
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

function lastActivityAt(participant: ClassOverviewParticipant) {
  let last: number | null = participant.joinedAt ? new Date(participant.joinedAt).getTime() : null;

  for (const item of participant.items) {
    if (item.submission) {
      const at = new Date(item.submission.submittedAt).getTime();

      last = last === null || at > last ? at : last;
    }
  }

  return last;
}

// Порядок «к кому подойти»: простой-тревога, сдачи ждут отметки, простой-предупреждение, остальные
// (в том числе «на проверке»: проверка идёт сама, подходить не нужно).
const SIGNAL_RANK: Record<string, number> = { idleAlert: 0, awaiting: 1, idleWarn: 2 };

function signalRank(signal: ClassOverviewSignal) {
  return signal ? (SIGNAL_RANK[signal.kind] ?? 3) : 3;
}

/**
 * Сводка класса. live — урок идёт: простой считается от lessonStartedAt и последней активности ученика
 * (вход в урок, сдача). У завершённого урока простоя нет, справа — сколько решено.
 */
export function buildClassOverview(
  participants: ClassOverviewParticipant[],
  options: {
    live: boolean;
    lessonStartedAt: number | null;
    /** Конец урока по расписанию: после него (время на досдачу) простой не считается. */
    lessonEndsAt?: number | null;
    warnMinutes: number;
    alertMinutes: number;
    now: number;
  }
): ClassOverview {
  const summary = { total: 0, marked: 0, awaiting: 0, solved: 0 };
  const rows = participants.map((participant): ClassOverviewRow => {
    const main: ClassOverviewSegment[] = [];
    const extra: ClassOverviewSegment[] = [];
    let submitted = 0;
    let marked = 0;
    let awaiting = 0;
    let checking = 0;
    let solved = 0;

    for (const item of participant.items) {
      const segment = overviewSegment(item);

      (item.isExtra ? extra : main).push(segment);
      submitted += item.submission ? 1 : 0;
      marked += segment !== "awaiting" && segment !== "checking" && segment !== "empty" ? 1 : 0;
      awaiting += segment === "awaiting" ? 1 : 0;
      checking += segment === "checking" ? 1 : 0;
      solved += item.result && SOLVED_RESULTS.has(item.result) ? 1 : 0;
    }

    const total = participant.items.length;

    summary.total += total;
    summary.marked += marked;
    summary.awaiting += awaiting;
    summary.solved += solved;

    let signal: ClassOverviewSignal;

    if (!options.live) {
      signal = awaiting > 0 ? { kind: "awaiting", count: awaiting } : total > 0 ? { kind: "solved", solved, total } : null;
    } else {
      const idle =
        options.lessonStartedAt === null
          ? null
          : computeIdleLevel(
              {
                lastActivityAt: lastActivityAt(participant),
                lessonStartedAt: options.lessonStartedAt,
                lessonEndsAt: options.lessonEndsAt,
                warnMinutes: options.warnMinutes,
                alertMinutes: options.alertMinutes
              },
              options.now
            );

      if (idle?.level === "alert") {
        signal = { kind: "idleAlert", minutes: idle.idleMinutes };
      } else if (awaiting > 0) {
        signal = { kind: "awaiting", count: awaiting };
      } else if (idle?.level === "warn") {
        signal = { kind: "idleWarn", minutes: idle.idleMinutes };
      } else if (checking > 0) {
        signal = { kind: "checking", count: checking };
      } else if (total > 0 && marked === total) {
        signal = { kind: "allMarked" };
      } else {
        signal = submitted > 0 ? { kind: "submittedMarked" } : { kind: "noSubmissions" };
      }
    }

    return {
      id: participant.id,
      studentName: participant.studentName,
      joinedAt: participant.joinedAt,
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
 * Легенда шкалы. У идущего урока — четыре итога, «ждёт отметки» и «не сдано»; у завершённого четыре итога,
 * а «ждёт отметки» и «не сдано» — только если такие сегменты есть (итоги закрываются при завершении урока).
 * «На проверке» — только когда такие сдачи есть: без проверки ИИ их не бывает.
 * Номеров нет ни у кого (урок собран пустым, ИИ ещё подбирает) — шкал нет, и легенды тоже.
 */
export function classOverviewLegend(live: boolean, rows: ClassOverviewRow[]): ClassOverviewSegment[] {
  if (rows.every((row) => row.total === 0)) {
    return [];
  }

  const legend: ClassOverviewSegment[] = ["SOLVED", "PARTIAL", "NOT_SOLVED", "SKIPPED"];
  const has = (segment: ClassOverviewSegment) =>
    rows.some((row) => row.main.includes(segment) || row.extra.includes(segment));

  for (const segment of ["awaiting", "checking", "empty"] as const) {
    if ((live && segment !== "checking") || has(segment)) {
      legend.push(segment);
    }
  }

  return legend;
}

/** «08:57» в поясе пользователя — как «в классе с …» в шапке карточки ученика. */
export function formatJoinedClock(iso: string, locale: Locale, zone: DisplayZone = DEVICE_ZONE) {
  return formatClockTime(iso, locale, zone);
}
