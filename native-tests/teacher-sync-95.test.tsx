// The sync of 23.12.2026 in the teacher's area (docs/spec/95-sync-teacher-students.md): the parent calls in portions, the
// link of the summary reminder, namesakes, the facts of a deletion and the empty «Занятия» of a student.
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';
const DAY_MS = 86_400_000;

const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;
/** Ids of the students of «Звонки», in the order of the screen. */
const rowsOf = (app: AppHandle): string[] =>
  all(rootOf(app), (node) => typeof node.props.testID === 'string' && /^call-row-usr_/.test(node.props.testID)).map((node) => String(node.props.testID).slice('call-row-'.length));

async function navigateFromOutside(app: AppHandle, target: Record<string, unknown>, role: 'TEACHER' | 'DEVELOPER') {
  const { navigateTo } = require('@/navigation') as typeof import('@/navigation'); // eslint-disable-line @typescript-eslint/no-require-imports
  await app.rntl.act(async () => {
    navigateTo(target as never, role);
  });
  await app.settle();
}

describe('«Звонки»: the link of the summary reminder (95 §2.2, §3.7)', () => {
  it('opens «Все ученики», keeps them after the parameter is dropped, and works again', async () => {
    const app = await visit({ as: DEV, url: '/developer/topics' });
    await navigateFromOutside(app, { screen: 'calls.list', scope: 'all' }, 'DEVELOPER');
    await app.advance(500);
    await app.settle();
    expect(app.path()).toBe('/developer/calls');
    expect(textOf(byTestId(app, 'calls-toolbar-open')!)).toContain('Все ученики');
    const everybody = rowsOf(app);
    expect(everybody.length).toBeGreaterThan(10);
    // Full namesakes are told apart by the login.
    expect(textOf(byTestId(app, 'call-row-usr_egor')!)).toContain('egor@example.com');
    expect(textOf(byTestId(app, 'call-row-usr_egor2')!)).toContain('lebedev.egor2@example.com');
    expect(textOf(byTestId(app, 'call-row-usr_kirill')!)).not.toContain('@');

    await app.open('/developer/topics');
    await navigateFromOutside(app, { screen: 'calls.list', scope: 'all' }, 'DEVELOPER');
    await app.advance(500);
    await app.settle();
    expect(app.path()).toBe('/developer/calls');
    expect(rowsOf(app)).toEqual(everybody);
  });
});

describe('«Звонки» in portions (95 §2.1)', () => {
  it('shows 30, adds the rest under them, and keeps the student who was just called where he stood', async () => {
    const app = await visit({ as: ANNA, url: '/teacher' });
    const { store } = app.mock.backend;
    const sample = store.users.get('usr_timur')!;
    const now = app.mock.backend.now();
    // 25 students nobody has called for 70 … 46 days: all of them stand above the fixtures.
    for (let index = 0; index < 25; index += 1) {
      const at = new Date(now - (70 - index) * DAY_MS).toISOString();
      store.users.insert({ ...sample, id: `usr_x${index}`, name: `Новичок ${String(index).padStart(2, '0')}`, email: `x${index}`, createdAt: at, updatedAt: at });
    }
    await navigateFromOutside(app, { screen: 'calls.list', scope: 'all' }, 'TEACHER');
    await app.advance(500);
    await app.settle();
    const first = rowsOf(app);
    expect(first).toHaveLength(30);
    expect(textOf(byTestId(app, 'calls-shown')!)).toBe('Показано 30 из 40');
    // A part of the list says how many wait in all of it; with everybody on the screen the labels of the rows do (98 §3.7).
    expect(byTestId(app, 'calls-summary')!.props.accessibilityLabel).toMatch(/^Просрочено: \d+ · Пора позвонить: \d+$/);

    await tap(app, '#calls-more');
    await app.settle();
    const all40 = rowsOf(app);
    expect(all40).toHaveLength(40);
    expect(hasTestId(app, 'calls-summary')).toBe(false);
    // «Показать ещё» appends: nothing above has moved.
    expect(all40.slice(0, 30)).toEqual(first);
    expect(hasTestId(app, 'calls-more')).toBe(false);

    await tap(app, '#call-record-usr_x0');
    await tap(app, '#call-record-save');
    await app.settle();
    expect(hasTestId(app, 'call-record-sheet')).toBe(false);
    expect(rowsOf(app)).toEqual(all40);
    // In its place, with the new state: nothing is due any more.
    expect(textOf(byTestId(app, 'call-row-usr_x0')!)).not.toContain('просрочено');
    expect(textOf(byTestId(app, 'call-row-usr_x1')!)).toContain('просрочено');
  });
});

describe('deleting a student (95 §2.11)', () => {
  it('names the login and says what goes and what stays', async () => {
    const app = await visit({ as: DEV, url: '/developer/students/usr_ilya' });
    await tap(app, '#student-card-menu');
    await tap(app, '#student-menu-delete');
    await app.settle();
    const dialog = textOf(byTestId(app, 'delete-student-dialog')!).replace(/\u00a0/g, ' ');
    expect(dialog).toContain('ilya@example.com');
    expect(dialog).toContain('Предстоящие индивидуальные занятия: 5 — исчезнут из расписания');
    expect(dialog).toContain('Прошедшие занятия: 3 — останутся, часы учителей не изменятся');
  });
});

describe('«Занятия» of a student without lessons (95 §2.9 item 2)', () => {
  it('says why it is empty: a teacher sees only his own', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_vera/lessons' });
    // Round 4: not that other teachers' lessons are not shown, but the nearest of them itself.
    expect(visibleText(app).replace(/\u00a0/g, ' ')).toMatch(/Ваших занятий с учеником пока нет .*, \d\d:\d\d — занятие с другим учителем/);
  });
});
