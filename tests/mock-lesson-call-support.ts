// Shared by the tests of the lesson call's mock (docs/spec/95-sync-lesson-call.md §3.5): the people, a pass and a
// connection of a user, and what his engine hears.
import assert from "node:assert/strict";

import { ApiError, type AnyApiErrorCode } from "../src/api/errors";
import type { DemoCallConnection, DemoCallEvent } from "../src/domain/lesson-call-demo";
import { CALL_ROOM_TIMINGS } from "../src/mock/rules/lesson-call";
import { createTestMock, type TestMock } from "../src/mock/testing";

/** Started 25 minutes before the seed, 90 minutes long: Анна leads, Игорь co-leads, Артём and Полина are in the class, Кирилл has not come. */
export const LIVE = "les_live";
/** Анна and Даша, starts 10 minutes after the seed. */
export const SOON = "les_dasha_soon";

export const LOGIN = {
  anna: "teacher@example.com",
  igor: "teacher2@example.com",
  olga: "teacher3@example.com",
  dev: "dev@example.com",
  artem: "artem@example.com",
  polina: "polina@example.com",
  kirill: "kirill@example.com",
  dasha: "dasha@example.com",
  maria: "maria@example.com",
} as const;

export const settle = async () => {
  for (let index = 0; index < 20; index += 1) await Promise.resolve();
};

export async function rejectsWith(promise: Promise<unknown>, code: AnyApiErrorCode, status?: number): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, `expected an ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    if (status !== undefined) assert.equal(error.status, status);
    return error;
  }
  assert.fail(`expected ${code}`);
}

export function userOf(mock: TestMock, id: string) {
  const user = mock.store.users.get(id);
  assert.ok(user, id);
  return user;
}

export type Joined = { connection: DemoCallConnection; events: DemoCallEvent[]; ends(): string[] };

/** A pass and the room behind it, for any user (one device of the app holds one person; a test may bring more). */
export async function enter(mock: TestMock, userId: string, lessonId: string = LIVE, { device = `dev_${userId}`, takeover = false } = {}): Promise<Joined> {
  const pass = mock.ctx.lessonCalls.issuePass(userOf(mock, userId), lessonId, { device, takeover });
  const entering = mock.ctx.lessonCalls.connect(lessonId, pass);
  mock.clock.advance(CALL_ROOM_TIMINGS.mediaConnectMs);
  const connection = await entering;
  const events: DemoCallEvent[] = [];
  connection.subscribe((event) => events.push(event));
  return { connection, events, ends: () => events.flatMap((event) => (event.type === "disconnected" ? [event.reason] : [])) };
}

export const names = (people: readonly { name: string }[]) => people.map((person) => person.name);

/** The people on the button of the lesson, as this user sees them. */
export async function inside(mock: TestMock, login: string, lessonId: string = LIVE): Promise<string[]> {
  mock.signOut();
  await mock.signIn(login);
  return names((await mock.api.lessonCalls.getCall(lessonId)).people);
}

export const callMock = createTestMock;

/** The same with Кирилл in the class: nobody of the lesson is missing in its call. */
export function wholeClass(): TestMock {
  const mock = createTestMock();
  const row = mock.store.participants.by("lessonId", LIVE).find((entry) => entry.studentId === "usr_kirill");
  assert.ok(row);
  mock.store.participants.update(row.id, { attendance: "PRESENT" });
  return mock;
}
