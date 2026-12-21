// Mock member `stats` — the platform statistics page of the developer panel (94 R23: one method,
// `getPlatformStatistics`; the four old methods are gone). The page itself is the developer area's
// (93-sync-developer §3.3.1); until it lands the method is a stub that keeps the role rule.
// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import { createTestMock } from "../src/mock/testing";

describe("stats: access", () => {
  it("is developer-only (a teacher and a student get 403 developerRightsRequired)", async () => {
    for (const login of ["teacher@example.com", "ilya@example.com"]) {
      const mock = createTestMock();
      await mock.signIn(login);
      await assert.rejects(mock.api.stats.getPlatformStatistics(), (error: unknown) => error instanceof ApiError && error.status === 403);
    }
  });

  it("has exactly one method", () => {
    const mock = createTestMock();
    assert.deepEqual(Object.keys(mock.api.stats), ["getPlatformStatistics"]);
  });
});

describe("stats.getPlatformStatistics", () => {
  // SYNC-TODO(developer): replace with the page's cases (93-sync-developer §6) once the member is implemented.
  it("rejects 501 notImplemented for a developer while the page is not built", async () => {
    const mock = createTestMock();
    await mock.signIn("dev@example.com");
    await assert.rejects(mock.api.stats.getPlatformStatistics(), (error: unknown) => error instanceof ApiError && error.code === "notImplemented" && error.status === 501);
  });
});
