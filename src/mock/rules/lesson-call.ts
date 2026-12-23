/**
 * The lesson video calls on the mock store — `ctx.lessonCalls` (docs/spec/95-sync-lesson-call.md §3.5; 96 R6, R9, R10).
 * Not `calls` — those are the parent calls.
 *
 * This file and `lesson-call-script.ts` are owned by the lesson-call area (96 §6). It is the port of the site's server side of
 * a call: `lib/lesson-call-server.ts` (access, passes, moderation, the sweep) over the clock-driven demo room.
 *
 * SYNC-TODO(lesson-call): so far a neutral implementation — calls are enabled for no lesson (`view` → null, so no DTO offers
 * the button), nobody is in a room, and the hooks other members already call (`close`, `sync`, `removeUser`) do nothing.
 */
import type { Lesson, LessonCallFailureReport, LessonCallModeration, LessonCallPage, LessonCallPass, LessonCallPhase, LessonCallRole, LessonCallView } from "@/api/types";
import type { DemoCallBackend } from "@/domain/lesson-call-demo";

import type { MockCallEvent } from "../controls";
import type { MockUser } from "../store/schema";
import type { MockAudit } from "./audit";
import type { MockCore } from "./core";
import type { MockJobs } from "./jobs";
import type { MockQueries } from "./queries";

/** The caller's place in the call of a lesson (the site's `LessonCallAccess`). */
export type MockCallAccess = {
  lesson: Lesson;
  role: LessonCallRole;
  phase: LessonCallPhase;
  /** The switch of the panel, the lesson's leaders and the video server (`controls.videoServer !== "off"`). */
  enabled: boolean;
};

export interface MockLessonCalls extends DemoCallBackend {
  /** Access + switch + phase; null = 404. */
  access(user: MockUser, lessonId: string): MockCallAccess | null;
  /** `call` of the lesson DTOs: null when calls are not enabled for the lesson. */
  view(user: MockUser, lesson: Lesson): LessonCallView | null;
  page(user: MockUser, lessonId: string): LessonCallPage;
  issuePass(user: MockUser, lessonId: string, input: { device: string; takeover: boolean }): LessonCallPass;
  moderate(user: MockUser, lessonId: string, input: { userId: string; action: LessonCallModeration }): void;
  report(user: MockUser, lessonId: string, input: LessonCallFailureReport): void;
  /** The lesson is over or gone: everybody is disconnected, the seats are forgotten (`finishLesson`, a deleted lesson). */
  close(lessonId: string): void;
  /**
   * Checks the room of one lesson (all of them without an id): the lesson has another time, people left it or lost
   * their sign-in, the switch was turned. After `scheduleLesson`, at `closesAt` and by the `callSweep` job.
   */
  sync(lessonId?: string): void;
  /** Ends the person's place in any call: a password change or reset, a deleted account. */
  removeUser(userId: string): void;
  /** For the tile of the developer's panel. */
  running(): { calls: number; people: number };
  /**
   * [MOBILE addition to 95 §3.5] An event of the Demo data screen (`MockControlActions.callEvent`) for the call of the
   * signed-in user; false when he is not in one.
   */
  emulate(event: MockCallEvent): boolean;
  /** Ends every room and timer (client disposal, dataset replaced). */
  dispose(): void;
}

export type MockLessonCallDeps = {
  q: MockQueries;
  audit: MockAudit;
  jobs: MockJobs;
  /** False while the device is offline: `connect` rejects, an open connection drops within a second. */
  isOnline: () => boolean;
  /** The display title of a lesson (`ctx.titles.lesson`, 94 R1). */
  title: (lesson: Lesson) => string;
  /** The signed-in user of the device — whose call the Demo data screen drives. */
  currentUser: () => MockUser | null;
  /** A pass marks a student present at the lesson (`ctx.lessons.notePresence`, 96 R12); never the scripted people. */
  notePresence: (userId: string, lessonId: string) => void;
};

export function createLessonCallRooms(core: MockCore, _deps: MockLessonCallDeps): MockLessonCalls {
  const { store, errors } = core;

  return {
    access: () => null,
    view: () => null,
    page() {
      throw errors.notImplemented("lessonCalls.getCall");
    },
    issuePass() {
      throw errors.notImplemented("lessonCalls.issueCallToken");
    },
    moderate() {
      throw errors.notImplemented("lessonCalls.moderateCall");
    },
    report() {
      throw errors.notImplemented("lessonCalls.reportCallFailure");
    },
    close: () => undefined,
    sync: () => undefined,
    removeUser: () => undefined,
    running: () => ({ calls: 0, people: 0 }),
    emulate: () => false,
    dispose: () => undefined,
    async connect() {
      throw errors.notImplemented("lessonCalls.connect");
    },
    deviceOverride: () => ({ ...store.controls.callDevices }),
  };
}
