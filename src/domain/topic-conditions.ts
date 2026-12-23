// Ported 1:1 from the site (lib/topic-conditions.ts) — only this note differs. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]. `TopicConditions` of the API types is the wire form (with a
// `conditions` field): import this module by path.
/** Условия номеров темы: id номера → LaTeX (null — условия у номера нет). */
export type TopicConditions = Record<string, string | null>;

/**
 * Ответ /api/teacher/topics/conditions. null — условия не загрузились. Сбой базы сервер отдаёт пустым набором с
 * кодом 200, а у темы с номерами он пустым не бывает: каждый номер в нём есть, хотя бы с null.
 */
export function topicConditionsFrom(payload: unknown, numbersCount: number): TopicConditions | null {
  const conditions = (payload as { conditions?: TopicConditions } | null)?.conditions;

  return conditions && (numbersCount === 0 || Object.keys(conditions).length > 0) ? conditions : null;
}
