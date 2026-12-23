// What a lesson call leaves on the device (docs/spec/95-sync-lesson-call.md §3.4.3): what was on the last time and the
// device tag. The call to come back to: tests/call-session.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CALL_DEVICE_KEY, CALL_PREFS_KEY, DEFAULT_CALL_PREFS, createCallDeviceStore, newDeviceTag, parseCallPrefs } from "../src/services/call/call-storage";

const settle = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

function disk(rows: Record<string, string> = {}) {
  const values = new Map(Object.entries(rows));
  return {
    values,
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => void values.set(key, value),
    removeItem: async (key: string) => void values.delete(key),
  };
}

describe("what was on the last time", () => {
  it("everything is on at first, the front camera; rubbish is the defaults", () => {
    for (const raw of [null, "", "{", "null", "[]", "7", "{}"]) assert.deepEqual(parseCallPrefs(raw), DEFAULT_CALL_PREFS, String(raw));
    assert.deepEqual(parseCallPrefs(JSON.stringify({ camera: false, mic: "no", facing: "environment" })), { camera: false, mic: true, facing: "environment" });
    assert.equal(parseCallPrefs(JSON.stringify({ facing: "sideways" })).facing, "user");
  });

  it("is read at the start of the app and written on every wish", async () => {
    const storage = disk({ [CALL_PREFS_KEY]: JSON.stringify({ camera: false, mic: true, facing: "environment" }) });
    const store = createCallDeviceStore(storage);
    await settle();
    assert.deepEqual(store.prefs(), { camera: false, mic: true, facing: "environment" });
    store.savePrefs({ camera: true, mic: false, facing: "user" });
    assert.deepEqual(store.prefs(), { camera: true, mic: false, facing: "user" });
    assert.deepEqual(JSON.parse(storage.values.get(CALL_PREFS_KEY) ?? ""), store.prefs());
  });

  it("a wish that came before the read wins; without the storage the call works", async () => {
    const store = createCallDeviceStore(disk({ [CALL_PREFS_KEY]: JSON.stringify({ camera: false }) }));
    store.savePrefs({ ...DEFAULT_CALL_PREFS, mic: false });
    await settle();
    assert.deepEqual(store.prefs(), { ...DEFAULT_CALL_PREFS, mic: false });

    const broken = createCallDeviceStore({ getItem: () => Promise.reject(new Error("no")), setItem: () => Promise.reject(new Error("no")), removeItem: async () => undefined });
    broken.savePrefs(DEFAULT_CALL_PREFS);
    assert.match(await broken.tag(), /^[0-9a-f]{24}$/);
  });
});

describe("the device tag", () => {
  it("is one per install", async () => {
    const storage = disk();
    const store = createCallDeviceStore(storage);
    const [first, second] = await Promise.all([store.tag(), store.tag()]);
    assert.equal(first, second);
    assert.match(first, /^[0-9a-f]{24}$/);
    assert.equal(storage.values.get(CALL_DEVICE_KEY), first);
    assert.equal(await createCallDeviceStore(storage).tag(), first);
    assert.notEqual(newDeviceTag(), newDeviceTag());
  });

  it("one the server would refuse is replaced", async () => {
    const tag = await createCallDeviceStore(disk({ [CALL_DEVICE_KEY]: "a b" })).tag();
    assert.match(tag, /^[0-9a-f]{24}$/);
  });
});
