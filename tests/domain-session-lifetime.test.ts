// Ported from the site (tests/session-lifetime.test.ts): the extension cases. The cookie cases and the parsing of the
// server's SESSION_TTL_DAYS are the site's only (95-sync-shell §2.1).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { isSessionExtensionDue, SESSION_TTL_DAYS, sessionExpiry } from "@/domain/session-lifetime";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 22, 12);
test("вход продлевается в базе раз в сутки, на 30 дней от захода", () => {
  assert.equal(SESSION_TTL_DAYS, 30);
  assert.equal(sessionExpiry(NOW).getTime(), NOW + 30 * DAY);
  // Только что вошёл или уже продлили сегодня — в базу не пишем.
  assert.equal(isSessionExtensionDue(sessionExpiry(NOW), NOW), false);
  assert.equal(isSessionExtensionDue(sessionExpiry(NOW), NOW + DAY - 1), false);
  assert.equal(isSessionExtensionDue(sessionExpiry(NOW), NOW + DAY + 1), true);
});

test("короткий срок тоже продлевается: через половину, а не после того, как вход кончился", () => {
  const expiresAt = sessionExpiry(NOW, 1);

  assert.equal(isSessionExtensionDue(expiresAt, NOW + 11 * HOUR, 1), false);
  assert.equal(isSessionExtensionDue(expiresAt, NOW + 13 * HOUR, 1), true);
});
