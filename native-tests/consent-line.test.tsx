// The consent on a student's card (docs/spec/100-sync-contract.md §6.1, §6.2): the line on «Сводка» with its one button, the two rows of the «⋯» on every
// tab, the three questions, and what goes with a «no».
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Share } from 'react-native';

import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { textOf } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const card = (id: string, tab = '') => `/teacher/students/${id}${tab}`;
const open = (url: string, as: typeof ANNA | typeof IGOR = ANNA) => visit({ as, url, consents: 'fixtures' });
const plain = (text: string) => text.replace(/\u00a0/g, ' ');
const text = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID)!));
const disabled = (app: AppHandle, testID: string) => (byTestId(app, testID)?.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled === true;
const answerShare = (action: string) => jest.spyOn(Share, 'share').mockImplementation(async () => ({ action }) as Awaited<ReturnType<typeof Share.share>>);

afterEach(() => {
  jest.restoreAllMocks();
});

describe('the line about the AI and the parent', () => {
  it('opens the message, which is read before it is sent: shared it is marked, and 45 seconds later the open card has the answer', async () => {
    const app = await open(card('usr_kirill'));
    expect(text(app, 'consent-line')).toMatch(/^Нейросеть ученик разрешит сам, когда впервые отдаст ей решение\. Сообщение родителю подготовил Игорь Соколов .+, ответа нет$/);
    // The button sent at once, and a teacher who wanted to read it first wrote to a mother (round 9): now it opens the message whole.
    expect(text(app, 'consent-message')).toBe('Сообщение родителю');
    expect(hasTestId(app, 'consent-send')).toBe(false);
    await tap(app, '#consent-message');
    await app.settle();
    expect(text(app, 'consent-panel-message')).toMatch(/^Здравствуйте! Кирилл занимается на учебной платформе нашей школы\./);
    expect(hasTestId(app, 'consent-open-summary')).toBe(false);
    expect(text(app, 'consent-line')).toContain('Игорь Соколов');
    expect(text(app, 'consent-send')).toBe('Отправить ссылку');

    // Closed without a choice: nobody has been written to.
    const share = answerShare(Share.dismissedAction);
    await tap(app, '#consent-send');
    expect(share).toHaveBeenCalledTimes(1);
    const { message } = share.mock.calls[0]![0] as { message: string };
    expect(message).toMatch(/^Здравствуйте! Кирилл занимается на учебной платформе нашей школы\./);
    expect(message).toMatch(/https:\/\/shbz-edu\.ru\/s\/\w{12}/);
    expect(text(app, 'consent-line')).toContain('Игорь Соколов');

    answerShare(Share.sharedAction);
    await tap(app, '#consent-send');
    expect(text(app, 'consent-line')).toContain('Сообщение родителю подготовили вы');
    expect(hasTestId(app, 'consent-send-error')).toBe(false);

    await app.advance(50_000);
    await app.settle();
    // The answer stands in the open window, the request is folded; on the page — one muted line, and nothing to press.
    expect(hasTestId(app, 'consent-panel-message')).toBe(false);
    expect(hasTestId(app, 'consent-again')).toBe(true);
    expect(text(app, 'consent-line')).toMatch(/^Согласие: Наталья Зайцева, .+ Нейросеть: можно$/);
    expect(hasTestId(app, 'consent-card')).toBe(false);
    expect(hasTestId(app, 'consent-send')).toBe(false);
  });

  it('the message has gone and the school was not told: it says so under the button', async () => {
    const app = await open(card('usr_kirill'));
    answerShare(Share.sharedAction);
    app.mock.controls.set('forceNextError', { method: 'consent.markConsentLinkSent', error: 'serviceUnavailable', times: 1 });
    await tap(app, '#consent-message');
    await app.settle();
    await tap(app, '#consent-send');
    expect(hasTestId(app, 'consent-send-error')).toBe(true);
    expect(text(app, 'consent-line')).toContain('Игорь Соколов');
  });

  it('stands on «Сводка» alone and first; a newcomer has it too', async () => {
    const app = await open(card('usr_timur'));
    expect(text(app, 'consent-line')).toMatch(/Родителю ещё не писали$/);
    const page = plain(visibleText(app));
    expect(page.indexOf('Родителю ещё не писали')).toBeLessThan(page.indexOf('ещё не занимался'));
    for (const tab of ['/review', '/lessons'] as const) {
      const other = await open(card('usr_timur', tab));
      expect(hasTestId(other, 'consent-line')).toBe(false);
      await tap(other, '#student-card-menu');
      expect(hasTestId(other, 'student-menu-ai')).toBe(true);
      expect(hasTestId(other, 'student-menu-cancel-answer')).toBe(true);
    }
  });
});

describe('the two rows of the «⋯»', () => {
  it('turned off with a reason: nothing is chosen for the teacher, and what the AI wrote is gone', async () => {
    const app = await open(card('usr_polina'));
    expect(hasTestId(app, 'about-portrait')).toBe(true);
    expect(text(app, 'about-profile-visibility')).toMatch(/^Видят учителя и ИИ/);
    await tap(app, '#student-card-menu');
    expect(text(app, 'student-menu-ai')).toBe('Выключить нейросеть');
    await tap(app, '#student-menu-ai');
    await app.settle();
    const dialog = text(app, 'consent-off-dialog');
    expect(dialog).toMatch(/^Выключить нейросеть\?Полина Морозова/);
    expect(dialog).toContain('Резюме от ИИ, пояснения к наборам');
    // Without a reason the button turns nothing off and says what is missing.
    expect(dialog).toContain('Почему?');
    await tap(app, 'button:Выключить');
    expect(text(app, 'consent-off-reason-missing')).toBe('Выберите причину');
    expect(hasTestId(app, 'consent-off-dialog')).toBe(true);
    await tap(app, '#consent-off-reason-under-age');
    expect(hasTestId(app, 'consent-off-reason-missing')).toBe(false);
    await tap(app, 'button:Выключить');
    await app.settle();
    expect(hasTestId(app, 'consent-off-dialog')).toBe(false);
    // The line itself says it: over it the banner of the other tabs would say the same twice.
    expect(text(app, 'consent-line')).toMatch(/^Нейросеть выключила Анна Петрова, .+ Ученице нет 14 лет\./);
    expect(hasTestId(app, 'student-card-notice')).toBe(false);
    // The summary is erased, and there is no card without one.
    expect(hasTestId(app, 'about-portrait')).toBe(false);
    expect(text(app, 'about-profile-visibility')).toMatch(/^Видят учителя, ученик — нет/);

    await tap(app, '#student-card-menu');
    expect(text(app, 'student-menu-ai')).toBe('Включить нейросеть');
    await tap(app, '#student-menu-ai');
    await app.settle();
    expect(text(app, 'consent-on-dialog')).toContain('Включайте, если ученику уже есть 14 лет.');
    await tap(app, 'button:Включить');
    await app.settle();
    expect(text(app, 'consent-line')).toMatch(/^Согласие: Елена Морозова/);
  });

  it('a cancelled answer: what comes back is said beforehand, and it is back; another tab says it in the banner', async () => {
    const app = await open(card('usr_sofia', '/review'));
    await tap(app, '#student-card-menu');
    // The parent is against: a teacher does not turn it on over his word, and has nothing to turn off.
    expect(disabled(app, 'student-menu-ai')).toBe(true);
    expect(text(app, 'student-menu-ai')).toBe('Выключить нейросетьРодитель против');
    await tap(app, '#student-menu-cancel-answer');
    await app.settle();
    expect(text(app, 'consent-cancel-restores')).toBe('Снова будет действовать прежний ответ родителя: нейросеть можно.');
    expect(hasTestId(app, 'consent-cancel-erases')).toBe(false);
    await tap(app, 'button:Отменить ответ');
    await app.settle();
    expect(text(app, 'student-card-notice')).toMatch(/Нейросеть: можно$/);
  });

  it('he has turned it off himself: the row forbids it, and every tab says under his name who checks (round 9)', async () => {
    const app = await open(card('usr_nikita', '/review'));
    expect(plain(visibleText(app))).toMatch(/Никита Орехов без нейросети (· )?проверяете вы/);
    await tap(app, '#student-card-menu');
    expect(text(app, 'student-menu-ai')).toBe('Запретить нейросеть');
    await tap(app, '#student-menu-ai');
    await app.settle();
    expect(text(app, 'consent-off-dialog')).toMatch(/^Запретить нейросеть\?/);
    // The button does what the title says: «Выключить» was asked of what is off already (Светлана, round 9).
    expect(text(app, 'consent-off-dialog')).toMatch(/Запретить$|Запретить[А-Я]/);
    expect(text(app, 'consent-off-dialog')).not.toContain('Выключить');
  });

  it('without a parent’s answer there is nothing to cancel, and the row says so', async () => {
    const app = await open(card('usr_orphan'), IGOR);
    await tap(app, '#student-card-menu');
    expect(text(app, 'student-menu-ai')).toBe('Включить нейросеть');
    expect(disabled(app, 'student-menu-cancel-answer')).toBe(true);
    expect(text(app, 'student-menu-cancel-answer')).toBe('Отменить ответ родителяРодитель ещё не ответил');
  });

  it('somebody has answered meanwhile: the question closes, and the card has the new state', async () => {
    const app = await open(card('usr_sofia'));
    await tap(app, '#student-card-menu');
    await tap(app, '#student-menu-cancel-answer');
    await app.settle();
    // Игорь has cancelled it a moment earlier.
    const { consent, store } = app.mock.backend;
    const { parentAnswerId } = consent.view(store.users.get('usr_sofia')!).actions;
    expect(consent.cancel('usr_sofia', parentAnswerId!, 'Игорь Соколов')).toBe(true);
    await tap(app, 'button:Отменить ответ');
    await app.settle();
    expect(hasTestId(app, 'consent-cancel-dialog')).toBe(false);
    expect(text(app, 'student-card-notice')).toBe('Ответ уже изменился.');
  });
});

describe('the list of his homework', () => {
  it('says with the hints on how a card is opened, and whose the marks are once a check has set some; never with them off', async () => {
    const app = await visit({ as: ANNA, url: card('usr_ilya', '/review'), hints: true });
    expect(text(app, 'review-hint')).toBe('Раскройте ДЗ, чтобы увидеть фото и номера. Проверка ИИ ставит отметки сама, поправить можно любую.');
    const off = await visit({ as: ANNA, url: card('usr_ilya', '/review'), hints: false });
    expect(hasTestId(off, 'review-hint')).toBe(false);
  });

  it('sent without the AI: «ждут проверки» on the card and over the photos, nobody has failed to check them', async () => {
    const app = await open(card('usr_orphan', '/review?assignmentId=hw_orphan_sent'), IGOR);
    expect(text(app, 'review-waiting-hw_orphan_sent')).toMatch(/^ждут проверки · фото /);
    expect(plain(visibleText(app))).toMatch(/Ждут проверки · фото /);
    expect(plain(visibleText(app))).not.toContain('ИИ не проверил');
  });
});

describe('a student whom the AI may not read about', () => {
  it('an old summary stays to be read, and «Обновить» is grey with its reason', async () => {
    const app = await visit({
      as: IGOR,
      url: card('usr_sasha'),
      consents: 'fixtures',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        store.profiles.update(store.profiles.findUnique('userId', 'usr_sasha')!.id, { aiPortrait: 'Саша решает логарифмы.', portraitUpdatedAt: '2026-11-14T09:00:00.000Z' });
      },
    });
    expect(text(app, 'about-portrait-text')).toBe('Саша решает логарифмы.');
    expect(disabled(app, 'about-portrait-refresh')).toBe(true);
    expect(text(app, 'about-portrait-no-consent')).toBe('Резюме не обновить: нейросеть этому ученику ещё не разрешена или выключена.');
  });

  it('«Изменить с ИИ»: over the field — by the wish alone; the button asks for it, and the consequence is no hint', async () => {
    const app = await visit({ as: IGOR, url: card('usr_orphan', '/review?assignmentId=hw_orphan_1'), consents: 'fixtures', hints: false });
    await tap(app, '#review-ai-edit-hw_orphan_1');
    expect(text(app, 'homework-ai-edit-by-note')).toMatch(/^Сведения об этом ученике нейросеть не получает/);
    expect(text(app, 'homework-ai-edit-note')).toMatch(/^Изменение применится сразу/);
    expect(text(app, 'homework-ai-edit-submit')).toBe('Написать просьбу');
    await tap(app, '#homework-ai-edit-submit');
    expect(hasTestId(app, 'homework-ai-edit-error')).toBe(false);
  });
});
