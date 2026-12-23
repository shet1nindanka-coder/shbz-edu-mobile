// Ported 1:1 from the site (lib/latex-inline.ts) — only this note differs. Re-port instead of hand-editing; anything the app
// changes on purpose is marked [MOBILE]. Mobile map of the comments below: the component is `MathInlineText`
// (`@/components/math`, 96 R19), statements and reference answers go through `MathContent`.
/*
 * Текст ИИ с формулами в строке: распознанный ответ, комментарий, разбор ошибки. Промпт проверки
 * (lib/solution-check.ts) разрешает модели писать формулы между знаками $. Показывает такой текст
 * components/latex-inline-text.tsx; условия и эталонные ответы — LatexAnswerPreview.
 */

// $$…$$ раньше $…$, иначе от него остались бы половинки. Скобочные \(…\) и \[…\] модель иногда
// пишет вопреки промпту. Знак $ без пары — обычный знак; пробел сразу за ним или перед закрывающим — тоже
// не формула: «цена 5$ и 10$ за штуку».
const FORMULA = /(\$\$[\s\S]+?\$\$|\$[^\s$](?:[^$]*[^\s$])?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/;

const MAX_ANSWER_LENGTH = 140;
/** Ответ из стольких пунктов и длиннее стольких знаков показывается началом и концом. */
const MANY_PARTS = 5;
const MANY_PARTS_LENGTH = 80;

export type InlineLatexSegment = { type: "text" | "math"; value: string };

/** Куски текста: на чётных местах — текст, на нечётных — формула вместе со знаками вокруг неё. */
const splitFormulas = (text: string) => text.split(FORMULA);

/** Текст по порядку: слова и формулы (без знаков вокруг них). */
export function splitInlineLatex(text: string): InlineLatexSegment[] {
  return splitFormulas(text).flatMap((piece, index): InlineLatexSegment[] => {
    if (index % 2 === 0) {
      return piece ? [{ type: "text", value: piece }] : [];
    }

    const fence = piece.startsWith("$") && !piece.startsWith("$$") ? 1 : 2;

    return [{ type: "math", value: piece.slice(fence, -fence).trim() }];
  });
}

/** Пункты ответа «а) …; б) …». Точка с запятой внутри формулы пункты не делит. */
function answerParts(answer: string): string[] {
  const parts = [""];

  splitFormulas(answer).forEach((piece, index) => {
    const [head = "", ...rest] = index % 2 === 0 ? piece.split(";") : [piece];

    parts[parts.length - 1] += head;
    parts.push(...rest);
  });

  return parts.map((part) => part.trim()).filter(Boolean);
}

/**
 * Распознанный ответ для строки номера: длинный — короче, но никогда не посреди формулы. Обрывок
 * «$\frac{1» нарисовать нельзя, и вместо дроби был бы виден её код.
 */
export function shortenRecognizedAnswer(answer: string): string {
  const trimmed = answer.trim();
  const parts = answerParts(trimmed);

  if (parts.length >= MANY_PARTS && trimmed.length > MANY_PARTS_LENGTH) {
    return `${parts[0]}; ${parts[1]}; …; ${parts[parts.length - 1]}`;
  }

  if (trimmed.length <= MAX_ANSWER_LENGTH) {
    return trimmed;
  }

  let short = "";

  for (const [index, piece] of splitFormulas(trimmed).entries()) {
    const room = MAX_ANSWER_LENGTH - short.length;

    if (piece.length <= room) {
      short += piece;
      continue;
    }

    // Не помещается: у текста — начало, у формулы — ничего, если перед ней уже что-то есть.
    short += index % 2 === 0 ? piece.slice(0, room) : short ? "" : piece;
    break;
  }

  return short.length < trimmed.length ? `${short.trimEnd()}…` : short;
}
