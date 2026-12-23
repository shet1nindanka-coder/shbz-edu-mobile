// Ported 1:1 from the site (lib/lesson-call-link.ts) — only this note differs. Re-port instead of hand-editing; anything the app
// changes on purpose is marked [MOBILE]. The shared address is `https://` + `SITE_HOST` (./site-host) + `lessonCallPath`.
/** Адрес, на который можно вернуться после входа. Только ссылка звонка: чужие адреса не принимаем. */
export function safeCallNextPath(value: unknown): string | null {
  return typeof value === "string" && /^\/call\/[A-Za-z0-9_-]{1,64}$/.test(value) ? value : null;
}

/** Общая ссылка на звонок занятия. */
export function lessonCallPath(lessonId: string) {
  return `/call/${lessonId}`;
}
