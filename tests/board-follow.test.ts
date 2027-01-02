// Who follows whom on the whiteboard (docs/spec/101-sync-contract.md §5), cell by cell: the four states of a student, the guide, a call that waits for the
// finger, where a board opens. Ported to the app's store from the rules of the site's `components/lesson-whiteboard.tsx`.
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import type { WhiteboardMember } from "@/api/types";
import type { WhiteboardState } from "@/domain/whiteboard";
import type { SheetOwners } from "@/domain/whiteboard-owners";
import { SHEET, followSheetView } from "@/domain/whiteboard-sheet";
import type { BoardCall } from "@/screens/board/board-engine";
import { BoardFollow } from "@/screens/board/board-follow";
import { openingSheet, type BoardMemory, type BoardOpening } from "@/screens/board/board-memory";
import type { BoardWindow } from "@/screens/board/board-view";

import { ManualClock } from "./board-support";

const LAPTOP: WhiteboardMember = { clientId: "cLAPTOP", userId: "anna", name: "Анна", role: "leader" };
const IPAD: WhiteboardMember = { clientId: "cIPAD", userId: "anna", name: "Анна", role: "leader" };
const IGOR: WhiteboardMember = { clientId: "cIGOR", userId: "igor", name: "Игорь", role: "leader" };
const ARTEM: WhiteboardMember = { clientId: "cARTEM", userId: "artem", name: "Артём", role: "student" };
const ME: WhiteboardMember = { clientId: "cME", userId: "polina", name: "Полина", role: "student" };

/** Sheet 1 is shared, 2 — of Артём, 3 and 5 — of Полина, 4 — shared. */
const OWNERS: SheetOwners = [null, { id: "artem", name: "Артём К." }, { id: "polina", name: "Полина М." }, null, { id: "polina", name: "Полина М." }];
const COMMON = 0;
const ARTEMS = 1;
const MINE = 2;
const SECOND = 3;
const MINE_2 = 4;
const TOP = { minX: 0, minY: 0, maxX: SHEET.width, maxY: 600 };
const LOWER = { minX: 0, minY: 500, maxX: SHEET.width, maxY: 1100 };
const SIZE: BoardWindow = { width: 402, height: 874, below: 0, insets: { top: 130, bottom: 154, side: 8 } };

const F: BoardOpening = { page: COMMON, following: "leaders", stays: false, ownSheet: null, awaited: null, atTeacher: false };

function setup(opening: Partial<BoardOpening> = {}, role: "student" | "leader" = "student") {
  const clock = new ManualClock();
  let state: WhiteboardState = { pageCount: 5, studentsLocked: false, teacherPage: COMMON, owners: OWNERS };
  const log: string[] = [];
  const hand = { working: false, scrolls: false };
  const viewer = role === "student" ? { userId: ME.userId, clientId: ME.clientId } : { userId: LAPTOP.userId, clientId: LAPTOP.clientId };
  const follow = new BoardFollow({ size: SIZE }, { role, ...viewer }, { ...F, ...(role === "leader" ? { following: null } : null), ...opening }, clock);
  const seen: unknown[] = [];
  follow.setHost({
    state: () => state,
    working: () => hand.working,
    touched: () => hand.working || hand.scrolls,
    turned: (from) => log.push(`${from}>${follow.getSnapshot().page}`),
    show: (view) => {
      seen.push(view);
      log.push("view");
    },
    announce: (page) => {
      state = { ...state, teacherPage: page };
      log.push(`announce ${page}`);
    },
    remember: (own) => log.push(`remember ${own}`),
    say: (call) => log.push(`say ${call}`),
    teacherAt: (page) => {
      state = { ...state, teacherPage: page };
    },
  });
  const members = (...list: WhiteboardMember[]) => follow.onMembers(list);
  members(LAPTOP, ME, ARTEM);
  return {
    clock,
    follow,
    hand,
    log,
    seen,
    members,
    /** The finger is lifted, as the board tells it: what has been done on the sheet first, if anything has. */
    lift: (done: boolean) => {
      if (done) follow.workDone();
      hand.working = false;
      follow.released();
    },
    /** What has happened since the last look at it. */
    since: () => log.splice(0),
    state: () => state,
    /** F, S, O or M, and the sheet. */
    at: () => {
      const { page, following, stays } = follow.getSnapshot();
      return `${following === "leaders" ? "F" : following !== null ? "M" : stays ? "O" : "S"}${page}`;
    },
    turn: (teacherPage: number, by: WhiteboardMember = LAPTOP, patch: Partial<WhiteboardState> = {}) => {
      const previous = state;
      state = { ...state, ...patch, teacherPage };
      follow.onState(state, previous, { clientId: by.clientId, first: false });
    },
    /** What a read of the board says: nobody knows by whom. */
    missed: (teacherPage: number) => {
      const previous = state;
      state = { ...state, teacherPage };
      follow.onState(state, previous, { clientId: null, first: false });
    },
    first: (patch: Partial<WhiteboardState>) => {
      const previous = state;
      state = { ...state, ...patch };
      follow.onState(state, previous, { clientId: null, first: true });
    },
    call: (to: BoardCall["to"], page = COMMON, guide: WhiteboardMember | null = LAPTOP) => follow.onCall({ to, guide: guide?.clientId ?? "", page }),
  };
}

type Board = ReturnType<typeof setup>;
/** Each state, as he comes to it by his own hands, at the teacher's sheet or his own. */
const STATES: Record<"F" | "S" | "O" | "M", () => Board> = {
  F: () => setup(),
  S: () => {
    const board = setup();
    board.follow.moved();
    return board;
  },
  O: () => {
    const board = setup();
    board.follow.go(MINE);
    return board;
  },
  M: () => {
    const board = setup();
    board.follow.onView(ARTEM, TOP, ARTEMS);
    board.follow.toggleMember("artem");
    return board;
  },
};
const inEach = (act: (board: Board) => void): string[] =>
  Object.values(STATES).map((make) => {
    const board = make();
    board.since();
    act(board);
    return board.at();
  });

describe("a student, state by state: F · S · O · M", () => {
  it("each state is where its name says", () => {
    assert.deepEqual(inEach(() => undefined), ["F0", "S0", "O2", "M1"]);
  });

  it("he turns, takes a row, a new sheet of his → O there", () => {
    assert.deepEqual(inEach((board) => board.follow.go(SECOND)), ["O3", "O3", "O3", "O3"]);
    const board = setup();
    board.follow.go(9);
    board.follow.go(-1);
    assert.equal(board.at(), "F0", "there is no such sheet");
  });

  it("he has written, moved, framed, copied, pressed «Фото» → O here", () => {
    assert.deepEqual(inEach((board) => board.follow.workDone()), ["O0", "O0", "O2", "O1"]);
  });

  it("he scrolls or zooms: F → S, O stays O, of whom he watched he stays at the sheet", () => {
    assert.deepEqual(inEach((board) => board.follow.moved()), ["S0", "S0", "O2", "O1"]);
    // Somebody on the same sheet has not changed his: he still goes along with the teacher.
    const board = setup();
    board.follow.onView(ARTEM, TOP, COMMON);
    board.follow.toggleMember("artem");
    assert.equal(board.at(), "M0");
    board.follow.moved();
    assert.equal(board.at(), "S0");
  });

  it("the teacher turns: who follows and who has only scrolled go along, the others stay where they are", () => {
    assert.deepEqual(inEach((board) => board.turn(SECOND)), ["F3", "S3", "O2", "M1"]);
  });

  it("… in the middle of his stroke: he finishes it and stays", () => {
    assert.deepEqual(
      inEach((board) => {
        board.hand.working = true;
        board.turn(SECOND);
      }),
      ["O0", "O0", "O2", "M1"],
    );
  });

  it("the teacher scrolls on this sheet: who follows sees the same part, never while he writes", () => {
    const board = setup();
    board.follow.onView(LAPTOP, LOWER, COMMON);
    assert.deepEqual(board.seen, [followSheetView(LOWER, SIZE)]);
    board.hand.working = true;
    board.follow.onView(LAPTOP, TOP, COMMON);
    assert.equal(board.seen.length, 1);
    board.hand.working = false;
    for (const state of ["S", "O", "M"] as const) {
      const other = STATES[state]();
      other.follow.onView(LAPTOP, LOWER, other.follow.getSnapshot().page);
      assert.deepEqual(other.seen, [], state);
    }
  });

  it("a view of the desk alone moves nothing", () => {
    const board = setup();
    board.follow.onView(LAPTOP, { minX: 900, minY: 0, maxX: 1400, maxY: 500 }, COMMON);
    assert.deepEqual(board.seen, []);
  });

  it("his view comes from another sheet, before the board has named it: who follows goes there — once it is known who leads", () => {
    const LED = (board: Board) => {
      board.turn(MINE_2);
      board.turn(COMMON);
      board.follow.onView(LAPTOP, TOP, SECOND);
    };
    assert.deepEqual(inEach(LED), ["F3", "S0", "O2", "M1"]);
    assert.deepEqual(inEach((board) => board.follow.onView(LAPTOP, TOP, SECOND)), ["F0", "S0", "O2", "M1"]);
    const board = setup();
    board.turn(SECOND);
    board.turn(COMMON);
    board.follow.onView(LAPTOP, TOP, 9);
    assert.equal(board.at(), "F0", "a sheet that is not known here yet");
  });

  it("«Все ко мне»: everybody follows, and is told if it was another sheet", () => {
    assert.deepEqual(inEach((board) => board.call("teacher", SECOND)), ["F3", "F3", "F3", "F3"]);
    const board = STATES.O();
    board.since();
    board.call("teacher", SECOND);
    assert.deepEqual(board.since(), ["2>3", "say teacher"], "his own sheet is not forgotten");
    board.call("teacher", SECOND);
    assert.deepEqual(board.since(), [], "he is there already");
    assert.equal(board.state().teacherPage, SECOND);
  });

  it("«Все по своим листам»: to the last of his he was at, else the first; who has none — nothing", () => {
    assert.deepEqual(inEach((board) => board.call("own")), ["O2", "O2", "O2", "O2"]);
    const board = setup();
    board.follow.go(MINE_2);
    board.follow.go(COMMON);
    board.since();
    board.call("own");
    assert.deepEqual(board.since(), ["0>4", "remember 4", "say own"]);
    board.turn(SECOND);
    assert.equal(board.at(), "O4", "and he stays there when the teacher goes on");
    board.call("own");
    assert.deepEqual(board.since(), ["remember 4"]);

    const guest = setup({});
    guest.turn(COMMON, LAPTOP, { owners: [null, { id: "artem", name: "Артём К." }] });
    guest.call("own");
    assert.equal(guest.at(), "F0");
  });

  it("the eye: F → O here, everybody else → F at once at his place", () => {
    assert.deepEqual(
      inEach((board) => {
        board.turn(SECOND);
        board.follow.toggleTeacher();
      }),
      ["O3", "F3", "F3", "F3"],
    );
  });

  it("«К учителю» shows the part he looks at, and his sheet when he has not moved since", () => {
    const board = STATES.O();
    board.follow.onView(LAPTOP, LOWER, SECOND);
    board.turn(SECOND);
    board.since();
    board.follow.toTeacher();
    assert.deepEqual(board.since(), ["remember null", "2>3"]);
    assert.deepEqual(board.follow.viewOn(SECOND), followSheetView(LOWER, SIZE));
    assert.equal(board.follow.viewOn(COMMON), null);
    // He has turned, and his view of the new sheet is still on its way: not back to the old one.
    const late = STATES.O();
    late.follow.onView(LAPTOP, LOWER, COMMON);
    late.turn(SECOND);
    late.follow.toTeacher();
    assert.equal(late.at(), "F3");
  });

  it("a press on a person: M, at once what he sees; a leader → F; the same one again — nobody", () => {
    assert.deepEqual(
      inEach((board) => {
        board.follow.onView(ARTEM, LOWER, ARTEMS);
        board.since();
        board.follow.toggleMember("artem");
      }),
      ["M1", "M1", "M1", "O1"],
    );
    assert.deepEqual(inEach((board) => board.follow.toggleMember("anna")), ["F0", "F0", "F0", "F0"]);
    // He has never moved, but the list of sheets knows where he is.
    const board = setup();
    board.members(LAPTOP, ME, { ...ARTEM, page: ARTEMS });
    board.follow.toggleMember("artem");
    assert.equal(board.at(), "M1");
  });

  it("the one he watches turns: he goes along, or stays when he writes; he leaves: the sheet stays", () => {
    const board = STATES.M();
    board.follow.onView(ARTEM, TOP, MINE);
    assert.equal(board.at(), "M2");
    board.hand.working = true;
    board.follow.onView(ARTEM, TOP, COMMON);
    assert.equal(board.at(), "O2");
    const left = STATES.M();
    left.members(LAPTOP, ME);
    assert.equal(left.at(), "O1");
    const teacher = setup();
    teacher.members(ME, ARTEM);
    assert.equal(teacher.at(), "F0", "who follows the teacher waits for him");
  });
});

describe("what is remembered", () => {
  it("his own sheet at each step to it; another student's never; «К учителю» erases it", () => {
    const board = setup();
    board.follow.go(MINE);
    board.follow.go(ARTEMS);
    board.follow.toTeacher();
    assert.deepEqual(
      board.since().filter((entry) => entry.startsWith("remember")),
      ["remember 2", "remember null"],
    );
    assert.equal(board.follow.getSnapshot().ownSheet, MINE);
  });

  it("a stroke at a sheet where he already is tells the screen nothing new", () => {
    const board = STATES.O();
    const before = board.follow.getSnapshot();
    let told = 0;
    board.follow.subscribe(() => (told += 1));
    board.follow.workDone();
    assert.equal(board.follow.getSnapshot(), before);
    assert.equal(told, 0);
  });
});

describe("the guide", () => {
  it("two devices of leaders: the sheets change only after the one that has turned last, a scroll on this sheet is shown of both", () => {
    const board = setup();
    board.members(LAPTOP, IPAD, ME);
    board.turn(SECOND, IPAD);
    board.follow.onView(LAPTOP, TOP, COMMON);
    assert.equal(board.at(), "F3");
    board.since();
    board.follow.onView(LAPTOP, TOP, SECOND);
    assert.deepEqual(board.since(), ["view"]);
    // The laptop turns now: it leads.
    board.turn(COMMON, LAPTOP);
    board.follow.onView(IPAD, TOP, SECOND);
    assert.equal(board.at(), "F0");
    // It is gone, and the iPad is all there is: it lies where it was left, and leads once it has turned.
    board.members(IPAD, ME);
    board.follow.onView(IPAD, TOP, SECOND);
    assert.equal(board.at(), "F0");
    board.turn(SECOND, IPAD);
    assert.equal(board.at(), "F3");
  });

  // He looks at a message on the iPad; the phone beside it is touched, its board open at sheet 1 — and the class jumped there and back.
  it("the one who leads is away for a moment: a silent device of a leader takes nobody to its own sheet", () => {
    const board = setup();
    board.members(LAPTOP, IPAD, ME);
    board.turn(SECOND, IPAD);
    board.members(LAPTOP, ME);
    board.follow.onView(LAPTOP, TOP, COMMON);
    assert.equal(board.at(), "F3");
    board.since();
    board.follow.onView(LAPTOP, LOWER, SECOND);
    assert.deepEqual(board.since(), ["view"], "at the sheet of the class he is as good as any");
    board.members(LAPTOP, IPAD, ME);
    board.follow.onView(IPAD, TOP, MINE_2);
    assert.equal(board.at(), "F4");
  });

  // His phone slept while the teacher took the laptop: he has missed the turn, and the iPad, still «the one who leads», took him alone back to its sheet.
  it("a turn he has missed, and learns of from a read of the board: who had led before leads no more", () => {
    const board = setup();
    board.members(LAPTOP, IPAD, ME);
    board.turn(SECOND, IPAD);
    board.follow.onView(IPAD, TOP, SECOND);
    board.missed(MINE_2);
    assert.equal(board.at(), "F4");
    board.follow.onView(IPAD, LOWER, SECOND);
    assert.equal(board.at(), "F4");
    board.follow.onView(LAPTOP, LOWER, MINE_2);
    board.follow.go(MINE);
    board.follow.toTeacher();
    assert.equal(board.at(), "F4");
    assert.deepEqual(board.follow.viewOn(MINE_2), followSheetView(LOWER, SIZE));
  });

  it("who has called leads from then on", () => {
    const board = setup();
    board.members(LAPTOP, IGOR, ME);
    board.turn(SECOND, LAPTOP);
    board.call("teacher", MINE_2, IGOR);
    board.follow.onView(LAPTOP, TOP, SECOND);
    assert.equal(board.at(), "F4");
    board.follow.onView(IGOR, TOP, ARTEMS);
    assert.equal(board.at(), "F1");
  });

  it("«К учителю» leads to the one who leads, not to the one who has moved last", () => {
    const board = STATES.O();
    board.members(LAPTOP, IPAD, ME);
    board.turn(SECOND, IPAD);
    board.follow.onView(LAPTOP, TOP, COMMON);
    board.follow.toTeacher();
    assert.equal(board.at(), "F3");
  });

  // Who has come after the last turn does not know who leads: the second teacher, who opens the board at the sheet he had left, would take him there.
  it("nobody has turned since he came, and two leaders are there: only the sheet the board names is the teacher's", () => {
    const board = setup();
    board.members(LAPTOP, IGOR, ME);
    board.follow.onView(IGOR, TOP, SECOND);
    assert.equal(board.at(), "F0");
    board.follow.toTeacher();
    assert.equal(board.at(), "F0");
    board.turn(SECOND, IGOR);
    assert.equal(board.at(), "F3");
  });

  it("a new sheet of a student is no turn of the teacher", () => {
    const board = setup();
    board.members(LAPTOP, IPAD, ME, ARTEM);
    board.turn(SECOND, IPAD);
    board.turn(COMMON, ARTEM, { pageCount: 6 });
    board.follow.onView(ARTEM, TOP, ARTEMS);
    board.follow.onView(IPAD, TOP, MINE_2);
    assert.equal(board.at(), "F4");
  });
});

describe("a call while a finger is on the sheet", () => {
  let board: Board;
  beforeEach(() => {
    board = setup();
  });

  it("waits for the finger to be lifted and is answered then, once", () => {
    board.hand.working = true;
    board.call("teacher", SECOND);
    assert.equal(board.at(), "F0");
    // As the board does it: the work first, then the call.
    board.follow.workDone();
    board.hand.working = false;
    board.follow.released();
    assert.equal(board.at(), "F3");
    board.follow.go(MINE);
    board.follow.released();
    assert.equal(board.at(), "O2", "not after a later gesture");
  });

  // A finger that rests on the sheet, two that zoom it, a palm: `working` is false, and the call is answered at once (the site's `isWorking`). Полина stood
  // on sheet 6 while the teacher had long gone to sheet 1.
  it("a finger that only holds the sheet keeps nobody: he is there at once, and goes along with the next turn", () => {
    board.follow.go(MINE);
    board.call("teacher", SECOND);
    assert.equal(board.at(), "F3");
    board.turn(COMMON);
    assert.equal(board.at(), "F0");
  });

  it("answered late it leads to where the teacher is now, not to the sheet of the call", () => {
    board.follow.go(MINE);
    board.hand.working = true;
    board.call("teacher", SECOND);
    assert.equal(board.state().teacherPage, SECOND, "where he is, is known at once");
    board.turn(COMMON);
    board.lift(true);
    assert.equal(board.at(), "F0");
    assert.equal(board.state().teacherPage, COMMON);
    // His view of another sheet has overtaken the state of the board.
    board.follow.go(MINE);
    board.hand.working = true;
    board.call("teacher", SECOND);
    board.follow.onView(LAPTOP, LOWER, MINE_2);
    board.lift(true);
    assert.equal(board.at(), "F4");
  });

  it("a newer one takes its place", () => {
    board.hand.working = true;
    board.call("teacher", SECOND);
    board.call("own");
    board.hand.working = false;
    board.follow.released();
    assert.equal(board.at(), "O2");
    assert.deepEqual(board.since().filter((entry) => entry.startsWith("say")), ["say own"]);
  });
});

// Each of these took the sheet from under a pen: the line went on in the coordinates of the other one, and a stroke lay across the whole of it.
describe("a sheet that is asked for while he writes", () => {
  it("«Новый лист» whose answer comes in the middle of a line: the line first, then the sheet; what belongs to the turn goes with it", () => {
    const board = setup();
    board.follow.go(MINE);
    board.hand.working = true;
    let turned = 0;
    board.follow.go(SECOND, () => (turned += 1));
    assert.deepEqual([board.at(), turned], ["O2", 0]);
    board.lift(true);
    assert.deepEqual([board.at(), turned], ["O3", 1]);
    board.follow.released();
    assert.equal(turned, 1);
  });

  it("what the board moves by itself waits for a finger that only scrolls, too; another sheet does not", () => {
    const board = setup();
    let moved = 0;
    const move = () => board.follow.whenStill(() => void (moved += 1));
    move();
    assert.equal(moved, 1);
    board.hand.scrolls = true;
    move();
    board.follow.whenFree(() => void (moved += 10));
    assert.equal(moved, 11);
    board.turn(MINE);
    assert.equal(board.at(), `F${MINE}`);
    board.hand.scrolls = false;
    board.follow.released();
    assert.equal(moved, 12);
  });

  it("a newer one takes its place, a call as well as a press; a picture is put all the same", () => {
    const board = setup();
    board.hand.working = true;
    let put = "";
    board.follow.whenFree(() => (put = board.at()));
    board.follow.go(MINE);
    board.call("teacher", SECOND);
    board.follow.go(ARTEMS);
    board.follow.toTeacher();
    assert.equal(board.at(), "F0");
    board.lift(false);
    assert.equal(board.at(), "F3");
    assert.notEqual(put, "");
  });

  it("the own sheet he waits for: once the hand is off; has he drawn something here, he stays here", () => {
    const waiting = { page: COMMON, following: null, stays: true, awaited: 6 };
    for (const [done, at] of [[false, "O6"], [true, "O0"]] as const) {
      const board = setup(waiting);
      board.hand.working = true;
      board.first({ pageCount: 7 });
      assert.equal(board.at(), "O0");
      board.lift(done);
      assert.equal(board.at(), at);
    }
  });

  it("a leader who opened at an older sheet of the teacher: the same", () => {
    for (const [done, at, said] of [[false, "S3", ["0>3"]], [true, "S0", ["announce 0"]]] as const) {
      const board = setup({ atTeacher: true }, "leader");
      board.hand.working = true;
      board.first({ teacherPage: SECOND });
      assert.deepEqual([board.at(), board.since()], ["S0", []]);
      board.lift(done);
      assert.deepEqual([board.at(), board.since()], [at, said]);
    }
  });
});

describe("a leader", () => {
  it("is led by nobody, and says every change of his sheet", () => {
    const board = setup({}, "leader");
    board.follow.onView(IGOR, TOP, SECOND);
    board.turn(SECOND, IGOR);
    board.call("teacher", MINE, IGOR);
    assert.equal(board.at(), "S0");
    board.follow.go(MINE);
    assert.deepEqual(board.since(), ["0>2", "announce 2"]);
  });

  it("who watches a student goes where he goes, says so, and goes on watching while he marks there", () => {
    const board = setup({}, "leader");
    board.follow.onView(ARTEM, TOP, ARTEMS);
    board.follow.toggleMember("artem");
    assert.deepEqual(board.since(), ["0>1", "announce 1"]);
    board.hand.working = true;
    board.follow.onView(ARTEM, TOP, COMMON);
    assert.equal(board.at(), "M1", "not from under his pen");
    board.follow.workDone();
    board.hand.working = false;
    assert.equal(board.at(), "M1");
    board.follow.onView(ARTEM, TOP, COMMON);
    assert.equal(board.at(), "M0");
    board.follow.moved();
    assert.equal(board.at(), "S0");
  });

  // Анна underlines something of Полина's, and in that second Полина turns: the pill went on saying «Вы следите», over a sheet where she was not.
  it("who watches a student goes after him once the pen is off, to where he is by then — unless he has turned himself", () => {
    const board = setup({}, "leader");
    board.follow.onView(ARTEM, TOP, ARTEMS);
    board.follow.toggleMember("artem");
    board.hand.working = true;
    board.follow.onView(ARTEM, TOP, COMMON);
    board.follow.onView(ARTEM, TOP, SECOND);
    assert.equal(board.at(), "M1");
    board.lift(true);
    assert.equal(board.at(), "M3");
    board.hand.working = true;
    board.follow.go(MINE);
    board.follow.onView(ARTEM, TOP, COMMON);
    board.lift(true);
    assert.equal(board.at(), "S2");
  });

  it("the first state of the server moves him to the newer sheet of the teacher — not from the sheet he had left", () => {
    const fresh = setup({ atTeacher: true }, "leader");
    fresh.first({ teacherPage: SECOND });
    assert.equal(fresh.at(), "S3");
    assert.deepEqual(fresh.since(), ["0>3"], "nothing to say: the board knows it");
    const back = setup({ page: MINE }, "leader");
    back.first({ teacherPage: SECOND });
    assert.equal(back.follow.getSnapshot().page, MINE);
    assert.deepEqual(back.since(), ["announce 2"], "nobody else leads: this is where the teacher is now");
    const two = setup({ page: MINE }, "leader");
    two.members(LAPTOP, IGOR, ARTEM);
    two.first({ teacherPage: SECOND });
    assert.deepEqual(two.since(), [], "another leader leads the class");
  });

  // The iPad he had left at sheet 2 took everybody there from sheet 6 of his laptop: «nobody else leads» had counted people, not devices.
  it("opens the board again beside his own other device: he stands where that one has led the class, and nobody moves", () => {
    const board = setup({ page: MINE }, "leader");
    board.members(LAPTOP, IPAD, ARTEM);
    board.first({ teacherPage: SECOND });
    assert.deepEqual([board.at(), board.since()], ["S3", ["2>3"]]);
    // He has turned by himself before the board answered: that is where he wants to be.
    const quick = setup({ page: MINE }, "leader");
    quick.members(LAPTOP, IPAD, ARTEM);
    quick.follow.go(ARTEMS);
    quick.since();
    quick.first({ teacherPage: ARTEMS });
    assert.deepEqual([quick.at(), quick.since()], ["S1", []]);
  });

  it("says nothing until it is known who is there", () => {
    const board = setup({ page: MINE }, "leader");
    board.members();
    board.first({ teacherPage: SECOND });
    assert.deepEqual(board.since(), []);
    board.members(LAPTOP, IGOR);
    assert.deepEqual(board.since(), []);
    board.members(LAPTOP);
    assert.deepEqual(board.since(), [], "asked once, as he comes");
  });

  it("who watches a student and takes the row of the sheet he is on stays there", () => {
    const board = setup({}, "leader");
    board.follow.onView(ARTEM, TOP, ARTEMS);
    board.follow.toggleMember("artem");
    board.follow.go(ARTEMS);
    board.follow.onView(ARTEM, TOP, COMMON);
    assert.equal(board.at(), "S1");
  });
});

describe("where a board opens", () => {
  const state = { pageCount: 5, teacherPage: SECOND, owners: OWNERS };
  const memory = (patch: Partial<BoardMemory>): BoardMemory => ({ page: ARTEMS, places: new Map(), state: "F", ownSheet: null, photos: [], added: [], ...patch });
  const open = (patch: Partial<Parameters<typeof openingSheet>[0]>) => {
    const { page, following, stays } = openingSheet({ role: "student", userId: "polina", memory: null, framed: null, own: null, state, ...patch });
    return `${following === "leaders" ? "F" : stays ? "O" : "S"}${page}`;
  };

  it("a student: the frame, the sheet he has left as his, the teacher's with what he saw, the sheet of this device, the teacher's", () => {
    assert.equal(open({ framed: MINE, memory: memory({ state: "O" }), own: MINE_2 }), "O2");
    assert.equal(open({ memory: memory({ state: "O", page: MINE_2 }), own: MINE }), "O4");
    assert.equal(open({ memory: memory({ state: "O", page: COMMON }), own: MINE }), "O0");
    assert.equal(open({ memory: memory({ state: "O" }), own: MINE }), "O2", "he had only looked at another student's: he comes back to his own, as after a restart");
    assert.equal(open({ memory: memory({ state: "O" }) }), "F3", "he has none");
    assert.equal(open({ memory: memory({ state: "S" }), own: MINE }), "O2", "called away from it, he had touched the sheet once");
    assert.equal(open({ memory: memory({ state: "S" }) }), "S3");
    assert.equal(open({ memory: memory({ state: "F" }), own: MINE }), "O2", "called away from it, he comes back to his own");
    assert.equal(open({ own: MINE }), "O2");
    assert.equal(open({ memory: memory({ state: "F" }) }), "F3");
    assert.equal(open({}), "F3");
  });

  it("a leader: the sheet he has left, else the teacher's", () => {
    assert.equal(open({ role: "leader", memory: memory({}) }), "S1");
    assert.equal(open({ role: "leader", own: MINE }), "S3");
    assert.equal(openingSheet({ role: "leader", userId: "anna", memory: memory({ page: 9 }), framed: null, own: null, state }).page, 4);
  });

  it("«Мой лист» leads to the last one he was at, also after a visit to another's", () => {
    const opening = openingSheet({ role: "student", userId: "polina", memory: memory({ state: "O", ownSheet: MINE_2 }), framed: null, own: null, state });
    assert.equal(opening.ownSheet, MINE_2);
    assert.equal(openingSheet({ role: "student", userId: "polina", memory: memory({ ownSheet: ARTEMS }), framed: null, own: null, state }).ownSheet, null);
  });

  it("a sheet the kept answer does not know waits for the first state; not there either — as everybody begins", () => {
    const opening = openingSheet({ role: "student", userId: "polina", memory: null, framed: null, own: 6, state: { ...state, teacherPage: COMMON } });
    assert.deepEqual([opening.page, opening.awaited, opening.stays], [COMMON, 6, true]);
    const found = setup(opening);
    found.first({ pageCount: 7, teacherPage: SECOND });
    assert.equal(found.at(), "O6");
    const gone = setup(opening);
    gone.first({ teacherPage: SECOND });
    assert.equal(gone.at(), "F3");
    assert.ok(gone.since().includes("remember null"));
    // He has turned the sheets himself in the meantime: that is his choice now.
    const turned = setup(opening);
    turned.follow.go(ARTEMS);
    turned.first({ pageCount: 7 });
    assert.equal(turned.at(), "O1");
  });
});
