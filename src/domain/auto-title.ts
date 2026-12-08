// Ported 1:1 from the site (lib/auto-title.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]: a `DisplayZone` replaces the IANA zone name and the
// weekday / time come from the dates.ts tables instead of `Intl`.
import { format, type Locale } from "@/lib/i18n";

import { formatInZone } from "./dates";
import { DEVICE_ZONE, type DisplayZone } from "./time-zone";

/*
 * Автоназвания уроков и подписи ДЗ (решение владельца 08.12.2026).
 *
 * Урок: «Математика, суббота 18:00» — предмет и время занятия. Темы у учеников одного занятия
 * разные, поэтому темы в названии урока нет. Без времени — просто «Математика»; когда время
 * назначат или перенесут, автоназвание пересчитывается (Lesson.autoTitle). Название хранится в
 * базе на языке и в поясе того, кто создал или перенёс урок, как обычные данные.
 *
 * ДЗ: «ДЗ 2 · Логарифмы» — номер ДЗ ученика внутри основной темы и сама тема. Такое название в
 * базе не хранится (HomeworkAssignment.title = null) и собирается при показе: номер зависит от
 * порядка выдачи, тему могут переименовать, а читать подпись могут на другом языке.
 */

export type LessonSubjectLabels = { MATH: string; INFORMATICS: string };

/** «Математика, суббота 18:00»; без времени — «Математика». */
export function lessonAutoTitle(
  input: { subject: keyof LessonSubjectLabels; startsAt: Date | null },
  texts: { autoTitle: string; subjects: LessonSubjectLabels },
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
 * Подпись выданного ДЗ: своё название учителя, а без него — «ДЗ N · Тема» (N — порядок ДЗ
 * ученика внутри основной темы). Без темы — «ДЗ N».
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

  return topic
    ? format(texts.homeworkNTopic, { n: assignment.orderInTopic, topic })
    : format(texts.homeworkN, { n: assignment.orderInTopic });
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
 * «ДЗ 2 · Логарифмы», «ДЗ 2 · Логарифмы, Дроби», «Повторение · Логарифмы».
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
