// The student's own word about the AI in his profile (docs/spec/100-sync-contract.md §5.7, the table of §4.1): one sentence, one button while nobody but
// himself is against it, the window before it is turned on and the question before it is turned off.
import { describe, expect, it } from '@jest/globals';

import { ApiError } from '@/api/errors';
import { shell } from '@/i18n/mobile/shell';
import { ru } from '@/lib/i18n/dictionaries/ru';
import { CONSENT_VERSION } from '@/lib/legal/documents/consent';

import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import { passEntry } from './support/entry';
import type { AppHandle, PersonaLogin } from './support/launch';
import { textOf } from './support/tree';

const t = ru.consent.student;
const set = ru.consent.settings;

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const slide = async (app: AppHandle) => {
  await app.advance(600);
  await app.settle();
};
/** Кирилл, who has not answered, has passed the question at the entry by: the profile asks him (101 §7.3). */
const profile = (as: PersonaLogin) => visit({ as, url: '/settings', consents: 'fixtures', arrange: () => passEntry('usr_kirill') });
/** The sentence with any day in the place of `{date}`. */
const sentence = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{date\\}', '\\d+ \\S+')}$`);
const button = (app: AppHandle) => (hasTestId(app, 'settings-ai-on') ? 'on' : hasTestId(app, 'settings-ai-off') ? 'off' : null);
const own = (app: AppHandle, login: string) => {
  const { store } = app.mock.backend;
  const user = store.users.filter((entry) => entry.email === login)[0]!;
  return store.consentAnswers.by('studentId', user.id).filter((row) => row.givenBy === 'student' && row.endedAt === null);
};

describe('the sentence and its button', () => {
  it.each([
    ['kirill@example.com', set.ask, 'on'],
    ['maria@example.com', set.ownYes, 'off'],
    ['ilya@example.com', set.parentYes, 'off'],
    ['sasha@example.com', set.ownNo, 'on'],
    ['nikita@example.com', set.ownNo, 'on'],
    // Of the parent and of the school he reads the decision alone, and there is nothing to press.
    ['sofia@example.com', set.parentNo, null],
    ['egor@example.com', set.parentNo, null],
    ['lev@example.com', set.underAge, null],
  ] as const)('%s', async (as, text, press) => {
    const app = await profile(as);
    expect(textAt(app, 'settings-ai-state')).toMatch(sentence(text));
    expect(button(app)).toBe(press);
    for (const name of ['Орлова Анна', 'Анна Орлова', 'Ирина Лебедева', 'Игорь']) expect(textAt(app, 'settings-ai')).not.toContain(name);
  });

  it('is not there for the staff, nor when it could not be read', async () => {
    for (const as of ['teacher@example.com', 'dev@example.com'] as const) expect(hasTestId(await profile(as), 'settings-ai')).toBe(false);
    const app = await visit({
      as: 'maria@example.com',
      url: '/settings',
      arrange: ({ mock }) => mock.controls.set('forceNextError', { method: 'consent.getAiConsent', error: 'notFound', times: 5 }),
    });
    expect([hasTestId(app, 'settings-screen'), hasTestId(app, 'settings-ai'), hasTestId(app, 'settings-ai-loading')]).toEqual([true, false, false]);
  });
});

describe('he changes his mind', () => {
  it('allows it in the window, turns it off after a question, and the button is right each time', async () => {
    const app = await profile('kirill@example.com');
    await tap(app, '#settings-ai-on');
    await slide(app);
    expect(plain(visibleText(app))).toContain(t.what);
    await tap(app, '#ai-consent-allow');
    await slide(app);
    expect([hasTestId(app, 'ai-consent'), button(app)]).toEqual([false, 'off']);
    expect(textAt(app, 'settings-ai-state')).toMatch(sentence(set.ownYes));
    expect(own(app, 'kirill@example.com')).toMatchObject([{ aiAllowed: true, version: CONSENT_VERSION }]);

    await tap(app, '#settings-ai-off');
    await slide(app);
    const asked = plain(textOf(byTestId(app, 'settings-ai-off-confirm')!));
    for (const text of [t.turnOffTitle, t.turnOffEffect, t.turnOffErased, t.turnOffSent, t.turnOff, t.turnOffKeep]) expect(asked).toContain(text);
    await tap(app, '#settings-ai-keep');
    await slide(app);
    expect(own(app, 'kirill@example.com')).toMatchObject([{ aiAllowed: true }]);
    await tap(app, '#settings-ai-off');
    await slide(app);
    await tap(app, '#settings-ai-off-confirmed');
    await slide(app);
    expect(textAt(app, 'settings-ai-state')).toMatch(sentence(set.ownNo));
    expect(button(app)).toBe('on');
    expect(own(app, 'kirill@example.com')).toMatchObject([{ aiAllowed: false }]);
  });

  // Полина, round 9: nothing said that the photos she had attached would wait for the teacher.
  it('the question names the homeworks whose photos the teacher will check, apart from the legal text', async () => {
    const copy = shell.ru.settings;
    const photo = (app: Pick<AppHandle, 'mock'>, assignmentId: string) => {
      const { store } = app.mock.backend;
      const [known] = store.homeworkPhotos.all();
      if (!known) throw new Error('a photo is needed');
      store.homeworkPhotos.insert({ ...known, id: `pht_${assignmentId}`, assignmentId });
    };
    const app = await visit({
      as: 'maria@example.com',
      url: '/settings',
      consents: 'fixtures',
      arrange: (launched) => {
        const { store } = launched.mock.backend;
        for (const row of store.homeworkPhotos.all()) if (store.homeworks.get(row.assignmentId)?.studentId === 'usr_maria') store.homeworkPhotos.delete(row.id);
      },
    });
    await tap(app, '#settings-ai-off');
    await slide(app);
    expect(hasTestId(app, 'settings-ai-photos')).toBe(false);
    await tap(app, '#settings-ai-keep');
    await slide(app);
    const { store } = app.mock.backend;
    const [homework] = store.homeworks.filter((row) => row.studentId === 'usr_maria');
    if (!homework) throw new Error('a homework of hers is needed');
    store.homeworks.update(homework.id, { title: 'Контрольная', deadlineAt: new Date(Date.now() + 86_400_000).toISOString() });
    for (const link of store.homeworkNumbers.by('assignmentId', homework.id)) store.statuses.deleteWhere((row) => row.studentId === 'usr_maria' && row.homeworkNumberId === link.homeworkNumberId);
    photo(app, homework.id);
    await app.rntl.act(async () => void app.queryClient.refetchQueries({ queryKey: ['studentWork', 'listHomeworks'] }));
    await slide(app);
    await tap(app, '#settings-ai-off');
    await slide(app);
    expect(textAt(app, 'settings-ai-photos')).toBe(copy.aiOffPhotos.replace('{homeworks}', 'Контрольная'));
    for (const text of [t.turnOffEffect, t.turnOffErased, t.turnOffSent]) expect(textAt(app, 'settings-ai-off-confirm')).toContain(text);

    // Off, the photo is with the teacher; on again it stays there, and the card says so until the page is left.
    await tap(app, '#settings-ai-off-confirmed');
    await slide(app);
    expect(hasTestId(app, 'settings-ai-waiting')).toBe(false);
    for (const row of store.homeworkPhotos.by('assignmentId', homework.id)) store.homeworkPhotos.update(row.id, { createdAt: new Date().toISOString() });
    await tap(app, '#settings-ai-on');
    await slide(app);
    await app.rntl.fireEvent.press(byTestId(app, 'ai-consent-allow') as never);
    // Мария: the sentence and the button are one answer, also while the window is on its way out.
    for (let step = 0; step < 12; step += 1) {
      await app.advance(100);
      const isOn = button(app) === 'off';
      expect(sentence(isOn ? set.ownYes : set.ownNo).test(textAt(app, 'settings-ai-state'))).toBe(true);
    }
    await slide(app);
    expect(textAt(app, 'settings-ai-waiting')).toBe(`${copy.aiOnWaiting}${shell.ru.tabs.homeworks}`);
    await tap(app, '#settings-ai-homeworks');
    expect(app.path()).toBe('/student/homeworks');
    await app.open('/settings');
    expect([button(app), hasTestId(app, 'settings-ai-waiting')]).toEqual(['off', false]);
  });

  it('closed without an answer nothing has changed', async () => {
    const app = await profile('kirill@example.com');
    await tap(app, '#settings-ai-on');
    await slide(app);
    await tap(app, `button:${t.close}`);
    await slide(app);
    expect(hasTestId(app, 'ai-consent')).toBe(false);
    expect([textAt(app, 'settings-ai-state'), own(app, 'kirill@example.com')]).toEqual([set.ask, []]);
  });

  it('a «no» that was not taken is said; one whose answer alone was lost is found on the server', async () => {
    const app = await profile('maria@example.com');
    const turnOff = async () => {
      await tap(app, '#settings-ai-off');
      await slide(app);
      await tap(app, '#settings-ai-off-confirmed');
      await slide(app);
    };
    app.mock.controls.set('forceNextError', { method: 'consent.setAiConsent', error: 'network', times: 1 });
    await turnOff();
    expect([textAt(app, 'settings-ai-error'), button(app)]).toEqual([t.failed, 'off']);

    const { consent } = app.runtime.api;
    const send = consent.setAiConsent;
    consent.setAiConsent = async (input) => {
      await send(input);
      throw new ApiError({ code: 'network', message: 'no answer', status: 0 });
    };
    await turnOff();
    expect([hasTestId(app, 'settings-ai-error'), button(app)]).toEqual([false, 'on']);
    expect(own(app, 'maria@example.com')).toMatchObject([{ aiAllowed: false }]);
  });
});
