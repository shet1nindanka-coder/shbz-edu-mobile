// Ported 1:1 from the site (lib/whiteboard-sync.ts). Re-port instead of hand-editing. The app reads the board through
// `BoardEngine.requestSnapshot()` (`src/screens/board/board-engine.ts`), which passes its own timers.
/*
 * Снимок доски занятия (GET /api/lesson-boards/[lessonId]): когда брать и что делать, если не вышло. Чистый
 * модуль, тесты — tests/whiteboard-sync.test.ts; сам запрос — components/lesson-whiteboard.tsx.
 *
 * Снимком доска догоняет всё, что нарисовали другие, пока поток событий был не подключён: вход на доску, сон
 * телефона, обрыв сети. До 22.12.2026 неудачный снимок молча пропускался, и доска оставалась пустой или
 * отставшей до перезагрузки страницы. Теперь запрос повторяется с растущей паузой, пока не получится.
 */

/** «stop» — повторять незачем: доска закрылась или страницу сейчас сменят. */
export type SnapshotOutcome = "ok" | "retry" | "stop";

const MAX_RETRY_DELAY_MS = 15_000;

/** Пауза после failures неудач подряд. Разброс — чтобы доски всего класса не повторяли в одну секунду. */
export function snapshotRetryDelay(failures: number, random: () => number = Math.random) {
  return Math.min(MAX_RETRY_DELAY_MS, 1_500 * 2 ** (failures - 1)) * (0.7 + random() * 0.6);
}

type SnapshotLoaderOptions = {
  load: () => Promise<SnapshotOutcome>;
  /** true — снимок не загрузился, повторяем; false — доска снова как на сервере. */
  onFailing: (failing: boolean) => void;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
};

export type SnapshotLoader = {
  /** Взять свежий снимок. Просьба во время запроса — ещё один сразу после него: тот мог быть прочитан раньше. */
  request: () => void;
  dispose: () => void;
};

export function createSnapshotLoader({
  load,
  onFailing,
  setTimer = (run, ms) => setTimeout(run, ms),
  clearTimer = (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>)
}: SnapshotLoaderOptions): SnapshotLoader {
  let running = false;
  let again = false;
  let disposed = false;
  let failures = 0;
  let timer: unknown;

  const run = async () => {
    if (running || disposed) {
      again = true;
      return;
    }

    running = true;
    again = false;
    clearTimer(timer);
    const outcome = await load().catch(() => "retry" as const);
    running = false;

    if (disposed) {
      return;
    }

    if (outcome === "retry") {
      failures += 1;
      timer = setTimer(() => void run(), snapshotRetryDelay(failures));
      onFailing(true);
      return;
    }

    failures = 0;
    onFailing(false);

    if (outcome === "ok" && again) {
      void run();
    }
  };

  return {
    request: () => void run(),
    dispose: () => {
      disposed = true;
      clearTimer(timer);
    }
  };
}
