// What a tablet panel hides above and below its visible part: the hairlines of its fixed header and footer
// (docs/design/glass-over-paper.md §4).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hiddenEdges } from '@/ui/internal/scroll-edges';

const NONE = { above: false, below: false };

test('a content that fits, or is not measured yet, has no hidden edge', () => {
  assert.deepEqual(hiddenEdges({ offset: 0, viewport: 500, content: 320 }), NONE);
  assert.deepEqual(hiddenEdges({ offset: 0, viewport: 500, content: 500 }), NONE);
  // The heights of a layout are rounded to a pixel: that is not a hidden line.
  assert.deepEqual(hiddenEdges({ offset: 0, viewport: 500, content: 500.67 }), NONE);
  assert.deepEqual(hiddenEdges({ offset: 0, viewport: 0, content: 800 }), NONE);
  assert.deepEqual(hiddenEdges({ offset: 0, viewport: 500, content: 0 }), NONE);
});

test('a long content is cut below at the top, on both sides in the middle, above at the end', () => {
  assert.deepEqual(hiddenEdges({ offset: 0, viewport: 500, content: 700 }), { above: false, below: true });
  assert.deepEqual(hiddenEdges({ offset: 90, viewport: 500, content: 700 }), { above: true, below: true });
  assert.deepEqual(hiddenEdges({ offset: 200, viewport: 500, content: 700 }), { above: true, below: false });
});

test('the bounce of iOS past an end hides nothing there', () => {
  assert.deepEqual(hiddenEdges({ offset: -60, viewport: 500, content: 700 }), { above: false, below: true });
  assert.deepEqual(hiddenEdges({ offset: 260, viewport: 500, content: 700 }), { above: true, below: false });
});

test('the empty room after the last row may be hidden: nothing goes on there', () => {
  assert.deepEqual(hiddenEdges({ offset: 0, viewport: 500, content: 524 }, 24), NONE);
  assert.deepEqual(hiddenEdges({ offset: 0, viewport: 500, content: 560 }, 24), { above: false, below: true });
  assert.deepEqual(hiddenEdges({ offset: 40, viewport: 500, content: 560 }, 24), { above: true, below: false });
});
