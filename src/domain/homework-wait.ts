// [MOBILE] When a homework «сдано, ждёт проверки» as a whole, and what may stand beside the word (100 R1, R2, §3). One pure function for
// every list, page, calendar and bell of a pupil: the site asks `showsHandedIn` in each of its places by itself.
import { showsHandedIn } from "./homework-attention";

export type HomeworkWaitInput = {
  /** Every number is solved: nothing waits, whatever photos lie there. */
  completed: boolean;
  /** `awaitsTeacherCheck`, computed by the server: sent in time, not looked at. */
  handedIn: boolean;
  /** Photos attached right now. */
  photosCount: number;
  /** A teacher has marked a number after the last of them. */
  photosReviewed: boolean;
  /**
   * All of them were attached while somebody was against the AI (`HomeworkSummaryDto.sentWithoutAi`): they were handed in to the teacher and he has
   * them, though the AI has been allowed since. Not known — no.
   */
  sentWithoutAi?: boolean;
  deadlineAt: string | null;
  /**
   * How many numbers it has, and how many of them are green or yellow: whether the sheets can hold what is open (`isPartSent`). Every answer with
   * photos has both. Not known — nothing is said of a part.
   */
  totalNumbers?: number;
  solvedCount?: number;
};

export type HomeworkWaitKnown = {
  /** `aiMode !== "off"`: an AI checks what is attached when he starts it («ask» counts, too). */
  aiChecks: boolean;
  /** Every number he has not solved was left to the teacher by the AI itself (`leftToTeacher(...).all`, round 8). */
  allLeftToTeacher: boolean;
  /** A photo of it is on this phone alone: it is not handed in, whatever the server has. */
  onPhone: boolean;
  /** A check of it is running. */
  running: boolean;
};

/**
 * What may stand beside «сдано, ждёт проверки»: nothing, the deadline that is ahead (muted), or — `late` — that the photos came after the
 * deadline and nobody has looked at them yet: «после срока» (`dict.student.photos.gallery.late`), muted, never red and never «просрочено».
 */
export type HomeworkWait = { deadline: "none" | "muted" | "late" };

/** 102 · 9.13: as many numbers a sheet of a notebook holds at most. Generous on purpose: a homework of ten on one photo is «сдано», as ever. */
export const NUMBERS_ON_A_SHEET = 10;

/**
 * 102 · 9.13: more numbers are open than the photos can hold, so only a part of it has been sent — one photo of a homework of forty read «сдано, ждёт
 * проверки», and the other thirty had no deadline any more. Photos somebody has looked at count, too: an answer has one figure for all of them.
 *
 * It is the PUPIL's rule alone. The staff, the statistics and the report ask `isHandedIn`: there the photo waits for the teacher, whatever is missing.
 */
export function isPartSent(homework: Pick<HomeworkWaitInput, "photosCount" | "totalNumbers" | "solvedCount">): boolean {
  if (homework.totalNumbers === undefined || homework.solvedCount === undefined) {
    return false;
  }

  return homework.photosCount > 0 && homework.totalNumbers - homework.solvedCount > NUMBERS_ON_A_SHEET * homework.photosCount;
}

/**
 * null — nothing of it waits as a whole. The first that applies (100 §3.2):
 *
 * - completed, a check runs, or a photo is on the phone alone → null;
 * - all that is open was left to the teacher by the AI → the word alone: there the numbers are known, no sheet is counted;
 * - only a part of it is sent (`isPartSent`, 102 · 9.13) → null: the rest is his, with its deadline, red when it has passed (`isPartWithTeacher`);
 * - handed in, and the deadline has passed → the word alone: he was in time, nothing of it is red;
 * - handed in without the AI, the deadline ahead or none → the word and the deadline, muted: more photos may still go by it;
 * - sent late without the AI → the word, and that it was late (R4). CORRECTION (test people, round 9): beside the word stood a red
 *   «просрочено 1 день», which asks for what has been done. Both facts stay, the red goes;
 * - else null. With the AI on and the deadline ahead attached photos are «фото не сдано»: he still has to start the check.
 *
 * «Without the AI» is also what was sent while it was not allowed, whatever is allowed now (`sentWithoutAi`): he had read «сдано, ждёт проверки», the
 * teacher has the photos, and nobody has taken them back. The AI may still look at them, when he asks it to.
 *
 * A homework with the word is overdue in no count of the pupil: nothing of it is his to do until the teacher has looked. The staff ask `handedIn` alone.
 */
export function homeworkWait(homework: HomeworkWaitInput, known: HomeworkWaitKnown, now: number = Date.now()): HomeworkWait | null {
  if (homework.completed || known.running || known.onPhone) {
    return null;
  }

  if (known.allLeftToTeacher) {
    return { deadline: "none" };
  }

  if (isPartSent(homework)) {
    return null;
  }

  const aiChecks = known.aiChecks && homework.sentWithoutAi !== true;
  const deadline = homework.deadlineAt === null ? Number.NaN : Date.parse(homework.deadlineAt);
  const passed = deadline < now;

  if (showsHandedIn(homework, aiChecks, now)) {
    return { deadline: passed ? "none" : "muted" };
  }

  // Not `handedIn` with photos nobody has looked at: every one of them came after the deadline. While it is ahead they are in time, whatever a list
  // read before the hand-in says: «после срока» stood for a second over a homework sent a week too early (Саша, round 9).
  return !aiChecks && homework.photosCount > 0 && !homework.photosReviewed && !homework.handedIn ? { deadline: passed ? "late" : "muted" } : null;
}

/**
 * «1 фото у учителя» (102 · 9.13): photos of a large homework are with the teacher, and he has more to send. It stands where `homeworkWait` is null and
 * would have said «сдано» of a smaller one: handed in without the AI, nobody has looked at it yet, and no photo lies on the phone alone — that one is
 * said first. With the AI on a part is «фото не сдано», as all of it is: he still has to start the check.
 */
export function isPartWithTeacher(homework: HomeworkWaitInput, known: HomeworkWaitKnown): boolean {
  if (homework.completed || known.running || known.onPhone || known.allLeftToTeacher || homework.photosReviewed) {
    return false;
  }

  return isPartSent(homework) && (!known.aiChecks || homework.sentWithoutAi === true);
}

/**
 * It counts as overdue for the pupil: its deadline has passed, it is not done, and it does not wait for the teacher as a whole — sent late or in time.
 * Of a homework of which a part is sent the rest is his debt (102 · 9.13).
 */
export function isOverdueForStudent(
  homework: Pick<HomeworkWaitInput, "completed" | "deadlineAt">,
  wait: HomeworkWait | null,
  now: number = Date.now()
): boolean {
  if (homework.completed || homework.deadlineAt === null || !(Date.parse(homework.deadlineAt) < now)) {
    return false;
  }

  return wait === null;
}
