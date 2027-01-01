// What the staff met on the tenth walk of the test people: the queue of «Обзор» that is kept between two students, the homework that waits opened by
// itself, a deleted lesson on «Обзор», the numbers of «Не решено» in sight on «Выдать», the tab of «Ученики» over a restart, the period of the
// statistics. Driven through the UI on the mock server. It is Monday, 16 November 2026, noon in Moscow.
import { describe, expect, it, jest } from '@jest/globals';

import type { AssignBoardTopic } from '@/api/types';

import { byTestId, hasTestId, tap, typeTestId, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const DEV = 'dev@example.com';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const valueOf = (app: AppHandle, id: string): string => String(byTestId(app, id)?.props.value ?? '');
const stateOf = (app: AppHandle, id: string): { disabled?: boolean; selected?: boolean; expanded?: boolean } => (byTestId(app, id)?.props.accessibilityState ?? {}) as { disabled?: boolean };
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));

async function slide(app: AppHandle, ms = 600): Promise<void> {
  await app.advance(ms);
  await app.settle();
}

async function back(app: AppHandle): Promise<void> {
  await app.rntl.act(async () => app.router.back());
  await slide(app);
}

describe('«На проверку» of «Обзор»', () => {
  const waiting = (app: AppHandle) => idsOf(app, /^teacher-home-attention-(student|usr)/);

  it('stays pressed while he goes to a student and back; the homework that waits is open there', async () => {
    const app = await visit({ as: ANNA, url: '/teacher' });
    await tap(app, '#teacher-home-review-only');
    const rows = waiting(app);
    // Илья: two homeworks that are overdue stand before the one that waits.
    const ilya = rows.find((row) => textAt(app, row).includes('Илья Смирнов'))!;
    await tap(app, `#${ilya}`);
    await slide(app, 2000);
    const open = idsOf(app, /^review-assignment-toggle-/).filter((id) => stateOf(app, id).expanded);
    expect(open).toHaveLength(1);
    const id = open[0]!.replace('review-assignment-toggle-', '');
    expect(textAt(app, `review-waiting-${id}`)).toMatch(/^на проверку · \d номер/);
    await back(app);
    expect(stateOf(app, 'teacher-home-review-only').selected).toBe(true);
    expect(waiting(app)).toEqual(rows);

    // From «Ученики» the same page opens at its top, folded, as before.
    await tap(app, '#dock-students');
    await app.settle();
    await app.open('/teacher/students/usr_ilya/review');
    await slide(app, 2000);
    expect(idsOf(app, /^review-assignment-toggle-/).filter((entry) => stateOf(app, entry).expanded).length).toBeLessThanOrEqual(1);
  });

  it('a student whose waiting numbers are all of a lesson: the page opens at its top, where the way to that lesson is', async () => {
    const app = await visit({ as: ANNA, url: '/teacher' });
    const { attention } = await (async () => {
      const read = app.mock.teacherStudents.getTeacherHome();
      await app.advance(1_500);
      return read;
    })();
    const polina = attention.find((item) => item.kind === 'student' && item.id === 'usr_polina');
    expect(polina?.kind === 'student' && [polina.review > 0, polina.review === polina.lessonReview?.count]).toEqual([true, true]);
    await tap(app, `#${waiting(app).find((row) => textAt(app, row).includes('Полина Морозова'))!}`);
    await slide(app, 2000);
    if (app.path().includes('/lessons/')) return;
    expect(hasTestId(app, 'review-lesson-waits')).toBe(true);
    expect(idsOf(app, /^review-assignment-toggle-/).filter((id) => stateOf(app, id).expanded)).toEqual([]);
  });

  it('the page he was on before is not drawn until it is known which homework waits: nothing moves under a press', async () => {
    const app = await visit({ as: ANNA, url: '/teacher' });
    const ilya = () => waiting(app).find((row) => textAt(app, row).includes('Илья Смирнов'))!;
    await tap(app, `#${ilya()}`);
    await slide(app, 2000);
    await tap(app, '#dock-overview');
    await app.settle();
    expect(app.path()).toBe('/teacher');
    // The homeworks are in the cache, and the new answer is slow: the page had opened at its top and jumped a moment later.
    jest.spyOn(app.runtime.api.teacherStudents, 'getStudentHomeworks').mockImplementation(() => new Promise(() => undefined));
    await app.rntl.fireEvent.press(app.screen.getByTestId(ilya()));
    await app.advance(100);
    expect([app.path(), hasTestId(app, 'review-loading'), idsOf(app, /^review-assignment-toggle-/)]).toEqual(['/teacher/students/usr_ilya/review', true, []]);
    // It is not waited for without an end: then what is known is looked through.
    await app.advance(2000);
    expect(idsOf(app, /^review-assignment-toggle-/).filter((id) => stateOf(app, id).expanded).length).toBeGreaterThan(0);
  });
});

describe('«Обзор»', () => {
  it('says that the lesson was deleted when he comes back from its page', async () => {
    const app = await visit({ as: IGOR, url: '/teacher' });
    const [later] = idsOf(app, /^teacher-home-later-les/);
    expect(later).toBeTruthy();
    await tap(app, `#${later}`);
    await slide(app);
    await tap(app, '#lesson-board-menu');
    await slide(app);
    await tap(app, '#lesson-board-actions-delete');
    await slide(app);
    await tap(app, 'button:Да, удалить');
    await slide(app, 1500);
    expect(app.path()).toBe('/teacher');
    expect(textAt(app, 'lesson-deleted')).toMatch(/^Занятие удалено: .+, сегодня, \d\d:\d\d$/);
    expect(hasTestId(app, later!)).toBe(false);
  });
});

describe('the lessons under the card of «Обзор»', () => {
  it('an open one with nobody in it that begins before the lesson of the card is not «Дальше»', async () => {
    const app = await visit({
      as: IGOR,
      url: '/teacher',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        // Nothing of his is on; the next one with somebody in it is today at 19:00, and the empty one at 17:00.
        for (const lesson of store.lessons.all()) if (lesson.teacherId === 'usr_igor' && lesson.kind === 'LESSON' && lesson.id !== 'les_igor_1' && lesson.id !== 'les_open_empty') store.lessons.delete(lesson.id);
        for (const row of store.coTeachers.all()) if (row.teacherId === 'usr_igor') store.coTeachers.delete(row.id);
        store.lessons.update('les_igor_1', { startsAt: '2026-11-16T16:00:00.000Z', finishedAt: null });
        store.lessons.update('les_open_empty', { startsAt: '2026-11-16T14:00:00.000Z', finishedAt: null });
      },
    });
    await slide(app);
    const rows = idsOf(app, /^teacher-home-later-les/);
    expect(rows).toEqual(['teacher-home-later-les_open_empty']);
    expect(textAt(app, rows[0]!)).toMatch(/^Ещё сегодня: Математика\d\d:00–\d\d:00пока никто не записался$/);
    expect(labelOf(app, rows[0]!)).toMatch(/^Ещё сегодня: /);
  });
});

describe('«Выдать»', () => {
  const BOARD = '/teacher/students/usr_ilya/assign';
  /** The bank as this student has it, changed on its way from the server. */
  const changeBoard = (app: AppHandle, change: (topics: AssignBoardTopic[]) => AssignBoardTopic[]) => {
    const { teacherStudents } = app.runtime.api;
    const read = teacherStudents.getAssignBoard.bind(teacherStudents);
    jest.spyOn(teacherStudents, 'getAssignBoard').mockImplementation(async (studentId) => {
      const board = await read(studentId);
      return { ...board, topics: change(board.topics) };
    });
  };

  it('pressed in «Не решено», a topic opens with «Уже заданы» unfolded; another topic has it folded', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya' });
    const topics = idsOf(app, /^about-unsolved-/);
    const linear = topics.find((id) => textAt(app, id).includes('Линейные уравнения'))!;
    await tap(app, `#${linear}`);
    await slide(app, 2000);
    expect(textAt(app, 'assign-topic')).toContain('Линейные уравнения');
    expect(stateOf(app, 'assign-given-toggle').expanded).toBe(true);
    // Folded by hand it stays so.
    await tap(app, '#assign-given-toggle');
    expect(stateOf(app, 'assign-given-toggle').expanded).toBe(false);
  });

  it('a topic with nothing to tick leads to the topics, not to «Отметьте номера галочкой»', async () => {
    const app = await visit({ as: ANNA, url: '/teacher' });
    changeBoard(app, (topics) => topics.slice(0, 2).map((topic) => ({ ...topic, numbers: topic.numbers.map((number) => ({ ...number, status: 'GREEN' as const })) })));
    await app.open(BOARD);
    await slide(app, 2000);
    expect(textAt(app, 'assign-all-counted')).toBe('Все номера темы уже засчитаны');
    expect(textAt(app, 'assign-submit')).toBe('Выбрать другую тему');
    await tap(app, '#assign-submit');
    await slide(app);
    expect(hasTestId(app, 'assign-notice')).toBe(false);
    expect(byTestId(app, 'assign-topic')?.props.accessibilityState).toMatchObject({ expanded: true });
  });

  it('a topic without a free number says so, and what he has already can be given again', async () => {
    const app = await visit({ as: ANNA, url: '/teacher' });
    changeBoard(app, (topics) =>
      topics.slice(0, 1).map((topic) => ({ ...topic, numbers: topic.numbers.map((number) => ({ ...number, status: null, inHomeworkUntil: '2026-11-20T17:00:00.000Z' })) })),
    );
    await app.open(BOARD);
    await slide(app, 2000);
    expect(textAt(app, 'assign-none-free')).toBe('Свободных номеров в теме нет');
    expect(stateOf(app, 'assign-given-toggle').expanded).toBe(true);
    expect(textAt(app, 'assign-submit')).toBe('Выбрать номера');
  });
});

describe('«Добавить номер» of a lesson on the card', () => {
  it('with nothing picked has one button, which says how it is done', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/lessons' });
    const lesson = idsOf(app, /^student-lesson-toggle-/)[0]!.replace('student-lesson-toggle-', '');
    await tap(app, `#student-lesson-toggle-${lesson}`);
    await tap(app, `#student-lesson-add-${lesson}`);
    await slide(app);
    expect([hasTestId(app, 'student-lesson-add-main'), hasTestId(app, 'student-lesson-add-extra')]).toEqual([false, false]);
    expect(textAt(app, 'student-lesson-add-pick')).toBe('Выбрать номера');
    await tap(app, '#student-lesson-add-pick');
    expect(textAt(app, 'student-lesson-add-ask')).toBe('Отметьте номера галочкой');
    await tap(app, `#${idsOf(app, /^student-lesson-add-number-/)[0]}`);
    expect([hasTestId(app, 'student-lesson-add-ask'), hasTestId(app, 'student-lesson-add-main')]).toEqual([false, true]);
  });
});

describe('«Ученики»', () => {
  it('forgets the name that was typed when it is opened from another section, and keeps it on the way back', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await typeTestId(app, 'students-toolbar-search', 'илья');
    await slide(app);
    await tap(app, '#student-open-usr_ilya');
    await slide(app);
    await back(app);
    expect(valueOf(app, 'students-toolbar-search')).toBe('илья');
    await tap(app, '#dock-schedule');
    await slide(app);
    await tap(app, '#dock-students');
    await slide(app);
    expect(valueOf(app, 'students-toolbar-search')).toBe('');
  });

  it('opens on «Все ученики» after a restart when that was chosen by hand; pressed again it is the default', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    expect(labelOf(app, 'students-toolbar-open')).toContain('★ Избранные');
    await tap(app, '#students-toolbar-open');
    await slide(app);
    await tap(app, '#students-toolbar-option-scope-all');
    await tap(app, '#students-toolbar-done');
    await slide(app);
    expect(labelOf(app, 'students-toolbar-open')).toContain('Все ученики');
    // What goes to the disk, and what does not.
    const { isPersistableQueryKey } = require('@/services/query') as typeof import('@/services/query'); // eslint-disable-line @typescript-eslint/no-require-imports
    const kept = app.queryClient.getQueryCache().getAll().filter((query) => query.state.data !== undefined && !String(query.queryKey[1]).match(/^(get|list)/) && query.queryKey[0] === 'teacherStudents');
    expect(kept.filter((query) => isPersistableQueryKey(query.queryKey)).map((query) => query.state.data)).toEqual(['all']);
    // A new start: the memory of the page is gone.
    await app.rntl.act(async () => app.queryClient.removeQueries({ predicate: (query) => kept.includes(query) && !isPersistableQueryKey(query.queryKey) }));
    await tap(app, '#dock-overview');
    await tap(app, '#dock-students');
    await slide(app);
    expect(labelOf(app, 'students-toolbar-open')).toContain('Все ученики');
    await tap(app, '#dock-students');
    await slide(app);
    expect(labelOf(app, 'students-toolbar-open')).toContain('★ Избранные');
  });
});

describe('the developer', () => {
  it('finds the period of the statistics as he has left it', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics' });
    await tap(app, '#stats-period');
    await slide(app);
    await tap(app, '#stats-period-school-year');
    await slide(app);
    await tap(app, '#dock-topics');
    await slide(app);
    await tap(app, '#dock-panel');
    await slide(app);
    await tap(app, '#section-title-switch-stats.main');
    await slide(app);
    expect(app.path()).not.toContain('period=');
    expect(textAt(app, 'stats-period')).toBe('Учебный год');
    expect(textAt(app, 'stats-range')).toMatch(/^1 сент\. – 16 нояб\.$/);
    // «Этот месяц», chosen by hand, is a choice too.
    await tap(app, '#stats-period');
    await slide(app);
    await tap(app, '#stats-period-month');
    await slide(app);
    expect(textAt(app, 'stats-period')).toBe('Этот месяц');
  });

  it('is told what a broadcast lacks, and led there', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel?tab=broadcast' });
    expect([textAt(app, 'broadcast-send'), stateOf(app, 'broadcast-send').disabled ?? false]).toEqual(['Написать заголовок', false]);
    await typeTestId(app, 'broadcast-title', 'Каникулы');
    expect(textAt(app, 'broadcast-send')).toMatch(/^Отправить · \d+$/);
    await tap(app, 'Выбранным');
    expect(textAt(app, 'broadcast-send')).toBe('Выбрать учеников');
    expect(hasTestId(app, 'broadcast-pick')).toBe(false);
    await tap(app, '#broadcast-send');
    await slide(app);
    expect(hasTestId(app, 'broadcast-confirm')).toBe(false);
    const [first] = idsOf(app, /^recipient-usr/);
    expect(first).toBeTruthy();
  });
});
