// «The section was opened by its name, not uncovered by «Назад»» (src/navigation/section-opened.ts; test people, round 7: Илья, Кирилл).
// The navigator itself is covered by native-tests/people-round7-shared.test.tsx.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";

import type { TopScreen } from "@/navigation/same-screen";
import { announceSectionOpened, onSectionOpened } from "@/navigation/section-opened";

const front = (pattern: string): TopScreen => ({ key: "k", navigatorKey: "n", pattern, params: {} });
const number = front("/student/numbers/[number]");

test("the page of the section hears it, and no other page does", () => {
  const heard: string[] = [];
  const stops = [onSectionOpened("/student", () => heard.push("home")), onSectionOpened("/student/theory", () => heard.push("theory"))];
  announceSectionOpened({ pathname: "/student" }, number);
  assert.deepEqual(heard, ["home"]);
  // Before the navigators are there nothing is known of what is in front.
  announceSectionOpened({ pathname: "/student/theory", params: { topic: "t" } }, null);
  announceSectionOpened({ pathname: "/student/lesson" }, number);
  assert.deepEqual(heard, ["home", "theory"]);
  stops.forEach((stop) => stop());
});

test("a page that is in front already was not opened, with other params neither", () => {
  let heard = 0;
  const stop = onSectionOpened("/student/theory", () => (heard += 1));
  announceSectionOpened({ pathname: "/student/theory" }, front("/student/theory"));
  announceSectionOpened({ pathname: "/student/theory", params: { topic: "t" } }, front("/student/theory"));
  assert.equal(heard, 0);
  stop();
});

test("a page that is gone does not answer; one that leaves while it is told does not silence the next", () => {
  const heard: string[] = [];
  const stopFirst = onSectionOpened("/student", () => {
    heard.push("first");
    stopFirst();
  });
  const stopSecond = onSectionOpened("/student", () => heard.push("second"));
  announceSectionOpened({ pathname: "/student" }, number);
  announceSectionOpened({ pathname: "/student" }, number);
  assert.deepEqual(heard, ["first", "second", "second"]);
  stopSecond();
  stopSecond();
  announceSectionOpened({ pathname: "/student" }, number);
  assert.equal(heard.length, 3);
});
