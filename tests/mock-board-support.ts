// Shared set-up of the board mock tests (`tests/mock-board-*.test.ts`, 93-sync-whiteboard §6): a test client on the
// manual clock with the scripted participant off unless asked, the demo logins of the lesson `les_live`, a stream
// recorder and a microtask flush. Not a test file itself (the runner picks `*.test.ts` only).
import type { BoardStreamEvent, RealtimeConnectionState, WhiteboardEvent } from "../src/api/types";
import { createTestMock, type TestMock } from "../src/mock/testing";

/** The running lesson of the fixtures: leaders Анна + Игорь, participants Артём, Полина, Кирилл; its board has two pages. */
export const LIVE = "les_live";

export const LOGIN = {
  anna: "teacher@example.com",
  igor: "teacher2@example.com",
  olga: "teacher3@example.com",
  dev: "dev@example.com",
  artem: "artem@example.com",
  polina: "polina@example.com",
  kirill: "kirill@example.com",
  maria: "maria@example.com",
  dasha: "dasha@example.com",
  ilya: "ilya@example.com",
} as const;

export const ID = {
  anna: "usr_anna",
  igor: "usr_igor",
  dev: "usr_dev",
  artem: "usr_artem",
  polina: "usr_polina",
  kirill: "usr_kirill",
} as const;

/** A test client; the scripted participant is off unless `script: true`. */
export function boardMock(options: NonNullable<Parameters<typeof createTestMock>[0]> & { script?: boolean } = {}): TestMock {
  const { script, ...rest } = options;
  const mock = createTestMock(rest);
  mock.api.controls.set("boardScript", script === true);
  return mock;
}

/** Lets every queued microtask (stream deliveries) run. */
export function flush(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

export type Recorder = {
  events: BoardStreamEvent[];
  states: RealtimeConnectionState[];
  /** Events of one type, narrowed. */
  of<K extends BoardStreamEvent["type"]>(type: K): Extract<BoardStreamEvent, { type: K }>[];
  /** Forgets what was recorded so far. */
  clear(): void;
  unsubscribe: () => void;
};

/** Subscribes the signed-in user of `mock` to a lesson's board stream and records everything it gets. */
export function record(mock: TestMock, lessonId: string, clientId: string): Recorder {
  const events: BoardStreamEvent[] = [];
  const states: RealtimeConnectionState[] = [];
  const unsubscribe = mock.api.board.subscribe(lessonId, clientId, (event) => events.push(event), { onState: (state) => states.push(state) });
  return {
    events,
    states,
    of: <K extends BoardStreamEvent["type"]>(type: K) => events.filter((event): event is Extract<BoardStreamEvent, { type: K }> => event.type === type),
    clear() {
      events.length = 0;
      states.length = 0;
    },
    unsubscribe,
  };
}

/** Member client ids of the last `presence` event. */
export function lastPresence(recorder: Recorder): string[] {
  const presence = recorder.of("presence");
  const last = presence[presence.length - 1];
  return last ? last.members.map((member) => member.clientId) : [];
}

/** A pen stroke create op of one item. */
export function strokeOp(id: string, page = 0, points: number[] = [10, 10, 40, 40]): Extract<Parameters<TestMock["api"]["board"]["applyOps"]>[1]["ops"][number], { type: "create" }> {
  return { type: "create", items: [{ id, page, kind: "STROKE", data: { tool: "pen", color: "#1f2328", width: 4, points } }] };
}

/** Whether `event` is a board event (not `connected`). */
export function isBoardEvent(event: BoardStreamEvent): event is WhiteboardEvent {
  return event.type !== "connected";
}

/** The first bytes of a PNG whose header says `width` × `height`: the mock reads the frame size, so a bare signature is not enough. */
export function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

/** The same for a JPEG (up to 65 535 on a side). */
export function jpegHeader(width: number, height: number): Uint8Array {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
}

const tokens = new WeakMap<TestMock, Map<string, string>>();

/**
 * Makes `login` the caller of the following calls (signs in once, then reinstalls that session's token). The
 * streams opened before keep the user they were opened by, so one client can hold several people's streams.
 */
export async function as(mock: TestMock, login: string): Promise<void> {
  const known = tokens.get(mock) ?? new Map<string, string>();
  tokens.set(mock, known);
  const token = known.get(login);
  if (token) {
    mock.api.setSessionToken(token);
    return;
  }
  await mock.signIn(login);
  const installed = mock.api.getSessionToken();
  if (installed) known.set(login, installed);
}
