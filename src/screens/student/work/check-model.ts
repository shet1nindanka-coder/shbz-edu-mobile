/**
 * The hand-in of a homework and what the check has said about it: which photos a running check has already taken, which one
 * button the page offers, how long the line of a check stands over the numbers (its words are `checkSummary`,
 * `@/domain/check-summary`), and the verdict that stands on the card of its number. No React, no React Native — covered by
 * `tests/student-check-model.test.ts`.
 */
import type { HomeworkNumberStatus, StudentCheckDto, StudentCheckResultDto, StudentHomeworkGalleryDto } from '@/api/types';
import { isMissingIn, type CheckRecord } from '@/domain/check-record';
import { missingNumbers, numbersLine, waitsForVerdict, type CheckSummaryLine, type CheckSummaryTexts } from '@/domain/check-summary';
import { pickFocusNumberId, type FocusNumber } from '@/domain/number-focus';
import { zonedDayNumber, type DisplayZone } from '@/domain/time-zone';

import { isCheckRunning } from './logic';
import type { ShownMark } from './sync-model';

// ───────────────────────────── the batch ─────────────────────────────

/**
 * What a check has taken and what waits for the next hand-in. The server works on a snapshot of the photos made when
 * the check began: a photo of it cannot be taken back, and the ones added later are not in it. A check that is done has used
 * them up — they stand here only until the homework is read again; after a failed one the same photos can be changed and sent
 * once more.
 */
export function splitBatch<T extends { createdAt: string; fileId?: string }>(
  photos: readonly T[],
  check: Pick<StudentCheckDto, 'status' | 'createdAt'> | null,
  snapshot: {
    /** The files the server says the check has (`photoGallery.checked`); null — it has not been read since the check began. */
    files?: ReadonlySet<string> | null;
    /** `limits.maxPhotosPerAssignment`: a check takes no more, the oldest first (100 §5.4: 25 attached without the AI, then it was allowed). */
    limit?: number;
  } = {},
): { sent: T[]; waiting: T[] } {
  if (!check || check.status === 'FAILED') return { sent: [], waiting: [...photos] };
  const startedAt = Date.parse(check.createdAt);
  const { files = null, limit = Infinity } = snapshot;
  const there = photos.filter((photo) => Date.parse(photo.createdAt) <= startedAt);
  const taken = new Set(files ? there.filter((photo) => photo.fileId !== undefined && files.has(photo.fileId)) : there.slice(0, limit));
  return { sent: photos.filter((photo) => taken.has(photo)), waiting: photos.filter((photo) => !taken.has(photo)) };
}

/**
 * «Сдано вовремя» as the server says it (`handedIn`), and what it cannot have said yet: a photo attached on this visit in time. Until the homework is
 * read again the page would turn red at the deadline over a photo that had come before it. `here` — the files of this visit.
 */
export function isSentInTime(
  homework: { handedIn: boolean; photosReviewed: boolean; deadlineAt: string | null },
  waiting: readonly { fileId: string; createdAt: string }[],
  here: Readonly<Record<string, unknown>>,
): boolean {
  if (homework.handedIn || homework.photosReviewed) return homework.handedIn;
  const { deadlineAt } = homework;
  return waiting.some((photo) => photo.fileId in here && (deadlineAt === null || Date.parse(photo.createdAt) <= Date.parse(deadlineAt)));
}

/** From so many on nobody counts the thumbnails (Лев had twenty-five); of a small limit «4 из 5» is said when it is near. */
const COUNTER_FROM = 6;
const NEAR_LIMIT = 0.8;

/** More than the limit — attached without the AI, and it was allowed since — is no fraction: the line of the limit says what a check takes. */
export function photoCounterShown(count: number, max: number): boolean {
  return max > 0 && count >= Math.min(COUNTER_FROM, max * NEAR_LIMIT) && count <= max;
}

/**
 * The photos the teacher has, as they stand on the page: those of the day of the newest one first, the newest at their head — he looks whether
 * the one he has just sent is there —, and the days before them, each with its own. `at` — when the newest of the group went.
 */
export function photosByDay<T extends { createdAt: string }>(photos: readonly T[], zone: DisplayZone): { at: string; photos: T[] }[] {
  const days: { day: number; at: string; photos: T[] }[] = [];
  for (const photo of newestFirst(photos)) {
    const day = zonedDayNumber(photo.createdAt, zone);
    const last = days.at(-1);
    if (last?.day === day) last.photos.push(photo);
    else days.push({ day, at: photo.createdAt, photos: [photo] });
  }
  return days.map(({ at, photos: ofDay }) => ({ at, photos: ofDay }));
}

/** Of one moment the later in the list is the newer: the server gives them in the order they came. */
export function newestFirst<T extends { createdAt: string }>(photos: readonly T[]): T[] {
  return [...photos].reverse().sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
}

/**
 * «Фото 26 декабря», and not «Сдано»: the photos of that day were attached while the AI was on and he never pressed «Сдать»; they have gone to the
 * teacher because it was switched off later, `offSince` (Полина, round 9: «фото не сдано» in the list, a minute later «Сдано 26 декабря»). Switched off on
 * the very day, that was most often his «Без нейросети» at the hand-in itself. Only the last switch is known: of photos handed in when it was off before
 * that the word must be true as well (round 10). null — not known, or nobody is against.
 */
export function wereLeftUnsent(ofDay: readonly { createdAt: string }[], offSince: string | null, zone: DisplayZone): boolean {
  return offSince !== null && ofDay.every(({ createdAt }) => zonedDayNumber(createdAt, zone) < zonedDayNumber(offSince, zone));
}

/**
 * Photos lie here that were handed in after the last check, and not for a check: the teacher has them, whether the AI is allowed again or not. What that
 * check had said is not about them: «Перерешать: 211, 215» stood over the two photos Саша had just sent with both (round 10). `forTeacher` — what is
 * attached is his (`sentWithoutAi`, or nobody else checks). A check that has begun since is the newer word, whatever it has left of them.
 */
export function handedInSince(waiting: readonly { createdAt: string }[], check: Pick<StudentCheckDto, 'createdAt'> | null, forTeacher: boolean): boolean {
  return forTeacher && waiting.some((photo) => check === null || Date.parse(photo.createdAt) > Date.parse(check.createdAt));
}

/**
 * «Учитель проверил решение» and what is left stand over the page: he has looked at everything there is, or at everything there was and what has come since
 * is not handed in yet — with the first new photo the list of what to solve again was gone (Артём, round 10). `reviewedTo` — `useReviewedTo`: nothing
 * newer than that had been seen as the page last said it. A check that has begun since answers in its place.
 */
export function isReviewSaid(page: {
  /** `isReviewedByTeacher`. */
  reviewed: boolean;
  reviewedTo: string | null;
  completed: boolean;
  running: boolean;
  check: Pick<StudentCheckDto, 'createdAt'> | null;
  waiting: readonly { createdAt: string }[];
  /** What is attached is handed in to him. */
  forTeacher: boolean;
}): boolean {
  if (page.completed || page.running) return false;
  if (page.reviewed) return true;
  if (page.reviewedTo === null) return false;
  const seenTo = Date.parse(page.reviewedTo);
  if (page.check !== null && Date.parse(page.check.createdAt) > seenTo) return false;
  return !page.forTeacher || !page.waiting.some((photo) => Date.parse(photo.createdAt) > seenTo);
}

/**
 * One who has come for a check — from the bell, or it has just ended here — is told its result in the place of the teacher's word: of twenty-five photos
 * a check takes ten, and both may be true. But not when the teacher has looked at a photo newer than that check (`reviewedTo`), and not when nothing of
 * it is left to say: «верно» the teacher has taken back left the page without a word, a bare red mark on the card (the review of round 10).
 */
export function checkComesFirst(known: { cameFor: boolean; hasOutcome: boolean; reviewedTo: string | null; check: Pick<StudentCheckDto, 'createdAt'> | null }): boolean {
  if (!known.cameFor || !known.hasOutcome || known.check === null) return false;
  return known.reviewedTo === null || Date.parse(known.reviewedTo) <= Date.parse(known.check.createdAt);
}

/**
 * Without this photo nothing of his work is with the teacher any more: it is the only one he has not looked at. `reviewedTo` — the newest photo there
 * was when the page last said that he had looked at all of them; null — it never has.
 */
export function isLastUnseen(photos: readonly { id: string; createdAt: string }[], photoId: string, known: { reviewed: boolean; reviewedTo: string | null }): boolean {
  if (known.reviewed) return false;
  const seenTo = known.reviewedTo === null ? -Infinity : Date.parse(known.reviewedTo);
  const unseen = photos.filter((photo) => Date.parse(photo.createdAt) > seenTo);
  return unseen.length === 1 && unseen[0].id === photoId;
}

/**
 * The teacher has looked at everything there is. `serverNow` — when the server said so: a photo that has come since is not one of them, and until the
 * homework is read again «Учитель проверил решение» would stand over a photo that has just gone.
 */
export function isReviewedByTeacher(homework: { photosReviewed: boolean }, photos: { attached: readonly { createdAt: string }[]; onPhone: number }, serverNow: string): boolean {
  return homework.photosReviewed && photos.onPhone === 0 && !photos.attached.some((photo) => Date.parse(photo.createdAt) > Date.parse(serverNow));
}

/**
 * The one button of the homework: a check runs → `checking`; photos are attached → `check`; else `photo`. A homework whose every
 * number is solved calls to nothing: without a photo there is no button (null), and a photo that is there may still be handed in
 * (`optional`) — quietly, in its own card, not with the main button of the page.
 *
 * Without the AI (100 §5.6) an attached photo is handed in: only what lies on the phone is still to go, and one more is his own wish (`add`, quiet).
 * Once the teacher has looked at everything there is, the rest is his work again, whoever checks: `photo`. The same two photos had called «Сдать на
 * проверку · 2 фото» with the AI on and «Учитель проверил решение» with it off (Даша, round 9).
 */
export type HandInStep = 'photo' | 'check' | 'optional' | 'checking' | 'add' | null;

export function handInStep(state: {
  running: boolean;
  /** Photos on the page, wherever they lie. */
  attached: number;
  completed: boolean;
  /** Default — true. */
  aiChecks?: boolean;
  /** … of them on the phone alone. Asked without the AI. */
  onPhone?: number;
  /** `photosReviewed`. */
  reviewed?: boolean;
  /** No place is left for one more photo. A check takes the ones that are there off the homework, and then there is. */
  full?: boolean;
}): HandInStep {
  if (state.running) return 'checking';
  const onPhone = (state.onPhone ?? 0) > 0;
  if (state.reviewed && !onPhone && !state.completed && !(state.full && state.aiChecks !== false)) return 'photo';
  if (state.aiChecks === false) {
    if (onPhone) return state.completed ? 'optional' : 'check';
    if (state.completed) return null;
    return state.attached > 0 ? 'add' : 'photo';
  }
  if (state.attached > 0) return state.completed ? 'optional' : 'check';
  return state.completed ? null : 'photo';
}

/** The button says that a photo is being prepared. Without it — nothing calls to be handed in, or it says «Проверяется…» — the plus does. */
export function saysPreparing(step: HandInStep): boolean {
  return step !== null && step !== 'checking';
}

// ───────────────────────────── the end of a check ─────────────────────────────

/**
 * Whether the end of a check has a line over the numbers at all. One that ended because the AI is not allowed any more has none: nothing has failed,
 * the photos are with the teacher (100 R11; it is said once, over the button). Over photos handed in since (`handedInSince`), or looked at by the teacher,
 * an earlier check is not what he waits for: its result is told to one who came for it (`cameFor`: from the bell, or it has just ended here), a failure
 * and «ни одного номера» — never. Without the AI and with nothing new on the page (`nothingSince`) what the last check has found is still the last word
 * about the homework; a failure or an empty result of it calls for a check there is not any more.
 */
export function hasResultLine(check: Pick<StudentCheckDto, 'status' | 'errorCode' | 'results'>, known: { aiChecks: boolean; cameFor: boolean; newer?: boolean; nothingSince?: boolean }): boolean {
  if (isWithoutConsent(check)) return false;
  const found = check.status === 'DONE' && check.results.length > 0;
  if (known.cameFor && found) return true;
  return !known.newer && (known.aiChecks || (known.nothingSince === true && found));
}

/** The AI was switched off, or not allowed any more, while the check waited. */
export function isWithoutConsent(check: Pick<StudentCheckDto, 'status' | 'errorCode'>): boolean {
  return check.status === 'FAILED' && check.errorCode === 'noConsent';
}

/**
 * The poll has said that the check is done, and the homework with its new marks is still on its way: the page goes on saying
 * «Проверяется…». Shown at once, «Верно: 211» stood for a second over a red 211, a photo with its ✕ and «Сдать на проверку»
 * under the thumb. `reading` — the homework is being read; when that read fails, the result is shown over what there is.
 */
export function isSettling(check: Pick<StudentCheckDto, 'status'> | null, sent: number, reading: boolean): boolean {
  return check?.status === 'DONE' && sent > 0 && reading;
}

/**
 * Whether the line of the last check stands over the numbers: at every visit until the student closes it or hands in again. Seen
 * only by one who waited for it, it was looked for in the bell, and one that went by itself was missed. A homework that is done has it
 * on the visit it was done alone: at the next one the page began with «Верно: 120», the last of three numbers handed in one by one, and
 * «Все номера решены» under it is the result (Вера, round 8). A check that broke off while its photos still wait is said every time —
 * nothing else on the page tells that they were not checked — and so is one the student came for from the bell.
 */
export function resultStands(state: {
  /** ✕ on this visit. */
  closedHere: boolean;
  /** ✕ on an earlier one. */
  closedBefore: boolean;
  /** The check has ended on this page. */
  news: boolean;
  cameFor: boolean;
  failedWaiting: boolean;
  completed: boolean;
}): boolean {
  if (state.closedHere) return false;
  if (state.news || state.cameFor || state.failedWaiting) return true;
  return !state.closedBefore && !state.completed;
}

/**
 * The number open under a result the student came for: the first to be solved again; when there is none, the first that is not
 * solved; in a homework that is done, the first the result is about.
 */
export function resultFocusId(numbers: readonly FocusNumber[], results: readonly Pick<StudentCheckResultDto, 'homeworkNumberId' | 'verdict'>[]): string | null {
  const open = new Set(numbers.filter((number) => number.status === 'RED' || number.status === null).map((number) => number.id));
  const redo = results.find((result) => result.verdict === 'INCORRECT' && open.has(result.homeworkNumberId));
  if (redo) return redo.homeworkNumberId;
  const about = open.size === 0 ? results.find((result) => numbers.some((number) => number.id === result.homeworkNumberId)) : undefined;
  return about?.homeworkNumberId ?? pickFocusNumberId(numbers);
}

/**
 * The end of a check is news on a page that was open before it. `seen` — the check the page showed last; the state a page
 * opens with is not news.
 */
export function endedCheckId(seen: string | null, check: Pick<StudentCheckDto, 'id' | 'status'> | null): string | null {
  if (!check || isCheckRunning(check.status) || seen === null) return null;
  return checkSignature(check) === seen ? null : check.id;
}

export function checkSignature(check: Pick<StudentCheckDto, 'id' | 'status'> | null): string {
  return check ? `${check.id}:${isCheckRunning(check.status) ? 'RUNNING' : check.status}` : 'none';
}

// ───────────────────────────── the verdict of a number ─────────────────────────────

export type NumberVerdict = 'correct' | 'correctLater' | 'redo' | 'teacher' | 'teacherRedo';

/**
 * What the card of a number says of its last check. The mark is newer than the verdict whenever the two disagree — the teacher
 * has corrected it, or a lesson has — and then nothing is said: «перерешай» under a solved number would send the student back
 * for nothing. `looked` — the mark has changed since the check left the number to the teacher (`isLookedAt`): his answer is the mark.
 * «Не решено» of his is said in words: the card fell silent the moment he had looked, and nothing told what he wanted (Саша, round 7).
 */
export function numberVerdict(status: HomeworkNumberStatus | null, result: Pick<StudentCheckResultDto, 'verdict'> | undefined, looked = false): NumberVerdict | null {
  if (!result) return null;
  switch (result.verdict) {
    case 'CORRECT':
      return status === 'GREEN' ? 'correct' : status === 'YELLOW' ? 'correctLater' : null;
    case 'INCORRECT':
      return status === 'RED' || status === null ? 'redo' : null;
    default:
      // As the line over the numbers judges it (`checkSummary`): of a number that was red already the card was silent, and the line
      // said «Проверит учитель: 218».
      if (looked) return status === 'RED' ? 'teacherRedo' : null;
      return status === null || status === 'RED' ? 'teacher' : null;
  }
}

/**
 * The unsolved numbers the checks have left to the teacher and he has not looked at, and whether nothing else is left. The newest record
 * knows them all: what an earlier check has left to him goes over into it (`keepCheckRecord`). A homework with nothing of his own in it
 * called to him with a deadline and the mint «Сдать фото» for days (Вера, round 8). Without a record on the phone nothing is known.
 */
export function leftToTeacher(numbers: readonly { homeworkNumberId: string; status: HomeworkNumberStatus | null }[], records: readonly CheckRecord[]): { ids: ReadonlySet<string>; all: boolean } {
  const newest = records.reduce<CheckRecord | null>((found, record) => (found && Date.parse(found.at) >= Date.parse(record.at) ? found : record), null);
  const open = numbers.filter((number) => number.status !== 'GREEN' && number.status !== 'YELLOW');
  const waiting = open.filter(({ homeworkNumberId, status }) => {
    const result = newest?.results.find((entry) => entry.homeworkNumberId === homeworkNumberId);
    return result !== undefined && waitsForVerdict(result, status);
  });
  return { ids: new Set(waiting.map((number) => number.homeworkNumberId)), all: open.length > 0 && waiting.length === open.length };
}

/** The numbers a check of this homework has found wrong, as far as the phone knows: a red at them is of this homework (`shownMarks`). */
export function foundWrong(records: readonly Pick<CheckRecord, 'results'>[]): ReadonlySet<string> {
  return new Set(records.flatMap(({ results }) => results.flatMap((result) => (result.verdict === 'INCORRECT' ? [result.homeworkNumberId] : []))));
}

/** Every number that is left waits for the teacher or has the mistake in its statement: the page calls him to nothing. Nothing left — no. */
export function isNothingHis(
  numbers: readonly { homeworkNumberId: string; status: HomeworkNumberStatus | null }[],
  { broken, withTeacher }: { broken: ReadonlySet<string>; withTeacher: ReadonlySet<string> },
): boolean {
  const open = numbers.filter(({ status }) => status !== 'GREEN' && status !== 'YELLOW');
  return open.length > 0 && open.every(({ homeworkNumberId }) => broken.has(homeworkNumberId) || withTeacher.has(homeworkNumberId));
}

/**
 * What is left for him once the teacher has looked at the photos, in the words of a check: «Перерешать: 211», «Ещё сдать: 161002, 161003». It stood as
 * «Исправишь ошибки — сдай новые фото» also where nothing was red (Даша, round 9). `broken` — the statement itself has the mistake, and there is
 * nothing to solve again; `withTeacher` — he is still to look at it (`leftToTeacher`). The marks are those the page shows (`shownMarks`): of a red that is
 * older than the homework nothing is to be done «again», it is «Ещё сдать» (102 · 2.9).
 */
export function reviewLines(
  numbers: readonly ({ homeworkNumberId: string; number: string } & ShownMark)[],
  texts: Required<Pick<CheckSummaryTexts, 'redo' | 'broken' | 'left' | 'more'>>,
  { broken, withTeacher }: { broken: ReadonlySet<string>; withTeacher: ReadonlySet<string> },
): CheckSummaryLine[] {
  const open = numbers.filter(({ homeworkNumberId, status }) => (status === 'RED' || status === null) && !withTeacher.has(homeworkNumberId));
  const sound = open.filter(({ homeworkNumberId }) => !broken.has(homeworkNumberId));
  const unreadable = numbersLine('muted', open.filter(({ homeworkNumberId }) => broken.has(homeworkNumberId)), texts.broken, texts.more);
  return [
    numbersLine('RED', sound.filter(({ status }) => status === 'RED'), texts.redo, texts.more),
    numbersLine('muted', sound.filter(({ status }) => status === null), texts.left, texts.more),
    // Not his move, so it is not pressed, as in the line of a check.
    unreadable && { ...unreadable, opens: undefined },
  ].filter((line) => line !== null);
}

/** Of a number the last photos had nothing about: `left` — it is not handed in yet, `missing` — the check looked for it in vain. */
export type MissingKind = 'left' | 'missing';

/**
 * What the card of a number says when the last photos had nothing about it, by the rule of the line over the numbers (`missingNumbers`):
 * who hands in one number of three has not sent a bad photo of the other two (Алиса, Вера, round 8). In a large homework that is handed in
 * by parts the line names the number he had chosen himself, and the rest are left as well; which one that was, only the phone that has handed
 * in knows, and when none is known nothing was looked for in vain: «на фото не нашли» stood on a number nobody had touched (Артём, round 9).
 * Photos with no number of the homework in them were in vain for every one of them. Null — nothing of the kind.
 */
export function missingKind(record: CheckRecord | null | undefined, homeworkNumberId: string): MissingKind | null {
  if (!record || !isMissingIn(record, homeworkNumberId)) return null;
  if (record.results.length === 0) return 'missing';
  const { missing, allNamed } = missingNumbers(record.results, record.numbers, record.askedId);
  if (allNamed) return 'left';
  return missing.some((entry) => entry.homeworkNumberId === homeworkNumberId) ? 'missing' : 'left';
}

/** The last verdict of every number of one homework, by number id, kept on the device. */
export type KeptVerdicts = Readonly<Record<string, KeptVerdict>>;
export type KeptVerdict = {
  result: StudentCheckResultDto;
  at: string;
  /** What was wrong before it was solved: the answer he had given and the remark about it. */
  wrong?: WrongBefore;
};
export type WrongBefore = { result: StudentCheckResultDto; at: string };

/**
 * The verdict is of a check before the last one: the last photos had nothing about this number (`isMissingIn`), or they are being
 * checked right now — «Автопроверка: перерешай» read as the answer to a photo that had just been handed in (Даша). `handingIn` —
 * they are on their way, and the server does not know of them yet. A check that broke off has said nothing: the word before it stands.
 */
export function isEarlierVerdict(kept: KeptVerdict | undefined, check: Pick<StudentCheckDto, 'status' | 'createdAt'> | null | undefined, handingIn = false): boolean {
  if (kept === undefined) return false;
  return handingIn || (!!check && check.status !== 'FAILED' && Date.parse(kept.at) < Date.parse(check.createdAt));
}

/**
 * Adds the results of a finished check: the server sends the latest check alone, and handing in № 211 wiped what was said about
 * № 215, still unsolved. The newest per number wins. The same object when there is nothing new. A number that is solved after all
 * keeps what was wrong (`wrong`): with the new «верно» the only words that explained the mistake were gone (Артём, round 7).
 */
export function keepVerdicts(kept: KeptVerdicts | undefined, check: StudentCheckDto | null | undefined): KeptVerdicts {
  const known = kept ?? {};
  if (!check || check.status !== 'DONE') return known;
  const fresh = check.results.filter((result) => {
    const before = known[result.homeworkNumberId];
    return !before || Date.parse(before.at) < Date.parse(check.createdAt);
  });
  if (fresh.length === 0) return known;
  return { ...known, ...Object.fromEntries(fresh.map((result) => [result.homeworkNumberId, entryOf(result, check.createdAt, known[result.homeworkNumberId])])) };
}

/** Wrong once more, the new mistake is the one to read; solved again, or left to the teacher, the last mistake stays known. */
function entryOf(result: StudentCheckResultDto, at: string, before: KeptVerdict | undefined): KeptVerdict {
  if (result.verdict === 'INCORRECT' || !before) return { result, at };
  const wrong = before.result.verdict === 'INCORRECT' ? { result: before.result, at: before.at } : before.wrong;
  return wrong ? { result, at, wrong } : { result, at };
}

/** Every check of the homework that has ended was seen by this phone: the server sends the latest one alone, and a tablet may have had the others. */
export function hasSeenChecks(gallery: Pick<StudentHomeworkGalleryDto, 'checked'>, records: readonly { id: string }[]): boolean {
  const seen = new Set(records.map((record) => record.id));
  return gallery.checked.every((batch) => batch.status !== 'DONE' || seen.has(batch.checkId));
}

/**
 * The mark of a number the last photos had nothing about is older than the homework: no check of it has judged the number, nobody has marked
 * it since (`ofOtherWork` — `isMarkOfOtherWork`), and no lesson. Red under «на фото не нашли» it read as the answer to that photo (Даша,
 * round 7). `spoken` — a lesson has said something of the number; `seenAll` — `hasSeenChecks`.
 */
export function isOlderMark(said: { ofOtherWork: boolean; notFound: boolean; kept: KeptVerdict | undefined; spoken: boolean; seenAll: boolean }): boolean {
  return said.ofOtherWork && said.notFound && said.kept === undefined && !said.spoken && said.seenAll;
}
