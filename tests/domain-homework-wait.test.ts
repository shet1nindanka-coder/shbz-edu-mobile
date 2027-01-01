// «сдано, ждёт проверки» — one rule for every screen of a pupil (100-sync-contract.md §3.2): every row of its table.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";

import { homeworkWait, isOverdueForStudent, type HomeworkWaitInput, type HomeworkWaitKnown } from "@/domain/homework-wait";

const NOW = Date.parse("2026-12-28T12:00:00.000Z");
const HOUR = 60 * 60_000;
const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();

const homework = (fields: Partial<HomeworkWaitInput> = {}): HomeworkWaitInput => ({
  completed: false,
  handedIn: false,
  photosCount: 0,
  photosReviewed: false,
  deadlineAt: at(24),
  ...fields
});
/** Two photos sent in time, nobody has looked at them. */
const sent = (fields: Partial<HomeworkWaitInput> = {}) => homework({ handedIn: true, photosCount: 2, ...fields });
const known = (fields: Partial<HomeworkWaitKnown> = {}): HomeworkWaitKnown => ({
  aiChecks: true,
  allLeftToTeacher: false,
  onPhone: false,
  running: false,
  ...fields
});
const teacher = known({ aiChecks: false });
const wait = (input: HomeworkWaitInput, state: HomeworkWaitKnown) => homeworkWait(input, state, NOW)?.deadline ?? null;

test("nothing waits: done, being checked, or a photo that is on the phone alone", () => {
  for (const state of [known(), teacher]) {
    assert.equal(wait(sent({ completed: true }), state), null);
    assert.equal(wait(sent(), { ...state, running: true }), null);
    assert.equal(wait(sent({ deadlineAt: at(-1) }), { ...state, onPhone: true }), null);
    assert.equal(wait(homework(), state), null, "nothing attached");
    // … whatever the AI has left to the teacher before.
    assert.equal(wait(homework(), { ...state, allLeftToTeacher: true, onPhone: true }), null);
  }
});

test("everything that is open was left to the teacher by the AI: the word alone, no deadline", () => {
  for (const deadlineAt of [at(24), at(-24), null]) {
    assert.equal(wait(homework({ deadlineAt }), known({ allLeftToTeacher: true })), "none");
  }
});

test("sent in time, the deadline has passed: the word alone, with the AI and without it", () => {
  assert.equal(wait(sent({ deadlineAt: at(-1) }), known()), "none");
  assert.equal(wait(sent({ deadlineAt: at(-1) }), teacher), "none");
});

test("without the AI the deadline that is ahead stays beside the word: more photos may still go by it", () => {
  assert.equal(wait(sent(), teacher), "muted");
  assert.equal(wait(sent({ deadlineAt: null }), teacher), "muted");
  // With the AI he still has to start the check: «фото не сдано», as before.
  assert.equal(wait(sent(), known()), null);
  assert.equal(wait(sent({ deadlineAt: null }), known()), null);
});

test("sent late without the AI: the word, and that it was late — never a debt (100 R4, CORRECTION of round 9)", () => {
  const late = homework({ photosCount: 1, deadlineAt: at(-30) });

  assert.equal(wait(late, teacher), "late");
  assert.equal(wait(late, known()), null, "with the AI it is not handed in yet");
  assert.equal(wait({ ...late, photosReviewed: true }, teacher), null, "the teacher has seen it: his again");
  assert.equal(wait(homework({ deadlineAt: at(-30) }), teacher), null, "nothing was sent");
});

// Саша, round 9: the photo was up, and the list had not been read again. «сдано, ждёт проверки · после срока» of a homework due on Friday.
test("a photo that came before the deadline is never late, whatever the list read before it says", () => {
  const stale = homework({ photosCount: 1, handedIn: false });

  assert.equal(wait(stale, teacher), "muted");
  assert.equal(wait({ ...stale, deadlineAt: null }, teacher), "muted");
  assert.equal(wait(stale, known()), null, "with the AI on he still has to start the check");
});

test("sent while the AI was not allowed: it stays handed in when the AI is allowed later (100 §3.2, CORRECTION)", () => {
  const withoutAi = { sentWithoutAi: true };

  assert.equal(wait(sent(withoutAi), known()), "muted");
  assert.equal(wait(sent({ ...withoutAi, deadlineAt: null }), known()), "muted");
  assert.equal(wait(sent({ ...withoutAi, deadlineAt: at(-1) }), known()), "none");
  assert.equal(wait(homework({ ...withoutAi, photosCount: 1, deadlineAt: at(-30) }), known()), "late", "sent late");
  // Checked by the teacher, checked by the AI, or with a photo more on the phone it is as ever.
  assert.equal(wait(homework({ ...withoutAi, photosCount: 2, photosReviewed: true }), known()), null);
  assert.equal(wait(sent(withoutAi), known({ running: true })), null);
  assert.equal(wait(sent(withoutAi), known({ onPhone: true })), null);
  assert.equal(wait(sent({ sentWithoutAi: false }), known()), null);
});

test("it is overdue for the pupil only without the word: what the teacher has to look at is no debt of his", () => {
  const overdue = (input: HomeworkWaitInput, state: HomeworkWaitKnown) => isOverdueForStudent(input, homeworkWait(input, state, NOW), NOW);
  const past = { deadlineAt: at(-30) };

  assert.equal(overdue(homework(past), known()), true);
  // Two days late, one photo today: it waits for the teacher (Софья, Кирилл, Лев, round 9) …
  assert.equal(overdue(homework({ ...past, photosCount: 1 }), teacher), false, "sent late");
  // … and once he has looked and a number is red, it is the pupil's again.
  assert.equal(overdue(homework({ ...past, photosCount: 1, photosReviewed: true }), teacher), true, "reviewed, not all solved");
  assert.equal(overdue(sent(past), known()), false);
  assert.equal(overdue(sent(past), teacher), false);
  assert.equal(overdue(homework(past), known({ allLeftToTeacher: true })), false);
  assert.equal(overdue(homework({ ...past, completed: true }), known()), false);
  assert.equal(overdue(homework(), known()), false);
  assert.equal(overdue(homework({ deadlineAt: null }), known()), false);
});
