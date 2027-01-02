// The bell sheet: «mark all read» pressed while the list refetch that the sheet started on opening is still
// on its way. That answer was read before the write; it must not bring the unread rows back after the
// count went to zero (which also hides the button, so the user could not repeat the action).
import { describe, expect, it } from '@jest/globals';

import { all, flattenStyle, isHidden } from './support/tree';
import { byTestId, hasTestId, pressTestId, root, visit } from './support/drive';

describe('notifications sheet', () => {
  it('«mark all read» during the opening refetch leaves every row read', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/notifications' });
    expect(hasTestId(app, 'notifications-mark-all')).toBe(true);
    // The list read runs on the server before the write and answers after the optimistic patch.
    app.mock.controls.set('latency', { minMs: 400, maxMs: 400 });
    await app.rntl.act(async () => {
      void app.queryClient.refetchQueries({ queryKey: ['shell', 'listNotifications'] });
    });
    app.mock.controls.set('latency', { minMs: 900, maxMs: 900 });
    await pressTestId(app, 'notifications-mark-all');
    await app.settle();
    const unread = all(
      root(app),
      (node) =>
        typeof node.props.testID === 'string' &&
        node.props.testID.startsWith('notification-') &&
        !isHidden(node) &&
        (node.props.accessibilityState as { selected?: boolean } | undefined)?.selected === true,
    );
    expect(unread.map((node) => String(node.props.testID))).toEqual([]);
    expect(hasTestId(app, 'notifications-mark-all')).toBe(false);
  });

  it('a row raised again while the sheet is open is lit, although its id is known', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/notifications' });
    const id = 'homework-submitted:hw_dasha_first:usr_anna';
    const fill = () => flattenStyle(byTestId(app, `notification-${id}`)?.props.style as never).backgroundColor ?? null;
    expect(byTestId(app, `notification-${id}`)).not.toBeNull();
    const calm = fill();
    // One more photo of the same homework: the one row of it goes to the top, unread.
    app.mock.backend.store.notifications.update(id, { createdAt: new Date().toISOString(), readAt: null });
    await app.rntl.act(async () => {
      void app.queryClient.refetchQueries({ queryKey: ['shell', 'listNotifications'] });
    });
    await app.advance(1000);
    expect(fill()).not.toBe(calm);
    const ids = all(root(app), (node) => typeof node.props.testID === 'string' && String(node.props.testID).startsWith('notification-') && !isHidden(node)).map((node) => String(node.props.testID));
    expect(ids[0]).toBe(`notification-${id}`);
    // A moment later it is a row like the others.
    await app.advance(10_000);
    expect(fill()).toBe(calm);
  });

  // 101 §10.3: lit behind a closed bell it was calm again before anybody saw it.
  it('what has come while the bell was closed is lit when it opens, once; what was there at the start is not', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher' });
    const id = 'homework-submitted:hw_dasha_first:usr_anna';
    const rowIds = () =>
      all(root(app), (node) => typeof node.props.testID === 'string' && String(node.props.testID).startsWith('notification-') && !isHidden(node)).map((node) => String(node.props.testID));
    const fill = (testID: string) => flattenStyle(byTestId(app, testID)?.props.style as never).backgroundColor ?? null;
    const openBell = async () => {
      await app.rntl.act(async () => app.router.navigate('/notifications'));
      await app.advance(700);
    };
    const closeBell = async () => {
      await app.rntl.act(async () => app.router.back());
      await app.settle();
    };
    await openBell();
    const calm = new Set(rowIds().map(fill));
    expect(calm.size).toBe(1);
    await closeBell();

    const closedAt = new Date().toISOString();
    app.mock.backend.store.notifications.update(id, { createdAt: closedAt, readAt: null });
    await app.rntl.act(async () => {
      void app.queryClient.refetchQueries({ queryKey: ['shell', 'listNotifications'] });
    });
    // Long after the moment a row is lit for.
    await app.advance(20_000);
    await openBell();
    // The demo school goes on meanwhile: a running check of Артём may have raised its row as well.
    const { notifications } = app.mock.backend.store;
    const come = rowIds().filter((testID) => notifications.get(testID.replace('notification-', ''))!.createdAt >= closedAt);
    expect(come).toContain(`notification-${id}`);
    expect(rowIds().filter((testID) => !calm.has(fill(testID)))).toEqual(come);
    await app.advance(10_000);
    expect(rowIds().every((testID) => calm.has(fill(testID)))).toBe(true);
    await closeBell();
    await openBell();
    expect(rowIds().every((testID) => calm.has(fill(testID)))).toBe(true);
  });

  it('the fill of a raised row goes out in its time, also when the list changes while it is lit', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/notifications' });
    const id = 'homework-submitted:hw_dasha_first:usr_anna';
    const fill = () => flattenStyle(byTestId(app, `notification-${id}`)?.props.style as never).backgroundColor ?? null;
    const calm = fill();
    app.mock.backend.store.notifications.update(id, { createdAt: new Date().toISOString(), readAt: null });
    await app.rntl.act(async () => {
      void app.queryClient.refetchQueries({ queryKey: ['shell', 'listNotifications'] });
    });
    await app.advance(1000);
    expect(fill()).not.toBe(calm);
    // «Прочитать все» gives the list anew within the moment the row is lit: no news in it, and the clock of the fill goes on.
    await app.rntl.fireEvent.press(byTestId(app, 'notifications-mark-all') as never);
    await app.advance(200);
    expect(hasTestId(app, 'notifications-mark-all')).toBe(false);
    expect(fill()).not.toBe(calm);
    await app.advance(10_000);
    expect(fill()).toBe(calm);
  });

  it('shows every unread row, not only the newest twenty', async () => {
    const app = await visit({ as: 'teacher3@example.com', url: '/teacher' });
    const { store } = app.mock.backend;
    const now = Date.now();
    for (let n = 0; n < 30; n += 1) {
      const at = new Date(now - n * 60_000).toISOString();
      store.notifications.insert({ id: `row-${n}`, userId: 'usr_olga', type: 'platform-announcement', title: `Row ${n}`, body: '', params: null, href: null, createdAt: at, readAt: n < 5 ? at : null });
    }
    await app.open('/notifications');
    await app.settle();
    const rows = all(root(app), (node) => String(node.props.testID ?? '').startsWith('notification-row-') && !isHidden(node));
    expect(rows).toHaveLength(30);
  });
});
