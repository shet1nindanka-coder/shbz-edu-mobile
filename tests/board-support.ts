// Helpers of the whiteboard screen tests: a manual clock for the engine's and the presence's timers and a
// recording fake of the board API (no mock backend: these tests are about the client's own rules).
import { ApiError } from "../src/api/errors";
import type { ApplyBoardOpsResult, BoardView, PhotoUpload } from "../src/api/types";
import type { StrokeData, WhiteboardItem, WhiteboardLiveChunk, WhiteboardState } from "../src/domain/whiteboard";
import type { BoardEngineApi, BoardTimers } from "../src/screens/board/board-engine";
import type { ClientOp } from "../src/screens/board/board-logic";

type Task = { id: number; at: number; fn: () => void };

/** Timers that run only when the test advances the clock. Frames are 16 ms timers. */
export class ManualClock implements BoardTimers {
  private time = Date.parse("2026-12-21T10:00:00.000Z");
  private tasks: Task[] = [];
  private nextId = 1;

  now = (): number => this.time;

  setTimeout = (fn: () => void, ms: number): unknown => {
    const task = { id: this.nextId++, at: this.time + Math.max(0, ms), fn };
    this.tasks.push(task);
    return task.id;
  };

  clearTimeout = (handle: unknown): void => {
    this.tasks = this.tasks.filter((task) => task.id !== handle);
  };

  requestFrame = (fn: () => void): unknown => this.setTimeout(fn, 16);

  cancelFrame = (handle: unknown): void => this.clearTimeout(handle);

  /** Moves the clock, running every due task in time order (and the promises they start). */
  async advance(ms: number): Promise<void> {
    const end = this.time + ms;
    for (;;) {
      await settle();
      const due = this.tasks.filter((task) => task.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      this.tasks = this.tasks.filter((task) => task !== due);
      this.time = Math.max(this.time, due.at);
      due.fn();
    }
    this.time = end;
    await settle();
  }

  get pending(): number {
    return this.tasks.length;
  }
}

/** Lets queued promise callbacks run. */
export async function settle(): Promise<void> {
  for (let index = 0; index < 10; index += 1) await Promise.resolve();
}

export const BOARD_STATE: WhiteboardState = { pageCount: 2, studentsLocked: false, teacherPage: 0 };

export function strokeItem(id: string, authorId = "me", page = 0): WhiteboardItem {
  const data: StrokeData = { tool: "pen", color: "#1f2328", width: 4, points: [0, 0, 10, 10] };
  return { id, page, kind: "STROKE", authorId, data, createdAt: "2026-12-21T09:00:00.000Z" };
}

export function openView(items: WhiteboardItem[] = [], state: WhiteboardState = BOARD_STATE): BoardView {
  return {
    serverNow: "2026-12-21T10:00:00.000Z",
    lessonId: "les_live",
    title: "Занятие",
    role: "leader",
    phase: "open",
    opensAt: "2026-12-21T09:30:00.000Z",
    closesAt: "2026-12-21T12:00:00.000Z",
    snapshot: { state, items },
    conditions: [],
    pageLimit: 5,
    submitWindow: null,
    aiMode: "off",
  };
}

type Answer<T> = { resolve: (value: T) => void; reject: (error: unknown) => void };

/** The board API slice of the engine; every call is recorded and answered by the test (or at once). */
export class FakeBoardApi implements BoardEngineApi {
  readonly applied: ClientOp[][] = [];
  readonly live: ({ clientId: string } & WhiteboardLiveChunk)[] = [];
  boardReads = 0;
  /** false — `applyOps` answers at once with `nextResult`; true — the test answers each call. */
  manual = false;
  nextResult: ApplyBoardOpsResult = { skipped: 0, taken: [] };
  failWith: unknown = null;
  /** The next `applyOps` never answers. */
  hang = false;
  board: BoardView = openView();
  /** What the next reads of the board fail with, in order; "hang" — no answer at all. */
  boardFailures: unknown[] = [];
  /** What the next picture uploads fail with, in order. */
  imageFailures: unknown[] = [];
  readonly uploads: string[] = [];
  private readonly waiting: Answer<ApplyBoardOpsResult>[] = [];

  getBoard = async (): Promise<BoardView> => {
    this.boardReads += 1;
    const failure = this.boardFailures.shift();
    if (failure === "hang") return new Promise(() => undefined);
    if (failure !== undefined) throw failure;
    return this.board;
  };

  applyOps = (input: { clientId: string; ops: ClientOp[] }): Promise<ApplyBoardOpsResult> => {
    this.applied.push(input.ops);
    if (this.failWith) {
      const error = this.failWith;
      this.failWith = null;
      return Promise.reject(error);
    }
    if (this.hang) {
      this.hang = false;
      return new Promise(() => undefined);
    }
    if (!this.manual) return Promise.resolve(this.nextResult);
    return new Promise((resolve, reject) => this.waiting.push({ resolve, reject }));
  };

  /** Answers the oldest waiting `applyOps`. */
  answer(result: ApplyBoardOpsResult = { skipped: 0, taken: [] }): void {
    this.waiting.shift()?.resolve(result);
  }

  sendLive = async (input: { clientId: string } & WhiteboardLiveChunk): Promise<void> => {
    this.live.push(input);
  };

  uploadImage = async (input: { id: string }): Promise<unknown> => {
    this.uploads.push(input.id);
    const failure = this.imageFailures.shift();
    if (failure !== undefined) throw failure;
    return {};
  };

  readImageFile = async (): Promise<PhotoUpload> => ({ uri: "file:///board.jpg", name: "board.jpg", mimeType: "image/jpeg", size: 10 });
}

export function apiError(code: string, status: number, details?: ApiError["details"]): ApiError {
  return new ApiError({ code: code as ApiError["code"], status, message: code, details });
}
