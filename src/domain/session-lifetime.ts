// Ported from the site (lib/session-lifetime.ts), the half about the session row. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]:
// - the cookies (names, spare term, renewal) are not ported: the app keeps its token in the secure storage;
// - the site reads SESSION_TTL_DAYS from the environment of the server; here it is the site's default, pinned to
//   `LIMITS.sessionTtlDays` in tests/contract-drift.test.ts.

/*
 * Срок входа. Вход живёт SESSION_TTL_DAYS дней после последнего захода (решение владельца 22.12.2026): раньше срок
 * считался от ввода пароля и мог кончиться посреди занятия. Срок хранит и продлевает база (не чаще раза в сутки).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export const SESSION_TTL_DAYS = 30;

export function sessionExpiry(now = Date.now(), ttlDays = SESSION_TTL_DAYS): Date {
  return new Date(now + ttlDays * DAY_MS);
}

/** Пора ли продлить вход в базе: прошли сутки с прошлого продления (при сроке в день-два — половина срока). */
export function isSessionExtensionDue(expiresAt: Date, now = Date.now(), ttlDays = SESSION_TTL_DAYS): boolean {
  return expiresAt.getTime() - now < (ttlDays - Math.min(1, ttlDays / 2)) * DAY_MS;
}
