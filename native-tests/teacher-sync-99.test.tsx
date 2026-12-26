// The sync of 24.12.2026 for the teacher, the calls and the number search (docs/spec/99-sync-contract.md §7.1, §7.2, §7.4, §7.5, §6.4):
// the overview as one feed, numbers suggested while one types, a mark that closes only the photos that were seen, the first
// star, rows and buttons that are the same in the whole list.
import { afterEach, describe, expect, it } from '@jest/globals';
import { Dimensions } from 'react-native';

import { byTestId, hasTestId, tap, typeTestId, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const OLGA = 'teacher3@example.com';
const DEV = 'dev@example.com';

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
afterEach(() => Dimensions.set(initial));

function setWindow(width: number, height: number) {
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
}

const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(rootOf(app), (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));
const text = (app: AppHandle, testID: string) => textOf(byTestId(app, testID)!).replace(/\u00a0/g, ' ');
const label = (app: AppHandle, testID: string) => String(byTestId(app, testID)?.props.accessibilityLabel);
const offline = (app: AppHandle, value: boolean) => {
  const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
  return app.rntl.act(async () => setSimulatedOffline(value));
};
const submit = async (app: AppHandle, typed: string) => {
  await app.rntl.fireEvent(byTestId(app, 'number-search-input') as never, 'submitEditing', { nativeEvent: { text: typed } });
  await app.settle();
};

describe('«Обзор» is one feed (§7.2)', () => {
  it('shows the rest of the day under the nearest lesson: four rows and how many more', async () => {
    const app = await visit({ as: IGOR, url: '/teacher' });
    expect(textOf(byTestId(app, 'teacher-home-later')!)).toMatch(/^Дальше сегодня/);
    expect(idsOf(app, /^teacher-home-later-les_/)).toEqual(['teacher-home-later-les_igor_day_1', 'teacher-home-later-les_igor_day_2', 'teacher-home-later-les_igor_day_3', 'teacher-home-later-les_igor_day_4']);
    // (The time is of the machine's zone.)
    expect(label(app, 'teacher-home-later-les_igor_day_1')).toMatch(/^\d\d:10, до \d\d:55, Софья Орлова$/);
    await tap(app, '#teacher-home-later-les_igor_day_1');
    expect(app.path()).toBe('/teacher/lessons/les_igor_day_1');

    await app.open('/teacher');
    expect(text(app, 'teacher-home-later-more')).toBe('Ещё сегодня: 1');
    await tap(app, '#teacher-home-later-more');
    expect(app.path()).toBe('/teacher/schedule');
  });

  it('one more lesson is a line; with nothing ahead there are no rows', async () => {
    const anna = await visit({ as: ANNA, url: '/teacher' });
    expect(idsOf(anna, /^teacher-home-later-/)).toHaveLength(1);
    expect(text(anna, 'teacher-home-later')).toMatch(/^Дальше: Даша Белова\d\d:\d\d–\d\d:\d\d$/);
    const olga = await visit({ as: OLGA, url: '/teacher' });
    expect(hasTestId(olga, 'teacher-home-later')).toBe(false);
  });

  it('gives the place to the next lesson when the shown one ends, without a new answer', async () => {
    const app = await visit({ as: IGOR, url: '/teacher' });
    const shown = label(app, 'teacher-home-open-board');
    expect(text(app, 'teacher-home-lesson')).toContain('Идёт');
    // An hour and a quarter on, the page still open: it is over, and the first of the day stands in its place.
    await app.advance(75 * 60_000);
    await app.settle();
    expect(label(app, 'teacher-home-open-board')).not.toBe(shown);
    expect(text(app, 'teacher-home-lesson')).toContain('Софья Орлова');
    expect(idsOf(app, /^teacher-home-later-les_/)).toHaveLength(4);
    expect(hasTestId(app, 'teacher-home-later-more')).toBe(false);
  });

  it('unfolds the rest of the students in place; offline the eight stay and the button says why', async () => {
    const app = await visit({ as: IGOR, url: '/teacher' });
    const students = () => idsOf(app, /^teacher-home-pulse-usr_/);
    expect(students()).toHaveLength(8);
    expect(text(app, 'teacher-home-pulse-more')).toBe('Показать ещё 1');
    await offline(app, true);
    await tap(app, '#teacher-home-pulse-more');
    await app.advance(3000);
    await app.settle();
    expect(students()).toHaveLength(8);
    expect(text(app, 'teacher-home-pulse-more-error')).toContain('Нет связи с сервером');
    expect(hasTestId(app, 'teacher-home-refresh-error')).toBe(false);
    await offline(app, false);
    await app.advance(3000);
    await app.settle();
    // Back online it comes by itself, or by the same button.
    if (hasTestId(app, 'teacher-home-pulse-more')) await tap(app, '#teacher-home-pulse-more');
    expect(students()).toHaveLength(9);
    expect(hasTestId(app, 'teacher-home-pulse-more')).toBe(false);
    expect(text(app, 'teacher-home-pulse-all')).toBe('Список учеников');
  });

  it('a tablet has the same three cards one under another, no panels', async () => {
    setWindow(1024, 1366);
    const app = await visit({ as: IGOR, url: '/teacher' });
    expect(hasTestId(app, 'teacher-home-panels')).toBe(false);
    for (const card of ['teacher-home-lesson', 'teacher-home-attention', 'teacher-home-pulse', 'teacher-home-later']) expect(hasTestId(app, card)).toBe(true);
    expect(idsOf(app, /^teacher-home-pulse-usr_/)).toHaveLength(8);
    await tap(app, '#teacher-home-pulse-more');
    expect(idsOf(app, /^teacher-home-pulse-usr_/)).toHaveLength(9);
  });
});

describe('the number search (§7.1)', () => {
  const rows = (app: AppHandle) => idsOf(app, /^number-search-row-/).map((id) => id.replace('number-search-row-', ''));

  it('suggests numbers while one types; the rows stay until the next answer, a tap opens one', async () => {
    const app = await visit({ as: ANNA, url: '/number-search' });
    // The staff know what a number is.
    expect(hasTestId(app, 'number-search-body')).toBe(false);
    await typeTestId(app, 'number-search-input', '21');
    expect(rows(app)).toEqual(['211', '215', '218', '021001', '021002', '021003']);
    expect(label(app, 'number-search-row-021001')).toBe('№ 021001, Показательные уравнения, уровень 1');
    // The next digit is typed: nothing goes away before its answer.
    await app.rntl.act(async () => {
      app.rntl.fireEvent.changeText(byTestId(app, 'number-search-input') as never, '211');
    });
    expect(rows(app)).toHaveLength(6);
    await app.settle();
    expect(rows(app)).toEqual(['211']);
    await tap(app, '#number-search-row-211');
    expect(app.path()).toBe('/teacher/topics/top_quadratic/numbers/211');
  });

  it('says that there are others, that there is nothing, and what is close', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/number-search' });
    expect(text(app, 'number-search-format')).toContain('только цифры');
    await typeTestId(app, 'number-search-input', '0');
    expect(rows(app)).toHaveLength(6);
    expect(text(app, 'number-search-more')).toContain('Есть и другие');
    await typeTestId(app, 'number-search-input', '999');
    expect(rows(app)).toEqual([]);
    expect(text(app, 'number-search-none')).toBe('Номеров, которые начинаются на 999, нет.');
    await typeTestId(app, 'number-search-input', '021004');
    expect(text(app, 'number-search-none')).toBe('Номеров, которые начинаются на 021004, нет. Похожие:');
    expect(rows(app)).toEqual(['021001', '021002', '021003']);
    // A number close to the typed one is not what was typed: «Найти» does not open it, a tap does.
    await submit(app, '021004');
    expect(app.path()).toBe('/number-search');
    await tap(app, '#number-search-row-021002');
    expect(app.path()).toBe('/student/numbers/021002');
  });

  it('takes digits only and says so; a number pasted with its sign is cleaned silently', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/number-search' });
    await typeTestId(app, 'number-search-input', '21а');
    expect(byTestId(app, 'number-search-input')!.props.value).toBe('21');
    expect(text(app, 'number-search-letters')).toBe('Только цифры: в номере нет букв.');
    expect(rows(app)).toHaveLength(6);
    await typeTestId(app, 'number-search-input', '№ 211');
    expect(byTestId(app, 'number-search-input')!.props.value).toBe('211');
    expect(hasTestId(app, 'number-search-letters')).toBe(false);
    // An empty field forgets the rows.
    await typeTestId(app, 'number-search-input', '');
    expect(rows(app)).toEqual([]);
    expect(hasTestId(app, 'number-search-format')).toBe(true);
  });
});

describe('a mark closes the photos that were before the teacher (§7.4)', () => {
  it('says «Проверены учителем» on the card and reads his row of the bell', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/students/usr_ilya/review?assignmentId=hw_ilya_open' });
    await app.advance(3000);
    await app.settle();
    const photos = 'review-photos-hw_ilya_open-group-pending';
    expect(text(app, photos)).toMatch(/^Ждут проверки/);
    const { store } = app.mock.backend;
    const unread = () => store.notifications.filter((row) => row.userId === 'usr_igor' && row.params?.assignmentId === 'hw_ilya_open' && row.readAt === null).length;
    // He has opened the homework himself: his row of the bell goes out with that (round 2 of the test people), not with the mark.
    expect(unread()).toBe(0);

    await tap(app, '#review-number-open-num_302');
    await tap(app, '#review-number-sheet-status-num_302-GREEN');
    expect(store.progressEvents.all().at(-1)!.context).toEqual({ assignmentId: 'hw_ilya_open', photosSeenAt: app.mock.backend.q.homeworkPhotos('hw_ilya_open').at(-1)!.createdAt });
    expect(text(app, photos)).toMatch(/^Проверены учителем · [^·]+отмечено 2 из 3$/);
  });

  it('keeps «Изменить с ИИ» on somebody else’s homework, disabled, and the cancel row reads why', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    const edit = byTestId(app, 'review-ai-edit-hw_ilya_open')!;
    expect(edit.props.accessibilityState).toMatchObject({ disabled: true });
    expect(edit.props.accessibilityHint).toBe('Изменить может только выдавший');
    const cards = idsOf(app, /^review-more-actions-/).length;
    expect(idsOf(app, /^review-ai-edit-hw_/).filter((id) => !id.includes('status'))).toHaveLength(cards);
    await tap(app, '#review-more-actions-hw_ilya_open');
    const cancel = byTestId(app, 'review-more-sheet-hw_ilya_open-cancel')!;
    expect(textOf(cancel)).toBe('Отменить может только выдавший');
    expect(cancel.props.accessibilityState).toMatchObject({ disabled: true });
  });
});

describe('one list, one behaviour (§6, §7.5)', () => {
  it('the first star does not hide the others', async () => {
    const app = await visit({ as: OLGA, url: '/teacher/students' });
    const rows = () => idsOf(app, /^student-open-/).length;
    expect(rows()).toBe(15);
    await tap(app, '#student-favorite-usr_artem');
    expect(app.mock.backend.store.favorites.count((row) => row.teacherId === 'usr_olga')).toBe(1);
    expect(rows()).toBe(15);
    expect(visibleText(app)).toContain('Все ученики');
  });

  it('the developer opens the history of a student nobody has called', async () => {
    const app = await visit({ as: DEV, url: '/developer/calls?scope=all' });
    await tap(app, '#call-history-usr_sofia');
    expect(text(app, 'call-history-empty')).toBe('Звонков пока не было');
  });

  it('the PDF of a student’s lesson is a button, not a menu of one row', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/lessons' });
    const [toggle] = idsOf(app, /^student-lesson-toggle-/);
    await tap(app, `#${toggle}`);
    const [pdf] = idsOf(app, /^student-lesson-pdf-les/);
    expect(label(app, pdf!)).toMatch(/^Задания \(PDF\): .+/);
    expect(idsOf(app, /^student-lesson-more-/)).toEqual([]);
    await tap(app, `#${pdf}`);
    expect(app.path()).toContain('/file-viewer');
  });

  it('«Об ученике» lists a lesson the student got no numbers at', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_egor' });
    expect(text(app, 'about-current')).toContain('без номеров');
    expect(text(app, 'about-current')).not.toContain('Занятий пока не было');
  });
});
