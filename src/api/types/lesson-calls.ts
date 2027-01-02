/**
 * The lesson video call («Видеозвонок занятия», owner 21–22.12.2026): member `lessonCalls` (96 R6). Not `calls` —
 * those are the parent calls.
 * Source: docs/spec/95-sync-lesson-call.md §3.1 (site `lib/lesson-call.ts`, `lib/lesson-call-server.ts`,
 * `app/api/lesson-calls/**`).
 *
 * Role, phase, mode and failure are declared once, by the pure domain port (`src/domain/lesson-call.ts`), and
 * re-exported here so the domain and the wire cannot drift. Media never travels through `ApiClient`: it is the
 * business of the call's engine (`src/services/call`).
 */
import type { LessonCallFailure, LessonCallPhase, LessonCallRole } from "@/domain/lesson-call";

import type { IsoDateTime } from "./primitives";

export type { LessonCallFailure, LessonCallPhase, LessonCallRole, LessonCallsMode } from "@/domain/lesson-call";

/** The call on a lesson DTO (site `LessonCallView`); the DTO field is null when calls are not enabled for the lesson. */
export type LessonCallView = {
  role: LessonCallRole;
  phase: LessonCallPhase;
  /** Of the viewer's role: a leader enters 30 min before the start, a student 5. Null only when unscheduled. */
  opensAt: IsoDateTime | null;
  closesAt: IsoDateTime | null;
};

export type LessonCallParticipant = { id: string; name: string; role: LessonCallRole };

/** `GET /lesson-calls/{lessonId}` — the call page and its 10 s poll. Resolves in every phase. */
export type LessonCallPage = LessonCallView & {
  serverNow: IsoDateTime;
  lessonId: string;
  /** Display title (94 R1). */
  title: string;
  /** False: calls are off, or this lesson's leaders are not among the selected teachers. Everything below is then empty. */
  enabled: boolean;
  /**
   * Who is in the call; [] unless `phase === "open"`. For a student the other STUDENTS have short names, «Артём К.», word for word as on the whiteboard
   * of that lesson; the leaders keep their whole name, and the staff get whole names of everybody (102, call-names).
   */
  people: LessonCallParticipant[];
  /** Device tag of the caller's own connection, null when he is not in the call. */
  myDevice: string | null;
  /** Leader only: students removed from the call and not let back (12 h), oldest first; [] for a student. */
  removed: { id: string; name: string }[];
  /** Student only: a leader removed him; no pass until he is let back. */
  blocked: boolean;
};

/** Short-lived pass into the media room (90 s, for entering only). The engine is the only reader. */
export type LessonCallPass = { url: string; token: string };

/** What a leader may do to a student of the lesson; nobody turns on a foreign camera or microphone. */
export type LessonCallModeration = "mute" | "stopScreen" | "remove" | "allow";

export type LessonCallFailureReport = {
  reason: LessonCallFailure;
  /** Technical name of the error, ≤ 80 chars of `[\w .:-]`; never free text. */
  detail?: string;
  /** [MOBILE] «ШБЗ Школа 1.0.0 · iOS 26.1»: the site reads the User-Agent header, an app has none worth reading. */
  client: string;
};
