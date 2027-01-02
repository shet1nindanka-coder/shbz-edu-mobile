// How the consent of a student reads on the staff's side (src/screens/teacher/consents/words.ts; docs/spec/100-sync-contract.md §6). The lines
// themselves are the site's and are held in tests/consent.test.ts: here — which of them, with what weight, and what the button sends.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ConsentAnswerView, StudentConsentRow } from "../src/api/types";
import { parentMessage } from "../src/domain/consent-text";
import { SCHOOL_ZONE } from "../src/domain/time-zone";
import { getDictionary } from "../src/i18n/get-dictionary";
import { getMobileDictionary } from "../src/i18n/mobile";
import { USER } from "../src/mock/fixtures/ids";
import { TEST_T0, createTestMock } from "../src/mock/testing";
import { aiChip, consentLine, messageKind, schoolOffLine, waitsForTeacher, type ConsentContext } from "../src/screens/teacher/consents/words";

const now = Date.parse(TEST_T0);
const { teacher: texts } = getDictionary("ru").consent;
const context: ConsentContext = {
  texts,
  own: getMobileDictionary("ru").teacher.consents,
  days: getDictionary("ru").planner.common.days,
  viewer: "Анна Петрова",
  locale: "ru",
  zone: SCHOOL_ZONE,
  now,
};
const plain = (text: string) => text.replace(/\u00a0/g, " ");

async function states() {
  const mock = createTestMock({ consents: "fixtures" });
  await mock.signIn("teacher@example.com");
  const read = (id: string) => mock.api.consent.getStudentConsent(id);
  const line = (row: StudentConsentRow, list?: boolean) => plain(consentLine(row, context, { list }));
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

  // Round 9: what the page is opened for was not read from it.
  describe("the state is told more exactly", () => {
    const DAY = 24 * 3_600_000;
    const at = (days: number) => new Date(now - days * DAY).toISOString();
    const answer = (givenBy: ConsentAnswerView["givenBy"], extra: Partial<ConsentAnswerView> = {}): ConsentAnswerView => ({
      id: givenBy,
      givenBy,
      signerName: givenBy === "parent" ? "Анна Орлова" : givenBy === "school" ? "Игорь Соколов" : "Софья Орлова",
      aiAllowed: true,
      withdrawal: false,
      reason: null,
      version: "2026-12-26",
      studentDevice: false,
      createdAt: at(0),
      ...extra,
    });
    const row = (extra: Partial<StudentConsentRow>): StudentConsentRow => ({ id: "s", name: "Софья Орлова", login: null, ai: "ask", parent: "not-sent", answers: [], link: { sentAt: null, sentByName: null, remindedAt: null }, ...extra });
    const line = (of: StudentConsentRow, list = false, over: Partial<ConsentContext> = {}) => plain(consentLine(of, { ...context, ...over }, { list }));

    it("the window of a new pupil says that the school has turned it off, and nothing of his parent", () => {
      const off = row({ name: "Антон Белых", ai: "off", answers: [answer("school", { aiAllowed: false, reason: "under-age", signerName: "Светлана Громова" })] });
      const said = plain(schoolOffLine(off, context));
      assert.match(said, /^Нейросеть выключила Светлана Громова, сегодня\. Ученику нет 14 лет\.$/);
      assert.equal(plain(schoolOffLine(off, { ...context, viewer: "Светлана Громова" })), "Нейросеть выключили вы, сегодня. Ученику нет 14 лет.");
    });

    it("says «вы» of the school's «no» too, beside «подготовили вы» (Игорь, round 10)", () => {
      const off = row({ name: "Лев Орлов", ai: "off", answers: [answer("school", { aiAllowed: false, reason: "under-age" })], link: { sentAt: at(12), sentByName: "Игорь Соколов", remindedAt: null }, parent: "waiting" });
      const own = { viewer: "Игорь Соколов" };
      assert.equal(line(off, true, own), "Нейросеть выключили вы, сегодня. Ученику нет 14 лет. Сообщение родителю подготовили вы 4 нояб., ответа нет");
      assert.match(line(off), /^Нейросеть выключил Игорь Соколов, сегодня\./);
      const en = { ...own, texts: getDictionary("en").consent.teacher, own: getMobileDictionary("en").teacher.consents, days: getDictionary("en").planner.common.days, locale: "en" as const };
      assert.match(line(off, false, en), /^You turned AI off, today The student is under 14\.|^You turned AI off, today\. The student is under 14\./);
      // Against the parent's «yes» as well.
      const both = row({ ai: "off", parent: "answered", answers: [answer("parent"), answer("school", { aiAllowed: false, reason: "under-age" })] });
      assert.match(line(both, false, own), /^Нейросеть выключили вы, сегодня\. .+Родитель нейросеть разрешил\.$/);
    });

    it("of one who has not decided the row says so: she has no word at her name (Игорь, round 10)", () => {
      assert.equal(line(row({ name: "Вера Громова" }), true), "Про нейросеть ещё не решила. Родителю ещё не писали");
      assert.match(line(row({ name: "Кирилл Зайцев", parent: "waiting", link: { sentAt: at(12), sentByName: "Игорь Соколов", remindedAt: null } }), true), /^Про нейросеть ещё не решил\. Сообщение родителю подготовил Игорь Соколов/);
      const en = { texts: getDictionary("en").consent.teacher, own: getMobileDictionary("en").teacher.consents, days: getDictionary("en").planner.common.days, locale: "en" as const };
      assert.match(line(row({}), true, en), /^Has not decided about AI yet\. /);
      // The window has the sentence of the site.
      assert.match(line(row({})), /^О нейросети спросим ученицу, когда она зайдёт на сайт\./);
    });

    it("a parent who is against says so beside the chip too; one who is not does not", () => {
      const refused = row({ ai: "off", parent: "answered", answers: [answer("parent", { aiAllowed: false })] });
      assert.equal(line(refused, true), "Согласие: Анна Орлова, сегодня. Нейросеть: нельзя");
      assert.equal(line(row({ ai: "on", parent: "answered", answers: [answer("parent")] }), true), "Согласие: Анна Орлова, сегодня.");
      // What he has withdrawn has its own sentence.
      assert.match(line(row({ ai: "off", parent: "answered", answers: [answer("parent", { aiAllowed: false, withdrawal: true })] }), true), /^Согласие отозвано сегодня: нейросеть выключена/);
    });

    it("nobody has written to him yet is not «he has not answered»; after a cancelled answer it is", () => {
      assert.match(line(row({}), true), /Родителю ещё не писали$/);
      assert.match(line(row({ answeredBefore: true }), true), /Родитель ещё не ответил$/);
      // The school's «no» by the parent's word keeps its own sentence.
      assert.match(line(row({ ai: "off", answers: [answer("school", { aiAllowed: false, reason: "parent-asked" })] })), /Родитель против\. По ссылке он ещё не ответил$/);
    });

    it("says «вы» to the one who has prepared the message, and keeps both days of a reminder", () => {
      const sent = { sentAt: at(12), sentByName: "Анна Петрова", remindedAt: null };
      const waiting = row({ parent: "waiting", link: sent });
      assert.match(line(waiting), /Сообщение родителю подготовили вы 4 нояб\., ответа нет$/);
      assert.match(line(waiting, false, { viewer: "Игорь Соколов" }), /подготовила Анна Петрова 4 нояб\., ответа нет$/);
      assert.match(line(row({ parent: "waiting", link: { ...sent, remindedAt: at(0) } })), /Сообщение родителю 4 нояб\., напоминание сегодня, ответа нет$/);
      const en = { texts: getDictionary("en").consent.teacher, own: getMobileDictionary("en").teacher.consents, days: getDictionary("en").planner.common.days, locale: "en" as const };
      assert.match(line(waiting, false, en), /You prepared the message to the parent on 4 Nov, no answer$/);
      assert.match(line(row({ parent: "waiting", link: { ...sent, remindedAt: at(0) } }), false, en), /Message to the parent 4 Nov, reminder today, no answer$/);
    });

    it("the student alone has allowed it: the row begins with that", () => {
      const own = { ai: "on" as const, answers: [answer("student")] };
      assert.equal(line(row(own), true), "Разрешила сама. Родителю ещё не писали");
      assert.equal(line(row({ ...own, name: "Илья Смирнов" }), true), "Разрешил сам. Родителю ещё не писали");
      assert.doesNotMatch(line(row(own)), /^Разрешила/, "the window has the whole sentence of the site");
    });

    it("the school's «no» does not hide that the parent had allowed it", () => {
      const both = row({ ai: "off", parent: "answered", answers: [answer("parent"), answer("school", { aiAllowed: false, reason: "under-age" })] });
      assert.match(line(both), /^Нейросеть выключил Игорь Соколов, сегодня\. Ученице нет 14 лет\. Согласие: Анна Орлова, сегодня\. Родитель нейросеть разрешил\.$/);
      assert.doesNotMatch(line(both, true), /разрешил/);
    });
  });
});
