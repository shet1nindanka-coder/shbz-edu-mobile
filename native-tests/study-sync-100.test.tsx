// The sync of 27.12.2026 (docs/spec/100-sync-contract.md §3) on the overview, in «Расписание» and on the page of a number: «сдано, ждёт
// проверки» is one word in every place and overdue in none of them, the flame of a pupil without the AI is lit by his teacher, and an open lesson
// says how many people its video call holds. The demo data as they are: Лев — no AI, Артём — the AI, one homework sent in time.
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, root, tap, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, flattenStyle, isHidden, textOf, type HostNode } from './support/tree';

const plain = (text: string) => text.replaceAll('\u00a0', ' ').replaceAll('\u2060', '');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const spoken = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const count = (app: AppHandle, testID: string) => all(root(app), (node) => node.props.testID === testID && !isHidden(node)).length;
const as = (who: 'lev@example.com' | 'artem@example.com', url: string, more: { hints?: boolean } = {}) => visit({ as: who, url, consents: 'fixtures', ...more });
/** The colours of the pieces of a text, by the words. */
const colourOf = (app: AppHandle, testID: string, words: string) => {
  const piece = all(byTestId(app, testID) as HostNode, (node) => node.type === 'Text' && plain(textOf(node)) === words).at(-1);
  return piece ? flattenStyle(piece.props.style).color : undefined;
};

const WAITS = 'сдано, ждёт проверки';

describe('a pupil without the AI (Лев)', () => {
  it('has one word for what he has sent, on the overview and in «Расписание», and of what came late only that it did', async () => {
    const app = await as('lev@example.com', '/student');
    const sent = spoken(app, 'home-upcoming-card-hw_orphan_sent');
    expect(sent).toContain(`${WAITS}, до `);
    expect(sent).not.toContain('просрочено');
    // CORRECTION of the ninth walk: «просрочено 9 дней» beside the word asked for what had been done.
    expect(spoken(app, 'home-upcoming-card-hw_orphan_late')).toContain(`${WAITS}, после срока`);

    await app.open('/student/deadlines');
    await wait(app, 2_000, 'the schedule');
    // On top stands one that is his to do; what was sent gives its place to it.
    expect(spoken(app, 'schedule-next-deadline')).not.toContain(WAITS);
    // Green: the days of what was sent, in time and late; the late one lies before this week (102 · 4.10).
    await tap(app, '#calendar-prev');
    expect(count(app, 'calendar-mark-sent')).toBe(2);
    const day = all(root(app), (node) => node.props.testID === 'calendar-mark-sent')[0]!;
    let cell: HostNode | null = day;
    while (cell && !String(cell.props.testID).startsWith('calendar-day-')) cell = cell.parent;
    expect(plain(String(cell?.props.accessibilityLabel))).toContain('Сдано, ждёт проверки');
  });

  it('is told that the teacher lights the flame', async () => {
    const app = await as('lev@example.com', '/student');
    const said = hasTestId(app, 'streak-today-action') ? textIn(app, 'streak-today-action') : textIn(app, 'home-ignite');
    expect(said).toMatch(/^Огонёк (загорится, когда|не погаснет, если) учитель/);
  });

  it('reads on the page of a number what became of its homework; who sets the marks only before his first hand-in (102 · 9.12)', async () => {
    const app = await as('lev@example.com', '/student');
    const list = app.mock.studentWork.listHomeworks();
    await app.advance(1_500);
    const { assignments } = await list;
    const late = assignments.find((homework) => homework.id === 'hw_orphan_late');
    const untouched = late?.numbers.find((number) => number.status === null);
    if (!untouched) throw new Error('a number without a mark is needed');
    await app.open(`/student/numbers/${untouched.number}`);
    await wait(app, 2_000, 'the number');
    expect(hasTestId(app, 'number-card-hint')).toBe(false);
    expect(spoken(app, 'number-homework')).toMatch(new RegExp(`${WAITS}, после срока$`));
    // All of it waits for the teacher: muted, nothing red.
    expect(colourOf(app, 'number-homework', WAITS)).toBe(colourOf(app, 'number-homework', 'после срока'));

    const first = await visit({
      as: 'lev@example.com',
      url: `/student/numbers/${untouched.number}`,
      consents: 'fixtures',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const lev = store.users.findUnique('email', 'lev@example.com')!.id;
        const his = new Set(store.homeworks.all().flatMap((homework) => (homework.studentId === lev ? [homework.id] : [])));
        store.homeworkPhotos.deleteWhere((row) => his.has(row.assignmentId));
        store.homeworkChecks.deleteWhere((row) => his.has(row.assignmentId));
      },
    });
    expect(textIn(first, 'number-card-hint')).toBe('Отметки ставит учитель.');
  });
});

describe('a homework that was sent in time, the AI on (Артём)', () => {
  it('is overdue nowhere once its deadline is over', async () => {
    const app = await as('artem@example.com', '/student');
    const card = spoken(app, 'home-upcoming-card-hw_artem_sent');
    // On the first four of the overview or in «Все ДЗ»: then it is not in its red figure.
    if (card !== '') expect(card).not.toContain('просрочено');
    await app.open('/student/homeworks');
    await wait(app, 1_500, 'the list');

    await app.open('/student/deadlines?day=2026-11-15');
    await wait(app, 2_000, 'the day');
    const row = spoken(app, 'schedule-deadline-hw_artem_sent');
    expect(row).toContain(WAITS);
    expect(row).not.toContain('просрочено');
    expect(spoken(app, 'calendar-day-2026-11-15')).toContain('Сдано, ждёт проверки');
  });
});

describe('the video call of an open lesson', () => {
  it('its places are said in the window of the lesson and with its row, the sign-up is explained in the list', async () => {
    const app = await as('lev@example.com', '/student/deadlines');
    const read = app.mock.studentStudy.getSchedule();
    await app.advance(1_500);
    const short = (await read).lessons.find((lesson) => lesson.callSeatsShort && lesson.status === 'PLANNED');
    if (!short) throw new Error('an open lesson with more places than its call is needed');
    expect(textIn(app, 'schedule-hint-other')).toBe('Записаться можно до начала. Если занятие уже идёт, попросись — решит учитель.');
    await app.open(`/student/deadlines?lesson=${short.id}`);
    await wait(app, 1_500, 'its window');
    expect(textIn(app, 'schedule-sheet-call-seats')).toBe('В видеозвонок помещаются 11 учеников, место занимает тот, кто вошёл раньше');
    expect(textIn(app, 'schedule-sheet-meta')).not.toContain('мест хватит всем');
  });

  it('with the hints off the places stay and the explanation goes', async () => {
    const app = await as('lev@example.com', '/student/deadlines', { hints: false });
    expect(hasTestId(app, 'schedule-hint-other')).toBe(false);
    expect(hasTestId(app, 'schedule-part-other')).toBe(true);
  });
});
