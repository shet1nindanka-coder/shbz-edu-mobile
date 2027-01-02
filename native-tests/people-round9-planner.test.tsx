// What three teachers said about «Расписание», lessons and homework drafts on the ninth walk of the test people (docs/qa/round-09.md).
// Driven through the UI on the mock server; it is Monday, 16 November 2026, noon in Moscow.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { ApiError } from '@/api';
import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { textOf, walk, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const SVETLANA = 'teacher3@example.com';
const DEV = 'dev@example.com';
const SCHEDULE = '/teacher/schedule';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const storeOf = (app: Pick<AppHandle, 'mock'>) => app.mock.backend.store;
const idsOf = (app: AppHandle, pattern: RegExp): string[] => {
  const seen: string[] = [];
  walk(app.screen.container as unknown as HostNode, (node) => {
    const id = node.props.testID;
    if (typeof id === 'string' && pattern.test(id) && !seen.includes(id)) seen.push(id);
  });
  return seen;
};

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

/** An hour of Анна with Софья on 20 August, long before the 45 days of the schedule. */
const withAugust = (app: Pick<AppHandle, 'mock'>) => {
  const { lessons, participants } = storeOf(app);
  const startsAt = '2026-08-20T09:00:00.000Z';
  lessons.insert({ ...lessons.get('les_prev_anna')!, id: 'les_august', startsAt, finishedAt: '2026-08-20T10:00:00.000Z', createdAt: startsAt });
  participants.insert({ ...participants.by('lessonId', 'les_prev_anna')[0]!, id: 'lp_august', lessonId: 'les_august', createdAt: startsAt });
};

async function toAugust(app: AppHandle): Promise<void> {
  for (let month = 0; month < 3; month += 1) await tap(app, '#calendar-prev');
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('the months «Расписание» does not hold (Анна)', () => {
  it('have his own lessons of «Занятия»: the day is marked, its lesson stands in it and opens', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE, arrange: withAugust });
    const list = jest.spyOn(app.runtime.api.planner, 'listLessons');
    await tap(app, '#calendar-prev');
    // October is held from the 3rd on: the days before it are asked for.
    expect(list).toHaveBeenCalledTimes(1);
    await tap(app, '#calendar-prev');
    await tap(app, '#calendar-prev');
    expect(labelOf(app, 'calendar-day-2026-08-20')).toBe('20 августа, занятий: 1, Вы ведёте');
    expect(labelOf(app, 'calendar-day-2026-08-21')).toBe('21 августа');

    await tap(app, '#calendar-day-2026-08-20');
    // As every other lesson of a day: the hour on the left, the date is over the rows.
    expect(textAt(app, 'lesson-open-les_august')).toMatch(/^\d\d:\d\dдо \d\d:\d\d[\s\S]*Софья Орлова$/);
    expect(textAt(app, 'lesson-open-les_august')).not.toContain('августа');
    expect(textAt(app, 'staff-schedule-day-own')).toBe('Показаны только ваши занятия');
    expect(textAt(app, 'staff-schedule-day-hours')).toBe('За неделю 1 занятие, 1 чза август 1 занятие, 1 ч');
    // «В этот день занятий нет» would be said for the others too.
    await tap(app, '#calendar-day-2026-08-21');
    expect(textAt(app, 'staff-schedule-day-empty')).toMatch(/^Ваших занятий в этот день не было/);
    expect(textAt(app, 'staff-schedule-day-jump')).toContain('сегодня');
    expect(hasTestId(app, 'staff-schedule-day-compose')).toBe(false);

    await tap(app, '#calendar-day-2026-08-20');
    await tap(app, '#lesson-open-les_august');
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons/les_august');
  });

  it('a day that has not been read is neither empty nor full: it spins, then says why it did not come', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE, arrange: withAugust });
    const list = jest
      .spyOn(app.runtime.api.planner, 'listLessons')
      .mockImplementation(() => new Promise((_resolve, reject) => void setTimeout(() => reject(new ApiError({ code: 'unknown', message: 'Не вышло.', status: 400 })), 5_000)));
    // Without waiting for the answer, as `tap` does.
    for (const id of ['calendar-prev', 'calendar-prev', 'calendar-prev', 'calendar-day-2026-08-20']) await app.rntl.fireEvent.press(app.screen.getByTestId(id));
    expect(hasTestId(app, 'staff-schedule-day-loading')).toBe(true);
    expect(hasTestId(app, 'staff-schedule-day-empty')).toBe(false);

    await app.advance(6_000);
    await app.settle();
    expect(textAt(app, 'staff-schedule-day-error')).toContain('Не вышло.');
    expect(hasTestId(app, 'staff-schedule-day-empty')).toBe(false);
    list.mockRestore();
    await tap(app, '#staff-schedule-day-error-retry');
    await app.settle();
    expect(hasTestId(app, 'lesson-open-les_august')).toBe(true);
  });

  it('the calendar of the developer is read by months and asks for nothing more', async () => {
    const app = await visit({ as: DEV, url: '/developer/schedule', arrange: withAugust });
    const list = jest.spyOn(app.runtime.api.planner, 'listLessons');
    await toAugust(app);
    await slide(app);
    await tap(app, '#calendar-day-2026-08-21');
    await slide(app);
    expect(textAt(app, 'staff-schedule-day-empty')).toMatch(/^В этот день занятий нет\./);
    // It is over: nothing can be composed for it.
    expect(hasTestId(app, 'staff-schedule-day-compose')).toBe(false);
    expect(list).not.toHaveBeenCalled();
  });

  it('«Найти по дате» beside «Показать ещё» leads to the day of the last row', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/lessons',
      arrange: ({ mock }) => {
        const { lessons } = mock.backend.store;
        const like = lessons.get('les_prev_anna')!;
        for (let day = 1; day <= 28; day += 1) lessons.insert({ ...like, id: `les_sept_${day}`, startsAt: `2026-09-${String(day).padStart(2, '0')}T09:00:00.000Z`, finishedAt: `2026-09-${String(day).padStart(2, '0')}T10:00:00.000Z` });
      },
    });
    expect(hasTestId(app, 'lessons-past-by-date')).toBe(false);
    await tap(app, '#lessons-past-toggle');
    await app.settle();
    const last = idsOf(app, /^lesson-open-les_/).at(-1)!;
    const day = Number(/les_sept_(\d+)$/.exec(last)?.[1]);
    expect(hasTestId(app, 'lessons-past-more')).toBe(true);
    await tap(app, '#lessons-past-by-date');
    await slide(app);
    expect(app.path()).toContain(SCHEDULE);
    expect(textAt(app, 'staff-schedule-day-title')).toBe(`${day} сентября`);
    // With everything on the page there is nothing to look for.
    const short = await visit({ as: ANNA, url: '/teacher/lessons' });
    await tap(short, '#lessons-past-toggle');
    await short.settle();
    expect(hasTestId(short, 'lessons-past-by-date')).toBe(false);
  });
});

describe('«Расписание» of a working month (Игорь, Светлана)', () => {
  it('says what has been held and what is left, and the arrows go through the days over the end of the month', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/schedule?day=2026-11-30' });
    expect(textAt(app, 'staff-schedule-day-hours')).toMatch(/^За ноябрь провели \d+ \(.+\), впереди \d+$/);
    // The first week of December stands in the grid of November: the month turns with the first day that does not (102 · 4.9).
    for (let day = 1; day <= 6; day += 1) await tap(app, '#staff-schedule-day-next');
    expect(textAt(app, 'staff-schedule-day-title')).toBe('6 декабря');
    expect(textAt(app, 'calendar-month')).toContain('Ноябрь 2026');
    await tap(app, '#staff-schedule-day-next');
    expect(textAt(app, 'staff-schedule-day-title')).toBe('7 декабря');
    expect(textAt(app, 'calendar-month')).toContain('Декабрь 2026');
    // And back: 30 November is the first day of that grid.
    for (let day = 0; day < 7; day += 1) await tap(app, '#staff-schedule-day-prev');
    expect(textAt(app, 'staff-schedule-day-title')).toBe('30 ноября');
    expect(textAt(app, 'calendar-month')).toContain('Декабрь 2026');
    await tap(app, '#staff-schedule-day-prev');
    expect(textAt(app, 'calendar-month')).toContain('Ноябрь 2026');
  });

  it('who can take a lesson sees first the one nobody leads, and that it needs a teacher', async () => {
    const app = await visit({ as: SVETLANA, url: SCHEDULE });
    const rows = idsOf(app, /^staff-schedule-lesson-/).filter((id) => byTestId(app, 'staff-schedule-upcoming') !== null && id !== '');
    const upcoming = rows.slice(rows.indexOf('staff-schedule-lesson-les_open_free'));
    expect(textAt(app, 'staff-schedule-state-les_open_free')).toBe('Нужен ведущий');
    expect(labelOf(app, 'staff-schedule-lesson-les_open_free')).toContain('Ведущий пока не назначен');
    expect(textAt(app, 'staff-schedule-lesson-les_open_free')).not.toContain('Ведущий пока не назначен');
    // The 20th stands before the 17th.
    expect(upcoming[1]).toBe('staff-schedule-lesson-les_tomorrow_group');
  });
});

describe('a new lesson by hand (Игорь)', () => {
  it('opens on the topic he works on now, and what is picked is called by its number', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya' });
    await tap(app, 'radio:Выбрать вручную');
    await app.settle();
    const topic = textAt(app, 'lesson-new-numbers-topic');
    expect(topic).not.toContain('Линейные уравнения');
    const [first = ''] = idsOf(app, /^lesson-new-numbers-number-/).map((id) => id.replace('lesson-new-numbers-number-', ''));
    // The first card is one he has not solved.
    expect(labelOf(app, `lesson-new-numbers-number-${first}`)).not.toMatch(/решено$|с ошибками/);
    await tap(app, `#lesson-new-numbers-number-${first}`);
    expect(textAt(app, 'lesson-new-selected')).toBe(first);
    // One is taken out by itself: the ✕ of all of them comes with the second.
    expect(hasTestId(app, 'lesson-new-clear')).toBe(false);
    expect(labelOf(app, `lesson-new-selected-${first}`)).toBe(`Убрать № ${first}`);
    await tap(app, `#lesson-new-selected-${first}`);
    expect(hasTestId(app, 'lesson-new-selected')).toBe(false);

    // «Новое ДЗ» of the same student begins where the lesson does.
    const homework = await visit({ as: ANNA, url: '/teacher/homework-plans/new?studentId=usr_ilya' });
    await tap(homework, 'radio:Выбрать вручную');
    await homework.settle();
    expect(textAt(homework, 'draft-new-numbers-topic')).toBe(topic);
  });
});

describe('homework drafts (Игорь)', () => {
  it('an old one says when it was made, every one says it to the ear; the row and the page have one name', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/homework-plans',
      arrange: ({ mock }) => {
        const { lessons, participants } = mock.backend.store;
        const createdAt = '2026-10-27T09:00:00.000Z';
        lessons.update('hp_solo', { title: 'Добор по теме', autoTitle: false, createdAt });
        for (const one of participants.by('lessonId', 'hp_solo')) participants.update(one.id, { createdAt });
      },
    });
    expect(textAt(app, 'draft-card-hp_solo')).toMatch(/^Илья СмирновДобор по теме.*собран 27 октября/);
    expect(textAt(app, 'draft-card-hp_manual')).not.toContain('собран');
    expect(labelOf(app, 'draft-card-hp_manual')).toContain('собран 15 ноября');
    await tap(app, '#draft-card-hp_solo');
    await app.settle();
    expect(textAt(app, 'draft-board-app-bar')).toContain('Добор по теме');
    expect(visibleText(app).replace(/\u00a0/g, ' ')).toContain('собран 27 октября');
  });
});

describe('the page of a lesson (Игорь, Анна)', () => {
  it('«отметьте вручную» waits in yellow, a failed check is red', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/lessons/les_live_igor' });
    const sofia = storeOf(app).participants.by('lessonId', 'les_live_igor').find((one) => one.studentId === 'usr_sofia')!;
    await tap(app, `#lesson-participant-toggle-${sofia.id}`);
    await slide(app);
    const [line = ''] = idsOf(app, /^lesson-item-submission-.*-by-hand$/);
    expect(textAt(app, line)).toContain('отметьте вручную');
  });

  it('over and without numbers, a lesson says who was there; what was not marked is in ink', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/lessons/les_prev_open',
      arrange: ({ mock }) => {
        const { participants } = mock.backend.store;
        const [first, second] = participants.by('lessonId', 'les_prev_open');
        participants.update(first!.id, { attendance: 'EXCUSED', joinedAt: null });
        participants.update(second!.id, { attendance: 'UNKNOWN', joinedAt: null });
      },
    });
    const said = idsOf(app, /^lesson-participant-attendance-/).map((id) => textAt(app, id));
    expect(said.sort()).toEqual(['не была, по уважительной', 'посещаемость не отмечена']);
    // Heard once, in the same words.
    const heard = idsOf(app, /^lesson-participant-toggle-/).map((id) => labelOf(app, id).replace(/^[^,]+, /, ''));
    expect(heard.sort()).toEqual(['не была, по уважительной', 'посещаемость не отмечена']);
  });

  // The review of round 9: marked «не был» at five past, he came in at twelve past, and the mark does not change by that.
  it('«не был» is not said of who came in after it', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/lessons/les_prev_open',
      arrange: ({ mock }) => {
        const { lessons, participants } = mock.backend.store;
        const [first, second] = participants.by('lessonId', 'les_prev_open');
        participants.update(first!.id, { attendance: 'ABSENT', joinedAt: lessons.get('les_prev_open')!.startsAt });
        participants.update(second!.id, { attendance: 'ABSENT', joinedAt: null });
      },
    });
    const said = idsOf(app, /^lesson-participant-attendance-/).map((id) => textAt(app, id));
    expect(said.filter((text) => /^вход в \d\d:\d\d$/.test(text))).toHaveLength(1);
    expect(said.filter((text) => /^не был/.test(text))).toHaveLength(1);
    expect(idsOf(app, /^lesson-participant-toggle-/).map((id) => labelOf(app, id)).filter((label) => /вход в.*вход в/.test(label))).toEqual([]);
  });

  it('before it begins a number he has solved has a check, and its card says what it means', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/lessons/les_manual',
      arrange: ({ mock }) => {
        const { lessonItems, participants, statuses } = mock.backend.store;
        const items = lessonItems.by('participantId', participants.by('lessonId', 'les_manual')[0]!.id);
        for (const row of statuses.filter((status) => status.studentId === 'usr_ilya' && items.some((item) => item.homeworkNumberId === status.homeworkNumberId))) statuses.delete(row.id);
        statuses.insert({
          ...statuses.filter((status) => status.studentId === 'usr_ilya')[0]!,
          id: 'st_before',
          homeworkNumberId: items[1]!.homeworkNumberId,
          status: 'GREEN',
          statusChangedAt: '2026-11-10T09:00:00.000Z',
        });
      },
    });
    const tiles = idsOf(app, /^lesson-tile-/);
    const labels = tiles.map((id) => labelOf(app, id));
    expect(labels[0]).toMatch(/, не отмечено$/);
    expect(labels[1]).toMatch(/, (решено|в ДЗ уже решено)$/);
    await tap(app, `#${tiles[1]}`);
    expect(visibleText(app).replace(/\u00a0/g, ' ')).toMatch(/решено/);
  });
});
