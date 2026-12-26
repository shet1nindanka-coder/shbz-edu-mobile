/**
 * The server clock, derived from a response (docs/spec/09-data-i18n-math.md §6.2 rule 6; 03 §5.3; 05 §4.8):
 * overdue badges, lesson windows, idle chips and "N min ago" are computed with the server's time, never
 * with the raw device time.
 *
 * A response carries `serverNow`; paired with the device time at which that response ARRIVED (the query's
 * `dataUpdatedAt`) it gives the error of the device clock. Pairing it with any later moment — the time of
 * a local cache patch, for one — would make the app's "server now" run behind by the age of the response,
 * which is why cached responses are patched with `mergeQueryData` (`@/services/query`).
 *
 * Pure: no React, no RN imports.
 */

/**
 * How far the server clock is ahead of the device clock, in ms: `serverNow` minus the device time at which
 * the response arrived. Unusable input (no `serverNow`, an unparsable one, no arrival time) → 0, i.e. the
 * device clock is used as is.
 */
export function serverClockOffset(serverNow: string | null | undefined, receivedAt: number): number {
  if (!serverNow || !(receivedAt > 0)) return 0;
  const offset = Date.parse(serverNow) - receivedAt;
  return Number.isFinite(offset) ? offset : 0;
}

/** A clock that ticks (`useNowTick`) is behind an answer that has just come by its tick at the most. A minute is more than any of them. */
const TICK_BEHIND_MS = 60_000;

/**
 * "Now" on the server: the device time corrected by the offset of the response. Never earlier than the response itself: a page draws
 * with the last tick of its clock, and for up to twenty seconds after the rows had said «Идёт сейчас» the card over them, counting from
 * that tick, still said «Вход открыт» (Даша). A device clock that was set back stays set back, or the time would stand still.
 */
export function correctedNow(serverNow: string | null | undefined, receivedAt: number, deviceNow: number): number {
  const behind = receivedAt - deviceNow;
  const tick = behind > 0 && behind < TICK_BEHIND_MS ? receivedAt : deviceNow;
  return tick + serverClockOffset(serverNow, receivedAt);
}
