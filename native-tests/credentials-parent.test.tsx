// The window of a new student with its second message, to his parent (docs/spec/100-sync-contract.md §6.6): two messages that never merge, the parent's one
// whole, and the link that counts as sent only after it has been passed on. A new teacher and a new password have none.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Share } from 'react-native';

import { ru } from '@/lib/i18n/dictionaries/ru';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { textOf } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';
const t = ru.consent.teacher;
const LINK = /https:\/\/shbz-edu\.ru\/s\/[2-9a-zA-Z]{12}/;

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const slide = async (app: AppHandle) => {
  await app.advance(600);
  await app.settle();
};
/** When the link of this student was sent, by the rows of the server. */
const linkOf = (app: AppHandle, name: string) => {
  const student = app.mock.backend.store.users.filter((user) => user.name === name)[0]!;
  return app.mock.backend.store.consentLinks.filter((row) => row.studentId === student.id)[0]!;
};
const answerShare = (action: string) => jest.spyOn(Share, 'share').mockImplementation(async () => ({ action }) as Awaited<ReturnType<typeof Share.share>>);

/** What is in the clipboard; a function of the app's own module registry, so it is taken after the start. */
function clipboard(): () => string {
  const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard'); // eslint-disable-line @typescript-eslint/no-require-imports
  const copied = jest.spyOn(Clipboard, 'setStringAsync').mockResolvedValue(true);
  return () => plain(String(copied.mock.calls.at(-1)?.[0] ?? ''));
}

async function addPupil(app: AppHandle): Promise<void> {
  await tap(app, '#students-add');
  await slide(app);
  await fill(app, '#create-student-first-name', 'Глеб');
  await fill(app, '#create-student-last-name', 'Орлов');
  await tap(app, '#create-student-submit');
  await slide(app);
  await slide(app);
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('a new student', () => {
  it('has two messages: his sign-in, and the whole message to his parent with the link and his first name alone', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await addPupil(app);
    const message = textAt(app, 'credentials-parent-message');
    const link = LINK.exec(message)![0];
    const copied = clipboard();
    expect(message).toBe(t.message.replace('{name}', 'Глеб').replace('{link}', link));
    expect(textAt(app, 'credentials-under-age')).toBe(t.underAgeNote);

    await tap(app, '#credentials-copy');
    expect(copied()).toContain('Пароль: ');
    expect(copied()).not.toMatch(LINK);
    // The sign-in was passed on, not the link.
    expect(linkOf(app, 'Глеб Орлов').sentAt).toBeNull();

    await tap(app, '#credentials-parent-copy');
    expect(copied()).toBe(message);
    expect(linkOf(app, 'Глеб Орлов')).toMatchObject({ sentByName: 'Анна Петрова' });
    expect(linkOf(app, 'Глеб Орлов').sentAt).not.toBeNull();
    const first = linkOf(app, 'Глеб Орлов').sentAt;
    await slide(app);
    await tap(app, '#credentials-parent-copy');
    expect(linkOf(app, 'Глеб Орлов').sentAt).toBe(first);

    await tap(app, '#credentials-done');
    await slide(app);
    expect(hasTestId(app, 'credentials-sheet')).toBe(false);
    // The link is the right to answer for the parent: it stays in no list and no journal.
    expect(visibleText(app)).not.toMatch(LINK);
    const token = link.split('/').at(-1)!;
    const { store } = app.mock.backend;
    expect(JSON.stringify([store.auditLogs.filter(() => true), store.notifications.filter(() => true)])).not.toContain(token);
  });

  it('has no fourteen years: the AI is turned off right here, over the message to the parent (round 9)', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await addPupil(app);
    const sheet = textAt(app, 'credentials-sheet');
    expect(sheet.indexOf(t.underAgeNote)).toBeLessThan(sheet.indexOf(t.messageTitle));
    expect(textAt(app, 'credentials-copy')).toBe('Скопировать вход');
    app.mock.controls.set('forceNextError', { method: 'consent.turnStudentAiOff', error: 'serviceUnavailable', times: 1 });
    await tap(app, '#credentials-turn-off');
    expect(hasTestId(app, 'credentials-turn-off-error')).toBe(true);
    await tap(app, '#credentials-turn-off');
    await app.settle();
    expect(textAt(app, 'credentials-ai-off')).toMatch(/^Нейросеть выключила Анна Петрова, сегодня\. Ученику нет 14 лет\.$/);
    expect(hasTestId(app, 'credentials-turn-off')).toBe(false);

    await tap(app, '#credentials-done');
    await slide(app);
    await tap(app, '#students-notice-open');
    await app.settle();
    const student = app.mock.backend.store.users.filter((user) => user.name === 'Глеб Орлов')[0]!;
    expect(app.path()).toBe(`/teacher/students/${student.id}`);
    expect(plain(visibleText(app))).toMatch(/Глеб Орлов без нейросети (· )?проверяете вы/);
  });

  it('shared — the link is sent; the share sheet closed without a choice — it is not', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await addPupil(app);
    const share = answerShare(Share.dismissedAction);
    await tap(app, '#credentials-parent-share');
    expect(share).toHaveBeenCalledTimes(1);
    expect(linkOf(app, 'Глеб Орлов').sentAt).toBeNull();
    share.mockRestore();
    const again = answerShare(Share.sharedAction);
    await tap(app, '#credentials-parent-share');
    expect(plain(String((again.mock.calls[0]![0] as { message: string }).message))).toBe(textAt(app, 'credentials-parent-message'));
    expect(linkOf(app, 'Глеб Орлов').sentAt).not.toBeNull();
  });

  it('a mark that was not taken is said; the next press marks it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await addPupil(app);
    clipboard();
    app.mock.controls.set('forceNextError', { method: 'consent.markConsentLinkSent', error: 'serviceUnavailable', times: 1 });
    await tap(app, '#credentials-parent-copy');
    expect(textAt(app, 'credentials-mark-failed')).toBe(t.markFailed);
    await slide(app);
    await tap(app, '#credentials-parent-copy');
    expect(hasTestId(app, 'credentials-mark-failed')).toBe(false);
    expect(linkOf(app, 'Глеб Орлов').sentAt).not.toBeNull();
  });
});

describe('the developer', () => {
  async function create(app: AppHandle, name: string, login: string): Promise<void> {
    await fill(app, '#create-account-name', name);
    await fill(app, '#create-account-login', login);
    await fill(app, '#create-account-password', 'kofe-utrom-9');
    await tap(app, '#create-account-submit');
    await slide(app);
    await slide(app);
  }

  it('has the message for a new student and none for a new teacher', async () => {
    const app = await visit({ as: DEV, url: '/developer/accounts' });
    await tap(app, '#accounts-add');
    await slide(app);
    await create(app, 'Глеб Орлов', 'gleb.orlov');
    expect(textAt(app, 'credentials-parent-message')).toMatch(LINK);
    await tap(app, '#credentials-done');
    await slide(app);

    await tap(app, '#accounts-add');
    await slide(app);
    await tap(app, 'radio:Учитель');
    await create(app, 'Ирина Власова', 'irina.vlasova');
    expect(textAt(app, 'credentials-sheet')).toContain('Ирина Власова');
    for (const id of ['credentials-parent-message', 'credentials-parent-copy', 'credentials-under-age']) expect(hasTestId(app, id)).toBe(false);
  });

  it('sees how many parents have answered over the students alone, not in a search and not with a filter', async () => {
    const app = await visit({ as: DEV, url: '/developer/accounts', consents: 'fixtures' });
    expect(textAt(app, 'consent-counter-row')).toMatch(/^Согласия родителей\d+\/\d+$/);
    await fill(app, '#accounts-toolbar-search', 'а');
    await slide(app);
    expect(hasTestId(app, 'consent-counter-row')).toBe(false);
    const filtered = await visit({ as: DEV, url: '/developer/accounts?activity=inactive', consents: 'fixtures' });
    expect(hasTestId(filtered, 'consent-counter-row')).toBe(false);
  });
});
