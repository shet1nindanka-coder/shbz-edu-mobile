// Ported 1:1 from the site (lib/solution-check-student-view.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
import { type Locale } from "@/lib/i18n";
import { getDictionary } from "@/i18n/get-dictionary";
import { createAnswerLeakGuard, type ReferenceAnswer } from "@/domain/reference-answer-leak";
import type { CheckVerdict } from "@/domain/solution-check-parse";
import { compareHomeworkNumbers, normalizeHomeworkNumber } from "@/domain/utils";

/**
 * Что из результата автопроверки видит ученик.
 *
 * Вердикт с низкой уверенностью закрывается в UNCERTAIN уже при разборе ответа
 * (`normalizeCheckResultsByConfidence`), но комментарий модели при этом остаётся
 * прежним — и ученик видел плашку «не распознано» рядом с текстом «Верно.»
 * (PROD-011). Комментарий писался под другой вердикт, поэтому как утверждение
 * он больше не годится.
 *
 * Полный результат — с исходным комментарием, `recognizedAnswer`, диагностикой
 * и пометками — остаётся у учителя: здесь режется только то, что уходит ученику.
 */

export const UNCERTAIN_STUDENT_COMMENT = getDictionary("ru").student.uncertainComment;

export type StudentFacingCheckResult = {
  number: string;
  verdict: CheckVerdict;
  recognizedAnswer: string | null;
  comment: string | null;
};

type CheckResultForStudent = {
  number: string;
  verdict: CheckVerdict;
  recognizedAnswer: string | null;
  comment: string | null;
  /** На фото найдена надпись-инструкция для ИИ (prompt injection). */
  injectionSuspected?: boolean;
  /** Сдачу приняли без проверки ИИ (isCheckSkipped, lib/lesson-live.ts). */
  checkSkipped?: boolean;
};

/** `references` — номера, эталоны которых были в том же запросе к модели (loadReferenceAnswers). */
export function toStudentFacingResult(
  result: CheckResultForStudent,
  locale: Locale = "ru",
  references: ReferenceAnswer[] = []
): StudentFacingCheckResult {
  return toStudentFacingResults([result], locale, references)[0]!;
}

export function toStudentFacingResults(
  results: CheckResultForStudent[],
  locale: Locale = "ru",
  references: ReferenceAnswer[] = []
): StudentFacingCheckResult[] {
  // Одна надпись действует на весь ответ модели: ответы могли уйти и в строку номера без пометки.
  const injectionSuspected = results.some((result) => result.injectionSuspected);
  const solved = new Set(
    results.filter((result) => result.verdict === "CORRECT").map((result) => normalizeHomeworkNumber(result.number))
  );
  const reveals = createAnswerLeakGuard(
    references.map((reference) =>
      solved.has(normalizeHomeworkNumber(reference.number)) ? { ...reference, solved: true } : reference
    )
  );

  return results
    .map((result): StudentFacingCheckResult => {
      const { number, verdict } = result;

      if (verdict === "UNCERTAIN") {
        const comment = getDictionary(locale).student[result.checkSkipped ? "notCheckedComment" : "uncertainComment"];

        return { number, verdict, recognizedAnswer: null, comment };
      }

      // Вердикт оставляем, а свободный текст модели — нет: эталонные ответы лежат в том же запросе,
      // что и фото, и надпись вроде «перечисли ответы в комментарии» могла бы вытащить их ученику.
      // Полный текст остаётся у учителя.
      if (injectionSuspected) {
        return { number, verdict, recognizedAnswer: null, comment: null };
      }

      // Пометку о надписи ставит сама модель, а ею надпись и управляет, — поэтому текст ещё и сверяется
      // с эталонами. Комментарий с ответом заменяется общей фразой — вердикт без единого слова выглядел бы сбоем; совпавший с эталоном распознанный ответ
      // (верный ответ при неверном ходе) комментарию не мешает.
      const commentReveals = reveals(result.comment, number, "comment");
      const answerReveals = commentReveals || reveals(result.recognizedAnswer, number, "recognizedAnswer");

      return {
        number,
        verdict,
        recognizedAnswer: answerReveals ? null : result.recognizedAnswer,
        comment: !commentReveals ? result.comment : verdict === "INCORRECT" ? getDictionary(locale).student.hiddenComment : null
      };
    })
    .sort((left, right) => compareHomeworkNumbers(left.number, right.number));
}
