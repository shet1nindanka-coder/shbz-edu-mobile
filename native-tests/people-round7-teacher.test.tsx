// What the two teachers met on the seventh walk of the test people (docs/qa/round-07.md): «Сводка» answers a parent over the phone, a past
// lesson says how it ended, the calls and the card lead to each other, a list answers its filter. Driven through the UI on the mock
// server. It is Monday, 16 November 2026, noon in Moscow.
import { describe, expect, it } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const KIRILL = '/teacher/students/usr_kirill';
const ILYA = '/teacher/students/usr_ilya';
const MARIA = '/teacher/students/usr_maria';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
/** The hour of the device («08:20» UTC is 11:20 on a Moscow one): the tests run in both zones. */
const here = (utc: string): string => {
  const at = new Date(`2026-11-16T${utc}:00.000Z`);
  return [at.getHours(), at.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':');
};
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const valueOf = (app: AppHandle, id: string): string => String(byTestId(app, id)?.props.value ?? '');
const pageOf = (app: AppHandle): string => app.path().split('?')[0]!;
const stateOf = (app: AppHandle, id: string) => (byTestId(app, id)?.props.accessibilityState ?? {}) as { selected?: boolean; expanded?: boolean };
const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(rootOf(app), (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

const setWindow = (width: number, height: number) => {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};
const onSide: NonNullable<LaunchOptions['arrange']> = () => setWindow(1180, 820);
const upright: NonNullable<LaunchOptions['arrange']> = () => setWindow(820, 1180);

describe('«Сводка» of a student', () => {
  const BLOCKS = /^about-(portrait|discipline|current|weak|level|profile)$/;

  it('begins with what a parent asks about: the homework and who was there; the note is last', async () => {
    const phone = await visit({ as: ANNA, url: KIRILL });
    expect(idsOf(phone, BLOCKS)).toEqual(['about-portrait', 'about-discipline', 'about-current', 'about-weak', 'about-level', 'about-profile']);
    const tablet = await visit({ as: ANNA, url: KIRILL, arrange: onSide });
    // Two columns: how he works and what he does, beside where he fails and how fast.
    expect(idsOf(tablet, BLOCKS)).toEqual(['about-portrait', 'about-discipline', 'about-current', 'about-weak', 'about-level', 'about-profile']);
    expect(textAt(tablet, 'about-homework-pace')).toBe('просрочено 2');
    expect(textAt(tablet, 'about-parent-call')).toBe('Звонок родителям27 сент. · 50 дней назадне дозвонились 13 нояб.');
    // What was said to a parent stays in «Звонки».
    expect(visibleText(tablet)).not.toContain('Мама просит');
    expect(textAt(tablet, 'about-no-errors')).toBe('За 30 дней ни одного ДЗ не сдано');
    expect(textAt(tablet, 'about-red-numbers-top_quadratic')).toBe('№ 207, 211, 218');
  });

  it('his last lessons say the hour and whether he was there, and open; one with another teacher does not', async () => {
    const app = await visit({ as: ANNA, url: KIRILL });
    expect(labelOf(app, 'about-lesson-les_g_unfinalized')).toBe(`Открытое занятие · Производная. вчера, ${here('14:00')}. не был`);
    expect(textAt(app, 'about-lesson-result-les_g4')).toBe('былне успел 7 из 7');
    await tap(app, '#about-lesson-les_g4');
    expect(pageOf(app)).toBe('/teacher/lessons/les_g4');

    const igor = await visit({ as: IGOR, url: '/teacher/students/usr_sofia' });
    const lessons = idsOf(igor, /^about-lesson-(?!result)/);
    const other = lessons.at(-1)!;
    expect(textAt(igor, other)).toContain('с другим учителем');
    expect(byTestId(igor, other)?.props.accessibilityRole).toBeUndefined();
    // Two lessons of one day differ by their hours.
    expect(lessons.map((id) => /\d\d:\d\d/.exec(textAt(igor, id))?.[0])).toEqual(['08:20', '06:00', '04:00'].map(here));
  });

  it('a newcomer has his first lesson there, and it opens', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/students/usr_vera' });
    expect(textAt(app, 'about-not-started')).toBe('ещё не занималась');
    // By the name its teacher has given it, then when (round 8).
    expect(textAt(app, 'about-first-lesson')).toBe(`Первое занятиеИндивидуальноеЛинейные уравнениячт, 19 ноября, ${here('09:00')}`);
    await tap(app, '#about-first-lesson');
    expect(app.path()).toMatch(/^\/teacher\/lessons\//);
  });

  it('a newcomer’s card is drawn once, with that lesson: «Выдать ДЗ» came to where «Составить занятие» had been', async () => {
    const app = await visit({ as: IGOR, url: '/teacher' });
    await app.rntl.act(async () => app.router.navigate('/teacher/students/usr_vera' as never));
    const drawn: string[] = [];
    for (let step = 0; step < 150; step++) {
      await app.advance(20);
      const card = hasTestId(app, 'about-empty') ? textAt(app, 'about-empty') : null;
      if (card !== null && card !== drawn.at(-1)) drawn.push(card);
    }
    expect(drawn).toHaveLength(1);
    expect(drawn[0]).toContain('Первое занятие');
  });

  it('does not say that the check has found no mistakes over numbers with mistakes (Мария)', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_maria' });
    expect(textAt(app, 'about-no-errors')).toBe('Автопроверка не назвала, какие');
  });
});

describe('«Занятия» of a student', () => {
  it('a past lesson says how it ended for him', async () => {
    const app = await visit({ as: ANNA, url: `${KIRILL}/lessons`, arrange: upright });
    await tap(app, '#student-lessons-past');
    await app.settle();
    expect(labelOf(app, 'student-lesson-toggle-les_g_unfinalized')).toMatch(new RegExp(`вчера, ${here('14:00')} · до ${here('15:00')} · Завершено · не был$`));
    expect(textAt(app, 'student-lesson-toggle-les_g4')).toMatch(new RegExp(`чт, 12 ноября, ${here('14:00')}былне успел 7 из 7$`));
    expect(textAt(app, 'student-lesson-toggle-les_g2')).toMatch(/засчитано 1 из 7$/);
  });

  it('the fold, the lesson and the place are there again when he comes back from its page', async () => {
    const app = await visit({ as: ANNA, url: `${KIRILL}/lessons`, arrange: upright });
    await tap(app, '#student-lessons-past');
    await tap(app, '#student-lesson-toggle-les_g4');
    await tap(app, '#student-lesson-open-les_g4');
    expect(pageOf(app)).toBe('/teacher/lessons/les_g4');
    await app.rntl.act(async () => app.router.back());
    await slide(app);
    expect(app.path()).toBe(`${KIRILL}/lessons`);
    expect(stateOf(app, 'student-lessons-past').expanded).toBe(true);
    expect(stateOf(app, 'student-lesson-toggle-les_g4').selected).toBe(true);
  });
});

describe('«ДЗ» of a student', () => {
  it('everything is done: the finished ones are open and the first stands beside them', async () => {
    const app = await visit({ as: ANNA, url: `${MARIA}/review`, arrange: onSide });
    expect(stateOf(app, 'review-completed-toggle').expanded).toBe(true);
    // The newest first (round 9), as the student has them.
    expect(hasTestId(app, 'review-assignment-hw_maria_done3')).toBe(true);
    // The panel is never bare: closed by hand, the fold leaves the homework that was read.
    await tap(app, '#review-completed-toggle');
    expect(stateOf(app, 'review-completed-toggle').expanded).toBe(false);
    expect(idsOf(app, /^review-assignment-hw_/)).toHaveLength(1);
    expect(textAt(app, 'review-completed-toggle')).toBe('Выполненные ДЗ (4)');
    // One of them came late, and its row says so.
    await tap(app, '#review-completed-toggle');
    expect(idsOf(app, /^review-assignment-toggle-/).filter((id) => /после срока/.test(textAt(app, id)))).toEqual(['review-assignment-toggle-hw_maria_done2']);
  });

  it('«ИИ не уверен, решать вам» is there until he has decided', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review?assignmentId=hw_ilya_uncertain`, expectPath: null });
    await tap(app, '#review-number-open-num_211');
    await slide(app);
    expect(textAt(app, 'review-number-said-num_211')).toContain('ИИ не уверен, решать вам');
    await tap(app, '#review-number-sheet-status-num_211-GREEN');
    await app.settle();
    expect(hasTestId(app, 'review-number-said-num_211')).toBe(false);
  });
});

describe('the calls and the card of a student', () => {
  it('«Звонок родителям» of his menu and of «Дисциплина» opens the form of this student', async () => {
    const app = await visit({ as: ANNA, url: KIRILL, arrange: onSide });
    await tap(app, '#student-card-menu');
    await slide(app);
    await tap(app, '#student-menu-call');
    await slide(app);
    expect(pageOf(app)).toBe('/teacher/calls');
    expect(textAt(app, 'call-open-summary')).toBe('Кирилл Зайцев');

    const phone = await visit({ as: ANNA, url: ILYA });
    await tap(phone, '#about-parent-call');
    await slide(phone);
    expect(pageOf(phone)).toBe('/teacher/calls');
    expect(textAt(phone, 'call-record-sheet')).toContain('Илья Смирнов');
  });

  it('his name over the form opens «Сводка», and the typed comment waits', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls', arrange: onSide });
    await tap(app, '#call-record-usr_artem');
    await fill(app, '#call-record-comment', 'Перезвонить после шести');
    await tap(app, '#call-open-summary');
    await slide(app);
    expect(app.path()).toBe('/teacher/students/usr_artem');
    // The back button of Android, the edge swipe of iOS.
    await app.rntl.act(async () => app.router.back());
    await slide(app);
    expect(pageOf(app)).toBe('/teacher/calls');
    expect(textAt(app, 'call-open-summary')).toBe('Артём Кузнецов');
    expect(valueOf(app, 'call-record-comment')).toBe('Перезвонить после шести');
  });

  it('«Звонки родителям» of «Обзор» opens who is due, not who was called last', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls', arrange: onSide });
    await tap(app, '#call-record-usr_artem');
    await tap(app, '#call-record-save');
    await app.settle();
    expect(textAt(app, 'call-open-summary')).toBe('Артём Кузнецов');
    await tap(app, '#dock-overview');
    await slide(app);
    await tap(app, '#teacher-home-attention-calls');
    await slide(app);
    expect(textAt(app, 'call-open-summary')).toBe('Кирилл Зайцев');
  });
});

describe('the list of students', () => {
  it('«Список учеников» of «Обзор» is all of them, and it is remembered', async () => {
    const app = await visit({ as: IGOR, url: '/teacher' });
    await tap(app, '#teacher-home-pulse-all');
    await slide(app);
    expect(app.path()).toBe('/teacher/students');
    expect(textAt(app, 'students-toolbar-open')).toBe('Все ученики15');
    await tap(app, '#section-title-switch-calls.list');
    await slide(app);
    await tap(app, '#section-title-switch-teacher.students');
    await slide(app);
    expect(textAt(app, 'students-toolbar-open')).toBe('Все ученики15');
  });

  it('a filter is answered in the rows, and its chip has the number found', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/students' });
    await tap(app, '#students-toolbar-open');
    await slide(app);
    await tap(app, '#students-toolbar-option-scope-all');
    await tap(app, '#students-toolbar-option-activity-inactive');
    await tap(app, '#students-toolbar-done');
    await slide(app);
    const rows = idsOf(app, /^student-open-/);
    expect(textAt(app, 'students-toolbar-open')).toBe('Все ученики15');
    expect(textAt(app, 'students-toolbar-chip-activity')).toBe(`Не занимались 2+ недели · ${rows.length}`);
    for (const id of rows) expect(textAt(app, id)).toMatch(/занимал(ся|ась) (.+ назад|\d+ [а-я]+)$|ещё не занимал(ся|ась)$/);
  });
});
