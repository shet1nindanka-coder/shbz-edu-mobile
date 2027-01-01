// Ported 1:1 from the site (lib/teacher-attention.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]:
// - the zone is a `DisplayZone` (Moscow by default, as the site's DEFAULT_TIME_ZONE);
// - `shortStudentNames` lives here: the site keeps it in lib/teacher-home.ts, which is not ported;
// - `StudentAttention.lessonReview`: the lesson whose solutions wait, also while a homework waits beside it.
import { HomeworkNumberStatus, LessonStatus, SolutionCheckStatus, SolutionVerdict } from "@/domain/enums";
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format, plural } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locale";

import { homeworkAttentionRank, sortHomeworksByAttention } from "./homework-attention";
import { deriveLessonStatus } from "./lesson-status";
import { SCHOOL_ZONE, zonedDayNumber, type DisplayZone } from "./time-zone";

/*
 * Главная учителя, очередь «Требует внимания»: по каждому своему ученику — самый
 * срочный сигнал (просроченное ДЗ, вердикт ИИ «не уверен», красные номера) и
 * одна строка про звонки родителям. Здесь сборка, порядок и подписи — чистые функции;
 * загрузчик — lib/teacher-attention-data.ts.
 */

type HomeTexts = Dictionary["teacherHome"];

// Имён в перечислении (звонки, тихая строка «Срочного») — до трёх, дальше «и ещё N».
const MAX_NAMES = 3;
// Подробности — одна строка, как в прототипе: не больше трёх фактов по приоритету.
const MAX_FACTS = 3;

/** danger — просрочка, warn — ждёт учителя или пора звонить, none — сигнал без срочности. */
export type AttentionLevel = "danger" | "warn" | "none";

type DateLike = Date | string;

/**
 * [MOBILE] Copied from the site's lib/teacher-home.ts: names by the first word, the full name only
 * when two students share the first word.
 */
export function shortStudentNames(names: readonly string[]): string[] {
  const firstWords = names.map((name) => name.trim().split(/\s+/)[0] || name.trim());

  return names.map((name, index) =>
    firstWords.filter((word) => word === firstWords[index]).length > 1 ? name.trim() : firstWords[index]
  );
}

/** Форма ДЗ из lib/homework-attention плюс то, что нужно очереди: тема, id номеров, время проверки. */
export type AttentionHomeworkInput = {
  topicTitle: string;
  createdAt: DateLike;
  deadlineAt: DateLike | null;
  numbers: { homeworkNumberId: string; status: HomeworkNumberStatus | null; statusChangedAt: DateLike | null }[];
  latestCheck: {
    status: string;
    checkedAt: DateLike | null;
    results: { homeworkNumberId: string; verdict: string }[];
  } | null;
  /** Сдано до срока и ждёт учителя: просроченным такое ДЗ не считается (`q.isHandedIn`). */
  handedIn?: boolean;
};

export type AttentionStudentInput = {
  id: string;
  name: string;
  homeworks: AttentionHomeworkInput[];
  redCount: number;
  /** Сдачи урока с вердиктом «не уверен», по которым учитель ещё не поставил итог. */
  lessonReview: { count: number; lessonId: string } | null;
};

export type StudentAttention = {
  kind: "student";
  id: string;
  name: string;
  level: AttentionLevel;
  reason: "overdue" | "review" | "red";
  overdue: { count: number; days: number; topicTitle: string; solved: number; total: number } | null;
  review: number;
  /**
   * Все сомнения ИИ — на доске урока (в карточке ученика их не видно): в подробностях
   * «с урока», а если сомнения — главная причина, строка ведёт на доску.
   */
  reviewLessonId: string | null;
  /** [MOBILE] Сдачи урока, которые ждут отметки, — всегда, когда они есть: при ДЗ рядом `reviewLessonId` пуст, и про урок было нигде не сказано. В ответе с диска прежней сборки поля нет. */
  lessonReview?: { lessonId: string; count: number } | null;
  red: number;
  inProgress: number;
};

export type CallsAttention = { kind: "calls"; level: AttentionLevel; due: number; overdue: number; names: string[] };

export type AttentionItem = StudentAttention | CallsAttention;

export type CallReminderInput = { studentName: string; state: "ok" | "due" | "overdue"; daysSinceAnchor: number };

/** Поля урока, по которым видно, идёт ли он и закрыты ли его итоги. */
export type LessonReviewTiming = {
  status: string;
  startsAt: DateLike | null;
  durationMinutes: number;
  finishedAt: DateLike | null;
};

function toTime(value: DateLike | null) {
  return value === null ? Number.NaN : new Date(value).getTime();
}

/**
 * Вердикт «не уверен» ждёт учителя, пока статус номера не менялся после проверки:
 * поставленный руками статус закрывает сомнение, даже если ДЗ ещё не выполнено.
 */
function countHomeworkReview(homework: AttentionHomeworkInput) {
  const check = homework.latestCheck;

  if (!check || check.status !== SolutionCheckStatus.DONE) {
    return 0;
  }

  const checkedAt = toTime(check.checkedAt);
  const numbers = new Map(homework.numbers.map((entry) => [entry.homeworkNumberId, entry]));

  return check.results.filter((result) => {
    const entry = numbers.get(result.homeworkNumberId);

    if (result.verdict !== SolutionVerdict.UNCERTAIN || !entry) {
      return false;
    }

    const changedAt = toTime(entry.statusChangedAt);

    return !(changedAt > checkedAt);
  }).length;
}

const solvedCount = (homework: AttentionHomeworkInput) =>
  homework.numbers.filter((entry) => entry.status === HomeworkNumberStatus.GREEN || entry.status === HomeworkNumberStatus.YELLOW)
    .length;

/**
 * Сколько номеров ДЗ ждут учителя. Срок вышел, а фото присланы вовремя и не просмотрены — все нерешённые: пока такое ДЗ
 * считалось просроченным, оно стояло здесь красным, и просто пропасть из очереди не должно.
 */
const awaitingCount = (homework: AttentionHomeworkInput) =>
  homework.handedIn ? homework.numbers.length - solvedCount(homework) : countHomeworkReview(homework);

/**
 * Сигналы одного ученика. Порядок причин — как у списков ДЗ (homeworkAttentionRank):
 * просрочка, затем то, что ждёт учителя (сомнения ИИ и сданное вовремя); красные номера — после них. Ученик без этих трёх
 * сигналов в очередь не попадает: ДЗ в работе — подробность, а не повод.
 */
export function summarizeStudentAttention(
  student: AttentionStudentInput,
  now: number,
  // «Просрочено 21 дн.» считается по календарю пользователя, как «сегодня» на его главной.
  timeZone: DisplayZone = SCHOOL_ZONE
): StudentAttention | null {
  const ranked = sortHomeworksByAttention(student.homeworks, now);
  const overdue = ranked.filter((homework) => homeworkAttentionRank(homework, now) === 0);
  const pending = ranked.filter((homework) => homeworkAttentionRank(homework, now) < 5);
  const homeworkReview = pending.reduce((sum, homework) => sum + awaitingCount(homework), 0);
  const ofLesson = student.lessonReview && student.lessonReview.count > 0 ? student.lessonReview : null;
  const lessonReview = ofLesson?.count ?? 0;
  const review = homeworkReview + lessonReview;
  const [top] = overdue;
  const reason = top ? "overdue" : review > 0 ? "review" : student.redCount > 0 ? "red" : null;

  if (!reason) {
    return null;
  }

  return {
    kind: "student",
    id: student.id,
    name: student.name,
    level: reason === "overdue" ? "danger" : reason === "review" ? "warn" : "none",
    reason,
    overdue: top
      ? {
          count: overdue.length,
          days: Math.max(0, zonedDayNumber(new Date(now), timeZone) - zonedDayNumber(new Date(top.deadlineAt ?? now), timeZone)),
          topicTitle: top.topicTitle,
          solved: solvedCount(top),
          total: top.numbers.length
        }
      : null,
    review,
    reviewLessonId: homeworkReview === 0 ? (ofLesson?.lessonId ?? null) : null,
    lessonReview: ofLesson && { lessonId: ofLesson.lessonId, count: ofLesson.count },
    red: student.redCount,
    inProgress: pending.length - overdue.length
  };
}

/**
 * Сомнение ИИ с урока ждёт учителя, пока урок идёт или его итоги уже закрыты (досрочное
 * завершение, проверка вернулась после закрытия). Урок кончился по расписанию, а итоги ещё
 * не закрыты — ленивое закрытие само поставит «не решил» (decideEndOfLessonResult), и строка
 * обещала бы действие, до которого учителю уже не дойти.
 * Решение без проверки ИИ или с надписью для ИИ (needsTeacherVerdict) закрытие не трогает: оно ждёт учителя всегда.
 */
export function isLessonDoubtAwaitingTeacher(lesson: LessonReviewTiming, now: number, needsTeacher = false) {
  return needsTeacher || !(deriveLessonStatus(lesson, now) === "FINISHED" && lesson.status !== LessonStatus.FINISHED);
}

/**
 * Строка звонков: просроченные важнее «пора позвонить», внутри — дольше всех без звонка,
 * как в разделе «Звонки»; без того и другого строки нет.
 */
export function summarizeCalls(reminders: readonly CallReminderInput[]): CallsAttention | null {
  const longestFirst = [...reminders].sort((left, right) => right.daysSinceAnchor - left.daysSinceAnchor);
  const overdue = longestFirst.filter((reminder) => reminder.state === "overdue");
  const due = longestFirst.filter((reminder) => reminder.state === "due");

  if (overdue.length + due.length === 0) {
    return null;
  }

  return {
    kind: "calls",
    level: overdue.length > 0 ? "danger" : "warn",
    due: due.length,
    overdue: overdue.length,
    names: shortStudentNames([...overdue, ...due].map((reminder) => reminder.studentName))
  };
}

// Срочность ученика однозначно задаёт его главную причину: просрочка, сомнения ИИ, красные.
const LEVEL_ORDER: Record<AttentionLevel, number> = { danger: 0, warn: 1, none: 2 };

/**
 * Порядок очереди: по самому срочному сигналу, затем по силе — дни просрочки,
 * число красных, сомнений ИИ, просроченных ДЗ; при равенстве по имени.
 * Звонки стоят последними в своей срочности: ученики конкретнее.
 */
export function compareAttention(left: AttentionItem, right: AttentionItem) {
  const byLevel = LEVEL_ORDER[left.level] - LEVEL_ORDER[right.level];

  if (byLevel !== 0) {
    return byLevel;
  }

  if (left.kind !== right.kind) {
    return left.kind === "calls" ? 1 : -1;
  }

  if (left.kind === "calls" || right.kind === "calls") {
    return 0;
  }

  return (
    (right.overdue?.days ?? 0) - (left.overdue?.days ?? 0) ||
    right.red - left.red ||
    right.review - left.review ||
    (right.overdue?.count ?? 0) - (left.overdue?.count ?? 0) ||
    left.name.localeCompare(right.name, "ru")
  );
}

export function buildAttentionQueue(
  students: readonly AttentionStudentInput[],
  calls: readonly CallReminderInput[],
  now: number,
  timeZone: DisplayZone = SCHOOL_ZONE
): AttentionItem[] {
  const items: AttentionItem[] = students.flatMap((student) => summarizeStudentAttention(student, now, timeZone) ?? []);
  const callsItem = summarizeCalls(calls);

  if (callsItem) {
    items.push(callsItem);
  }

  return items.sort(compareAttention);
}

// ── Подписи строки ─────────────────────────────────────

export type AttentionRowView = {
  key: string;
  href: string;
  level: AttentionLevel;
  title: string;
  chip: string;
  chipTone: "red" | "yellow";
  /** Подробности по одной: строка переносится только между ними. */
  details: string[];
};

const presentFacts = (facts: (string | null)[]) => facts.filter((fact): fact is string => Boolean(fact));

function namesList(names: readonly string[], t: HomeTexts["attention"]) {
  const shown = names.slice(0, MAX_NAMES).join(", ");

  return names.length > MAX_NAMES ? format(t.andMore, { names: shown, n: names.length - MAX_NAMES }) : shown;
}

/** Строка очереди: заголовок, один чип главной причины и одна строка подробностей. */
export function describeAttentionItem(item: AttentionItem, locale: Locale, texts: HomeTexts): AttentionRowView {
  const t = texts.attention;

  if (item.kind === "calls") {
    const details = [
      item.overdue > 0 && item.due > 0 ? format(t.callsDueFact, { n: item.due }) : null,
      namesList(item.names, t)
    ];

    return {
      key: "calls",
      href: "/teacher/calls",
      level: item.level,
      title: t.callsTitle,
      chip: item.overdue > 0 ? format(t.callsOverdueChip, { n: item.overdue }) : format(t.callsDueChip, { n: item.due }),
      chipTone: item.overdue > 0 ? "red" : "yellow",
      details: presentFacts(details)
    };
  }

  const { overdue } = item;
  const chip =
    item.reason === "overdue" && overdue
      ? overdue.days > 0
        ? format(t.overdueChipDays, { days: plural(locale, overdue.days, t.dayForms) })
        : t.overdueChip
      : item.reason === "review"
        ? plural(locale, item.review, t.reviewChipForms)
        : plural(locale, item.red, t.redChipForms);
  // Одно просроченное ДЗ называем по теме, как карточка занятия, несколько — числом.
  // «решено 3 из 4» не рвётся: на узком экране строка переносится после темы, без сироты «из 4».
  const overdueFact = !overdue
    ? null
    : overdue.count > 1
      ? plural(locale, overdue.count, t.overdueManyForms)
      : format(t.overdueOne, {
          topic: overdue.topicTitle,
          count: format(t.overdueCount, { solved: overdue.solved, total: overdue.total }).replace(/ /g, "\u00a0")
        });
  // Факты по приоритету; лишние отбрасываются с конца — первой уходит группа.
  const details = [
    overdueFact,
    item.reason !== "review" && item.review > 0
      ? plural(locale, item.review, item.reviewLessonId ? t.reviewLessonForms : t.reviewForms)
      : null,
    item.reason !== "red" && item.red > 0 ? plural(locale, item.red, t.redForms) : null,
    item.inProgress > 0 ? plural(locale, item.inProgress, t.inProgressForms) : null
  ];

  return {
    key: item.id,
    href:
      item.reason === "review" && item.reviewLessonId
        ? `/teacher/lessons/${item.reviewLessonId}`
        : // Вкладка «Проверка ДЗ»: по умолчанию ученик открывается на сводке «Об ученике».
          `/teacher/students/${item.id}/review`,
    level: item.level,
    title: item.name,
    chip,
    chipTone: item.reason === "review" ? "yellow" : "red",
    details: presentFacts(details).slice(0, MAX_FACTS)
  };
}

/**
 * Тихая строка режима «Срочное»: что фильтр отложил («Остальное может подождать: звонки
 * родителям.» — посреди фразы со строчной). null — фильтра нет: строки все срочные или срочных нет.
 */
export function describeWaitingLine(rows: readonly AttentionRowView[], texts: HomeTexts): string | null {
  const waiting = rows
    .filter((row) => row.level !== "danger")
    .map((row) => (row.key === "calls" ? texts.attention.waitingCalls : row.title));

  if (waiting.length === 0 || waiting.length === rows.length) {
    return null;
  }

  return format(texts.attention.waiting, { names: namesList(waiting, texts.attention) });
}
