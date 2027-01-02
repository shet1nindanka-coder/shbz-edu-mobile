// The recipients of a broadcast by a keyboard (docs/spec/101-sync-contract.md R28): Enter ticks the one who is found, never takes a tick away and chooses
// nobody among several.
import { describe, expect, it } from '@jest/globals';

import { byTestId, tap, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { textOf, type HostNode } from './support/tree';

const search = (app: AppHandle) => byTestId(app, 'recipients-search') as never;
const write = async (app: AppHandle, query: string) => {
  await app.rntl.fireEvent.changeText(search(app), query);
  await app.advance(100);
};
const enter = async (app: AppHandle) => {
  await app.rntl.fireEvent(search(app), 'submitEditing', { nativeEvent: { text: '' } });
  await app.advance(100);
};
const count = (app: AppHandle) => textOf(byTestId(app, 'recipients-sheet-count') as HostNode);
const keeps = (app: AppHandle) => (byTestId(app, 'recipients-search') as HostNode).props.submitBehavior;

describe('the recipients of a broadcast', () => {
  it('Enter ticks the only one found and the one whose login is typed whole, and nobody else', async () => {
    const app = await visit({ as: 'dev@example.com', url: '/developer/panel?tab=broadcast' });
    await tap(app, 'Выбранным');
    await tap(app, '#broadcast-pick');
    await app.settle();
    await write(app, 'а');
    expect(keeps(app)).toBe('blurAndSubmit');
    await enter(app);
    expect(count(app)).toBe('');

    await write(app, 'полина м');
    expect(keeps(app)).toBe('submit');
    await enter(app);
    expect(count(app)).toBe('Выбрано: 1');
    // The field is empty for the next name; the same one once more: still ticked.
    expect((byTestId(app, 'recipients-search') as HostNode).props.value).toBe('');
    await write(app, 'полина м');
    await enter(app);
    expect(count(app)).toBe('Выбрано: 1');

    await write(app, 'ilya@example.com');
    await enter(app);
    expect(count(app)).toBe('Выбрано: 2');
  });

  // Two Егор Лебедев, told apart by their logins: he taps the one he means and presses «Найти» to put the keyboard away.
  it('… nor the other namesake once one of them has been tapped', async () => {
    const app = await visit({ as: 'dev@example.com', url: '/developer/panel?tab=broadcast' });
    await tap(app, 'Выбранным');
    await tap(app, '#broadcast-pick');
    await app.settle();
    await write(app, 'егор леб');
    const [one] = app.mock.backend.store.users.filter((user) => user.name === 'Егор Лебедев');
    await app.rntl.fireEvent.press(app.screen.getByTestId(`recipient-${one!.id}`));
    await app.advance(100);
    expect(count(app)).toBe('Выбрано: 1');
    expect(keeps(app)).toBe('blurAndSubmit');
    await enter(app);
    expect(count(app)).toBe('Выбрано: 1');
    expect((byTestId(app, 'recipients-search') as HostNode).props.value).toBe('егор леб');
  });
});
