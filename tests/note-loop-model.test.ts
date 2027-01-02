// The question to the teacher while it is written (102 · 5.7): the real save loop of an editor (src/screens/student/study/note-loop.ts) over the real
// queue of unsent writes, in random histories. Two editors of one number — the card in its homework, and the page of the number that is
// opened over it —, a slow server that answers in any way, a connection that comes and goes, a session that ends, an app that is killed.
//
// After every step:
// - the teacher gets no piece: a text is sent only once its writer has finished (left the field, the page or the app, or was silent for a minute),
//   or the app was killed over it;
// - an older text never lands after a newer one, and no two requests overlap.
// At the end, when everything has calmed down:
// - what the server has is the last text that was written, and no draft lies in the queue.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
/// <reference path="../node_modules/@types/node/timers.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError, isRateLimited, isApiError, isSessionExpired } from "@/api/errors";
import { createNoteLoop, type NoteLoop, type NoteLoopPorts } from "@/screens/student/study/note-loop";
import { NOTE_DEBOUNCE_MS, NOTE_IDLE_MS, noteEntryOf, noteStatus, type NoteEntry } from "@/screens/student/study/note-model";
import { isPendingWriteRetryable, keepPendingWriteRefusal } from "@/services/query/pending-write-errors";
import { PENDING_WRITES_STORAGE_KEY, createPendingWritesQueue, parsePendingWrites, type PendingWrite, type PendingWritesQueue } from "@/services/query/pending-writes";

const KIND = "note";
const ID = "num_118";
const USER = "usr_ilya";
type Note = { note: string };

const drain = () => new Promise<void>((resolve) => setImmediate(resolve));
async function settle() {
  for (let i = 0; i < 6; i += 1) await drain();
}

type Answer = "ok" | "okLostAnswer" | "network" | "503" | "429" | "400" | "401";
type Call = { text: string; order: number; resolve: (value: Note & { notesEnabled: boolean }) => void; reject: (error: unknown) => void };
type Editor = { loop: NoteLoop; text: string; seenEntry: NoteEntry | null; seenWrite: PendingWrite | null; end: () => void };

/** One phone, one server, one number. */
function createWorld({ question = true }: { question?: boolean } = {}) {
  const data = new Map<string, string>();
  let now = 1_000_000;
  let online = true;
  let inFront = true;
  let user: string | null = USER;
  let expired: string | null = null;
  let generation = 0;

  let timers: { at: number; id: number; callback: () => void; generation: number }[] = [];
  let timerId = 0;
  const clock = {
    set: (callback: () => void, ms: number) => {
      timerId += 1;
      timers.push({ at: now + ms, id: timerId, callback, generation });
      return timerId;
    },
    clear: (handle: unknown) => {
      timers = timers.filter((timer) => timer.id !== handle);
    },
  };

  /** What the server has, and what the pages of the phone have read of it. */
  let server = "";
  let page = "";
  let landed = 0;
  let calls: Call[] = [];
  const sent: string[] = [];
  const violations: string[] = [];

  /** When each text was written last: the newest one has the highest number. */
  const written = new Map<string, number>([["", 0]]);
  let order = 0;
  /** The last text of the field, and the last one the queue has been given. Null — not known: it was erased with a sign-out. */
  let newest: string | null = "";
  let handed: string | null = "";
  /** Texts he was done with at some moment: these may be sent. (One that is written again, the text of the server as a rule, stays among them.) */
  const finished = new Set<string>();

  const makeQueue = (): PendingWritesQueue<object> => {
    const mine = generation;
    const queue = createPendingWritesQueue<object>({
      storage: {
        getItem: async (key) => data.get(key) ?? null,
        setItem: async (key, value) => void data.set(key, value),
        removeItem: async (key) => void data.delete(key),
      },
      getContext: () => ({}),
      getUserId: () => user,
      getOwnerId: () => expired,
      isRetryable: isPendingWriteRetryable,
      isHeld: isSessionExpired,
      keepRefused: keepPendingWriteRefusal,
      retryDelaysMs: [5_000, 15_000, 30_000, 60_000],
      isOnline: () => online,
      timers: clock,
      now: () => now,
    });
    queue.register<Note, Note & { notesEnabled: boolean }>(KIND, async (write) => {
      const text = write.payload.note;
      if (user === null) violations.push(`sent while nobody is signed in: «${text}»`);
      if (mine !== generation) violations.push("sent by an app that is no more");
      if (question && !finished.has(text)) violations.push(`a piece was sent: «${text}»`);
      if (calls.length > 0) violations.push(`«${text}» is sent over «${calls[0]?.text}»`);
      if (!online) throw ApiError.network("offline");
      sent.push(text);
      const saved = await new Promise<Note & { notesEnabled: boolean }>((resolve, reject) => calls.push({ text, order: written.get(text) ?? -1, resolve, reject }));
      // `rememberSavedNote` of the app.
      if (mine === generation && user !== null) page = saved.note;
      return saved;
    });
    return queue;
  };
  let queue = makeQueue();

  const entryNow = () => {
    const write = queue.get<Note>(KIND, ID);
    return write && write.userId === (user ?? expired) ? write : null;
  };
  // The ports of `useNoteEditor`.
  const ports: NoteLoopPorts = {
    entry: () => noteEntryOf(entryNow()),
    keep: (note, options) => queue.keep<Note>(KIND, ID, { note }, options),
    submit: (note) => queue.submit<Note, Note & { notesEnabled: boolean }>(KIND, ID, { note }),
    release: () => queue.release<Note & { notesEnabled: boolean }>(KIND, ID),
    discard: () => queue.discard(KIND, ID),
    flush: () => void queue.flush(),
    isOnline: () => online,
    isInFront: () => inFront,
    refusal: (error) => ({ message: isApiError(error) ? error.message : null, retryAfterSeconds: isRateLimited(error) && isApiError(error) ? error.retryAfterSeconds : undefined }),
    now: () => now,
    timers: clock,
  };

  /** The card in the homework, and the page of the number over it. */
  const pages: { card: Editor | null; over: Editor | null } = { card: null, over: null };
  const editors = () => [pages.card, pages.over].filter((editor): editor is Editor => editor !== null);
  const top = () => pages.over ?? pages.card;
  const mount = (): Editor => {
    const write = entryNow();
    const entry = noteEntryOf(write);
    const loop = createNoteLoop(ports, { serverNote: page, entry, question });
    const editor: Editor = { loop, text: loop.view().text, seenEntry: entry, seenWrite: write, end: () => undefined };
    editor.end = loop.mount((view) => {
      editor.text = view.text;
    });
    return editor;
  };
  /** What React does after a change: the effects of the hook. */
  const render = () => {
    for (const editor of editors()) {
      const write = entryNow();
      if (write !== editor.seenWrite) {
        editor.seenWrite = write;
        editor.seenEntry = noteEntryOf(write);
        editor.loop.followEntry(editor.seenEntry);
      }
      editor.loop.followServer(page, editor.seenEntry !== null && !editor.seenEntry.refused);
    }
  };
  const calm = async () => {
    await settle();
    render();
    await settle();
    render();
  };

  /** He has finished with whatever stands in the field that is on top. */
  const finish = () => {
    const editor = top();
    if (editor) finished.add(editor.text);
    if (newest !== null) handed = newest;
    const kept = entryNow();
    if (kept) finished.add(kept.payload.note);
  };

  const world = {
    calm,
    violations,
    sent,
    top,
    pages,
    queue: () => queue,
    entry: entryNow,
    isSignedIn: () => user !== null,
    server: () => server,
    newest: () => newest,
    stored: () => parsePendingWrites(data.get(PENDING_WRITES_STORAGE_KEY)),
    status: (editor: Editor) => {
      const view = editor.loop.view();
      const entry = entryNow();
      const waiting = entry !== null && !entry.refusal;
      return noteStatus({ held: entry?.held === true, saving: view.saving, queued: waiting && !view.saving, savedFlash: view.saved, online, sending: queue.isSending(KIND, ID) });
    },
    openCard() {
      pages.card ??= mount();
    },
    /** It is drawn anew, or its page is left. */
    closeCard() {
      const { card } = pages;
      pages.card = null;
      card?.end();
    },
    /** The page of the number is pushed over the homework. */
    openOver() {
      if (pages.over || user === null) return;
      finish();
      void pages.card?.loop.handOver("done");
      pages.over = mount();
    },
    closeOver() {
      if (!pages.over) return;
      finish();
      const { over } = pages;
      pages.over = null;
      over.end();
    },
    type(text: string) {
      const editor = top();
      if (!editor) return;
      order += 1;
      written.set(text, order);
      newest = text;
      editor.loop.type(text);
    },
    blur() {
      finish();
      void top()?.loop.handOver("again");
    },
    /** To the background and back. */
    background() {
      finish();
      inFront = false;
      for (const editor of editors()) void editor.loop.handOver("away");
    },
    foreground() {
      inFront = true;
      if (user !== null) void queue.flush();
    },
    setOnline(next: boolean) {
      online = next;
      if (next && user !== null) void queue.flush();
    },
    /** No two things happen in one millisecond. */
    tick() {
      now += 5;
    },
    /** Time passes, one timer after the other. */
    async advance(ms: number) {
      const until = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const timer = timers[0];
        if (!timer || timer.at > until) break;
        timers.shift();
        now = Math.max(now, timer.at);
        if (timer.generation === generation) {
          // A pause hands the text over; a minute of silence finishes it.
          if (newest !== null && top()) handed = newest;
          if (now - typedAt >= NOTE_IDLE_MS) finish();
          timer.callback();
        }
        await calm();
      }
      now = until;
      await calm();
    },
    answer(kind: Answer, index = 0) {
      const call = calls[index % Math.max(1, calls.length)];
      if (!call) return;
      calls = calls.filter((other) => other !== call);
      if (kind === "ok" || kind === "okLostAnswer") {
        if (call.order < landed) violations.push(`an older text landed after a newer one: «${call.text}»`);
        landed = Math.max(landed, call.order);
        server = call.text.trim();
      }
      if (kind === "ok") call.resolve({ note: server, notesEnabled: true });
      else if (kind === "okLostAnswer" || kind === "network") call.reject(ApiError.network("timeout"));
      else if (kind === "503") call.reject(new ApiError({ code: "serviceUnavailable", status: 503, message: "later" }));
      else if (kind === "429") call.reject(new ApiError({ code: "rateLimited", status: 429, message: "wait", retryAfterSeconds: 30 }));
      else if (kind === "400") call.reject(new ApiError({ code: "invalidData", status: 400, message: "bad" }));
      else {
        world.expire();
        call.reject(new ApiError({ code: "sessionExpired", status: 401, message: "expired" }));
      }
    },
    calls: () => calls,
    /** It may be sent, finished or not: it is no question. */
    allow: (text: string) => void finished.add(text),
    expire() {
      if (user === null) return;
      finish();
      expired = user;
      user = null;
      const gone = editors();
      pages.card = null;
      pages.over = null;
      for (const editor of gone) editor.end();
    },
    /** «Выйти», and the question before it has been answered: nothing of his stays. */
    signOut() {
      if (user === null) return;
      user = null;
      expired = null;
      newest = null;
      handed = null;
      // The server does not know that session any more.
      for (const call of calls) call.reject(new ApiError({ code: "sessionExpired", status: 401, message: "expired" }));
      calls = [];
      void queue.clear();
      const gone = editors();
      pages.card = null;
      pages.over = null;
      for (const editor of gone) editor.end();
    },
    signIn() {
      if (user !== null) return;
      user = USER;
      expired = null;
      page = server;
      void queue.flush();
      pages.card = mount();
    },
    /** The app is killed and started again. */
    async restart(landsInFlight: boolean) {
      await settle();
      for (const call of calls)
        if (landsInFlight) {
          landed = Math.max(landed, call.order);
          server = call.text.trim();
        }
      calls = [];
      timers = [];
      generation += 1;
      inFront = true;
      expired = null;
      // The last half a second of typing is gone with it; what was handed over is not.
      newest = handed;
      for (const write of world.stored()) finished.add((write.payload as Note).note);
      pages.card = null;
      pages.over = null;
      queue = makeQueue();
      await queue.hydrate();
      page = server;
      if (user !== null) void queue.flush();
      if (user !== null) pages.card = mount();
    },
  };
  let typedAt = -Infinity;
  const type = world.type;
  world.type = (text) => {
    typedAt = now;
    type(text);
  };
  return world;
}

type World = ReturnType<typeof createWorld>;

/** The server works, the connection is there, he waits and looks at the field once more. */
async function comeToRest(world: World): Promise<void> {
  world.foreground();
  world.setOnline(true);
  world.signIn();
  const work = async () => {
    for (let i = 0; i < 12; i += 1) {
      await world.calm();
      while (world.calls().length > 0) {
        world.answer("ok");
        await world.calm();
      }
      await world.advance(11_000);
    }
  };
  await work();
  // «Повторить» of what was refused, after the wait.
  world.openCard();
  world.blur();
  await work();
}

const sentLast = (world: World) => world.sent.at(-1);

describe("a question that is being written (102 · 5.7)", () => {
  async function open(options?: { question?: boolean }): Promise<World> {
    const world = createWorld(options);
    world.openCard();
    await world.calm();
    return world;
  }

  it("lies on the phone after every pause and goes once, when he leaves the field", async () => {
    const world = await open();
    world.type("почему");
    await world.advance(NOTE_DEBOUNCE_MS);
    assert.equal(world.entry()?.held, true);
    assert.equal((world.stored()[0]?.payload as Note).note, "почему");
    assert.equal(world.status(world.top()!), "draft");
    world.type("почему минус");
    await world.advance(3_000);
    world.type("почему минус?");
    await world.advance(3_000);
    // Neither the return to the foreground nor a connection takes it.
    world.setOnline(false);
    world.setOnline(true);
    await world.advance(20_000);
    assert.deepEqual(world.sent, []);
    world.blur();
    await world.calm();
    assert.equal(world.status(world.top()!), "saving");
    assert.deepEqual(world.sent, ["почему минус?"]);
    world.answer("ok");
    await world.calm();
    assert.equal(world.entry(), null);
    assert.equal(world.status(world.top()!), "saved");
    assert.deepEqual(world.violations, []);
  });

  for (const [name, end] of [
    ["the page of another thing is pushed over it", (world: World) => world.openOver()],
    ["the app goes to the background", (world: World) => world.background()],
    ["the session has ended, and he signs in again", (world: World) => (world.expire(), world.signIn())],
  ] as const)
    it(`goes when ${name}, before the pause is over as well`, async () => {
      for (const pause of [0, 2_000]) {
        const world = await open();
        world.type("почему минус?");
        await world.advance(pause);
        end(world);
        await world.calm();
        assert.deepEqual(world.sent, ["почему минус?"], `after ${pause} ms`);
      }
    });

  it("goes after a minute without a key, not before; never over the head of who writes on", async () => {
    const world = await open();
    world.type("почему");
    await world.advance(NOTE_IDLE_MS - 1_000);
    assert.deepEqual(world.sent, []);
    world.type("почему минус?");
    await world.advance(NOTE_IDLE_MS - 1_000);
    assert.deepEqual(world.sent, []);
    await world.advance(1_000);
    assert.deepEqual(world.sent, ["почему минус?"]);
    assert.deepEqual(world.violations, []);
  });

  it("killed in the middle, it goes by itself at the next start", async () => {
    const world = await open();
    world.type("почему мин");
    await world.advance(1_000);
    await world.restart(false);
    await world.calm();
    assert.deepEqual(world.sent, ["почему мин"]);
    assert.equal(world.top()?.text, "почему мин");
  });

  it("typed on while the text before it is on its way: the answer neither takes the draft nor sends it", async () => {
    for (const answer of ["ok", "okLostAnswer", "network", "429", "400"] as const) {
      const world = await open();
      world.type("один");
      world.blur();
      await world.calm();
      world.type("один два");
      await world.advance(1_000);
      assert.equal(world.status(world.top()!), "draft");
      world.answer(answer);
      await world.advance(10_000);
      assert.deepEqual(world.sent, ["один"], answer);
      assert.equal(world.entry()?.payload.note, "один два", answer);
      world.blur();
      await world.calm();
      assert.deepEqual(world.sent, ["один", "один два"], answer);
      assert.deepEqual(world.violations, []);
    }
  });

  it("back to the text the server has: nothing is left to send — but for a text that may have reached it meanwhile", async () => {
    const world = await open();
    world.type("вопрос");
    world.blur();
    await world.calm();
    world.answer("ok");
    await world.calm();
    world.type("вопрос и");
    await world.advance(1_000);
    world.type("вопрос");
    await world.advance(1_000);
    assert.equal(world.entry(), null);
    world.blur();
    await world.calm();
    assert.deepEqual(world.sent, ["вопрос"]);

    // «вопрос два» has gone and its answer was lost: the old text has to be written anew.
    world.type("вопрос два");
    world.blur();
    await world.calm();
    world.type("вопрос");
    await world.advance(1_000);
    assert.equal(world.entry()?.held, true);
    world.answer("okLostAnswer");
    await world.calm();
    world.blur();
    await world.calm();
    assert.equal(sentLast(world), "вопрос");
    world.answer("ok");
    await world.calm();
    assert.equal(world.server(), "вопрос");
    assert.deepEqual(world.violations, []);
  });

  it("the other editor of the number follows the draft; leaving either field sends the newest text, and neither sends one of its own", async () => {
    const world = await open();
    world.openOver();
    await world.calm();
    world.type("с экрана номера");
    await world.advance(1_000);
    assert.equal(world.pages.card?.text, "с экрана номера");
    // The homework is read again under the page, and its card goes: it is not its draft.
    world.closeCard();
    world.openCard();
    await world.calm();
    assert.deepEqual(world.sent, []);
    world.type("с экрана номера и ещё");
    world.closeOver();
    await world.calm();
    assert.deepEqual(world.sent, ["с экрана номера и ещё"]);
    world.answer("ok");
    await world.calm();
    assert.equal(world.pages.card?.text, "с экрана номера и ещё");

    // Put back in one editor: the other one must not send what it had drawn of the draft.
    world.openOver();
    world.type("лишнее");
    await world.advance(1_000);
    assert.equal(world.pages.card?.text, "лишнее");
    world.type("с экрана номера и ещё");
    await world.advance(1_000);
    assert.equal(world.pages.card?.text, "с экрана номера и ещё");
    world.closeOver();
    world.closeCard();
    await world.calm();
    assert.deepEqual(world.sent, ["с экрана номера и ещё"]);
    assert.deepEqual(world.violations, []);
  });

  it("emptied, it is deleted when he leaves the field, and can be brought back with all he had written", async () => {
    const world = await open();
    world.type("вопрос");
    world.blur();
    await world.calm();
    world.answer("ok");
    await world.calm();
    world.type("вопрос, и ещё один");
    await world.advance(1_000);
    world.type("");
    await world.advance(1_000);
    assert.deepEqual(world.sent, ["вопрос"]);
    assert.equal(world.top()!.loop.view().cleared, null);
    world.blur();
    await world.calm();
    assert.deepEqual(world.sent, ["вопрос", ""]);
    assert.equal(world.top()!.loop.view().cleared, null, "not before it is deleted");
    world.answer("ok");
    await world.calm();
    assert.equal(world.top()!.loop.view().cleared, "вопрос, и ещё один");

    // A draft nobody has seen: nothing to delete, and it can be brought back all the same.
    world.type("черновик");
    await world.advance(1_000);
    world.type("  ");
    await world.advance(1_000);
    assert.equal(world.entry(), null);
    assert.equal(world.top()!.loop.view().cleared, "черновик");
    world.blur();
    await world.calm();
    assert.deepEqual(world.sent, ["вопрос", ""]);
  });

  it("`429`: nothing goes while the wait runs, what is typed meanwhile is on the phone, also when he leaves", async () => {
    const world = await open();
    world.type("быстро");
    world.blur();
    await world.calm();
    world.answer("429");
    await world.calm();
    world.type("быстро и ещё");
    await world.advance(1_000);
    assert.equal(world.entry()?.refusal?.code, "rateLimited");
    assert.equal(world.entry()?.payload.note, "быстро и ещё");
    assert.ok(world.top()!.loop.view().waitSeconds > 0);
    world.type("быстро и ещё раз");
    world.closeCard();
    await world.calm();
    assert.deepEqual(world.sent, ["быстро"]);
    assert.equal((world.stored()[0]?.payload as Note).note, "быстро и ещё раз");
    // The next visit finds it with its refusal, and sends it once the wait is over.
    world.openCard();
    assert.equal(world.top()!.text, "быстро и ещё раз");
    world.blur();
    await world.calm();
    assert.deepEqual(world.sent, ["быстро"]);
    await world.advance(40_000);
    world.blur();
    await world.calm();
    assert.deepEqual(world.sent, ["быстро", "быстро и ещё раз"]);
    assert.deepEqual(world.violations, []);
  });

  it("a note to oneself is saved at every pause, as before", async () => {
    const world = await open({ question: false });
    world.type("повторить");
    await world.advance(NOTE_DEBOUNCE_MS);
    assert.deepEqual(world.sent, ["повторить"]);
    assert.equal(world.status(world.top()!), "saving");
  });

  it("kept as a question until the homeworks were read, a note to oneself goes as soon as it is known to be one", async () => {
    const world = await open();
    world.type("повторить");
    await world.advance(1_000);
    assert.equal(world.entry()?.held, true);
    world.allow("повторить");
    world.top()!.loop.setQuestion(false);
    await world.calm();
    assert.deepEqual(world.sent, ["повторить"]);
    assert.deepEqual(world.violations, []);
  });

  it("signed out in the middle, nothing of it is left and nothing is sent", async () => {
    const world = await open();
    world.type("личное");
    await world.advance(1_000);
    world.signOut();
    await world.calm();
    assert.deepEqual(world.stored(), []);
    world.signIn();
    await world.calm();
    assert.deepEqual(world.sent, []);
    assert.equal(world.top()?.text, "");
  });
});

// ───────────────────────────── random histories ─────────────────────────────

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

async function randomHistory(seed: number, steps: number, question: boolean): Promise<string | null> {
  const random = rng(seed * 7919);
  const pick = <T>(values: readonly T[]): T => values[Math.floor(random() * values.length)] as T;
  const world = createWorld({ question });
  // A note to oneself has nowhere to lie while the wait of a `429` runs but in its field, as before.
  const answers: readonly Answer[] = ["ok", "ok", "ok", "ok", "okLostAnswer", "network", "503", "400", "401", question ? "429" : "ok"];
  const log: string[] = [];
  let count = 0;
  world.openCard();
  await world.calm();
  const act = async (): Promise<string> => {
    if (!world.isSignedIn() && random() < 0.4) return (world.signIn(), "signed in");
    const x = random();
    if (x < 0.3) {
      count += 1;
      const text = pick([`т${count}`, `т${count}`, `т${count}`, "", "  ", world.server(), world.server()]);
      world.type(text);
      return `type «${text}»`;
    }
    if (x < 0.5) {
      const ms = pick([100, 700, 700, 3_000, 20_000, 61_000]);
      await world.advance(ms);
      return `advance ${ms}`;
    }
    if (x < 0.68) {
      const kind = pick(answers);
      if (world.calls().length === 0) return "-";
      world.answer(kind);
      return `answer ${kind}`;
    }
    if (x < 0.77) return (world.blur(), "blur");
    if (x < 0.83) return world.pages.over ? (world.closeOver(), "close the page") : (world.openOver(), "open the page");
    if (x < 0.87) return (world.background(), await world.calm(), world.foreground(), "background and back");
    if (x < 0.9) return (world.setOnline(false), "offline");
    if (x < 0.94) return (world.setOnline(true), "online");
    if (x < 0.96) return (await world.restart(random() < 0.5), "killed");
    // Nobody signs in again within the same instant.
    if (x < 0.98) return (world.expire(), await world.calm(), "expired");
    if (x < 0.985) return (world.signOut(), await world.calm(), "signed out");
    return "-";
  };
  for (let step = 0; step < steps; step += 1) {
    log.push(await act());
    world.tick();
    // Most of the time React has drawn the change before anything else happens.
    if (random() < 0.9) await world.calm();
    else await settle();
    if (world.violations.length > 0) return `seed ${seed}, step ${step}: ${world.violations[0]}\n  ${log.slice(-14).join(" · ")}`;
  }
  await comeToRest(world);
  const where = `\n  ${log.slice(-20).join(" · ")}`;
  if (world.violations.length > 0) return `seed ${seed}, at rest: ${world.violations[0]}${where}`;
  const entry = world.entry();
  if (entry) return `seed ${seed}: «${entry.payload.note}» still lies there${entry.held ? " as a draft" : ""}${where}`;
  const newest = world.newest();
  if (newest !== null && world.server() !== newest.trim()) return `seed ${seed}: the server has «${world.server()}», the last text was «${newest}»${where}`;
  if (world.top()?.text.trim() !== world.server()) return `seed ${seed}: the field shows «${world.top()?.text}», the server has «${world.server()}»${where}`;
  return null;
}

describe("a question that is being written: random histories", () => {
  for (const question of [true, false])
    it(question ? "no piece is sent, and the last text arrives" : "a note to oneself: the last text arrives", async () => {
      const failures: string[] = [];
      for (let seed = 1; seed <= Number(process.env.SEEDS ?? 250); seed += 1) {
        const failure = await randomHistory(seed, 60, question);
        if (failure) failures.push(failure);
      }
      assert.deepEqual(failures.slice(0, 5), [], `${failures.length} of 250`);
    });
});
