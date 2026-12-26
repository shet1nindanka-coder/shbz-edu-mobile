// Shared pieces made after the fourth walk of the test people, on the real route tree: a homework leads back to the page it was
// opened from, the lit item of the dock brings its page to the top, the phone remembers from what time a lesson was moved, the
// nearest lesson of a student with any teacher, the pale past of the student's month, the button of an empty day.
import { describe, expect, it, jest } from '@jest/globals';
import type { ReactElement } from 'react';

import type { AppLink } from '@/navigation';

import { byTestId, hasTestId, pressTestId, visit } from './support/drive';
import { device } from './support/fakes';
import { T0, type AppHandle } from './support/launch';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
// Two screens stand in for the ones that will use the hooks: they say what the hook has given them.
jest.mock('@/screens/student/StudentTheoryScreen', () => {
  const { createElement, useState } = require('react') as typeof import('react');
  return {
    StudentTheoryScreen: function Probe() {
      const { useTabAgain } = require('@/navigation') as typeof import('@/navigation');
      const { useLessonMove, useCurrentUser } = require('@/providers') as typeof import('@/providers');
      const { useQuery } = require('@tanstack/react-query') as typeof import('@tanstack/react-query');
      const { qk, useApi } = require('@/api') as typeof import('@/api');
      const { Screen, Text } = require('@/ui') as typeof import('@/ui');
      const [again, setAgain] = useState(0);
      useTabAgain(() => setAgain((n) => n + 1));
      useCurrentUser();
      const api = useApi();
      const schedule = useQuery({ queryKey: qk('studentStudy', 'getSchedule'), queryFn: () => api.studentStudy.getSchedule() });
      const moveOf = useLessonMove();
      const moves = (schedule.data?.lessons ?? []).flatMap((lesson) => {
        const move = moveOf(lesson);
        return move ? [`${lesson.id}<${move.from ?? 'unknown'}`] : [];
      });
      return createElement(Screen, null, createElement(Text, { testID: 'again' }, String(again)), createElement(Text, { testID: 'moves' }, moves.join(' ')));
    },
  };
});
jest.mock('@/screens/planner/PlannerDraftNewScreen', () => {
  const { createElement } = require('react') as typeof import('react');
  const { Text } = require('react-native') as typeof import('react-native');
  return {
    PlannerDraftNewScreen: function Probe({ studentId = '' }: { studentId?: string }) {
      const { useStudentNextLesson } = require('@/components/student-next-lesson') as typeof import('@/components/student-next-lesson');
      const { name } = globalThis as unknown as { name: string };
      return createElement(Text, { testID: 'next-lesson' }, useStudentNextLesson({ id: studentId, name }) ?? 'nothing');
    },
  };
});

const navigation = () => require('@/navigation') as typeof import('@/navigation');
const rn = () => require('react-native') as typeof import('react-native');
const pathOf = (app: AppHandle) => app.path().split('?')[0];
const said = (app: AppHandle, testID: string) => textOf(byTestId(app, testID)!);

async function open(app: AppHandle, link: AppLink, role: 'STUDENT' | 'TEACHER' = 'STUDENT'): Promise<void> {
  await app.rntl.act(async () => {
    navigation().navigateTo(link, role);
  });
  await app.settle();
}

/** The back button of Android, the edge swipe of iOS. */
async function goBack(app: AppHandle): Promise<void> {
  await app.rntl.act(async () => {
    app.router.back();
  });
  await app.settle();
}

describe('a homework leads back to the page it was opened from', () => {
  const HOMEWORK: AppLink = { screen: 'student.homework', assignmentId: 'hw_ilya_multi' };

  it.each([
    ['/student/deadlines?day=2026-11-20', '/student/deadlines'],
    ['/student', '/student'],
    ['/student/homeworks', '/student/homeworks'],
  ])('opened over %s', async (url, page) => {
    const app = await visit({ as: 'ilya@example.com', url });
    await open(app, HOMEWORK);
    expect(pathOf(app)).toBe('/student/homeworks/hw_ilya_multi');
    expect(hasTestId(app, 'student-homework-screen')).toBe(true);
    // The dock keeps «дз» lit: it is a homework, wherever it was opened.
    expect((byTestId(app, 'dock-homeworks')!.props.accessibilityState as { selected?: boolean }).selected).toBe(true);
    await goBack(app);
    expect(pathOf(app)).toBe(page);
    // «дз» in the dock leads to the list, whatever page lies under the homework.
    await open(app, HOMEWORK);
    await pressTestId(app, 'dock-homeworks');
    expect(pathOf(app)).toBe('/student/homeworks');
    expect(hasTestId(app, 'student-homeworks-screen')).toBe(true);
  });

  it('the day that was picked is still picked', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines' });
    await pressTestId(app, 'calendar-day-2026-11-20');
    const picked = () => (byTestId(app, 'calendar-day-2026-11-20')!.props.accessibilityState as { selected?: boolean }).selected;
    expect(picked()).toBe(true);
    await open(app, HOMEWORK);
    await goBack(app);
    expect(picked()).toBe(true);
  });

  it('one opened from the bell closes the bell and returns to the page under it', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines' });
    await app.rntl.act(async () => {
      app.router.push('/notifications' as never);
    });
    await app.settle();
    await open(app, { ...HOMEWORK, checked: true } as AppLink);
    expect(pathOf(app)).toBe('/student/homeworks/hw_ilya_multi');
    await goBack(app);
    expect(pathOf(app)).toBe('/student/deadlines');
  });

  it('opened by its address it works, and one that is gone leads to «дз» with its notice', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/homeworks/hw_ilya_multi' });
    expect(hasTestId(app, 'student-homework-screen')).toBe(true);
    const other = await visit({ as: 'ilya@example.com', url: '/student/deadlines' });
    await open(other, { screen: 'student.homework', assignmentId: 'hw_nobody' });
    expect(pathOf(other)).toBe('/student/homeworks');
    expect(hasTestId(other, 'homeworks-gone')).toBe(true);
  });
});

describe('the lit item of the dock, pressed again', () => {
  const again = (app: AppHandle) => said(app, 'again');

  it('is heard by the page in front of it, and by no other', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/theory' });
    expect(again(app)).toBe('0');
    await pressTestId(app, 'dock-theory');
    expect(again(app)).toBe('1');
    expect(pathOf(app)).toBe('/student/theory');
    // Another section, pressed twice: the page that was left does not answer.
    await pressTestId(app, 'dock-overview');
    await pressTestId(app, 'dock-overview');
    await pressTestId(app, 'dock-theory');
    expect(again(app)).toBe('1');
    // From a page over the section the first press comes back to it, the next one is an answer.
    await open(app, { screen: 'student.number', number: '112' });
    await open(app, { screen: 'student.theory' });
    expect(again(app)).toBe('1');
    await pressTestId(app, 'dock-theory');
    expect(again(app)).toBe('2');
    // The bell over it: the press is not for the page under the bell.
    await app.rntl.act(async () => {
      app.router.push('/notifications' as never);
    });
    await app.settle();
    await open(app, { screen: 'student.theory' });
    expect(again(app)).toBe('2');
  });

  it('a link that changes the params of the page is a link, not a second press', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/theory' });
    await open(app, { screen: 'student.theory', topicId: 'top_linear' });
    expect(app.path()).toBe('/student/theory?topic=top_linear');
    expect(again(app)).toBe('0');
  });

  it('brings a scrolling page to its top, without an animation when motion is reduced', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher/students' });
    const scrollTo = (rn().ScrollView as unknown as { prototype: unknown } & (new (props: object) => { scrollTo: jest.Mock }));
    const instance = new scrollTo({});
    const calls = instance.scrollTo.mock.calls;
    const before = calls.length;
    await pressTestId(app, 'dock-students');
    expect(calls.slice(before)).toEqual([[{ y: 0, animated: expect.any(Boolean) }]]);
    // «Звонки» is another page of the section: the press leads to the list, as before.
    await open(app, { screen: 'calls.list' }, 'TEACHER');
    const there = calls.length;
    await pressTestId(app, 'dock-students');
    expect(pathOf(app)).toBe('/teacher/students');
    expect(calls.length).toBe(there);
  });
});

describe('from what time a lesson was moved', () => {
  const MOVES = ['studentStudy', 'lessonMoves'];
  const SCHEDULE = ['studentStudy', 'getSchedule'];
  const TO = '2026-11-28T14:00:00.000Z';
  type Move = { lessonId: string; from: string; to: string };
  const movesOf = (app: AppHandle) => ((app.queryClient.getQueryData(MOVES) as Move[] | undefined) ?? []).map(({ lessonId, from, to }) => ({ lessonId, from, to }));

  /** The first own lesson that is ahead, from the answer the app has. */
  const ahead = (app: AppHandle) => {
    const { lessons } = app.queryClient.getQueryData(SCHEDULE) as { lessons: { id: string; startsAt: string; enrolled: boolean; status: string }[] };
    return lessons.find((lesson) => lesson.enrolled && lesson.status === 'PLANNED')!;
  };
  const moveTo = (mock: AppHandle['mock'], id: string, startsAt: string) => mock.backend.store.lessons.update(id, { startsAt });
  const reread = async (app: AppHandle) => {
    await app.rntl.act(async () => {
      void app.queryClient.invalidateQueries({ queryKey: SCHEDULE });
    });
    await app.settle();
  };
  const cacheOf = async () => {
    type Storage = { getAllKeys(): Promise<string[]>; getItem(key: string): Promise<string | null> };
    const module = require('@react-native-async-storage/async-storage') as Storage & { default?: Storage };
    const storage = module.default ?? module;
    const keys = (await storage.getAllKeys()).filter((key) => key.startsWith('shbz-query'));
    return Object.fromEntries(await Promise.all(keys.map(async (key) => [key, (await storage.getItem(key)) ?? ''] as const)));
  };

  it('is noted when the schedule is read again, told to the pages, and gone with the sign-out', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/theory' });
    const lesson = ahead(app);
    expect(movesOf(app)).toEqual([]);
    moveTo(app.mock, lesson.id, TO);
    await reread(app);
    expect(movesOf(app)).toEqual([{ lessonId: lesson.id, from: lesson.startsAt, to: TO }]);
    // The other one is moved in the fixtures: the bell knows it, this phone has not seen from where.
    expect(said(app, 'moves').split(' ').sort()).toEqual([`${lesson.id}<${lesson.startsAt}`, 'les_open_mine<unknown'].sort());
    // The same answer once more changes nothing.
    await reread(app);
    expect(movesOf(app)).toHaveLength(1);
    await app.open('/demo');
    await pressTestId(app, 'demo-persona-teacher@example.com');
    expect(app.queryClient.getQueryData(MOVES)).toBeUndefined();
  });

  it('is noted after a restart too, from the schedule the last run left on the disk — unless the demo data are new', async () => {
    const first = await visit({ as: 'ilya@example.com', url: '/student/theory' });
    const lesson = ahead(first);
    await first.advance(5_000);
    const storage = await cacheOf();
    expect(Object.keys(storage).length).toBeGreaterThan(0);

    const second = await visit({ as: 'ilya@example.com', url: '/student/theory', storage, arrange: ({ mock }) => void moveTo(mock, lesson.id, TO) });
    expect(movesOf(second)).toEqual([{ lessonId: lesson.id, from: lesson.startsAt, to: TO }]);

    // A day later the mock puts new lessons at other hours under the same ids: nobody has moved them.
    const third = await visit({
      as: 'ilya@example.com',
      url: '/student/theory',
      storage,
      arrange: ({ mock }) => {
        moveTo(mock, lesson.id, TO);
        mock.backend.store.patchMeta({ t0: Date.parse(T0) + 3_600_000 });
      },
    });
    expect(movesOf(third)).toEqual([]);
  });
});

describe('the reminders of a student', () => {
  it('stand for every own lesson that is ahead, and go with a lesson that is cancelled', async () => {
    const app = await visit({
      as: 'ilya@example.com',
      url: '/student',
      storage: { 'shbz-app-device': JSON.stringify({ reminders: { homeworkDeadlines: false, lessonStart: true, parentCalls: false } }) },
      device: (state) => {
        state.notifications.status = 'granted';
      },
    });
    const pending = app.mock.studentStudy.getSchedule();
    await app.advance(1500);
    const lessons = (await pending).lessons.filter((lesson) => lesson.enrolled && Date.parse(lesson.startsAt) > Date.parse(T0) + 3_600_000);
    expect(lessons.length).toBeGreaterThan(1);
    const kept = (id: string) => device().notifications.scheduled.filter((entry) => entry.identifier.startsWith(`shbz-reminder:lessonStart:${id}:`));
    for (const lesson of lessons) expect(kept(lesson.id)).toHaveLength(2);
    // The one before the lesson says from when he can go in.
    expect(kept(lessons[1]!.id).map((entry) => String((entry.content as { body?: string }).body)).filter((body) => /\. Вход откроется в \d\d:\d\d$/.test(body))).toHaveLength(1);

    const [gone, ...others] = lessons;
    await app.rntl.act(async () => {
      app.mock.backend.store.participants.deleteWhere((row) => row.lessonId === gone!.id && row.studentId === 'usr_ilya');
      void app.queryClient.invalidateQueries({ queryKey: ['studentStudy', 'getSchedule'] });
    });
    await app.settle();
    expect(kept(gone!.id)).toHaveLength(0);
    for (const lesson of others) expect(kept(lesson.id)).toHaveLength(2);
  });
});

describe('the nearest lesson of a student with any teacher', () => {
  const nameFor = (name: string) => {
    (globalThis as unknown as { name: string }).name = name;
  };
  const rowOf = async (app: AppHandle, id: string) => {
    const pending = app.mock.teacherStudents.listStudents({ scope: 'all', show: 300 });
    await app.advance(1500);
    return (await pending).students.find((row) => row.id === id)!;
  };

  it('is the one of his row in the list, found by his name; a namesake is nobody', async () => {
    nameFor('Илья Смирнов');
    const app = await visit({ as: 'teacher@example.com', url: '/teacher/homework-plans/new?studentId=usr_ilya' });
    const { nextLessonAt } = await rowOf(app, 'usr_ilya');
    expect(nextLessonAt).not.toBeNull();
    expect(said(app, 'next-lesson')).toBe(nextLessonAt);
    // The name finds a row, but it is another person's.
    const namesake = await visit({ as: 'teacher@example.com', url: '/teacher/homework-plans/new?studentId=usr_other' });
    expect(said(namesake, 'next-lesson')).toBe('nothing');
  });

  it('a developer does not ask: the list is a teacher’s', async () => {
    nameFor('Илья Смирнов');
    const app = await visit({ as: 'dev@example.com', url: '/developer/homework-plans/new?studentId=usr_ilya' });
    expect(said(app, 'next-lesson')).toBe('nothing');
    expect(app.queryClient.getQueryCache().findAll({ queryKey: ['teacherStudents', 'listStudents'] }).every((query) => query.state.fetchStatus === 'idle' && query.state.data === undefined)).toBe(true);
  });
});

describe('the pieces of a «Расписание»', () => {
  function harness(locale: 'ru' | 'en' = 'ru') {
    jest.useRealTimers();
    const rntl = require('@testing-library/react-native') as typeof import('@testing-library/react-native');
    const { ThemeProvider } = require('@/theme') as typeof import('@/theme');
    const { I18nProvider } = require('@/i18n') as typeof import('@/i18n');
    const { SafeAreaProvider } = require('react-native-safe-area-context') as typeof import('react-native-safe-area-context');
    const wrap = (child: ReactElement) => (
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 402, height: 874 }, insets: { top: 62, right: 0, bottom: 34, left: 0 } }}>
        <ThemeProvider mode="light">
          <I18nProvider locale={locale} onChangeLocale={() => undefined}>
            {child}
          </I18nProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );
    return { rntl, wrap };
  }
  const NOW = Date.parse('2026-12-25T09:00:00.000Z');

  it('the button of an empty day names today and tomorrow, and its arrow stands on the side the day lies', async () => {
    const { rntl, wrap } = harness();
    const { ScheduleDayJump } = require('@/components/schedule-day-jump') as typeof import('@/components/schedule-day-jump');
    const seen: string[] = [];
    const jump = (dayKey: string, pickedKey: string) => <ScheduleDayJump dayKey={dayKey} pickedKey={pickedKey} now={NOW} onJump={(key) => seen.push(key)} testID="jump" />;
    const view = await rntl.render(wrap(jump('2027-01-01', '2026-12-31')));
    const shown = () => view.getByTestId('jump') as unknown as HostNode;
    const label = () => String(shown().props.accessibilityLabel).replaceAll('\u00a0', ' ');
    /** The words come before the arrow, or after it. */
    const arrowFirst = () => {
      const parts = all(shown(), (node) => (node.type === 'Text' && textOf(node) !== '') || node.type.startsWith('RNSVGSvgView')).map((node) => node.type);
      return parts[0] !== 'Text';
    };
    // Tomorrow of the picked day, in the next year: no year, as everywhere (`yearMatters`).
    expect([label(), arrowFirst()]).toEqual(['Ближайшее — 1 января', false]);
    await rntl.fireEvent.press(view.getByTestId('jump'));
    expect(seen).toEqual(['2027-01-01']);
    await view.rerender(wrap(jump('2026-12-25', '2027-01-03')));
    expect([label(), arrowFirst()]).toEqual(['Ближайшее — сегодня', true]);
    await view.rerender(wrap(jump('2026-12-26', '2026-12-25')));
    expect([label(), arrowFirst()]).toEqual(['Ближайшее — завтра', false]);
    await view.rerender(wrap(jump('2026-12-29', '2027-11-20')));
    expect(label()).toBe('Ближайшее — 29 декабря 2026');
    await view.unmount();
  });

  it('a day of the student that is over steps back, but for the red of a homework still to be done', async () => {
    const { rntl, wrap } = harness();
    const { MonthCalendar } = require('@/components/month-calendar') as typeof import('@/components/month-calendar');
    const { lightTheme } = require('@/theme') as typeof import('@/theme');
    const day = (key: string, more: object) => ({ key, day: Number(key.slice(8)), isToday: false, lessons: 0, ownLesson: false, ...more });
    const week = [
      day('2026-12-21', { lessons: 1, ownLesson: true, past: true }),
      day('2026-12-22', { deadlines: 1, incomplete: true, past: true }),
      day('2026-12-23', { deadlines: 1, incomplete: false, past: true }),
      day('2026-12-24', { lessons: 1, past: true }),
      day('2026-12-25', { isToday: true, lessons: 1 }),
      day('2026-12-26', { deadlines: 2, incomplete: false }),
      null,
    ];
    const month = (selectedKey: string) => (
      <MonthCalendar
        weeks={[week]}
        month={{ year: 2026, monthIndex: 11 }}
        selectedKey={selectedKey}
        ownLessonLabel="Твоё занятие"
        onChangeMonth={() => undefined}
        onSelectDay={() => undefined}
        testID="month"
      />
    );
    const view = await rntl.render(wrap(month('2026-12-25')));
    const cell = (n: number) => view.getByTestId(`calendar-day-2026-12-${n}`) as unknown as HostNode;
    const fill = (n: number) => flattenStyle(cell(n).props.style).backgroundColor;
    const mark = (n: number) => flattenStyle(all(cell(n), (node) => String(node.props.testID ?? '').startsWith('calendar-mark-'))[0]!.props.style);
    const figure = (n: number) => flattenStyle(all(cell(n), (node) => node.type === 'Text')[0]!.props.style).color;
    const { colors } = lightTheme;
    for (const past of [21, 22, 23, 24]) {
      expect(fill(past)).toBeUndefined();
      expect(figure(past)).toBe(colors.textMuted);
    }
    expect(mark(21).backgroundColor).toBe(colors.textMuted);
    expect(mark(24).borderColor).toBe(colors.textMuted);
    expect(mark(22).backgroundColor).toBe(colors.calLateMark);
    // Done is calm, ahead as well: yellow is of the statuses of numbers alone.
    expect(mark(23).backgroundColor).toBe(colors.textMuted);
    expect(mark(26).backgroundColor).toBe(colors.textMuted);
    expect(fill(26)).toBe(colors.tabHover);
    // A picked day is the picked day, over or not.
    await view.rerender(wrap(month('2026-12-21')));
    expect(fill(21)).toBe(colors.tabActiveBg);
    expect(mark(21).backgroundColor).toBe(colors.tabActiveText);
    const spoken = (n: number) => String(cell(n).props.accessibilityLabel);
    expect(spoken(22)).toBe('22 декабря, ДЗ: 1, Есть невыполненные номера');
    expect(spoken(26)).toBe('26 декабря, ДЗ: 2, выполнено');
    await view.unmount();
  });
});

describe('the button beside the search of a list', () => {
  it('is as wide as its words: the row wraps when the search has no room for its placeholder', async () => {
    jest.useRealTimers();
    const rntl = require('@testing-library/react-native') as typeof import('@testing-library/react-native');
    const { ThemeProvider } = require('@/theme') as typeof import('@/theme');
    const { I18nProvider } = require('@/i18n') as typeof import('@/i18n');
    const { ListToolbar } = require('@/components/list-toolbar') as typeof import('@/components/list-toolbar');
    const { Dimensions } = rn();
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    const nothing = () => undefined;
    const styles = async (fontScale: number) => {
      const window = { width: 375, height: 667, scale: 2, fontScale };
      Dimensions.set({ window, screen: window });
      const view = await rntl.render(
        <ThemeProvider mode="light">
          <I18nProvider locale="ru" onChangeLocale={nothing}>
            <ListToolbar
              search={{ value: '', onChange: nothing, placeholder: 'Имя или логин', accessibilityLabel: 'Поиск', clearLabel: 'Очистить' }}
              triggerLabel="★ Избранные"
              count={10}
              panelTitle="Какие ученики показаны"
              groups={[]}
              onSelect={nothing}
              chips={[]}
              onRemoveChip={nothing}
              resetLabel="Сбросить"
              doneLabel="Готово"
              removeChipLabel="Убрать {label}"
              testID="bar"
            />
          </I18nProvider>
        </ThemeProvider>,
      );
      const button = view.getByTestId('bar-open') as unknown as HostNode;
      const row = all(view.getByTestId('bar') as unknown as HostNode, (node) => flattenStyle(node.props.style).flexDirection === 'row')[0]!;
      const search = all(row, (node) => typeof flattenStyle(node.props.style).flexBasis === 'number')[0]!;
      const found = { button: flattenStyle(button.props.style), row: flattenStyle(row.props.style), room: Number(flattenStyle(search.props.style).flexBasis) };
      await view.unmount();
      return found;
    };
    const normal = await styles(1);
    expect(normal.row.flexWrap).toBe('wrap');
    // Half of the row was not enough for «★ Избранные 10»; now only the whole of it is a limit.
    expect(normal.button.maxWidth).toBe('100%');
    // Beside the button of 178 points on a row of 343: the placeholder (107) with its icon and paddings.
    expect(normal.room).toBeGreaterThan(107 + 20 + 12 + 8);
    expect(normal.room + 8 + 178).toBeLessThanOrEqual(343);
    // Larger letters need more: there the two stand one under the other.
    const large = await styles(1.3);
    expect(large.room + 8 + 178).toBeGreaterThan(343);
    Dimensions.set(initial);
  });
});
