// When the question about the AI stands over the page a pupil has come in on, and what each event makes of it (docs/spec/101-sync-contract.md §7). Pure;
// `AiConsentEntry` gives it the facts and draws the window.

/**
 * - `quiet` — he is not to be asked, or nobody knows yet;
 * - `waiting` — he is, but something is still in the way (`mayEntryStand`), or it has been out of the way for less than `ENTRY_STILL_MS`;
 * - `up` — the window stands. Latched: a lock, a turn, another page under it do not take it down. Nothing but an answer closes it;
 * - `sending` — he has answered, the server has not;
 * - `failed` — the answer could not be recorded: now the window can be closed as well, it must not lock him out;
 * - `passed` — he has closed it. Nothing until the next start or sign-in; where he hands a solution in he is asked (`useAiConsent`).
 */
export type EntryStage = 'quiet' | 'waiting' | 'up' | 'sending' | 'failed' | 'passed';

export type EntryEvent =
  /** What `asksAtEntry` of the server says now; null — it has not been read. */
  | { type: 'asks'; asks: boolean | null }
  /** Nothing has been in the way for `ENTRY_STILL_MS`. */
  | { type: 'still' }
  | { type: 'pressed' }
  | { type: 'recorded' }
  | { type: 'refused' }
  /** ✕, the tap beside, the drag, the back button of Android. */
  | { type: 'closed' };

export function entryStage(stage: EntryStage, event: EntryEvent): EntryStage {
  switch (event.type) {
    case 'asks':
      if (event.asks === true) return stage === 'quiet' ? 'waiting' : stage;
      // His own answer is on its way, and it decides: refused, the next «asks» is asked of a failed window.
      if (event.asks === false) return stage === 'sending' ? stage : 'quiet';
      return stage === 'waiting' ? 'quiet' : stage;
    case 'still':
      return stage === 'waiting' ? 'up' : stage;
    case 'pressed':
      return stage === 'up' || stage === 'failed' ? 'sending' : stage;
    case 'recorded':
      return stage === 'sending' ? 'quiet' : stage;
    case 'refused':
      return stage === 'sending' ? 'failed' : stage;
    case 'closed':
      return stage === 'failed' ? 'passed' : stage;
  }
}

export const isEntryShown = (stage: EntryStage): boolean => stage === 'up' || stage === 'sending' || stage === 'failed';

/** How long nothing may be in the way before the window comes: a sheet that closes for the next one, a page on its way to another. */
export const ENTRY_STILL_MS = 400;

/**
 * When the launch picture has left, counted from the start of the bundle: the times of `src/providers/launch-curtain.tsx` (`SHOW_MS + LEAVE_MS`; with
 * reduced motion `LEAVE_MS × 1.5`), which tells nobody that it has gone. A change there is a change here. A picture that waited longer, for the session,
 * begins to leave as the first screen is ready (`useLaunchReady`), and `ENTRY_STILL_MS` is longer than it takes.
 */
const CURTAIN_MS = 1460;
const CURTAIN_REDUCED_MS = 540;

/** How long the launch picture still stands, `sinceStart` ms after the bundle has begun. */
export function curtainLeft(sinceStart: number, reducedMotion: boolean): number {
  return Math.max(0, (reducedMotion ? CURTAIN_REDUCED_MS : CURTAIN_MS) - sinceStart);
}

/**
 * Whether the front route is a page of his: the tree of the pupil or the settings. Not the whiteboard, its PDF, a call, a file, the legal documents (101 R19):
 * the site's layout does not reach the board either, and there is a pen or a camera in his hand. Not the bell and the number search: windows of their own.
 */
export function isPupilPage(segments: readonly string[]): boolean {
  return segments[0] === '(student)' || segments[0] === 'settings';
}

/** What may be in the way of a window that comes without a press. */
export type EntryScene = {
  /** The launch picture has left. */
  launched: boolean;
  /** The cover of the biometric lock, or the one of an app that is not in front. */
  covered: boolean;
  segments: readonly string[];
  /** A sheet, a dialog, the viewer is open, or a picker of the system: iOS refuses one modal over another, and ours would never be seen. */
  otherWindow: boolean;
};

export function mayEntryStand({ launched, covered, segments, otherWindow }: EntryScene): boolean {
  return launched && !covered && !otherWindow && isPupilPage(segments);
}

const passed = new Set<string>();

/**
 * Who has closed the window after his answer could not be recorded, by user id. Memory only: the next start of the app asks him, and so does his next
 * sign-in (`clear`) or a question that is a new one (`delete`: meanwhile somebody had answered).
 */
export const passedEntries = {
  has: (userId: string): boolean => passed.has(userId),
  add: (userId: string): void => void passed.add(userId),
  delete: (userId: string): void => void passed.delete(userId),
  clear: (): void => passed.clear(),
};
