// Where a legal text breaks into lines while it is drawn (round 9). Not a word, and not a sign one can see, may change.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";

import { legalTypography } from "@/components/legal/legal-typography";
import { plainText } from "@/components/legal/inline-links";
import { legalDocuments } from "@/lib/legal";
import { OPERATOR } from "@/lib/legal/operator";

/** «_» — a space that does not break, «~» — a hyphen no line ends at. */
const seen = (text: string) => legalTypography(text).replaceAll("\u00a0", "_").replaceAll("-\u2060", "~");

test("an abbreviation, a figure, a dash and the number sign stay with their neighbours", () => {
  assert.equal(seen("г. Москва, ул. Большая Ордынка, д. 5"), "г._Москва, ул._Большая Ордынка, д._5");
  assert.equal(seen("Закон от 27.07.2006 № 152-ФЗ — основной"), "Закон от 27.07.2006 №_152~ФЗ_— основной");
  assert.equal(seen("(п. 5 ч. 1 ст. 6 Закона)"), "(п._5_ч._1_ст._6_Закона)");
  assert.equal(seen("Редакция от 27 декабря 2026 г."), "Редакция от 27_декабря 2026_г.");
  // The end of a word is no abbreviation.
  assert.equal(seen("Это долг. Москва"), "Это долг. Москва");
  assert.equal(seen("Кто-то из 30 учеников"), "Кто-то из 30_учеников");
});

test("the phone of the operator is one piece", () => {
  const phone = legalTypography(`Телефон ${OPERATOR.phone}, по будням`);
  assert.doesNotMatch(phone.slice(8, phone.indexOf(",")), / |-(?!\u2060)/);
});

test("of the four documents nothing changes but where they break", () => {
  const plain = (text: string) => text.replaceAll("\u2060", "").replaceAll("\u00a0", " ");
  const texts = JSON.stringify(legalDocuments()).match(/"(?:[^"\\]|\\.)*"/g) ?? [];
  assert.ok(texts.length > 200);
  for (const text of texts) assert.equal(plain(legalTypography(plainText(text))), plain(plainText(text)));
});
