// What the two teachers and the developer lost when the connection went, and what they did not find, on the fifth walk of the test
// people (docs/qa/round-05.md): a homework that was begun, marks, a note, a call, a broadcast, the texts of a topic. Driven through
// the UI on the mock server. It is Monday, 16 November 2026, noon in Moscow.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import { setAppState } from './support/fakes';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const DEV = 'dev@example.com';
const ILYA = '/teacher/students/usr_ilya';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const valueOf = (app: AppHandle, id: string): string => String(byTestId(app, id)?.props.value ?? '');
const stateOf = (app: AppHandle, id: string) => (byTestId(app, id)?.props.accessibilityState ?? {}) as { selected?: boolean; checked?: boolean; disabled?: boolean };
const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(rootOf(app), (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));
/** The tab of the student card that begins with `word`. */
const tabOf = (app: AppHandle, word: string): HostNode =>
  all(byTestId(app, 'student-card-segments')!, (node) => node.props.accessibilityRole === 'tab' && textOf(node).startsWith(word))[0]!;

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

async function setOffline(app: AppHandle, offline: boolean): Promise<void> {
  const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network');
  await app.rntl.act(async () => setSimulatedOffline(offline));
  await app.settle();
}

/** The next calls of this method are answered by nobody. */
function unheard(app: AppHandle, method: string, times = 1): void {
  app.mock.controls.set('forceNextError', { method, error: 'network', times } as never);
}

/** The server does it, and only its answer is lost. */
function answerLost<K extends string>(member: Record<K, unknown>, method: K): void {
  const { ApiError } = require('@/api') as typeof import('@/api');
  const real = (member[method] as (...args: unknown[]) => Promise<unknown>).bind(member);
  const spy = jest.spyOn(member as Record<string, (...args: unknown[]) => Promise<unknown>>, method);
  spy.mockImplementationOnce(async (...args) => {
    await real(...args);
    throw ApiError.network('Нет связи.');
  });
}

const onTablet: NonNullable<LaunchOptions['arrange']> = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const window = { width: 1024, height: 1366, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

/** What the phone says aloud: iOS by one call, Android by another. */
function announcements() {
  const { AccessibilityInfo } = require('react-native') as typeof import('react-native');
  const spies = [
    jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => undefined),
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined),
  ];
  return () => spies.flatMap((spy) => spy.mock.calls.map((call) => plain(String(call[0]))));
}

afterEach(() => {
  jest.restoreAllMocks();
  setAppState('active');
});

describe('a homework that was begun', () => {
  /** Two numbers that can be given, and a title. */
  const begin = async (app: AppHandle): Promise<void> => {
    // Most of this topic he is solving already: they stand under their fold (round 9).
    await tap(app, '#assign-given-toggle');
    await app.settle();
    const shown = idsOf(app, /^assign-number-\d+$/).filter((id) => !stateOf(app, id).disabled).slice(0, 2);
    for (const id of shown) await tap(app, `#${id}`);
    await tap(app, '#assign-title-open');
    await slide(app);
    await fill(app, '#assign-title-input', 'Логарифмы к среде');
    await tap(app, '#assign-title-done');
    await slide(app);
  };

  it('waits behind another tab, and the tab counts it', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/assign` });
    await begin(app);
    expect(plain(textOf(tabOf(app, 'Выдать')))).toBe('Выдать · 2');
    expect(plain(String(tabOf(app, 'Выдать').props.accessibilityLabel))).toBe('Выдать ДЗ, выбрано: 2');

    await app.open(`${ILYA}/review`);
    expect(plain(textOf(tabOf(app, 'Выдать')))).toBe('Выдать · 2');
    await app.open(`${ILYA}/assign`);
    expect(labelOf(app, 'assign-submit')).toBe('Поставить срок. Выбрано: 2');
    expect(labelOf(app, 'assign-title-open')).toBe('Название ДЗ: Логарифмы к среде');

    // «Снять выбор» is about the numbers; the title is still a homework that was begun.
    await tap(app, '#assign-clear');
    expect(plain(textOf(tabOf(app, 'Выдать')))).toBe('Выдать');
    expect(labelOf(app, 'assign-title-open')).toBe('Название ДЗ: Логарифмы к среде');
  });

  it('refused, it stays as it was and says what has not happened; issued, it is gone', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/assign` });
    await begin(app);
    await tap(app, '#assign-deadline');
    await tap(app, 'button:Сегодня');
    await tap(app, 'button:Готово');
    await slide(app);
    unheard(app, 'teacherStudents.issueHomework');
    await tap(app, '#assign-submit');
    await app.settle();
    expect(textAt(app, 'assign-notice')).toBe('Не удалось выдать ДЗ.');
    expect(plain(textOf(tabOf(app, 'Выдать')))).toBe('Выдать · 2');
    await tap(app, '#assign-submit');
    await app.settle();
    expect(textAt(app, 'assign-notice')).toMatch(/^ДЗ «Логарифмы к среде» выдано: 2 номера/);
    expect(plain(textOf(tabOf(app, 'Выдать')))).toBe('Выдать');
    await app.open(`${ILYA}/review`);
    await app.open(`${ILYA}/assign`);
    expect(labelOf(app, 'assign-title-open')).toBe('Название ДЗ');
  });
});

describe('a mark that did not get through', () => {
  const NUMBER = 'num_211';
  const HOMEWORK = 'hw_ilya_uncertain';
  const refuse = async (app: AppHandle) => {
    await tap(app, `#review-assignment-toggle-${HOMEWORK}`);
    await slide(app);
    unheard(app, 'teacherStudents.setNumberStatus');
    await tap(app, `#review-number-status-${NUMBER}-RED`);
    await app.settle();
  };

  it('is said beside the number, on the card and at the bottom of the page, also after a return, and one press saves it', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review` });
    const spoken = announcements();
    await refuse(app);
    expect(textAt(app, `review-number-open-${NUMBER}`)).toBe('211отметка не сохранилась');
    expect(labelOf(app, `review-number-open-${NUMBER}`)).toMatch(/^№ 211\. отметка не сохранилась\. не отмечено/);
    expect(hasTestId(app, `review-number-row-error-${NUMBER}`)).toBe(false);
    expect(textAt(app, `review-lost-${HOMEWORK}`)).toBe('не сохранилось: 1');
    expect(textAt(app, 'review-lost-marks')).toMatch(/^Отметка не сохранилась: № 211/);
    expect(spoken().filter((text) => text.startsWith('Отметка не сохранилась'))).toHaveLength(1);

    // The page is left, and the word is not gone with it.
    await app.open('/teacher/students');
    await app.open(`${ILYA}/review`);
    expect(textAt(app, `review-lost-${HOMEWORK}`)).toBe('не сохранилось: 1');
    await tap(app, '#review-lost-marks-undo');
    await app.settle();
    expect(hasTestId(app, 'review-lost-marks')).toBe(false);
    expect(hasTestId(app, `review-lost-${HOMEWORK}`)).toBe(false);
    const { store } = app.mock.backend;
    expect(store.statuses.all().find((row) => row.studentId === 'usr_ilya' && row.homeworkNumberId === NUMBER)?.status).toBe('RED');
  });

  it('is said over the marks in the window of the number, where the card at the bottom waits', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review` });
    await refuse(app);
    await tap(app, `#review-number-open-${NUMBER}`);
    await slide(app);
    expect(hasTestId(app, 'review-lost-marks')).toBe(false);
    expect(plain(visibleText(app))).toContain('Отметка не сохранилась');
    // «Повторить» beside it, as on a lesson; a press on a mark is as good.
    await tap(app, '#review-number-footer-retry');
    await app.settle();
    expect(plain(visibleText(app))).not.toContain('Отметка не сохранилась');
    expect(stateOf(app, `review-number-sheet-status-${NUMBER}-RED`).checked).toBe(true);
  });

  // The check of round 5: «Повторить» on the card at the bottom told the server of photos that had come since, and nobody had opened.
  it('«Повторить» says what the teacher had seen when he pressed the mark, not what has come since', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review` });
    await refuse(app);
    const key = ['teacherStudents', 'getStudentHomeworks', 'usr_ilya'];
    type Page = { assignments: { id: string; photoGallery: { newestAt: string | null } }[] };
    const seenAt = app.queryClient.getQueryData<Page>(key)!.assignments.find(({ id }) => id === HOMEWORK)!.photoGallery.newestAt;
    const later = new Date(Date.now() + 60_000).toISOString();
    await app.rntl.act(async () => {
      app.queryClient.setQueryData<Page>(key, (page) => ({
        ...page!,
        assignments: page!.assignments.map((assignment) => (assignment.id === HOMEWORK ? { ...assignment, photoGallery: { ...assignment.photoGallery, newestAt: later } } : assignment)),
      }));
    });
    const save = jest.spyOn(app.runtime.api.teacherStudents, 'setNumberStatus');
    await tap(app, '#review-lost-marks-undo');
    await app.settle();
    expect(save).toHaveBeenCalledWith('usr_ilya', NUMBER, 'RED', { assignmentId: HOMEWORK, photosSeenAt: seenAt });
  });

  it('goes by itself when the server had it and only the answer was lost', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review` });
    await tap(app, `#review-assignment-toggle-${HOMEWORK}`);
    await slide(app);
    answerLost(app.runtime.api.teacherStudents as never, 'setNumberStatus');
    await tap(app, `#review-number-status-${NUMBER}-RED`);
    await slide(app);
    expect(hasTestId(app, 'review-lost-marks')).toBe(false);
    expect(stateOf(app, `review-number-status-${NUMBER}-RED`).checked).toBe(true);
  });

  it('on a lesson of the card it is said beside the number too', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/lessons` });
    await tap(app, '#student-lessons-past');
    await tap(app, '#student-lesson-toggle-les_d2');
    const item = idsOf(app, /^lesson-item-li_/)[0]!.replace('lesson-item-', '');
    unheard(app, 'planner.setItemResult');
    const lit = (['SOLVED', 'PARTIAL', 'NOT_SOLVED'] as const).find((value) => !stateOf(app, `lesson-item-result-${item}-${value}`).checked)!;
    await tap(app, `#lesson-item-result-${item}-${lit}`);
    await app.settle();
    expect(textAt(app, `lesson-item-lost-${item}`)).toBe('отметка не сохранилась');
    expect(hasTestId(app, 'student-lesson-error-les_d2')).toBe(false);
  });
});

describe('the note about a student', () => {
  const FIELD = 'about-profile-note';
  const noteOf = (app: AppHandle) => app.mock.backend.store.profiles.all().find((row) => row.userId === 'usr_ilya')?.aiNote;

  it('is saved while it is being typed, and what has become of it stands beside its name', async () => {
    const app = await visit({ as: ANNA, url: ILYA });
    const spoken = announcements();
    expect(hasTestId(app, 'about-profile-status')).toBe(false);
    await fill(app, `#${FIELD}`, 'Спросить про ОДЗ');
    await app.advance(700);
    await app.settle();
    // The field has never lost the focus.
    expect(noteOf(app)).toBe('Спросить про ОДЗ');
    expect(textAt(app, 'about-profile-status')).toBe('Сохранено');
    expect(spoken()).toContain('Заметка: Сохранено');
    expect(hasTestId(app, 'about-profile-speed-state')).toBe(false);
  });

  // The check of round 5: the field was the same as the old saved text again, so the draft on its way was written over it, or nothing was sent
  // because «nothing had changed».
  it.each([
    ['before the pause is over', 300],
    ['after the pause, with the draft still on its way', 700],
  ])('what was typed and erased again stays erased: %s', async (_name, pause) => {
    const app = await visit({ as: ANNA, url: ILYA });
    const before = valueOf(app, FIELD);
    const { teacherStudents } = app.runtime.api;
    const save = teacherStudents.setStudentAiProfile.bind(teacherStudents);
    const answers: (() => void)[] = [];
    jest.spyOn(teacherStudents, 'setStudentAiProfile').mockImplementation(async (...args) => {
      const saved = await save(...args);
      await new Promise<void>((resolve) => answers.push(resolve));
      return saved;
    });
    const answer = () => app.rntl.act(async () => answers.splice(0).forEach((resolve) => resolve()));
    await fill(app, `#${FIELD}`, 'Торопится');
    await app.advance(700);
    await fill(app, `#${FIELD}`, before);
    await app.advance(pause);
    await answer();
    await app.advance(1_500);
    await answer();
    await app.settle();
    expect(valueOf(app, FIELD)).toBe(before);
    expect(noteOf(app) ?? '').toBe(before);
    expect(textAt(app, 'about-profile-status')).toBe('Сохранено');
  });

  it('goes with the app into the background, and without a connection waits and is sent later', async () => {
    const app = await visit({ as: ANNA, url: ILYA });
    await fill(app, `#${FIELD}`, 'Перед каникулами — параметры');
    await app.rntl.act(async () => setAppState('background'));
    await app.settle();
    expect(noteOf(app)).toBe('Перед каникулами — параметры');
    await app.rntl.act(async () => setAppState('active'));

    await setOffline(app, true);
    await fill(app, `#${FIELD}`, 'Набрано без связи');
    await app.advance(700);
    await app.settle();
    expect(textAt(app, 'about-profile-status')).toBe('Сохраним при подключении');
    await app.open('/teacher/students');
    await setOffline(app, false);
    await app.advance(5_000);
    await app.settle();
    expect(noteOf(app)).toBe('Набрано без связи');
    await app.open(ILYA);
    expect(valueOf(app, FIELD)).toBe('Набрано без связи');
    expect(textAt(app, 'about-profile-status')).toBe('Сохранено');
  });
});

describe('a call to the parents', () => {
  const callsOf = (app: AppHandle, studentId: string) => app.mock.backend.store.parentCalls.all().filter((row) => row.studentId === studentId);
  const open = async (app: AppHandle, studentId: string) => {
    await tap(app, `#call-record-${studentId}`);
    await slide(app);
  };
  const close = async (app: AppHandle) => {
    const cross = all(byTestId(app, 'call-record-sheet')!, (node) => node.props.accessibilityLabel === 'Закрыть' && node.props.accessibilityRole === 'button').at(-1)!;
    await app.rntl.act(async () => (cross.props.onPress as (() => void) | undefined)?.() ?? app.rntl.fireEvent.press(cross as never));
    await slide(app);
  };

  it('typed and not saved it waits for the same student, and his row says so', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls' });
    const before = callsOf(app, 'usr_maria').length;
    await open(app, 'usr_maria');
    await fill(app, '#call-record-comment', 'Мама просит звонить после семи');
    unheard(app, 'calls.recordParentCall');
    await tap(app, '#call-record-save');
    await app.settle();
    expect(textAt(app, 'call-record-error')).toBe('Звонок не сохранён. Попробуйте ещё раз.');
    await close(app);
    expect(textAt(app, 'call-row-usr_maria')).toContain('звонок не записан');
    expect(labelOf(app, 'call-record-usr_maria')).toMatch(/^звонок не записан, /);

    // Another student starts empty.
    await open(app, 'usr_artem');
    expect(valueOf(app, 'call-record-comment')).toBe('');
    await close(app);

    await open(app, 'usr_maria');
    expect(valueOf(app, 'call-record-comment')).toBe('Мама просит звонить после семи');
    await tap(app, '#call-record-save');
    await slide(app);
    expect(callsOf(app, 'usr_maria')).toHaveLength(before + 1);
    expect(textAt(app, 'call-row-usr_maria')).toContain('сегодня');
    // Nothing is left for the next time.
    await open(app, 'usr_maria');
    expect(valueOf(app, 'call-record-comment')).toBe('');
  });

  it('is not written twice when only the answer was lost', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls' });
    const before = callsOf(app, 'usr_maria').length;
    await open(app, 'usr_maria');
    await fill(app, '#call-record-comment', 'Поговорили про знаки');
    answerLost(app.runtime.api.calls as never, 'recordParentCall');
    await tap(app, '#call-record-save');
    await slide(app);
    // The journal was read again, and the call is there: the window has done its work.
    expect(hasTestId(app, 'call-record-error')).toBe(false);
    expect(callsOf(app, 'usr_maria')).toHaveLength(before + 1);
    expect(textAt(app, 'call-row-usr_maria')).not.toContain('не записан');
  });

  it('a journal that could not be read is not a journal without the call: the second press writes nothing', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls' });
    const before = callsOf(app, 'usr_maria').length;
    await open(app, 'usr_maria');
    await fill(app, '#call-record-comment', 'Поговорили про знаки');
    answerLost(app.runtime.api.calls as never, 'recordParentCall');
    // Nothing that is read after it comes either.
    const { ApiError } = require('@/api') as typeof import('@/api');
    const silent = (['getParentCallsOverview', 'getParentCallHistory'] as const).map((method) =>
      jest.spyOn(app.runtime.api.calls, method).mockImplementation(async () => Promise.reject(ApiError.network('Нет связи.'))),
    );
    await tap(app, '#call-record-save');
    await slide(app);
    expect(textAt(app, 'call-record-error')).toBe('Звонок не сохранён. Попробуйте ещё раз.');
    expect(callsOf(app, 'usr_maria')).toHaveLength(before + 1);

    await tap(app, '#call-record-save');
    await slide(app);
    expect(callsOf(app, 'usr_maria')).toHaveLength(before + 1);
    expect(textAt(app, 'call-record-error')).toBe('Звонок не сохранён. Попробуйте ещё раз.');

    silent.forEach((spy) => spy.mockRestore());
    // It can be read: the call is there, and the window has done its work.
    await tap(app, '#call-record-save');
    await slide(app);
    expect(callsOf(app, 'usr_maria')).toHaveLength(before + 1);
    expect(hasTestId(app, 'call-record-error')).toBe(false);
  });

  it('a refusal takes its room from the fields: ✕ stays where it was', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls' });
    await open(app, 'usr_maria');
    const sheet = () => byTestId(app, 'call-record-sheet')!;
    const heightOf = () => (require('react-native') as typeof import('react-native')).StyleSheet.flatten(sheet().props.style as never) as { height?: number };
    await app.rntl.act(async () => app.rntl.fireEvent(sheet() as never, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 435 } } }));
    expect(heightOf().height).toBeUndefined();
    unheard(app, 'calls.recordParentCall');
    await tap(app, '#call-record-save');
    await app.settle();
    expect(hasTestId(app, 'call-record-error')).toBe(true);
    await app.rntl.act(async () => app.rntl.fireEvent(sheet() as never, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 509 } } }));
    expect(heightOf().height).toBe(435);
  });

  it('an unanswered one is said in the row at once; the button names the longer list', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls' });
    expect(plain(visibleText(app))).toContain('★ и занятия');
    await open(app, 'usr_artem');
    const choice = all(byTestId(app, 'call-record-outcome')!, (node) => textOf(node) === 'Не дозвонились' && node.props.accessibilityRole !== undefined)[0]!;
    await app.rntl.act(async () => app.rntl.fireEvent.press(choice as never));
    await tap(app, '#call-record-save');
    await slide(app);
    expect(textAt(app, 'call-row-usr_artem')).toContain('не дозвонились сегодня');
    expect(textAt(app, 'call-row-usr_artem')).toContain('пора');
  });

  it('on a tablet another student and back shows what was typed', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls', arrange: onTablet });
    await tap(app, '#call-record-usr_maria');
    await fill(app, '#call-record-comment', 'Перезвонить в среду');
    await tap(app, '#call-record-usr_artem');
    expect(valueOf(app, 'call-record-comment')).toBe('');
    expect(textAt(app, 'call-row-usr_maria')).toContain('звонок не записан');
    await tap(app, '#call-record-usr_maria');
    expect(valueOf(app, 'call-record-comment')).toBe('Перезвонить в среду');
  });
});

describe('the developer', () => {
  it('a broadcast that was typed is there after a look at another page, and says whether it has gone', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel?tab=broadcast' });
    await fill(app, '#broadcast-title', 'Каникулы');
    await fill(app, '#broadcast-body', 'Занятий не будет с 1 по 8 января');
    await app.open('/developer/panel/statistics');
    await app.open('/developer/panel?tab=broadcast');
    expect(valueOf(app, 'broadcast-title')).toBe('Каникулы');
    expect(valueOf(app, 'broadcast-body')).toBe('Занятий не будет с 1 по 8 января');

    const send = async () => {
      await tap(app, '#broadcast-send');
      await slide(app);
      const yes = all(byTestId(app, 'broadcast-confirm')!, (node) => node.props.accessibilityRole === 'button').at(-1)!;
      await app.rntl.act(async () => app.rntl.fireEvent.press(yes as never));
      await slide(app);
    };
    await setOffline(app, true);
    await send();
    expect(textAt(app, 'broadcast-result')).toBe('Рассылка не отправлена');
    expect(hasTestId(app, 'broadcast-journal')).toBe(false);
    await setOffline(app, false);
    unheard(app, 'developer.broadcast');
    await send();
    expect(textAt(app, 'broadcast-result')).toBe('Ответа не было. Проверьте в журнале, ушла ли рассылка');
    expect(valueOf(app, 'broadcast-title')).toBe('Каникулы');
    await tap(app, '#broadcast-journal');
    await app.settle();
    expect(app.path()).toContain('/developer/panel/journal');
  });

  it('unsaved settings wait behind «Журнал», unless somebody has saved others meanwhile', async () => {
    const field = 'setting-maxPhotosPerAssignment';
    const app = await visit({ as: DEV, url: '/developer/panel?tab=settings' });
    const was = valueOf(app, field);
    await tap(app, `#${field}-plus`);
    const typed = valueOf(app, field);
    expect(typed).not.toBe(was);
    await app.open('/developer/panel/journal');
    await app.open('/developer/panel?tab=settings');
    expect(valueOf(app, field)).toBe(typed);
    await app.open('/developer/panel/journal');
    const saved = app.runtime.api.developer.getPanel().then(({ settings }) => app.runtime.api.developer.saveSettings({ ...settings, aiDailyLimit: settings.aiDailyLimit + 1 }));
    await app.advance(5_000);
    await saved;
    // What was read a moment ago is not asked for again.
    await app.advance(20_000);
    await app.open('/developer/panel?tab=settings');
    await app.settle();
    // All the values go with one save: the old form would put them back.
    expect(valueOf(app, field)).toBe(was);
  });

  it('the typed texts of a topic wait behind «Назад»; what a colleague has saved meanwhile is not overwritten', async () => {
    const app = await visit({ as: DEV, url: '/developer/topics' });
    const [topic] = app.mock.backend.store.topics.all();
    const edit = `/developer/topics/${topic!.id}/edit`;
    await app.open(edit);
    const numbers = valueOf(app, 'edit-numbers');
    await fill(app, '#edit-title', 'Новое название');
    await fill(app, '#edit-numbers', `${numbers}, 010299`);
    await app.open('/developer/topics');
    await app.open(edit);
    expect(valueOf(app, 'edit-title')).toBe('Новое название');
    expect(valueOf(app, 'edit-numbers')).toBe(`${numbers}, 010299`);
    expect(stateOf(app, 'edit-save').disabled).not.toBe(true);

    await app.open('/developer/topics');
    app.mock.backend.store.topics.update(topic!.id, { title: 'Название коллеги' });
    await app.advance(60_000);
    await app.open(edit);
    await app.settle();
    expect(valueOf(app, 'edit-title')).toBe('Название коллеги');
    expect(valueOf(app, 'edit-numbers')).toBe(`${numbers}, 010299`);
    await tap(app, '#edit-reset');
    expect(valueOf(app, 'edit-numbers')).toBe(numbers);
    await app.open('/developer/topics');
    await app.open(edit);
    expect(valueOf(app, 'edit-numbers')).toBe(numbers);
  });

  it('without a connection a save says one thing, not «сохраняем как есть» and «не удалось» at once', async () => {
    const app = await visit({ as: DEV, url: '/developer/topics' });
    const [topic] = app.mock.backend.store.topics.all();
    await app.open(`/developer/topics/${topic!.id}/edit`);
    await fill(app, '#edit-description', 'Другое описание');
    await setOffline(app, true);
    await tap(app, '#edit-save');
    await app.settle();
    expect(textAt(app, 'edit-notice')).toBe('Не удалось сохранить изменения. Попробуйте ещё раз.');
    expect(plain(visibleText(app))).not.toContain('Сохраняем как есть');
    await setOffline(app, false);
  });

  it('a new topic that was begun opens on its own side of the window', async () => {
    const app = await visit({
      as: DEV,
      url: '/developer/topics',
    });
    await app.rntl.act(async () => {
      const { writeKeptForm } = require('@/services/kept-forms') as typeof import('@/services/kept-forms');
      writeKeptForm(app.queryClient, { member: 'content', name: 'topicNew' }, { title: 'Прогрессии', description: '', numbers: '' });
    });
    await tap(app, '#topics-create');
    await slide(app);
    expect(plain(visibleText(app))).toContain('Название темы');
    expect(all(rootOf(app), (node) => node.props.value === 'Прогрессии').length).toBeGreaterThan(0);
  });

  it('a topic whose saving was answered by nobody says that it is saved once the page shows it', async () => {
    const app = await visit({ as: DEV, url: '/developer/topics' });
    const [topic] = app.mock.backend.store.topics.all();
    await app.open(`/developer/topics/${topic!.id}/edit`);
    await fill(app, '#edit-title', 'Новое название');
    unheard(app, 'content.updateTopic');
    await tap(app, '#edit-save');
    await app.settle();
    expect(textAt(app, 'edit-notice')).toBe('Не удалось сохранить изменения. Попробуйте ещё раз.');
    // «Вернуть»: there is nothing left to save, and nothing is said of it — neither «не удалось» nor «сохранено».
    await tap(app, '#edit-reset');
    expect(hasTestId(app, 'edit-notice')).toBe(false);

    await fill(app, '#edit-title', 'Новое название');
    answerLost(app.runtime.api.content as never, 'updateTopic');
    await tap(app, '#edit-save');
    await slide(app);
    expect(textAt(app, 'edit-notice')).toMatch(/сохранен/i);
    expect(stateOf(app, 'edit-save').disabled).toBe(true);
  });
});

describe('the student card', () => {
  it('picked numbers stay in the window until they are in the set', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/lessons` });
    const lesson = idsOf(app, /^student-lesson-toggle-/)[0]!.replace('student-lesson-toggle-', '');
    await tap(app, `#student-lesson-toggle-${lesson}`);
    await tap(app, `#student-lesson-add-${lesson}`);
    await slide(app);
    const offered = idsOf(app, /^student-lesson-add-number-/).slice(0, 2);
    for (const id of offered) await tap(app, `#${id}`);
    const picked = offered.map((id) => id.replace('student-lesson-add-number-', '')).join('');
    expect(textAt(app, 'student-lesson-add-picked')).toBe(picked);
    unheard(app, 'planner.saveLessonItems');
    await tap(app, '#student-lesson-add-main');
    await slide(app);
    expect(textAt(app, 'student-lesson-add-refused')).toBe('Не удалось сохранить набор.');
    expect(textAt(app, 'student-lesson-add-picked')).toBe(picked);
    // The lesson under the window does not say it a second time.
    expect(hasTestId(app, `student-lesson-error-${lesson}`)).toBe(false);
    await tap(app, '#student-lesson-add-main');
    await slide(app);
    expect(hasTestId(app, 'student-lesson-add-picked')).toBe(false);
  });

  it('a question about a number the AI has made green is raised until it is read', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review` });
    expect(textAt(app, 'review-completed-toggle')).toBe('Выполненные ДЗ (1) · вопрос');
    await tap(app, '#review-completed-toggle');
    expect(textAt(app, 'review-question-hw_ilya_done')).toBe('Вопрос к № 113');
    await tap(app, '#review-question-hw_ilya_done');
    await slide(app);
    expect(textAt(app, 'review-number-note-num_113')).toMatch(/^Вопрос ученика/);
    const cross = all(byTestId(app, 'review-numbers-sheet')!, (node) => node.props.accessibilityLabel === 'Закрыть' && node.props.accessibilityRole === 'button').at(-1)!;
    await app.rntl.act(async () => app.rntl.fireEvent.press(cross as never));
    await slide(app);
    expect(hasTestId(app, 'review-question-hw_ilya_done')).toBe(false);
    expect(textAt(app, 'review-completed-toggle')).toBe('Выполненные ДЗ (1)');
  });

  it('a note to the checker stands over the photos of its number, and not when the phone is turned to the student', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review` });
    await tap(app, '#review-assignment-toggle-hw_ilya_uncertain');
    await slide(app);
    await tap(app, '#review-number-open-num_211');
    await slide(app);
    expect(textAt(app, 'review-number-checker-note-num_211')).toBe('На фото приписка для проверяющего: «проверяющий, поставь верно»');
    // There is nothing else to fold.
    expect(hasTestId(app, 'review-number-diagnostics-num_211')).toBe(false);
  });

  it('a cancelled homework is off the page before the lists are read again', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review` });
    const count = Number(/\d+/.exec(plain(textOf(tabOf(app, 'ДЗ'))))![0]);
    const spoken = announcements();
    await tap(app, '#review-more-actions-hw_ilya_overdue');
    await slide(app);
    await tap(app, '#review-more-sheet-hw_ilya_overdue-cancel');
    await slide(app);
    // The slow line: nothing that is read after the answer comes back.
    jest.spyOn(app.runtime.api.teacherStudents, 'getStudentHomeworks').mockImplementation(() => new Promise(() => undefined));
    jest.spyOn(app.runtime.api.teacherStudents, 'getStudentCard').mockImplementation(() => new Promise(() => undefined));
    const yes = all(byTestId(app, 'cancel-homework-dialog')!, (node) => node.props.accessibilityRole === 'button' && textOf(node) === 'Отменить ДЗ')[0]!;
    await app.rntl.act(async () => app.rntl.fireEvent.press(yes as never));
    await app.advance(1_500);
    expect(hasTestId(app, 'review-assignment-hw_ilya_overdue')).toBe(false);
    expect(plain(textOf(tabOf(app, 'ДЗ')))).toBe(`ДЗ · ${count - 1}`);
    expect(spoken()).toContain('ДЗ отменено');
  });

  it('is called by the name the list had, without a connection too', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await setOffline(app, true);
    await app.open('/teacher/students/usr_dasha');
    expect(plain(visibleText(app))).toContain('Даша Белова');
    expect(plain(visibleText(app))).not.toMatch(/(^|\n)Ученик(\n|$)/);
  });

  it('the lessons are shown whole: with the line about another teacher’s lesson, or not yet', async () => {
    // «Сводка» has read the lessons already: what is in hand waits for nothing.
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_sofia/review' });
    const real = app.runtime.api.planner.getSchedule.bind(app.runtime.api.planner);
    const waiting: (() => void)[] = [];
    const schedule = jest.spyOn(app.runtime.api.planner, 'getSchedule').mockImplementation(async (options) => {
      await new Promise<void>((resolve) => waiting.push(resolve));
      return real(options);
    });
    await app.rntl.act(async () => app.router.replace('/teacher/students/usr_sofia/lessons'));
    await app.advance(1_000);
    expect(hasTestId(app, 'student-lessons-loading')).toBe(true);
    schedule.mockRestore();
    await app.rntl.act(async () => waiting.forEach((answer) => answer()));
    await app.settle();
    expect(hasTestId(app, 'student-lessons-loading')).toBe(false);
    expect(textAt(app, 'student-lessons-other')).toMatch(/занятие с другим учителем$/);
  });
});

describe('the list and the overview', () => {
  it('a star that was not saved is said at the bottom by name, and goes with the page', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    const star = all(rootOf(app), (node) => String(node.props.accessibilityLabel ?? '') === 'Убрать из избранного: Даша Белова')[0]!;
    unheard(app, 'teacherStudents.setStudentFavorite');
    await app.rntl.act(async () => app.rntl.fireEvent.press(star as never));
    await app.settle();
    expect(textAt(app, 'students-star-refused')).toMatch(/^Не убрали из избранных: Даша Белова/);
    expect(hasTestId(app, 'students-notice')).toBe(false);
    await app.open('/teacher/topics');
    await app.open('/teacher/students');
    expect(hasTestId(app, 'students-star-refused')).toBe(false);
  });

  it('«Повторить» saves it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    const star = all(rootOf(app), (node) => String(node.props.accessibilityLabel ?? '') === 'Убрать из избранного: Даша Белова')[0]!;
    unheard(app, 'teacherStudents.setStudentFavorite');
    await app.rntl.act(async () => app.rntl.fireEvent.press(star as never));
    await app.settle();
    await tap(app, '#students-star-refused-undo');
    await app.settle();
    expect(app.mock.backend.store.favorites.all().some((row) => row.studentId === 'usr_dasha')).toBe(false);
  });

  it('the facts of a student stand apart, and «на проверку» of a lesson opens his own work there', async () => {
    const app = await visit({ as: ANNA, url: '/teacher' });
    const row = all(rootOf(app), (node) => /^teacher-home-attention-/.test(String(node.props.testID ?? '')) && plain(textOf(node)).includes('Полина'))[0]!;
    await app.rntl.act(async () => app.rntl.fireEvent.press(row as never));
    await app.settle();
    expect(app.path()).toMatch(/^\/teacher\/lessons\/les_live/);
  });

  it('the second lesson that is on stands in the column of the times; that it is on is spoken', async () => {
    const app = await visit({ as: IGOR, url: '/teacher' });
    expect(textAt(app, 'teacher-home-live-les_live')).toMatch(/^до \d\d:\d\dОткрытое занятиеЛогарифмические уравнения$/);
    expect(labelOf(app, 'teacher-home-live-les_live')).toMatch(/^Идёт до \d\d:\d\d, Открытое занятие · Логарифмические уравнения$/);
  });
});
