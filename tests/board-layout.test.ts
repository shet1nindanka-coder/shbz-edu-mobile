// Where everything stands on the whiteboard (docs/spec/101-sync-contract.md §6): the sums of the top row and of what stands over the tools, for each window and for
// the fullest case of each — more than four people, the longest name, the teacher on another sheet. Before this sync two islands lay on each other at 320.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ISLAND_GAP,
  ISLAND_PAD,
  boardLayout,
  boardNotes,
  boardTitleButton,
  middleWidth,
  phoneSheetButton,
  sheetNameParts,
  toolButtonWidth,
  type BoardNotesShown,
} from "@/screens/board/board-logic";

/** Words set in Onest 600 / 13, as they are measured in the browser. */
const WORDS = { mine: 60, toTeacher: 67, teacherAt3: 121, teacherAtLongest: 223, watchOnly: 195 };
const GAP = 8;
const ARROW = 36;
const BUTTON = 44;
const DIVIDER = 9;
/** Four rounds lying on each other and «+N». */
const PEOPLE = 132;
/** What stands in an island: its padding, and the gap between each two. */
const island = (parts: readonly number[]) => parts.reduce((sum, part) => sum + part, ISLAND_PAD) + ISLAND_GAP * (parts.length - 1);

const phoneEdge = (width: number) => width - 2 * 8;
const tabletEdge = (width: number) => width - 2 * 12;

describe("the top row of a phone", () => {
  const title = (available: number) => island([1, 2, 3].map(() => boardTitleButton(available)));
  const numbers = island([ARROW, 44, ARROW, BUTTON]);

  it("one to one: the two islands stand beside each other on every phone, at 320 with two points to spare", () => {
    assert.deepEqual([320, 360, 375, 430].map((width) => title(phoneEdge(width))), [120, 144, 144, 144]);
    assert.equal(numbers, 174);
    assert.equal(phoneEdge(320) - title(304) - GAP - numbers, 2);
    for (const width of [320, 340, 349, 350, 360, 375, 390, 402, 430, 507, 678]) assert.ok(title(phoneEdge(width)) + GAP + numbers <= phoneEdge(width), String(width));
  });
  it("a group: the name of the sheet has what is left, and never more than 190", () => {
    assert.deepEqual([320, 360, 375, 430, 678].map((width) => phoneSheetButton(phoneEdge(width))), [122, 138, 153, 190, 190]);
    for (let width = 320; width < 768; width += 1) {
      const available = phoneEdge(width);
      assert.ok(title(available) + GAP + island([phoneSheetButton(available), BUTTON]) <= available, String(width));
    }
  });
  it("of a name that does not fit the number of the sheet is never cut: «Общий лист · 2» and «Общий лист» were one button", () => {
    assert.deepEqual(sheetNameParts("Общий лист · 2"), { who: "Общий лист", nth: "· 2" });
    assert.deepEqual(sheetNameParts("Александра М. · 12"), { who: "Александра М.", nth: "· 12" });
    assert.deepEqual(sheetNameParts("Полина За."), { who: "Полина За.", nth: "" });
  });
});

describe("the top row of a tablet", () => {
  /** The widest the right island can be: a pupil whose teacher is on another sheet, a leader with the lock and the bin. */
  function right(width: number, role: "pupil" | "leader", named: boolean): number {
    const layout = boardLayout(width, true);
    const words = layout.teacherWords[named ? "named" : "numbered"];
    const said = { none: null, short: WORDS.toTeacher, full: named ? WORDS.teacherAtLongest : WORDS.teacherAt3 }[words];
    // Padding 8 + 8, a gap of 4 and the arrow; without words the eye, and the round of the teacher in it while he is followed.
    const eye = said === null ? 68 : said + 16 + 4 + 16;
    return island([
      PEOPLE,
      ...(role === "pupil" ? [...(named && !layout.compact ? [WORDS.mine + 16] : []), eye] : []),
      DIVIDER,
      ARROW,
      named ? layout.sheetButton : 44,
      ARROW,
      ...(layout.compact ? [] : [BUTTON]),
      ...(role === "leader" && !layout.compact ? [DIVIDER, BUTTON, BUTTON] : []),
      BUTTON,
    ]);
  }
  const left = (width: number, role: "pupil" | "leader", named = true) => tabletEdge(width) - GAP - right(width, role, named);

  it("says where the teacher is as soon as there is room for it", () => {
    const words = (width: number) => boardLayout(width, true).teacherWords;
    assert.deepEqual([768, 899, 900, 1023, 1024, 1179, 1180].map((width) => [words(width).named, words(width).numbered]), [
      ["none", "none"],
      ["none", "none"],
      ["short", "short"],
      ["short", "short"],
      ["short", "full"],
      ["short", "full"],
      ["full", "full"],
    ]);
    assert.deepEqual([768, 1023, 1024].map((width) => boardLayout(width, true).sheetButton), [150, 150, 190]);
  });
  it("the sums of the contract: what the fullest island takes", () => {
    assert.deepEqual([768, 900, 1024, 1180].map((width) => [right(width, "pupil", true), right(width, "leader", true)]), [
      [495, 425],
      [654, 574],
      [694, 614],
      [850, 614],
    ]);
  });
  it("the title island keeps its three buttons and a part of the title in every window, whoever looks and whatever the lesson is", () => {
    // Back, undo, redo, a line and the padding of the title.
    const fixed = island([BUTTON, 2 * 4, DIVIDER, BUTTON, BUTTON]);
    for (let width = 768; width <= 1376; width += 1) {
      for (const role of ["pupil", "leader"] as const) {
        for (const named of [true, false]) assert.ok(left(width, role, named) >= fixed + 40, `${width} ${role} ${named}: ${left(width, role, named)}`);
      }
    }
  });
});

describe("the notes over the tools", () => {
  const OWN = { foreign: false, mine: 3, onMine: true };
  const SHARED = { foreign: false, mine: 3, onMine: false };
  const FOREIGN = { foreign: true, mine: 3, onMine: false };
  const notes = (width: number, sheets: typeof OWN, teacher: { here: boolean } | null) => {
    const tablet = width >= 768;
    return boardNotes({ available: tablet ? tabletEdge(width) : phoneEdge(width), compact: boardLayout(width, tablet).compact, sheets, teacher });
  };

  it("says nothing on his own sheet while he follows, and for a leader", () => {
    assert.equal(notes(375, OWN, null), null);
    assert.equal(notes(375, { foreign: false, mine: null as never, onMine: false }, null), null);
  });
  it("another student's sheet is only looked at, on every device; the way to his own is in the same island from 350 points on", () => {
    for (const width of [350, 375, 820, 900, 1180]) assert.deepEqual([notes(width, FOREIGN, null)?.watchOnly, notes(width, FOREIGN, null)?.mine, notes(width, FOREIGN, null)?.together], [true, true, true], String(width));
    assert.equal(notes(349, FOREIGN, null)?.together, false);
    // He has no sheet of his own: only the state is left.
    assert.deepEqual(notes(375, { foreign: true, mine: null as never, onMine: false }, null), { watchOnly: true, mine: false, together: true, teacher: null });
  });
  it("«Мой лист» of a shared sheet stands here while there is no button for it at the top", () => {
    assert.deepEqual([320, 375, 899].map((width) => notes(width, SHARED, null)?.mine), [true, true, true]);
    assert.equal(notes(900, SHARED, null), null);
  });
  it("where the teacher is: in words, short under 350 points and when he is on this very sheet; from 900 on the button at the top says it", () => {
    const said = (width: number, here: boolean) => notes(width, OWN, { here })?.teacher ?? null;
    assert.deepEqual([320, 349, 350, 430, 899, 900].map((width) => said(width, false)), ["short", "short", "at", "at", "at", null]);
    assert.deepEqual([320, 430, 899, 900].map((width) => said(width, true)), ["short", "short", "short", null]);
  });

  /** Padding 12 + 12, the arrow or the eye and a gap of 4. */
  const way = (words: number) => words + 24 + 20;
  function rows(shown: BoardNotesShown, width: number): number {
    const islands = [
      ...(shown.watchOnly ? [WORDS.watchOnly + 24 + (shown.together && shown.mine ? 1 + way(WORDS.mine) : 0)] : []),
      ...(shown.mine && !shown.together ? [way(WORDS.mine)] : []),
      ...(shown.teacher ? [way(shown.teacher === "at" ? WORDS.teacherAtLongest : WORDS.toTeacher)] : []),
    ];
    let count = 1;
    let used = 0;
    for (const island of islands) {
      assert.ok(island <= width, `${island} in ${width}`);
      if (used > 0 && used + GAP + island > width) [count, used] = [count + 1, island];
      else used += (used > 0 ? GAP : 0) + island;
    }
    return count;
  }
  it("two rows at most in every window, also between the scale of a narrow tablet and the other edge", () => {
    /** The scale without «Клетка»: three buttons of 44 and its padding, and a percent of three digits. */
    const zoom = 150;
    for (let width = 320; width < 900; width += 1) {
      const tablet = width >= 768;
      const available = tablet ? tabletEdge(width) : phoneEdge(width);
      const tools = island([...Array.from({ length: 9 }, () => BUTTON), DIVIDER, DIVIDER, DIVIDER, DIVIDER]);
      const beside = zoom + GAP <= (available - tools) / 2;
      const room = middleWidth(available, tablet && !beside ? zoom : null);
      for (const sheets of [OWN, SHARED, FOREIGN]) {
        for (const teacher of [null, { here: true }, { here: false }]) {
          const shown = notes(width, sheets, teacher);
          if (shown) assert.ok(rows(shown, room) <= 2, `${width}: ${JSON.stringify(shown)}`);
        }
      }
    }
  });
});

describe("the tools of a phone", () => {
  it("nine of them stand in one row, 36 wide on most phones and never under 32", () => {
    const width = (window: number) => toolButtonWidth(phoneEdge(window), 9, ISLAND_PAD + ISLAND_GAP * 8);
    assert.deepEqual([320, 360, 375, 430].map(width), [32, 35, 36, 36]);
  });
});
