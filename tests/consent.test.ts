// Ported from the site (tests/consent.test.ts): the same cases against the ported modules (`@/domain/consent`, `consent-text`, `legal-acceptance`)
// and the copied texts (`@/lib/legal`, `@/lib/i18n`). Left out: the parent's web page (`consentScreenProps`, `parseSignerName`, `knownSigner`,
// the middleware, the cookie of the pupil's browser) and the reads of the site's sources — what they hold is held by behaviour in
// tests/mock-consent.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/crypto.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import {
  CONSENT_REMIND_AFTER_MS,
  CONSENT_TOKEN_ALPHABET,
  CONSENT_TOKEN_LENGTH,
  CONSENT_VALID_SINCE,
  OWN_REFUSAL_ERASE_AFTER_MS,
  aiMode,
  aiRefusal,
  answerBefore,
  canStudentAllowAi,
  consentPath,
  isConsentToken,
  isEraseDue,
  isOpenAnswer,
  isParentYesBlocked,
  isSamePress,
  parentState,
  sortByParentState,
  sortConsentRows,
  studentAiConsentOf,
  syncPageAiMode,
  wasWrittenWithConsent,
  withoutAnswer,
  type ConsentAnswerRow,
  type ConsentLinkRow,
  type ParentState
} from "@/domain/consent";
import {
  consentActions,
  consentFromRow,
  consentStateText,
  consentUrl,
  parentMessage,
  studentConsentText,
  type StudentConsent
} from "@/domain/consent-text";
import { CONSENT_PROOF_YEARS, consentProofCutoff } from "@/domain/legal-acceptance";
import { SCHOOL_ZONE } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import { format } from "@/lib/i18n";
import { CONSENT_VERSION } from "@/lib/legal/documents/consent";
import { operatorInPledge } from "@/lib/legal/operator";

/*
 * Согласие и нейросеть (src/domain/consent.ts): она открыта с первого дня, ученик с 14 лет разрешает её сам, родитель и школа
 * могут выключить. Работа со строками и отзыв, пока проверка ждёт очереди, — tests/mock-consent.test.ts.
 */

const ru = getDictionary("ru").consent;
const en = getDictionary("en").consent;
const DAY = 24 * 60 * 60_000;
const NOW = new Date("2026-12-31T12:00:00+03:00");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

/** Ответ родителя по ссылке. */
const parent = (fields: Partial<ConsentAnswerRow> = {}): ConsentAnswerRow => ({
  id: "parent",
  givenBy: "parent",
  signerName: "Мария Смирнова",
  aiAllowed: true,
  withdrawal: false,
  reason: null,
  version: CONSENT_VERSION,
  studentDevice: false,
  createdAt: daysAgo(3),
  endedAt: null,
  endedReason: null,
  ...fields
});
const own = (fields: Partial<ConsentAnswerRow> = {}) =>
  parent({ id: "own", givenBy: "student", signerName: "Илья Смирнов", createdAt: daysAgo(4), ...fields });
const school = (fields: Partial<ConsentAnswerRow> = {}) =>
  parent({ id: "school", givenBy: "school", signerName: "Анна Петрова", aiAllowed: false, reason: "parent-asked", createdAt: daysAgo(1), ...fields });
const no = { aiAllowed: false } as const;
const withdrawn = { aiAllowed: false, withdrawal: true } as const;
const link = (fields: Partial<ConsentLinkRow> = {}): ConsentLinkRow => ({ sentAt: null, sentByName: null, remindedAt: null, ...fields });
const sent = (days: number, fields: Partial<ConsentLinkRow> = {}) => link({ sentAt: daysAgo(days), sentByName: "Анна Петрова", ...fields });
const consentOf = (rows: ConsentAnswerRow[], sentLink: ConsentLinkRow | null = null): StudentConsent => ({
  ai: aiMode(rows),
  parent: parentState(rows, sentLink, NOW),
  rows,
  link: sentLink
});

test("нейросеть открыта с первого дня: никто не ответил — спросим ученика, а не закроем её", () => {
  assert.equal(aiMode([]), "ask");
  assert.equal(aiMode([own()]), "on", "ученик разрешил сам — родителя не ждём");
  assert.equal(aiMode([parent()]), "on", "разрешил родитель — ученика не спрашиваем");
  assert.equal(aiMode([own(), parent()]), "on");
});

test("против — ученик, родитель или школа: нейросеть выключена, кто бы её ни разрешал", () => {
  for (const rows of [
    [own(no)],
    [parent(no)],
    [parent(withdrawn)],
    [school()],
    [own(), parent(no)],
    [own(), parent(withdrawn)],
    [own(no), parent()],
    [own(), parent(), school()]
  ]) {
    assert.equal(aiMode(rows), "off", rows.map((row) => `${row.givenBy}:${row.aiAllowed}`).join(" "));
  }

  // Закрытые ответы не в счёт: передумали, отменил учитель.
  assert.equal(aiMode([own(), parent({ ...no, endedAt: NOW, endedReason: "cancelled" })]), "on");
  assert.equal(aiMode([own({ ...no, endedAt: NOW, endedReason: "replaced" }), own({ id: "own-2" })]), "on");
});

test("свой отказ ученик меняет сам, а против слова родителя и школы нейросеть не включит", () => {
  assert.equal(canStudentAllowAi([]), true);
  assert.equal(canStudentAllowAi([own(no)]), true);
  assert.equal(canStudentAllowAi([own(no), parent()]), true);

  for (const rows of [[parent(no)], [parent(withdrawn)], [school()], [own(no), parent(no)], [own(no), school()]]) {
    assert.equal(canStudentAllowAi(rows), false);
  }

  // Ученику называют то слово, которое он сам не изменит.
  assert.equal(aiRefusal([own(no), parent(no)])?.givenBy, "parent");
  assert.equal(aiRefusal([own(no), parent(no), school()])?.givenBy, "school");
  assert.equal(aiRefusal([own(), parent()]), null);
});

test("новая редакция согласия старит разрешения, но не отказы", () => {
  const old = "2026-01-01";

  assert.ok(CONSENT_VERSION >= CONSENT_VALID_SINCE);
  assert.equal(isOpenAnswer(own({ version: old })), false);
  assert.equal(isOpenAnswer(parent({ ...no, version: old })), true);
  assert.equal(isOpenAnswer(own({ endedAt: NOW })), false);
  // Разрешение устарело — ученика спросят снова, а «без нейросети» от родителя держится.
  assert.equal(aiMode([own({ version: old })]), "ask");
  assert.equal(aiMode([own(), parent({ ...no, version: old })]), "off");
});

test("написанное нейросетью: против родитель или школа — стирается сразу, сам ученик — через неделю", () => {
  assert.equal(isEraseDue([], NOW), false, "никто не отвечал — стирать нечего и не за что");
  assert.equal(isEraseDue([own()], NOW), false);
  assert.equal(isEraseDue([own(), parent(no)], NOW), true);
  assert.equal(isEraseDue([parent(withdrawn)], NOW), true);
  assert.equal(isEraseDue([own(), school()], NOW), true);

  // Иначе, выключив и включив нейросеть, ученик сам убирал бы пометку «похоже на списанное».
  const refused = (days: number) => [own({ ...no, createdAt: daysAgo(days) })];

  assert.equal(OWN_REFUSAL_ERASE_AFTER_MS, 6 * DAY);
  assert.equal(isEraseDue(refused(0), NOW), false);
  assert.equal(isEraseDue(refused(5), NOW), false);
  assert.equal(isEraseDue(refused(6), NOW), true);
  // Так же ждёт отказ по ссылке родителя из браузера ученика: «нельзя» и сразу «можно» пометку не сотрут.
  const device = (days: number) => [parent({ ...no, studentDevice: true, createdAt: daysAgo(days) })];
  assert.deepEqual([isEraseDue(device(0), NOW), isEraseDue(device(6), NOW)], [false, true]);
  // Неделя идёт с того дня, как нейросеть выключена, сколько бы раз «нельзя» ни повторили.
  assert.equal(isEraseDue([own({ createdAt: daysAgo(9), endedAt: daysAgo(6), endedReason: "replaced" }), ...refused(6), ...device(1)], NOW), true);
  assert.equal(isEraseDue([own({ createdAt: daysAgo(9), endedAt: daysAgo(5), endedReason: "replaced" }), ...refused(5), ...device(1)], NOW), false);
});

test("родитель: ссылку не отправляли, ждём, пора напомнить, ответил", () => {
  assert.equal(parentState([], null, NOW), "not-sent");
  assert.equal(parentState([own()], link(), NOW), "not-sent", "ответ ученика — не ответ родителя");
  assert.equal(parentState([], sent(1), NOW), "waiting");
  assert.equal(CONSENT_REMIND_AFTER_MS, 3 * DAY);
  assert.equal(parentState([], sent(3), NOW), "remind");
  // Напоминание одно.
  assert.equal(parentState([], sent(5, { remindedAt: daysAgo(1) }), NOW), "waiting");

  for (const row of [parent(), parent(no), parent(withdrawn)]) {
    assert.equal(parentState([row], sent(5), NOW), "answered");
  }

  // Отвечал не родитель: ссылку отправляют заново, прежняя отправка — не в счёт.
  const cancelled = parent({ endedAt: daysAgo(1), endedReason: "cancelled" });

  assert.equal(parentState([cancelled], sent(5), NOW), "not-sent");
  assert.equal(parentState([cancelled], sent(0), NOW), "waiting");
});

test("в «Согласиях родителей» сверху те, по кому учителю есть что отправить", () => {
  assert.deepEqual(
    sortByParentState([
      { name: "Яна", parent: "answered" },
      { name: "Борис", parent: "waiting" },
      { name: "Вера", parent: "not-sent" },
      { name: "Анна", parent: "not-sent" },
      { name: "Глеб", parent: "remind" }
    ] satisfies { name: string; parent: ParentState }[]).map((row) => row.name),
    ["Глеб", "Анна", "Вера", "Борис", "Яна"]
  );
});

// [MOBILE] Round 9, a school that is a year old: thirty rows, and who has answered since yesterday stood somewhere among them by name.
test("sortConsentRows: the longest wait first, the newest answer first, nobody written to — by name", () => {
  const row = (name: string, parent: ParentState, writtenAt: Date | null, answeredAt: Date | null = null) => ({ name, parent, writtenAt, answeredAt });
  const order = (rows: ReturnType<typeof row>[]) => sortConsentRows(rows).map(({ name }) => name);

  assert.deepEqual(
    order([
      row("Ян", "answered", daysAgo(90), daysAgo(80)),
      row("Артём", "answered", daysAgo(90), daysAgo(40)),
      row("Кирилл", "answered", daysAgo(4), NOW),
      row("Вера", "remind", daysAgo(5)),
      row("Мария", "remind", daysAgo(70)),
      row("Борис", "waiting", daysAgo(1)),
      row("Тимур", "waiting", daysAgo(2)),
      row("Юля", "not-sent", null),
      row("Анна", "not-sent", daysAgo(200))
    ]),
    ["Мария", "Вера", "Анна", "Юля", "Тимур", "Борис", "Кирилл", "Артём", "Ян"]
  );
  // The same day — by name; a link without a day is an old one.
  assert.deepEqual(order([row("Яна", "remind", daysAgo(5)), row("Глеб", "remind", daysAgo(5)), row("Юрий", "remind", null)]), ["Юрий", "Глеб", "Яна"]);
});

test("[MOBILE] a date of today or yesterday is a word in every sentence of the staff, without «on» in English; the pupil's own keeps its date", () => {
  const line = (rows: ConsentAnswerRow[], link: ConsentLinkRow | null, locale: "ru" | "en") =>
    consentStateText(consentOf(rows, link), "Илья Смирнов", { texts: (locale === "ru" ? ru : en).teacher, locale, zone: SCHOOL_ZONE, now: NOW, chip: true });

  assert.equal(line([parent({ createdAt: NOW })], null, "ru"), "Согласие: Мария Смирнова, сегодня.");
  assert.equal(line([own()], sent(0), "ru"), "Сообщение родителю подготовила Анна Петрова сегодня, ответа нет");
  assert.equal(line([own()], sent(5, { remindedAt: NOW }), "ru"), "Родителю напомнили сегодня, ответа нет");
  assert.equal(line([parent({ ...withdrawn, createdAt: daysAgo(1) })], null, "ru"), "Согласие отозвано вчера: нейросеть выключена, занятия продолжаются");
  assert.equal(line([own()], sent(5, { remindedAt: NOW }), "en"), "The parent was reminded today, no answer");
  assert.equal(line([own()], sent(1), "en"), "Анна Петрова prepared the message for the parent yesterday, no answer");
  assert.match(line([own()], sent(5), "en"), /on 26 Dec, no answer$/);
  assert.equal(studentConsentText([own({ createdAt: NOW })], ru.settings, "ru", SCHOOL_ZONE, NOW), "Проверка нейросетью: можно, разрешение от 31 декабря.");
});

test("двойное нажатие и повторный отказ — одна запись; другой выбор, имя или новое «можно» через минуту — новая", () => {
  const open = parent({ createdAt: new Date(NOW.getTime() - 5_000) });

  assert.equal(isSamePress(open, parent(), NOW), true);
  assert.equal(isSamePress(open, parent(no), NOW), false);
  assert.equal(isSamePress(open, own({ signerName: "Мария Смирнова" }), NOW), false);
  assert.equal(isSamePress(open, parent({ signerName: "Пётр Смирнов" }), NOW), false);
  assert.equal(isSamePress(open, parent({ studentDevice: true }), NOW), false);
  assert.equal(isSamePress({ ...open, ...withdrawn }, parent(no), NOW), false);
  assert.equal(isSamePress({ ...school(), createdAt: open.createdAt }, school({ reason: "under-age" }), NOW), false);
  assert.equal(isSamePress(open, parent(), new Date(NOW.getTime() + 60_000)), false);
  // Отзыв и отказ ученика принимаем без предела частоты, поэтому повтор ничего не пишет: ни через месяц, ни под новым именем —
  // иначе ими набивали бы базу.
  const month = daysAgo(30);
  assert.equal(isSamePress({ ...parent(withdrawn), createdAt: month }, parent({ ...withdrawn, signerName: "Пётр Смирнов" }), NOW), true);
  // Из браузера ученика «нельзя» слабее уже данного: его не заменит. А наоборот — заменит: ответил сам родитель.
  const device = { studentDevice: true };
  assert.equal(isSamePress({ ...parent(withdrawn), createdAt: month }, parent({ ...withdrawn, ...device }), NOW), true);
  assert.equal(isSamePress({ ...parent(no), createdAt: month }, parent({ ...no, ...device }), NOW), true);
  assert.equal(isSamePress({ ...parent({ ...withdrawn, ...device }), createdAt: month }, parent(withdrawn), NOW), false);
  assert.equal(isSamePress({ ...own(no), createdAt: month }, own({ ...no, signerName: "Илья Новый" }), NOW), true);
  assert.equal(isSamePress({ ...own(no), createdAt: month }, own(), NOW), false);
  // «Без нейросети» от родителя — это ещё и согласие на учёбу: второй родитель оставляет свою запись. Частоту держит предел.
  assert.equal(isSamePress({ ...parent(no), createdAt: month }, parent(no), NOW), false);
});

test("по ссылке родителя из браузера ученика не снять отказ, данный с другого устройства", () => {
  const device = { studentDevice: true };

  assert.equal(isParentYesBlocked([]), false);
  assert.equal(isParentYesBlocked([parent()]), false);
  assert.equal(isParentYesBlocked([parent(no)]), true);
  assert.equal(isParentYesBlocked([parent(withdrawn)]), true);
  // В два шага тоже: сначала «нельзя» из браузера ученика заменило родительское, потом оттуда же «можно».
  const replaced = parent({ ...no, createdAt: daysAgo(3), endedAt: daysAgo(1), endedReason: "replaced" });
  assert.equal(isParentYesBlocked([replaced, parent({ ...no, ...device, id: "d", createdAt: daysAgo(1) })]), true);
  // Родитель сам передумал с того же телефона, учитель отменил чужой ответ или отвечали только с этого компьютера — можно.
  assert.equal(isParentYesBlocked([replaced, parent({ id: "p2", createdAt: daysAgo(1) })]), false);
  assert.equal(isParentYesBlocked([parent({ ...no, endedAt: NOW, endedReason: "cancelled" })]), false);
  assert.equal(isParentYesBlocked([parent({ ...no, ...device })]), false);
});

test("отменённого ответа будто и не было: снова в силе прежний, каким бы он ни был", () => {
  const mother = parent({ ...no, id: "мама", createdAt: daysAgo(9), endedAt: daysAgo(5), endedReason: "replaced" });
  const first = parent({ id: "чужой-1", createdAt: daysAgo(5), endedAt: daysAgo(4), endedReason: "replaced" });
  const second = parent({ id: "чужой-2", createdAt: daysAgo(4) });
  const cancel = (rows: ConsentAnswerRow[], id: string) => withoutAnswer(rows, rows.find((row) => row.id === id)!, NOW);
  const inForce = (rows: ConsentAnswerRow[]) => rows.filter((row) => row.endedAt === null).map((row) => row.id);

  // Чужой ответил дважды: отмена возвращает к его первому ответу, вторая — к маминому. «Нельзя» не теряется.
  const once = cancel([mother, first, second], "чужой-2");
  assert.deepEqual(inForce(once), ["чужой-1"]);
  const twice = cancel(once, "чужой-1");
  assert.deepEqual([inForce(twice), aiMode(twice)], [["мама"], "off"]);
  assert.deepEqual([inForce(cancel(twice, "мама")), answerBefore(twice, twice[0]!)], [[], null]);

  // Отменили чужое «нельзя» — снова в силе и мамино «можно», и разрешение ученика.
  const yes = parent({ id: "можно", createdAt: daysAgo(9), endedAt: daysAgo(5), endedReason: "replaced" });
  const rows = [own(), yes, parent({ ...withdrawn, id: "чужой-отзыв", createdAt: daysAgo(5) })];
  assert.deepEqual([aiMode(rows), aiMode(cancel(rows, "чужой-отзыв"))], ["off", "on"]);

  // Снятое выключение школы прежнего её ответа не возвращает.
  const old = school({ id: "старое", createdAt: daysAgo(9), endedAt: daysAgo(8), endedReason: "replaced" });
  assert.deepEqual(inForce(cancel([old, school()], "school")), []);
});

test("пояснения к наборам: стираем только написанные, когда нейросеть знала об ученике", () => {
  const at = (days: number, minutes = 0) => new Date(daysAgo(days).getTime() + minutes * 60_000);
  // Никто не отвечал до 6-го дня; «можно» — с 6-го по 3-й; потом «нельзя».
  const rows = [
    parent({ createdAt: daysAgo(6), endedAt: daysAgo(3), endedReason: "replaced" }),
    parent({ ...no, id: "no", createdAt: daysAgo(3) })
  ];

  assert.deepEqual([at(8), at(5), at(1)].map((moment) => wasWrittenWithConsent(rows, moment)), [false, true, false]);
  // Подбор начали до отказа, а дописал он уже после.
  assert.deepEqual([at(3, 5), at(3, 30)].map((moment) => wasWrittenWithConsent(rows, moment)), [true, false]);
  // Отменённое «можно» всё равно было: пока оно действовало, досье уходило.
  const refusal = parent({ ...no, id: "no", createdAt: daysAgo(9), endedAt: daysAgo(6), endedReason: "replaced" });
  const yes = parent({ createdAt: daysAgo(6) });
  const cancelled = withoutAnswer([refusal, yes], yes, NOW);
  assert.deepEqual([aiMode(cancelled), wasWrittenWithConsent(cancelled, at(2)), wasWrittenWithConsent(cancelled, at(8))], ["off", true, false]);
});

test("ответ со страницы держится, пока сервер не пришлёт новое значение, и потом не всплывает", () => {
  type Page = Parameters<typeof syncPageAiMode>[0];
  const shown = (page: Page) => page.answered ?? page.server;
  const answer = (page: Page, mode: "on" | "off"): Page => ({ ...page, answered: mode });
  let page: Page = { server: "off", answered: null };

  // Настройки: включил, выключил, снова включил — кнопка каждый раз верная, и до ответа сервера, и после.
  for (const mode of ["on", "off", "on"] as const) {
    page = answer(page, mode);
    assert.equal(shown(syncPageAiMode(page, page.server)), mode);
    page = syncPageAiMode(page, mode);
    assert.equal(shown(page), mode);
  }

  // ДЗ: включил здесь же, а потом выключил родитель — «Проверить решение» не остаётся.
  page = syncPageAiMode(answer({ server: "ask", answered: null }, "on"), "on");
  assert.equal(shown(syncPageAiMode(page, "off")), "off");
});

test("личная ссылка: 12 знаков без похожих букв", () => {
  assert.equal(CONSENT_TOKEN_LENGTH, 12);
  assert.doesNotMatch(CONSENT_TOKEN_ALPHABET, /[01OIlio]/);
  assert.equal(new Set(CONSENT_TOKEN_ALPHABET).size, CONSENT_TOKEN_ALPHABET.length);
  assert.equal(isConsentToken("7Kd2QmX9abcd"), true);

  for (const value of ["7Kd2QmX9abc", "7Kd2QmX9abcde", "7Kd2QmX9abc0", "7Kd2QmX9abc/", "../../etc/pa", null]) {
    assert.equal(isConsentToken(value), false, String(value));
  }

  assert.equal(consentPath("7Kd2QmX9abcd"), "/s/7Kd2QmX9abcd");
  assert.match(consentUrl("7Kd2QmX9abcd"), /^https:\/\/shbz-edu\.ru\/s\/7Kd2QmX9abcd$/);
});

// [MOBILE] 30 дек. is yesterday here, and the app says so (round 9).
test("строка у учителя: кто решил про нейросеть и ответил ли родитель", () => {
  const line = (rows: ConsentAnswerRow[], { sentLink = null, name = "Илья Смирнов", chip = false }: { sentLink?: ConsentLinkRow | null; name?: string; chip?: boolean } = {}) =>
    consentStateText(consentOf(rows, sentLink), name, { texts: ru.teacher, locale: "ru", zone: SCHOOL_ZONE, now: NOW, chip });

  assert.equal(line([]), "Нейросеть ученик разрешит сам, когда впервые отдаст ей решение. Родитель ещё не ответил");
  assert.equal(line([], { name: "Вера Орлова" }), "Нейросеть ученица разрешит сама, когда впервые отдаст ей решение. Родитель ещё не ответил");
  assert.equal(line([own()]), "Нейросеть: можно, ученик разрешил её сам, 27 дек. Родитель ещё не ответил");
  assert.equal(
    line([own()], { name: "Вера Орлова", sentLink: sent(1) }),
    "Нейросеть: можно, ученица разрешила её сама, 27 дек. Сообщение родителю подготовила Анна Петрова вчера, ответа нет"
  );
  assert.equal(line([own()], { sentLink: sent(5, { remindedAt: daysAgo(1) }), chip: true }), "Родителю напомнили вчера, ответа нет");
  assert.equal(line([own(no)]), "Нейросеть выключил сам ученик, 27 дек. Родитель ещё не ответил");
  // Ответил родитель — сказано только о нём, кто бы ещё ни разрешал.
  assert.equal(line([own(), parent()]), "Согласие: Мария Смирнова, 28 дек. Нейросеть: можно");
  assert.equal(line([own(), parent(no)]), "Согласие: Мария Смирнова, 28 дек. Нейросеть: нельзя");
  assert.equal(line([parent({ studentDevice: true })]), "Согласие: Мария Смирнова, 28 дек., с устройства ученика. Нейросеть: можно");
  assert.equal(line([parent(withdrawn)]), "Согласие отозвано 28 дек.: нейросеть выключена, занятия продолжаются");
  // Плашка «с нейросетью» уже стоит у имени.
  assert.equal(line([parent()], { chip: true }), "Согласие: Мария Смирнова, 28 дек.");
  assert.equal(line([own()], { chip: true }), "Родитель ещё не ответил");
  // Выключила школа: кто, когда и почему.
  assert.equal(line([own(), school()]), "Нейросеть выключила Анна Петрова, вчера. Родитель против. По ссылке он ещё не ответил");
  // Против и школа, и родитель: включит школа обратно — нейросеть останется выключенной, и сказать об этом надо.
  for (const chip of [true, false]) {
    assert.equal(
      line([parent(no), school()], { chip }),
      "Нейросеть выключила Анна Петрова, вчера. Родитель против. Согласие: Мария Смирнова, 28 дек. Нейросеть: нельзя"
    );
  }
  // Родитель разрешил, а выключил её другой: «можно» следом за «выключил» спорило бы само с собой — ни с плашкой, ни без неё.
  for (const chip of [true, false]) {
    assert.equal(
      line([parent(), school({ signerName: "Пётр Иванов", reason: "under-age" })], { chip }),
      "Нейросеть выключил Пётр Иванов, вчера. Ученику нет 14 лет. Согласие: Мария Смирнова, 28 дек."
    );
    assert.equal(line([parent(), own(no)], { chip }), "Нейросеть выключил сам ученик, 27 дек. Согласие: Мария Смирнова, 28 дек.");
  }
});

test("учитель выключает нейросеть, включает обратно и отменяет ответ, который дал не родитель", () => {
  const actions = (rows: ConsentAnswerRow[]) => {
    const { canTurnOff, schoolOff, parentAnswerId, cancelErases } = consentActions(consentOf(rows), NOW);

    return [canTurnOff, schoolOff && `${schoolOff.id}: ${schoolOff.reason}`, parentAnswerId, cancelErases];
  };

  assert.deepEqual(actions([]), [true, null, null, false]);
  assert.deepEqual(actions([own(), parent()]), [true, null, "parent", false]);
  // Уже выключена родителем или школой — выключать второй раз нечего. А свой отказ ученик снимет сам: закрепить его надо.
  assert.deepEqual(actions([parent(no)]), [false, null, "parent", false]);
  assert.deepEqual(actions([own(), school()]), [false, "school: parent-asked", null, false]);
  assert.deepEqual(actions([own(), school({ reason: "under-age" })]), [false, "school: under-age", null, false]);
  // Включить обратно — с вопросом по той причине, по которой выключали.
  assert.deepEqual(Object.keys(ru.teacher.turnOnNotes), Object.keys(ru.teacher.offReasons));
  assert.deepEqual(actions([own(no)]), [true, null, null, false]);
  // Кроме родителя, никто не разрешал: с отменой его ответа сотрётся и написанное нейросетью — об этом скажет окно.
  assert.deepEqual(actions([parent()]), [true, null, "parent", true]);
  // Родитель отвечал и раньше: окно говорит, какой ответ вернётся. Вернётся «нельзя» — нейросеть выключится, и написанное сотрётся.
  const earlier = (fields: Partial<ConsentAnswerRow>) => parent({ id: "раньше", createdAt: daysAgo(9), endedAt: daysAgo(3), endedReason: "replaced", ...fields });
  const back = (rows: ConsentAnswerRow[]) => {
    const { cancelRestores, cancelErases } = consentActions(consentOf(rows), NOW);

    return [cancelRestores, cancelErases];
  };
  assert.deepEqual(back([own(), parent()]), [null, false]);
  assert.deepEqual(back([own(), earlier(no), parent()]), ["refused", true]);
  assert.deepEqual(back([earlier({}), parent(no)]), ["allowed", false]);
  assert.deepEqual(back([earlier({ ...no, endedReason: "cancelled" }), parent()]), [null, true]);
  assert.deepEqual(Object.keys(ru.teacher.offReasons), ["parent-asked", "under-age"]);
});

test("ученику в настройках — можно ли нейросеть и кто так решил", () => {
  const text = (rows: ConsentAnswerRow[]) => studentConsentText(rows, ru.settings, "ru", SCHOOL_ZONE, NOW);

  assert.equal(text([]), "Проверка нейросетью: спросим разрешение, когда впервые отдашь ей решение.");
  assert.equal(text([own()]), "Проверка нейросетью: можно, разрешение от 27 декабря.");
  assert.equal(text([parent()]), "Проверка нейросетью: можно, родитель разрешил 28 декабря.");
  assert.equal(text([own(no), parent()]), "Проверка нейросетью выключена 27 декабря, решения проверяет учитель.");
  assert.equal(text([own(), parent(no)]), "Проверка нейросетью выключена 28 декабря: так решил родитель. Решения проверяет учитель.");
  assert.equal(text([own(), school()]), "Проверка нейросетью выключена 30 декабря: так решил родитель. Решения проверяет учитель.");
  assert.equal(text([own(), school({ reason: "under-age" })]), "Проверка нейросетью — с 14 лет, пока решения проверяет учитель. Исполнится — скажи ему.");
});

test("сообщение родителю: ребёнок назван по имени, без фамилии, ссылка — отдельной строкой", () => {
  const url = "https://shbz-edu.ru/s/7Kd2QmX9abcd";

  assert.equal(
    parentMessage(ru.teacher, "Илья Смирнов", url, "link"),
    [
      "Здравствуйте! Илья занимается на учебной платформе нашей школы. Нужно ваше согласие на обработку данных ребёнка: это минута с телефона, паспорт и регистрация не нужны.",
      url,
      "Там же можно разрешить или выключить проверку решений нейросетью: с 14 лет ребёнок может включить её и сам. На занятия ваш ответ не влияет."
    ].join("\n")
  );
  assert.match(parentMessage(ru.teacher, "Илья Смирнов", url, "reminder"), /^Здравствуйте! Напомню про ссылку: .+\/s\/7Kd2QmX9abcd\n/);
  assert.doesNotMatch(parentMessage(ru.teacher, "Илья Смирнов", url, "reminder"), /Смирнов/);
});

test("текст, с которым соглашаются, менять только вместе с редакцией", () => {
  // The words come with `npm run sync:i18n`, together with CONSENT_VERSION: never edited here. Another
  // fingerprint with the same date means that the site has broken its own rule — ask before accepting it.
  const en = getDictionary("en").consent;
  const asked = ({ student, form }: typeof ru) => [student.title, student.what, student.data, student.pledge, student.allow, student.decline, form];
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([asked(ru), asked(en)]))
    .digest("hex")
    .slice(0, 16);

  assert.equal(fingerprint, "50556666eb420bad");

  for (const { student, form } of [ru, en]) {
    for (const { pledge, ai } of [form.parent, { pledge: student.pledge, ai: student.data }]) {
      // Кому дают согласие и на что — в самой фразе над кнопками: и на то, что выше, и на полный текст.
      assert.match(pledge, /\{operator\} (обрабатывать|to process).*\{fullText\}/);
      // Страна и получатель названы, а с листа имя не вырезать: «без имени» было бы неправдой.
      assert.match(ai, /ProxyAPI.*(серверы в Европе|servers in Europe).*(США|USA)/);
      // Не обучать обещает OpenAI, а не школа: управляет этим владелец доступа.
      assert.match(ai, /OpenAI.*(обещает не обучать|promises not to train)/);
      assert.doesNotMatch(ai, /без имени|without a name/);
    }

    // Возраст ученик подтверждает и в самой фразе, и на кнопке.
    assert.match(student.pledge, /14/);
    assert.match(student.allow, /14/);
  }
});

test("школа во фразе согласия — с ИНН, а пока он не вписан — одним названием, без пометок и лишних запятых", () => {
  const en = getDictionary("en").consent;
  const said = ({ student, form }: typeof ru, inn: string | null) =>
    [student.pledge, form.parent.pledge].map((pledge) =>
      format(pledge, { operator: operatorInPledge(form.operatorWithInn, { shortName: "ООО «Школа»", inn }) })
    );

  for (const pledge of said(ru, "123")) assert.match(pledge, /разрешаю ООО «Школа», ИНН 123, обрабатывать/);
  for (const pledge of said(ru, null)) assert.match(pledge, /разрешаю ООО «Школа» обрабатывать/);
  for (const pledge of said(en, "123")) assert.match(pledge, /I allow ООО «Школа», INN 123, to process/);
  for (const pledge of said(en, null)) assert.match(pledge, /I allow ООО «Школа» to process/);
});

test("доказательства хранятся три года, как сказано в документах", () => {
  assert.equal(CONSENT_PROOF_YEARS, 3);
  assert.equal(consentProofCutoff(new Date("2030-06-15T00:00:00Z")).toISOString(), "2027-06-15T00:00:00.000Z");
});

test("[MOBILE] ученику в настройках — поля вместо фразы: ни имени родителя, ни имени учителя в них нет", () => {
  const stateOf = (rows: ConsentAnswerRow[]) => {
    const { mode, canChange, state, decidedAt } = studentAiConsentOf(rows);

    return [mode, canChange, state, decidedAt?.toISOString().slice(0, 10) ?? null];
  };

  assert.deepEqual(stateOf([]), ["ask", true, "ask", null]);
  assert.deepEqual(stateOf([own()]), ["on", true, "ownYes", "2026-12-27"]);
  assert.deepEqual(stateOf([own(), parent()]), ["on", true, "ownYes", "2026-12-27"]);
  assert.deepEqual(stateOf([parent()]), ["on", true, "parentYes", "2026-12-28"]);
  assert.deepEqual(stateOf([own(no), parent()]), ["off", true, "ownNo", "2026-12-27"]);
  assert.deepEqual(stateOf([own(), parent(withdrawn)]), ["off", false, "parentNo", "2026-12-28"]);
  assert.deepEqual(stateOf([own(), school()]), ["off", false, "parentNo", "2026-12-30"]);
  assert.deepEqual(stateOf([parent(), school({ reason: "under-age" })]), ["off", false, "underAge", "2026-12-30"]);
  assert.deepEqual(Object.keys(studentAiConsentOf([parent(no), school()])), ["mode", "canChange", "state", "decidedAt"]);
});

test("[MOBILE] строка у учителя собирается из ответа сервера: в нём только открытые ответы", () => {
  const context = { texts: ru.teacher, locale: "ru" as const, zone: SCHOOL_ZONE, now: NOW };
  const wire = consentFromRow({
    ai: "on",
    parent: "answered",
    answers: [{ ...parent(), createdAt: daysAgo(3).toISOString() }],
    link: { sentAt: daysAgo(5).toISOString(), sentByName: "Анна Петрова", remindedAt: null }
  });

  assert.equal(consentStateText(wire, "Илья Смирнов", context), consentStateText(consentOf([parent()], sent(5)), "Илья Смирнов", context));
  assert.equal(consentFromRow({ ai: "ask", parent: "not-sent", answers: [], link: null }).link, null);
});
