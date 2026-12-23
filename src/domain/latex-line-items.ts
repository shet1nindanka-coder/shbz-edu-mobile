// Ported 1:1 from the site (lib/latex-line-items.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/*
 * Разбиение строки условия на пункты по меткам «а)», «Б)», «1)», «2.» вне формул.
 * Каждый пункт рендерится неразрывным inline-block: целиком переносится на новую
 * строку, а внутри себя (max-w-full) переносится по словам — карточку не растягивает.
 */

export type LineItemsResult = {
  items: string[];
  labeled: boolean;
};

// Скобочная форма метки — «а)», «10)»: однозначна и распознаётся в любом месте строки.
const PAREN_LABEL_PATTERN = /^(?:[А-ЯЁа-яёA-Za-z]|\d{1,2})\)/;
// Точечная форма — «а.», «10.»: в прозе совпадает с концом предложения («…получится 10.»)
// и сокращениями («и т. д.»), поэтому в середине строки признаётся меткой только когда
// сама строка начинается с точечной метки (то есть это явное перечисление «1. … 2. …»).
const DOT_LABEL_PATTERN = /^(?:[А-ЯЁа-яёA-Za-z]|\d{1,2})\.(?=\s|$)/;
// Метка внутри \text{…}: «\text{А)}», «\text{ 1) }» и т.п.
const TEXT_LABEL_PATTERN = /^\\text\{\s*(?:[А-ЯЁа-яёA-Za-z]|\d{1,2})(?:\)|\.)/;
// Метка внутри display-формулы: за ней должно идти содержимое пункта. «\le 1.» или «… x.»
// в конце формулы — точка в конце предложения, а не метка.
const MATH_LABEL_PATTERN = /^(?:[А-ЯЁа-яёA-Za-z]|\d{1,2})(?:\)|\.(?=\s))\s*\S/;

export function splitLineIntoItems(line: string): LineItemsResult {
  const boundaries: number[] = [];
  const startsWithDotLabel = DOT_LABEL_PATTERN.test(line);
  let inMath = false;

  for (let i = 0; i < line.length; i++) {
    if (line[i] === "$") {
      inMath = !inMath;
      continue;
    }

    // Метка внутри $…$ — не метка; метка не в начале слова — тоже.
    if (inMath || (i > 0 && !/\s/.test(line[i - 1]))) {
      continue;
    }

    const slice = line.slice(i, i + 5);

    if (PAREN_LABEL_PATTERN.test(slice) || ((i === 0 || startsWithDotLabel) && DOT_LABEL_PATTERN.test(slice))) {
      boundaries.push(i);
    }
  }

  if (boundaries.length === 0) {
    return { items: [line], labeled: false };
  }

  if (boundaries[0] !== 0) {
    boundaries.unshift(0);
  }

  const items: string[] = [];

  for (let b = 0; b < boundaries.length; b++) {
    const item = line.slice(boundaries[b], boundaries[b + 1] ?? line.length).trim();

    if (item) {
      items.push(item);
    }
  }

  return { items, labeled: true };
}

/** Знак препинания вплотную за формулой: «$90^\circ$, …». */
const PUNCTUATION_AFTER_MATH = /^[.,;:!?)]+/;
/**
 * Формулы, внутрь которых знак не поставить: «%» — комментарий до конца строки, «\» в конце склеился бы со знаком,
 * а после \over и подобных он ушёл бы в знаменатель.
 */
const NO_MARK_INSIDE = /(^|[^\\])%|\\$|\\(?:over|atop|above|choose|brace|brack)(?![a-zA-Z])/;

export type InlineMathSegment = { type: "text"; value: string } | { type: "math"; value: string; mark: string };

/**
 * Строка условия по порядку: текст и формулы $…$ (без знаков вокруг). mark — знак препинания вплотную за формулой:
 * перенос строки между формулой и текстом браузер разрешает, и на телефоне запятая начинала новую строку
 * («равен 90°» — «, AC = 8»). Показывать формулу вместе со знаком — withMark.
 */
export function splitInlineMath(line: string): InlineMathSegment[] {
  const segments: InlineMathSegment[] = [];

  for (const part of line.split(/(\$[^$]+\$)/g)) {
    if (part.length > 2 && part.startsWith("$") && part.endsWith("$")) {
      segments.push({ type: "math", value: part.slice(1, -1), mark: "" });
      continue;
    }

    const formula = segments[segments.length - 1];
    let text = part;

    if (formula?.type === "math" && !NO_MARK_INSIDE.test(formula.value)) {
      formula.mark = part.match(PUNCTUATION_AFTER_MATH)?.[0] ?? "";
      text = part.slice(formula.mark.length);
    }

    if (text) {
      segments.push({ type: "text", value: text });
    }
  }

  return segments;
}

/**
 * Формула со знаком препинания внутри — так он не отрывается от неё. Неразрывный символ движки здесь не учитывают,
 * а с nowrap длинная формула не переносилась и вылезала за карточку (замеры в Chromium и WebKit 22.12.2026).
 * Кегль и рубленый шрифт — чтобы знак выглядел, как в тексте вокруг. Именно \hbox: его KaTeX не принимает ни
 * показателем степени, ни аргументом, поэтому оборванные «x^» и «\frac{1}» остаются ошибкой, а не забирают знак себе.
 */
export function withMark(math: string, mark: string): string {
  return mark ? `${math}\\hbox{\\footnotesize\\textsf{${mark}}}` : math;
}

// Конец предложения (или заголовка-надписи «Решите:») — после него перенос строки
// считается осмысленным. Допускаются закрывающие кавычки/скобки после знака.
const SENTENCE_END_PATTERN = /[.!?…:;]["»')\]]*$/;

/*
 * Склейка «мягких» переносов строк в прозе условия. Задачники приходят из PDF
 * с типографскими переносами посреди предложения (и даже с пустой строкой между
 * половинами фразы) — без склейки каждая строка рендерится отдельным абзацем.
 * Перенос сохраняется, только если предыдущая строка закончила предложение
 * (SENTENCE_END_PATTERN) либо граничит с display-формулой ($$…$$ или \[…\]);
 * иначе он заменяется пробелом. Внутренность display-формул не трогается.
 */
export function mergeSoftWrappedLines(source: string): string {
  const stash: string[] = [];
  const shielded = source.replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]/g, (match) => {
    stash.push(match);
    return `\u0000${stash.length - 1}\u0000`;
  });

  const merged = shielded.replace(/[ \t]*\n[\s]*/g, (lineBreak, offset: number) => {
    const before = shielded.slice(0, offset);
    const prevLine = before.slice(before.lastIndexOf("\n") + 1).trimEnd();
    const nextChar = shielded[offset + lineBreak.length] ?? "";

    if (!prevLine || SENTENCE_END_PATTERN.test(prevLine) || prevLine.endsWith("\u0000") || nextChar === "\u0000") {
      return lineBreak;
    }

    return " ";
  });

  return merged.replace(/\u0000(\d+)\u0000/g, (_, index: string) => stash[Number(index)] ?? "");
}

/*
 * Разбиение содержимого display-формулы ($$…$$) на пункты по тем же меткам,
 * но только на верхнем уровне: не внутри групп {…} и не внутри окружений
 * \begin{…}…\end{…} (системы уравнений, матрицы). Каждый пункт рендерится
 * отдельной формулой и переносится на новую строку целиком.
 */
export function splitMathIntoItems(math: string): LineItemsResult {
  const boundaries: number[] = [];
  let braceDepth = 0;
  let envDepth = 0;
  // Глубина круглых скобок: «a)» внутри (x + a) — закрывающая скобка выражения,
  // а не метка пункта. Без этого \ln(x + a) резался на «ParseError a)».
  let parenDepth = 0;

  for (let i = 0; i < math.length; i++) {
    const char = math[i];
    const escaped = i > 0 && math[i - 1] === "\\";

    if (char === "{" && !escaped) {
      braceDepth += 1;
      continue;
    }

    if (char === "}" && !escaped) {
      braceDepth = Math.max(0, braceDepth - 1);
      continue;
    }

    if (char === "(" && !escaped) {
      parenDepth += 1;
      continue;
    }

    if (char === ")" && !escaped && parenDepth > 0) {
      parenDepth -= 1;
      continue;
    }

    if (char === "\\") {
      if (math.startsWith("\\begin{", i)) {
        envDepth += 1;
      } else if (math.startsWith("\\end{", i)) {
        envDepth = Math.max(0, envDepth - 1);
      } else if (
        braceDepth === 0 &&
        envDepth === 0 &&
        (i === 0 || /\s/.test(math[i - 1])) &&
        TEXT_LABEL_PATTERN.test(math.slice(i, i + 14))
      ) {
        // Метка, завёрнутая в \text{А)} на верхнем уровне — тоже граница пункта.
        boundaries.push(i);
      }

      continue;
    }

    if (braceDepth > 0 || envDepth > 0 || parenDepth > 0) {
      continue;
    }

    if (i > 0 && !/\s/.test(math[i - 1])) {
      continue;
    }

    if (MATH_LABEL_PATTERN.test(math.slice(i, i + 8))) {
      boundaries.push(i);
    }
  }

  if (boundaries.length === 0) {
    return { items: [math], labeled: false };
  }

  if (boundaries[0] !== 0) {
    boundaries.unshift(0);
  }

  const items: string[] = [];

  for (let b = 0; b < boundaries.length; b++) {
    const item = math.slice(boundaries[b], boundaries[b + 1] ?? math.length).trim();

    if (item) {
      items.push(item);
    }
  }

  return { items, labeled: true };
}
