// Pure rules of the personal note (docs/spec/02-student-study.md S3 "Note editing behaviour", §4.7). No React.
import { clippedText, storableText } from "@/domain/storable";

/** Client `maxLength`; the server cuts to the same length after trimming. */
export const NOTE_MAX_LENGTH = 240;
/** Typing pause after which the draft is saved. */
export const NOTE_DEBOUNCE_MS = 650;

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
export function isUntouchedNote(note: { text: string; error: unknown; cleared: unknown; status: string | null }): boolean {
  return isBlankNote(note.text) && note.error === null && note.cleared === null && note.status !== "queued" && note.status !== "retrying";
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

/** The editor's view of one note when news about the server's value arrives. */
export type NoteEditorSnapshot = {
  /** What the editor believes the server has. */
  saved: string;
  /** The text of the field. */
  draft: string;
  /** A write of this editor is in flight or waits in the offline queue: its own result will decide. */
  writing: boolean;
  /** A typing pause is still running: the draft is about to be saved. */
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
 * What the line under the note shows (`NoteFooter`). A waiting draft is "queued" while the device is offline
 * and "retrying" while it is online (the last try got no answer; the queue tries again by itself) — saying
 * "will save when online" to an online device would be false.
 *
 * `sending` is the queue's own knowledge that a request for the entry is in flight — sent by this editor, by
 * the other editor of the same number or by a flush — so it reads "saving", never "not saved, retrying".
 * Any other waiting entry online waits for its next try: "retrying" (also one that never failed — loaded
 * from a run killed mid-request, held for an expired session, or not reached by a pass that stopped earlier).
 */
export type NoteStatus = "saving" | "queued" | "retrying" | "saved" | null;

export function noteStatus(state: { saving: boolean; queued: boolean; savedFlash: boolean; online?: boolean; sending?: boolean }): NoteStatus {
  if (state.saving) return "saving";
  if (state.queued) {
    if (!state.online) return "queued";
    return state.sending ? "saving" : "retrying";
  }
  return state.savedFlash ? "saved" : null;
}
