// Ported 1:1 from the site (lib/auto-title.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]: a `DisplayZone` replaces the IANA zone name and the
// weekday / time come from the dates.ts tables instead of `Intl`.
import { format, type Locale } from "@/lib/i18n";

import { formatInZone } from "./dates";
import { DEVICE_ZONE, type DisplayZone } from "./time-zone";

/*
 * Автоназвания уроков и подписи ДЗ (решение владельца 08.12.2026).
 *
 * Занятие: «Математика, суббота 18:00» — предмет и время занятия. Темы у учеников одного занятия
 * разные, поэтому темы в названии нет. Без времени — просто «Математика». У занятия с
 * Lesson.autoTitle название собирается при показе — на языке и в поясе того, кто смотрит
 * (решение владельца 09.12.2026; раньше хранилось на языке создателя, и русский ученик видел
 * «Maths, Wednesday 10:18»). В Lesson.title лежит снимок на языке создателя — для журнала,
 * PDF и Telegram. Своё название учителя показывается как есть.
 *
 * ДЗ: «ДЗ 2 · Логарифмы» — номер ДЗ ученика внутри основной темы и сама тема. Такое название в
 * базе не хранится (HomeworkAssignment.title = null) и собирается при показе: номер зависит от
 * порядка выдачи, тему могут переименовать, а читать подпись могут на другом языке.
 *
 * [MOBILE] 102 · 1.10 (owner 02.01.2027): the FIRST homework of a topic has no number — «ДЗ · Логарифмы», then «ДЗ 2 · Логарифмы» (`withoutNumber`).
 */

export type LessonSubjectLabels = { MATH: string; INFORMATICS: string };

/** Тексты автоназвания: `dict.lessonTitle` (есть и в браузере). */
export type LessonTitleTexts = { autoTitle: string; subjects: LessonSubjectLabels };

/** «Математика, суббота 18:00»; без времени — «Математика». */
export function lessonAutoTitle(
  input: { subject: keyof LessonSubjectLabels; startsAt: Date | null },
  texts: LessonTitleTexts,
  locale: Locale,
  zone: DisplayZone = DEVICE_ZONE
): string {
  const subject = texts.subjects[input.subject] ?? texts.subjects.MATH;

  if (!input.startsAt) {
    return subject;
  }

  // [MOBILE] `weekday: "long"` and `hour/minute 2-digit` from the dates.ts tables.
  const weekday = formatInZone(input.startsAt, "weekday", locale, zone) ?? "";
  const time = formatInZone(input.startsAt, "time", locale, zone) ?? "";

  return format(texts.autoTitle, { subject, weekday, time });
}

/**
 * Название занятия для показа. Своё название учителя — как есть; автоназвание (autoTitle) —
 * заново на языке и в поясе зрителя по предмету и времени занятия. Черновик ДЗ (kind HOMEWORK)
 * со своим автоназванием «ДЗ · Тема» не пересобирается: времени у него нет.
 */
export function lessonDisplayTitle(
  lesson: {
    title: string;
    autoTitle?: boolean | null;
    subject?: string | null;
    startsAt: Date | string | null;
    kind?: string | null;
  },
  texts: LessonTitleTexts,
  locale: Locale,
  zone: DisplayZone = DEVICE_ZONE
): string {
  if (!lesson.autoTitle || lesson.kind === "HOMEWORK") {
    return lesson.title;
  }

  const startsAt = lesson.startsAt ? new Date(lesson.startsAt) : null;
  const subject = lesson.subject && lesson.subject in texts.subjects ? (lesson.subject as keyof LessonSubjectLabels) : "MATH";

  return lessonAutoTitle(
    { subject, startsAt: startsAt && !Number.isNaN(startsAt.getTime()) ? startsAt : null },
    texts,
    locale,
    zone
  );
}

/**
 * То же название там, где день и время занятия стоят рядом: автоназвание «Математика, пятница 18:30» повторяло
 * бы их, поэтому остаётся предмет — «Математика». Своё название учителя — как есть.
 */
export function lessonNameNearTime(
  lesson: Parameters<typeof lessonDisplayTitle>[0],
  texts: LessonTitleTexts,
  locale: Locale,
  zone: DisplayZone = DEVICE_ZONE
): string {
  return lessonDisplayTitle(lesson.autoTitle ? { ...lesson, startsAt: null } : lesson, texts, locale, zone);
}

/**
 * Строка занятия в списке учителя: с кем оно — важнее предмета. У автоназванного занятия с одним учеником вместо
 * «Математика» стоит его имя; своё название учителя остаётся, а имя (student) идёт под ним.
 *
 * [MOBILE] The client form (98 R13): the server renders both names (`LessonNaming`), the client never gets the subject.
 */
export function lessonRowName(
  lesson: { autoTitle: boolean; nameNearTime: string },
  studentName: string | null
): { name: string; student: string | null } {
  if (lesson.autoTitle && studentName) {
    return { name: studentName, student: null };
  }

  return { name: lesson.nameNearTime, student: studentName };
}

/**
 * [MOBILE] The site's template without its number: «ДЗ {n} · {topic}» → «ДЗ · {topic}», «ДЗ {n}» → «ДЗ».
 *
 * 102 · 1.10: two «ДЗ 1» of two topics did not say which was given first (Кирилл, Илья, Артём). The first one never has a number, not «while it
 * is alone»: then the second one would rename it, and «вы мне имена переставили» is what round 9 complained of.
 */
function withoutNumber(template: string): string {
  return template.replace(/\s*\{n\}/, "");
}

/**
 * Подпись выданного ДЗ: своё название учителя, а без него — «ДЗ N · Тема» (N — порядок ДЗ
 * ученика внутри основной темы). Без темы — «ДЗ N». [MOBILE] The first of its topic — «ДЗ · Тема», «ДЗ» (102 · 1.10).
 */
export function homeworkLabel(
  assignment: { title: string | null; orderInTopic: number; mainTopicTitle?: string | null },
  texts: { homeworkN: string; homeworkNTopic: string }
): string {
  const own = assignment.title?.trim();

  if (own) {
    return own;
  }

  const topic = assignment.mainTopicTitle?.trim();
  const template = topic ? texts.homeworkNTopic : texts.homeworkN;

  return format(assignment.orderInTopic <= 1 ? withoutNumber(template) : template, { n: assignment.orderInTopic, topic: topic ?? "" });
}

/**
 * Строка тем рядом с подписью ДЗ — только если она что-то добавляет: у ДЗ со своим названием
 * (тем в нём нет) или с номерами нескольких тем. Подпись «ДЗ 2 · Логарифмы» уже называет тему —
 * повторять её («ДЗ 2 · Логарифмы · Логарифмы») не нужно.
 */
export function homeworkLabelTopics(assignment: {
  title: string | null;
  mainTopicTitle?: string | null;
  topicTitle: string;
}): string | null {
  const topics = assignment.topicTitle.trim();

  if (!topics) {
    return null;
  }

  if (assignment.title?.trim() || !assignment.mainTopicTitle?.trim()) {
    return topics;
  }

  return topics === assignment.mainTopicTitle.trim() ? null : topics;
}

/**
 * Подпись ДЗ вместе с темами одной строкой — для списков, где тем отдельно не видно:
 * «ДЗ 2 · Логарифмы», «ДЗ 2 · Логарифмы, Дроби», «Повторение · Логарифмы»; [MOBILE] the first one «ДЗ · Логарифмы, Дроби».
 */
export function homeworkLabelWithTopics(
  assignment: { title: string | null; orderInTopic: number; mainTopicTitle?: string | null; topicTitle: string },
  texts: { homeworkN: string; homeworkNTopic: string }
): string {
  const own = assignment.title?.trim();
  const topics = assignment.topicTitle.trim();

  if (own) {
    return topics ? `${own} · ${topics}` : own;
  }

  // Номер считается по основной теме, а темы называем все.
  return homeworkLabel({ ...assignment, mainTopicTitle: topics || assignment.mainTopicTitle }, texts);
}

/**
 * Номер каждого ДЗ ученика внутри его основной темы: первое ДЗ по теме — 1, следующее — 2.
 * На входе все ДЗ одного ученика; порядок — по времени выдачи (как в lib/platform-data.ts).
 */
export function homeworkOrderByTopic(assignments: readonly { id: string; topicId: string; createdAt: Date | string }[]) {
  // [MOBILE] `createdAt` may be an ISO string (mock rows).
  const time = (value: Date | string) => new Date(value).getTime();
  const sorted = [...assignments].sort(
    (left, right) => time(left.createdAt) - time(right.createdAt) || left.id.localeCompare(right.id)
  );
  const counters = new Map<string, number>();
  const orders = new Map<string, number>();

  for (const assignment of sorted) {
    const order = (counters.get(assignment.topicId) ?? 0) + 1;
    counters.set(assignment.topicId, order);
    orders.set(assignment.id, order);
  }

  return orders;
}

/** Автоназвание черновика ДЗ, пока подбор не нашёл тему, и после: «ДЗ · Логарифмы». */
export function homeworkDraftAutoTitle(mainTopicTitle: string | null, texts: { draftAutoTitle: string; draftAutoTitleNoTopic: string }) {
  const topic = mainTopicTitle?.trim();

  return topic ? format(texts.draftAutoTitle, { topic }) : texts.draftAutoTitleNoTopic;
}
