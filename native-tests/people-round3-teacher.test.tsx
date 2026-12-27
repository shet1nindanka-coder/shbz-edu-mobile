// What the teachers of the third walk of the test people stumbled over on the overview and the student card, driven through the UI on
// the mock server: the answer far under the photos, whose call is overdue, till when a lesson goes, a refusal of the AI that sent
// the teacher to wait for what was over, a figure under a button.
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, press, tap, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf, walk, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

const onTablet: NonNullable<LaunchOptions['arrange']> = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width: 820, height: 1180, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

/** The parts of the number's window in their order on the screen. */
function partsOf(app: AppHandle, id: string): string[] {
  const parts: string[] = [];
  walk(byTestId(app, 'review-numbers-sheet')!, (node) => {
    const part = /^review-number-(condition|answer|photos|history)-/.exec(String(node.props.testID ?? ''))?.[1];
    if (part && parts.at(-1) !== part) parts.push(part);
  });
  return parts;
}

describe('a number of a homework', () => {
  it('has the answer right under the statement, before the photos; with the phone turned to the student it is at the end', async () => {
    const url = '/teacher/students/usr_ilya/review?assignmentId=hw_ilya_uncertain';
    const app = await visit({ as: ANNA, url });
    const id = String(all(app.screen.container as unknown as HostNode, (node) => /^review-number-open-/.test(String(node.props.testID ?? '')))[0]!.props.testID).replace('review-number-open-', '');
    await tap(app, `#review-number-open-${id}`);
    await app.settle();
    expect(partsOf(app, id)).toEqual(['condition', 'answer', 'photos', 'history']);
    await press(app, all(byTestId(app, 'review-numbers-sheet')!, (node) => node.props.accessibilityLabel === 'Закрыть' && node.props.accessibilityRole === 'button')[0]!, 'the cross');
    await slide(app);

    await tap(app, '#student-card-menu');
    await app.settle();
    await tap(app, '#review-lesson-mode');
    await slide(app);
    await tap(app, `#review-number-open-${id}`);
    await app.settle();
    expect(partsOf(app, id)).toEqual(['condition', 'photos', 'answer', 'history']);
  });
});

describe('the lessons of a student outside of «Занятия»', () => {
  // The set was whole, only an edit had been refused, and the panel beside the list still said «ошибка подбора: 1» in red.
  it('a lesson whose set is ready has no red word in the panel of «Ученики»', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students', arrange: onTablet });
    await tap(app, '#student-open-usr_dasha');
    await slide(app);
    const row = 'student-summary-lesson-les_dasha_soon';
    expect(textAt(app, row)).toContain('Системы уравнений');
    expect(textAt(app, row)).not.toContain('ошибка подбора');
    expect(labelOf(app, row)).not.toContain('ошибка подбора');
  });

  it('the marks of a girl are said of a girl here too', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_polina/lessons', arrange: onTablet });
    await tap(app, '#student-lesson-toggle-les_live');
    await slide(app);
    const card = textAt(app, 'student-lesson-les_live');
    expect(card).toContain('не успела');
    expect(card).not.toMatch(/не решил(?!а)/);
  });
});

describe('a request to the AI that came to nothing', () => {
  it('names the wish; the check that was in its way is over, so nothing is to be waited for', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_artem/review' });
    const status = 'review-ai-edit-status-hw_artem_running';
    expect(textAt(app, status)).toBe('Просьба «добавь ещё две задачи» не выполненаДЗ сейчас проверяется. Повторите, когда придёт результат.');
    expect(byTestId(app, status)!.props.accessibilityRole).toBe('alert');
    // The check ends, and the card reads it.
    for (let i = 0; i < 12 && /сейчас проверяется/.test(textAt(app, status)); i++) {
      await app.advance(10_000);
      await app.settle();
    }
    expect(textAt(app, status)).toBe('Просьба «добавь ещё две задачи» не выполненаВ это время ученик сдал ДЗ. Просьбу можно повторить.');
    expect(byTestId(app, status)!.props.accessibilityRole).not.toBe('alert');

    await press(app, all(byTestId(app, status)!, (node) => node.props.accessibilityLabel === 'Закрыть')[0]!, 'the cross');
    await app.settle();
    expect(hasTestId(app, status)).toBe(false);
    await tap(app, 'tab:Выдать');
    await app.settle();
    await tap(app, 'tab:Проверка ДЗ');
    await app.settle();
    expect(hasTestId(app, status)).toBe(false);
  });
});

describe('the figures of a homework on a tablet', () => {
  it('are never under «Изменить с ИИ»: without the room for both the button has a row of its own, under the bar', async () => {
    // Every part of the row is as wide as the window here (`support/launch` measures them so): there is no room for two of them.
    // When there is some — tests/teacher-homework-head.test.ts.
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_artem/review?assignmentId=hw_artem_running', arrange: onTablet });
    expect(hasTestId(app, 'review-panels')).toBe(true);
    const order: string[] = [];
    walk(byTestId(app, 'review-assignment-hw_artem_running')!, (node) => {
      const part = /^review-(stats|ai-edit|more-actions)-hw_/.exec(String(node.props.testID ?? ''))?.[1];
      if (part) order.push(part);
      else if (node.props.accessibilityRole === 'progressbar') order.push('bar');
    });
    expect(order).toEqual(['stats', 'bar', 'ai-edit', 'more-actions']);
  });
});

describe('the overview', () => {
  it('says who of the calls is overdue and whom it is time to call', async () => {
    const app = await visit({ as: ANNA, url: '/teacher' });
    expect(textAt(app, 'teacher-home-attention-calls')).toBe('Звонки родителямпросрочено: Кириллпора: Софья, Артём, Мария');
    expect(labelOf(app, 'teacher-home-attention-calls')).toBe('Звонки родителям. просрочено · 1. просрочено: Кирилл; пора: Софья, Артём, Мария');
  });

  it('says till when every lesson of the day goes', async () => {
    const app = await visit({ as: IGOR, url: '/teacher' });
    expect(textAt(app, 'teacher-home-later-les_igor_day_1')).toMatch(/^\d\d:10–\d\d:55Софья Орлованомеров пока нет$/);
  });
});
