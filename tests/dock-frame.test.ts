// Where the dock is, for the layers that stand above it (src/navigation/dock-frame.ts, 96 R4). The dock draws itself
// from numbers of its own (src/navigation/dock.tsx, not importable here: React Native): the two are compared below.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
/// <reference path="../node_modules/@types/node/fs.d.ts" />
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { USER_ROLES } from "@/api/types";
import { DOCK_CLEARANCE, DOCK_SEGMENTS, dockFrame, type DockFrameInput } from "@/navigation/dock-frame";
import { OVERLAY_SEGMENTS } from "@/navigation/routes";
import { sizesFor, spaceFor } from "@/theme/metrics";

const PHONE = { tablet: false, sizes: sizesFor("phone"), space: spaceFor("phone") } as const;
const TABLET = { tablet: true, sizes: sizesFor("tablet"), space: spaceFor("tablet") } as const;
const frame = (input: Partial<DockFrameInput> = {}) =>
  dockFrame({ role: "STUDENT", segment: "(student)", keyboardUp: false, bottomInset: 34, ...PHONE, ...input });

describe("dockFrame", () => {
  it("measures from the bottom edge to the gap above the dock", () => {
    // An iPhone with a home indicator: 34 + 8, the capsule of 60, the gap of 12.
    assert.deepEqual(frame(), { shown: true, inset: 114 });
    // A phone without one: 8 + 8 + 60 + 12.
    assert.deepEqual(frame({ bottomInset: 0 }), { shown: true, inset: 88 });
    // A tablet has no extra 8 pt: 20 + 60 + 12; without an indicator the minimum of 16.
    assert.deepEqual(frame({ ...TABLET, bottomInset: 20 }), { shown: true, inset: 92 });
    assert.deepEqual(frame({ ...TABLET, bottomInset: 0 }), { shown: true, inset: 88 });
  });

  it("is shown over the three role trees and settings only", () => {
    for (const role of USER_ROLES) {
      for (const segment of ["(student)", "(teacher)", "(developer)", "settings"]) assert.equal(frame({ role, segment }).shown, true, segment);
      for (const segment of OVERLAY_SEGMENTS.filter((candidate) => candidate !== "settings")) {
        assert.equal(frame({ role, segment }).shown, false, segment);
      }
      assert.equal(frame({ role, segment: undefined }).shown, false);
      assert.equal(frame({ role, segment: "+not-found" }).shown, false);
    }
    // The call page and the board have no dock (96 §4.6).
    assert.ok(OVERLAY_SEGMENTS.includes("call") && OVERLAY_SEGMENTS.includes("board"));
  });

  it("leaves with the keyboard, but keeps the place it comes back to", () => {
    assert.deepEqual(frame({ keyboardUp: true }), { shown: false, inset: 114 });
    assert.deepEqual(frame({ segment: "board" }), { shown: false, inset: 114 });
  });

  it("does not exist without a session", () => {
    assert.deepEqual(frame({ role: null, segment: "login" }), { shown: false, inset: 0 });
    assert.deepEqual(frame({ role: null, segment: "settings" }), { shown: false, inset: 0 });
  });

  it("works with the numbers the dock is drawn with", () => {
    const dock = readFileSync("src/navigation/dock.tsx", "utf8");
    const segments = /const DOCK_SEGMENTS[^=]*= \[([^\]]*)\]/.exec(dock)?.[1] ?? "";
    assert.deepEqual([...segments.matchAll(/'([^']+)'/g)].map((match) => match[1]), [...DOCK_SEGMENTS]);
    assert.equal(Number(/const DOCK_CLEARANCE = (\d+);/.exec(dock)?.[1]), DOCK_CLEARANCE);
    // The two formulas, word for word: a change of one has to be made in the other.
    assert.ok(dock.includes("Math.max(bottomInset, theme.sizes.dockBottom) + (theme.tablet ? 0 : theme.space.xs)"));
    assert.ok(dock.includes("const inset = role === null ? 0 : bottom + theme.sizes.dock.height + DOCK_CLEARANCE;"));
    assert.ok(dock.includes("const shown = role !== null && !keyboardUp && DOCK_SEGMENTS.includes(segments[0] ?? '');"));
  });
});
