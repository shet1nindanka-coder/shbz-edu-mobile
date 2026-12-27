// The developer's screens after the sync of 27.12.2026 (docs/spec/100-sync-staff.md §2.9, §2.11): what tells a consequence is there with the hints
// off, what only explains is not; the journal and the monitor speak the language of the interface.
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, tap, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, isHidden, textOf, type HostNode } from './support/tree';

const DEV = 'dev@example.com';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textAt = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID)!));
const fill = async (app: AppHandle, testID: string, text: string) => {
  await app.rntl.fireEvent.changeText(byTestId(app, testID) as never, text);
  await wait(app, 300, `${testID}: typed`);
};

describe('«Настройки» and «Рассылка» with the hints off', () => {
  it('say what a number deletes, and leave the rest to the hints', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel?tab=settings', hints: false });
    expect(textAt(app, 'setting-photoRetentionDays-hint')).toBe('Фото ДЗ и сдач на занятии — единственный срок их хранения; 0 — не удалять автоматически');
    expect(textAt(app, 'setting-completedChecksKept-hint')).toMatch(/^Старые записи истории удаляются/);
    expect(hasTestId(app, 'setting-maxPhotosPerAssignment-hint')).toBe(false);
  });

  it('with the hints on every number has its explanation and its range', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel?tab=settings' });
    expect(textAt(app, 'setting-maxPhotosPerAssignment-hint')).toBe('После проверки можно приложить следующие. Без нейросети — до 30 · от 1 до 30');
    expect(textAt(app, 'setting-photoRetentionDays-hint')).toMatch(/ · от 0 до 3650$/);
  });

  it('the text of a broadcast is «необязательно» until something is typed in it', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel?tab=broadcast', hints: false });
    expect(textAt(app, 'broadcast-body-optional')).toBe('Необязательно');
    await fill(app, 'broadcast-body', 'Завтра занятие в 18:00');
    expect(hasTestId(app, 'broadcast-body-optional')).toBe(false);
  });
});

describe('a new topic, by hand', () => {
  it('says what «Создать тему» waits for from the empty form on, and what will be saved', async () => {
    const app = await visit({ as: DEV, url: '/developer/topics', hints: false });
    await tap(app, '#topics-create');
    await wait(app, 1_000, 'the window');
    const manual = all(app.screen.container as unknown as HostNode, (node) => node.props.accessibilityLabel === 'Вручную' && !isHidden(node))[0];
    await app.rntl.fireEvent.press(manual as never);
    await wait(app, 500, 'the form');
    expect(textAt(app, 'create-hint')).toBe('Нужны название, номера и оба файла.');
    await fill(app, 'create-title', 'Логарифмы');
    await fill(app, 'create-numbers', '1-5, 8, 7');
    expect(textAt(app, 'create-hint')).toBe('Сначала загрузите файл теории и файл заданий.');
    // The field replaces the whole set of a topic: what will be saved is no hint, how the numbers are parted is one.
    expect(textAt(app, 'create-numbers-summary')).toBe('Итоговый список: 1-5, 7-8');
    expect(hasTestId(app, 'create-numbers-format')).toBe(false);
  });
});

describe('the journal in English', () => {
  it('has the sign of a number and the quotes of its language', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/journal?days=30', locale: 'en' });
    const rows = all(app.screen.container as unknown as HostNode, (node) => /^journal-entry-.+-open$/.test(String(node.props.testID)) && !isHidden(node)).map((node) => String(node.props.accessibilityLabel));
    expect(rows.length).toBeGreaterThan(5);
    expect(rows.filter((row) => row.includes('№'))).toEqual([]);
  });
});
