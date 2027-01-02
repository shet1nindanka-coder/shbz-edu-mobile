// What the pupils and the teachers of the seventh walk of the test people stumbled over in the search of a number, on its page, on the
// overview, in «Расписание», «Теория» and «Баллы» (docs/qa/round-07.md). Driven through the UI against the in-process mock server.
import { afterEach, describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, tap, typeTestId, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, isHidden, textOf, type HostNode } from './support/tree';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const spoken = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const idsOf = (app: AppHandle, inside: string, pattern: RegExp): string[] =>
  all(byTestId(app, inside) as HostNode, (node) => pattern.test(String(node.props.testID)) && !isHidden(node)).map((node) => String(node.props.testID));

/** The one of the app that is on: every launch has its own modules. */
const native = () => require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports

const setWindow = (width: number, height: number) => {
  const window = { width, height, scale: 2, fontScale: 1 };
  native().Dimensions.set({ window, screen: window });
};
const onTablet = () => setWindow(1180, 820);
afterEach(() => setWindow(402, 874));

const back = async (app: AppHandle) => {
  await app.rntl.act(async () => app.router.back());
  await app.settle();
};

describe('the search of a number (Даша, Саша, Артём, Игорь)', () => {
  const rows = (app: AppHandle) => idsOf(app, 'number-search-screen', /^number-search-row-/).map((id) => id.replace('number-search-row-', ''));
  const type = async (app: AppHandle, digits: string) => {
    await typeTestId(app, 'number-search-input', digits);
    await wait(app, 1_200, `the answer to ${digits}`);
  };
  const enter = async (app: AppHandle, digits: string) => {
    await app.rntl.fireEvent(byTestId(app, 'number-search-input') as never, 'submitEditing', { nativeEvent: { text: digits } });
    await wait(app, 1_200, '«Найти»');
  };

  it('says that 210 is not there, and «Найти» opens nothing in its place; the typed one it opens', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/number-search' });
    expect(textIn(app, 'number-search-format')).toBe('Набери первые цифры, например 2');
    await type(app, '210');
    expect(textIn(app, 'number-search-none')).toBe('№ 210 нет. Похожие:');
    expect(rows(app)).toEqual(['021001', '021002', '021003']);
    await enter(app, '210');
    expect(app.path()).toBe('/number-search');
    // «21» goes on to 211: silent until «Найти» meets several of them.
    await type(app, '21');
    expect(hasTestId(app, 'number-search-none')).toBe(false);
    await enter(app, '21');
    expect(app.path()).toBe('/number-search');
    expect(textIn(app, 'number-search-none')).toBe('№ 21 нет. Похожие:');
    await type(app, '0204');
    expect(rows(app)).toEqual(['204']);
    await type(app, '10204');
    await enter(app, '10204');
    expect(app.path()).toBe('/student/numbers/010204');
  });

  it('a student sees his own mark of a number; the level stands with its topic', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student' });
    await tap(app, '#app-bar-search');
    await type(app, '21');
    expect(spoken(app, 'number-search-row-218')).toBe('№ 218, Квадратные функции, не решено');
    expect(hasTestId(app, 'number-search-mark-218')).toBe(true);
    expect(spoken(app, 'number-search-row-021001')).toMatch(/^№ 021001, Показательные уравнения, уровень 1/);
    expect(textIn(app, 'number-search-row-021001')).toBe('№ 021001Показательные уравнения · уровень 1');
  });

  it('a teacher finds a number by the last digits, as the tile of a large topic shows it', async () => {
    const app = await visit({ as: 'teacher2@example.com', url: '/number-search' });
    expect(hasTestId(app, 'number-search-format')).toBe(false);
    await type(app, '207');
    expect(rows(app)).toEqual(['207', '010207']);
    expect(hasTestId(app, 'number-search-none')).toBe(false);
    await type(app, '15');
    expect(rows(app)).toContain('215');
    expect(all(byTestId(app, 'number-search-screen') as HostNode, (node) => /^number-search-mark-/.test(String(node.props.testID)))).toEqual([]);
  });

  it('goes on from the page it has opened: the digits and their rows are there, and «Назад» leads to where it began', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student' });
    await tap(app, '#app-bar-search');
    await type(app, '21');
    await tap(app, '#number-search-row-218');
    expect(app.path()).toBe('/student/numbers/218');
    await tap(app, '#detail-app-bar-search');
    await wait(app, 1_200, 'the rows');
    expect(byTestId(app, 'number-search-input')?.props.value).toBe('21');
    expect(byTestId(app, 'number-search-input')?.props.selectTextOnFocus).toBe(true);
    expect(rows(app).slice(0, 3)).toEqual(['211', '215', '218']);
    await tap(app, '#number-search-row-215');
    expect(app.path()).toBe('/student/numbers/215');
    await back(app);
    expect(app.path()).toBe('/student');
    // Anywhere else it is a new search.
    await tap(app, '#app-bar-search');
    expect(byTestId(app, 'number-search-input')?.props.value).toBe('');
  });

  it('a tablet has it among its round buttons, and it goes on from there as well', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/number-search', device: onTablet });
    await type(app, '218');
    await enter(app, '218');
    expect(app.path()).toBe('/student/numbers/218');
    expect(hasTestId(app, 'detail-app-bar-search')).toBe(false);
    await tap(app, '#app-bar-search');
    expect(byTestId(app, 'number-search-input')?.props.value).toBe('218');
  });
});

describe('the page of a number (Полина, Артём, Мария, Кирилл, Тимур, Саша)', () => {
  it('a yellow one whose outcome is said under the statement says it once; its card is called by the mark', async () => {
    const app = await visit({ as: 'maria@example.com', url: '/student/numbers/302' });
    expect(textIn(app, 'check-result-302')).toMatch(/^Автопроверка: верно, но не с первого раза/);
    expect(hasTestId(app, 'number-card-status')).toBe(false);
    expect(hasTestId(app, 'number-card-mistakes')).toBe(false);
    expect(spoken(app, 'number-card')).toBe('№ 302, с ошибками');
  });

  it('a red one says it once too, as on its card in the homework (Даша)', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/student/numbers/113' });
    expect(textIn(app, 'check-result-113')).toMatch(/^Автопроверка: перерешай/);
    expect(hasTestId(app, 'number-card-status')).toBe(false);
    expect(spoken(app, 'number-card')).toBe('№ 113, не решено');
  });

  it('says where a mark has come from that no photo of this homework has set', async () => {
    const app = await visit({ as: 'kirill@example.com', url: '/student/numbers/207' });
    expect(textIn(app, 'number-card-status')).toBe('не решено');
    expect(textIn(app, 'number-card-hint')).toBe('Отметка — с прошлой работы');
    // With a photo attached the teacher may have set it by that photo, whether a check has had it or not.
    const attached = await visit({
      as: 'kirill@example.com',
      url: '/student/numbers/207',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const [file] = store.homeworkPhotos.all();
        const id = store.homeworks.by('studentId', 'usr_kirill').find((row) => store.homeworkNumbers.by('assignmentId', row.id).some((entry) => store.numbers.get(entry.homeworkNumberId)?.number === '207'))!.id;
        store.homeworkPhotos.insert({ ...file!, id: 'hwp_test', assignmentId: id, createdAt: new Date(Date.now() - 60_000).toISOString() });
      },
    });
    expect(textIn(attached, 'number-card-hint')).toBe('Отметка — с прошлой работы или от учителя');
  });

  it('the row of the theory has its place before the library is read: the field under it went down from under the finger (Саша)', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student' });
    await app.rntl.act(async () => void app.queryClient.removeQueries({ queryKey: ['studentStudy', 'getTheoryLibrary'] }));
    await app.rntl.act(async () => app.router.navigate('/student/numbers/218' as never));
    const places: string[] = [];
    for (let step = 0; step < 120; step++) {
      await app.advance(20);
      if (!hasTestId(app, 'number-card')) continue;
      const place = hasTestId(app, 'number-theory') ? 'theory' : hasTestId(app, 'number-theory-reading') ? 'its place' : 'nothing';
      if (place !== places.at(-1)) places.push(place);
    }
    expect(places.at(-1)).toBe('theory');
    expect(places).not.toContain('nothing');
  });

  it('names the homework by all its topics, as «дз» does', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/numbers/226' });
    expect(textIn(app, 'number-homework')).toMatch(/^Задан в ДЗ \d · Квадратные функции, Производная и исследование функций/);
  });

  it('a topic without theory says so, in the card when nothing else would stand beside it', async () => {
    for (const device of [undefined, onTablet]) {
      const app = await visit({ as: 'sasha@example.com', url: '/student/numbers/022001', device });
      expect(textOf(all(byTestId(app, 'number-card') as HostNode, (node) => node.props.testID === 'number-no-theory')[0] as HostNode)).toBe('Теории по этой теме пока нет');
      expect(hasTestId(app, 'number-places')).toBe(false);
    }
  });

  it('keeps the place of an answer while the lesson is not read: a red number stood with nothing under it (Софья, Илья)', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/student/numbers/127' });
    const said = () => [hasTestId(app, 'number-check-reading'), hasTestId(app, 'number-nowhere') ? textIn(app, 'number-nowhere') : null];
    expect(said()).toEqual([false, 'Сейчас не задан: отметка с занятия или от учителя']);
    // As after a restart: the lesson is asked for the first time.
    await app.rntl.act(async () => void app.queryClient.resetQueries({ queryKey: ['studentWork', 'getLiveLesson'] }));
    await app.advance(20);
    expect(textIn(app, 'number-card-status')).toBe('не решено');
    expect(said()).toEqual([true, null]);
    await wait(app, 1_500, 'the lesson');
    expect(said()).toEqual([false, 'Сейчас не задан: отметка с занятия или от учителя']);
  });

  it('while its solution of the lesson is checked the mark is the one it had; the new one comes with the outcome', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/student/numbers/010213' });
    const change = async (key: readonly string[], patch: (data: never) => unknown) => {
      await app.rntl.act(async () => void app.queryClient.setQueryData(key, patch));
      await app.advance(50);
    };
    const submission = { id: 'sub', itemId: 'li', verdict: null, comment: null, errorCode: null, submittedAt: new Date().toISOString(), checkedAt: null, checkSkipped: false };
    const item = (patch: object) =>
      change(['studentWork', 'getLiveLesson'], (data: { active: { items: { number: string }[] } }) => ({
        ...data,
        active: { ...data.active, items: data.active.items.map((entry) => (entry.number === '010213' ? { ...entry, ...patch } : entry)) },
      }));
    const said = () => [hasTestId(app, 'number-card-status') ? textIn(app, 'number-card-status') : null, hasTestId(app, 'number-lesson-word') ? textIn(app, 'number-lesson-word') : null];
    await item({ submission: { ...submission, status: 'CHECKING' } });
    expect(said()).toEqual([null, 'Проверяется…']);
    // The server writes the mark first, and the phone hears of it before it asks the lesson again.
    await change(['studentStudy', 'getNumberDetail', '010213'], (data: { number: object }) => ({ ...data, number: { ...data.number, status: 'GREEN' } }));
    expect(said()).toEqual([null, 'Проверяется…']);
    await item({ result: 'SOLVED', submission: { ...submission, status: 'DONE', verdict: 'CORRECT' } });
    // Said once (round 10): the mark of a green one goes as the other two do.
    expect(said()).toEqual([null, 'Принято']);
    expect(spoken(app, 'number-card')).toBe('№ 010213, решено');
  });
});

describe('the overview (nine of ten)', () => {
  it('the fractions have their word, and the window of a topic says what they count and which numbers nobody has given', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/student' });
    // … and the sum of them (102 · 7.16).
    const fractions = idsOf(app, 'home-progress', /^home-progress-topic-/).map((id) => Number(/(\d+)\/\d+$/.exec(textIn(app, id))?.[1]));
    expect(textIn(app, 'home-progress-column')).toBe(`засчитано ${fractions.reduce((sum, done) => sum + done, 0)}`);
    const [topic] = idsOf(app, 'home-progress', /^home-progress-topic-/);
    const [, done, total] = /(\d+)\/(\d+)$/.exec(textIn(app, topic as string)) ?? [];
    expect(spoken(app, topic as string)).toContain(`Засчитано ${done} из ${total}`);
    await tap(app, `#${topic}`);
    await wait(app, 1_500, 'the lesson');
    expect(textIn(app, 'home-progress-sheet-note')).toBe(`Засчитано ${done} из ${total}`);
    const groups = idsOf(app, 'home-progress-sheet', /^home-progress-sheet-group-/);
    expect(groups.at(-1)).toBe('home-progress-sheet-group-apart');
    expect(textIn(app, 'home-progress-sheet-group-apart')).toMatch(/^Сейчас не заданы · \d/);
  });

  it('«обзор» in the dock opens the overview, not the window of the topic a number was opened from; «Назад» does', async () => {
    const app = await visit({ as: 'kirill@example.com', url: '/student' });
    const [topic] = idsOf(app, 'home-progress', /^home-progress-topic-/);
    const openNumber = async () => {
      await tap(app, `#${topic}`);
      const [number] = idsOf(app, 'home-progress-sheet', /^home-progress-sheet-\d+$/);
      await tap(app, `#${number}`);
      expect(app.path()).toMatch(/^\/student\/numbers\//);
    };
    await openNumber();
    await tap(app, '#dock-overview');
    expect(app.path()).toBe('/student');
    expect(hasTestId(app, 'home-progress-sheet')).toBe(false);
    await openNumber();
    await back(app);
    expect(app.path()).toBe('/student');
    expect(hasTestId(app, 'home-progress-sheet')).toBe(true);
  });

  it('the week: a figure over every active bar, no zero, and with nothing to hand in no word of homework', async () => {
    const app = await visit({ as: 'maria@example.com', url: '/student' });
    const figures = () => idsOf(app, 'home-streak', /^streak-day-count-/).map((id) => Number(textIn(app, id)));
    const streak = { currentStreak: 0, bestStreak: 4, solvedToday: 0, solvedThisWeek: 1, mistakesThisWeek: 1, activeDaysThisWeek: 1 };
    const days = ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16'];
    const put = async (patch: Partial<typeof streak>, counts: readonly number[]) => {
      await app.rntl.act(async () => {
        app.queryClient.setQueryData(['shell', 'getStreak'], { streak: { ...streak, ...patch, dailyActivity: days.map((date, index) => ({ date, dayLabel: 'x', count: counts[index] ?? 0 })) } });
      });
      await app.settle();
    };
    // One yellow number, two days ago, and nothing else in the week.
    await put({}, [0, 0, 0, 0, 1]);
    expect(figures()).toEqual([1]);
    expect(hasTestId(app, 'streak-solved-week')).toBe(false);
    expect(textIn(app, 'streak-week-figures')).toBe('1с ошибками');
    expect(spoken(app, 'streak-week-title')).toBe('За 7 дней: 1 с ошибками');
    expect(all(byTestId(app, 'home-streak') as HostNode, (node) => node.props.testID === 'streak-flame-out')).toHaveLength(1);
    // Мария has done every homework.
    expect(textIn(app, 'streak-today-action')).toBe('Реши номер на занятии — огонёк загорится');
    await put({ currentStreak: 2, solvedToday: 3, solvedThisWeek: 7, mistakesThisWeek: 2 }, [0, 1, 0, 0, 2, 1, 3]);
    expect(figures()).toEqual([1, 2, 1, 3]);
    expect(hasTestId(app, 'streak-chip')).toBe(true);
    const goal = byTestId(app, 'streak-goal') as HostNode;
    expect(plain(textOf(goal))).toBe('Цель — 10 дней подряд');
    expect(plain(String(goal.props.accessibilityLabel))).toMatch(/^Сегодня сделано 3 номера/);
  });
});

describe('«Расписание», «Теория» and «Баллы» (Вера, Полина, Даша, Тимур)', () => {
  const lessonsOf = async (app: AppHandle) => {
    const read = app.mock.studentStudy.getSchedule();
    await app.advance(1_500);
    return (await read).lessons;
  };

  it('the window of a lesson the teacher has set has the theory of its topic, which opens over the page', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/student' });
    await tap(app, '#schedule-next-lesson-card');
    const [theory] = idsOf(app, 'schedule-lesson-sheet', /^schedule-sheet-theory-/);
    expect(textIn(app, theory as string)).toBe('Теория: Линейные уравнения');
    await tap(app, `#${theory}`);
    await wait(app, 1_000, 'the file');
    expect(app.path()).toMatch(/^\/file-viewer\?/);
    await back(app);
    expect(app.path()).toBe('/student');
  });

  it('a lesson of others that is over says that he was not on its list', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/student/deadlines' });
    const over = (await lessonsOf(app)).find((lesson) => lesson.status === 'FINISHED' && !lesson.enrolled);
    if (!over) throw new Error('a finished lesson of others is needed');
    await app.open(`/student/deadlines?lesson=${over.id}`);
    await wait(app, 1_000, 'its window');
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Прошло · тебя в списке не было');
  });

  it('«PDF доски» says until when it is kept', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/deadlines' });
    const kept = (await lessonsOf(app)).find((lesson) => lesson.enrolled && lesson.boardPdfUntil !== null);
    if (!kept) throw new Error('a lesson with a PDF is needed');
    await app.open(`/student/deadlines?lesson=${kept.id}`);
    await wait(app, 1_000, 'its window');
    expect(textIn(app, 'schedule-sheet-board-pdf')).toMatch(/^PDF доски · до \d+ [а-я]+$/);
  });

  // The owner, 02.01.2027 (102 · 1.9): they stood for one row «Сегодня — слева», and five people took the lessons for missing.
  it('on a tablet the list beside the month has the lessons of the picked day, too, also of one with nothing of his own ahead (Саша)', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student/deadlines', device: onTablet, arrange: ({ mock }) => void mock.backend.store.participants.deleteWhere((row) => row.studentId === 'usr_sasha') });
    // Between the two stands how a sign-up goes, with the hints on (the sync of 27.12.2026).
    expect(textIn(app, 'schedule-lists-panel')).toMatch(/Можно записаться\s*Записаться можно до начала\.[^.]+\.\s*Сегодня\s*\d\d:\d\d/);
    expect(textIn(app, 'schedule-lists-panel')).not.toContain('слева');
  });

  it('«Открыть расписание» of a newcomer shows today, whatever day was picked in the calendar before', async () => {
    const app = await visit({
      as: 'vera.g@example.com',
      url: '/student/deadlines',
      arrange: ({ mock }) => {
        // The button is there while neither a lesson of hers nor an open one is ahead (round 8).
        const { store } = mock.backend;
        store.participants.deleteWhere((row) => row.studentId === 'usr_vera');
        store.lessons.deleteWhere((row) => row.isOpen && Date.parse(row.startsAt ?? '') + row.durationMinutes * 60_000 > Date.now());
      },
    });
    const picked = () => idsOf(app, 'schedule-calendar', /^calendar-day-/).filter((id) => (byTestId(app, id)?.props.accessibilityState as { selected?: boolean } | undefined)?.selected);
    const [today] = picked();
    const other = idsOf(app, 'schedule-calendar', /^calendar-day-/).find((id) => id > (today as string)) as string;
    await tap(app, `#${other}`);
    expect(picked()).toEqual([other]);
    await tap(app, '#dock-overview');
    // By the dock the picked day stays.
    await tap(app, '#dock-deadlines');
    expect(picked()).toEqual([other]);
    await tap(app, '#dock-overview');
    await tap(app, '#home-starter-schedule');
    await wait(app, 1_000, 'the link');
    expect(picked()).toEqual([today]);
  });

  it('«Теория» names the topic of his nearest lesson, and its rows have the chevron of the others', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/student/theory' });
    const rows = idsOf(app, 'theory-list', /^theory-card-/);
    expect(textIn(app, rows[0] as string)).toMatch(/^Линейные уравнения\s*к занятию: (сегодня|завтра|[а-я]{2}, \d+ [а-я]+)$/);
    expect(spoken(app, rows[0] as string)).toMatch(/^Открыть теорию по теме «Линейные уравнения»\. к занятию: /);
    expect(textIn(app, rows[1] as string)).not.toContain('к занятию');
  });

  it('«Баллы» open on the exam that was looked at last; a link says which one it wants', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/student/info' });
    expect(hasTestId(app, 'exam-panel-ege')).toBe(true);
    await tap(app, '#exam-switch-oge');
    expect(hasTestId(app, 'exam-panel-oge')).toBe(true);
    expect(textIn(app, 'exam-grade-3')).toContain('за геометрию\n(№ 15–19, 23–25)');
    await app.open('/student');
    await app.open('/student/info');
    expect(hasTestId(app, 'exam-panel-oge')).toBe(true);
    await tap(app, '#exam-switch-ege');
    expect(hasTestId(app, 'exam-panel-ege')).toBe(true);
    await app.open('/student/info?exam=oge');
    expect(hasTestId(app, 'exam-panel-oge')).toBe(true);
  });
});
