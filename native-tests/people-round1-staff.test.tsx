// What the teachers of the first walk of the test people stumbled over (docs: tests/people/README.md), driven through the UI on
// the mock server: a photo opened from a sheet, a mark taken off by a second press, «ДЗ выдано» where the finger is, a star taken
// off, what is on right now, what waits at the student, the clash of a new lesson.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, press, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { pickLessonStartToday } from './support/planner';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';

const POLINA = 'lp_les_live_polina';
/** Handed in, not checked by the AI: it waits for the teacher. */
const WAITING = 'li_les_live_polina_010209';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ').replace(/\u2060/g, '');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const stateOf = (node: HostNode | null) => (node?.props.accessibilityState ?? {}) as { checked?: boolean; selected?: boolean; disabled?: boolean };
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));

/** Lets a sheet slide out and the next one in. */
async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

const onTablet: NonNullable<LaunchOptions['arrange']> = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width: 1024, height: 1366, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

async function openPolina(): Promise<AppHandle> {
  const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
  await tap(app, `#lesson-participant-toggle-${POLINA}`);
  await app.settle();
  await tap(app, `#lesson-tile-${WAITING}`);
  await app.settle();
  return app;
}

describe('a photo of a solution', () => {
  const openPhoto = async (app: AppHandle, owner: string) => {
    const photo = all(byTestId(app, owner)!, (node) => /^Открыть фото/.test(String(node.props.accessibilityLabel ?? '')))[0];
    expect(photo).toBeTruthy();
    await press(app, photo!, 'the photo');
    await slide(app);
  };

  it('opens over the student’s sheet; its ✕ comes back to the same student and number', async () => {
    const app = await openPolina();
    await openPhoto(app, 'lesson-participant-sheet');
    expect(hasTestId(app, 'lesson-photos-student')).toBe(true);
    // Not a page: the board keeps the focus, and nothing closes its sheet.
    expect(app.path()).toBe('/teacher/lessons/les_live');
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(true);
    await tap(app, '#lesson-photos-student-close');
    await slide(app);
    expect(hasTestId(app, 'lesson-photos-student')).toBe(false);
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(true);
    expect(stateOf(byTestId(app, `lesson-tile-${WAITING}`)).selected).toBe(true);
    expect(hasTestId(app, `lesson-item-result-${WAITING}`)).toBe(true);
  });

  it('opens over «Решение и ответ», which stays under it with everything a number is checked by', async () => {
    const app = await openPolina();
    await tap(app, `#lesson-item-submission-${WAITING}-review`);
    await slide(app);
    expect(hasTestId(app, 'lesson-review-condition')).toBe(true);
    await openPhoto(app, 'lesson-review-photos');
    expect(hasTestId(app, 'lesson-photos-review')).toBe(true);
    // The student's sheet does not come back over the photo.
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(false);
    await tap(app, '#lesson-photos-review-close');
    await slide(app);
    expect(hasTestId(app, 'lesson-review-sheet')).toBe(true);
    expect(hasTestId(app, `lesson-item-result-${WAITING}`)).toBe(true);
  });
});

describe('the sheet of a student on the lesson', () => {
  it('outlines and says what waits; the reason goes with the mark; a second press can be taken back', async () => {
    const app = await openPolina();
    expect(labelOf(app, `lesson-tile-${WAITING}`)).toBe('010209, ждёт отметки');
    expect(labelOf(app, 'lesson-tile-li_les_live_polina_010210')).toBe('010210, не отмечено, дополнительный');
    // «новый номер» is nearly every number: only spoken since round 5.
    expect(plain(visibleText(app))).not.toContain('новый номер');
    const saidOf = () => plain(all(byTestId(app, `lesson-item-${WAITING}`)!, (node) => typeof node.props.accessibilityLabel === 'string').map((node) => String(node.props.accessibilityLabel)).join(' | '));
    expect(saidOf()).toContain('№ 010209, новый номер');

    const mark = jest.spyOn(app.runtime.api.planner, 'setItemResult');
    await tap(app, `#lesson-item-result-${WAITING}-PARTIAL`);
    await app.settle();
    expect(stateOf(byTestId(app, `lesson-item-result-${WAITING}-PARTIAL`)).checked).toBe(true);
    expect(saidOf()).not.toContain('новый номер');
    expect(hasTestId(app, `lesson-item-cleared-${WAITING}`)).toBe(false);

    await tap(app, `#lesson-item-result-${WAITING}-PARTIAL`);
    await app.settle();
    expect(stateOf(byTestId(app, `lesson-item-result-${WAITING}-PARTIAL`)).checked).toBe(false);
    expect(textAt(app, `lesson-item-cleared-${WAITING}`)).toBe('Отметка снятаВернуть');
    await tap(app, `#lesson-item-cleared-${WAITING}-undo`);
    await app.settle();
    expect(stateOf(byTestId(app, `lesson-item-result-${WAITING}-PARTIAL`)).checked).toBe(true);
    expect(hasTestId(app, `lesson-item-cleared-${WAITING}`)).toBe(false);
    expect(mark.mock.calls.map((call) => call.at(-1))).toEqual(['PARTIAL', null, 'PARTIAL']);
  });

  it('forgets a mark taken off after eight seconds, and at another number at once', async () => {
    const app = await openPolina();
    await tap(app, `#lesson-item-result-${WAITING}-SOLVED`);
    await app.settle();
    await tap(app, `#lesson-item-result-${WAITING}-SOLVED`);
    await app.settle();
    expect(hasTestId(app, `lesson-item-cleared-${WAITING}`)).toBe(true);
    await app.advance(9000);
    await app.settle();
    expect(hasTestId(app, `lesson-item-cleared-${WAITING}`)).toBe(false);
  });
});

describe('«Выдать ДЗ»', () => {
  it('says what was issued and until when over the button, in the frame that empties the form', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_vera/assign' });
    await tap(app, '#assign-number-112');
    await tap(app, '#assign-number-113');
    await tap(app, '#assign-deadline');
    await tap(app, 'button:Сегодня');
    await tap(app, 'button:Готово');
    await tap(app, '#assign-submit');
    await app.settle();
    const bar = textAt(app, 'assign-bar');
    expect(bar).toMatch(/^ДЗ выдано: 2 номера, до пн, 16 ноября, \d\d:\d\d/);
    expect(bar).toContain('Открыть ДЗ');
    // The next homework begins: the answer to the last one goes.
    await tap(app, '#assign-number-118');
    expect(hasTestId(app, 'assign-notice')).toBe(false);
  });

  it('begins with what can be issued; the counted numbers and the drafts are folded', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/assign' });
    expect(textAt(app, 'student-drafts-toggle')).toMatch(/^Черновики ДЗ \(\d\)$/);
    expect(hasTestId(app, 'student-drafts')).toBe(false);
    expect(textAt(app, 'assign-counted-toggle')).toMatch(/^Уже засчитаны \(\d+\)$/);
    expect(plain(visibleText(app))).not.toContain('Уже засчитан ученику');
    await tap(app, '#assign-counted-toggle');
    await app.settle();
    expect(plain(visibleText(app))).toContain('Уже засчитан ученику');
  });
});

describe('the favourites', () => {
  it('a star taken off leaves the row and can be put back', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    const favorite = jest.spyOn(app.runtime.api.teacherStudents, 'setStudentFavorite');
    await tap(app, '#student-favorite-usr_dasha');
    await app.settle();
    // The server has answered without her; she is where she was, with an empty star.
    expect(hasTestId(app, 'student-open-usr_dasha')).toBe(true);
    expect(labelOf(app, 'student-favorite-usr_dasha')).toBe('Добавить в избранное: Даша Белова');
    expect(textAt(app, 'students-unstarred')).toBe('Убрали из избранных: Даша БеловаВернуть');
    await tap(app, '#students-unstarred-undo');
    await app.settle();
    expect(labelOf(app, 'student-favorite-usr_dasha')).toBe('Убрать из избранного: Даша Белова');
    expect(hasTestId(app, 'students-unstarred')).toBe(false);
    expect(favorite.mock.calls).toEqual([
      ['usr_dasha', false],
      ['usr_dasha', true],
    ]);
  });

  it('the toast leaves by itself, the row with the tab', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await tap(app, '#student-favorite-usr_dasha');
    await app.settle();
    await app.advance(9000);
    await app.settle();
    expect(hasTestId(app, 'students-unstarred')).toBe(false);
    expect(hasTestId(app, 'student-open-usr_dasha')).toBe(true);
    await tap(app, '#student-open-usr_ilya');
    await app.settle();
    await tap(app, '#student-card-app-bar-back');
    await app.settle();
    expect(app.path()).toBe('/teacher/students');
    expect(hasTestId(app, 'student-open-usr_dasha')).toBe(false);
    expect(hasTestId(app, 'student-open-usr_ilya')).toBe(true);
  });
});

describe('the overview', () => {
  it('shows every lesson that is on, until when and with whom; the button leads to the lesson and back is «Обзор»', async () => {
    const app = await visit({ as: IGOR, url: '/teacher' });
    expect(textAt(app, 'teacher-home-lesson-when')).toMatch(/^Идёт до \d\d:\d\d3 ученика$/);
    expect(textAt(app, 'teacher-home-open-board')).toBe('Перейти к занятию');
    expect(textAt(app, 'teacher-home-live')).toMatch(/^до \d\d:\d\dОткрытое занятие/);
    await tap(app, '#teacher-home-live-les_live');
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons/les_live');
    expect(textAt(app, 'lesson-board-app-bar-back').trim()).toBe('Обзор');
  });
});

describe('«ДЗ» of a student', () => {
  it('names the tab by what it holds and marks the homework that waits', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    const shown = plain(visibleText(app));
    expect(shown).toMatch(/ДЗ · \d/);
    // (The hint names the check by the AI.)
    expect(shown).not.toMatch(/Проверка(?! ИИ)/);
    expect(textAt(app, 'review-waiting-hw_ilya_uncertain')).toMatch(/^на проверку · \d номер/);
    // Red numbers alone are no reason.
    expect(hasTestId(app, 'review-waiting-hw_ilya_overdue')).toBe(false);
  });

  it('leads to the lesson whose numbers wait, on a phone and on a tablet', async () => {
    for (const arrange of [undefined, onTablet]) {
      const app = await visit({ as: ANNA, url: '/teacher/students/usr_sasha/review', arrange });
      expect(textAt(app, 'review-lesson-waits')).toBe('Номер с занятия ждёт отметки1');
      await tap(app, '#review-lesson-waits');
      await app.settle();
      expect(app.path().split('?')[0]).toBe('/teacher/lessons/les_held_coled');
      await app.unmount();
    }
  });

  it('says why a colleague’s homework cannot be edited, once it is open', async () => {
    // The first press on the grey button of a folded card is in people-round2-teacher.test.tsx.
    const app = await visit({ as: IGOR, url: '/teacher/students/usr_sasha/review' });
    const why = () => plain(visibleText(app)).split('Изменить может только выдавший').length - 1;
    expect(why()).toBe(0);
    const [toggle] = all(app.screen.container as unknown as HostNode, (node) => /^review-assignment-toggle-/.test(String(node.props.testID ?? '')));
    await press(app, toggle!, 'the first homework');
    await app.settle();
    expect(why()).toBe(1);
    // His three numbers are three rows: «Все номера» would lead to the same ones, as on the pupil's page.
    const id = String(toggle!.props.testID).replace('review-assignment-toggle-', '');
    expect(hasTestId(app, `review-all-numbers-${id}`)).toBe(false);
  });

  it('the AI’s word goes once the teacher has marked otherwise; the marks are in words in the row and in the sheet', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    await tap(app, '#review-assignment-toggle-hw_ilya_uncertain');
    await app.settle();
    expect(textAt(app, 'review-number-open-num_211')).toBe('211ИИ не уверен');
    expect(textAt(app, 'review-number-status-num_211')).toBe('решенос ошибкамине решено');
    await tap(app, '#review-number-status-num_211-YELLOW');
    await app.settle();
    // His own mark is the lit button: it is not written a second time, but it is spoken.
    expect(textAt(app, 'review-number-open-num_211')).toBe('211');
    expect(stateOf(byTestId(app, 'review-number-status-num_211-YELLOW')).checked).toBe(true);
    expect(labelOf(app, 'review-number-open-num_211')).toBe('№ 211. с ошибками');
    await tap(app, '#review-number-open-num_211');
    await app.settle();
    expect(textAt(app, 'review-number-sheet-status-num_211')).toBe('решенос ошибкамине решено');
    await tap(app, '#review-number-sheet-status-num_211-YELLOW');
    await app.settle();
    expect(textAt(app, 'review-number-sheet-cleared-num_211')).toBe('Отметка снятаВернуть');
  });
});

describe('a new lesson', () => {
  it('warns that the time is taken and lets it be made; the speed says of how many', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya' });
    expect(textAt(app, 'lesson-new-speed')).toMatch(/^\d+ из 10$/);
    expect(hasTestId(app, 'lesson-new-busy')).toBe(false);
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    await app.settle();
    // Every lesson in the way is named, several in lines of their own (round 3).
    expect(textAt(app, 'lesson-new-busy')).toMatch(/^В это время у вас:\s.+, \d\d:\d\d–\d\d:\d\d/);
    expect(stateOf(byTestId(app, 'lesson-new-submit')).disabled).not.toBe(true);
    // …and the way out stands under them: a press puts the free time into the field.
    const free = /^Свободно с (\d\d:\d\d)$/.exec(textAt(app, 'lesson-new-busy-free'))?.[1];
    expect(free).toBeDefined();
    await tap(app, '#lesson-new-busy-free');
    await app.settle();
    expect(textAt(app, 'lesson-new-starts-at')).toContain(free);
    expect(hasTestId(app, 'lesson-new-busy')).toBe(false);
  });
});

describe('the back link', () => {
  const linkOf = (app: AppHandle, bar: string) => textAt(app, `${bar}-back`).trim();

  it('names the page it leads to, also after the tabs of the card have replaced one another', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await tap(app, '#student-open-usr_ilya');
    await app.settle();
    expect(linkOf(app, 'student-card-app-bar')).toBe('Ученики');
    await tap(app, 'tab:Выдать');
    await app.settle();
    expect(linkOf(app, 'student-card-app-bar')).toBe('Ученики');
    // A page over the card: another pushed screen lies under it.
    await tap(app, '#assign-pick-ai');
    await app.settle();
    expect(linkOf(app, 'draft-new-app-bar')).toBe('Назад');
  });

  it('does not name a section it does not lead to: under a lesson opened by a link is the overview', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    expect(linkOf(app, 'lesson-board-app-bar')).toBe('Обзор');
    await tap(app, '#lesson-board-app-bar-back');
    await app.settle();
    expect(app.path().split('?')[0]).toBe('/teacher');
  });
});
