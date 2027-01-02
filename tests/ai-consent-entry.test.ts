// The question about the AI at the entry of a pupil (docs/spec/101-sync-contract.md §7): every cell of the table of §7.1, what may be in its way (§7.2), and
// the time of the launch picture (R21).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  ENTRY_STILL_MS,
  curtainLeft,
  entryStage,
  isEntryShown,
  isPupilPage,
  mayEntryStand,
  passedEntries,
  type EntryEvent,
  type EntryStage,
} from "../src/components/ai-consent/entry-logic";

const STAGES: readonly EntryStage[] = ["quiet", "waiting", "up", "sending", "failed", "passed"];
const asks = (value: boolean | null): EntryEvent => ({ type: "asks", asks: value });

/** What each stage becomes, in the order of `STAGES`. */
const TABLE: readonly [string, EntryEvent, readonly EntryStage[]][] = [
  ["the server asks him", asks(true), ["waiting", "waiting", "up", "sending", "failed", "passed"]],
  ["somebody has answered, or the AI is off for everybody", asks(false), ["quiet", "quiet", "quiet", "sending", "quiet", "quiet"]],
  ["it is not known any more", asks(null), ["quiet", "quiet", "up", "sending", "failed", "passed"]],
  ["nothing is in the way", { type: "still" }, ["quiet", "up", "up", "sending", "failed", "passed"]],
  ["a button", { type: "pressed" }, ["quiet", "waiting", "sending", "sending", "sending", "passed"]],
  ["recorded", { type: "recorded" }, ["quiet", "waiting", "up", "quiet", "failed", "passed"]],
  ["not recorded", { type: "refused" }, ["quiet", "waiting", "up", "failed", "failed", "passed"]],
  // Before a failure there is no way out but an answer: a close that came in another way changes nothing.
  ["✕", { type: "closed" }, ["quiet", "waiting", "up", "sending", "passed", "passed"]],
];

for (const [name, event, after] of TABLE) {
  test(`at the entry: ${name}`, () => {
    assert.deepEqual(STAGES.map((stage) => entryStage(stage, event)), after);
  });
}

const walk = (...events: EntryEvent[]) => events.reduce<EntryStage>(entryStage, "quiet");

test("his own answer on its way decides; refused, the word of the others is asked of the window again", () => {
  const sending = walk(asks(true), { type: "still" }, { type: "pressed" });
  // A parent has said «no» meanwhile: the answer comes back refused, and the window goes with the next look at the state.
  assert.equal(entryStage(sending, asks(false)), "sending");
  const refused = entryStage(entryStage(sending, asks(false)), { type: "refused" });
  assert.equal(refused, "failed");
  assert.equal(entryStage(refused, asks(false)), "quiet");
});

test("closed after a failure he is not asked again until somebody has answered and the question is a new one", () => {
  const passed = walk(asks(true), { type: "still" }, { type: "pressed" }, { type: "refused" }, { type: "closed" });
  assert.equal(passed, "passed");
  assert.equal(entryStage(entryStage(passed, asks(true)), { type: "still" }), "passed");
  assert.equal(entryStage(entryStage(passed, asks(false)), asks(true)), "waiting");
});

test("the window is drawn while it stands, waits for the server and says that it could not", () => {
  assert.deepEqual(STAGES.filter(isEntryShown), ["up", "sending", "failed"]);
});

test("a page of his and the settings; not the board, its PDF, a call, a file, the documents, the bell, the search", () => {
  const routes: [string[], boolean][] = [
    [["(student)", "student", "(tabs)"], true],
    [["(student)", "student", "homeworks", "[assignmentId]"], true],
    [["settings"], true],
    [["board", "[lessonId]"], false],
    [["board", "[lessonId]", "pdf"], false],
    [["call", "[lessonId]"], false],
    [["file-viewer"], false],
    [["legal", "[slug]"], false],
    [["notifications"], false],
    [["number-search"], false],
    [["login"], false],
    [["demo"], false],
    // The redirect of the start.
    [[], false],
  ];
  for (const [segments, his] of routes) assert.equal(isPupilPage(segments), his, segments.join("/"));
});

test("each thing in the way is enough", () => {
  const free = { launched: true, covered: false, segments: ["(student)"], otherWindow: false };
  assert.equal(mayEntryStand(free), true);
  assert.equal(mayEntryStand({ ...free, launched: false }), false);
  assert.equal(mayEntryStand({ ...free, covered: true }), false);
  assert.equal(mayEntryStand({ ...free, otherWindow: true }), false);
  assert.equal(mayEntryStand({ ...free, segments: ["board", "[lessonId]"] }), false);
});

test("the times of the launch picture are those of the curtain itself", () => {
  const source = readFileSync("src/providers/launch-curtain.tsx", "utf8");
  const of = (name: string) => Number(new RegExp(`const ${name} = (\\d+);`).exec(source)?.[1]);
  const show = of("SHOW_MS");
  const leave = of("LEAVE_MS");
  assert.match(source, /reducedMotion \? LEAVE_MS : SHOW_MS/);
  assert.match(source, /reducedMotion \? LEAVE_MS \/ 2 : LEAVE_MS/);
  assert.equal(curtainLeft(0, false), show + leave);
  assert.equal(curtainLeft(0, true), leave * 1.5);
  // A picture that waited for the session leaves from then on: the pause before the window is longer.
  assert.ok(ENTRY_STILL_MS > leave);

  assert.equal(curtainLeft(1000, false), 460);
  assert.equal(curtainLeft(540, true), 0);
  assert.equal(curtainLeft(60_000, false), 0);
});

test("who has closed the window is one person, until the next sign-in", () => {
  passedEntries.add("usr_kirill");
  assert.equal(passedEntries.has("usr_kirill"), true);
  assert.equal(passedEntries.has("usr_polina"), false);
  passedEntries.delete("usr_kirill");
  assert.equal(passedEntries.has("usr_kirill"), false);
  passedEntries.add("usr_kirill");
  passedEntries.clear();
  assert.equal(passedEntries.has("usr_kirill"), false);
});
