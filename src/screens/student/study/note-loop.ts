// The save loop of one editor of a personal note, without React: `useNoteEditor` draws it. Driven against the real queue, with two editors of
// one number, lost answers, sign-outs and killed apps, in tests/note-loop-model.test.ts.
import { advanceWaitClock, startWaitClock, waitClockSeconds, type WaitClock } from "@/components/retry-wait/wait-clock";

import {
  NOTE_DEBOUNCE_MS,
  NOTE_IDLE_MS,
  adoptServerNote,
  initialNoteText,
  isBlankNote,
  isNoteDirty,
  nextNoteMove,
  normalizeNoteDraft,
  type NoteEntry,
  type NoteMoment,
} from "./note-model";

export type NoteSaveError = {
  /** The text of the server, or null: the screen has its own one. */
  message: string | null;
  /** The refusal named a wait (`rateLimited`). */
  rateLimited: boolean;
};

export type NoteOutcome = { status: "sent"; result: { note: string; notesEnabled: boolean } } | { status: "queued" } | { status: "rejected"; error: unknown };

/** What the loop needs of the app. */
export type NoteLoopPorts = {
  /** The entry of the number in the queue, read now: the other editor may have changed it since the last render. */
  entry: () => NoteEntry | null;
  /** The text lies in the queue from now on, and nobody sends it; `overRefusal` — as a refused one. */
  keep: (note: string, options: { overRefusal: boolean }) => Promise<unknown>;
  submit: (note: string) => Promise<NoteOutcome>;
  /** What lies there is finished. Null — it has gone already. */
  release: () => Promise<NoteOutcome | null>;
  discard: () => Promise<unknown>;
  /** What waits in the queue is sent now rather than at its next try. */
  flush: () => void;
  isOnline: () => boolean;
  /** The app is in front of him. */
  isInFront: () => boolean;
  /** The words of a refusal, and the wait it names. */
  refusal: (error: unknown) => { message: string | null; retryAfterSeconds?: number };
  now?: () => number;
  timers?: { set: (callback: () => void, ms: number) => unknown; clear: (handle: unknown) => void };
};

/** What an editor shows of its own; the state of the entry is the queue's. Replaced whole, never changed. */
export type NoteView = {
  text: string;
  /** A save of this editor is on its way. */
  saving: boolean;
  /** Its last save has arrived, and nothing was typed since. */
  saved: boolean;
  error: NoteSaveError | null;
  /** A kept refusal he has started typing over (its banner goes, like the editor's own error): its moment. */
  hiddenRefusalAt: number | null;
  waitSeconds: number;
  disabledByServer: boolean;
  cleared: string | null;
};

/** A wait stored as a wall-clock moment (`retryAt` of a kept refusal), read once as a duration from `nowMs`. */
function clockUntil(retryAt: number | null | undefined, nowMs: number): WaitClock | null {
  if (!retryAt || !Number.isFinite(retryAt) || retryAt <= nowMs) return null;
  return startWaitClock((retryAt - nowMs) / 1000, nowMs);
}

export type NoteLoop = ReturnType<typeof createNoteLoop>;

export function createNoteLoop(ports: NoteLoopPorts, start: { serverNote: string; entry: NoteEntry | null; question: boolean }) {
  const now = ports.now ?? (() => Date.now());
  const timers = ports.timers ?? {
    set: (callback: () => void, ms: number): unknown => setTimeout(callback, ms),
    clear: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  };

  /** What the server has. */
  let saved = start.serverNote;
  /** What the page says it has; each value is news once. */
  let server = start.serverNote;
  let question = start.question;
  /** The newest text of the field. */
  let draft = initialNoteText(start.serverNote, start.entry?.note);
  /** It was typed here, and the queue has not got it. */
  let typed = false;
  /** It was written here, in the queue or not; otherwise it is the text of the server, of the queue or of the other editor, which this one only draws. */
  let own = false;
  /** The draft in the queue is of this editor (`nextNoteMove`). */
  let keeps = false;
  /** How many texts this editor has sent whose outcome has not come back yet … */
  let underway = 0;
  /** … and the number of the latest one: only its outcome speaks for the editor. */
  let seq = 0;
  /** The least stamp the text has that this editor gave the queue last: an entry stamped before that is older than it. */
  let handedAt = 0;
  /** The entry as last seen, to recognise a background delivery. */
  let last = start.entry;
  /**
   * A queued draft that left the queue in the background (normalised): delivered or refused, the queue does
   * not say which. It counts as saved only once the server's note confirms it.
   */
  let delivering: string | null = null;
  /** The text that stood there before the field was emptied, while that is still a draft. */
  let wiped: string | null = null;
  /** The rate-limit wait (a duration, `wait-clock.ts`): nothing is sent while it runs. */
  let block = clockUntil(start.entry?.retryAt, now());
  /** The kept refusal's `retryAt` the wait was last taken from: a stored moment is read once. */
  let blockSource = start.entry?.retryAt ?? null;
  let pause: unknown = null;
  let idle: unknown = null;

  let view: NoteView = { text: draft, saving: false, saved: false, error: null, hiddenRefusalAt: null, waitSeconds: waitClockSeconds(block), disabledByServer: false, cleared: null };
  let listener: ((view: NoteView) => void) | null = null;
  /** Nobody looks any more once the editor is gone; its texts go on. */
  const show = (patch: Partial<NoteView>) => {
    if (!listener) return;
    view = { ...view, ...patch };
    listener(view);
  };

  const stopPause = () => {
    if (pause !== null) timers.clear(pause);
    pause = null;
  };
  const stopIdle = () => {
    if (idle !== null) timers.clear(idle);
    idle = null;
  };
  const startIdle = () => {
    stopIdle();
    idle = timers.set(() => {
      idle = null;
      // Under the control centre, or while the server's wait runs, a minute more.
      if (!ports.isInFront() || readBlock() > 0) startIdle();
      else void handOver("done");
    }, NOTE_IDLE_MS);
  };

  /** Seconds left of the rate-limit wait, measured now (the one gate of sending and of «Повторить»). */
  const readBlock = (): number => {
    if (!block) return 0;
    block = advanceWaitClock(block, now());
    const seconds = waitClockSeconds(block);
    if (seconds === 0) block = null;
    return seconds;
  };
  /** A refusal named a wait: it runs from now, unless the wait already running is longer. */
  const startBlock = (clock: WaitClock | null) => {
    if (!clock || waitClockSeconds(clock) <= readBlock()) return;
    block = clock;
    show({ waitSeconds: waitClockSeconds(clock) });
  };

  /** The field shows a text that was not written in it. */
  const draw = (text: string) => {
    draft = text;
    own = false;
    show({ text });
  };

  /** Gives `value` on its way — the draft that lies in the queue, or a text of its own —, and hears what comes of it. */
  const send = async (move: "submit" | "release", value: string, entry: NoteEntry | null): Promise<void> => {
    const waiting = entry && !entry.refused && !isBlankNote(entry.note) ? entry.note : null;
    const before = waiting ?? wiped ?? saved;
    if (!isBlankNote(value)) wiped = null;
    seq += 1;
    const token = seq;
    underway += 1;
    show({ error: null, saving: true });
    const outcome = move === "release" ? await ports.release() : await ports.submit(value);
    underway -= 1;
    // Also of one before the last: no later one may come for it, when what was typed since is still a draft.
    if (outcome?.status === "sent") saved = outcome.result.note;
    // A newer one of this editor is on its way: its outcome (which comes later) decides.
    if (token !== seq) return;
    show({ saving: false });
    if (!outcome) return;

    // A newer text has been written meanwhile, here or in the other editor: it goes by itself, or lies there as a draft; this outcome is not
    // news for the field (the entry is followed).
    const after = ports.entry();
    const superseded = after !== null && !after.refused && isNoteDirty(after.note, value);

    // An empty field is a deletion; without a connection it waits like any other text.
    if (outcome.status !== "rejected" && !superseded && isBlankNote(value) && isBlankNote(draft) && !isBlankNote(before)) {
      wiped = null;
      show({ cleared: before });
    }
    if (outcome.status === "sent") {
      if (!outcome.result.notesEnabled) show({ disabledByServer: true });
      if (!superseded && !isNoteDirty(draft, outcome.result.note)) show({ saved: true });
    } else if (outcome.status === "rejected" && !superseded) {
      // The queue keeps the refused draft (with its refusal) until it is replaced or discarded.
      const { message, retryAfterSeconds } = ports.refusal(outcome.error);
      if (retryAfterSeconds) startBlock(startWaitClock(retryAfterSeconds, now()));
      show({ error: { message, rateLimited: Boolean(retryAfterSeconds) } });
    }
    // `queued`: the entry holds the draft; its status comes from the entry.
  };

  const handOver = async (moment: NoteMoment): Promise<void> => {
    stopPause();
    if (moment !== "pause") stopIdle();
    const entry = ports.entry();
    const move = nextNoteMove({ draft, typed, own, saved, server, entry, keeps, question, moment, blocked: readBlock() > 0 });
    // What was typed here is what lies there from now on, whoever had put it there.
    keeps = move === "keep" || (move === "none" && (keeps || typed));
    // What was not typed here is not sent from here: a text the server has refused goes as it lies there.
    const value = typed || !entry ? draft : entry.note;
    if (move !== "wait") typed = false;
    if (move === "keep" || move === "amend" || move === "submit" || move === "release") {
      handedAt = Math.max(now(), entry ? entry.at + 1 : 0);
      delivering = null;
    }
    // It may not go yet: a minute more, and it is asked again.
    if (moment !== "pause" && moment !== "gone" && keeps && (move === "keep" || entry?.held)) startIdle();

    switch (move) {
      case "keep":
      case "amend": {
        // «Вернуть» brings back the last text there was, sent or not.
        if (!isBlankNote(draft)) wiped = null;
        else if (entry && !isBlankNote(entry.note)) wiped = entry.note;
        else wiped ??= isBlankNote(saved) ? null : saved;
        await ports.keep(draft, { overRefusal: move === "amend" });
        return;
      }
      case "discard":
        // Nothing has been deleted on the server, but a text he had written is gone all the same.
        if (isBlankNote(draft) && entry && !isBlankNote(entry.note)) show({ cleared: entry.note });
        wiped = null;
        // This editor knows what it has put back: the entry leaves without news for it.
        last = null;
        await ports.discard();
        return;
      case "flush":
        // Not one this editor is sending already.
        if (ports.isOnline() && underway === 0) ports.flush();
        return;
      case "submit":
      case "release":
        await send(move, value, entry);
        return;
      case "none":
      case "wait":
    }
  };

  return {
    view: () => view,
    /** The editor stands on a page; the returned function is its end: what it holds goes now. */
    mount(listen: (view: NoteView) => void): () => void {
      listener = listen;
      return () => {
        listener = null;
        void handOver("gone");
      };
    },
    type(value: string): void {
      draft = value;
      typed = true;
      own = true;
      // The banner goes on the next keystroke — unless it is a rate-limit wait, which still holds.
      const waits = readBlock() > 0;
      const kept = last?.refused && !(last.retryAt !== null && waits) ? last : null;
      show({
        text: value,
        saved: false,
        cleared: null,
        error: view.error?.rateLimited && waits ? view.error : null,
        hiddenRefusalAt: kept ? kept.refusedAt : view.hiddenRefusalAt,
      });
      stopPause();
      pause = timers.set(() => {
        pause = null;
        void handOver("pause");
      }, NOTE_DEBOUNCE_MS);
      if (question) startIdle();
    },
    handOver,
    /** It is known now, or has changed, whether the teacher reads the note of this number. */
    setQuestion(value: boolean): void {
      const wasDraft = question && !value && keeps && pause === null;
      question = value;
      // A note to oneself does not wait to be finished.
      if (wasDraft) void handOver("pause");
    },
    /** The seconds of the wait, shown once a second while it runs. */
    tick(): void {
      show({ waitSeconds: readBlock() });
    },
    /**
     * The entry of the queue has changed. The field shows what it holds when it was written after this editor's last text (the other editor of the
     * same number), or when the queue refused it in the background — unless something was typed here since (that text is newer).
     */
    followEntry(entry: NoteEntry | null): void {
      const before = last;
      last = entry;
      if (!entry) {
        if (!before || underway > 0) return;
        if (before.held || before.refused) {
          // The other editor has put the saved text back, or has sent it in this very moment: either way what the server has counts. With what lay there
          // left in its field this editor would have sent it again on its way out.
          if (typed) return;
          saved = server;
          if (isNoteDirty(draft, server)) draw(server);
          return;
        }
        // The entry left the queue without a save of ours: delivered in the background (a refusal stays in
        // the queue), or dropped because its number is gone. A delivery invalidates the detail, and the
        // re-read that returns the draft confirms it (`delivering`, «Сохранено»). Without that re-read the
        // draft stays unsaved and is sent again on blur or when the screen goes away — it is never reported
        // as saved on the queue's word alone.
        if (isNoteDirty(before.note, saved)) delivering = normalizeNoteDraft(before.note);
        return;
      }
      delivering = null;
      if (entry.retryAt !== null && entry.retryAt !== blockSource) {
        // The queue stores the wait as a moment; it is taken as a duration once, when it is first seen.
        blockSource = entry.retryAt;
        startBlock(clockUntil(entry.retryAt, now()));
      }
      // Stamped before this editor's latest text: older than it (a late notification).
      if (typed || entry.at < handedAt) return;
      if (!isNoteDirty(entry.note, draft)) return;
      // The other editor writes now.
      keeps = false;
      draw(entry.note);
    },
    /**
     * The server's note of the page. Each value is news once. A value that arrived while a write was on its way (`waiting`: in flight, queued or still a
     * draft) is older than that write and is dropped for good: re-reading it once the write has settled would put the editor's previous save back into
     * the field (a re-read that started before the latest save answers after it). Rules in `adoptServerNote`.
     */
    followServer(note: string, waiting: boolean): void {
      if (note === server) return;
      server = note;
      if (waiting) return;
      if (delivering !== null) {
        // The re-read after a background delivery: only now is the queued draft known to be saved.
        const delivered = !isNoteDirty(note, delivering);
        delivering = null;
        if (delivered && underway === 0) {
          saved = note;
          if (!own && isNoteDirty(draft, note)) draw(note);
          show({ saved: true });
          return;
        }
      }
      const entry = ports.entry();
      if (!own && !entry && underway === 0) {
        // Nobody has written here: what was drawn of the other editor's text goes with the news, or it would be sent from here in the end.
        saved = note;
        if (isNoteDirty(draft, note)) draw(note);
        return;
      }
      const next = adoptServerNote({ saved, draft, writing: underway > 0 || (entry !== null && !entry.refused), typing: typed }, note);
      if (!next) return;
      saved = next.saved;
      if (next.draft !== draft) draw(next.draft);
    },
  };
}
