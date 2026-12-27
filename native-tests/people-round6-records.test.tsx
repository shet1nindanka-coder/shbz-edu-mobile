// What the sixth walk of the test people changed about marks and their history: «Проверит учитель» ends when the teacher has marked the
// number (Илья), and «История статуса» speaks of the time as every other page (Анна, Софья).
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, pressTestId, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf } from './support/tree';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const HOMEWORK = '/student/homeworks/hw_ilya_uncertain';
const MINUTE = 60_000;

/** № 211, which the check three hours ago has left to the teacher, is «не решено» since `markedAgo`. */
const red = (markedAgo: number, note: string | null = null): NonNullable<LaunchOptions['arrange']> => ({ mock }) => {
  const { store } = mock.backend;
  const number = store.numbers.all().find((row) => row.number === '211')!;
  const at = new Date(Date.now() - markedAgo).toISOString();
  const row = store.statuses.by('studentId', 'usr_ilya').find((entry) => entry.homeworkNumberId === number.id);
  const mark = { status: 'RED' as const, note, statusChangedAt: at, updatedAt: at };
  if (row) store.statuses.update(row.id, mark);
  else store.statuses.insert({ id: 'st_red_211', studentId: 'usr_ilya', homeworkNumberId: number.id, deadlineAt: null, createdAt: at, ...mark });
};

const lineOf = (app: AppHandle) => {
  const line = byTestId(app, 'homework-check-result');
  return line ? plain(textOf(line)) : null;
};

describe('«Проверит учитель» of a number that is «не решено»', () => {
  it('has gone when the teacher marked it before the page was ever opened — in the homework and on the page of the number', async () => {
    const app = await visit({ as: 'ilya@example.com', url: HOMEWORK, arrange: red(25 * MINUTE) });
    // His mark in words, in place of the label «не решено» beside the number (round 7).
    expect(plain(visibleText(app))).toContain('Учитель посмотрел: перерешай');
    expect(plain(visibleText(app))).not.toContain('Проверит учитель');
    expect(lineOf(app)).toContain('Перерешать: 211');
    await app.rntl.act(async () => app.router.push('/student/numbers/211' as never));
    await app.settle();
    expect(app.path()).toContain('/student/numbers/211');
    expect(plain(visibleText(app))).not.toContain('Проверит учитель');
  });

  it('stays for a number that was red before the check, and for one with a question of the student in it', async () => {
    const before = await visit({ as: 'ilya@example.com', url: HOMEWORK, arrange: red(5 * 60 * MINUTE) });
    expect(lineOf(before)).toContain('Проверит учитель: 211');
    const asked = await visit({ as: 'ilya@example.com', url: HOMEWORK, arrange: red(25 * MINUTE, 'не понял, откуда корень') });
    expect(lineOf(asked)).toContain('Проверит учитель: 211');
  });
});

describe('«История статуса»', () => {
  it('says «сегодня, 16:30» without seconds, and nothing under a mark that has simply changed', async () => {
    const app = await visit({
      as: 'teacher@example.com',
      url: '/teacher/students/usr_ilya/review?assignmentId=hw_ilya_uncertain',
      arrange: async ({ runtime, mock }) => {
        red(25 * MINUTE)({ runtime, mock });
        const number = mock.backend.store.numbers.all().find((row) => row.number === '211')!;
        const event = { studentId: 'usr_ilya', homeworkNumberId: number.id, source: 'teacher' as const, requestedStatus: 'RED' as const, status: 'RED' as const, actorId: 'usr_anna', actorName: 'Анна Петрова', actorRole: 'TEACHER' as const, context: {} };
        mock.backend.store.progressEvents.insert({ ...event, id: 'pse_changed', createdAt: new Date(Date.now() - 2 * MINUTE).toISOString(), previousStatus: null, decision: 'changed' });
        mock.backend.store.progressEvents.insert({ ...event, id: 'pse_again', createdAt: new Date(Date.now() - MINUTE).toISOString(), previousStatus: 'RED', decision: 'reaffirmed' });
      },
    });
    const number = app.mock.backend.store.numbers.all().find((row) => row.number === '211')!;
    const opener = [`review-number-open-${number.id}`, `review-tile-${number.id}`].find((id) => hasTestId(app, id));
    if (!opener) await pressTestId(app, 'review-assignment-toggle-hw_ilya_uncertain');
    await pressTestId(app, [`review-number-open-${number.id}`, `review-tile-${number.id}`].find((id) => hasTestId(app, id)) ?? 'the row of 211');
    await pressTestId(app, `review-number-history-${number.id}`);
    await app.advance(1500);
    await app.settle();
    const entry = (id: string) => {
      const row = byTestId(app, `progress-history-entry-${id}`)!;
      return all(row, (part) => part.type === 'Text').map((part) => plain(textOf(part)));
    };
    const changed = entry('pse_changed').join('|');
    expect(changed).toMatch(/^сегодня, \d{2}:\d{2}\|/);
    expect(changed).toContain('Анна Петрова');
    expect(changed).toContain('Отметка учителя: Без отметки → Не решено');
    expect(changed).not.toMatch(/\d{2}:\d{2}:\d{2}|Статус изменён/);
    expect(entry('pse_again').join('|')).toContain('Отметка подтверждена повторно');
  });
});
