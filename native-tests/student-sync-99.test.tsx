// The student's screens after the sync of 24.12.2026 (docs/spec/99-sync-contract.md §7.8): beside a yellow mark stands what it
// means, with the hints off too — the check says «Верно», and the number is «с ошибками» all the same.
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, tap, visibleText, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { textOf } from './support/tree';

const ILYA = 'ilya@example.com';
const MEANING = '«С ошибками» — решено, но не с первого раза или с недочётами.';

const textAt = (app: AppHandle, testID: string) => textOf(byTestId(app, testID)!).replaceAll('\u00a0', ' ');

describe('what «с ошибками» means', () => {
  it('stands under the mark of a yellow number, and where that mark is from, with the hints off too', async () => {
    for (const hints of [false, true]) {
      const app = await visit({ as: ILYA, url: '/student/numbers/121', hints });
      expect(textAt(app, 'number-card-status')).toBe('с ошибками');
      expect(textAt(app, 'number-card-mistakes')).toBe(MEANING);
      // It stands in a homework nothing has been handed in for: its mark is not of a photo of that one (Кирилл, round 7).
      expect(textAt(app, 'number-card-hint')).toBe('Отметка — с прошлой работы');
    }
    // Who sets the marks is told to a newcomer alone (102 · 9.12): of a counted number of a homework that is done there is nothing to add.
    const app = await visit({ as: ILYA, url: '/student/numbers/112', hints: false });
    expect(hasTestId(app, 'number-card')).toBe(true);
    expect(hasTestId(app, 'number-card-hint')).toBe(false);
  });

  it('is not said at a red, a green and an unmarked number', async () => {
    for (const [number, status] of [['118', 'RED'], ['112', 'GREEN'], ['211', null]] as const) {
      const app = await visit({ as: ILYA, url: `/student/numbers/${number}` });
      const id = app.mock.backend.store.numbers.all().find((row) => row.number === number)!.id;
      expect(app.mock.backend.store.statuses.findUnique('studentNumber', `usr_ilya|${id}`)?.status ?? null).toBe(status);
      expect(hasTestId(app, 'number-card')).toBe(true);
      expect(visibleText(app)).not.toContain('решено, но не с первого раза');
    }
  });

  it('stands on the card of the picked yellow number of a homework, not over all its numbers', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_soon', hints: false });
    // The screen starts with the red one; the yellow ones stand beside it, a homework of up to six numbers is a row of all.
    expect(hasTestId(app, 'number-card-130')).toBe(true);
    expect(visibleText(app)).not.toContain('решено, но не с первого раза');
    await tap(app, '#homework-overview-tile-121');
    await wait(app, 1000, 'the number was picked');
    expect(textAt(app, 'number-mistakes-121')).toBe(MEANING);
  });
});
