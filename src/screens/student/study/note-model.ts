// Pure rules of the personal note (docs/spec/02-student-study.md S3 "Note editing behaviour", §4.7; 102 · 5.7). No React: what an editor does
// with them is `note-loop.ts`.
import { clippedText, storableText } from "@/domain/storable";
import type { PendingWrite } from "@/services/query/pending-writes";

/** Client `maxLength`; the server cuts to the same length after trimming. */
export const NOTE_MAX_LENGTH = 240;
/** Typing pause after which the draft is handed to the queue: a note to oneself is saved, a question is kept on the phone (`nextNoteMove`). */
export const NOTE_DEBOUNCE_MS = 650;
/**
 * [MOBILE] So long without a key, with the app in front, and a question is taken for finished (102 · 5.7): with a hardware keyboard and in a browser
 * the field keeps the focus for as long as he reads on.
 */
export const NOTE_IDLE_MS = 60_000;

/**
 * A save is sent only when the trimmed draft differs from what the server has. Clearing is a valid save. Half an emoji, cut by the limit of the
 * field, is no difference: the server does not keep it, and the note would be sent again and again.
 */
export function isNoteDirty(draft: string, saved: string): boolean {
  return storableText(draft).trim() !== storableText(saved).trim();
}

/** Spaces are no question: the server keeps nothing of them. */
export function isBlankNote(text: string): boolean {
  return text.trim() === "";
}

/** Nothing is written, nothing waits, nothing has failed and nothing can be brought back: the question may be a row (`AskTeacherRow`). */
export function isUntouchedNote(note: { text: string; error: unknown; cleared: unknown; status: NoteStatus }): boolean {
  return isBlankNote(note.text) && note.error === null && note.cleared === null && (note.status === null || note.status === "saving" || note.status === "saved");
}

/** The field shows a text the server has: «Сохранено», also on a visit that has saved nothing itself. */
export function isSavedNote(text: string, saved: string): boolean {
  return !isBlankNote(text) && !isNoteDirty(text, saved);
}

/**
 * What the server keeps for a draft (trim, cut to 240, no emoji in halves): used as the "saved" value when a queued write is
 * delivered later and its response is not at hand.
 */
export function normalizeNoteDraft(draft: string): string {
  return clippedText(draft, NOTE_MAX_LENGTH);
}

/**
 * The text the field starts with: a draft still waiting for a connection wins over the server's note —
 * it is newer and would otherwise look lost.
 */
export function initialNoteText(serverNote: string, pendingDraft: string | null | undefined): string {
  return typeof pendingDraft === "string" ? pendingDraft : serverNote;
}

/** The entry of the number in the queue of unsent writes, as an editor reads it. */
export type NoteEntry = {
  note: string;
  /** Its stamp: every newer text has a later one. */
  at: number;
  /** The server has refused it: it waits for the student, not for the queue. */
  refused: boolean;
  refusedAt: number | null;
  /** The moment before which the server would refuse again. */
  retryAt: number | null;
  /** It is being written: nobody sends it. */
  held: boolean;
  /** An earlier text of it may have reached the server all the same. */
  unsure: boolean;
};

export function noteEntryOf(write: PendingWrite<{ note: string }> | null): NoteEntry | null {
  if (!write) return null;
  const { payload, updatedAt, refusal, held, unsure, attempts } = write;
  return {
    note: payload.note,
    at: updatedAt,
    refused: refusal !== undefined,
    refusedAt: refusal?.at ?? null,
    retryAt: refusal?.retryAt ?? null,
    held: held === true,
    unsure: unsure === true || attempts > 0,
  };
}

/**
 * When an editor asks what to do with its text.
 * `pause` — he has stopped for a moment. `done` — he has finished: the page is covered, or no key for a minute. `again` — he has left the field, or pressed
 * «Повторить». `away` — the app goes to the background. `gone` — the editor goes away: its last chance. At the last three what was refused, or waits for its
 * next try, is tried once more as well.
 */
export type NoteMoment = "pause" | "done" | "again" | "away" | "gone";

/**
 * `keep` — a draft: on the phone, in the queue, and sent to nobody. `release` — the draft that lies there is finished, and goes as it is. `submit` — the
 * text of the field goes. `amend` — it takes the place of the refused one, and nothing is sent while the server's wait runs. `flush` — what
 * waits goes now. `discard` — the text the server has was put back: nothing is left to send. `wait` — it may not go and has nowhere to lie but
 * the field. `none` — the queue has it, or the server.
 */
export type NoteMove = "none" | "wait" | "keep" | "amend" | "submit" | "release" | "flush" | "discard";

/**
 * [MOBILE] What becomes of the text of an editor (102 · 5.7). A question goes when it is finished: after every pause of 650 ms the teacher had a piece of
 * it on his screen. Until then it lies in the queue as a draft, where the other editor of the number finds it and a killed app does not take it
 * along. A note to oneself is saved at every pause, as the site does: nobody else reads it.
 *
 * An editor sends the text of its field only when it was typed there; otherwise what the queue holds counts, which may be newer than what this
 * editor has drawn.
 */
export function nextNoteMove(state: {
  /** The text of the field. */
  draft: string;
  /** It was typed here, and the queue has not got it yet. */
  typed: boolean;
  /** It was written here, whoever has it: an editor does not send what it has only drawn. */
  own: boolean;
  /** What the editor believes the server has … */
  saved: string;
  /** … and what the page says. They differ for a moment after a save, or when it was changed on another device. */
  server: string;
  entry: NoteEntry | null;
  /** The draft that lies there is of this editor: the one that has put it there says when it is finished. */
  keeps: boolean;
  /** The teacher reads it. */
  question: boolean;
  moment: NoteMoment;
  /** The wait of a `429` runs. */
  blocked: boolean;
}): NoteMove {
  const { draft, typed, own, saved, server, entry, keeps, question, moment, blocked } = state;
  const isDone = moment !== "pause" || !question;
  const again = moment === "again" || moment === "away" || moment === "gone";
  const last = moment === "gone";
  const waiting = entry && !entry.refused ? entry : null;

  if (waiting && (!typed || !isNoteDirty(draft, waiting.note))) {
    // Leaving the field of the other editor finishes it too. Another end of that editor does not: its page lies under the one he is writing on.
    if (waiting.held) return isDone && (keeps || typed || moment === "again") && (!blocked || last) ? "release" : "none";
    return again ? "flush" : "none";
  }
  if (!typed && (!again || (!own && !entry))) return "none";
  if (!isNoteDirty(draft, saved) && (!typed || !isNoteDirty(draft, server))) {
    // What was refused is not this text: the field has not drawn it yet.
    if (!entry || (!typed && isNoteDirty(draft, entry.note))) return "none";
    // Of a text that may be on its way the server will have THAT one in a moment: the one it has now is written anew after it.
    if (!entry.unsure && (entry.held || entry.refused)) return "discard";
  }

  if (blocked) {
    if (entry?.refused) return typed && isNoteDirty(draft, entry.note) ? "amend" : "none";
    if (!last) return question && typed ? "keep" : "wait";
  }
  return isDone ? "submit" : "keep";
}

/** The editor's view of one note when news about the server's value arrives. */
export type NoteEditorSnapshot = {
  /** What the editor believes the server has. */
  saved: string;
  /** The text of the field. */
  draft: string;
  /** A write of this editor is in flight or waits in the offline queue: its own result will decide. */
  writing: boolean;
  /** The draft was typed here and is not in the queue yet. */
  typing: boolean;
};

/**
 * The server's note changed under an open editor: a refetch after a stale cached render, a save made on
 * another screen, a queued write delivered in the background. Returns the new `saved` baseline and the
 * new field text, or null when nothing changes.
 *
 * - While a write of this editor is on its way the news is ignored.
 * - A value that equals the baseline (trimmed) is not news — in particular the editor's own save coming
 *   back, which must never rewrite the field (02 S3: "the text field itself is not overwritten").
 * - Otherwise the value becomes the baseline; it replaces the text too, unless the student has typed
 *   something that is not saved yet.
 */
export function adoptServerNote(snapshot: NoteEditorSnapshot, serverNote: string): { saved: string; draft: string } | null {
  if (snapshot.writing) return null;
  if (!isNoteDirty(serverNote, snapshot.saved)) return null;
  const untouched = !snapshot.typing && !isNoteDirty(snapshot.draft, snapshot.saved);
  return { saved: serverNote, draft: untouched ? serverNote : snapshot.draft };
}

/**
 * What the line under the note shows (`NoteFooter`). "draft" — a question that is still being written: it lies on the phone, and the teacher will
 * see it when it is finished. A waiting text is "queued" while the device is offline
 * and "retrying" while it is online (the last try got no answer; the queue tries again by itself) — saying
 * "will save when online" to an online device would be false.
 *
 * `sending` is the queue's own knowledge that a request for the entry is in flight — sent by this editor, by
 * the other editor of the same number or by a flush — so it reads "saving", never "not saved, retrying".
 * Any other waiting entry online waits for its next try: "retrying" (also one that never failed — loaded
 * from a run killed mid-request, held for an expired session, or not reached by a pass that stopped earlier).
 */
export type NoteStatus = "draft" | "saving" | "queued" | "retrying" | "saved" | null;

export function noteStatus(state: { held?: boolean; saving: boolean; queued: boolean; savedFlash: boolean; online?: boolean; sending?: boolean }): NoteStatus {
  // Also while the text before it is on its way: what he is writing now is not being saved.
  if (state.held) return "draft";
  if (state.saving) return "saving";
  if (state.queued) {
    if (!state.online) return "queued";
    return state.sending ? "saving" : "retrying";
  }
  return state.savedFlash ? "saved" : null;
}
