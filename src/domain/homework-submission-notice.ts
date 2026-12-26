// Ported 1:1 from the site (lib/homework-submission-notice.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
import { SolutionVerdict } from "./enums";

/*
 * Уведомление учителю «Егор Кузнецов прислал решение» (тип homework-submitted, текст — lib/notification-text.ts).
 * Чистые правила, тесты — tests/homework-submission-notice.test.ts; база — lib/homework-submission-notify.ts.
 *
 * Одно ДЗ — одна строка в колокольчике. Фото присылают по одному и партиями: с отдельной строкой на каждое десять фото
 * закрыли бы все остальные уведомления. Поэтому новое фото поднимает прежнюю строку наверх и снова делает её
 * непрочитанной, а автопроверка дописывает в неё результат. Отметил номера сам учитель — строка перестаёт звать на
 * проверку и наверх не поднимается.
 */

/** Что случилось с ДЗ: ученик прислал фото, убрал фото, закончилась автопроверка или учитель отметил номер. */
export type SubmissionNews = "sent" | "removed" | "checked" | "marked";

/** Вердикты автопроверки: сколько номеров верно, сколько неверно и сколько ждут учителя. */
export type SubmissionCheckSummary = { correct: number; incorrect: number; uncertain: number };

export type FinishedCheck = {
  checkedAt: Date | null;
  results: readonly { homeworkNumberId: string; verdict: string }[];
};

/**
 * Что автопроверка решила по всему ДЗ: у каждого номера — самый свежий вердикт, как на его карточке. Решение сдают
 * частями, и последняя проверка видела только свою: по ней одной терялось «вам на проверку» с прошлой части.
 * Сомнение, после которого номер уже отметили, учителя не ждёт.
 *
 * checks — от свежей к старой; markedAt — когда номеру последний раз меняли отметку.
 */
export function summarizeChecks(
  checks: readonly FinishedCheck[],
  markedAt: ReadonlyMap<string, Date | null> = new Map()
): SubmissionCheckSummary {
  const summary: SubmissionCheckSummary = { correct: 0, incorrect: 0, uncertain: 0 };
  const seen = new Set<string>();

  for (const { checkedAt, results } of checks) {
    for (const { homeworkNumberId, verdict } of results) {
      if (seen.has(homeworkNumberId)) {
        continue;
      }

      seen.add(homeworkNumberId);

      if (verdict === SolutionVerdict.CORRECT) {
        summary.correct += 1;
      } else if (verdict === SolutionVerdict.INCORRECT) {
        summary.incorrect += 1;
      } else if ((markedAt.get(homeworkNumberId)?.getTime() ?? 0) <= (checkedAt?.getTime() ?? 0)) {
        summary.uncertain += 1;
      }
    }
  }

  return summary;
}

export type SubmissionNoticeState = {
  /** Фото, прикреплённые к ДЗ сейчас: после автопроверки они уходят в её историю. */
  attachedPhotos: number;
  /** Вердикты последней законченной проверки, а не всего ДЗ; null — проверок не было. */
  lastCheck: SubmissionCheckSummary | null;
  /** Строка этого ДЗ у получателя; null — ещё нет. */
  existing: { readAt: Date | null } | null;
};

/** raise — новая или снова непрочитанная строка наверху; update — тихо поправить текст; remove — убрать строку. */
export type SubmissionNoticeAction = "raise" | "update" | "remove" | "none";

/** На фото проверки не нашлось ни одного номера этого ДЗ. */
export function foundNothing(check: SubmissionCheckSummary): boolean {
  return check.correct + check.incorrect + check.uncertain === 0;
}

/** Без учителя не обойтись: ИИ в чём-то не уверен или ничего не нашёл. */
export function checkNeedsTeacher(check: SubmissionCheckSummary): boolean {
  return check.uncertain > 0 || foundNothing(check);
}

export function submissionNoticeAction(news: SubmissionNews, state: SubmissionNoticeState): SubmissionNoticeAction {
  const { attachedPhotos, lastCheck, existing } = state;

  // Ученик убрал всё, что прислал: «прислал решение» стало бы неправдой.
  if (attachedPhotos === 0 && !lastCheck) {
    return existing ? "remove" : "none";
  }

  if (news === "sent") {
    return "raise";
  }

  if (news === "removed" || news === "marked") {
    return existing ? "update" : "none";
  }

  // Учитель уже знает о решении, и проверка обошлась без него — второй раз не беспокоим.
  return existing?.readAt && lastCheck && !checkNeedsTeacher(lastCheck) ? "update" : "raise";
}
