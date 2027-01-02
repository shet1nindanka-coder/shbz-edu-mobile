// The sync of 23.12.2026, evening, in the teacher's area (docs/spec/98-sync-contract.md §3.5, §3.7, R19, R20, R24; 97-sync-staff
// §2.9, §2.10): the drafts of a student, the link to a homework that works twice, the counted numbers, the titles of «Обзор».
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, tap, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(rootOf(app), (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));

async function navigateFromOutside(app: AppHandle, target: Record<string, unknown>) {
  const { navigateTo } = require('@/navigation') as typeof import('@/navigation'); // eslint-disable-line @typescript-eslint/no-require-imports
  await app.rntl.act(async () => {
    navigateTo(target as never, 'TEACHER');
  });
  await app.settle();
}

describe('the drafts of a student over «Проверка» and «Выдать» (98 R19)', () => {
  it('says that it is a draft, and to a screen reader that the student does not see it; the row opens the draft', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    // Three of them took a screen from the homeworks under them: one closed row (round 6).
    await tap(app, '#student-drafts-toggle');
    expect(idsOf(app, /^student-draft-hp_/)).toEqual(['student-draft-hp_solo', 'student-draft-hp_ready', 'student-draft-hp_past']);
    const ready = byTestId(app, 'student-draft-hp_ready')!;
    // Three rows with one sentence in a column (test people, round 4): it is spoken, and written on the draft's own page. The fold over them has the
    // word; what tells one from another is the deadline (round 10).
    expect(textOf(ready).replace(/\u00a0/g, ' ')).toMatch(/^Логарифмы к пятнице(до|завтра|сегодня) .+4 номера$/);
    expect(textOf(ready)).not.toContain('Черновик');
    expect(textOf(byTestId(app, 'student-draft-hp_past')!).replace(/\u00a0/g, ' ')).toMatch(/просрочено \d+ д/);
    expect(String(ready.props.accessibilityLabel)).toMatch(/^Логарифмы к пятнице\. Черновик, ученик его не видит\. 4 номера\. срок /);
    await tap(app, '#student-draft-hp_ready');
    await app.settle();
    // (`path()` carries the params of the pages under it, too.)
    expect(app.path().split('?')[0]).toBe('/teacher/homework-plans/hp_ready');
  });

  it('has no such block at a student without drafts, and shows every draft to the developer', async () => {
    const none = await visit({ as: ANNA, url: '/teacher/students/usr_vera/assign' });
    expect(hasTestId(none, 'student-drafts')).toBe(false);
    const dev = await visit({ as: DEV, url: '/developer/students/usr_ilya/assign' });
    // On «Выдать» several drafts are one row: the page is opened for its numbers.
    expect(idsOf(dev, /^student-draft-hp_/)).toHaveLength(0);
    await tap(dev, '#student-drafts-toggle');
    expect(idsOf(dev, /^student-draft-hp_/)).toHaveLength(3);
  });
});

describe('a link to a homework (98 R24)', () => {
  it('unfolds the card inside «Выполненные ДЗ», drops its param, and does it again when asked again', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    const card = 'review-assignment-toggle-hw_ilya_done';
    const link = { screen: 'teacher.student.review', studentId: 'usr_ilya', assignmentId: 'hw_ilya_done' };
    expect(hasTestId(app, card)).toBe(false);
    const { store } = app.mock.backend;

    for (const time of ['first', 'second']) {
      // Photos are sent meanwhile: the list the link opens is a fresh one.
      const title = `Повторение, ${time}`;
      store.homeworks.update('hw_ilya_done', { title });
      await navigateFromOutside(app, link);
      await app.advance(500);
      await app.settle();
      expect(byTestId(app, card)?.props.accessibilityState).toMatchObject({ expanded: true });
      expect(textOf(byTestId(app, card)!)).toContain(title);
      // The fold says that it is done: no label repeats it.
      expect(textOf(byTestId(app, card)!)).not.toContain('Выполнено');
      // The flash is over: the param is gone, the page is the same one.
      await app.advance(2500);
      await app.settle();
      expect(app.path().split('?')[0]).toBe('/teacher/students/usr_ilya/review');
      expect(app.path()).not.toContain('hw_ilya_done');
      // The teacher folds everything back before the link is pressed again.
      await tap(app, `#${card}`);
      await tap(app, '#review-completed-toggle');
      expect(hasTestId(app, card)).toBe(false);
    }
  });
});

describe('«Выдать ДЗ»: a number that already counts as done (98 O4)', () => {
  it('cannot be chosen, and its card says why', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/assign' });
    await tap(app, '#assign-topic');
    await tap(app, 'menuitem:Квадратные функции');
    await app.settle();
    // Folded under the numbers that can be issued.
    expect(hasTestId(app, 'assign-number-204')).toBe(false);
    await tap(app, '#assign-counted-toggle');
    await app.settle();
    const solved = byTestId(app, 'assign-number-204')!;
    expect(solved.props.accessibilityState).toMatchObject({ disabled: true });
    expect(String(solved.props.accessibilityLabel)).toContain('Уже засчитан ученику');
    // One he is solving already has a fold of its own, and may be chosen (round 9). Nothing else of this topic is left: it is open (round 10).
    expect(textOf(byTestId(app, 'assign-none-free')!)).toBe('Свободных номеров в теме нет');
    expect(byTestId(app, 'assign-given-toggle')!.props.accessibilityState).toMatchObject({ expanded: true });
    await tap(app, '#assign-number-211');
    expect(byTestId(app, 'assign-number-211')!.props.accessibilityState).toMatchObject({ disabled: false, selected: true });
    // With a number and without a deadline the button names what is missing.
    expect(textOf(byTestId(app, 'assign-submit')!)).toBe('Поставить срок');
    expect(String(byTestId(app, 'assign-submit')!.props.accessibilityLabel)).toContain('Выбрано: 1');
  });
});

describe('«Обзор»: a card explains itself (98 §3.7)', () => {
  it('keeps the names of the two lists inside their cards and speaks what the lesson is', async () => {
    const app = await visit({ as: ANNA, url: '/teacher' });
    expect(textOf(byTestId(app, 'teacher-home-attention')!)).toMatch(/^Требует внимания/);
    expect(textOf(byTestId(app, 'teacher-home-pulse')!)).toMatch(/^Ученики/);
    const lesson = byTestId(app, 'teacher-home-lesson')!;
    expect(textOf(lesson)).not.toMatch(/Следующее занятие|Сейчас идёт/);
    const spoken = all(lesson, (node) => typeof node.props.accessibilityLabel === 'string').map((node) => String(node.props.accessibilityLabel));
    // Until when it is, once (102 · 3.3): the length left everybody to count.
    const head = spoken.find((label) => /^(Следующее занятие|Сейчас идёт)\. /.test(label)) ?? '';
    expect(head.match(/до \d\d:\d\d/g)).toHaveLength(1);
    expect(head).not.toMatch(/\d+ мин/);
  });

  it('invites to compose a lesson when nothing is ahead, once', async () => {
    const app = await visit({ as: 'teacher3@example.com', url: '/teacher' });
    expect(textOf(byTestId(app, 'teacher-home-lesson-none')!)).toContain('Ближайших занятий нет');
    expect(hasTestId(app, 'teacher-home-compose')).toBe(false);
    await tap(app, '#teacher-home-compose-first');
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons/new');
  });
});
