// A row of «Требует внимания» with «на проверку · 1 номер» leads to «ДЗ» of that student, and the server does not say which homework it is: two
// overdue ones stood before it, and its own chip was under the dock (round 10). What the page is to open on is laid down here right
// before it is opened, as the topic of «Выдать» is (`handAssignTopic`). Memory only; no React.

/**
 * `homework` — the first homework that waits; `top` — all that waits are numbers of a lesson: the way to that lesson is the first row of the page, and a
 * homework with nothing to mark had taken its place (Анна, round 10).
 */
export type WaitingPlace = 'homework' | 'top';

let handed: { studentId: string; place: WaitingPlace } | null = null;

export function handWaiting(studentId: string, place: WaitingPlace): void {
  handed = { studentId, place };
}

/** What «ДЗ» of this student opens on; only looked at: a render may be thrown away before it comes to the screen. */
export function peekWaiting(studentId: string): WaitingPlace | null {
  return handed?.studentId === studentId ? handed.place : null;
}

/** Takes it, once — when the page is on the screen: the next time it opens at its top. */
export function takeWaiting(studentId: string): WaitingPlace | null {
  const asked = peekWaiting(studentId);
  handed = null;
  return asked;
}

/** `review` of a row counts the numbers of his homeworks and of a lesson together. */
export function waitingPlace(item: { review: number; lessonReview?: { count: number } | null }): WaitingPlace {
  return item.review > (item.lessonReview?.count ?? 0) ? 'homework' : 'top';
}
