// What a lesson call leaves on the device (docs/spec/95-sync-lesson-call.md §3.4.3; 102 · 3.8): what was on the last
// time, of each person, and the device tag. The call to come back to: tests/call-session.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CALL_DEVICE_KEY, CALL_PREFS_KEY, createCallDeviceStore, defaultCallPrefs, newDeviceTag, parseCallPrefs, type CallPrefs } from "../src/services/call/call-storage";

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

const ON: CallPrefs = { camera: true, mic: true, facing: "user" };
const OFF: CallPrefs = { camera: false, mic: false, facing: "user" };
const written = (storage: ReturnType<typeof disk>) => JSON.parse(storage.values.get(CALL_PREFS_KEY) ?? "null") as unknown;

describe("what was on the last time", () => {
  it("at first a leader comes in seen and heard, a pupil with both off; rubbish is the same as nothing", async () => {
    assert.deepEqual([defaultCallPrefs("leader"), defaultCallPrefs("student")], [ON, OFF]);
    for (const raw of [null, "", "{", "null", "[]", "7", "{}", '{"usr_artem":true}', '{"usr_artem":[]}']) {
      const store = createCallDeviceStore(disk(raw === null ? {} : { [CALL_PREFS_KEY]: raw }));
      await settle();
      assert.deepEqual([store.prefs("usr_artem", "student"), store.prefs("usr_artem", "leader")], [OFF, ON], String(raw));
    }
  });

  it("a field that is not understood is left to the role", () => {
    const people = parseCallPrefs(JSON.stringify({ usr_artem: { camera: true, mic: "no", facing: "sideways" }, usr_anna: { mic: false, facing: "environment" } }));
    assert.deepEqual([...people], [["usr_artem", { camera: true }], ["usr_anna", { mic: false, facing: "environment" }]]);
  });

  it("is read at the start of the app and written on every wish; whoever pressed nothing comes in as he did", async () => {
    const storage = disk({ [CALL_PREFS_KEY]: JSON.stringify({ usr_artem: { camera: true, mic: false, facing: "environment" } }) });
    const store = createCallDeviceStore(storage);
    await settle();
    assert.deepEqual(store.prefs("usr_artem", "student"), { camera: true, mic: false, facing: "environment" });
    store.savePrefs("usr_artem", ON);
    await settle();
    assert.deepEqual(store.prefs("usr_artem", "student"), ON);
    assert.deepEqual(written(storage), { usr_artem: ON });
    // After a restart it is the same.
    const again = createCallDeviceStore(storage);
    await settle();
    assert.deepEqual(again.prefs("usr_artem", "student"), ON);
  });

  it("two pupils of one phone, and a teacher who signs in on it: each has his own start", async () => {
    const storage = disk();
    const store = createCallDeviceStore(storage);
    store.savePrefs("usr_artem", ON);
    store.savePrefs("usr_anna", { ...ON, camera: false });
    await settle();
    assert.deepEqual(store.prefs("usr_polina", "student"), OFF);
    assert.deepEqual(store.prefs("usr_igor", "leader"), ON);
    assert.deepEqual(written(storage), { usr_artem: ON, usr_anna: { ...ON, camera: false } });
  });

  it("the record of the whole phone, as it was before, is nobody's: ignored and overwritten", async () => {
    const storage = disk({ [CALL_PREFS_KEY]: JSON.stringify({ camera: true, mic: true, facing: "environment" }) });
    const store = createCallDeviceStore(storage);
    await settle();
    assert.deepEqual(store.prefs("usr_artem", "student"), OFF);
    store.savePrefs("usr_artem", { ...OFF, mic: true });
    await settle();
    assert.deepEqual(written(storage), { usr_artem: { ...OFF, mic: true } });
  });

  it("of nobody nothing is remembered", async () => {
    const storage = disk();
    const store = createCallDeviceStore(storage);
    store.savePrefs(null, ON);
    await settle();
    assert.deepEqual([store.prefs(null, "student"), store.prefs(null, "leader"), written(storage)], [OFF, ON, null]);
  });

  it("a wish that came before the read wins, and the others of the phone keep theirs; without the storage the call works", async () => {
    const storage = disk({ [CALL_PREFS_KEY]: JSON.stringify({ usr_artem: OFF, usr_polina: { ...OFF, camera: true } }) });
    const store = createCallDeviceStore(storage);
    store.savePrefs("usr_artem", { ...OFF, mic: true });
    await settle();
    assert.deepEqual(store.prefs("usr_artem", "student"), { ...OFF, mic: true });
    assert.deepEqual(store.prefs("usr_polina", "student"), { ...OFF, camera: true });
    assert.deepEqual(written(storage), { usr_artem: { ...OFF, mic: true }, usr_polina: { ...OFF, camera: true } });

    const broken = createCallDeviceStore({ getItem: () => Promise.reject(new Error("no")), setItem: () => Promise.reject(new Error("no")), removeItem: async () => undefined });
    broken.savePrefs("usr_artem", ON);
    await settle();
    assert.deepEqual(broken.prefs("usr_artem", "student"), ON);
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
