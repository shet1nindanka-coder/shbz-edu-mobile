// [MOBILE] «He has never handed in anything» — one rule for the line about who sets the marks (102 · 9.12, R6), for the plain words on the card of a
// homework (round 8) and for the hints of a new pupil (102 · 1.4).
import type { AiMode } from "./consent";

/** What the rule reads of `GetHomeworksResponse`. */
export type FirstHandInHomeworks = {
  /** false — the server has no table of homeworks: nothing is known of him. */
  available: boolean;
  aiMode: AiMode;
  assignments: readonly {
    /** The newest check in any state: one that failed has shown him how it goes, too. */
    latestCheckStatus: string | null;
    photosReviewed: boolean;
    sentWithoutAi?: boolean;
    photosCount: number;
  }[];
};

/**
 * No homework of his has had a check, none has photos a teacher has looked at, and none has photos that went to the teacher as they were — because
 * the AI is off, or was when he attached them. Photos that lie there while an AI checks are not handed in yet. Checks of a LESSON are not known to
 * the list, and of a homework the answer is true all the same.
 */
export function hasHandedInNothing(response: FirstHandInHomeworks): boolean {
  if (!response.available) {
    return false;
  }

  return response.assignments.every(
    (homework) =>
      homework.latestCheckStatus === null &&
      !homework.photosReviewed &&
      !(homework.photosCount > 0 && (response.aiMode === "off" || homework.sentWithoutAi === true))
  );
}
