/**
 * Mock member `lessonCalls` — the lesson video call (docs/spec/95-sync-lesson-call.md §3.2, §3.5; 96 R6). Not `calls` —
 * those are the parent calls (`members/calls.ts`). Session and limit here; access, windows, seats, moderation and the
 * room itself are `ctx.lessonCalls` (`rules/lesson-call.ts`).
 */
import type { LessonCallsApi } from "@/api/client";

import type { MockContext } from "../context";

export function createLessonCalls(ctx: MockContext): LessonCallsApi {
  const { auth, limits, lessonCalls } = ctx;

  return {
    async getCall(lessonId, opts) {
      const user = auth.requireUser();
      ctx.throwIfAborted(opts?.signal);
      limits.enforce("api:lesson-call-state");
      return lessonCalls.page(user, lessonId);
    },

    async issueCallToken(lessonId, { device, takeover = false }) {
      const user = auth.requireUser();
      limits.enforce("api:lesson-call-token");
      return lessonCalls.issuePass(user, lessonId, { device, takeover: takeover === true });
    },

    async moderateCall(lessonId, { userId, action }) {
      const user = auth.requireUser();
      limits.enforce("api:lesson-call-moderate");
      lessonCalls.moderate(user, lessonId, { userId, action });
    },

    async reportCallFailure(lessonId, input) {
      const user = auth.requireUser();
      limits.enforce("api:lesson-call-report");
      lessonCalls.report(user, lessonId, input);
    },
  };
}
