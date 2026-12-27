// Shared pieces after the seventh walk of the test people (docs/qa/round-07.md): what is known of a number for one student, the counted
// numbers of the picker, the sheet «Все номера» with a remark and a group of its own, «засчитаны» over a yellow tile, the figure of the
// day that is left out.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook } from '@testing-library/react-native';
import { useState, type ReactElement, type ReactNode } from 'react';
import { Dimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiProvider } from '@/api';
import { LessonRowBase } from '@/components/lesson-row';
import { LessonNumberPicker, togglePickedId, type PickerNumber } from '@/components/lesson-number-picker';
import { AllNumbersSheet, NumbersOverview } from '@/components/numbers';
import { DayElsewhereRow } from '@/components/schedule-day-elsewhere';
import { ScheduleDayJump } from '@/components/schedule-day-jump';
import { useStudentNumberFacts } from '@/components/student-number-facts';
import { fixedOffsetZone } from '@/domain/time-zone';
import { I18nProvider } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { all, flattenStyle, textOf, type HostNode } from './support/tree';

const NOW = Date.parse('2026-11-16T09:00:00.000Z');
const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const node = (value: unknown) => value as HostNode;
const noop = () => undefined;

describe('the pieces by themselves', () => {
  const wrap = (child: ReactNode, locale: 'ru' | 'en' = 'ru') => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, ...Dimensions.get('window') }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
      <ThemeProvider mode="light">
        <I18nProvider locale={locale} onChangeLocale={noop}>
          {child}
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  const numbers = (statuses: Record<string, 'GREEN' | 'YELLOW' | 'RED' | null>) => Object.entries(statuses).map(([number, status]) => ({ id: `n${number}`, number, status }));

  describe('the sheet «Все номера»', () => {
    const set = numbers({ '301': 'RED', '302': null, '303': null, '304': null, '305': 'GREEN' });
    const groups = (view: { root: unknown }) =>
      all(node(view.root), (part) => typeof part.props.testID === 'string' && part.props.testID.startsWith('sheet-group-')).map((group) => [
        String(group.props.testID).replace('sheet-group-', ''),
        plain(textOf(all(group, (part) => part.props.accessibilityRole === 'header')[0]!)),
        all(group, (part) => typeof part.props.testID === 'string' && /^sheet-\d+$/.test(part.props.testID)).map((part) => String(part.props.testID).slice(6)),
      ]);
    const sheet = async (props: Partial<Parameters<typeof AllNumbersSheet>[0]>) => render(wrap(<AllNumbersSheet visible onClose={noop} numbers={set} onSelect={noop} testID="sheet" {...props} />));

    it('puts the unmarked numbers nobody has given apart, at the very end; one with a mark stays with its mark', async () => {
      const view = await sheet({ apart: { title: 'Ещё не задавали', ids: new Set(['n303', 'n304', 'n305']) }, note: 'Нажми номер' });
      expect(groups(view)).toEqual([
        ['RED', 'Не решено · 1', ['301']],
        // What is left of the unmarked ones is his homework, and says so (round 8, Глеб).
        ['none', 'Заданы · 1', ['302']],
        ['GREEN', 'Решено · 1', ['305']],
        ['apart', 'Ещё не задавали · 2', ['303', '304']],
      ]);
      expect(textOf(node(view.getByTestId('sheet-note')))).toBe('Нажми номер');
    });

    it('is as it was without them, and draws no empty group', async () => {
      const before = [
        ['RED', 'Не решено · 1', ['301']],
        ['none', 'Не отмечено · 3', ['302', '303', '304']],
        ['GREEN', 'Решено · 1', ['305']],
      ];
      const view = await sheet({});
      expect(groups(view)).toEqual(before);
      expect(view.queryByTestId('sheet-note')).toBeNull();
      await view.rerender(wrap(<AllNumbersSheet visible onClose={noop} numbers={set} onSelect={noop} testID="sheet" apart={{ title: 'Ещё не задавали', ids: new Set(['n305']) }} />));
      // Known of each, and every one was given: no group of their own, and the unmarked are named by it.
      expect(groups(view)).toEqual(before.map((group) => (group[0] === 'none' ? ['none', 'Заданы · 3', group[2]] : group)));
    });
  });

  it('«решены» is said when every number is green, over a yellow one they are «засчитаны» (Мария)', async () => {
    const line = async (statuses: Parameters<typeof numbers>[0], locale: 'ru' | 'en' = 'ru') => {
      const view = await render(wrap(<NumbersOverview numbers={numbers(statuses)} selectedId={null} onSelect={noop} testID="row" />, locale));
      const text = textOf(node(view.getByTestId('row-left')));
      await view.unmount();
      return text;
    };
    expect(await line({ '301': 'GREEN', '302': 'YELLOW' })).toBe('Все номера засчитаны');
    expect(await line({ '301': 'GREEN', '302': 'GREEN' })).toBe('Все номера решены');
    expect(await line({ '301': 'YELLOW', '302': null })).toBe('Осталось 1 из 2');
    expect(await line({ '301': 'YELLOW' }, 'en')).toBe('All problems are done');
  });

  describe('the day that is open beside the list (Полина, Вера, Софья)', () => {

    it('says how many lessons it stands for, to the eye and to the ear', async () => {
      const onPress = jest.fn();
      const view = await render(wrap(<DayElsewhereRow text={'Вт, 29\u00a0дек. — под календарём'} count={2} onPress={onPress} divider={false} testID="day" />));
      const row = node(view.getByTestId('day'));
      expect(textOf(row)).toBe('Вт, 29\u00a0дек. — под календарём2');
      expect([row.props.accessibilityRole, row.props.accessibilityLabel]).toEqual(['button', 'Вт, 29 дек. — под календарём, занятий: 2']);
      await fireEvent.press(view.getByTestId('day'));
      expect(onPress).toHaveBeenCalledTimes(1);
      // A tablet: the day is in sight, the row is one phrase and no button.
      await view.rerender(wrap(<DayElsewhereRow text="Сегодня — слева" count={1} divider={false} testID="day" />));
      const beside = node(view.getByTestId('day'));
      expect([beside.props.accessible, beside.props.accessibilityRole, beside.props.accessibilityLabel]).toEqual([true, undefined, 'Сегодня — слева, занятий: 1']);
    });

    it('a remark in the same row has no figure', async () => {
      const view = await render(wrap(<DayElsewhereRow text="Твоих занятий впереди нет" divider testID="none" />));
      const row = node(view.getByTestId('none'));
      expect([textOf(row), row.props.accessible]).toEqual(['Твоих занятий впереди нет', undefined]);
    });
  });

  it('a number that counts as done can be picked from the fold of the picker, and stays under the finger (Игорь)', async () => {
    const set: PickerNumber[] = [
      { id: 'n1', number: '1', status: 'GREEN', counted: true },
      { id: 'n2', number: '2', status: null, note: 'На занятии сегодня, ещё без отметки' },
      { id: 'n3', number: '3', status: 'YELLOW', counted: true },
    ];
    function Form() {
      const [picked, setPicked] = useState<readonly string[]>([]);
      return (
        <LessonNumberPicker
          layout="inline"
          topics={[{ id: 't', title: 'Производная', totalNumbers: 3, conditionsLoaded: true, numbers: set }]}
          selectedIds={picked}
          onToggle={(id) => setPicked((current) => togglePickedId(current, id))}
          testID="add"
        />
      );
    }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const view = await render(
      wrap(
        <QueryClientProvider client={client}>
          <ApiProvider client={{} as never}>
            <Form />
          </ApiProvider>
        </QueryClientProvider>,
      ),
    );
    const rows = () =>
      all(node(view.getByTestId('add-list')), (part) => typeof part.props.testID === 'string' && /^add-(number-\d|counted-toggle)$/.test(part.props.testID)).map((part) => String(part.props.testID).slice(4));
    const press = (id: string) => fireEvent.press(view.getByTestId(`add-${id}`));
    expect(rows()).toEqual(['number-2', 'counted-toggle']);
    // The remark is on the card and in its name.
    expect(node(view.getByTestId('add-number-2')).props.accessibilityLabel).toContain('На занятии сегодня, ещё без отметки');
    expect(plain(textOf(node(view.getByTestId('add-counted-toggle'))))).toContain('Уже засчитаны (2)');
    await press('counted-toggle');
    expect(rows()).toEqual(['number-2', 'counted-toggle', 'number-1', 'number-3']);
    await press('number-3');
    expect(rows()).toEqual(['number-2', 'counted-toggle', 'number-1', 'number-3']);
    expect(node(view.getByTestId('add-number-3')).props.accessibilityState).toMatchObject({ selected: true });
    // Folded, it does not take the picked one out of sight.
    await press('counted-toggle');
    expect(rows()).toEqual(['number-2', 'number-3', 'counted-toggle']);
    await press('number-3');
    expect(rows()).toEqual(['number-2', 'counted-toggle']);
    client.clear();
  });

  it('in the row of a lesson without a time only that is in the colour of an alarm, not who leads it', async () => {
    const row = (caption: string, errors: string | null) => wrap(<LessonRowBase title="Математика" caption={caption} attention errors={errors} mark={null} accessibilityLabel="Математика" onPress={noop} testID="lesson" />);
    const view = await render(row('время не назначено\u00a0· ведёт Анна\u00a0Петрова', null));
    /** The colour a text is drawn in: its own, or the one of the text around it. */
    const colourOf = (words: string) => {
      const found = all(node(view.getByTestId('lesson')), (part) => part.type === 'Text' && plain(textOf(part)) === words);
      return flattenStyle(found.at(-1)!.props.style).color;
    };
    const red = colourOf('время не назначено');
    expect(colourOf('ведёт Анна Петрова')).not.toBe(red);
    await view.rerender(row('время не назначено', 'ошибка подбора: 1'));
    expect(colourOf('время не назначено')).toBe(red);
  });

  it('the way out of an empty day may have words of its own', async () => {
    const jump = (label?: string) => <ScheduleDayJump dayKey="2026-11-20" pickedKey="2026-11-17" now={NOW} onJump={noop} label={label} testID="jump" />;
    const view = await render(wrap(jump('Твоё ближайшее — {date}')));
    expect(plain(textOf(node(view.getByTestId('jump'))))).toContain('Твоё ближайшее — 20 ноября');
    await view.rerender(wrap(jump()));
    expect(plain(textOf(node(view.getByTestId('jump'))))).toContain('Ближайшее — 20 ноября');
  });
});

describe('what is known of a number for one student (Игорь)', () => {
  const HOUR = 3_600_000;
  const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();
  const board = {
    deadlinesEnabled: true,
    topics: [
      { id: 'first', title: 'Линейные уравнения', totalNumbers: 1, conditionsLoaded: false, numbers: [{ id: 'n1', number: '1', status: null, conditionLatex: null, inHomeworkUntil: null }] },
      {
        id: 'now',
        title: 'Производная',
        totalNumbers: 3,
        conditionsLoaded: false,
        numbers: [
          { id: 'n2', number: '2', status: 'RED', conditionLatex: null, inHomeworkUntil: null },
          { id: 'n3', number: '3', status: 'GREEN', conditionLatex: null, inHomeworkUntil: null },
          { id: 'n4', number: '4', status: null, conditionLatex: null, inHomeworkUntil: at(48) },
        ],
      },
    ],
  };
  const answers = {
    getAssignBoard: board,
    getStudentOverview: { overview: { current: { topics: [{ id: 'now' }], homeworks: [] } } },
    listStudentLessons: { lessons: [{ startsAt: at(-1), items: [{ homeworkNumberId: 'n2', result: null }, { homeworkNumberId: 'n3', result: 'SOLVED' }] }] },
    getStudentHomeworks: {
      assignments: [{ deadlineAt: at(-72), solvedCount: 0, totalNumbers: 2, numbers: [{ homeworkNumberId: 'n1', status: null }, { homeworkNumberId: 'n4', status: null }] }],
    },
  };
  type Member = keyof typeof answers;

  let client: QueryClient | null = null;
  afterEach(() => {
    client?.clear();
    client = null;
    jest.useRealTimers();
  });

  async function facts(over: Partial<Record<Member, () => Promise<unknown>>> = {}, start: { studentId: string | null; enabled: boolean } = { studentId: 'ilya', enabled: true }) {
    jest.useFakeTimers({ now: NOW });
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const queries = client;
    const asked: string[] = [];
    const member = Object.fromEntries(
      (Object.keys(answers) as Member[]).map((name) => [
        name,
        (id: string) => {
          asked.push(`${name} ${id}`);
          return over[name]?.() ?? Promise.resolve(answers[name]);
        },
      ]),
    );
    const zone = fixedOffsetZone(180);
    const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
      <QueryClientProvider client={queries}>
        <ApiProvider client={{ teacherStudents: member } as never}>
          <I18nProvider locale="ru" onChangeLocale={noop} zone={zone}>
            {children}
          </I18nProvider>
        </ApiProvider>
      </QueryClientProvider>
    );
    const view = await renderHook(({ studentId, enabled }: { studentId: string | null; enabled: boolean }) => useStudentNumberFacts(studentId, enabled), { wrapper, initialProps: start });
    const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
    return { view, wait, asked, now: () => view.result.current };
  }

  it('his mark, his lesson, his homework that is over, the deadline ahead, and the topic he works on', async () => {
    const { now, wait, asked } = await facts();
    expect(now().settled).toBe(false);
    await wait(10);
    expect(now().settled).toBe(true);
    expect(['n1', 'n2', 'n3', 'nobody'].map((id) => now().statusOf(id))).toEqual([null, 'RED', 'GREEN', undefined]);
    expect(now().noteOf('n1')).toBe('Уже в ДЗ до 13 нояб., просрочено');
    expect(now().noteOf('n2')).toBe('На занятии сегодня, ещё без отметки');
    expect(now().noteOf('n3')).toBeNull();
    // Given again with a deadline ahead: the card says that one, not the one that is over.
    expect([now().noteOf('n4'), now().inHomeworkUntil('n4')]).toEqual([null, at(48)]);
    expect(now().openingTopicId).toBe('now');
    expect(asked.sort()).toEqual(['getAssignBoard ilya', 'getStudentHomeworks ilya', 'getStudentOverview ilya', 'listStudentLessons ilya']);
  });

  // Round 8: a lesson prepared for tomorrow.
  it('a lesson ahead is named with its hour, and is no lesson the number has been on', async () => {
    const lessons = [{ startsAt: at(28), items: [{ homeworkNumberId: 'n1', result: null }, { homeworkNumberId: 'n2', result: null }] }, ...answers.listStudentLessons.lessons];
    const { now, wait } = await facts({ listStudentLessons: () => Promise.resolve({ lessons }), getStudentHomeworks: () => Promise.resolve({ assignments: [] }) });
    await wait(10);
    expect(['n1', 'n2', 'n3'].map((id) => now().noteOf(id))).toEqual(['На занятии завтра,\u00a016:00', 'На занятии сегодня, ещё без отметки', null]);
    expect(['n1', 'n2', 'n3'].map((id) => [now().isOnLesson(id), now().isOnLessonAhead(id)])).toEqual([[false, true], [true, false], [false, false]]);
  });

  it('a read that fails is silent, and one that does not come is not waited for longer than a second and a half', async () => {
    const failed = await facts({ getAssignBoard: () => Promise.reject(new Error('no')), listStudentLessons: () => Promise.reject(new Error('no')) });
    await failed.wait(10);
    expect(failed.now().settled).toBe(true);
    expect([failed.now().statusOf('n2'), failed.now().openingTopicId, failed.now().noteOf('n2'), failed.now().noteOf('n1')]).toEqual([undefined, null, null, 'Уже в ДЗ до 13 нояб., просрочено']);

    const slow = await facts({ getStudentOverview: () => new Promise(() => undefined) });
    await slow.wait(1_400);
    expect(slow.now().settled).toBe(false);
    await slow.wait(200);
    expect(slow.now().settled).toBe(true);
    // Without the overview: the first topic, as on the page «Выдать».
    expect(slow.now().openingTopicId).toBe('first');
    // Another student is waited for anew.
    await slow.view.rerender({ studentId: 'maria', enabled: true });
    expect(slow.now().settled).toBe(false);
  });

  it('what comes after the wait does not change the cards under the finger; the next opening has it', async () => {
    const later = (answer: unknown) => () => new Promise((done) => setTimeout(() => done(answer), 3_000));
    const slow = await facts({ getAssignBoard: later(board), listStudentLessons: later(answers.listStudentLessons) });
    await slow.wait(1_600);
    const atOnce = () => [slow.now().settled, slow.now().statusOf('n3'), slow.now().noteOf('n2'), slow.now().openingTopicId, slow.now().noteOf('n1')];
    const shown = [true, undefined, null, null, 'Уже в ДЗ до 13 нояб., просрочено'];
    expect(atOnce()).toEqual(shown);
    await slow.wait(3_000);
    expect(atOnce()).toEqual(shown);
    await slow.view.rerender({ studentId: 'ilya', enabled: false });
    await slow.view.rerender({ studentId: 'ilya', enabled: true });
    expect(atOnce()).toEqual([true, 'GREEN', 'На занятии сегодня, ещё без отметки', 'now', 'Уже в ДЗ до 13 нояб., просрочено']);
  });

  it('asks nothing while the sheet is closed or is for nobody', async () => {
    const nobody = await facts({}, { studentId: null, enabled: true });
    await nobody.wait(10);
    expect([nobody.asked, nobody.now().settled, nobody.now().statusOf('n2'), nobody.now().noteOf('n2')]).toEqual([[], true, undefined, null]);
    const closed = await facts({}, { studentId: 'ilya', enabled: false });
    await closed.wait(3_000);
    expect([closed.asked, closed.now().settled]).toEqual([[], false]);
  });
});

