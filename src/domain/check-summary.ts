/**
 * [MOBILE] The one line that says how a check of a homework has ended: «Верно: 204 · Перерешать: 207 · На фото не нашли: 211».
 * The page of the homework and the bell say it with the same words, the first time and a week later: it is made of the check and
 * of the marks as they are NOW, so nothing in it argues with the colours of the tiles, and no unsolved number is passed over in
 * silence. No React; unit-tested in tests/domain-check-summary.test.ts.
 */
import type { HomeworkNumberStatus } from "@/domain/enums";
import { keepTogether } from "@/domain/keep-together";
import { format } from "@/lib/i18n/format";

/** More numbers than this do not make a line. */
const NUMBERS_SHOWN = 6;

/** `m.studentWork.check`; every text but `more` holds {numbers}. */
export type CheckSummaryTexts = {
  correct: string;
  /** Right, but the number is yellow: not on the first try. */
  counted: string;
  redo: string;
  teacher: string;
  missing: string;
  /** «ещё {n}» */
  more: string;
};

export type CheckSummary = {
  tone: "success" | "warning";
  text: string;
  /** It names a yellow number: «Засчитано не с первого раза» is said already. */
  counted: boolean;
};

export type CheckedNumber = {
  homeworkNumberId: string;
  number: string;
  verdict: "CORRECT" | "INCORRECT" | "UNCERTAIN";
  /** UNCERTAIN alone: the mark the number had when the device first saw the verdict (`keepCheckRecord`). */
  markedAs?: HomeworkNumberStatus | null;
};
export type MarkedNumber = { homeworkNumberId: string; number: string; status: HomeworkNumberStatus | null };

const isCounted = (status: HomeworkNumberStatus | null) => status === "GREEN" || status === "YELLOW";

/**
 * «Проверит учитель» is said until he has: a solved number waits for nobody, and a mark that has changed since the verdict is his
 * answer — «не решено» he has set means «do it again». A number that was red before and is red after his look cannot be told
 * apart: the server sends the mark alone, not when it was set.
 */
export function waitsForVerdict(result: Pick<CheckedNumber, "verdict" | "markedAs">, status: HomeworkNumberStatus | null): boolean {
  return result.verdict === "UNCERTAIN" && !isCounted(status) && (result.markedAs === undefined || result.markedAs === status);
}

/**
 * A verdict is said only while the mark of its number agrees with it: a teacher, a lesson or a later check may have changed it.
 * The numbers the photos had nothing about are the unsolved ones without a verdict: a solved one is not looked for, or «Все номера
 * решены» stood under a yellow «на фото не нашли». More than six of them are not listed (a large homework is handed in by parts,
 * «Осталось 45 из 50» stands beside), but `askedId` always is — the number that was open when the photos were handed in, whose
 * verdict the student waits for.
 *
 * Null — nothing to say: the check has read no number at all (`results` is empty, the site has a sentence for it), or every
 * verdict has been overruled since.
 */
export function checkSummary(
  results: readonly CheckedNumber[],
  numbers: readonly MarkedNumber[],
  t: CheckSummaryTexts,
  askedId: string | null = null,
): CheckSummary | null {
  if (results.length === 0) return null;
  const statusOf = new Map(numbers.map((entry) => [entry.homeworkNumberId, entry.status]));
  const checked = new Set(results.map((result) => result.homeworkNumberId));
  const withVerdict = (verdict: CheckedNumber["verdict"], agrees: (status: HomeworkNumberStatus | null) => boolean) =>
    results.filter((result) => {
      const status = statusOf.get(result.homeworkNumberId);
      return result.verdict === verdict && status !== undefined && agrees(status);
    });

  const notFound = numbers.filter((entry) => !checked.has(entry.homeworkNumberId) && !isCounted(entry.status));
  const missing = notFound.length > NUMBERS_SHOWN ? notFound.filter((entry) => entry.homeworkNumberId === askedId) : notFound;

  const counted = part(withVerdict("CORRECT", (status) => status === "YELLOW"), t.counted, t.more);
  const good = [part(withVerdict("CORRECT", (status) => status === "GREEN"), t.correct, t.more), counted];
  const rest = [
    part(withVerdict("INCORRECT", (status) => !isCounted(status)), t.redo, t.more),
    part(
      results.filter((result) => {
        const status = statusOf.get(result.homeworkNumberId);
        return status !== undefined && waitsForVerdict(result, status);
      }),
      t.teacher,
      t.more,
    ),
    part(missing, t.missing, t.more),
  ];
  // The dot stays with the part before it: no line begins with it.
  const text = [...good, ...rest].filter((entry) => entry !== null).join("\u00a0· ");
  if (text === "") return null;
  return { tone: rest.every((entry) => entry === null) ? "success" : "warning", text, counted: counted !== null };
}

function part(entries: readonly { number: string }[], text: string, more: string): string | null {
  if (entries.length === 0) return null;
  const numbers = entries.map((entry) => entry.number);
  const rest = numbers.length - NUMBERS_SHOWN;
  const shown = rest > 1 ? [...numbers.slice(0, NUMBERS_SHOWN), format(more, { n: rest })] : numbers;
  // «Верно:» does not stay behind without its first number, nor «не» without «нашли».
  return format(text, { numbers: shown.map(keepTogether).join(", ") }).replace(/( ?)(\S+): /, (_, gap: string, word: string) => `${gap && "\u00a0"}${word}:\u00a0`);
}
