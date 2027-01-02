// The hints of a new pupil (102 · 1.4): who may get them on this phone, and who has put them away here (src/services/preferences). Who is new —
// tests/domain-first-hand-in.test.ts and native-tests/newcomer-hints.test.tsx.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PREFERENCE_KEYS, applyPrefsOwner, createPreferencesStore, type KeyValueStorage } from "@/services/preferences";
import { HINTS_REFUSED_KEPT, parseHintsRefused, withHintsChoice } from "@/services/preferences/hints-refused";

function phone(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: KeyValueStorage = {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => void data.set(key, value),
    removeItem: async (key) => void data.delete(key),
  };
  const store = createPreferencesStore(storage);
  const refused = () => parseHintsRefused(data.get(PREFERENCE_KEYS.hintsRefused));
  const hints = () => data.get(PREFERENCE_KEYS.hints) ?? null;
  return { data, storage, store, refused, hints, signIn: (userId: string) => applyPrefsOwner(storage, userId) };
}

describe("who may get the hints by himself", () => {
  it("nobody has chosen on this phone: they are offered, given, and then it is a stored choice like any other", async () => {
    const { store, hints, refused, signIn } = phone();
    await signIn("timur");
    assert.equal(await store.mayOfferHints("timur"), true);
    assert.equal(await store.giveHints("timur"), true);
    assert.deepEqual([hints(), (await store.load()).hints, refused()], ["on", "on", []]);
    assert.equal(await store.mayOfferHints("timur"), false);
  });

  it("one who has chosen keeps his choice, whichever it is", async () => {
    for (const chosen of ["on", "off"]) {
      const { store, hints } = phone({ [PREFERENCE_KEYS.owner]: "u", [PREFERENCE_KEYS.hints]: chosen });
      assert.deepEqual([await store.mayOfferHints("u"), await store.giveHints("u"), hints()], [false, false, chosen]);
    }
  });

  it("brother and sister on one phone: each gets them after the other, but for the one who has put them away", async () => {
    const { store, hints, refused, signIn } = phone();
    await signIn("vera");
    await store.giveHints("vera");
    await store.setHints("off");
    assert.deepEqual([hints(), refused()], ["off", ["vera"]]);

    // The value goes with its owner, what she has said of it does not.
    assert.equal(await signIn("timur"), true);
    assert.equal(await store.mayOfferHints("timur"), true);
    await store.giveHints("timur");

    await signIn("vera");
    assert.deepEqual([hints(), await store.mayOfferHints("vera"), await store.giveHints("vera"), hints()], [null, false, false, null]);

    // Switched on by hand, she is off the list; the next time she is like anybody.
    await store.setHints("on");
    assert.deepEqual(refused(), []);
    await signIn("timur");
    await signIn("vera");
    assert.equal(await store.mayOfferHints("vera"), true);
  });

  it("the hints of the teacher go first, then the pupil is asked about", async () => {
    const { store, signIn } = phone({ [PREFERENCE_KEYS.owner]: "anna", [PREFERENCE_KEYS.hints]: "on" });
    assert.equal(await store.mayOfferHints("anna"), false);
    await signIn("timur");
    assert.equal(await store.mayOfferHints("timur"), true);
    // Asked for him while somebody else is the owner already: he has signed out meanwhile.
    await signIn("vera");
    assert.equal(await store.giveHints("timur"), false);
  });

  it("the switch pressed while the app was asking wins, before the write and after it", async () => {
    const before = phone();
    await before.signIn("timur");
    assert.equal(await before.store.mayOfferHints("timur"), true);
    await before.store.setHints("off");
    assert.deepEqual([await before.store.giveHints("timur"), before.hints()], [false, "off"]);

    const together = phone();
    await together.signIn("timur");
    await Promise.all([together.store.giveHints("timur"), together.store.setHints("off")]);
    assert.deepEqual([together.hints(), together.refused()], ["off", ["timur"]]);
  });

  it("a storage that cannot be read offers nothing; one that cannot be written gives them for this run", async () => {
    const unreadable: KeyValueStorage = { getItem: async () => Promise.reject(new Error("gone")), setItem: async () => undefined, removeItem: async () => undefined };
    assert.deepEqual([await createPreferencesStore(unreadable).mayOfferHints("u"), await createPreferencesStore(unreadable).giveHints("u")], [false, false]);

    const readOnly: KeyValueStorage = { getItem: async () => null, setItem: async () => Promise.reject(new Error("full")), removeItem: async () => undefined };
    const store = createPreferencesStore(readOnly);
    assert.deepEqual([await store.mayOfferHints("u"), await store.giveHints("u")], [true, true]);
    await store.setHints("off");
  });
});

describe("the list of those who have put them away", () => {
  it("holds the last twenty, each once, the latest last", () => {
    const many = Array.from({ length: HINTS_REFUSED_KEPT }, (_, index) => `u${index}`);
    assert.deepEqual(withHintsChoice(many, "new", "off"), [...many.slice(1), "new"]);
    assert.deepEqual(withHintsChoice(["a", "b"], "a", "off"), ["b", "a"]);
    assert.deepEqual(withHintsChoice(["a", "b"], "a", "on"), ["b"]);
    // Nothing to write.
    assert.equal(withHintsChoice(["a"], "b", "on"), null);
  });

  it("anything malformed is nobody", () => {
    for (const raw of [null, undefined, "", "{", "{}", "null", "5"]) assert.deepEqual(parseHintsRefused(raw), []);
    assert.deepEqual(parseHintsRefused('["a",5,null,"","b"]'), ["a", "b"]);
  });
});
