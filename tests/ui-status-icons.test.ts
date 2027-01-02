// The three glyphs of a number's mark (102 · 2.11): told apart without a colour, and none of them asks to do the number again.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from 'node:assert/strict';
import test from 'node:test';

import { LUCIDE_ICONS, type LucideIconName } from '../src/ui/internal/generated/lucide-icons';
import { STATUS_ICONS } from '../src/ui/status-icons';

/** Glyphs that say «once more», «back», «refresh». */
const AGAIN = /rotate|refresh|undo|redo|reset|history|repeat/i;

test('green, yellow and red are three shapes', () => {
  const glyphs = Object.values(STATUS_ICONS);
  assert.equal(new Set(glyphs).size, 3);
  assert.equal(new Set(glyphs.map((name) => JSON.stringify(LUCIDE_ICONS[name]))).size, 3);
});

test('no mark of a number is an arrow back: yellow is counted, there is nothing to do again', () => {
  for (const name of Object.values(STATUS_ICONS)) assert.doesNotMatch(name, AGAIN);
  assert.equal(STATUS_ICONS.YELLOW, 'checkLine');
  // The check of green with a line under it: of the same strokes and one more.
  const strokes = (name: LucideIconName) => LUCIDE_ICONS[name].length;
  assert.ok(strokes('checkLine') > strokes('check'));
});
