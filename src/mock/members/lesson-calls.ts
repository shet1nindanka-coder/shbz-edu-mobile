/**
 * Mock member `lessonCalls` — the lesson video call (docs/spec/95-sync-lesson-call.md §3.2, §3.5; 96 R6). Not `calls` —
 * those are the parent calls (`members/calls.ts`).
 *
 * SYNC-TODO(lesson-call): the four methods over `ctx.lessonCalls` (`rules/lesson-call.ts`, wired by 96 WP-4): access and
 * windows, passes, moderation, the failure journal. Until then they answer `501 notImplemented`.
 */
import type { LessonCallsApi } from "@/api/client";

import type { MockContext } from "../context";

export function createLessonCalls(ctx: MockContext): LessonCallsApi {
  const { auth, errors } = ctx;

  return {
    async getCall(_lessonId, opts) {
      auth.requireUser();
      ctx.throwIfAborted(opts?.signal);
      throw errors.notImplemented("lessonCalls.getCall");
    },

    async issueCallToken() {
      auth.requireUser();
      throw errors.notImplemented("lessonCalls.issueCallToken");
    },

    async moderateCall() {
      auth.requireUser();
      throw errors.notImplemented("lessonCalls.moderateCall");
    },

    async reportCallFailure() {
      auth.requireUser();
      throw errors.notImplemented("lessonCalls.reportCallFailure");
    },
  };
}
