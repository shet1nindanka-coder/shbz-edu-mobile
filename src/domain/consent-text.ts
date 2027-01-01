// Ported 1:1 from the site (lib/legal/consent-text.ts). Re-port instead of hand-editing; anything the app changes on purpose is marked
// [MOBILE]:
// - `zone: DisplayZone` stands in the place of the IANA name, `shortDay` of the dates.ts tables in the place of `Intl`;
// - the links carry `SITE_HOST`: the app has no address of its own; the mock and, later, the server make them;
// - `consentFromRow` — what comes over the wire (ISO strings, the open answers only) as the rules read it;
// - a date of today or yesterday is said in words in every sentence of the staff (test people, round 9): «Родителю напомнили сегодня». The pupil's own
//   sentence keeps its date;
// - `studentConsentLine` — the sentence of the pupil's settings from the fields of `StudentAiConsent`;
// - not ported: `newStudentParentMessage` — the server gives the link, the message is built here (`parentMessage`, 100 R24).
//
// The words are legal texts (`dict.consent.*`): never shortened, never built by a screen of its own.
import { getDictionary } from "@/i18n/get-dictionary";
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locale";

import {
  aiMode,
  aiRefusal,
  canStudentAllowAi,
  consentPath,
  openAnswer,
  studentAiConsentOf,
  withoutAnswer,
  type AiMode,
  type ConsentAnswerRow,
  type ConsentLinkRow,
  type ParentState,
  type SchoolOffReason,
  type StudentConsentState
} from "./consent";
import { formatDayMonth, shortDay } from "./dates";
import { guessNameGender, splitPersonName } from "./person-name";
import { SITE_HOST } from "./site-host";
import { zonedDayNumber, type DisplayZone } from "./time-zone";

/*
 * Согласие словами: строка состояния у учителя (страница ученика и «Согласия родителей»), строка в настройках ученика и
 * готовые сообщения родителю. Чистые функции, тесты — tests/consent.test.ts.
 */

type TeacherTexts = Dictionary["consent"]["teacher"];

/** Everything the lines read about one pupil (the site's `StudentConsent`). */
export type StudentConsent = {
  /** Можно ли нейросеть. */
  ai: AiMode;
  /** Ответил ли родитель. */
  parent: ParentState;
  rows: readonly ConsentAnswerRow[];
  link: ConsentLinkRow | null;
};

type WireAnswer = Omit<ConsentAnswerRow, "createdAt" | "endedAt" | "endedReason"> & { createdAt: string };
type WireLink = { sentAt: string | null; sentByName: string | null; remindedAt: string | null };

const dateOf = (iso: string | null) => (iso === null ? null : new Date(iso));

/** [MOBILE] A row of `StudentConsentsPage` or a `StudentConsentView`: only open answers travel. */
export function consentFromRow(row: {
  ai: AiMode;
  parent: ParentState;
  answers: readonly WireAnswer[];
  link: WireLink | null;
}): StudentConsent {
  return {
    ai: row.ai,
    parent: row.parent,
    rows: row.answers.map((answer) => ({ ...answer, createdAt: new Date(answer.createdAt), endedAt: null, endedReason: null })),
    link: row.link && { sentAt: dateOf(row.link.sentAt), sentByName: row.link.sentByName, remindedAt: dateOf(row.link.remindedAt) }
  };
}

type TextContext = {
  texts: TeacherTexts;
  locale: Locale;
  zone: DisplayZone;
  now: Date;
  /** Рядом с именем уже стоит плашка «с нейросетью» или «без нейросети»: строка этого не повторяет. */
  chip?: boolean;
};

/** [MOBILE] «сегодня», «вчера» — in the day of the device; null — an older date. */
function dayInWords(date: Date, { locale, zone, now }: TextContext): string | null {
  const days = zonedDayNumber(now, zone) - zonedDayNumber(date, zone);
  const words = getDictionary(locale).planner.common.days;

  return days === 0 ? words.today : days === 1 ? words.yesterday : null;
}

/** «28 дек.»; у далёкой даты — с годом. [MOBILE] Сегодняшняя и вчерашняя — словом. */
function shortDate(date: Date, context: TextContext) {
  return dayInWords(date, context) ?? shortDay(date, context.locale, context.zone, context.now);
}

/** [MOBILE] A sentence with its `{date}`. «on today» is no English: before a word the preposition of the template goes. */
function dated(template: string, date: Date, context: TextContext, values: Record<string, string> = {}) {
  const text = dayInWords(date, context) === null ? template : template.replace("on {date}", "{date}");

  return format(text, { ...values, date: shortDate(date, context) });
}

/** «Мария Смирнова, 28 дек.» — и точка в конце одна, даже если месяц сокращён с точкой. */
function sentence(parts: (string | null | false)[]) {
  const text = parts.filter(Boolean).join(", ");

  return text.endsWith(".") ? text : `${text}.`;
}

const isFemale = (name: string) => guessNameGender(name) === "female";

/** Кто разрешил или выключил нейросеть, если это не ответ родителя: о нём говорит parentText. */
function aiText({ rows, ai }: StudentConsent, studentName: string, context: TextContext): string | null {
  const t = context.texts.states;
  const when = (answer: ConsentAnswerRow) => sentence([shortDate(answer.createdAt, context)]);
  const refusal = aiRefusal(rows);

  if (refusal?.givenBy === "school") {
    const gender = guessNameGender(refusal.signerName);
    const text = gender === "female" ? t.schoolFemale : gender === "male" ? t.schoolMale : t.schoolUnknown;

    return format(text, {
      name: refusal.signerName,
      when: when(refusal),
      why: refusal.reason === "under-age" ? (isFemale(studentName) ? t.underAgeFemale : t.underAgeMale) : t.parentAsked
    });
  }

  if (refusal?.givenBy === "student") {
    return format(isFemale(studentName) ? t.ownNoFemale : t.ownNoMale, { when: when(refusal) });
  }

  // Дальше — только согласие: его видно по плашке, а кто его дал, важно на странице ученика.
  if (refusal || context.chip || openAnswer(rows, "parent")?.aiAllowed) {
    return null;
  }

  const own = openAnswer(rows, "student");

  if (own) {
    return format(isFemale(studentName) ? t.ownYesFemale : t.ownYesMale, { when: when(own) });
  }

  return ai === "ask" ? (isFemale(studentName) ? t.askFemale : t.askMale) : null;
}

/** Что известно об ответе родителя. */
function parentText({ parent, rows, link }: StudentConsent, context: TextContext): string {
  const t = context.texts.states;
  const answer = openAnswer(rows, "parent");

  const refusal = aiRefusal(rows);

  if (answer) {
    if (answer.withdrawal) {
      return dated(t.withdrawn, answer.createdAt, context);
    }

    // Нейросеть выключил другой — об этом сказала первая фраза, и «Нейросеть: можно» рядом с ней спорило бы. А «нельзя» от
    // родителя сказать надо: включит школа обратно — она останется выключенной.
    const ai = !answer.aiAllowed ? t.aiNo : refusal ? "" : t.aiYes;

    return format(t.parent, {
      who: sentence([answer.signerName, shortDate(answer.createdAt, context), answer.studentDevice && t.viaDevice]),
      ai: context.chip && refusal?.givenBy !== "school" ? "" : ai
    }).trim();
  }

  if (parent === "not-sent" || !link?.sentAt) {
    return refusal?.reason === "parent-asked" ? t.notSentByLink : t.notSent;
  }

  const { sentAt, sentByName, remindedAt } = link;

  if (remindedAt && remindedAt >= sentAt) {
    return dated(t.reminded, remindedAt, context);
  }

  const name = sentByName ?? "";
  const gender = guessNameGender(name);

  return dated(gender === "female" ? t.sentFemale : gender === "male" ? t.sentMale : t.sentUnknown, sentAt, context, { name });
}

/** «Нейросеть: можно, ученик разрешил её сам 27 дек. Родитель ещё не ответил». */
export function consentStateText(consent: StudentConsent, studentName: string, context: TextContext): string {
  return [aiText(consent, studentName, context), parentText(consent, context)].filter(Boolean).join(" ");
}

/** Что учитель может сделать: id — ответ, который он видит. */
export type ConsentActions = {
  /** Выключить нейросеть этому ученику: против ещё никто, кроме, может быть, его самого — свой отказ он снимет сам. */
  canTurnOff: boolean;
  /** Её выключила школа — можно включить обратно; почему выключала, скажет окно. */
  schoolOff: { id: string; reason: SchoolOffReason } | null;
  /** Родитель ответил: отменить, если отвечал не он. */
  parentAnswerId: string | null;
  /** Родитель отвечал и раньше: с отменой снова будет в силе тот ответ — «можно» или «нельзя». */
  cancelRestores: "allowed" | "refused" | null;
  /** С отменой нейросеть останется без разрешения, и написанное ею сотрётся (cancelConsentAnswer). */
  cancelErases: boolean;
};

export function consentActions({ ai, rows }: StudentConsent, now = new Date()): ConsentActions {
  const school = openAnswer(rows, "school");
  const answer = openAnswer(rows, "parent");
  const after = answer ? withoutAnswer(rows, answer, now) : rows;
  const before = answer ? openAnswer(after, "parent") : null;

  return {
    canTurnOff: canStudentAllowAi(rows),
    schoolOff: school && { id: school.id, reason: school.reason === "under-age" ? "under-age" : "parent-asked" },
    parentAnswerId: answer?.id ?? null,
    cancelRestores: before && (before.aiAllowed ? "allowed" : "refused"),
    cancelErases: ai === "on" && aiMode(after) !== "on"
  };
}

/** Ученику в настройках: можно ли нейросеть и кто так решил. */
export function studentConsentText(
  rows: readonly ConsentAnswerRow[],
  texts: Dictionary["consent"]["settings"],
  locale: Locale,
  zone: DisplayZone,
  now: Date = new Date()
): string {
  const { state, decidedAt } = studentAiConsentOf(rows);

  return studentConsentLine({ state, decidedAt }, texts, locale, zone, now);
}

/** [MOBILE] The same sentence from the fields of `StudentAiConsent`. */
export function studentConsentLine(
  { state, decidedAt }: { state: StudentConsentState; decidedAt: Date | string | null },
  texts: Dictionary["consent"]["settings"],
  locale: Locale,
  zone: DisplayZone,
  now: Date | number = Date.now()
): string {
  return format(texts[state], { date: decidedAt === null ? "" : formatDayMonth(decidedAt, locale, zone, now) });
}

/** Сообщение родителю: ребёнок назван по имени, без фамилии. */
export function parentMessage(texts: TeacherTexts, studentName: string, link: string, kind: "link" | "reminder"): string {
  return format(kind === "reminder" ? texts.reminder : texts.message, { name: splitPersonName(studentName).first, link });
}

/** Полный адрес личной ссылки: его пересылают в мессенджере, поэтому — с публичным именем сайта. The link is the right to answer. */
export function consentUrl(token: string) {
  return `https://${SITE_HOST}${consentPath(token)}`;
}
