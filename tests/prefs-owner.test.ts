// Interface preferences belong to a user (docs/spec/93-sync-shell.md §3.8): a port of the site's
// tests/interface-prefs.test.ts over the app's async storage.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";

import {
  PREFERENCE_KEYS,
  PREFS_OWNER_RESET_KEYS,
  PREFS_OWNER_STORAGE_KEY,
  applyPrefsOwner,
  resolvePrefsOwnerAction,
  type KeyValueStorage,
} from "@/services/preferences";

function memoryStorage(initial: Record<string, string>): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
}

test("resolvePrefsOwnerAction: свои настройки остаются, чужие сбрасываются, без владельца — забираются", () => {
  assert.equal(resolvePrefsOwnerAction("u1", "u1"), "keep");
  assert.equal(resolvePrefsOwnerAction("u1", "u2"), "reset");
  assert.equal(resolvePrefsOwnerAction(null, "u2"), "claim");
  assert.equal(resolvePrefsOwnerAction("", "u2"), "claim");
});

test("the owner key is the site's, and a change of owner clears the theme and the hints only", () => {
  assert.equal(PREFS_OWNER_STORAGE_KEY, "shbz-prefs-owner");
  assert.deepEqual([...PREFS_OWNER_RESET_KEYS], [PREFERENCE_KEYS.themeMode, PREFERENCE_KEYS.hints]);
});

test("applyPrefsOwner: вход другого пользователя стирает тему и подсказки, язык и настройки телефона остаются", async () => {
  const storage = memoryStorage({
    [PREFS_OWNER_STORAGE_KEY]: "teacher",
    [PREFERENCE_KEYS.themeMode]: "dark",
    [PREFERENCE_KEYS.hints]: "on",
    [PREFERENCE_KEYS.locale]: "en",
    [PREFERENCE_KEYS.device]: '{"biometricLock":true}',
  });

  assert.equal(await applyPrefsOwner(storage, "student"), true);
  assert.equal(storage.data.get(PREFERENCE_KEYS.themeMode), undefined);
  assert.equal(storage.data.get(PREFERENCE_KEYS.hints), undefined);
  assert.equal(storage.data.get(PREFERENCE_KEYS.locale), "en");
  assert.equal(storage.data.get(PREFERENCE_KEYS.device), '{"biometricLock":true}');
  assert.equal(storage.data.get(PREFS_OWNER_STORAGE_KEY), "student");
});

test("applyPrefsOwner: тот же пользователь и первый владелец настройки не теряют", async () => {
  const same = memoryStorage({ [PREFS_OWNER_STORAGE_KEY]: "u1", [PREFERENCE_KEYS.themeMode]: "dark" });
  assert.equal(await applyPrefsOwner(same, "u1"), false);
  assert.equal(same.data.get(PREFERENCE_KEYS.themeMode), "dark");

  const unowned = memoryStorage({ [PREFERENCE_KEYS.themeMode]: "dark" });
  assert.equal(await applyPrefsOwner(unowned, "u1"), false);
  assert.equal(unowned.data.get(PREFERENCE_KEYS.themeMode), "dark");
  assert.equal(unowned.data.get(PREFS_OWNER_STORAGE_KEY), "u1");
});

test("applyPrefsOwner: an unreadable storage changes nothing, a failed write never rejects", async () => {
  const unreadable: KeyValueStorage = {
    getItem: async () => {
      throw new Error("storage is gone");
    },
    setItem: async () => assert.fail("must not write without knowing the owner"),
    removeItem: async () => assert.fail("must not remove without knowing the owner"),
  };
  assert.equal(await applyPrefsOwner(unreadable, "u1"), false);

  const readOnly: KeyValueStorage = {
    getItem: async (key) => (key === PREFS_OWNER_STORAGE_KEY ? "u1" : null),
    setItem: async () => {
      throw new Error("read-only");
    },
    removeItem: async () => {
      throw new Error("read-only");
    },
  };
  // Another user's settings: the defaults apply for this run even though the storage kept the old values.
  assert.equal(await applyPrefsOwner(readOnly, "u2"), true);
});
