// What the two teachers met on an iPad on the sixth walk of the test people (docs/qa/round-06.md): the window that is turned, split in
// halves and made whole again under a homework, a call, a new student; what a chip, a tab and a caption say. Driven through the UI on the
// mock server. It is Monday, 16 November 2026, noon in Moscow.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const DEV = 'dev@example.com';
const ILYA = '/teacher/students/usr_ilya';
const POLINA = '/teacher/students/usr_polina';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const valueOf = (app: AppHandle, id: string): string => String(byTestId(app, id)?.props.value ?? '');
const stateOf = (app: AppHandle, id: string) => (byTestId(app, id)?.props.accessibilityState ?? {}) as { selected?: boolean; checked?: boolean; expanded?: boolean };
const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(rootOf(app), (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));
const tabsOf = (app: AppHandle): HostNode[] => all(byTestId(app, 'student-card-segments')!, (node) => node.props.accessibilityRole === 'tab');

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

const setWindow = (width: number, height: number) => {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};
const WIDE = [1180, 820] as const;
const HALF = [585, 820] as const;
const UPRIGHT = [820, 1180] as const;
const onSide: NonNullable<LaunchOptions['arrange']> = () => setWindow(...WIDE);

/** Another app is put beside the window, taken away again, or the iPad is turned. */
async function windowOf(app: AppHandle, [width, height]: readonly [number, number]): Promise<void> {
  await app.rntl.act(async () => setWindow(width, height));
  await slide(app);
}

describe('a homework in hand when the window changes', () => {
  const TWO = 'hw_polina_limit';

  it('goes into the half of the screen unfolded, and what is unfolded there is the one beside the list again', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review`, arrange: onSide });
    // The first one stands beside the list by itself: a half opens as a list, with nothing unfolded.
    await windowOf(app, HALF);
    expect(idsOf(app, /^review-assignment-toggle-/).filter((id) => stateOf(app, id).expanded)).toEqual([]);
    await windowOf(app, WIDE);

    await tap(app, '#review-assignment-toggle-hw_ilya_failed');
    await windowOf(app, HALF);
    expect(idsOf(app, /^review-assignment-toggle-/).filter((id) => stateOf(app, id).expanded)).toEqual(['review-assignment-toggle-hw_ilya_failed']);
    await tap(app, '#review-assignment-toggle-hw_ilya_uncertain');
    await windowOf(app, WIDE);
    expect(stateOf(app, 'review-assignment-toggle-hw_ilya_uncertain').selected).toBe(true);
    expect(hasTestId(app, 'review-assignment-hw_ilya_uncertain')).toBe(true);
  });

  it('what he has folded himself stays folded: the wide window shows it, the next half does not open it again', async () => {
    const card = 'review-assignment-toggle-hw_ilya_failed';
    const app = await visit({ as: ANNA, url: `${ILYA}/review`, arrange: () => setWindow(...HALF) });
    await tap(app, `#${card}`);
    await tap(app, `#${card}`);
    await windowOf(app, WIDE);
    expect(stateOf(app, card).selected).toBe(true);
    await windowOf(app, HALF);
    expect(idsOf(app, /^review-assignment-toggle-/).filter((id) => stateOf(app, id).expanded)).toEqual([]);
    // Pressed beside the list once more, it is his again.
    await windowOf(app, WIDE);
    await tap(app, `#${card}`);
    await windowOf(app, HALF);
    expect(stateOf(app, card).expanded).toBe(true);
  });

  it('«Занятия»: a past lesson and its fold, closed by him, stay closed', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/lessons`, arrange: () => setWindow(...HALF) });
    await tap(app, '#student-lessons-past');
    const before = idsOf(app, /^student-lesson-toggle-/);
    const past = before.at(-1)!;
    await tap(app, `#${past}`);
    await tap(app, `#${past}`);
    await tap(app, '#student-lessons-past');
    await windowOf(app, WIDE);
    await windowOf(app, HALF);
    expect(stateOf(app, 'student-lessons-past').expanded).toBe(false);
    expect(idsOf(app, /^student-lesson-toggle-/).filter((id) => stateOf(app, id).expanded)).toEqual([]);
  });

  it('a number that has been marked stays the row it was through a turn, and the window of a number leads to the red one too', async () => {
    const app = await visit({ as: ANNA, url: `${POLINA}/review`, arrange: onSide });
    await tap(app, '#review-number-open-num_204');
    await slide(app);
    await tap(app, '#review-number-sheet-status-num_204-GREEN');
    await app.settle();
    // One mark closes all the photos: nothing else called for 207.
    expect(textAt(app, 'review-number-footer-next')).toBe('Дальше: № 207');
    await windowOf(app, UPRIGHT);
    await tap(app, '#review-number-footer-next');
    expect(hasTestId(app, 'review-number-footer-done')).toBe(true);
    await tap(app, '#review-number-footer-done');
    await slide(app);
    for (const size of [UPRIGHT, HALF, WIDE]) {
      await windowOf(app, size);
      expect(idsOf(app, /^review-number-open-/)).toEqual(['review-number-open-num_204', 'review-number-open-num_207']);
    }
    expect(hasTestId(app, `review-assignment-${TWO}`)).toBe(true);
  });

  it('several drafts are one closed row over the homeworks, in their own panel', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review`, arrange: onSide });
    expect(textAt(app, 'student-drafts-toggle')).toBe('Черновики ДЗ (3)');
    expect(idsOf(app, /^student-draft-/)).toEqual([]);
    expect(all(byTestId(app, 'review-list')!, (node) => node.props.testID === 'student-drafts-toggle')).not.toHaveLength(0);
    await tap(app, '#student-drafts-toggle');
    await windowOf(app, HALF);
    expect(idsOf(app, /^student-draft-/)).toHaveLength(3);
  });
});

describe('what the card of a student says', () => {
  it('the tabs have one name in every window, and it begins the spoken one', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review`, arrange: onSide });
    const words = () => tabsOf(app).map((tab) => plain(textOf(tab)));
    const wide = words();
    expect(wide.map((word) => word.split(' ·')[0])).toEqual(['Сводка', 'ДЗ', 'Выдать', 'Занятия']);
    expect(plain(String(tabsOf(app)[0]!.props.accessibilityLabel))).toBe('Сводка. Об ученике');
    await windowOf(app, HALF);
    expect(words()).toEqual(wide);
  });

  it('photos nobody has checked are the teacher’s, those the AI reads are not', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review`, arrange: onSide });
    await tap(app, '#review-assignment-toggle-hw_ilya_failed');
    const chip = textAt(app, 'review-waiting-hw_ilya_failed');
    expect(chip).toMatch(/^ИИ не проверил · фото \d+ нояб\.$/);
    // The same over the photos, with the time.
    expect(textAt(app, 'review-photos-hw_ilya_failed-group-pending')).toMatch(new RegExp(`^${chip.replaceAll('.', '\\.')}, \\d\\d:\\d\\d`));

    const artem = await visit({ as: ANNA, url: '/teacher/students/usr_artem/review?assignmentId=hw_artem_running', arrange: onSide, expectPath: null });
    expect(textAt(artem, 'review-photos-state-hw_artem_running')).toBe('ИИ проверяет');
    expect(textAt(artem, 'review-photos-hw_artem_running-group-pending')).toMatch(/^ИИ проверяет · отправлены /);
  });

  it('a red topic of «Сводка» opens «Выдать» on it, once', async () => {
    const app = await visit({ as: ANNA, url: ILYA, arrange: onSide });
    const topics = idsOf(app, /^about-unsolved-/);
    const other = topics.at(-1)!;
    expect(labelOf(app, other)).toMatch(/^.+, не решено \d+\. Выдать ДЗ\. № \d[\d, ]*/);
    const title = labelOf(app, other).split(', не решено')[0]!;
    await tap(app, `#${other}`);
    expect(app.path()).toBe(`${ILYA}/assign`);
    expect(textAt(app, 'assign-topic')).toBe(title);
    // The sheet says where else there is something to give again; the closed field does not.
    await tap(app, '#assign-topic');
    await slide(app);
    expect(all(rootOf(app), (node) => node.props.accessibilityRole === 'menuitem' && /не решено/.test(String(node.props.accessibilityLabel)))).toHaveLength(topics.length);
  });
});

describe('the note about a student', () => {
  it('is written on in the other window where he had stopped, not before what is there (Игорь)', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/students/usr_sofia', arrange: () => setWindow(...UPRIGHT) });
    const field = () => byTestId(app, 'about-profile-note')!;
    const { fireEvent } = app.rntl;
    await fireEvent(field() as never, 'focus');
    await fireEvent.changeText(field() as never, 'Просит задачи');
    await fireEvent(field() as never, 'selectionChange', { nativeEvent: { selection: { start: 13, end: 13 } } });
    const { TextInput } = require('react-native') as typeof import('react-native');
    const [focus, setSelection] = [jest.fn(), jest.fn()];
    Object.assign((TextInput as unknown as { prototype: object }).prototype, { focus, setSelection });
    await windowOf(app, HALF);
    expect(valueOf(app, 'about-profile-note')).toBe('Просит задачи');
    expect(focus).toHaveBeenCalled();
    expect(setSelection).toHaveBeenCalledWith(13, 13);
  });
});

describe('«Выдать»', () => {
  const deadlineToday = async (app: AppHandle) => {
    await tap(app, '#assign-deadline');
    await tap(app, 'button:Сегодня');
    await tap(app, 'button:Готово');
    await slide(app);
  };

  it('the title is a field of the bar on a tablet, a line over the deadline in its half, and is named in the answer', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/assign`, arrange: onSide });
    expect(hasTestId(app, 'assign-title-open')).toBe(false);
    const [first] = idsOf(app, /^assign-number-\d+$/);
    await tap(app, `#${first}`);
    await fill(app, '#assign-title-field', 'Логарифмы: работа над ошибками');
    await windowOf(app, HALF);
    expect(textAt(app, 'assign-title-line')).toBe('Логарифмы: работа над ошибками');
    // The sheet of the narrow window does not stay over the field of the wide one.
    await tap(app, '#assign-title-line');
    await slide(app);
    expect(hasTestId(app, 'assign-title-sheet')).toBe(true);
    await windowOf(app, WIDE);
    expect(hasTestId(app, 'assign-title-sheet')).toBe(false);
    expect(valueOf(app, 'assign-title-field')).toBe('Логарифмы: работа над ошибками');
    await deadlineToday(app);
    await tap(app, '#assign-submit');
    await app.settle();
    expect(textAt(app, 'assign-notice')).toMatch(/^ДЗ «Логарифмы: работа над ошибками» выдано: 1 номер, до пн, 16 ноября, 23:59/);
  });

  it('a number of an overdue homework says so, and the marks of earlier work are named over the new homework', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/assign` });
    await tap(app, '#assign-topic');
    await slide(app);
    await tap(app, 'menuitem:Линейные уравнения');
    await slide(app);
    // Those he is solving already stand under their fold (round 9), which is open where nothing else is left (round 10).
    expect(byTestId(app, 'assign-given-toggle')!.props.accessibilityState).toMatchObject({ expanded: true });
    expect(labelOf(app, 'assign-number-118')).toMatch(/Уже в ДЗ до \d+ нояб\., просрочено$/);
    await tap(app, '#assign-number-118');
    await tap(app, '#assign-number-120');
    await deadlineToday(app);
    await tap(app, '#assign-submit');
    await app.settle();
    await tap(app, '#assign-open-assigned');
    await slide(app);
    await slide(app);
    const [line] = idsOf(app, /^review-old-marks-/);
    const id = line!.replace('review-old-marks-', '');
    const order = idsOf(app, /^(review-old-marks-|review-number-open-|review-tile-)/);
    expect(order[0]).toBe(line);
    // 120 is a row for the question; its mark takes neither the line nor the row away.
    await tap(app, '#review-number-status-num_120-RED');
    await app.settle();
    expect(idsOf(app, /^(review-old-marks-|review-number-open-|review-tile-)/)).toEqual(order);
    expect(hasTestId(app, `review-old-marks-${id}`)).toBe(true);
  });
});

describe('the lists beside their panels', () => {
  it('whoever was opened last is in the panel when the window has grown; a second press on his row opens him', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students', arrange: () => setWindow(...HALF) });
    await tap(app, '#student-open-usr_polina');
    expect(app.path()).toBe(POLINA);
    await windowOf(app, WIDE);
    await tap(app, '#student-card-app-bar-back');
    expect(hasTestId(app, 'student-summary-usr_polina')).toBe(true);
    await windowOf(app, HALF);
    expect(stateOf(app, 'student-open-usr_polina').selected).toBe(true);
    await windowOf(app, WIDE);
    await tap(app, '#student-open-usr_timur');
    expect(app.path()).toBe('/teacher/students');
    await tap(app, '#student-open-usr_timur');
    expect(app.path()).toBe('/teacher/students/usr_timur');
  });

  it('a half-typed new student outlives the split', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students', arrange: onSide });
    await tap(app, '#students-add');
    await slide(app);
    await fill(app, '#create-student-first-name', 'Никита');
    await windowOf(app, HALF);
    expect(valueOf(app, 'create-student-first-name')).toBe('Никита');
    await windowOf(app, WIDE);
    expect(valueOf(app, 'create-student-first-name')).toBe('Никита');
  });

  it('a new account goes from the panel into the sheet and back', async () => {
    const app = await visit({ as: DEV, url: '/developer/accounts', arrange: onSide });
    await windowOf(app, HALF);
    expect(hasTestId(app, 'create-account-sheet')).toBe(false);
    await windowOf(app, WIDE);
    await fill(app, '#create-account-name', 'Нина Орлова');
    await windowOf(app, HALF);
    expect(hasTestId(app, 'create-account-sheet')).toBe(true);
    expect(valueOf(app, 'create-account-name')).toBe('Нина Орлова');
    await windowOf(app, WIDE);
    expect(hasTestId(app, 'create-account-sheet')).toBe(false);
    expect(valueOf(app, 'create-account-name')).toBe('Нина Орлова');
  });

  it('the summary of a student: his card and «Выдать ДЗ» over the lists, the lesson that is on first, an untimed one last and quiet', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students', arrange: onSide });
    // The first of the list stands beside it by himself.
    expect(hasTestId(app, 'student-summary-usr_artem')).toBe(true);
    const head = textAt(app, 'students-summary');
    expect(head.indexOf('Открыть')).toBeLessThan(head.indexOf('Домашние задания'));
    // The deadlines and the lessons under it are not said over them a second time.
    expect(head.slice(0, head.indexOf('Открыть'))).not.toMatch(/ДЗ до|занятие/);
    const lessons = idsOf(app, /^student-summary-lesson-les/).map((id) => textAt(app, id));
    expect(lessons[0]).toMatch(/Идёт$/);
    const untimed = lessons.map((text) => text.includes('время не назначено'));
    expect(untimed).toEqual([...untimed].sort());
    expect(lessons.at(-1)).toMatch(/время не назначено$/);
    // Sent in time, its deadline over (100 §3.1): neither red nor a bare day that is past — whose move it is, in the words of the overview and of his «ДЗ».
    const sent = textAt(app, 'student-summary-homework-hw_artem_sent');
    expect(sent).toMatch(/на проверку.*3 номера/);
    expect(sent).not.toContain('просрочено');
    await tap(app, '#student-actions-usr_artem');
    await slide(app);
    await tap(app, '#student-actions-assign');
    await slide(app);
    expect(app.path()).toBe('/teacher/students/usr_artem/assign');
  });
});

describe('a call that is being written when the window changes', () => {
  it('goes into the sheet with everything in it and back into the panel', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls', arrange: onSide });
    // Nobody was pressed and nothing is typed: a half is a list.
    await windowOf(app, HALF);
    expect(hasTestId(app, 'call-record-sheet')).toBe(false);
    await windowOf(app, WIDE);

    await tap(app, '#call-record-usr_artem');
    // Not a word yet: the choice alone goes along too.
    await tap(app, 'Не дозвонились');
    await tap(app, 'Вчера');
    const chosen = () =>
      ['call-record-outcome', 'call-record-day'].flatMap((id) =>
        all(byTestId(app, id)!, ({ props }) => {
          const { selected, checked } = (props.accessibilityState ?? {}) as { selected?: boolean; checked?: boolean };
          return selected === true || checked === true;
        }).map((option) => textOf(option)),
      );
    expect(chosen()).toEqual(['Не дозвонились', 'Вчера']);
    await windowOf(app, HALF);
    expect(textAt(app, 'call-record-sheet')).toContain('Артём Кузнецов');
    expect(chosen()).toEqual(['Не дозвонились', 'Вчера']);
    await fill(app, '#call-record-comment', 'Перезвонить после шести');
    await windowOf(app, WIDE);
    expect(hasTestId(app, 'call-record-sheet')).toBe(false);
    expect(textAt(app, 'call-record-panel')).toContain('Артём Кузнецов');
    expect(valueOf(app, 'call-record-comment')).toBe('Перезвонить после шести');
    expect(chosen()).toEqual(['Не дозвонились', 'Вчера']);
  });

  it('closed with a text in it, it stays closed, until something more is typed', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls', arrange: onSide });
    await tap(app, '#call-record-usr_artem');
    await fill(app, '#call-record-comment', 'Перезвонить');
    await windowOf(app, HALF);
    expect(hasTestId(app, 'call-record-sheet')).toBe(true);
    await tap(app, 'button:Закрыть');
    await slide(app);
    await windowOf(app, WIDE);
    expect(valueOf(app, 'call-record-comment')).toBe('Перезвонить');
    await windowOf(app, HALF);
    expect(hasTestId(app, 'call-record-sheet')).toBe(false);
    await windowOf(app, WIDE);
    await fill(app, '#call-record-comment', 'Перезвонить после шести');
    await windowOf(app, HALF);
    expect(hasTestId(app, 'call-record-sheet')).toBe(true);
  });

  it('the developer’s history does the same', async () => {
    const app = await visit({ as: DEV, url: '/developer/calls', arrange: onSide });
    await tap(app, `#${idsOf(app, /^call-history-usr_/)[1]}`);
    await windowOf(app, HALF);
    expect(hasTestId(app, 'call-history-sheet')).toBe(true);
    await windowOf(app, WIDE);
    expect(hasTestId(app, 'call-history-sheet')).toBe(false);
  });
});

describe('ways on', () => {
  it('a number of a lesson opens the lesson on the student and on that number', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/students/usr_sofia/lessons', arrange: () => setWindow(...UPRIGHT) });
    const [, item] = idsOf(app, /^lesson-item-open-/);
    const number = /^Решение и ответ № (\d+)/.exec(labelOf(app, item!))?.[1];
    expect(number).toBeDefined();
    await tap(app, `#${item}`);
    await slide(app);
    expect(app.path()).toMatch(/^\/teacher\/lessons\//);
    // His window with that number, and not the class in which he has to be looked for.
    expect(plain(visibleText(app))).toContain(`№ ${number} · Софья Орлова`);
  });

  it('a number that was found by the search leads on to its topic, and has one arrow back', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/topics/top_quadratic/numbers/223', arrange: onSide });
    expect(textAt(app, 'number-open-topic')).toBe('Открыть тему');
    await tap(app, '#number-open-topic');
    expect(app.path().split('?')[0]).toBe('/teacher/topics/top_quadratic');
  });
});
