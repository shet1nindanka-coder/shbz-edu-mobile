// The password the app proposes: «beho6245» (102 · 8.1).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import test from "node:test";

import { isPasswordFromName, validatePasswordStrength } from "@/domain/password-policy";
import { shortPassword } from "@/domain/short-password";

const CONSONANTS = "bdfghkmnprstvz";
const VOWELS = "aeou";
const DIGITS = "23456789";

const MARIA = { name: "Мария Смирнова", login: "maria@example.com" };

/** What `createPasswordSeed` asks for, in its order: two syllables, four digits, three syllables of the spare word. */
const draw = (syllables: string, digits: string) => [
  ...[...syllables].map((letter, index) => (index % 2 === 0 ? CONSONANTS : VOWELS).indexOf(letter)),
  ...[...digits].map((digit) => DIGITS.indexOf(digit)),
  ...[0, 0, 0, 0, 0, 0]
];

/** A source that gives exactly these passwords, one draw after another. */
const source = (...passwords: [syllables: string, digits: string][]) => {
  const numbers = passwords.flatMap(([syllables, digits]) => draw(syllables, digits));
  let at = 0;

  return { next: () => numbers[at++]!, draws: () => at / draw("baba", "2222").length };
};

test("two syllables and four digits, small letters, no name and nothing easily mixed up", () => {
  for (let run = 0; run < 2000; run += 1) {
    const password = shortPassword(MARIA, randomInt);

    assert.match(password, /^(?:[bdfghkmnprstvz][aeou]){2}[2-9]{4}$/);
    assert.equal(validatePasswordStrength(password, MARIA), null, password);
  }
});

test("it is the owner's own example, as the source gives it", () => {
  assert.equal(shortPassword(MARIA, source(["beho", "6245"]).next), "beho6245");
});

test("12 845 056 variants: the strength of the tail the site has had", () => {
  assert.equal((CONSONANTS.length * VOWELS.length) ** 2 * DIGITS.length ** 4, 12_845_056);
});

test("a name or a login of four such letters is drawn again: the form would refuse it", () => {
  const vera = { name: "Вера Гришина", login: "vg2014" };

  assert.equal(isPasswordFromName("vera6245", vera), true);
  assert.equal(shortPassword(vera, source(["vera", "6245"], ["beho", "6245"]).next), "beho6245");
  assert.equal(shortPassword({ name: "Гришина Вера", login: "x" }, source(["vera", "6245"], ["beho", "6245"]).next), "beho6245");
  // The login alone says it, too.
  assert.equal(shortPassword({ name: "Мария Смирнова", login: "roma.s@example.com" }, source(["roma", "2345"], ["beho", "6245"]).next), "beho6245");
  // Somebody else's name is no hint at him.
  assert.equal(shortPassword(MARIA, source(["vera", "6245"]).next), "vera6245");
});

test("a rude word is drawn again", () => {
  for (const word of ["suka", "zopa", "popa", "kaka", "dura", "muda", "mudo", "pedo", "homo", "sosu", "tupa"]) {
    const drawn = source([word, "6245"], ["beho", "6245"]);

    assert.equal(shortPassword(MARIA, drawn.next), "beho6245", word);
    assert.equal(drawn.draws(), 2);
  }
});

test("a source that always answers the same still ends", () => {
  assert.equal(shortPassword(MARIA, () => 0), "baba2222");

  // … also when every draw is refused: the form then says why, as it does of a typed one.
  let asked = 0;
  const vera = [CONSONANTS.indexOf("v"), VOWELS.indexOf("e"), CONSONANTS.indexOf("r"), VOWELS.indexOf("a"), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const password = shortPassword({ name: "Вера", login: "x" }, () => vera[asked++ % vera.length]!);

  assert.equal(password, "vera2222");
  assert.equal(asked, 20 * vera.length);
});
