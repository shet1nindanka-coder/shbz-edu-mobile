// What the pupils of the sixth walk of the test people stumbled over on a tablet and in English: a window that became narrow and took away
// what had been typed and unfolded, the theory behind two presses, the day under the month, words that can be read two ways
// (docs/qa/round-06.md). Driven through the UI against the in-process mock server.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, keyOf, root, tap, typeTestId, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const spoken = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const valueOf = (app: AppHandle, testID: string) => byTestId(app, testID)?.props.value;
const idsOf = (app: AppHandle, inside: string, pattern: RegExp): string[] =>
  all(byTestId(app, inside) as HostNode, (node) => pattern.test(String(node.props.testID)) && !isHidden(node)).map((node) => String(node.props.testID));

/** The one of the app that is on: every launch has its own modules. */
const native = () => require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports

type Size = readonly [width: number, height: number];
const ON_ITS_SIDE: Size = [1180, 820];
const HALF: Size = [586, 820];
const setWindow = ([width, height]: Size) => {
  const window = { width, height, scale: 2, fontScale: 1 };
  native().Dimensions.set({ window, screen: window });
};
const split = async (app: AppHandle, size: Size) => {
  await app.rntl.act(async () => setWindow(size));
  await app.settle();
};
const onTablet = () => setWindow(ON_ITS_SIDE);
const PHONE: Size = [402, 874];
afterEach(() => setWindow(PHONE));

/** What a screen reader is told from now on. VoiceOver is spoken to by one call, TalkBack by another; asked of the app that is on. */
function listen(): () => string[] {
  const { AccessibilityInfo } = native();
  const told: string[] = [];
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation((text) => void told.push(plain(text)));
  jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation((text) => void told.push(plain(text)));
  return () => told;
}

/** A button of a question: the last one of that name on the screen. */
async function answer(app: AppHandle, label: string): Promise<void> {
  await app.rntl.fireEvent.press(pressables(root(app)).filter((node) => keyOf(node) === `button:${label}` && !isHidden(node)).at(-1) as never);
}

async function scheduleOf(app: AppHandle) {
  const read = app.mock.studentStudy.getSchedule();
  await app.advance(1_500);
  return (await read).lessons;
}

describe('a tablet that is split in two (Мария, Даша, Илья)', () => {
  it('keeps the name, the passwords and the answer of «Имя и пароль», and the question of «Освободить память»', async () => {
    const app = await visit({ as: 'maria@example.com', url: '/settings', device: onTablet });
    await tap(app, '#settings-account');
    await typeTestId(app, 'settings-name', 'Маша');
    await typeTestId(app, 'settings-current-password', 'student123');
    await typeTestId(app, 'settings-new-password', 'zebra-orbit-77');
    await tap(app, '#settings-update-password');
    expect(textIn(app, 'settings-password-notice')).toBe('Нужен новый пароль ещё раз');
    for (const size of [HALF, ON_ITS_SIDE]) {
      await split(app, size);
      expect(hasTestId(app, 'settings-panel-account')).toBe(size === ON_ITS_SIDE);
      expect([valueOf(app, 'settings-name'), valueOf(app, 'settings-current-password'), valueOf(app, 'settings-new-password')]).toEqual(['Маша', 'student123', 'zebra-orbit-77']);
      expect(textIn(app, 'settings-password-notice')).toBe('Нужен новый пароль ещё раз');
    }
    await answer(app, 'Закрыть');
    await wait(app, 1_000, 'closed');
    await tap(app, '#settings-clear-cache');
    await split(app, HALF);
    expect(hasTestId(app, 'settings-clear-cache-confirm')).toBe(true);
    await answer(app, 'Освободить');
    await wait(app, 1_000, 'cleared');
    expect(hasTestId(app, 'settings-cache-cleared')).toBe(true);
    await split(app, ON_ITS_SIDE);
    expect(hasTestId(app, 'settings-cache-cleared')).toBe(true);
  });

  it('keeps the question «Отменить запись?», the unfolded lessons and the picked day of «Расписание»', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/student/deadlines', device: onTablet });
    const free = (await scheduleOf(app)).find((lesson) => lesson.signup === 'available' && lesson.status === 'PLANNED');
    if (!free) throw new Error('an open lesson is needed');
    await tap(app, '#schedule-day-over-toggle');
    const over = idsOf(app, 'schedule-day-panel', /^schedule-lesson-les_[a-z_\d]+$/);
    await app.open(`/student/deadlines?lesson=${free.id}`);
    await wait(app, 1_000, 'its window');
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 1_500, 'signed up');
    await tap(app, '#schedule-sheet-cancel');
    await wait(app, 500, 'the question');
    await split(app, HALF);
    expect(hasTestId(app, 'schedule-lists-panel')).toBe(false);
    expect(hasTestId(app, 'schedule-cancel-dialog')).toBe(true);
    await answer(app, 'Отменить запись');
    await wait(app, 2_500, 'cancelled');
    expect(textIn(app, 'schedule-sheet-note')).toBe('Запись отменена');
    await answer(app, 'Закрыть');
    await wait(app, 1_000, 'closed');
    // The day of that lesson was picked by the link; today again is folded again, and stays unfolded through the change of the window.
    await tap(app, '#calendar-today');
    await tap(app, '#schedule-day-over-toggle');
    await tap(app, '#schedule-past-toggle');
    await split(app, ON_ITS_SIDE);
    expect(idsOf(app, 'schedule-day-panel', /^schedule-lesson-les_[a-z_\d]+$/)).toEqual(over);
    expect(byTestId(app, 'schedule-past-toggle')?.props.accessibilityState).toMatchObject({ expanded: true });
  });

  it('keeps the numbers of a topic of «Мой прогресс»', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student', device: onTablet });
    const [topic] = idsOf(app, 'home-progress', /^home-progress-topic-/);
    await tap(app, `#${topic}`);
    expect(hasTestId(app, 'home-progress-sheet')).toBe(true);
    await split(app, HALF);
    expect(hasTestId(app, 'home-right-panel')).toBe(false);
    expect(hasTestId(app, 'home-progress-sheet')).toBe(true);
  });
});

describe('the theory on a tablet (Илья, Саша, Полина, Мария)', () => {
  it('one press on a topic shows its file; a narrow window goes on with it, and «‹ Теория» leads to the list', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/theory', device: onTablet });
    const topics = idsOf(app, 'theory-list', /^theory-card-/);
    const second = topics[2] as string;
    const title = textIn(app, second);
    expect(hasTestId(app, 'theory-file')).toBe(true);
    await tap(app, `#${second}`);
    expect(app.path()).toBe('/student/theory');
    expect(textIn(app, 'theory-file-title')).toBe(title);
    expect(spoken(app, 'theory-file-open')).toBe(`Открыть теорию по теме «${title}»`);
    await split(app, HALF);
    expect(hasTestId(app, 'theory-list')).toBe(false);
    expect(hasTestId(app, 'theory-file')).toBe(true);
    if (native().Platform.OS === 'android') {
      const { BackHandler } = native() as unknown as { BackHandler: { mockPressBack?: () => void } };
      await app.rntl.act(async () => BackHandler.mockPressBack?.());
      if (!BackHandler.mockPressBack) await tap(app, '#detail-app-bar-back');
    } else {
      await tap(app, '#detail-app-bar-back');
    }
    await app.settle();
    expect(hasTestId(app, 'theory-list')).toBe(true);
    // Back in the wide window: the same topic.
    await split(app, ON_ITS_SIDE);
    expect(textIn(app, 'theory-file-title')).toBe(title);
  });

  it('a phone opens the file at the first press, as before', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/theory' });
    const [first] = idsOf(app, 'theory-list', /^theory-card-/);
    await tap(app, `#${first}`);
    expect(app.path().split('?')[0]).not.toBe('/student/theory');
  });
});

describe('«Имя и пароль» (Тимур, Вера)', () => {
  it('says the first thing that is wrong and puts the cursor there; the name has a button of its own', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/settings' });
    const heard = listen();
    await tap(app, '#settings-account');
    expect(textIn(app, 'settings-save-name')).toBe('Сохранить имя');
    await tap(app, '#settings-save-name');
    expect(textIn(app, 'settings-name-saved')).toBe('Имя сохранено');
    expect(heard()).toContain('Имя сохранено');
    const change = jest.spyOn(app.runtime.api.shell, 'changePassword');
    await typeTestId(app, 'settings-new-password', 'vera2013');
    await typeTestId(app, 'settings-repeat-password', 'vera2013');
    const said = async () => {
      await tap(app, '#settings-update-password');
      return textIn(app, 'settings-password-notice');
    };
    expect(await said()).toBe('Нужен текущий пароль');
    await typeTestId(app, 'settings-current-password', 'student123');
    expect(hasTestId(app, 'settings-password-notice')).toBe(false);
    expect(await said()).toBe('В пароле есть имя или логин, нужен другой');
    await typeTestId(app, 'settings-new-password', 'zebra-orbit-77');
    expect(await said()).toContain('не совпада');
    await typeTestId(app, 'settings-repeat-password', '');
    expect(await said()).toBe('Нужен новый пароль ещё раз');
    expect(change).not.toHaveBeenCalled();
  });
});

describe('«Расписание» (Даша, Тимур, Софья, Саша, Полина)', () => {
  it('today begins with his own lesson; a line over the month leads to the lessons to sign up for', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/student/deadlines' });
    const lessons = await scheduleOf(app);
    const [first] = idsOf(app, 'schedule-day-panel', /^schedule-lesson-les_[a-z_\d]+$/);
    expect(lessons.find((lesson) => `schedule-lesson-${lesson.id}` === first)?.enrolled).toBe(true);
    // All there are, whatever day is picked; those of the picked day are in its panel, and the line of that day says how many (round 7).
    const { splitStudentSchedule } = require('@/screens/student/study/schedule-model') as typeof import('@/screens/student/study/schedule-model'); // eslint-disable-line @typescript-eslint/no-require-imports
    const today = idsOf(app, 'schedule-day-panel', /^schedule-lesson-les_[a-z_\d]+$/);
    const { open } = splitStudentSchedule(lessons);
    const listed = open.filter((lesson) => !today.includes(`schedule-lesson-${lesson.id}`));
    expect(textIn(app, 'schedule-to-sign-up')).toBe(`Можно записаться · ${open.length}`);
    expect(open.length).toBeGreaterThan(listed.length);
    expect(textIn(app, 'schedule-day-elsewhere-other')).toMatch(new RegExp(`под календарём${open.length - listed.length}$`));
    // Four rows of them until he asks for the rest (round 9); the button leads to them all.
    const inList = () => idsOf(app, 'schedule-list', /^schedule-lesson-les_[a-z_\d]+$/);
    const all = listed.map((lesson) => `schedule-lesson-${lesson.id}`);
    expect(inList()).not.toEqual(expect.arrayContaining(all));
    const heard = listen();
    await tap(app, '#schedule-to-sign-up');
    await wait(app, 100, 'the whole list');
    expect(heard()).toContain('Можно записаться');
    expect(inList()).toEqual(expect.arrayContaining(all));
  });

  it('a newcomer: the list is at the top, no line leads to it, and no card says a third time that there was no homework', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/deadlines' });
    expect(hasTestId(app, 'schedule-to-sign-up')).toBe(false);
    const free = (await scheduleOf(app)).find((lesson) => lesson.signup === 'available' && lesson.status === 'PLANNED');
    if (!free) throw new Error('an open lesson is needed');
    const signedUp = app.mock.studentStudy.signUpForLesson(free.id);
    await app.advance(1_500);
    await signedUp;
    await app.open('/student');
    await app.rntl.act(async () => void app.queryClient.invalidateQueries({ queryKey: ['studentStudy', 'getSchedule'] }));
    await wait(app, 1_500, 'the schedule');
    await app.open('/student/deadlines');
    expect(hasTestId(app, 'schedule-next-lesson')).toBe(true);
    expect(hasTestId(app, 'schedule-next-deadline-empty')).toBe(false);
    expect(hasTestId(app, 'schedule-to-sign-up')).toBe(true);
  });

  // Тимур, round 10: and the arrow of the month went from under the finger, for the room of the day was forgotten with its month.
  it('the month does not jump: a shorter day, and a month without one, leave the room of the highest card until «Сегодня»', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/deadlines' });
    const measure = async (height: number) => {
      const panel = byTestId(app, 'schedule-calendar-height') as HostNode;
      await app.rntl.fireEvent(panel as never, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 340, height } } });
    };
    const room = () => (byTestId(app, 'schedule-day-room')?.props.style as { height?: number } | undefined)?.height ?? 0;
    await measure(680);
    expect(room()).toBe(0);
    const other = idsOf(app, 'schedule-calendar', /^calendar-day-/).find((id) => byTestId(app, id)?.props.accessibilityState && !(byTestId(app, id)?.props.accessibilityState as { selected?: boolean }).selected) as string;
    await tap(app, `#${other}`);
    // Whatever this renderer has measured of the other day, the two are as high as the first one.
    expect(room()).toBeGreaterThan(200);
    await measure(500);
    expect(room()).toBe(180);
    // The day is not open under the next month: a card of its grid alone, and the page as long as it was.
    await tap(app, '#calendar-next');
    expect(room()).toBeGreaterThan(600);
    await measure(380);
    expect(room()).toBe(300);
    await tap(app, '#calendar-today');
    await measure(680);
    expect(room()).toBe(0);
  });

  it('a finished lesson with the PDF of its board says so in the row', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/student/deadlines' });
    const past = (await scheduleOf(app)).filter((lesson) => lesson.enrolled && lesson.status === 'FINISHED');
    const kept = past.find((lesson) => lesson.boardPdfUntil !== null);
    const none = past.find((lesson) => lesson.boardPdfUntil === null);
    if (!kept || !none) throw new Error('a lesson with a PDF and one without are needed');
    await tap(app, '#schedule-past-toggle');
    expect(hasTestId(app, `schedule-lesson-pdf-${kept.id}`)).toBe(true);
    expect(spoken(app, `schedule-lesson-${kept.id}`)).toContain('есть PDF доски');
    expect(hasTestId(app, `schedule-lesson-pdf-${none.id}`)).toBe(false);
    expect(spoken(app, `schedule-lesson-${none.id}`)).not.toContain('PDF');
  });

  it('the topics of a homework stand apart from the name the teacher has given it', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines' });
    const read = app.mock.studentStudy.getHomeworkDeadlines();
    await app.advance(1_500);
    const named = (await read).items.find((item) => item.title && item.deadlineAt && item.solvedCount < item.totalNumbers);
    if (!named?.deadlineAt) throw new Error('a named homework is needed');
    const day = new Date(named.deadlineAt);
    await app.open(`/student/deadlines?day=${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`);
    await wait(app, 1_000, 'its day');
    const row = byTestId(app, `schedule-deadline-${named.id}`) as HostNode;
    const topics = all(row, (node) => node.props.testID === 'schedule-homework-topics')[0];
    expect(plain(textOf(topics as HostNode))).toBe(named.topicTitle);
    expect(spoken(app, `schedule-deadline-${named.id}`)).toContain(`${named.title} · ${named.topicTitle}`);
  });
});

describe('the page of a number (Вера, Полина)', () => {
  it('leads to the theory of its topic, over the page', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/student/numbers/118' });
    expect(textIn(app, 'number-theory')).toBe('Теория: Линейные уравнения');
    await tap(app, '#number-theory');
    expect(app.path().split('?')[0]).not.toBe('/student/numbers/118');
    await app.rntl.act(async () => app.router.back());
    await app.settle();
    expect(app.path()).toBe('/student/numbers/118');
  });

  it('a tablet: the problem on the left, its places on the right', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/numbers/010206', device: onTablet });
    expect(idsOf(app, 'number-places', /^number-(homework|lesson|theory)$/)).toEqual(['number-lesson', 'number-theory']);
    expect(idsOf(app, 'number-card', /^number-(homework|lesson|theory|note-input)$/)).toEqual(['number-note-input']);
    await typeTestId(app, 'number-note-input', 'почему минус');
    await split(app, HALF);
    expect(hasTestId(app, 'number-places')).toBe(false);
    expect(idsOf(app, 'number-card', /^number-(homework|lesson|theory|note-input)$/)).toEqual(['number-lesson', 'number-theory', 'number-note-input']);
    expect(valueOf(app, 'number-note-input')).toBe('почему минус');
  });
});

describe('English (Кирилл, Вера, Тимур)', () => {
  it('to leave a lesson is not to cancel the question; which of two lessons will open is said', async () => {
    const app = await visit({ as: 'kirill@example.com', url: '/student/deadlines', locale: 'en' });
    const lessons = await scheduleOf(app);
    const own = lessons.find((lesson) => lesson.enrolled && lesson.status === 'ACTIVE');
    const theirs = lessons.find((lesson) => lesson.signup === 'request');
    const free = lessons.find((lesson) => lesson.signup === 'available' && lesson.capacity !== null && lesson.status === 'PLANNED');
    if (!own || !theirs || !free) throw new Error('his running lesson, one of others and a free one are needed');
    await app.open(`/student/deadlines?lesson=${theirs.id}`);
    await wait(app, 1_000, 'the window');
    expect(Date.parse(theirs.startsAt)).toBeLessThan(Date.parse(own.startsAt));
    expect(textIn(app, 'schedule-sheet-clash')).toMatch(/^You have another lesson at this time:[\s\S]+\nIf you are let in: until \d\d:\d\d the Lesson tab shows the one from \d\d:\d\d instead of yours\. What you have handed in stays\.$/);
    await answer(app, 'Close');
    await wait(app, 1_000, 'closed');
    await app.open(`/student/deadlines?lesson=${free.id}`);
    await wait(app, 1_000, 'the window');
    expect(textIn(app, 'schedule-sheet-signup')).toBe('Sign up for this lesson');
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 1_500, 'signed up');
    expect(textIn(app, 'schedule-sheet-cancel')).toBe('Leave this lesson');
    await tap(app, '#schedule-sheet-cancel');
    await wait(app, 500, 'the question');
    expect(textIn(app, 'schedule-cancel-dialog')).toMatch(/^Leave this lesson\?[\s\S]+StayLeave$/);
    await answer(app, 'Leave');
    await wait(app, 2_500, 'left');
    expect(textIn(app, 'schedule-sheet-note')).toBe('You are no longer signed up');
  });
});

describe('the bell, the scores, the profile, the sign-in', () => {
  it('the bell: «Прочитать все» stands in the title row, yesterday is a word', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/notifications', expectPath: null });
    const order = idsOf(app, 'notifications-sheet', /^notification(s-mark-all|-ntf)/);
    expect(order[0]).toBe('notifications-mark-all');
    expect(textIn(app, 'notifications-sheet')).toMatch(/вчера, \d\d:\d\d/);
  });

  it('the threshold stands over the table; the titles of «ЕГЭ» and «ОГЭ» have no line under them', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/info', device: onTablet, hints: false });
    expect(idsOf(app, 'exam-section-scale', /^exam-scale-(threshold|grid)$/)).toEqual(['exam-scale-threshold', 'exam-scale-grid']);
    expect(textIn(app, 'exam-scale-threshold')).toBe('Профильный уровеньПорог: 5 первичных → 27 тестовых, в рамке');
    const { scaleColumns } = require('@/screens/student/study/score-scale-grid') as typeof import('@/screens/student/study/score-scale-grid'); // eslint-disable-line @typescript-eslint/no-require-imports
    // The panel of an iPad on its side, an upright one, an iPhone, a small phone, the narrowest; a large OS font.
    expect([510, 330, 338, 311, 288].map((width) => scaleColumns(width, 1))).toEqual([4, 3, 3, 3, 2]);
    expect(scaleColumns(338, 1.3)).toBe(2);
  });

  it('a girl is «ученица»; «Освободить память» is a row', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/settings' });
    expect(textIn(app, 'settings-role')).toBe('ученица');
    expect(idsOf(app, 'settings-data', /^settings-/)).toEqual(['settings-data', 'settings-clear-cache']);
  });

  it('the sign-in keeps the place of the contact while it is being read, and closes it when there is none', async () => {
    let contact = '@shbz';
    const app = await visit({
      url: '/login',
      expectPath: null,
      noSettle: true,
      arrange: ({ runtime }) => {
        const read = runtime.api.shell.getMeta.bind(runtime.api.shell);
        jest.spyOn(runtime.api.shell, 'getMeta').mockImplementation(async () => {
          const meta = await read();
          await new Promise((done) => setTimeout(done, 5_000));
          return { ...meta, loginHelpContact: contact };
        });
      },
    });
    const room = () => all(root(app), (node) => node.props.testID === 'login-help-room').length;
    await app.advance(2_000);
    expect(room()).toBe(1);
    await wait(app, 6_000, 'the contact');
    expect(hasTestId(app, 'login-help-contact')).toBe(true);
    expect(room()).toBe(0);
    contact = '';
    await app.rntl.act(async () => void app.queryClient.resetQueries({ queryKey: ['shell', 'getMeta'] }));
    await wait(app, 6_000, 'no contact');
    expect(room()).toBe(0);
    expect(hasTestId(app, 'login-help-contact')).toBe(false);
  });
});
