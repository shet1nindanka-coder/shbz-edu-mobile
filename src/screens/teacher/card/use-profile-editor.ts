import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { failedActionText } from '@/api';
import type { StudentProfilePayload } from '@/providers';
import {
  STUDENT_PROFILE_WRITE,
  discardStudentProfile,
  flushPendingWrites,
  getPendingStudentProfile,
  getPendingWrites,
  saveStudentProfile,
  usePendingStudentProfile,
  usePendingWriteSending,
} from '@/providers';
import { useIsOnline } from '@/services/network';

import { useOnLeave } from '../students/use-on-leave';
import { aiNoteValue, profileFieldState, type ProfileFieldState } from './about-logic';

/** A pause in typing: the draft goes to the queue (as the student's question does). */
export const PROFILE_DEBOUNCE_MS = 650;

/**
 * Whose note or speed has been changed in this run of the app. «Сохраним при подключении» that has come true meanwhile is «Сохранено»
 * on the next visit: without the word she did not know whether the note had gone.
 */
const changedNotes = new Set<string>();
const changedSpeeds = new Set<string>();

export type ProfileField<T> = {
  value: T;
  state: ProfileFieldState | null;
  /** Why the server has refused it. */
  error: string | null;
};

export type ProfileEditor = {
  note: ProfileField<string> & { change: (text: string) => void; flush: () => void };
  speed: ProfileField<number | null> & { change: (speed: number | null) => void };
};

type Loop = {
  /** The newest text of the field. */
  draft: string;
  /** What the server is known to have. */
  saved: string | null;
  debounce: ReturnType<typeof setTimeout> | null;
  /** Of the latest save: only its outcome speaks. */
  seq: number;
  mounted: boolean;
};

/** What of a field waits on the device, refused or not; undefined — nothing. */
const waitingOf = <K extends keyof StudentProfilePayload>(studentId: string, field: K) => getPendingStudentProfile(studentId)?.payload[field];

/**
 * «Заметка» and «Скорость решения» of a student (95 §2.6 item 4). The note is saved while it is being typed — 650 ms after the last letter,
 * when the field, the tab or the card is left, and when the app goes to the background — through the queue of unsent notes
 * (`saveStudentProfile`): it used to go only when the field lost the focus, and an app that was closed over it, or a lost connection,
 * took the text along. Only what the teacher has changed is sent. A draft that waits is what the field opens with.
 */
export function useProfileEditor(studentId: string, server: { speed: number | null; aiNote: string | null }, failedText: string): ProfileEditor {
  const online = useIsOnline();
  const pending = usePendingStudentProfile(studentId);
  const sending = usePendingWriteSending(STUDENT_PROFILE_WRITE, studentId);
  const refusal = pending?.refusal ?? null;

  const [text, setText] = useState(() => waitingOf(studentId, 'aiNote') ?? server.aiNote ?? '');
  const [typed, setTyped] = useState(() => changedNotes.has(studentId) || waitingOf(studentId, 'aiNote') !== undefined);
  /** The field is ahead of the server: from a letter on until its text has been answered or lies in the queue. */
  const [typing, setTyping] = useState(false);
  const [picked, setPicked] = useState(() => changedSpeeds.has(studentId) || waitingOf(studentId, 'speed') !== undefined);
  // The speed that was chosen, until the server's own is that.
  const [chosen, setChosen] = useState<number | null | undefined>(() => waitingOf(studentId, 'speed'));
  const [errors, setErrors] = useState<{ note: string | null; speed: string | null }>({ note: null, speed: null });

  const loop = useRef<Loop>({ draft: text, saved: server.aiNote, debounce: null, seq: 0, mounted: true });
  const saveFailed = useRef(failedText);
  useEffect(() => {
    saveFailed.current = failedText;
  }, [failedText]);

  /** Hands the draft of the note to the queue; nothing, when it waits there or is saved already. */
  const send = useCallback(async () => {
    const state = loop.current;
    if (state.debounce) clearTimeout(state.debounce);
    state.debounce = null;
    // Not when another letter has come meanwhile.
    const caughtUp = () => {
      if (state.mounted && state.debounce === null) setTyping(false);
    };
    const value = aiNoteValue(state.draft);
    const entry = getPendingStudentProfile(studentId);
    const waits = entry?.payload.aiNote;
    if (waits !== undefined && waits === value) {
      // The last try may have met a passing failure: now rather than at the queue's next try.
      if (!entry?.refusal) flushPendingWrites();
      caughtUp();
      return;
    }
    // Of a draft that is on its way the server will have THAT text in a moment: the one it has now is saved anew after it, or an erased
    // note was back for every teacher and for the AI.
    const leaving = getPendingWrites().isSending(STUDENT_PROFILE_WRITE, studentId) && waits !== undefined;
    if (!leaving && value === aiNoteValue(state.saved ?? '')) {
      // The saved text was put back over what waited.
      if (waits !== undefined) {
        const speed = entry?.payload.speed;
        await discardStudentProfile(studentId);
        if (speed !== undefined) void saveStudentProfile(studentId, { speed });
      }
      caughtUp();
      return;
    }
    state.seq += 1;
    const token = state.seq;
    const outcome = await saveStudentProfile(studentId, { aiNote: value });
    if (token !== state.seq) return;
    caughtUp();
    if (outcome.status === 'sent') state.saved = outcome.result.aiNote;
    else if (outcome.status === 'rejected' && state.mounted) setErrors((current) => ({ ...current, note: failedActionText(outcome.error, saveFailed.current) }));
  }, [studentId]);

  const flush = useCallback(() => void send(), [send]);

  // The page is going away: what the pause still holds goes now.
  useEffect(() => {
    const state = loop.current;
    state.mounted = true;
    return () => {
      state.mounted = false;
      void send();
    };
  }, [send]);
  useOnLeave(flush);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') flush();
    });
    return () => subscription.remove();
  }, [flush]);

  // The note of the server is news: a colleague's text, or the draft that has been delivered. It takes the field unless something else
  // is typed there — also a text that has just been put back to what the page had shown — or a draft of this field is on its way.
  const [seen, setSeen] = useState(server.aiNote);
  if (server.aiNote !== seen) {
    setSeen(server.aiNote);
    if (!typing && pending?.payload.aiNote === undefined && aiNoteValue(text) === aiNoteValue(seen ?? '')) setText(server.aiNote ?? '');
  }
  const serverNote = server.aiNote;
  useEffect(() => {
    const state = loop.current;
    state.saved = serverNote;
  }, [serverNote]);

  const waitingNote = pending?.payload.aiNote;
  const waitingSpeed = pending?.payload.speed;
  // The queue is read from the disk a moment after the start: what waits there is newer than the page.
  if (!typed && waitingNote !== undefined) {
    setTyped(true);
    setText(waitingNote ?? '');
  }
  if (!picked && waitingSpeed !== undefined) {
    setPicked(true);
    setChosen(waitingSpeed);
  }
  useEffect(() => {
    loop.current.draft = text;
  }, [text]);
  const refused = refusal ? (refusal.message ?? failedText) : null;
  const noteError = errors.note ?? (waitingNote !== undefined && waitingNote === aiNoteValue(text) ? refused : null);
  const speedError = errors.speed ?? (waitingNote === undefined && waitingSpeed !== undefined ? refused : null);
  const speed = chosen === undefined ? server.speed : chosen;

  return {
    note: {
      value: text,
      error: noteError,
      state: profileFieldState({
        touched: typed,
        refused: noteError !== null,
        waiting: waitingNote !== undefined && waitingNote === aiNoteValue(text),
        settled: aiNoteValue(text) === aiNoteValue(server.aiNote ?? ''),
        sending,
        online,
      }),
      change: (next) => {
        const state = loop.current;
        state.draft = next;
        setText(next);
        setTyped(true);
        setTyping(true);
        changedNotes.add(studentId);
        setErrors((current) => (current.note === null ? current : { ...current, note: null }));
        if (state.debounce) clearTimeout(state.debounce);
        state.debounce = setTimeout(flush, PROFILE_DEBOUNCE_MS);
      },
      flush,
    },
    speed: {
      value: speed,
      error: speedError,
      state: profileFieldState({ touched: picked, refused: speedError !== null, waiting: waitingSpeed !== undefined && waitingSpeed === speed, settled: speed === server.speed, sending, online }),
      change: (next) => {
        setChosen(next);
        setPicked(true);
        changedSpeeds.add(studentId);
        setErrors((current) => (current.speed === null ? current : { ...current, speed: null }));
        void saveStudentProfile(studentId, { speed: next }).then((outcome) => {
          if (!loop.current.mounted) return;
          if (outcome.status === 'sent') setChosen(undefined);
          else if (outcome.status === 'rejected') setErrors((current) => ({ ...current, speed: failedActionText(outcome.error, saveFailed.current) }));
        });
      },
    },
  };
}
