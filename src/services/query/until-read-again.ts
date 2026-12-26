/** An answer waits for what it has changed to be read again no longer than this. */
export const READ_AGAIN_MS = 4_000;

/**
 * Asks for a read again and waits for it: the window or the question that has changed something leaves a page that shows it already,
 * not one where for a second nothing seems to have happened. Not for ever, though.
 *
 * RULE: a window or a dialog never awaits `invalidateQueries` / `refetch` without this. Without a connection that promise stands still
 * until the connection is back, and a window whose request runs cannot be closed.
 */
export async function untilReadAgain(read: () => Promise<unknown>, limitMs: number = READ_AGAIN_MS): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([read().catch(() => undefined), new Promise((resolve) => (timer = setTimeout(resolve, limitMs)))]);
  clearTimeout(timer);
}
