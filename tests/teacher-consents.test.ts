// How the consent of a student reads on the staff's side (src/screens/teacher/consents/words.ts; docs/spec/100-sync-contract.md §6). The lines
// themselves are the site's and are held in tests/consent.test.ts: here — which of them, with what weight, and what the button sends.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { StudentConsentView } from "../src/api/types";
import { parentMessage } from "../src/domain/consent-text";
import { SCHOOL_ZONE } from "../src/domain/time-zone";
import { getDictionary } from "../src/i18n/get-dictionary";
import { USER } from "../src/mock/fixtures/ids";
import { TEST_T0, createTestMock } from "../src/mock/testing";
import { aiChip, consentLine, messageKind, waitsForTeacher } from "../src/screens/teacher/consents/words";

const now = Date.parse(TEST_T0);
const { teacher: texts } = getDictionary("ru").consent;
const plain = (text: string) => text.replace(/\u00a0/g, " ");

async function states() {
  const mock = createTestMock({ consents: "fixtures" });
  await mock.signIn("teacher@example.com");
  const read = (id: string) => mock.api.consent.getStudentConsent(id);
  const line = (row: StudentConsentView, chip?: boolean) => plain(consentLine(row, { texts, locale: "ru", zone: SCHOOL_ZONE, now, chip }));
  return { mock, read, line };
}

describe("«Согласия родителей»: what a row says", () => {
  it("whose move it is: to remind and to send are the teacher's, waiting and an answer are not", async () => {
    const { mock, read } = await states();
    const moves = await Promise.all([USER.maria, USER.timur, USER.dasha, USER.ilya].map(async (id) => (await read(id)).parent));
    assert.deepEqual(moves, ["remind", "not-sent", "waiting", "answered"]);
    assert.deepEqual(moves.map(waitsForTeacher), [true, true, false, false]);
    assert.deepEqual(moves.map(messageKind), ["reminder", "link", "link", "link"]);

    // The page: first those it is time to write to, and its figure is the one of the row that leads to it.
    const page = await mock.api.consent.listStudentConsents();
    assert.deepEqual([page.students[0]?.id, page.scope], [USER.maria, "favorites"]);
    const { consents } = await mock.api.teacherStudents.listStudents();
    assert.deepEqual(consents, { answered: page.answered, total: page.total });
  });

  it("the chip stands at the name, and the line does not say it again; nobody has answered — there is none", async () => {
    const { read, line } = await states();
    const chips = await Promise.all([USER.ilya, USER.orphan, USER.kirill].map(async (id) => aiChip((await read(id)).ai, texts.chips)));
    assert.deepEqual(chips, ["с нейросетью", "без нейросети", null]);
    const ilya = await read(USER.ilya);
    assert.match(line(ilya), /^Согласие: Ольга Смирнова, .+ Нейросеть: можно$/);
    assert.equal(line(ilya, true).includes("Нейросеть"), false);
  });

  it("the message calls the child by the first name alone and ends in the parent's own link", async () => {
    const { read } = await states();
    const kirill = await read(USER.kirill);
    const message = parentMessage(texts, kirill.name, kirill.parentLink, messageKind(kirill.parent));
    assert.match(message, /^Здравствуйте! Кирилл занимается/);
    assert.equal(message.includes("Зайцев"), false);
    assert.ok(message.includes(kirill.parentLink));
  });
});
