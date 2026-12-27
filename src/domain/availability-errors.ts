// Ported 1:1 from the site (lib/availability-errors.ts) — only this header differs. Re-port instead of hand-editing.
/*
 * Почему узел или источник монитора доступности не ответил — на языке панели. В базе и в Telegram причины лежат
 * русскими (lib/availability-sources.ts, lib/availability-check.ts), поэтому здесь перевод при показе: он
 * действует и на старые проверки. Незнакомый текст (ошибка соединения от самого узла) остаётся как есть.
 */

export type AvailabilityErrorTexts = {
  noConnection: string;
  certificate: string;
  noResults: string;
  fewNodes: string;
  fewRuNodes: string;
  noAnswer: string;
};

const FRAGMENTS: [RegExp, keyof AvailabilityErrorTexts][] = [
  [/нет соединения/g, "noConnection"],
  [/сертификат(?=:|$|\))/g, "certificate"],
  [/узлы не вернули результатов/g, "noResults"],
  [/ответило мало узлов: (\d+) из (\d+)/g, "fewNodes"],
  [/ответило мало российских узлов: (\d+) из (\d+)/g, "fewRuNodes"],
  [/источники не ответили|нет ответа/g, "noAnswer"]
];

export function availabilityErrorText(raw: string, texts: AvailabilityErrorTexts): string {
  return FRAGMENTS.reduce(
    (text, [pattern, key]) =>
      text.replace(pattern, (_, n?: string, total?: string) =>
        texts[key].replace("{n}", String(n)).replace("{total}", String(total))
      ),
    raw
  );
}
