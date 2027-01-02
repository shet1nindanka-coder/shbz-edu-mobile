import type { HomeworkNumberStatus } from '@/theme';

import type { LucideIconName } from './internal/generated/lucide-icons';

/**
 * Mark of a status: «решено» — a check, «с ошибками» — the check with a line under it, «не решено» — a cross. Yellow is counted, so its glyph is a
 * check too: the turn-back arrow that stood there was read «решай заново», on a number that is done (102 · 2.11). On the ink tile, which has no
 * colour, the line alone tells yellow from green; to somebody who does not tell the colours the three are three shapes.
 *
 * The one place of the three glyphs. No React here: tests/ui-status-icons.test.ts.
 */
export const STATUS_ICONS: Readonly<Record<HomeworkNumberStatus, LucideIconName>> = { GREEN: 'check', YELLOW: 'checkLine', RED: 'close' };
