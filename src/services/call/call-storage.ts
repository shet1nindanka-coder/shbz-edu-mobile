/**
 * What a lesson call leaves on the device (docs/spec/95-sync-lesson-call.md §3.4.1, §3.8.3): the call the app was
 * closed in. The site keeps it for the browser tab; a phone's OS closes apps by itself, so the app writes it down and
 * offers «Вернуться в звонок» for twenty minutes.
 *
 * Pure: the storage is injected. The lesson-call area adds the preferences of the devices (`shbz-call-prefs`) and the
 * device tag (`shbz-call-device`) here.
 */
import type { LessonCallRole } from "@/domain/lesson-call";

/** The lesson whose call it is: what the window, the chip and the engine need to know about it. */
export type CallLesson = { lessonId: string; title: string; role: LessonCallRole };

export const RESUMABLE_CALL_KEY = "shbz-call";
/** A call older than this is not offered any more (the site's `RESUME_WINDOW_MS`). */
export const CALL_RESUME_WINDOW_MS = 20 * 60_000;

/** `at` — the last moment the call was known to go on. The user id: another person of the phone never sees the lesson. */
export type StoredCall = CallLesson & { userId: string; at: number };

const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

/** The stored call of `userId`, null when there is none, it is someone else's, too old or unreadable. */
export function resumableCall(raw: string | null, userId: string, now: number): StoredCall | null {
  if (!raw) return null;
  let stored: Partial<Record<keyof StoredCall, unknown>> | null;
  try {
    stored = JSON.parse(raw) as typeof stored;
  } catch {
    return null;
  }
  if (typeof stored !== "object" || stored === null) return null;
  const { lessonId, title, role, at } = stored;
  if (stored.userId !== userId || !isText(lessonId) || typeof title !== "string") return null;
  if (role !== "leader" && role !== "student") return null;
  if (typeof at !== "number" || !(now - at < CALL_RESUME_WINDOW_MS)) return null;
  return { lessonId, title, role, userId, at };
}
