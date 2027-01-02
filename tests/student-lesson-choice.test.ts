// Two lessons of one pupil at the same hour (102 · 4.14): which one the tab shows, when it asks, what a press means. Every case of the contract is a row.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fixedOffsetZone } from "../src/domain/time-zone";
import { studentWork } from "../src/i18n/mobile/student-work";
import {
  asksWhichLesson,
  isKeptChoice,
  keepsOpenPage,
  lessonUnderTab,
  linkedLesson,
  openLessonState,
  openOwnLessons,
  tabLesson,
  tabTurnsAt,
} from "../src/screens/student/work/lesson-choice";

const MOSCOW = fixedOffsetZone(180);
/** A minute of the evening, in Moscow. */
const at = (time: string) => Date.parse(`2027-01-12T${time}:00.000+03:00`);
const clock = (moment: number | null) => (moment === null ? null : new Date(moment + 3 * 3_600_000).toISOString().slice(11, 16));

type Lesson = Parameters<typeof openOwnLessons>[0][number];
/** «16:40» for an hour, his own, as the server had it before it began. */
const lesson = (id: string, from: string, minutes = 60, patch: Partial<Lesson> = {}): Lesson => ({
  id,
  startsAt: new Date(at(from)).toISOString(),
  durationMinutes: minutes,
  status: "PLANNED",
  openForWork: false,
  enrolled: true,
  ...patch,
});
const ids = (rows: readonly { lesson: Lesson }[]) => rows.map((row) => row.lesson.id);

describe("who is open", () => {
  it("an own lesson from five minutes before its start to twenty minutes after its end", () => {
    const one = lesson("a", "16:40");
    const phase = (time: string, patch: Partial<Lesson> = {}) => openOwnLessons([{ ...one, ...patch }], at(time))[0]?.phase ?? null;
    assert.deepEqual(["16:34", "16:35", "16:40", "17:39", "17:40", "17:59", "18:00"].map((time) => phase(time)), [null, "entry", "live", "live", "overtime", "overtime", null]);
    // Of others; finished by the teacher before its time.
    assert.equal(phase("16:50", { enrolled: false }), null);
    assert.equal(phase("16:50", { status: "FINISHED" }), null);
  });

  it("in the order they begin; of two at one minute the order does not change with the answer", () => {
    const rows = [lesson("late", "17:00"), lesson("b", "16:40"), lesson("a", "16:40"), lesson("tomorrow", "19:00")];
    assert.deepEqual(ids(openOwnLessons(rows, at("17:10"))), ["a", "b", "late"]);
    assert.deepEqual(ids(openOwnLessons([...rows].reverse(), at("17:10"))), ["a", "b", "late"]);
  });
});

describe("which lesson the tab and the cards are of", () => {
  const first = lesson("first", "16:40");
  const beside = lesson("beside", "17:00");
  const shown = (chosen: string | null, time: string, rows = [first, beside]) => tabLesson(rows, chosen, at(time))?.lesson.id ?? null;

  it("the chosen one while it is open, then the other one; without a choice the server's own pick", () => {
    assert.deepEqual([shown(null, "17:10"), shown("beside", "17:10"), shown("first", "17:10")], ["first", "beside", "first"]);
    // 17:45: the first one is over, and its twenty minutes go on.
    assert.deepEqual([shown(null, "17:45"), shown("first", "17:45")], ["beside", "first"]);
    assert.equal(shown("first", "18:00"), "beside");
    // Finished by the teacher, or he was taken out of it.
    assert.equal(shown("first", "17:10", [{ ...first, status: "FINISHED" }, beside]), "beside");
    assert.equal(shown("first", "17:10", [{ ...first, enrolled: false }, beside]), "beside");
  });

  it("nothing is open: the next one ahead, whatever was chosen once", () => {
    assert.deepEqual([shown("beside", "15:00"), shown("gone", "15:00"), shown(null, "20:00")], ["first", "first", null]);
  });

  it("under it: another one at the same time, also when it has begun before; else the one after it", () => {
    const evening = lesson("evening", "19:00");
    const under = (id: string, time: string, rows = [first, beside, evening]) => {
      const found = lessonUnderTab(rows, rows.find((row) => row.id === id)!, at(time));
      return found && `${found.lesson.id} ${found.sameTime ? "at the same time" : "then"}`;
    };
    assert.equal(under("first", "17:10"), "beside at the same time");
    assert.equal(under("beside", "17:10"), "first at the same time");
    // Before they begin as well: the card says it in the morning.
    assert.equal(under("first", "12:00"), "beside at the same time");
    // The first one is over: nothing of it is at the same time any more.
    assert.equal(under("beside", "17:45"), "evening then");
    // One after another: no clash.
    assert.equal(under("first", "16:45", [first, lesson("next", "17:40"), evening]), "next then");
    assert.equal(under("evening", "19:10"), null);
  });
});

describe("the question", () => {
  const first = lesson("first", "18:00");
  const second = lesson("second", "18:00");
  /** `joined` — he has entered the lesson the server would open. */
  const asks = (rows: Lesson[], time: string, { active = "first", joined = false, chosen = null, standing = null }: { active?: string; joined?: boolean; chosen?: string | null; standing?: string | null } = {}) =>
    asksWhichLesson(openOwnLessons(rows, at(time)), { active: { lessonId: active, joinedAt: joined ? "2027-01-12T15:00:00.000Z" : null }, chosen, standing });

  const cases: [name: string, expected: boolean, asked: boolean][] = [
    ["two at once, about to begin", true, asks([first, second], "17:55")],
    ["two at once, both on", true, asks([first, second], "18:30")],
    ["they overlap by a part of an hour", true, asks([first, lesson("second", "18:40")], "18:40")],
    ["one after another", false, asks([first, lesson("second", "19:00")], "18:58")],
    ["the first one is over, the next one is on", false, asks([first, lesson("second", "18:30")], "19:05", { active: "second" })],
    ["both are over: only what is left is handed in", false, asks([first, second], "19:05")],
    ["the other one is not open yet", false, asks([first, lesson("second", "18:40")], "18:10")],
    ["he has chosen", false, asks([first, second], "18:10", { chosen: "second" })],
    ["what he had chosen is over", true, asks([first, second], "18:10", { chosen: "yesterday" })],
    ["he has entered the one the server would open", false, asks([first, second], "18:10", { joined: true })],
    ["the page of it stands in front of him: no answer to «я в классе» has come", false, asks([first, second], "18:10", { standing: "first" })],
    ["another page had stood there, and is over", true, asks([first, second], "18:10", { standing: "noon" })],
    ["the other one is not his: he has only asked to be let in", false, asks([first, { ...second, enrolled: false }], "18:10")],
    ["the other one was finished by the teacher", false, asks([first, { ...second, status: "FINISHED" }], "18:10")],
    ["the schedule has not come", false, asks([], "18:10")],
    ["the schedule does not know the lesson that is open: it could not be named", false, asks([second, lesson("third", "18:00")], "18:10")],
    ["one is over, two others begin together", true, asks([lesson("first", "17:00"), second, lesson("third", "18:00")], "18:02", { active: "second" })],
    ["… and the first one, which he has not entered, has three more minutes", true, asks([lesson("first", "17:00"), second, lesson("third", "18:00")], "17:57")],
  ];
  for (const [name, expected, asked] of cases) it(`${expected ? "asks" : "does not ask"}: ${name}`, () => assert.equal(asked, expected));

  it("a page that is open is kept when the next pick of the server would be that question", () => {
    const entered = lesson("entered", "17:00");
    const keeps = (rows: Lesson[], time: string) => keepsOpenPage(openOwnLessons(rows, at(time)), "entered");
    assert.equal(keeps([entered, first, second], "17:54"), false);
    assert.equal(keeps([entered, first, second], "17:55"), true);
    // One more lesson is a row, and takes the tab by itself when this one ends.
    assert.equal(keeps([entered, first], "17:58"), false);
    assert.equal(keeps([entered, first, lesson("after", "19:00")], "18:57"), false);
  });
});

describe("what a press is", () => {
  it("a choice where something goes on beside the lesson, or the server would open another one", () => {
    const first = lesson("first", "16:00");
    const next = lesson("next", "17:00");
    const beside = lesson("beside", "16:30");
    const kept = (rows: Lesson[], id: string, time: string) => isKeptChoice(openOwnLessons(rows, at(time)), id, at(time));
    assert.equal(kept([first, beside], "first", "16:40"), true);
    assert.equal(kept([first, beside], "beside", "16:40"), true);
    // Back to what is left to hand in, and into the next one before its start.
    assert.equal(kept([first, next], "first", "17:05"), true);
    assert.equal(kept([first, next], "next", "16:57"), true);
    // The one the server opens anyway, with nothing beside it: at 17:00 the next one takes the tab, whoever has come by the button or by the dock.
    assert.equal(kept([first, next], "first", "16:57"), false);
    assert.equal(kept([first, next], "next", "17:05"), false);
    assert.equal(kept([first], "first", "16:10"), false);
    assert.equal(kept([first, beside], "beside", "17:05"), false);
    // The schedule does not have it: the server will say.
    assert.equal(kept([], "first", "16:10"), true);
  });
});

describe("when the tab goes over by itself", () => {
  it("at the start of the next one, or at the end of this one while another is on", () => {
    const first = lesson("first", "16:00");
    const turns = (rows: Lesson[], id: string, since: string) => clock(tabTurnsAt(rows, id, at(since)));
    assert.equal(turns([first, lesson("next", "17:00")], "first", "16:10"), "17:00");
    assert.equal(turns([first, lesson("next", "17:10")], "first", "16:10"), "17:10");
    assert.equal(turns([first, lesson("beside", "16:30")], "first", "16:40"), "17:00");
    // A third that begins turns nothing.
    assert.equal(turns([first, lesson("third", "16:30", 20)], "first", "16:10"), null);
    assert.equal(turns([first], "first", "16:10"), null);
    assert.equal(turns([first, lesson("theirs", "17:00", 60, { enrolled: false })], "first", "16:10"), null);
    assert.equal(turns([], "first", "16:10"), null);
  });
});

describe("a link with ?lesson=", () => {
  it("opens the lesson while it is open, waits for the schedule, is ignored otherwise", () => {
    const rows = [lesson("a", "16:00"), lesson("b", "16:00"), lesson("evening", "19:00"), lesson("theirs", "16:00", 60, { enrolled: false })];
    const does = (id: string | undefined, reading = false, known = rows) => linkedLesson(known, id, at("16:10"), reading);
    assert.deepEqual([does("b"), does("evening"), does("theirs"), does("stranger"), does(undefined)], ["open", "ignore", "ignore", "ignore", "ignore"]);
    // Not read yet, and not to be read at all.
    assert.deepEqual([does("b", true, []), does("b", false, [])], ["wait", "ignore"]);
    // An older answer: what it has is enough, and what it does not have may come. He was let in a moment ago.
    assert.deepEqual([does("b", true), does("evening", true), does("theirs", true), does(undefined, true)], ["open", "ignore", "wait", "ignore"]);
  });
});

describe("the words of a row", () => {
  it("until when it is on, when it begins, until when it can be finished", () => {
    const says = (time: string, locale: "ru" | "en" = "ru") => openLessonState(openOwnLessons([lesson("a", "16:40")], at(time))[0]!, locale, MOSCOW, studentWork[locale].lesson);
    assert.deepEqual([says("16:36"), says("16:50"), says("17:45")], ["Начнётся в 16:40", "Идёт до 17:40", "Можно досдать до 18:00"]);
    assert.deepEqual([says("16:36", "en"), says("16:50", "en"), says("17:45", "en")], ["Starts at 16:40", "In progress until 17:40", "You can hand in until 18:00"]);
  });
});
