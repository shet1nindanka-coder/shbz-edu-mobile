// Ported 1:1 from the site (lib/number-suggest.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/*
 * Подсказки поиска номера в шапке: человек набирает первые цифры — под полем сразу видны номера,
 * которые с них начинаются, с темой и уровнем. Чистые правила; каркас банка (темы и номера без
 * условий) приходит из кэша, поэтому на набранную цифру банк из базы не читается.
 */
import { numberLevel } from "./number-level";
import { normalizeHomeworkNumber } from "./numbers";

export type NumberSuggestTopic = {
  id: string;
  title: string;
  homeworkNumbers: readonly { number: string }[];
};

export type NumberSuggestion = {
  /** Номер, как записан в задачнике (с ведущими нулями). */
  number: string;
  topicId: string;
  topicTitle: string;
  /** Уровень сложности из кода ТТУННН; null — номер другого формата. */
  level: number | null;
};

export const NUMBER_SUGGEST_LIMIT = 6;

/** Что набрано: только цифры, не длиннее 20. null — искать нечего. */
export function parseNumberQuery(raw: string | null | undefined): string | null {
  const query = (raw ?? "").trim();

  return /^\d{1,20}$/.test(query) ? query : null;
}

/**
 * Номера, которые начинаются с набранного. Сначала те, что начинаются с него как записаны: «51» —
 * это тема 51, а не «051001» темы 05, хотя без ведущего нуля тот тоже начинается на 51. Следом — те,
 * что совпадают без ведущих нулей: «1023» находит «001023». Ноль, набранный самим человеком, не
 * отбрасывается: «021» — это 021001, а не 211 (отзывы тестировщиков 24.12.2026). В каждой части точное совпадение первым
 * (Enter сразу открывает его), остальные — в порядке банка. Один и тот же номер в двух темах
 * показывается один раз, в первой теме по порядку: туда же ведёт страница номера у ученика.
 */
export function suggestNumbers(
  topics: readonly NumberSuggestTopic[],
  rawQuery: string | null | undefined,
  limit = NUMBER_SUGGEST_LIMIT
): NumberSuggestion[] {
  const query = parseNumberQuery(rawQuery);

  if (!query || limit <= 0) {
    return [];
  }

  // Набрано с нуля — ищем только как набрано: «0» и «021» находят номера, записанные с нуля.
  const looseQuery = query.startsWith("0") ? "" : query;
  const seen = new Set<string>();
  const asWritten: NumberSuggestion[] = [];
  const withoutZeros: NumberSuggestion[] = [];

  for (const topic of topics) {
    for (const { number } of topic.homeworkNumbers) {
      const normalized = normalizeHomeworkNumber(number);
      const direct = number.startsWith(query);

      if (seen.has(normalized) || !(direct || (looseQuery && normalized.startsWith(looseQuery)))) {
        continue;
      }

      seen.add(normalized);

      const suggestion = { number, topicId: topic.id, topicTitle: topic.title, level: numberLevel(number) };
      const part = direct ? asWritten : withoutZeros;

      if (direct ? number === query : normalized === looseQuery) {
        part.unshift(suggestion);
      } else if (part.length < limit) {
        // Место под точное совпадение, которое может встретиться дальше по банку, отрежет общий предел.
        part.push(suggestion);
      }
    }
  }

  return [...asWritten.slice(0, limit), ...withoutZeros].slice(0, limit);
}

/**
 * Номера по соседству, когда на набранное ничего нет: «021004» — такого номера нет, но есть 021001–021003.
 * Отбрасываем цифры с конца, пока что-нибудь не найдётся. Одна цифра — уже не «по соседству».
 */
export function suggestNearNumbers(
  topics: readonly NumberSuggestTopic[],
  rawQuery: string | null | undefined,
  limit = NUMBER_SUGGEST_LIMIT
): NumberSuggestion[] {
  const query = parseNumberQuery(rawQuery);

  if (!query) {
    return [];
  }

  for (let length = query.length - 1; length >= 2; length -= 1) {
    const found = suggestNumbers(topics, query.slice(0, length), limit);

    if (found.length > 0) {
      return found;
    }
  }

  return [];
}
