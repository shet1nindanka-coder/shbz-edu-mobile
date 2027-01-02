import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isApiError, isRateLimited } from '@/api';
import { useScreenFocused } from '@/navigation';
import {
  STUDENT_NOTE_WRITE,
  discardStudentNote,
  flushPendingWrites,
  getPendingStudentNote,
  keepStudentNote,
  releaseStudentNote,
  saveStudentNote,
  usePendingStudentNote,
  usePendingWriteSending,
} from '@/providers';
import { isOnline, useIsOnline } from '@/services/network';

import { createNoteLoop, type NoteLoopPorts } from './note-loop';
import { isSavedNote, noteEntryOf, noteStatus, type NoteStatus } from './note-model';

export type NoteEditorError = {
  /** Localised text to show (the server's, or the fallback). */
  message: string;
  /** The refusal named a wait (`rateLimited`): see `NoteEditor.waitSeconds`. */
  rateLimited: boolean;
};

export type NoteEditor = {
  text: string;
  onChangeText: (value: string) => void;
  /** The field has lost the focus: he has finished. What was refused, or waits in the queue, is sent again now. */
  flush: () => void;
  /** Send the current draft again after a refusal. */
  retry: () => void;
  /** Still being written / «Сохраняем…» / waiting for a connection / waiting for a re-try while online / «Сохранено» / nothing. */
  status: NoteStatus;
  error: NoteEditorError | null;
  /**
   * Seconds until a save may be sent again after `429` (0 when nothing waits). It is the very clock that
   * blocks sending — a duration, so a device clock set back does not lengthen it — so «Повторить» is shown
   * exactly when it can send.
   */
  waitSeconds: number;
  /** The server reported that notes are switched off (`notesEnabled: false` in a save response). */
  disabledByServer: boolean;
  /**
   * The text that has just been wiped out and, by that, deleted; null — nothing to bring back. Until the next keystroke or the end of
   * the visit: «Сохранено» under an empty field was all that was left of a question erased by mistake.
   */
  cleared: string | null;
  /** Puts that text back into the field and saves it. */
  restore: () => void;
};

function portsOf(homeworkNumberId: string): NoteLoopPorts {
  return {
    entry: () => noteEntryOf(getPendingStudentNote(homeworkNumberId)),
    keep: (note, options) => keepStudentNote(homeworkNumberId, note, options),
    submit: (note) => saveStudentNote(homeworkNumberId, note),
    release: () => releaseStudentNote(homeworkNumberId),
    discard: () => discardStudentNote(homeworkNumberId),
    flush: flushPendingWrites,
    isOnline,
    isInFront: () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive',
    refusal: (error) => ({
      message: isApiError(error) && error.message ? error.message : null,
      retryAfterSeconds: isRateLimited(error) && isApiError(error) ? error.retryAfterSeconds : undefined,
    }),
  };
}

/**
 * The personal note of one problem (02 S3 "Note editing behaviour", §4.7; 102 · 5.7). A question to the teacher is a draft for as long as he
 * writes: a pause of 650 ms puts it into the queue of unsent writes as `held` — on the disk, sent to nobody —, and it goes when he has finished:
 * the field loses the focus, the page is covered or left, the app goes to the background, or no key was pressed for a minute. The teacher used to
 * have a piece of it on his screen after every pause. iOS `inactive` is no end, a banner or the control centre; the draft is kept then. Killed in
 * the middle, the draft goes by itself at the next start. A note to oneself (`question: false`) is saved at every pause, as on the site.
 * «Сохранено» stays until the next keystroke (site `role="status"`, 93-sync-student §2.6): a state, not a flash that a slow reader misses. A later
 * visit finds it too, over a text the server has.
 *
 * Differences from the site, all from 02 Q12 (offline) and the app's error contract:
 * - saves go through the pending-writes queue, so a draft typed without a connection is kept and sent later;
 * - every draft is handed to the queue at the pause, a finished one and one that is not, never held back inside the editor: the queue keeps one
 *   entry per number, sends one request at a time and always the NEWEST entry, so the last text typed — in this editor or in the other
 *   editor of the same number (the homework card and the number screen are mounted together) — is the one that lands. A draft parked in
 *   one editor and submitted later would land after a newer text typed in the other one;
 * - outcomes of this editor's older submits are ignored: only the latest submit's outcome speaks;
 * - after `429 rateLimited` nothing is sent until `retryAfterSeconds` has passed (never auto-retried); what is typed meanwhile lies in the queue.
 *
 * `serverNote` is followed, not only read at mount: the screen may first render a cached detail that is
 * older than a save which finished after the previous visit (the flush on leaving), or the note may have
 * been saved from the homework screen or delivered by the offline queue meanwhile. See `adoptServerNote` in note-model.ts.
 *
 * The queue entry of the number is the single source of truth of "what waits to be saved" (states in
 * `src/services/query/pending-writes.ts`): the field follows an entry written by the other editor after
 * this editor's last text (unless the student is typing here), and a draft the server refused in the
 * background stays in the queue with its refusal, which this editor shows like the refusal of its own save.
 *
 * All of that is `createNoteLoop`; here it gets its events and is drawn. Mount it with `key={homeworkNumberId}`: the loop belongs to one number.
 */
export function useNoteEditor(
  homeworkNumberId: string,
  serverNote: string,
  fallbackError: string,
  { question = true }: { /** The teacher reads it. Not known yet counts as yes: a piece of a question is not to be taken back. */ question?: boolean } = {},
): NoteEditor {
  const online = useIsOnline();
  const focused = useScreenFocused();
  const entry = usePendingStudentNote(homeworkNumberId);
  const entrySending = usePendingWriteSending(STUDENT_NOTE_WRITE, homeworkNumberId);
  const refusal = entry?.refusal ?? null;
  /** A text lies in the queue that the server has not answered: what it says meanwhile is older. */
  const waiting = entry !== null && refusal === null;

  const [loop] = useState(() => createNoteLoop(portsOf(homeworkNumberId), { serverNote, entry: noteEntryOf(entry), question }));
  const [view, setView] = useState(loop.view);

  // The screen is going away: what the editor still holds goes.
  useEffect(() => loop.mount(setView), [loop]);
  useEffect(() => loop.setQuestion(question), [loop, question]);
  useEffect(() => loop.followEntry(noteEntryOf(entry)), [loop, entry]);
  useEffect(() => loop.followServer(serverNote, waiting), [loop, serverNote, waiting]);

  // A page that is pushed over this one does not always take the focus of the field.
  const wasFocused = useRef(focused);
  useEffect(() => {
    if (wasFocused.current && !focused) void loop.handOver('done');
    wasFocused.current = focused;
  }, [loop, focused]);

  // The app goes to the background right after the last word: the typing pause would never end there (95-sync-student §2.7; the site saves when its
  // page is hidden).
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void loop.handOver(state === 'background' || !question ? 'away' : 'pause');
    });
    return () => subscription.remove();
  }, [loop, question]);

  // The shown seconds follow the clock of the wait once a second while it runs (timers stop in the background;
  // the first tick after the return subtracts the whole time away, a clock set back adds nothing).
  const blocked = view.waitSeconds > 0;
  useEffect(() => {
    if (!blocked) return;
    const timer = setInterval(loop.tick, 1000);
    return () => clearInterval(timer);
  }, [loop, blocked]);

  const flush = useCallback(() => void loop.handOver('again'), [loop]);
  const { cleared } = view;
  const restore = () => {
    if (cleared === null) return;
    loop.type(cleared);
    flush();
  };

  // A refusal kept in the queue (this editor's or one met in the background) is shown like the editor's own;
  // its wait is the editor's own clock (`waitSeconds`).
  const shown =
    view.error ?? (refusal && refusal.at !== view.hiddenRefusalAt && !view.saving ? { message: refusal.message, rateLimited: refusal.retryAt !== null } : null);

  // What the server has is saved, also on a later visit: only a text it has not got yet leaves the line without the word.
  const atRest = view.saved || (isSavedNote(view.text, serverNote) && !shown);

  return {
    text: view.text,
    onChangeText: loop.type,
    flush,
    retry: flush,
    // An entry whose request is in flight (here, in the other editor or in a flush) is «Сохраняем…».
    status: noteStatus({ held: entry?.held === true, saving: view.saving, queued: waiting && !view.saving, savedFlash: atRest, online, sending: entrySending }),
    error: shown && { message: shown.message ?? fallbackError, rateLimited: shown.rateLimited },
    waitSeconds: view.waitSeconds,
    disabledByServer: view.disabledByServer,
    cleared,
    restore,
  };
}
