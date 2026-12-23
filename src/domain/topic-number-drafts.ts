// Ported 1:1 from the site (lib/topic-number-drafts.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
// [MOBILE] `NumberTexts` is exported for the store of `src/services/number-drafts`.
/*
 * Набранные, но не сохранённые условия и ответы номеров (components/topic-answer-manager.tsx). «Сохранить изменения»
 * темы собирает страницу заново, и текст в полях номеров молча пропадал (тестировщики, 23.12.2026). Теперь он ждёт в
 * памяти вкладки и возвращается в поле — и после сохранения темы, и после захода на «Просмотр». Сам он не
 * сохраняется: недописанное условие увидели бы ученики, а с ответом сверяется ИИ. Чистые функции, тесты —
 * tests/topic-number-drafts.test.ts.
 */

export type NumberTexts = {
  id: string;
  savedConditionLatex: string | null;
  draftConditionLatex: string;
  savedAnswerLatex: string | null;
  draftAnswerLatex: string;
};

export type NumberDrafts = ReadonlyMap<string, { condition: string | null; answer: string | null }>;

/** В поле не то, что на сервере. Стёртое — тоже: само сохранённое удаляют в «⋯», а до тех пор это видно по пометке. */
export function isUnsavedText(draft: string, saved: string | null) {
  return draft.trim() !== (saved?.trim() ?? "");
}

/** Что из набранного ещё не сохранено; нечего помнить — null. */
export function collectNumberDrafts(items: readonly NumberTexts[]): NumberDrafts | null {
  const drafts = new Map<string, { condition: string | null; answer: string | null }>();

  for (const item of items) {
    const condition = isUnsavedText(item.draftConditionLatex, item.savedConditionLatex) ? item.draftConditionLatex : null;
    const answer = isUnsavedText(item.draftAnswerLatex, item.savedAnswerLatex) ? item.draftAnswerLatex : null;

    if (condition !== null || answer !== null) {
      drafts.set(item.id, { condition, answer });
    }
  }

  return drafts.size > 0 ? drafts : null;
}

/** Возвращает набранное в поля. Номера, которых в теме больше нет, пропадают вместе с черновиком. */
export function restoreNumberDrafts<T extends NumberTexts>(items: readonly T[], drafts: NumberDrafts | null | undefined): T[] {
  return items.map((item) => {
    const draft = drafts?.get(item.id);

    return draft
      ? {
          ...item,
          draftConditionLatex: draft.condition ?? item.draftConditionLatex,
          draftAnswerLatex: draft.answer ?? item.draftAnswerLatex
        }
      : item;
  });
}
