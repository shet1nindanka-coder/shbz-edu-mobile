/**
 * What a lesson call leaves on the device (docs/spec/95-sync-lesson-call.md §3.4.1, §3.4.3, §3.8.3).
 *
 * - The call the app was closed in. The site keeps it for the browser tab; a phone's OS closes apps by itself, so the
 *   app writes it down and offers «Вернуться в звонок» for twenty minutes.
 * - What was on the last time: camera, microphone, which side of the phone. The next call starts the same way.
 * - The tag of this device, by which the server tells «the same phone came back» from «the call is open on another one».
 *
 * Pure: the storage is injected.
 */
import type { LessonCallRole } from "@/domain/lesson-call";
import type { KeyValueStorage } from "@/services/preferences/preferences-store";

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

/** What the person wants to be on; written on every wish of his, so it outlives a drop and the lesson. */
export type CallPrefs = { camera: boolean; mic: boolean; facing: "user" | "environment" };

export const CALL_PREFS_KEY = "shbz-call-prefs";
export const CALL_DEVICE_KEY = "shbz-call-device";
export const DEFAULT_CALL_PREFS: CallPrefs = { camera: true, mic: true, facing: "user" };

export function parseCallPrefs(raw: string | null): CallPrefs {
  let stored: Partial<Record<keyof CallPrefs, unknown>> | null;
  try {
    stored = JSON.parse(raw ?? "null") as typeof stored;
  } catch {
    return DEFAULT_CALL_PREFS;
  }
  if (typeof stored !== "object" || stored === null) return DEFAULT_CALL_PREFS;
  return { camera: stored.camera !== false, mic: stored.mic !== false, facing: stored.facing === "environment" ? "environment" : "user" };
}

/** The site's `parseClientId`: what the server accepts as a device. */
const DEVICE_TAG = /^[A-Za-z0-9_-]{4,40}$/;

/** 24 random hex digits. Not a secret, so a runtime without `crypto` may fall back to `Math.random`. */
export function newDeviceTag(): string {
  const bytes = new Uint8Array(12);
  const source = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (source?.getRandomValues) source.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export interface CallDeviceStore {
  /** Read at the start of the app; the defaults until then. */
  prefs(): CallPrefs;
  savePrefs(prefs: CallPrefs): void;
  /** One per install (the site: one per browser tab): starting the app again is a reload, not another device. */
  tag(): Promise<string>;
}

export function createCallDeviceStore(storage: KeyValueStorage): CallDeviceStore {
  let prefs = DEFAULT_CALL_PREFS;
  let touched = false;
  void storage.getItem(CALL_PREFS_KEY).then(
    (raw) => {
      if (!touched) prefs = parseCallPrefs(raw);
    },
    () => undefined,
  );
  // One promise: two calls of the first second must not get two tags.
  const tag = storage
    .getItem(CALL_DEVICE_KEY)
    .catch(() => null)
    .then((stored) => {
      if (stored !== null && DEVICE_TAG.test(stored)) return stored;
      const next = newDeviceTag();
      // Not written down: the tag lives until the app is closed.
      void storage.setItem(CALL_DEVICE_KEY, next).catch(() => undefined);
      return next;
    });

  return {
    prefs: () => prefs,
    savePrefs(next) {
      touched = true;
      prefs = next;
      void storage.setItem(CALL_PREFS_KEY, JSON.stringify(next)).catch(() => undefined);
    },
    tag: () => tag,
  };
}
