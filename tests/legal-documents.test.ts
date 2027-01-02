// Ported from the site (tests/legal-documents.test.ts): the same cases against the copied documents (`src/lib/legal`). Left out: the footer's
// CSS, the cookies, the licence file and the reads of the site's sources.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/crypto.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { CONSENT_PROOF_YEARS } from "@/domain/legal-acceptance";
import { SESSION_TTL_DAYS } from "@/domain/session-lifetime";
import { WHITEBOARD_KEEP_AFTER_MS, WHITEBOARD_PDF_KEEP_MS } from "@/domain/whiteboard";
import { LOCALE_COOKIE_MAX_AGE_SECONDS } from "@/lib/i18n/locale";
import { LEGAL_SLUGS, isLegalSlug, legalDocument, legalDocuments, movedLegalSlug } from "@/lib/legal";
import { CONSENT_VERSION } from "@/lib/legal/documents/consent";
import { RECOMMENDATION_NOTICE } from "@/lib/legal/documents/recommendations";
import { AI_MIN_AGE, BACKUP_DAYS, DEFAULT_LEGAL_FACTS, PROCESSORS, isNamedVendorModel, type LegalFacts } from "@/lib/legal/facts";
import { OPERATOR, missingOperatorFields, type Operator } from "@/lib/legal/operator";
import { daysRu, hoursRu, versionDate, yearsRu } from "@/lib/legal/text";
import type { LegalBlock, LegalCard, LegalDocument, LegalDocumentSlug } from "@/lib/legal/types";
import { defaultSiteSettings } from "@/mock/fixtures";

/*
 * Юридические документы: тексты против закона и против кода. Документ, который обещает то, чего сайт не делает, —
 * новая претензия, поэтому сроки, получатели и cookie сверяются здесь с константами.
 */

const DAY_MS = 86_400_000;

/** sha256 of the whole document with the site's default facts, first 16 digits: slug, version, print. */
const FINGERPRINTS: [LegalDocumentSlug, string, string][] = [
  ["privacy", "2027-01-01", "a734621bd209e856"],
  ["consent", "2027-01-01", "f7f88d37c5bcc82f"],
  ["terms", "2027-01-01", "01706b55f392730d"],
  ["recommendations", "2026-12-27", "d2361a644afba4bc"]
];

/** Все реквизиты вписаны. */
const FULL_OPERATOR: Operator = {
  ...OPERATOR,
  inn: "0000000000",
  ogrn: "0000000000000",
  legalAddress: "г. Город, ул. Улица, д. 1",
  privacyEmail: "privacy@example.com"
};

const cardText = (card: LegalCard) => [card.title, ...card.rows.map(({ label, text }) => `${label}: ${text}`)].join("\n");

function blockText(block: LegalBlock): string {
  if (typeof block === "string") {
    return block;
  }

  return "list" in block ? block.list.join("\n") : block.cards.map(cardText).join("\n");
}

/** Документ целиком, как его видит читатель. */
function documentText(document: LegalDocument) {
  return [
    document.title,
    ...(document.preamble ?? []).map(blockText),
    ...document.sections.flatMap((section) => [section.title, ...section.blocks.map(blockText)])
  ].join("\n");
}

const textOf = (slug: LegalDocumentSlug, facts: Partial<LegalFacts> = {}) =>
  documentText(legalDocument(slug, { ...DEFAULT_LEGAL_FACTS, ...facts }, FULL_OPERATOR));

function cardsOf(slug: LegalDocumentSlug, sectionTitle: string): LegalCard[] {
  const section = legalDocument(slug, DEFAULT_LEGAL_FACTS, FULL_OPERATOR).sections.find(({ title }) => title === sectionTitle);

  assert.ok(section, `${slug}: нет раздела «${sectionTitle}»`);

  return section.blocks.flatMap((block) => (typeof block === "object" && "cards" in block ? block.cards : []));
}

const rowOf = (card: LegalCard, label: string) => card.rows.find((row) => row.label === label)?.text ?? "";

test("документов четыре, каждый собирается, ссылки ведут на существующие, в тексте нет мусора", () => {
  assert.deepEqual(LEGAL_SLUGS, ["privacy", "consent", "terms", "recommendations"]);

  for (const document of legalDocuments(DEFAULT_LEGAL_FACTS, FULL_OPERATOR)) {
    const text = documentText(document);

    assert.match(document.version, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(document.sections.length > 0, document.slug);
    assert.doesNotMatch(text, /undefined|NaN|\[object|null/, document.slug);
    assert.doesNotMatch(text, /\[указать/, document.slug);

    for (const [, href] of text.matchAll(/\]\((\/[^)\s]+)\)/g)) {
      assert.ok(isLegalSlug(href.replace("/legal/", "")), `${document.slug}: ссылка ${href}`);
    }
  }
});

test("документы короткие: политика — несколько минут чтения, правила рекомендаций — один экран", () => {
  const limits: Record<LegalDocumentSlug, number> = { privacy: 10_200, consent: 4_450, terms: 4_100, recommendations: 1_800 };

  for (const slug of LEGAL_SLUGS) {
    const { length } = textOf(slug);

    assert.ok(length <= limits[slug], `${slug}: ${length} знаков, предел ${limits[slug]}`);
  }
});

test("ни бумаги, ни паспорта, ни подписанного договора: ничего этого школа не просит и не хранит", () => {
  for (const slug of LEGAL_SLUGS) {
    const text = textOf(slug);

    // «Просим не подписывать лист» — о фамилии на фото, это можно.
    assert.doesNotMatch(text, /бумаг|бумаж|распечат|паспорт|подпись|подписан|письменн\S* соглас/i, slug);
    // «Договорённость об обучении» — основание учёбы, а «договор об обучении» читался бы как подписанный документ.
    assert.doesNotMatch(text, /договор(а|у|ом|е)? (об обучении|на обучение|оказания)/i, slug);
  }

});

test("вписанный реквизит стоит в каждом документе, невписанный не показывается, и пометок на его месте нет", () => {
  const bare: Operator = { ...OPERATOR, inn: null, ogrn: null, legalAddress: null, privacyEmail: null };

  for (const slug of LEGAL_SLUGS) {
    const text = documentText(legalDocument(slug, DEFAULT_LEGAL_FACTS, bare));

    assert.match(textOf(slug), /образовании», ИНН 0000000000, ОГРН 0000000000000, адрес: г\. Город/, slug);
    assert.match(text, /«Инновации в образовании»(?!,)/, slug);
    assert.doesNotMatch(text, /\[указать|null/, slug);
  }

  // Писать о данных есть куда и без отдельного ящика: на общую почту школы.
  assert.ok(documentText(legalDocument("privacy", DEFAULT_LEGAL_FACTS, bare)).includes(OPERATOR.email));
  assert.deepEqual(missingOperatorFields(bare), ["inn", "ogrn", "legalAddress", "privacyEmail"]);
  assert.deepEqual(missingOperatorFields(FULL_OPERATOR), []);
});

test("лицензия на образовательную деятельность в недостающие реквизиты не входит", () => {
  // Есть ли она, говорит владелец: напоминание «впишите лицензию» намекало бы, что она есть.
  assert.ok(!missingOperatorFields({ ...OPERATOR, educationLicense: null }).includes("educationLicense"));
});

/*
 * Приказ Роскомнадзора от 06.10.2023 № 149, п. 1 и 2 требований, слово в слово. Константы здесь не подставлять:
 * тест сверяет текст сайта с приказом, а не сам с собой.
 */
const ORDER_149_NOTICE = "На информационном ресурсе применяются рекомендательные технологии";
const ORDER_149_DETAILS =
  'На информационном ресурсе при применении информационных технологий предоставления информации осуществляется сбор, систематизация и анализ сведений, относящихся к предпочтениям пользователей сети "Интернет", находящихся на территории Российской Федерации';

test("рекомендательные технологии: обе фразы приказа № 149 дословно", () => {
  const page = textOf("recommendations");

  assert.ok(page.includes(`${ORDER_149_NOTICE}.`), "на странице нет первой фразы");
  assert.ok(page.includes(`${ORDER_149_DETAILS}.`), "на странице нет второй фразы");
  // Что ещё требует ч. 1 и 2 ст. 10.2-2 149-ФЗ: виды сведений, откуда они, как идёт подбор, кто отвечает и почта.
  assert.match(page, /Источник один — сама платформа/);
  assert.match(page, /privacy@example\.com/);
  assert.match(page, /Инновации в образовании/);
});

test("первая фраза приказа — в самом документе и в константе, которую показывает подвал", () => {
  assert.equal(RECOMMENDATION_NOTICE, ORDER_149_NOTICE);
});

test("политика: у каждой цели названы люди, данные, основание, срок и порядок удаления", () => {
  const purposes = cardsOf("privacy", "Какие данные, зачем и на какой срок");

  assert.deepEqual(
    purposes.map(({ title }) => title),
    [
      "Учёба на платформе",
      "Проверка решений и подбор заданий нейросетью",
      "Ответы о согласии",
      "Связь с родителями",
      "Работа учителей",
      "Безопасность и разбор сбоев"
    ]
  );

  for (const purpose of purposes) {
    assert.deepEqual(
      purpose.rows.map(({ label }) => label),
      ["Чьи данные", "Какие", "Основание", "Сколько храним", "Как удаляем"],
      purpose.title
    );
    assert.ok(
      purpose.rows.every(({ text }) => text.trim().length > 0),
      purpose.title
    );
  }

  // IP-адрес и браузер ответившего в самом ответе не хранятся (решение 26.12.2026).
  assert.doesNotMatch(cardText(purposes[2]!), /IP|браузер/i);

  // Учёба — по договорённости с родителем, нейросеть — только с согласия.
  assert.match(rowOf(purposes[0]!, "Основание"), /Договорённость об обучении/);
  assert.match(rowOf(purposes[1]!, "Основание"), /^Согласие/);
  assert.match(rowOf(purposes[1]!, "Чьи данные"), new RegExp(`с ${AI_MIN_AGE} лет`));
});

test("политика называет то, о чём раньше молчала", () => {
  const privacy = textOf("privacy");

  assert.match(privacy, /признаках списывания/);
  assert.match(privacy, /Журнал звонков/);
  assert.match(privacy, /Имя и фамилия ответившего/);
  assert.match(privacy, /заметки ученика к задачам нейросети не передаём/);
  assert.match(privacy, /Telegram\. .*без имён, логинов и IP-адресов/);
  assert.match(privacy, /live\.shbz-edu\.ru и turn\.shbz-edu\.ru/);
});

test("получатели данных: облако, посредник и разработчик нейросети — и больше никто", () => {
  const recipients = cardsOf("privacy", "Кто получает данные");

  assert.deepEqual(
    recipients.map(({ title }) => title),
    ["ООО «Яндекс.Облако»", "ИП Баринбойм Андрей Николаевич (сервис ProxyAPI)", "OpenAI (США)"]
  );
  assert.match(rowOf(recipients[1]!, "Реквизиты"), /ИНН 341003016406, ОГРНИП 319344300057640, 403840/);
  // Сколько хранят запросы они — по их открытым правилам (ссылки — в тексте).
  assert.match(rowOf(recipients[1]!, "Сколько хранит"), /не дольше, чем нужно, чтобы их выполнить: \[запись запросов\]\(https:\/\/proxyapi\.ru\/privacy\) школа не включает/);
  assert.match(rowOf(recipients[2]!, "Сколько хранит"), /^\[До 30 дней\]\(https:\/\/developers\.openai\.com\//);

  // В согласии — те же лица: согласиться можно только на того, кто назван.
  for (const { name, requisites } of Object.values(PROCESSORS)) {
    assert.ok(textOf("consent").includes(name), `в согласии нет получателя ${name}`);
    assert.ok(!requisites || textOf("consent").includes(requisites), `в согласии нет реквизитов ${name}`);
  }

  for (const slug of LEGAL_SLUGS) {
    assert.doesNotMatch(textOf(slug), /Vercel|Cloudflare|OpenRouter|Google/i, slug);
  }

});

test("получатель совпадает с выбранной моделью: чужую политика не называет, а показывает пометку", () => {
  assert.equal(isNamedVendorModel("gpt-6.1-sol"), true);
  assert.equal(isNamedVendorModel("openai/gpt-6.2-sol"), true);
  assert.equal(isNamedVendorModel(""), true);
  assert.equal(isNamedVendorModel("claude-opus-5"), false);
  assert.equal(isNamedVendorModel("google/gemini-3"), false);
  assert.match(textOf("privacy", { aiVendorMatches: false }), /\[указать разработчика нейросети/);
  // Сроки OpenAI чужой модели не приписываем.
  assert.doesNotMatch(textOf("privacy", { aiVendorMatches: false }), /OpenAI|openai/);
});

test("сроки в политике — те же, что в коде", () => {
  const facts = DEFAULT_LEGAL_FACTS;
  const privacy = textOf("privacy");

  assert.equal(facts.photoRetentionDays, defaultSiteSettings().photoRetentionDays);
  assert.equal(facts.completedChecksKept, defaultSiteSettings().completedChecksKept);
  assert.equal(facts.sessionDays, SESSION_TTL_DAYS);
  assert.equal(facts.whiteboardHours, WHITEBOARD_KEEP_AFTER_MS / 3_600_000);
  assert.equal(facts.whiteboardPdfDays, WHITEBOARD_PDF_KEEP_MS / DAY_MS);
  assert.equal(facts.consentProofYears, CONSENT_PROOF_YEARS);
  assert.equal(facts.settingsCookieDays, (LOCALE_COOKIE_MAX_AGE_SECONDS * 1000) / DAY_MS);
  assert.equal(facts.backupDays, BACKUP_DAYS);

  for (const phrase of [
    "Фото и снимки решений — 365 дней",
    "через 1 час после занятия, её копия в PDF — через 7 дней",
    "Пока ответ действует и ещё 3 года",
    "Журнал действий — 90 дней, журналы сервера — до 90 дней",
    "Ночные копии базы — 30 последних, снятые вручную — до 90 дней",
    "до 400 дней",
    "Вход действует 30 дней после последнего захода"
  ]) {
    assert.ok(privacy.includes(phrase), `в политике нет «${phrase}»`);
  }
});

test("подбор без согласия: правила рекомендаций, политика и согласие говорят одно и то же, что и код", () => {
  const page = textOf("recommendations");

  assert.match(page, /Если есть \[согласие на нейросеть\]\([^)]+\) — отметки и ошибки по темам/);
  assert.match(page, /Без согласия — только просьба учителя/);
  assert.doesNotMatch(page, /только для ученика, за которого есть|задания подберёт учитель\./);
  assert.match(textOf("privacy"), /Уже решённые из списка убирает сама платформа/);
  // Учителю сказано, кому выключить нейросеть и чего не писать в просьбе.
  assert.match(textOf("terms"), /Если ученику нет 14 лет, учитель сразу выключает ему нейросеть/);
  assert.match(textOf("terms"), /Пока согласия на нейросеть нет, в просьбе к подбору пишите только о задачах/);
});

test("путь данных за границу назван целиком, а «не обучать» — обещание OpenAI, а не школы", () => {
  for (const slug of ["privacy", "consent"] as const) {
    assert.match(textOf(slug), /через (прокси-)?серверы в Европе/, slug);
    assert.match(textOf(slug), /обещает не обучать на (них|запросах) свои модели/i, slug);
  }
});

test("после отзыва: политика и согласие одинаково говорят, что сотрётся, а что останется", () => {
  const [learning, ai] = cardsOf("privacy", "Какие данные, зачем и на какой срок");

  // На одном согласии держится только это — оно и живёт, пока согласие действует (eraseAiTraces).
  assert.match(rowOf(ai!, "Сколько храним"), /^Служебный разбор ошибок, пояснения к наборам, пометки о списывании и резюме — пока действует согласие на нейросеть/);
  assert.match(rowOf(learning!, "Какие"), /отметки, комментарии к решениям и вид ошибки/);

  for (const slug of ["privacy", "consent"] as const) {
    const text = textOf(slug);

    assert.match(text, /резюме, пояснения к наборам, пометки о списывании и служебный разбор ошибок (платформа сотрёт|удаляются)/i, slug);
    assert.match(text, /Отметки, комментарии к решениям и вид ошибки (останутся|остаются): это учёба/, slug);
    // Отказ не ждёт никого, а разрешает ученик сам, без родителя.
    assert.match(text, /Отказ и отзыв действуют сразу/, slug);
    assert.match(text, /ученик с 14 лет.*(при входе|когда входит) в свой кабинет/i, slug);
    // Подбор идёт и без согласия, но нейросеть тогда не знает об ученике ничего (lib/planner-student.ts).
    assert.match(text, /сведений об ученике.*только просьба учителя и задачи/, slug);
  }
});

test("отметку по проверке нейросетью ставит платформа, учитель может изменить: так везде, где об этом речь", () => {
  assert.match(textOf("privacy"), /Отметку по итогу проверки ставит платформа, учитель может её изменить/);
  assert.match(textOf("consent"), /Отметку по итогу проверки нейросетью ставит платформа\. Учитель её видит, может изменить/);
  assert.match(textOf("terms"), /Отметку по её проверке ставит платформа, учитель может её изменить/);
});

test("политика следует за настройками, а согласие и правила — постоянный текст", () => {
  assert.match(textOf("privacy", { photoRetentionDays: 180 }), /Фото и снимки решений — 180 дней/);
  assert.match(textOf("privacy", { completedChecksKept: 20 }), /потом остаются 20 последних/);
  assert.match(textOf("privacy", { sessionDays: 7 }), /Вход действует 7 дней/);

  // Уборка выключена — политика не обещает срок, которого нет.
  const endless = textOf("privacy", { photoRetentionDays: 0, auditRetentionDays: 0 });
  assert.match(endless, /Фото и снимки решений — столько же/);
  assert.doesNotMatch(endless, /пока хранятся фото/);
  assert.match(endless, /автоматическое удаление выключено/);

  const changed: Partial<LegalFacts> = {
    photoRetentionDays: 30,
    completedChecksKept: 5,
    auditRetentionDays: 0,
    sessionDays: 7,
    aiVendorMatches: false
  };

  for (const slug of ["consent", "terms", "recommendations"] as const) {
    assert.equal(textOf(slug, changed), textOf(slug), `${slug}: текст изменился от настроек под той же датой редакции`);
  }
});

test("согласие: обе части предметны, нейросеть — по желанию, есть срок и отзыв", () => {
  const consent = textOf("consent");
  const [learning, ai] = cardsOf("consent", "На что я соглашаюсь");

  for (const part of [learning!, ai!]) {
    for (const label of ["Зачем", "Какие данные", "Что с ними делают", "Кто получает"]) {
      assert.ok(rowOf(part, label).length > 0, `${part.title}: нет строки «${label}»`);
    }
  }

  assert.match(ai!.title, /по желанию/);
  assert.match(consent, /Нейросеть можно не выбирать\. Тогда решения проверяет учитель/);

  // Всё, что уходит нейросети, названо поимённо; чего она не получает — тоже.
  for (const data of [
    /Фото решений и снимки доски/,
    /отметки и ошибки/,
    /скорость решения/,
    /посещаемость/,
    /даты, темы и итоги прошедших занятий и заданий/,
    /заметки учителей/,
    /просьба к подбору/,
    /пол, определённый по имени/
  ]) {
    assert.match(rowOf(ai!, "Какие данные"), data);
  }

  assert.match(rowOf(ai!, "Какие данные"), /Имя, фамилию, логин и заметки ученика к задачам платформа не передаёт/);
  // Имя из заметок учителя вырезает studentRequestJson, но не всякое: об этом сказано прямо.
  assert.match(rowOf(ai!, "Какие данные"), /из заметок и просьб учителей имя, фамилию и логин вырезает\. Уменьшительное имя она не узнаёт/);
  assert.match(rowOf(ai!, "Зачем"), /признаки списывания/);
  assert.match(rowOf(ai!, "Что с ними делают"), /через серверы в Европе — в США\. США не входят в перечень/);
  assert.match(rowOf(ai!, "С какого возраста"), /ребёнку уже есть 14/);
  assert.match(consent, /Передумать можно в любой день: ученику — в настройках кабинета, родителю — по той же ссылке, через учителя/);
  assert.match(consent, /занятия продолжатся/);
  assert.match(consent, /в течение 30 дней удалит его учётную запись/);
  // Снимок доски забирает и чужие записи, но не тех, за кого нет согласия: сказано везде, где о нём идёт речь.
  for (const slug of ["privacy", "consent", "terms"] as const) {
    assert.match(textOf(slug), /в том числе чужие записи/, slug);
    assert.match(textOf(slug), /запис(и|ей) учеников без согласия на (неё|нейросеть) и фото, которые положил учитель/, slug);
  }
  // Правила в согласии не подтверждаются: с 01.09.2025 согласие оформляется отдельно (ч. 1 ст. 9 152-ФЗ).
  assert.doesNotMatch(consent, /ознакомлен|принимаю|правил/i);
});

test("правила: коротко о входе, проверке, запретах и жалобах; ребёнок ничего не принимает", () => {
  const terms = textOf("terms");

  assert.match(terms, /Логин и пароль нельзя давать никому, кроме родителя/);
  assert.match(terms, /отчёт об учёбе даст учитель/);
  assert.match(terms, /Нейросеть ошибается/);
  assert.match(terms, /Последнее слово за учителем/);
  assert.match(terms, /«Ваню» и «Машу» не узнаёт/);
  assert.match(terms, /остаются его работами/);
  assert.match(terms, /В течение 24 часов/);
  assert.match(terms, /ни ему, ни родителю принимать ничего не нужно/);
  // Обязательство, под которым учитель ставит галочку при первом входе (app/consent).
  assert.match(terms, /Разглашать их и использовать для другого нельзя/);
  // Денег здесь нет: цена, оплата и возврат — в условиях обучения.
  assert.doesNotMatch(terms, /₽|руб|стоимост|неустойк|штраф/i);
  // И согласия на обработку данных правила не дают — оно отдельно.
  assert.doesNotMatch(terms, /да[её]т? согласие на обработку|соглаша\S+ на обработку/i);
});

test("старые адреса форм для печати ведут на новые документы", () => {
  assert.equal(movedLegalSlug("parent-consent"), "consent");
  assert.equal(movedLegalSlug("parent-terms"), "terms");
  assert.equal(movedLegalSlug("constructor"), null);
  assert.equal(isLegalSlug("parent-consent"), false);
});

test("числа словами", () => {
  assert.equal(daysRu(1), "1 день");
  assert.equal(daysRu(3), "3 дня");
  assert.equal(daysRu(11), "11 дней");
  assert.equal(daysRu(365), "365 дней");
  assert.equal(daysRu(1, "genitive"), "1 дня");
  assert.equal(daysRu(3, "genitive"), "3 дней");
  assert.equal(daysRu(90, "genitive"), "90 дней");
  assert.equal(hoursRu(1), "1 час");
  assert.equal(yearsRu(1), "1 год");
  assert.equal(yearsRu(3), "3 года");
  assert.equal(yearsRu(5), "5 лет");
  // Пробел перед «г.» в Intl — неразрывный.
  assert.equal(versionDate("2026-12-28").replace(/\s/g, " "), "28 декабря 2026 г.");
  assert.equal(versionDate("2026-12-28", "en"), "28 December 2026");
});

test("[MOBILE] документы — слово в слово сайта: копия не правлена, постоянные сроки собраны верно", () => {
  // The texts come with `npm run sync:i18n -- <site repo>`; `facts.ts` is a hand port. Another fingerprint after a resync is right when the
  // site has changed a document — with a new date of its version — and wrong in every other case.
  const print = (slug: LegalDocumentSlug) =>
    createHash("sha256").update(JSON.stringify(legalDocument(slug))).digest("hex").slice(0, 16);

  assert.deepEqual(
    LEGAL_SLUGS.map((slug) => [slug, legalDocument(slug).version, print(slug)]),
    FINGERPRINTS
  );
  assert.equal(legalDocument("consent").version, CONSENT_VERSION);
});
