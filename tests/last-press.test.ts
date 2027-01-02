// The last press on a mark (docs/spec/101-sync-contract.md §10.1): one request of a number at a time, the last press wins, a refusal goes back to what the
// server has taken last.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { createLastPress } from "@/domain/last-press";

type Mark = { value: "GREEN" | "YELLOW" | "RED" | null; seen: string };
const mark = (value: Mark["value"], seen = "photo-1"): Mark => ({ value, seen });
const same = (left: Mark, right: Mark) => left.value === right.value && left.seen === right.seen;

/** A server whose answers are given by hand. */
function server() {
  const sent: { value: Mark; answer: (error?: Error) => void }[] = [];
  const send = (value: Mark) =>
    new Promise<string>((resolve, reject) => {
      sent.push({ value, answer: (error) => (error ? reject(error) : resolve(`saved ${value.value}`)) });
    });
  const settle = () => new Promise<void>((resolve) => setImmediate(resolve));
  return { sent, send, settle };
}

test("«с ошибками», then «решено» before the answer: both go, one after the other, and the second stays", async () => {
  const press = createLastPress(same);
  const { sent, send, settle } = server();
  const taken: Mark[] = [];

  assert.equal(press.press("n1", mark("YELLOW")), true);
  const done = press.run("n1", { send, taken: (value) => taken.push(value) });
  assert.equal(press.press("n1", mark("GREEN")), false);
  assert.deepEqual([...press.presses()], [["n1", mark("GREEN")]], "what is shown: the last one");
  assert.equal(sent.length, 1);

  sent[0].answer();
  await settle();
  assert.deepEqual(sent.map(({ value }) => value.value), ["YELLOW", "GREEN"]);
  sent[1].answer();

  assert.equal(await done, "saved GREEN");
  assert.deepEqual(taken.map(({ value }) => value), ["YELLOW", "GREEN"]);
  assert.equal(press.presses().size, 0);
});

test("three presses: only the last of those that waited is sent; a second number does not wait for the first", async () => {
  const press = createLastPress(same);
  const { sent, send, settle } = server();

  press.press("n1", mark("RED"));
  const first = press.run("n1", { send });
  press.press("n1", mark("YELLOW"));
  press.press("n1", mark(null));
  assert.equal(press.press("n2", mark("GREEN")), true);
  const other = press.run("n2", { send });
  assert.deepEqual(sent.map(({ value }) => value.value), ["RED", "GREEN"]);

  sent[1].answer();
  assert.equal(await other, "saved GREEN");
  sent[0].answer();
  await settle();
  // Taken off: `null` is a press like any other.
  assert.equal(sent[2].value.value, null);
  sent[2].answer();
  await first;
  assert.equal(sent.length, 3);
});

test("there and back: what has just been saved is not sent again — unless the teacher has seen more meanwhile", async () => {
  const press = createLastPress(same);
  const { sent, send, settle } = server();

  press.press("n1", mark("GREEN"));
  const quiet = press.run("n1", { send });
  press.press("n1", mark("RED"));
  press.press("n1", mark("GREEN"));
  sent[0].answer();
  assert.equal(await quiet, "saved GREEN");
  assert.equal(sent.length, 1);

  press.press("n1", mark("GREEN"));
  const again = press.run("n1", { send });
  press.press("n1", mark("GREEN", "photo-2"));
  sent[1].answer();
  await settle();
  assert.deepEqual(sent[2].value, mark("GREEN", "photo-2"));
  sent[2].answer();
  await again;
});

test("the first is refused: nothing more is sent, and the press that waited is the one that is kept", async () => {
  const press = createLastPress(same);
  const { sent, send } = server();
  const refusal = new Error("network");
  const taken: Mark[] = [];
  const kept: Mark[] = [];

  press.press("n1", mark("YELLOW"));
  const done = press.run("n1", { send, taken: (value) => taken.push(value), refused: (last) => kept.push(last) });
  press.press("n1", mark("GREEN", "photo-2"));
  sent[0].answer(refusal);

  await assert.rejects(done, (error) => error === refusal);
  assert.deepEqual([sent.length, taken, kept], [1, [], [mark("GREEN", "photo-2")]]);
  // … and the number is free again: «Повторить» goes the same way.
  assert.equal(press.press("n1", mark("GREEN", "photo-2")), true);
});

test("the second is refused: the number goes back to the first, which the server has taken", async () => {
  const press = createLastPress(same);
  const { sent, send, settle } = server();
  let shown: Mark | null = null;
  const kept: Mark[] = [];

  press.press("n1", mark("YELLOW"));
  const done = press.run("n1", { send, taken: (value) => (shown = value), refused: (last) => kept.push(last) });
  press.press("n1", mark("GREEN"));
  sent[0].answer();
  await settle();
  sent[1].answer(new Error("500"));

  await assert.rejects(done);
  assert.deepEqual([shown, kept], [mark("YELLOW"), [mark("GREEN")]]);
  assert.equal(press.presses().has("n1"), false);
});

test("what the server has taken stays with the time it was written, also under a press that is on its way and one that is refused; the refusal says why", async () => {
  const press = createLastPress(same);
  const { sent, send, settle } = server();
  const refusal = new Error("429");
  const why: unknown[] = [];
  let clock = 100;
  const steps = { send, savedAt: () => (clock += 1), refused: (_last: Mark, error: unknown) => why.push(error) };
  let told = 0;
  press.subscribe(() => (told += 1));

  press.press("n1", mark("YELLOW"));
  const first = press.run("n1", steps);
  sent[0].answer();
  await first;
  const before = press.saved();
  assert.deepEqual([[...before], told], [[["n1", { value: mark("YELLOW"), at: 101 }]], 2]);

  press.press("n1", mark("GREEN"));
  const second = press.run("n1", steps);
  press.press("n1", mark("RED"));
  assert.equal(press.saved(), before, "the same map until something is saved");
  sent[1].answer();
  await settle();
  sent[2].answer(refusal);
  await assert.rejects(second);
  assert.deepEqual([...press.saved()], [["n1", { value: mark("GREEN"), at: 102 }]]);
  assert.deepEqual(why, [refusal]);
});

test("signed out meanwhile: the press that waits is not sent in the name of the next one, and a refusal is nobody's", async () => {
  let session = 1;
  const press = createLastPress(same, () => session);
  const { sent, send } = server();
  const kept: Mark[] = [];
  const refused = (last: Mark) => kept.push(last);

  press.press("n1", mark("YELLOW"));
  const done = press.run("n1", { send, refused });
  press.press("n1", mark("GREEN"));
  session = 2;
  sent[0].answer();
  assert.equal(await done, "saved YELLOW");
  assert.equal(sent.length, 1);

  press.press("n2", mark("RED"));
  const lost = press.run("n2", { send, refused });
  session = 3;
  sent[1].answer(new Error("unauthorized"));
  await assert.rejects(lost);
  assert.deepEqual(kept, []);
});

test("a loop without a press is a mistake of the caller", async () => {
  await assert.rejects(createLastPress(same).run("n1", { send: async () => "" }));
});
