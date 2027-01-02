// Ported 1:1 from the site (lib/homework-label.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
import { homeworkLabel, homeworkLabelWithTopics } from "./auto-title";
import { type Locale } from "@/lib/i18n";
import { getDictionary } from "@/i18n/get-dictionary";
import { DEFAULT_LOCALE } from "@/lib/i18n/locale";

export { homeworkLabelTopics } from "./auto-title";

/**
 * Подпись выданного ДЗ: своё название учителя или «ДЗ N · Тема» — N по порядку ДЗ ученика внутри
 * основной темы (lib/auto-title.ts). [MOBILE] The first of a topic has no number: «ДЗ · Тема» (102 · 1.10).
 */
export function homeworkAssignmentLabel(
  assignment: { title: string | null; orderInTopic: number; mainTopicTitle?: string | null },
  locale: Locale = DEFAULT_LOCALE
) {
  return homeworkLabel(assignment, getDictionary(locale).common);
}

/** Подпись ДЗ с темами одной строкой — там, где тем отдельно не видно (списки, календарь). */
export function homeworkAssignmentLabelWithTopics(
  assignment: { title: string | null; orderInTopic: number; mainTopicTitle?: string | null; topicTitle: string },
  locale: Locale = DEFAULT_LOCALE
) {
  return homeworkLabelWithTopics(assignment, getDictionary(locale).common);
}
