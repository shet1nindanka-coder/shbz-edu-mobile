// Ported 1:1 from the site (lib/retry-until-done.ts). Re-port instead of hand-editing; anything the app changes on
// purpose is marked [MOBILE]: an attempt may also answer `{ waitMs }` — the server named a wait (`retryAfterSeconds`),
// and the next pause is not shorter than it (95-sync-student §2.5).
/*
 * Небольшой запрос, который обязан дойти, хотя человек о нём не знает («я в классе»): повторяем с растущей
 * паузой, пока сервер не ответит, а при возвращении сети — сразу. Раньше отметка отправлялась один раз: не
 * прошла — после занятия стояло «не был», и часы учителя не засчитывались (проверка 22.12.2026).
 */

const RETRY_DELAYS_MS = [3_000, 10_000, 30_000, 60_000];

type RetryDeps = {
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
};

/**
 * attempt отвечает true, когда повторять больше незачем: запрос принят или отклонён насовсем.
 * [MOBILE] `{ waitMs }` — not done yet, and the server asked for a pause: the next one is not shorter.
 */
export function retryUntilDone(
  attempt: () => Promise<boolean | { waitMs: number }>,
  { setTimer = (run, ms) => setTimeout(run, ms), clearTimer = (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>) }: RetryDeps = {}
) {
  let failures = 0;
  let running = false;
  let done = false;
  let timer: unknown;

  const run = async () => {
    if (running || done) {
      return;
    }

    running = true;
    clearTimer(timer);
    const answer = await attempt().catch(() => false);
    running = false;

    if (done || answer === true) {
      done = true;
      return;
    }

    const pauseMs = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)];

    timer = setTimer(() => void run(), typeof answer === "object" ? Math.max(pauseMs, answer.waitMs) : pauseMs);
    failures += 1;
  };

  void run();

  return {
    /** Сеть вернулась (событие online): не ждать паузы. */
    retryNow: () => void run(),
    stop: () => {
      done = true;
      clearTimer(timer);
    }
  };
}
