// «Согласия родителей» (docs/spec/100-sync-contract.md §6.3, §6.4) on a phone and on a tablet, the row that leads there, and the picks of the AI for a student it
// may not read about (§6.5), the note in «Звонки» (§6.7) and the seats of a video call.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Share } from 'react-native';

import { byTestId, hasTestId, tap, typeTestId, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';
const plain = (text: string) => text.replace(/\u00a0/g, ' ');
const text = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID)!));
const label = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel));
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));
const answerShare = (action: string) => jest.spyOn(Share, 'share').mockImplementation(async () => ({ action }) as Awaited<ReturnType<typeof Share.share>>);

afterEach(() => {
  jest.restoreAllMocks();
});

/** Of the app that was launched last: every launch has modules of its own. */
function setWindow(width: number, height: number) {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
}
const onTablet = () => setWindow(1180, 820);

describe('«Согласия родителей / Ответили 5 из 9» leads to the page', () => {
  it('is gone during a search and with a filter; the page counts the same', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students', consents: 'fixtures' });
    // Called what it opens (round 9); how many have answered is said in words, and whom it is about is spoken whole (round 10).
    const counted = /Родители ответили: (\d+) из (\d+)/.exec(label(app, 'consent-counter-row'))!;
    expect(text(app, 'consent-counter-row')).toMatch(new RegExp(`^Согласия родителейОтветили ${counted[1]} из ${counted[2]}, всего учеников \\d+$`));
    expect(label(app, 'consent-counter-row')).toContain('Это избранные и ученики занятий на неделе');
    await typeTestId(app, 'students-toolbar-search', 'мар');
    await app.advance(1000);
    await app.settle();
    expect(hasTestId(app, 'consent-counter-row')).toBe(false);
    await typeTestId(app, 'students-toolbar-search', '');
    await app.advance(1000);
    await app.settle();
    await tap(app, '#consent-counter-row');
    expect(app.path()).toBe('/teacher/students/consents');
    expect(plain(visibleText(app))).toContain(counted[0]);
    // Whose list it is the button under the counter says; the sentence stays in the row that leads here and is spoken with the counter.
    expect(plain(visibleText(app))).not.toContain('Это избранные и ученики занятий на неделе');
  });

  // «★ Избранные» of a teacher who has none: the site draws the counter whatever the list holds, and here it is the only way to the page.
  it('stays over an empty list of the favourites', async () => {
    const app = await visit({ as: 'teacher3@example.com', url: '/teacher/students', consents: 'fixtures' });
    const counted = text(app, 'consent-counter-row');
    await tap(app, '#students-toolbar-open');
    await tap(app, '#students-toolbar-option-scope-favorites');
    await tap(app, '#students-toolbar-done');
    await app.advance(1000);
    await app.settle();
    expect(hasTestId(app, 'students-no-matches')).toBe(true);
    expect(text(app, 'consent-counter-row')).toBe(counted);
  });

  it('everybody has answered: there is no such row', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    expect(hasTestId(app, 'consent-counter-row')).toBe(false);
  });
});

describe('the page', () => {
  it('first those it is time to write to; after the reminder the row stays where it was', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/consents', consents: 'fixtures' });
    const order = idsOf(app, /^consent-row-usr_/);
    expect(order[0]).toBe('consent-row-usr_maria');
    expect(label(app, 'consent-row-usr_maria')).toMatch(/^Мария Волкова\. пора\. с нейросетью\. Разрешила сама\. Сообщение родителю подготовили вы/);
    // Nobody has answered for him: there is no chip.
    expect(hasTestId(app, 'consent-chip-usr_kirill')).toBe(false);

    await tap(app, '#consent-row-usr_maria');
    expect(text(app, 'consent-panel-state')).toMatch(/^Нейросеть: можно, ученица разрешила её сама/);
    expect(text(app, 'consent-panel-message')).toMatch(/^Здравствуйте! Напомню про ссылку/);
    expect(text(app, 'consent-send')).toBe('Напомнить');
    const share = answerShare(Share.sharedAction);
    await tap(app, '#consent-send');
    expect(share).toHaveBeenCalledTimes(1);
    expect(text(app, 'consent-panel-state')).toMatch(/Сообщение родителю .+, напоминание .+, ответа нет$/);
    expect(idsOf(app, /^consent-row-usr_/)).toEqual(order);

    await tap(app, '#consent-open-summary');
    await app.settle();
    expect(app.path()).toBe('/teacher/students/usr_maria');
  });

  it('the answer of the parent comes to the open page: the counter, the row in its place and the open sheet', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/consents', consents: 'fixtures' });
    const answered = () => Number(/Родители ответили: (\d+) из/.exec(plain(visibleText(app)))?.[1]);
    const before = answered();
    const order = idsOf(app, /^consent-row-usr_/);
    await tap(app, '#consent-row-usr_kirill');
    answerShare(Share.sharedAction);
    await tap(app, '#consent-send');
    expect(answered()).toBe(before);
    // 45 s of the scripted parent, and the event is read within the rhythm of an overview (`planRefresh`).
    await app.advance(60_000);
    await app.settle();
    expect(answered()).toBe(before + 1);
    expect(text(app, 'consent-panel-state')).toMatch(/^Согласие: Наталья Зайцева, .+ Нейросеть: можно$/);
    expect(label(app, 'consent-row-usr_kirill')).toMatch(/^Кирилл Зайцев\. с нейросетью\. Согласие: Наталья Зайцева/);
    expect(idsOf(app, /^consent-row-usr_/)).toEqual(order);
  });

  it('a tablet has the panel beside the list; the developer opens it under his own address', async () => {
    const app = await visit({ as: DEV, url: '/developer/students/consents', consents: 'fixtures', arrange: onTablet });
    expect(hasTestId(app, 'consent-panel')).toBe(true);
    await typeTestId(app, 'consents-toolbar-search', 'Илья');
    await app.advance(1000);
    await app.settle();
    expect(text(app, 'consent-panel-state')).toMatch(/^Согласие: Ольга Смирнова/);
    // The parent has answered: the link may be asked for again, but nothing calls for it.
    expect([hasTestId(app, 'consent-send'), hasTestId(app, 'consent-panel-message')]).toEqual([false, false]);
    await tap(app, '#consent-again');
    expect(text(app, 'consent-send')).toBe('Отправить ссылку');
    expect(text(app, 'consent-panel-message')).toMatch(/^Здравствуйте! Илья занимается/);
    await tap(app, '#consent-open-summary');
    expect(app.path()).toBe('/developer/students/usr_ilya');
  });

  it('what was opened by hand stays open when the window becomes narrow, what the page opened by itself does not', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/consents', consents: 'fixtures', arrange: onTablet });
    expect(hasTestId(app, 'consent-panel')).toBe(true);
    const narrow = async (width: number, height: number) => {
      await app.rntl.act(async () => setWindow(width, height));
      await app.settle();
    };
    await narrow(507, 820);
    expect(hasTestId(app, 'consent-panel')).toBe(false);
    expect(hasTestId(app, 'consent-sheet')).toBe(false);
    await narrow(1180, 820);
    await tap(app, '#consent-row-usr_dasha');
    await narrow(507, 820);
    expect(text(app, 'consent-panel-state')).toContain('Сообщение родителю подготовили вы');
    expect(hasTestId(app, 'consent-sheet')).toBe(true);
  });

  // «1 из 1» over the one who was found read as «everybody has answered», and with nobody found the line went and the field jumped under the finger.
  it('a search changes neither the counter nor whom it counts; one that finds nobody says so', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/consents', consents: 'fixtures' });
    const counter = () => /Родители ответили: \d+ из \d+/.exec(plain(visibleText(app)))?.[0];
    const counted = counter();
    expect(counted).toBeDefined();
    for (const [query, found] of [['саш', 1], ['щщщ', 0]] as const) {
      await typeTestId(app, 'consents-toolbar-search', query);
      await app.advance(1000);
      await app.settle();
      expect(idsOf(app, /^consent-row-usr_/)).toHaveLength(found);
      expect(counter()).toBe(counted);
    }
    expect(hasTestId(app, 'consents-empty')).toBe(true);
    await typeTestId(app, 'consents-toolbar-search', '');
    await app.advance(1000);
    await app.settle();
    expect(counter()).toBe(counted);
  });
});

describe('«Без нейросети» (round 9)', () => {
  it('leaves those the teacher checks himself, with their number, and is taken off', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/consents', consents: 'fixtures' });
    const everybody = idsOf(app, /^consent-row-usr_/).length;
    await tap(app, '#consents-toolbar-open');
    await tap(app, '#consents-toolbar-option-ai-off');
    await tap(app, '#consents-toolbar-done');
    await app.advance(1000);
    await app.settle();
    const shown = idsOf(app, /^consent-row-usr_/);
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(everybody);
    for (const row of shown) expect(label(app, row)).toContain('без нейросети');
    expect(plain(visibleText(app))).toContain(`Без нейросети · ${shown.length}`);
  });

  it('the developer sees the whole school at once, and his counter is the same', async () => {
    const app = await visit({ as: DEV, url: '/developer/accounts', consents: 'fixtures' });
    const [, answered, total] = /Ответили (\d+) из (\d+)/.exec(text(app, 'consent-counter-row'))!;
    await tap(app, '#consent-counter-row');
    await app.settle();
    expect(plain(visibleText(app))).toContain(`Родители ответили: ${answered} из ${total}`);
    expect(Number(total)).toBe(app.mock.backend.store.users.filter((user) => user.role === 'STUDENT').length);
  });
});

describe('a pick by the wish alone (§6.5), with the hints off', () => {
  it('a new lesson: said over the field, no speed, and the button leads to the wish', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_kirill', consents: 'fixtures', hints: false });
    expect(text(app, 'lesson-new-by-note')).toMatch(/^Сведения об этом ученике нейросеть не получает/);
    expect(hasTestId(app, 'lesson-new-speed')).toBe(false);
    expect(String(byTestId(app, 'lesson-new-note')?.props.placeholder)).not.toContain('Пусто');
    // With a consent nothing of it is there.
    const allowed = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya', consents: 'fixtures', hints: false });
    expect(hasTestId(allowed, 'lesson-new-by-note')).toBe(false);
    expect(hasTestId(allowed, 'lesson-new-speed')).toBe(true);
  });

  it('a homework after a lesson names those it is true for, and needs no wish', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/new?lessonId=les_live', consents: 'fixtures', hints: false });
    const said = hasTestId(app, 'draft-new-by-note') ? text(app, 'draft-new-by-note') : '';
    expect(said).toMatch(/^Без сведений об ученике/);
    expect(said).toContain('Кирилл Зайцев');
    expect(said).not.toContain('Илья Смирнов');
    // An empty wish is an answer here, and the field says so.
    expect(plain(String(byTestId(app, 'draft-new-note')?.props.placeholder))).toContain('Пусто — темы этого занятия');
  });
});

describe('«Звонки» and «Открытое занятие»', () => {
  it('«согласия ещё нет» is the last part of the caption, and is spoken', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls', consents: 'fixtures' });
    expect(text(app, 'call-record-usr_kirill')).toMatch(/согласия ещё нет/);
    expect(label(app, 'call-record-usr_kirill')).toMatch(/согласия ещё нет$/);
    expect(text(app, 'call-record-usr_ilya')).not.toMatch(/согласия/);
  });

  it('what a failed try does to the reminder is said only while it is chosen, with the hints off too', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls', hints: false });
    await tap(app, '#call-record-usr_kirill');
    expect(hasTestId(app, 'call-record-attempt')).toBe(false);
    await tap(app, ':Не дозвонились');
    expect(text(app, 'call-record-attempt')).toBe('Неудачная попытка сохранится в истории, но не сбросит отсчёт напоминания.');
  });

  it('twelve places: the video call holds eleven', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?kind=open', hints: false });
    expect(hasTestId(app, 'open-lesson-call-seats')).toBe(false);
    await tap(app, '#open-lesson-capacity-plus');
    expect(text(app, 'open-lesson-capacity-value')).toBe('11');
    expect(hasTestId(app, 'open-lesson-call-seats')).toBe(false);
    await tap(app, '#open-lesson-capacity-plus');
    expect(text(app, 'open-lesson-call-seats')).toBe('В видеозвонок помещаются 11 учеников');
  });
});
