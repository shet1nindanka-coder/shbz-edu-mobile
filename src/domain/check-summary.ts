/**
 * [MOBILE] The one line that says how a check of a homework has ended: «Верно: 204 · Перерешать: 207 · Ещё сдать: 211».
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
  /** To be solved again: the check says so, or the teacher where the check had left it to him. */
  redo: string;
  /** The statement itself is broken: nothing to solve again, and nothing to hand in. */
  broken: string;
  teacher: string;
  /** The number that was open when the photos were handed in, alone of many that are left: the check has not seen it. */
  missing: string;
  /** Every number that is left, when all of them are named: who hands in one of three does not think that his photo is bad. */
  left?: string;
  /** «ещё {n}» */
  more: string;
};

/** One thing the check has said, with the colour its numbers have on the tiles; `waiting` — with the teacher, `muted` — of no mark. */
export type CheckSummaryLine = {
  tone: HomeworkNumberStatus | "waiting" | "muted";
  text: string;
  /** The line is of numbers that are the student's move: the first of them, for a press on the line. */
  opens?: string;
};

export type CheckSummary = {
  tone: "success" | "warning";
  /** All of it in one line, as the bell has it. */
  text: string;
  /** The same, thing by thing. */
  lines: readonly CheckSummaryLine[];
  /** It names a yellow number: «Засчитано не с первого раза» is said already. */
  counted: boolean;
};

export type CheckedNumber = {
  homeworkNumberId: string;
  number: string;
  verdict: "CORRECT" | "INCORRECT" | "UNCERTAIN";
  /** INCORRECT alone: its statement cannot be read (a formula in it is broken), so the mistake is not the student's. */
  broken?: boolean;
  /** UNCERTAIN alone, all of them kept by `keepCheckRecord`: the mark the number had when the device first saw the verdict. */
  markedAs?: HomeworkNumberStatus | null;
  /** When the check that has left the number to the teacher ended. */
  leftAt?: string;
  /** The row of the number as it was read last while it told of no mark: when it was written, and the deadline in it. */
  row?: { at: string | null; due: string | null };
  /** He has marked it since: the row of the number was written after the check. */
  looked?: boolean;
  /** The student has had a note there since: a note writes the same row, so its time says nothing any more. */
  noted?: boolean;
};
export type MarkedNumber = {
  homeworkNumberId: string;
  number: string;
  status: HomeworkNumberStatus | null;
  /** The homework has got it since the check (`keepCheckRecord`): no photo could hold it, and what the line names is not all that is left. */
  later?: boolean;
  /**
   * It is not solved, and its statement cannot be read (a formula in it is broken): whatever the check has said or has not, there is nothing for the
   * student to hand in.
   */
  broken?: boolean;
  /** Its mark has changed since the device first saw the check: somebody has marked it, also when it is the same again. */
  marked?: boolean;
  /**
   * These photos had nothing about it, and an earlier check of this homework has come back with it unsolved (`keepCheckRecord`): it has been handed in, so
   * it is to be solved again, not «still to be handed in».
   */
  redo?: boolean;
};

const isCounted = (status: HomeworkNumberStatus | null) => status === "GREEN" || status === "YELLOW";

/**
 * «Проверит учитель» is said until he has: a solved number waits for nobody, and a mark that has changed since the verdict is his
 * answer — «не решено» he has set means «do it again». The homework tells the mark of a number and not when it was set, so of one
 * that was red already when the device first saw the verdict its own page is asked (`numbersToAsk`): the row was written after the
 * check — `looked`. With a note of the student in that row it cannot be told, and the number goes on waiting.
 */
export function waitsForVerdict(result: Pick<CheckedNumber, "verdict" | "markedAs" | "looked">, status: HomeworkNumberStatus | null): boolean {
  return result.verdict === "UNCERTAIN" && !isCounted(status) && !result.looked && (result.markedAs === undefined || result.markedAs === status);
}

/**
 * The numbers the photos had nothing about, as far as the line names them, and whether that is all that is left (`allNamed`): then they are
 * simply not handed in yet. One that was handed in before and came back is not among them: it is to be solved again («Ещё сдать: 113» stood over the very
 * number whose card said «Перерешай» — Даша and Саша, round 10). One rule for the line over the numbers and for the card of each of them (`missingKind`). One with a broken statement is not
 * among them: «Ещё сдать: 220» asked for the very number whose card said «Ошибка в условии, не у тебя» (Илья, round 9).
 */
export function missingNumbers(
  results: readonly Pick<CheckedNumber, "homeworkNumberId">[],
  numbers: readonly MarkedNumber[],
  askedId: string | null,
): { missing: readonly MarkedNumber[]; allNamed: boolean } {
  const checked = new Set(results.map((result) => result.homeworkNumberId));
  const notFound = numbers.filter((entry) => !entry.later && !entry.broken && !entry.redo && !checked.has(entry.homeworkNumberId) && !isCounted(entry.status));
  const listed = notFound.length <= NUMBERS_SHOWN;
  return {
    missing: listed ? notFound : notFound.filter((entry) => entry.homeworkNumberId === askedId),
    allNamed: listed && numbers.every((entry) => !entry.later || isCounted(entry.status)),
  };
}

/**
 * A verdict is said only while the mark of its number agrees with it: a teacher, a lesson or a later check may have changed it.
 * A number the check has left to the teacher and he has marked «не решено» is to be solved again like one the check itself has judged
 * wrong: with three red tiles the line named two (Саша, round 7). So is one that an earlier check of this homework has judged and these photos do not
 * hold (`MarkedNumber.redo`).
 *
 * The numbers the photos had nothing about are the unsolved ones without a verdict: a solved one is not looked for, or «Все номера
 * решены» stood under a yellow «на фото не нашли». Named all of them they are «Ещё сдать: 113, 120». More than six are not listed (a
 * large homework is handed in by parts, «Осталось 45 из 50» stands beside), but `askedId` always is — the number that was open when
 * the photos were handed in, whose verdict the student waits for: «На фото не нашли: 120», for it is not all that is left. Nor is it
 * when the teacher has given another number since the check.
 *
 * An unsolved number whose statement is broken has one line, «Ошибка в условии: 220», whatever else would be said of it — unless it is with the
 * teacher: then he has its solution.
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
  const asked = numbers.filter((entry) => !entry.later);
  const statusOf = new Map(asked.map((entry) => [entry.homeworkNumberId, entry.status]));
  const withVerdict = (verdict: CheckedNumber["verdict"], agrees: (status: HomeworkNumberStatus | null) => boolean) =>
    results.filter((result) => {
      const status = statusOf.get(result.homeworkNumberId);
      return result.verdict === verdict && status !== undefined && agrees(status);
    });

  const { missing, allNamed } = missingNumbers(results, numbers, askedId);

  const waiting = results.filter((result) => {
    const status = statusOf.get(result.homeworkNumberId);
    return status !== undefined && waitsForVerdict(result, status);
  });
  const wrong = withVerdict("INCORRECT", (status) => !isCounted(status));
  const waits = new Set(waiting.map((result) => result.homeworkNumberId));
  const unreadable = new Set(wrong.filter((result) => result.broken).map((result) => result.homeworkNumberId));
  const broken = asked.filter((entry) => unreadable.has(entry.homeworkNumberId) || (entry.broken && !isCounted(entry.status) && !waits.has(entry.homeworkNumberId)));
  const isBroken = new Set(broken.map((entry) => entry.homeworkNumberId));
  const redo = new Set(
    [
      ...wrong,
      ...results.filter((result) => result.verdict === "UNCERTAIN" && statusOf.get(result.homeworkNumberId) === "RED" && !waitsForVerdict(result, "RED")),
      ...asked.filter((entry) => entry.redo && !isCounted(entry.status)),
    ]
      .map((entry) => entry.homeworkNumberId)
      .filter((id) => !isBroken.has(id)),
  );
  const lines = [
    line("GREEN", withVerdict("CORRECT", (status) => status === "GREEN"), t.correct, t.more),
    line("YELLOW", withVerdict("CORRECT", (status) => status === "YELLOW"), t.counted, t.more),
    // Of two kinds, so in the order of the homework: as its tiles stand.
    hisMove(line("RED", asked.filter((entry) => redo.has(entry.homeworkNumberId)), t.redo, t.more), asked.find((entry) => redo.has(entry.homeworkNumberId))),
    // «Перерешать: 220» stood in red over «Ошибка в условии, не у тебя» on the card of 220 (Илья, round 6).
    line("muted", broken, t.broken, t.more),
    line("waiting", waiting, t.teacher, t.more),
    hisMove(line("muted", missing, allNamed ? (t.left ?? t.missing) : t.missing, t.more), missing[0]),
  ].filter((entry) => entry !== null);
  if (lines.length === 0) return null;
  return {
    tone: lines.every(({ tone }) => tone === "GREEN" || tone === "YELLOW") ? "success" : "warning",
    // The dot stays with the part before it: no line begins with it.
    text: lines.map((entry) => entry.text).join("\u00a0· "),
    lines,
    counted: lines.some(({ tone }) => tone === "YELLOW"),
  };
}

/** One such line over numbers that no check has named: what is left after the teacher has looked («Перерешать: 211»). A press opens the first. */
export function numbersLine(tone: CheckSummaryLine["tone"], numbers: readonly Pick<MarkedNumber, "homeworkNumberId" | "number">[], text: string, more: string): CheckSummaryLine | null {
  const said = line(tone, numbers, text, more);
  return said && { ...said, opens: numbers[0]?.homeworkNumberId };
}

function line(tone: CheckSummaryLine["tone"], entries: readonly { number: string }[], text: string, more: string): CheckSummaryLine | null {
  const said = part(entries, text, more);
  return said === null ? null : { tone, text: said };
}

function hisMove(said: CheckSummaryLine | null, first: MarkedNumber | undefined): CheckSummaryLine | null {
  return said && first ? { ...said, opens: first.homeworkNumberId } : said;
}

function part(entries: readonly { number: string }[], text: string, more: string): string | null {
  if (entries.length === 0) return null;
  const numbers = entries.map((entry) => entry.number);
  const rest = numbers.length - NUMBERS_SHOWN;
  const shown = rest > 1 ? [...numbers.slice(0, NUMBERS_SHOWN), format(more, { n: rest })] : numbers;
  // «Верно:» does not stay behind without its first number, nor «не» without «нашли».
  return format(text, { numbers: shown.map(keepTogether).join(", ") }).replace(/( ?)(\S+): /, (_, gap: string, word: string) => `${gap && "\u00a0"}${word}:\u00a0`);
}
