// The developer's screens after the sync of 24.12.2026 (docs/spec/99-sync-contract.md §6.4, §7.5, §7.9): «⋯» of a number is always there,
// the first star of «Аккаунты» hides nobody, «Ошибки на платформе» opens «Только сбои сайта».
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, tap, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, isHidden, textOf, type HostNode } from './support/tree';

const DEV = 'dev@example.com';

const rowsOf = (app: AppHandle, prefix: string): HostNode[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && node.props.testID.startsWith(prefix) && !isHidden(node));
const textAt = (app: AppHandle, testID: string) => textOf(byTestId(app, testID)!).replaceAll('\u00a0', ' ');

describe('«⋯» of a number', () => {
  const rows = (app: AppHandle) =>
    rowsOf(app, 'number-actions-sheet-').map((node) => [String(node.props.accessibilityLabel), Boolean((node.props.accessibilityState as { disabled?: boolean }).disabled)]);

  it('has the same rows whatever is saved', async () => {
    for (const [url, condition, answer] of [
      ['/developer/topics/top_quadratic/numbers/220', true, true],
      ['/developer/topics/top_linear/numbers/127', true, false],
      ['/developer/topics/top_linear/numbers/124', false, false],
    ] as const) {
      const app = await visit({ as: DEV, url });
      await tap(app, '#number-actions');
      await wait(app, 500, 'number: the actions slid up');
      expect(rows(app)).toEqual([
        ['Редактирование темы', false],
        condition ? ['Удалить условие', false] : ['Удалить условие. Условия пока нет', true],
        answer ? ['Удалить ответ', false] : ['Удалить ответ. Ответа пока нет', true],
      ]);
    }
  });
});

describe('the first star of «Аккаунты»', () => {
  const stars = (app: AppHandle) => app.mock.backend.store.favorites.by('teacherId', 'usr_dev').map((row) => row.studentId);
  const shown = (app: AppHandle) => textAt(app, 'accounts-toolbar-open').replace(/\s+/g, ' ');

  it('leaves everyone on the screen, also after a failure and an erased search', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel' });
    for (const id of stars(app)) app.mock.backend.store.favorites.delete(`usr_dev|${id}`);
    await app.open('/developer/accounts');
    await app.settle();
    expect(shown(app)).toMatch(/^Ученики ?15$/);

    // The star that fails goes out again and moves nobody.
    app.mock.controls.set('forceNextError', { method: 'teacherStudents.setStudentFavorite', error: 'serviceUnavailable', times: 1 });
    await tap(app, '#account-favorite-usr_artem');
    await wait(app, 2000, 'the star was refused');
    expect(stars(app)).toEqual([]);
    expect(hasTestId(app, 'accounts-star-refused')).toBe(true);
    expect(shown(app)).toMatch(/^Ученики ?15$/);

    await tap(app, '#account-favorite-usr_artem');
    await wait(app, 2000, 'the star was put');
    expect(stars(app)).toEqual(['usr_artem']);
    expect(shown(app)).toMatch(/^Ученики ?15$/);
    expect(hasTestId(app, 'account-student-usr_dasha')).toBe(true);

    await app.rntl.fireEvent.changeText(byTestId(app, 'accounts-toolbar-search') as never, 'илья');
    await wait(app, 2000, 'searched');
    expect(rowsOf(app, 'account-student-').map((node) => node.props.testID)).toEqual(['account-student-usr_ilya']);
    await app.rntl.fireEvent.changeText(byTestId(app, 'accounts-toolbar-search') as never, '');
    await wait(app, 2000, 'the words were erased');
    expect(shown(app)).toMatch(/^Ученики ?15$/);
  });
});

describe('«Ошибки на платформе»', () => {
  it('opens the journal on «Только сбои сайта», with as many entries as it counted', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/journal?outcome=broken&days=1' });
    expect(textAt(app, 'journal-toolbar-chip-outcome')).toBe('Только сбои сайта');
    const notice = app.mock.backend.store.notifications.all().find((row) => row.href?.includes('outcome=broken'));
    expect(notice?.href).toBe('/developer/panel/journal?outcome=broken&days=1');
    expect(textAt(app, 'journal-toolbar-open').replace(/\s+/g, ' ')).toMatch(/^За сутки ?2$/);
    // The chip's × shows every outcome again.
    await tap(app, '#journal-toolbar-chip-outcome');
    await wait(app, 2000, 'any outcome');
    expect(hasTestId(app, 'journal-toolbar-chip-outcome')).toBe(false);
    expect(rowsOf(app, 'journal-entry-').length).toBeGreaterThan(2);
  });
});
