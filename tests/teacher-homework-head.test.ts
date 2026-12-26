// The row of a homework's figures and «Изменить с ИИ» on a tablet: whether they stand in one row (`use-beside`).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fitsBeside, roomForMarks } from "../src/screens/teacher/card/use-beside";

describe("the figures of a homework and the button beside them", () => {
  const sizes = { figure: 33, dot: 12 };
  const stats = (total: number, green: number, yellow = 0, red = 0) => ({ total, green, yellow, red, unmarked: total - green - yellow - red });

  it("stand in one row only when no figure is cut", () => {
    // An upright iPad: 404 points, the button 174, «⋯» 44 and two gaps of 8.
    const rest = 44 + 2 * 8;
    assert.equal(fitsBeside({ row: 404, figures: 156, button: 174 }, rest), true);
    assert.equal(fitsBeside({ row: 404, figures: 188, button: 174 }, rest), false);
    // Not measured yet: the window has decided.
    assert.equal(fitsBeside({}, rest), true);
    assert.equal(fitsBeside({ row: 300, button: 174 }, rest), true);
  });

  it("leave room for the figures that marking may bring: the button does not change its row under the finger", () => {
    // «● 0/4 ● 4» may become «2/4 ● 1 ● 1 ● 1 ● 1»: three more figures, and «2/4» gives up its dot.
    assert.equal(roomForMarks(stats(4, 0), sizes), 3 * 33 - 12);
    assert.equal(roomForMarks(stats(4, 1, 0, 1), sizes), 2 * 33 - 12);
    assert.equal(roomForMarks(stats(4, 1, 1, 1), sizes), 0);
    // Two numbers have no more than «2/2 ● 1 ● 1», one — «1/1 ● 1».
    assert.equal(roomForMarks(stats(2, 0), sizes), 33 - 12);
    assert.equal(roomForMarks(stats(1, 0), sizes), 0);
    // With every mark the row that is needed stays the same or gets smaller (single digits).
    const width = (s: ReturnType<typeof stats>) => 26 + (s.yellow > 0 ? 0 : 12) + [s.yellow > 0 ? s.green : 0, s.yellow, s.red, s.unmarked].filter((n) => n > 0).length * 33;
    const needed = (s: ReturnType<typeof stats>) => width(s) + roomForMarks(s, sizes);
    const start = needed(stats(5, 0));
    for (const next of [stats(5, 1), stats(5, 1, 1), stats(5, 1, 1, 1), stats(5, 0, 1, 1), stats(5, 3, 1, 1), stats(5, 5)]) assert.ok(needed(next) <= start, JSON.stringify(next));
  });
});
