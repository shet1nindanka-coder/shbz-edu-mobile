// Ported 1:1 from the site (lib/homework-anchor.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/*
 * Ссылка прямо на карточку ДЗ во вкладке «Проверка ДЗ»: …/review#homework-<id>. Страница по ней раскрывает карточку,
 * даже если ДЗ выполнено и лежит в свёрнутом блоке (components/teacher-homework-review-list.tsx).
 */

const ANCHOR_PREFIX = "homework-";

/** id карточки в разметке и якорь адреса. */
export function homeworkAnchor(assignmentId: string): string {
  return `${ANCHOR_PREFIX}${assignmentId}`;
}

/** Адрес карточки ДЗ; prefix — раздел роли: /teacher или /developer. */
export function homeworkReviewHref(prefix: string, studentId: string, assignmentId: string): string {
  return `${prefix}/students/${encodeURIComponent(studentId)}/review#${homeworkAnchor(encodeURIComponent(assignmentId))}`;
}

/** id ДЗ из якоря адреса («#homework-…»); null — якорь не о ДЗ. */
export function homeworkIdFromHash(hash: string): string | null {
  const anchor = hash.replace(/^#/, "");

  if (!anchor.startsWith(ANCHOR_PREFIX) || anchor.length === ANCHOR_PREFIX.length) {
    return null;
  }

  try {
    return decodeURIComponent(anchor.slice(ANCHOR_PREFIX.length));
  } catch {
    // Обрезанный «%» в адресе.
    return null;
  }
}
