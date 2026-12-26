// What is typed about a call and not logged yet. No React — unit-tested in tests/calls-logic.test.ts.
import type { ParentCallEntry, ParentCallOutcome, ParentCallStudentOverview } from '@/api/types';
import { normalizeMultilineText } from '@/domain/text';
import { localDayKey, type ParentCallDayChoice } from '@/domain/parent-call-state';

/** What a refused «Сохранить» has sent and what the journal held at that moment: perhaps only the answer was lost. */
export type LostSave = { outcome: ParentCallOutcome; comment: string; knownIds: readonly string[] };

export type CallDraft = {
  outcome: ParentCallOutcome;
  day: ParentCallDayChoice;
  /** `YYYY-MM-DD` of «Другая дата»; '' = not picked. */
  customDay: string;
  /** Personal data: never leaves the memory. */
  comment: string;
  /** The day of the device the form was filled on: «Сегодня» of yesterday is yesterday. */
  madeOn: string;
  /** «Сохранить» was pressed and did not get through. */
  lost: LostSave | null;
};

/** By student id. */
export type CallDrafts = Readonly<Record<string, CallDraft>>;
export const NO_CALL_DRAFTS: CallDrafts = {};

/**
 * Where the drafts live: in the query cache, so a sign-out takes them, and NEVER on the disk (06 §1.4: a comment about parents is
 * personal data). The second part of the key is not a string, and `isPersistableQueryKey` writes only the keys of the API layer.
 */
export const CALL_DRAFTS_KEY = ['calls', { drafts: 'memory' }] as const;

export function emptyCallDraft(now: Date = new Date()): CallDraft {
  return { outcome: 'REACHED', day: 'today', customDay: '', comment: '', madeOn: localDayKey(now), lost: null };
}

/** Worth keeping: a comment is typed, or the call was sent and is not in the journal. A choice of a chip alone is nothing. */
export function isCallDraftKept(draft: CallDraft): boolean {
  return draft.comment.trim() !== '' || draft.lost !== null;
}

/**
 * The draft after a change of the form. A refused call whose words were wiped out, or — without words — whose outcome was changed, is
 * called off: or its row would say «звонок не записан» for ever.
 */
export function changedCallDraft(draft: CallDraft, patch: Partial<CallDraft>): CallDraft {
  const next = { ...draft, ...patch };
  const same = next.lost !== null && next.lost.outcome === next.outcome && next.lost.comment === next.comment;
  return same || next.comment.trim() !== '' ? next : { ...next, lost: null };
}

/** The draft as it is opened: one of an earlier day names that day, «Сегодня» would write the call to the wrong one. */
export function openedCallDraft(kept: CallDraft | undefined, now: Date = new Date()): CallDraft {
  if (!kept) return emptyCallDraft(now);
  const today = localDayKey(now);
  if (kept.madeOn === today || kept.day === 'custom') return { ...kept, madeOn: today };
  const [year = 0, month = 1, day = 1] = kept.madeOn.split('-').map(Number);
  return { ...kept, day: 'custom', customDay: localDayKey(new Date(year, month - 1, day - (kept.day === 'yesterday' ? 1 : 0))), madeOn: today };
}

/**
 * The journal holds the call of a refused «Сохранить» all the same: a record of this teacher that was not there, with the same outcome
 * and comment. Words typed after the press are another text: the form keeps them.
 */
export function lostSaveArrived({ lost, outcome, comment: typed }: Pick<CallDraft, 'lost' | 'outcome' | 'comment'>, student: Pick<ParentCallStudentOverview, 'history'>, teacherName: string): boolean {
  if (lost === null || lost.outcome !== outcome || lost.comment !== typed) return false;
  const comment = normalizeMultilineText(lost.comment);
  return student.history.some(
    (entry: ParentCallEntry) =>
      !lost.knownIds.includes(entry.id) && entry.outcome === lost.outcome && (entry.comment ?? '') === comment && entry.teacherName === teacherName,
  );
}
