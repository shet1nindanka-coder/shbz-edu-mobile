// Ported 1:1 from the site (lib/teacher-marks.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]. Reading the marks (`loadTeacherMarks`) belongs to the data owner:
// `q.teacherMarks` of the mock.
import type { HomeworkNumberStatus } from "./enums";

/*
 * Что учитель уже посмотрел в ДЗ: фото без автопроверки «ждут проверки», пока он не отметит номер, — и на карточке, и в
 * колокольчике. Отметка закрывает только то, что было перед учителем: ученик мог дослать фото, пока открыта прежняя
 * страница, и работа потерялась бы (проверка 24.12.2026). Поэтому карточка шлёт вместе с отметкой своё ДЗ и время самого
 * свежего фото на ней; они лежат в истории прогресса (ProgressStatusEvent.context).
 */

export type TeacherMark = {
  homeworkNumberId: string;
  createdAt: Date;
  /** null — отметку сняли. */
  status: HomeworkNumberStatus | null;
  /** [MOBILE] The two fields the rule reads instead of a JSON column. */
  context: TeacherMarkContext | null;
};

/** На карточке какого ДЗ поставлена отметка и до какого фото учитель видел решение. */
export type TeacherMarkContext = { assignmentId?: string; photosSeenAt?: string };

/** Когда учитель отмечал ДЗ последний раз и до какого фото видел решение. */
export type TeacherReview = { markedAt: Date; seenUntil: Date };

const contextOf = (mark: TeacherMark): TeacherMarkContext => mark.context ?? {};

function seenUntilOf(mark: TeacherMark): Date {
  const { assignmentId, photosSeenAt } = contextOf(mark);

  if (photosSeenAt) {
    return new Date(photosSeenAt);
  }

  // Без ДЗ — отметка до 24.12.2026: считаем, что учитель видел всё, что было. С ним — на карточке не было ни одного фото.
  return assignmentId ? new Date(0) : mark.createdAt;
}

const latest = (dates: readonly Date[]) => new Date(Math.max(...dates.map((date) => date.getTime())));

/**
 * Просмотр этого ДЗ по отметкам на его номерах (marks — свежие первыми); null — учитель его не смотрел. У номера считается
 * последняя: снял — не проверял. Отметка с карточки другого ДЗ не в счёт: фото здесь учитель не открывал.
 */
export function teacherReviewOf(
  marks: readonly TeacherMark[],
  assignmentId: string,
  homeworkNumberIds: readonly string[]
): TeacherReview | null {
  const last = new Map<string, TeacherMark>();

  for (const mark of marks) {
    const { assignmentId: markedIn = assignmentId } = contextOf(mark);

    if (markedIn === assignmentId && homeworkNumberIds.includes(mark.homeworkNumberId) && !last.has(mark.homeworkNumberId)) {
      last.set(mark.homeworkNumberId, mark);
    }
  }

  const kept = [...last.values()].filter((mark) => mark.status !== null);

  return kept.length > 0
    ? { markedAt: latest(kept.map((mark) => mark.createdAt)), seenUntil: latest(kept.map(seenUntilOf)) }
    : null;
}

/** Все эти фото были перед учителем, когда он ставил отметку. */
export function arePhotosReviewed(attachedAt: readonly Date[], review: TeacherReview | null): review is TeacherReview {
  return review !== null && attachedAt.length > 0 && attachedAt.every((at) => at.getTime() <= review.seenUntil.getTime());
}
