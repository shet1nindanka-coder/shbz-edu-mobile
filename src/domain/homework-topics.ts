// Ported 1:1 from the site (lib/homework-topics.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/*
 * Темы домашнего задания. В одном ДЗ могут быть номера нескольких тем (решение владельца
 * 01.12.2026). HomeworkAssignment.topicId остаётся «основной» темой — той, из которой
 * больше всего номеров: по ней считается порядковый номер «ДЗ N», а список всех тем
 * собирается из самих номеров. Чистые функции без БД.
 */

type TopicRef = { id: string; title: string };

/**
 * Основная тема набора номеров: тема большинства номеров; при равенстве — та, что встретилась
 * раньше. preferredTopicId оставляет прежнюю основную тему, пока в наборе есть хоть один её
 * номер, — чтобы «ДЗ N» не перескакивало в другую тему от правки набора.
 */
export function pickMainTopicId(numberTopicIds: readonly string[], preferredTopicId?: string | null): string | null {
  if (numberTopicIds.length === 0) {
    return null;
  }

  if (preferredTopicId && numberTopicIds.includes(preferredTopicId)) {
    return preferredTopicId;
  }

  const counts = new Map<string, number>();

  for (const topicId of numberTopicIds) {
    counts.set(topicId, (counts.get(topicId) ?? 0) + 1);
  }

  let best: string | null = null;
  let bestCount = 0;

  // Map хранит порядок вставки: при равенстве побеждает тема, встретившаяся первой.
  for (const [topicId, count] of counts) {
    if (count > bestCount) {
      best = topicId;
      bestCount = count;
    }
  }

  return best;
}

/**
 * Номера ДЗ по темам — для карточки ДЗ ученика, когда тем больше одной (решение владельца
 * 09.12.2026): основная тема первой, остальные в порядке появления номеров, как в подписи ДЗ.
 * Порядок номеров внутри темы сохраняется.
 */
export function groupNumbersByTopic<T extends { topicId: string; topicTitle: string }>(
  mainTopicId: string | null,
  numbers: readonly T[]
): { topicId: string; topicTitle: string; numbers: T[] }[] {
  const groups = new Map<string, { topicId: string; topicTitle: string; numbers: T[] }>();
  const main = mainTopicId ? numbers.find((entry) => entry.topicId === mainTopicId) : undefined;

  if (main) {
    groups.set(main.topicId, { topicId: main.topicId, topicTitle: main.topicTitle, numbers: [] });
  }

  for (const entry of numbers) {
    const group = groups.get(entry.topicId) ?? { topicId: entry.topicId, topicTitle: entry.topicTitle, numbers: [] };

    group.numbers.push(entry);
    groups.set(entry.topicId, group);
  }

  return Array.from(groups.values());
}

/** Все темы ДЗ: основная первой, остальные — в порядке появления номеров, без повторов. */
export function assignmentTopics(main: TopicRef | null, numberTopics: readonly TopicRef[]): TopicRef[] {
  const topics = new Map<string, TopicRef>();

  if (main) {
    topics.set(main.id, main);
  }

  for (const topic of numberTopics) {
    if (!topics.has(topic.id)) {
      topics.set(topic.id, topic);
    }
  }

  return Array.from(topics.values());
}

/** Подпись тем ДЗ одной строкой: «Логарифмы» или «Логарифмы, Проценты». */
export function assignmentTopicsTitle(main: TopicRef | null, numberTopics: readonly TopicRef[]): string {
  return assignmentTopics(main, numberTopics)
    .map((topic) => topic.title)
    .join(", ");
}

function textWords(value: string) {
  return value.toLowerCase().replace(/ё/g, "е").match(/[\p{L}\p{N}]+/gu) ?? [];
}

/**
 * Слово названия темы и слово из просьбы — одно слово в разных падежах: «проценты» и
 * «процентам», «уравнения» и «уравнений». Сравнение по общему началу: у слова названия
 * (именительный падеж) расходится не больше двух последних букв, у слова просьбы — не больше
 * трёх. Короткие слова («с», «на», «ОГЭ») — только точное совпадение.
 */
function sameWord(titleWord: string, textWord: string) {
  if (titleWord === textWord) {
    return true;
  }

  if (titleWord.length < 4 || textWord.length < 4) {
    return false;
  }

  let prefix = 0;

  while (prefix < titleWord.length && prefix < textWord.length && titleWord[prefix] === textWord[prefix]) {
    prefix += 1;
  }

  return prefix >= (titleWord.length <= 4 ? 3 : 4) && titleWord.length - prefix <= 2 && textWord.length - prefix <= 3;
}

/**
 * Темы, названия которых учитель написал в просьбе: «добавь из темы Проценты», «по процентам»,
 * «логарифмические уравнения». Название ищется целиком, слово за словом, в любом падеже.
 * Если одно название — часть другого («Уравнения» внутри «Логарифмические уравнения»), а в
 * просьбе написано длинное, находится только оно: раньше совпадали обе темы, и набор делился
 * между ними поровну (разбор 03.12.2026). Разговорные и сокращённые названия («логарифмы» при
 * теме «Логарифмические уравнения») здесь не угадываются — их разбирает модель.
 */
export function topicsNamedInInstruction<T extends { id: string; title: string }>(instruction: string, topics: readonly T[]): T[] {
  const text = textWords(instruction);
  const spans: { topic: T; start: number; end: number }[] = [];

  for (const topic of topics) {
    const title = textWords(topic.title);

    // Совсем короткие названия («ОГЭ») совпали бы с чем угодно — их не угадываем.
    if (title.length === 0 || title.join(" ").length < 4) {
      continue;
    }

    for (let start = 0; start + title.length <= text.length; start += 1) {
      if (title.every((word, offset) => sameWord(word, text[start + offset]))) {
        spans.push({ topic, start, end: start + title.length });
      }
    }
  }

  const named = new Set(
    spans
      .filter(
        (span) =>
          !spans.some(
            (other) =>
              other.topic !== span.topic &&
              other.start <= span.start &&
              other.end >= span.end &&
              other.end - other.start > span.end - span.start
          )
      )
      .map((span) => span.topic)
  );

  return topics.filter((topic) => named.has(topic));
}

// После кода темы стоит не название, а счёт: «по теме 3 номера», «из темы 2 уровня» — это не код.
const NOT_A_TOPIC_CODE = "(?!\\d|\\s*-?\\s*(?:й|го|му|ом|ем)?\\s*(?:уров|номер|задач|задани|пример|упражнен|штук|шт(?![\\p{L}])|урок|занят|класс|минут|час|раз(?![\\p{L}])))";
const TOPIC_CODE_LIST = "\\d{1,2}(?:\\s*(?:,|и|или)\\s*\\d{1,2})*";
// «тема 12», «темы 5 и 12», «из темы №7», «topic 12».
const TOPIC_CODES_AFTER = new RegExp(
  `(?<![\\p{L}])(?:тем[аыеу]|тем|topics?)(?![\\p{L}])\\s*№?\\s*(${TOPIC_CODE_LIST})${NOT_A_TOPIC_CODE}`,
  "giu"
);
// «12-я тема», «из 12-й темы», «из 12 темы».
const TOPIC_CODES_BEFORE = /(?<![\d\p{L}])(?:(\d{1,2})\s*-?\s*(?:й|я|ю|ой|ая|ую)\s+тем[аыеу]|из\s+(\d{1,2})\s+темы)(?![\p{L}])/giu;

/**
 * Коды тем, которые учитель назвал числом: «тема 12», «из 5 темы». Код темы — первые две цифры
 * номеров этой темы (ТТ в коде ТТУННН), поэтому «5» — это «05». «Дай 2 темы» кодом не считается:
 * число перед словом принимается только с окончанием («12-я тема») или в «из 12 темы».
 */
export function extractNamedTopicCodes(text: string): string[] {
  const codes = new Set<string>();
  const add = (raw: string) => {
    const code = raw.padStart(2, "0");

    if (code !== "00") {
      codes.add(code);
    }
  };

  for (const match of text.matchAll(TOPIC_CODES_AFTER)) {
    for (const raw of match[1].match(/\d{1,2}/g) ?? []) {
      add(raw);
    }
  }

  for (const match of text.matchAll(TOPIC_CODES_BEFORE)) {
    add(match[1] ?? match[2]);
  }

  return Array.from(codes);
}

/** Тема банка для поиска по просьбе учителя: название и код (первые две цифры её номеров). */
export type TopicIndexEntry = { id: string; title: string; code: string | null };

/** Темы, которые учитель назвал прямо: названием (в любом падеже) или кодом. Без БД и без модели. */
export function topicsNamedDirectly<T extends TopicIndexEntry>(text: string, topics: readonly T[]): T[] {
  const byTitle = new Set(topicsNamedInInstruction(text, topics).map((topic) => topic.id));
  const codes = new Set(extractNamedTopicCodes(text));

  return topics.filter((topic) => byTitle.has(topic.id) || (topic.code !== null && codes.has(topic.code)));
}
