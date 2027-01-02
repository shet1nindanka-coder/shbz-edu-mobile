// The sync of 23.12.2026, evening, in the planner's area (docs/spec/98-sync-contract.md R17, R20, R28, §3.7; 97-sync-staff §2.6 –
// §2.8): a homework draft from the chooser to the undo of its issue, the AI edit, «Черновики ДЗ» with the fold. Driven through
// the UI on the mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const NEW_TEACHER = 'teacher3@example.com';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
/** What the parts of it are called for a screen reader: a line of facts («Черновик · ученик его не видит») draws its dots, they are no text. */
const saidIn = (app: AppHandle, id: string): string =>
  plain(all(byTestId(app, id)!, (node) => typeof node.props.accessibilityLabel === 'string').map((node) => String(node.props.accessibilityLabel)).join(' | '));
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const isDisabled = (app: AppHandle, id: string): boolean => ((byTestId(app, id)?.props.accessibilityState ?? {}) as { disabled?: boolean }).disabled === true;
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));

/** Lets a bottom sheet (or an action sheet, which runs the chosen action once it is closed) slide. */
async function slide(app: AppHandle): Promise<void> {
  await app.advance(400);
  await app.settle();
}

/** `advance` moves at most as far as one press may wait: the timers of a notice are longer. */
async function wait(app: AppHandle, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 1000) await app.advance(Math.min(left, 1000));
  await app.settle();
}

describe('«Новое ДЗ» by hand, and the draft it makes (97-sync-staff §2.6, §2.7)', () => {
  it('chooser → form → draft → remove and put back → issue → undo → issue: one homework, one issue button', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans' });
    await tap(app, '#drafts-new');
    await app.settle();
    // The field has room for a shorter wording than the site's, which stays the spoken one.
    expect(String(byTestId(app, 'draft-targets-search')?.props.placeholder)).toBe('Кому ДЗ — имя или логин');
    expect(String(byTestId(app, 'draft-targets-search')?.props.accessibilityLabel)).toBe('Кому ДЗ — имя или логин ученика');
    await tap(app, '#draft-targets-student-usr_timur');
    await app.settle();
    // The student stands in the field, not under the title; back still leads to the list.
    expect(textAt(app, 'draft-new-student')).toBe('ТНТимур Новиков');
    expect(textAt(app, 'draft-new-one-more')).toBe('Ещё ученику');
    expect(textAt(app, 'draft-new-app-bar')).toBe('Черновики ДЗНовое ДЗ');
    // Without a deadline the button asks for it and opens the date (round 2 of the test people).
    expect(hasTestId(app, 'draft-new-submit')).toBe(false);
    // A deadline takes the end of the picked day by itself.
    await tap(app, '#draft-new-set-deadline');
    await tap(app, 'button:Сегодня');
    await tap(app, 'button:Готово');
    await slide(app);
    expect(textAt(app, 'draft-new-total')).toBe('всего до срока ≈ 30 мин');
    // The AI needs nothing more; by hand there has to be a number.
    expect(isDisabled(app, 'draft-new-submit')).toBe(false);
    await tap(app, 'radio:Выбрать вручную');
    expect(hasTestId(app, 'draft-new-daily-minutes')).toBe(false);
    // Pressed without one, the button says so over itself (round 4 of the test people: grey, it said nothing).
    expect(isDisabled(app, 'draft-new-submit')).toBe(false);
    await tap(app, '#draft-new-submit');
    expect(textAt(app, 'draft-new-ask')).toBe('Отметьте номера галочкой');
    for (const number of ['113', '112']) await tap(app, `#draft-new-numbers-number-${number}`);
    // In the order of the presses, each a button of its own.
    expect(idsOf(app, /^draft-new-selected-/)).toEqual(['draft-new-selected-113', 'draft-new-selected-112']);
    expect(hasTestId(app, 'draft-new-error')).toBe(false);

    const create = jest.spyOn(app.runtime.api.planner, 'createHomeworkPlan');
    await tap(app, '#draft-new-submit');
    await app.settle();
    expect(create).toHaveBeenCalledWith({ deadlineAt: expect.any(String), studentIds: ['usr_timur'], dailyMinutes: 30, numberIds: ['num_113', 'num_112'] });
    expect(app.path()).toMatch(/^\/teacher\/homework-plans\/hp_/);
    expect(textAt(app, 'draft-board-app-bar')).toContain('ДЗ · Линейные уравнения');
    expect(saidIn(app, 'draft-board-app-bar')).toContain('Черновик · ученик его не видит');
    // In the order the student will see them.
    expect(idsOf(app, /^draft-tile-/)).toEqual(['draft-tile-num_112', 'draft-tile-num_113']);
    // One student — one button that issues: no second «Выдать» on his card.
    expect(textAt(app, 'draft-issue-all')).toBe('Выдать ДЗ');
    expect(idsOf(app, /^draft-participant-issue-/)).toEqual([]);

    await tap(app, '#draft-item-remove-num_112');
    await app.settle();
    expect(idsOf(app, /^draft-tile-/)).toEqual(['draft-tile-num_113']);
    expect(textAt(app, 'draft-removed')).toContain('№ 112 убран из набора');
    await tap(app, '#draft-undo-remove');
    await app.settle();
    expect(idsOf(app, /^draft-tile-/)).toEqual(['draft-tile-num_112', 'draft-tile-num_113']);
    // The number that came back is the shown one again.
    expect(hasTestId(app, 'draft-item-num_112')).toBe(true);
    // Not a clock but the next step takes the line away (round 5): five seconds were over before the phone was out of the pocket.
    await tap(app, '#draft-item-remove-num_112');
    await wait(app, 20_000);
    expect(hasTestId(app, 'draft-removed')).toBe(true);
    await tap(app, '#draft-tile-num_113');
    expect(hasTestId(app, 'draft-removed')).toBe(false);

    await tap(app, '#draft-issue-all');
    await app.settle();
    expect(textAt(app, 'draft-notice')).toMatch(/^ДЗ выдано: Тимур \S+, 1 номер, до \S+, \d+ \S+, \d\d:\d\d/);
    expect(saidIn(app, 'draft-board-app-bar')).toMatch(/Выдано · срок: /);
    expect(hasTestId(app, 'draft-issue-all')).toBe(false);
    expect(idsOf(app, /^draft-(item-remove|participant-add|participant-ai)-/)).toEqual([]);
    const homeworks = () => app.mock.backend.store.homeworks.by('studentId', 'usr_timur').length;
    const issued = homeworks();
    await tap(app, '#draft-notice-undo');
    await app.settle();
    expect(homeworks()).toBe(issued - 1);
    expect(textAt(app, 'draft-notice')).toBe('Выдача отменена — это снова черновик, ученик его не видит.');
    expect(saidIn(app, 'draft-board-app-bar')).toContain('Черновик · ученик его не видит');

    // Issued again: after 20 s only the words are left.
    await tap(app, '#draft-issue-all');
    await app.settle();
    expect(hasTestId(app, 'draft-notice-undo')).toBe(true);
    await wait(app, 20_000);
    expect(hasTestId(app, 'draft-notice-undo')).toBe(false);
    expect(hasTestId(app, 'draft-notice')).toBe(true);
    // «ДЗ ученика» opens that very homework.
    const assignment = app.mock.backend.store.homeworks.by('studentId', 'usr_timur').at(-1)!;
    const participant = idsOf(app, /^draft-participant-homework-/)[0]!;
    await tap(app, `#${participant}`);
    await app.settle();
    expect(app.path()).toContain('/teacher/students/usr_timur/review');
    expect(hasTestId(app, `review-assignment-toggle-${assignment.id}`)).toBe(true);
  });

  it('several students of a lesson: check rows, the bank without marks; without the AI only the manual way', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/new?lessonId=les_g4' });
    expect(saidIn(app, 'draft-new-app-bar')).toContain('По итогам занятия «Открытое занятие · Квадратные функции»');
    // The students of a lesson are not «changed» here.
    expect(hasTestId(app, 'draft-new-student')).toBe(false);
    expect(String(byTestId(app, 'draft-new-students')?.props.accessibilityLabel)).toBe('Ученики');
    expect(idsOf(app, /^draft-new-student-/)).toHaveLength(3);
    await tap(app, 'radio:Выбрать вручную');
    // Nobody's mark is said about several students.
    const cards = idsOf(app, /^draft-new-numbers-number-/);
    expect(cards.length).toBeGreaterThan(0);
    for (const id of cards) expect(String(byTestId(app, id)?.props.accessibilityLabel)).not.toMatch(/отмечено|решено/);

    const off = await visit({ as: ANNA, url: '/teacher/homework-plans/new?studentId=usr_ilya', arrange: ({ mock }) => void mock.backend.store.patchSettings({ aiEnabled: false }) });
    expect(textAt(off, 'draft-new-ai-unavailable')).toBe('ИИ-подбор сейчас недоступен — выберите номера вручную.');
    expect(hasTestId(off, 'draft-new-mode')).toBe(false);
    // What is counted already is folded after the others, locked, and says why. The grid stands on his own topic, as «Выдать» does.
    expect(textAt(off, 'draft-new-numbers-topic')).not.toContain('Линейные уравнения');
    const free = idsOf(off, /^draft-new-numbers-number-/);
    await tap(off, '#draft-new-numbers-counted-toggle');
    const counted = idsOf(off, /^draft-new-numbers-number-/).filter((id) => !free.includes(id));
    expect(counted.length).toBeGreaterThan(0);
    for (const id of counted) expect(isDisabled(off, id)).toBe(true);
    expect(visibleText(off)).toContain('Уже засчитан ученику — повторно в ДЗ не выдаётся');
  });
});

describe('«Изменить с ИИ» of a draft (98 R21)', () => {
  it('opens on the edit by request; «Подобрать заново» warns; the sheet of the student comes back', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_ready' });
    const regenerate = jest.spyOn(app.runtime.api.planner, 'regenerateParticipant');
    await tap(app, '#draft-participant-toggle-lp_hp_ready_ilya');
    await slide(app);
    await tap(app, '#draft-participant-ai-lp_hp_ready_ilya');
    await slide(app);
    expect(hasTestId(app, 'draft-participant-sheet')).toBe(false);
    expect(plain(visibleText(app))).toContain('Изменить с ИИ · Илья Смирнов');
    // Nothing asked — nothing to send; there is no «Добавить к набору».
    expect(isDisabled(app, 'lesson-ai-pick-submit')).toBe(true);
    expect(visibleText(app)).not.toContain('Добавить к набору');
    await tap(app, 'radio:Подобрать заново');
    expect(textAt(app, 'lesson-ai-pick-replace-warning')).toBe('Весь набор заменится новым.');
    await tap(app, 'radio:Изменить по просьбе');
    await tap(app, '#lesson-ai-pick-note');
    await app.rntl.fireEvent.changeText(app.screen.getByTestId('lesson-ai-pick-note'), 'убери 010214');
    await tap(app, '#lesson-ai-pick-submit');
    await slide(app);
    expect(regenerate).toHaveBeenCalledWith('hp_ready', 'lp_hp_ready_ilya', { teacherNote: 'убери 010214', edit: true });
    expect(hasTestId(app, 'draft-participant-sheet')).toBe(true);
    await wait(app, 9000);
    expect(idsOf(app, /^draft-tile-/)).toEqual(['draft-tile-num_010211', 'draft-tile-num_010212', 'draft-tile-num_010213']);
  });
});

describe('«Черновики ДЗ» (98 §3.5, R18)', () => {
  it('names the only student, folds what is issued to everybody and reads it when opened', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans' });
    const list = jest.spyOn(app.runtime.api.planner, 'listHomeworkPlans');
    expect(plain(textOf(byTestId(app, 'draft-card-hp_solo')!))).toMatch(/^Илья СмирновЛогарифмические уравнения.+4 номера$/);
    expect(plain(textOf(byTestId(app, 'draft-card-hp_issued')!))).toMatch(/^Артём, ПолинаЗакрепление занятия.+1\/2$/);
    expect(plain(textOf(byTestId(app, 'draft-card-hp_past')!))).toContain('просрочено');
    expect(hasTestId(app, 'draft-card-hp_full')).toBe(false);
    expect(textAt(app, 'drafts-issued-toggle')).toBe('Выданные (1)');
    await tap(app, '#drafts-issued-toggle');
    await app.settle();
    expect(list).toHaveBeenLastCalledWith({ drafts: 30, issued: 30 });
    expect(hasTestId(app, 'draft-card-hp_full')).toBe(true);
    await tap(app, '#drafts-issued-toggle');
    expect(hasTestId(app, 'draft-card-hp_full')).toBe(false);
  });

  it('says what is kept here and where the issued ones lie, and offers the way to the first one', async () => {
    const app = await visit({ as: NEW_TEACHER, url: '/teacher/homework-plans' });
    expect(textAt(app, 'drafts-empty')).toBe('Здесь ДЗ, которые вы ещё не выдали. Выданные — у ученика, в «ДЗ»');
    expect(hasTestId(app, 'drafts-issued-toggle')).toBe(false);
    expect(hasTestId(app, 'drafts-new')).toBe(true);
  });
});

describe('the lesson board and the schedule around the start (98 R27, R29)', () => {
  it('the entry window: «Вход открыт · начало через 4 мин», the day is in the header', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/lessons/les_ilya_tomorrow',
      arrange: ({ mock }) => void mock.backend.store.lessons.update('les_ilya_tomorrow', { startsAt: new Date(Date.now() + 4 * 60_000 + 30_000).toISOString() }),
    });
    expect(textAt(app, 'lesson-board-kicker')).toMatch(/^Вход открыт · начало через [45] мин$/);
    expect(textAt(app, 'lesson-board-app-bar')).toMatch(/сегодня, \d{2}:\d{2}–\d{2}:\d{2}/);
  });

  /** Leaves the teacher only what stands on the day the app starts on. */
  const onlyToday = ({ mock }: Pick<AppHandle, 'mock'>): void => {
    const { store } = mock.backend;
    for (const lesson of store.lessons.all()) {
      if (lesson.kind === 'LESSON' && (lesson.startsAt === null || lesson.startsAt.slice(0, 10) > '2026-11-16')) store.lessons.delete(lesson.id);
    }
  };

  const lessonsIn = (app: AppHandle, id: string): string[] =>
    all(byTestId(app, id)!, (node) => /^staff-schedule-lesson-/.test(String(node.props.testID ?? ''))).map((node) => String(node.props.testID).replace('staff-schedule-lesson-', ''));

  it('every lesson ahead is in the picked day: the list has them all the same (102 · 1.9)', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule', arrange: onlyToday });
    const ahead = ['les_live', 'les_dasha_soon'];
    expect(lessonsIn(app, 'staff-schedule-day-panel')).toEqual(expect.arrayContaining(ahead));
    expect(lessonsIn(app, 'staff-schedule-upcoming')).toEqual(expect.arrayContaining(ahead));
  });

  it('the same day on a tablet: today stands in both panels', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/schedule',
      arrange: (handle) => {
        const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
        const window = { width: 1024, height: 768, scale: 2, fontScale: 1 };
        Dimensions.set({ window, screen: window });
        onlyToday(handle);
      },
    });
    expect(lessonsIn(app, 'staff-schedule-upcoming')).toEqual(expect.arrayContaining(['les_live', 'les_dasha_soon']));
    expect(hasTestId(app, 'staff-schedule-upcoming-empty')).toBe(false);
  });

  it('nothing ahead after lessons that were: «Впереди занятий нет.»', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/schedule',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        for (const lesson of store.lessons.all()) {
          if (lesson.kind === 'LESSON' && (lesson.startsAt === null || lesson.startsAt.slice(0, 10) >= '2026-11-16')) store.lessons.delete(lesson.id);
        }
      },
    });
    expect(textAt(app, 'staff-schedule-upcoming-empty')).toBe('Впереди занятий нет.');
  });

  it('own and others\' lessons are two titled parts of one card; the day stands at its first row, with both times of the lesson', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    const parts = idsOf(app, /^staff-schedule-part-/);
    expect(parts).toEqual(['staff-schedule-part-own', 'staff-schedule-part-other']);
    expect([textAt(app, parts[0]!), textAt(app, parts[1]!)]).toEqual(['Мои занятия', 'Можно вести']);
    const first = (part: string) => plain(textOf(all(byTestId(app, 'staff-schedule-upcoming')!, (node) => node.props.testID === `staff-schedule-lesson-${part}`)[0]!));
    expect(first(lessonsIn(app, 'staff-schedule-upcoming')[0]!)).toMatch(/^Сегодня\d{2}:\d{2}до \d{2}:\d{2}/);
    // In a day that has others' lessons too «Вы ведёте» tells hers apart.
    expect(plain(visibleText(app))).toContain('Вы ведёте');
  });
});
