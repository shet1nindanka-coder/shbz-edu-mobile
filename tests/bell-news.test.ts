// What has come while the bell was closed is lit when it opens, once (docs/spec/101-sync-contract.md §10.3; the site's `unseenFreshRef`).
import assert from "node:assert/strict";
import { test } from "node:test";

import { createBellNews } from "../src/screens/shell/bell-news";

const row = (id: string, minute = 0, read = false) => ({
  id,
  createdAt: new Date(Date.UTC(2026, 10, 16, 9, minute)).toISOString(),
  readAt: read ? "2026-11-16T10:00:00.000Z" : null,
});
const keyOf = ({ id, createdAt }: ReturnType<typeof row>) => `${id} ${createdAt}`;

test("the first rows of a run are no news; what comes after them waits for the bell and is given once", () => {
  const news = createBellNews();
  const old = [row("a"), row("b")];
  news.read("ilya|1", old);
  assert.deepEqual([...news.take(old)], []);
  const come = row("c", 5);
  news.read("ilya|1", [come, ...old]);
  // Each header of the sections reads the same answer.
  news.read("ilya|1", [come, ...old]);
  assert.deepEqual([...news.take([come, ...old])], [keyOf(come)]);
  assert.deepEqual([...news.take([come, ...old])], []);
});

test("a row raised again is news, one that was read elsewhere meanwhile is not", () => {
  const news = createBellNews();
  news.read("anna|1", [row("photo")]);
  const again = row("photo", 7);
  news.read("anna|1", [again, row("homework", 6)]);
  assert.deepEqual([...news.take([again, row("homework", 6, true)])], [keyOf(again)]);
});

test("what comes into the open bell is lit by the sheet and does not wait for the next opening", () => {
  const news = createBellNews();
  news.read("ilya|1", [row("a")]);
  news.setOpen(true);
  news.read("ilya|1", [row("b", 1), row("a")]);
  news.setOpen(false);
  assert.deepEqual([...news.take([row("b", 1), row("a")])], []);
  news.read("ilya|1", [row("c", 2), row("b", 1), row("a")]);
  assert.deepEqual([...news.take([row("c", 2)])], [keyOf(row("c", 2))]);
});

test("another sign-in begins anew, also of the same person", () => {
  const news = createBellNews();
  news.read("ilya|1", [row("a")]);
  news.read("ilya|1", [row("b", 1), row("a")]);
  news.read("dasha|2", [row("x")]);
  assert.deepEqual([...news.take([row("b", 1), row("x")])], []);
  news.read("dasha|3", [row("y", 1), row("x")]);
  assert.deepEqual([...news.take([row("y", 1), row("x")])], []);
});
