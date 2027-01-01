// «Плашка объясняет себя сама» (owner 23.12.2026, docs/spec/98-sync-contract.md §3 and §10): nothing stands above a card.
// `SectionCaption` and the `kicker` text are the look of a PART, always under a title, a person's name or a number in the
// same card, panel or sheet. The files that may use them are listed by hand: a new user is a heading above a card until
// somebody has looked at it, shown otherwise and added it here with the thing that stands above it.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/fs.d.ts" />
/// <reference path="../node_modules/@types/node/path.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import test from "node:test";

declare const process: { cwd(): string };

const SRC = join(process.cwd(), "src");

/** File → what stands above the part in the same surface. */
const PARTS: Record<string, string> = {
  "screens/developer/panel/server-monitor-block.tsx": "the card «Сервер»: «Инциденты за неделю»",
  "screens/lesson-call/call-menus.tsx": "who was removed from the call: under the check before it and in its «⋯»",
  "screens/stats/parts/block-head.tsx": "a block of the statistics: «Тема», «Учитель», «Требуют внимания · 5»",
  "screens/stats/parts/journey-body.tsx": "the sheet of a student's way: the details under his name",
  "screens/teacher/card/review-homework.tsx": "a homework of the student card: «Ещё не сдано · 29» under its name and the numbers that wait",
  "screens/teacher/consents/consent-body.tsx": "a student of «Согласия родителей»: the message his parent gets, under his name and state",
  "screens/teacher/home/later-lessons.tsx": "the card of the next lesson: the rest of the day under it",
  "screens/teacher/students/credentials-sheet.tsx": "a new student's account: his sign-in, then «Сообщение родителю» under it",
  "screens/teacher/students/student-summary.tsx": "the summary of a student: two kinds of rows under his name"
};

/** The caption itself, and the galleries of the kit and of the formulas. */
const NOT_SCREENS = new Set(["ui/section-caption.tsx", "ui/text.tsx", "app/dev-ui.tsx", "app/dev-math.tsx"]);

/** A titled card of its own: its title is inside, so any screen may use it. A bare `kicker` or a caption is not one. */
const CAPTION = /<SectionCaption\b|\bvariant=(?:\{\s*)?["']kicker["']|\?\s*["']kicker["']|:\s*["']kicker["']/;

function sources(directory: string): string[] {
  return readdirSync(directory).flatMap((name: string) => {
    const path = join(directory, name);

    return statSync(path).isDirectory() ? sources(path) : name.endsWith(".tsx") ? [path] : [];
  });
}

/** Comments name the caption too. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

test("a caption of a part is used only where something stands above it in the same surface", () => {
  const users = sources(SRC)
    .filter((path) => CAPTION.test(withoutComments(readFileSync(path, "utf8"))))
    .map((path) => relative(SRC, path).split(sep).join("/"))
    .filter((name) => !NOT_SCREENS.has(name))
    .sort();

  // Both ways: a file that stopped using it leaves the list, or the list would let a heading in again.
  assert.deepEqual(users, Object.keys(PARTS).sort());
});

test("the shared kit draws no name above a card: the title of `SectionCard` and of a list is inside", () => {
  const card = withoutComments(readFileSync(join(SRC, "ui", "section-card.tsx"), "utf8"));

  // The first thing returned is the card, the title is its child.
  assert.match(card, /return \(\s*<Card\b/);
  assert.ok(card.indexOf("<Card") < card.indexOf('variant="sectionTitle"'));
});
