// Ported 1:1 from the site (lib/homework-attention.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
import { HomeworkNumberStatus } from "@/domain/enums";

// Порядок списков ДЗ. Учителю — по требуемому вниманию (sortHomeworksByAttention): так ДЗ отдаёт
// getTeacherStudentHomeworks* в lib/platform-data.ts. Ученику — что сдавать дальше
// (sortHomeworksForStudent): порядок считается при показе, от текущей минуты.

type DateLike = Date | string;

export type AttentionHomework = {
  createdAt: DateLike;
  deadlineAt: DateLike | null;
  numbers: { status: HomeworkNumberStatus | null }[];
  latestCheck?: { status: string; results: { verdict: string }[] } | null;
  /** Сдано до срока и ждёт учителя (awaitsTeacherCheck, ./teacher-marks). */
  handedIn?: boolean;
};

// «Срок скоро» — дедлайн в ближайшие трое суток.
const SOON_WINDOW_MS = 72 * 60 * 60 * 1000;

function toTime(value: DateLike | null): number | null {
  if (value === null) {
    return null;
  }

  const time = new Date(value).getTime();

  return Number.isNaN(time) ? null : time;
}

export function isAttentionHomeworkCompleted(homework: AttentionHomework): boolean {
  return (
    homework.numbers.length > 0 &&
    homework.numbers.every(
      (entry) => entry.status === HomeworkNumberStatus.GREEN || entry.status === HomeworkNumberStatus.YELLOW
    )
  );
}

/**
 * Ранг внимания: чем меньше, тем выше в списке.
 * 0 — просрочено; 1 — ИИ оставил вердикты «на проверке» или сданное вовремя ждёт учителя; 2 — есть неотмеченные
 * номера; 3 — дедлайн в ближайшие 72 часа; 4 — остальное; 5 — выполненные.
 */
export function homeworkAttentionRank(homework: AttentionHomework, now: number): number {
  if (isAttentionHomeworkCompleted(homework)) {
    return 5;
  }

  const deadline = toTime(homework.deadlineAt);

  if (deadline !== null && deadline < now) {
    // Ученик успел, а отметить ещё должен учитель — так бывает у всех, кому решения проверяет не нейросеть.
    return homework.handedIn ? 1 : 0;
  }

  const latestCheck = homework.latestCheck ?? null;

  if (latestCheck?.status === "DONE" && latestCheck.results.some((result) => result.verdict === "UNCERTAIN")) {
    return 1;
  }

  if (homework.numbers.some((entry) => entry.status === null)) {
    return 2;
  }

  if (deadline !== null && deadline - now <= SOON_WINDOW_MS) {
    return 3;
  }

  return 4;
}

/**
 * Порядок: просрочено → непросмотренные вердикты → неотмеченные → срок скоро →
 * остальное → выполненные. Внутри ранга — ближайший дедлайн первым, затем
 * более свежие по дате создания.
 */
export function sortHomeworksByAttention<T extends AttentionHomework>(homeworks: T[], now = Date.now()): T[] {
  return [...homeworks].sort((left, right) => {
    const rankDiff = homeworkAttentionRank(left, now) - homeworkAttentionRank(right, now);

    if (rankDiff !== 0) {
      return rankDiff;
    }

    const leftDeadline = toTime(left.deadlineAt);
    const rightDeadline = toTime(right.deadlineAt);

    if (leftDeadline !== null && rightDeadline !== null && leftDeadline !== rightDeadline) {
      return leftDeadline - rightDeadline;
    }

    if ((leftDeadline === null) !== (rightDeadline === null)) {
      return leftDeadline === null ? 1 : -1;
    }

    return (toTime(right.createdAt) ?? 0) - (toTime(left.createdAt) ?? 0);
  });
}

/**
 * Показать ученику «Сдано, ждёт проверки». До срока у того, кого проверяет нейросеть, — нет: фото прикреплены, но проверку
 * он запускает сам, и пометка читалась бы как «больше ничего не нужно».
 */
export function showsHandedIn(homework: { handedIn: boolean; deadlineAt: DateLike | null }, aiChecks: boolean, now = Date.now()) {
  const deadline = toTime(homework.deadlineAt);

  return homework.handedIn && (!aiChecks || (deadline !== null && deadline < now));
}

/**
 * Порядок у ученика (главная и «Мои ДЗ»): сначала ДЗ, которые ещё можно сдать вовремя, — ближайший срок первым;
 * затем без срока; затем просроченные — свежие раньше старых. Как у учителя, с самых старых просроченных, нельзя:
 * ДЗ остаётся просроченным из-за одного номера «не решено», и четыре таких вытесняли с главной то, что сдавать
 * послезавтра (проверка 22.12.2026).
 */
export function sortHomeworksForStudent<T extends { deadlineAt: DateLike | null }>(
  homeworks: readonly T[],
  now = Date.now()
): T[] {
  const group = (deadline: number | null) => (deadline === null ? 1 : deadline >= now ? 0 : 2);

  return homeworks
    .map((homework) => ({ homework, deadline: toTime(homework.deadlineAt) }))
    .sort((left, right) => {
      const groupDiff = group(left.deadline) - group(right.deadline);

      if (groupDiff !== 0 || left.deadline === null || right.deadline === null) {
        return groupDiff;
      }

      return left.deadline >= now ? left.deadline - right.deadline : right.deadline - left.deadline;
    })
    .map((entry) => entry.homework);
}
