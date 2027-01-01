// The main forms, submitted once each through the UI, on the real mock server: what the screen shows while
// the request runs, after it succeeded, and after the deferred jobs (AI check, plan generation) finished.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit, wait } from './support/drive';
import { device } from './support/fakes';
import { pickLessonStartToday } from './support/planner';
import { keepPickedPhotosWhole, openQuestion, showHomeworkNumber } from './support/student';
import { textOf } from './support/tree';

// Without it every picked photo fails to re-encode, and there is nothing to hand in (`student-work.test.tsx`).
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: {
    manipulate: (uri: string) => ({
      resize: () => undefined,
      release: () => undefined,
      renderAsync: async () => ({ saveAsync: async () => ({ uri, width: 1200, height: 1600 }), release: () => undefined }),
    }),
  },
}));
jest.mock('../src/services/photos/file-size', () => ({ getLocalFileSize: async () => 240_000 }));

const ANNA = 'teacher@example.com';
const ILYA = 'ilya@example.com';
const DEV = 'dev@example.com';
/** The dashed «add» tile at the end of the row of a homework's photos. */
const ADD_PHOTO = '#homework-photos-grid-add';
const PHOTO = { uri: 'file:///data/user/0/cache/ImagePicker/solution.jpg', name: 'solution.jpg', mimeType: 'image/jpeg', size: 240_000 };

describe('teacher forms', () => {
  it('creates a student and shows the credentials', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await tap(app, '#students-add');
    await tap(app, '#create-student-submit'); // empty form: validation
    // Only the first and last name are typed; the login «фамилия.имя» and the password fill themselves.
    await fill(app, '#create-student-first-name', 'Ученик');
    await fill(app, '#create-student-last-name', 'Новый');
    await fill(app, '#create-student-password', 'secret-pass-9');
    await tap(app, '#create-student-submit');
    expect(hasTestId(app, 'credentials-sheet')).toBe(true);
    await tap(app, '#credentials-copy');
    await tap(app, '#credentials-share');
    await tap(app, '#credentials-done');
    expect(visibleText(app)).toContain('Ученик Новый');
  });

  it('refuses a login that is taken', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await tap(app, '#students-add');
    await fill(app, '#create-student-first-name', 'Дубль');
    await fill(app, '#create-student-last-name', 'Дублев');
    // A login typed by hand is not replaced by a free one: a taken one is refused.
    await fill(app, '#create-student-login', 'ilya@example.com');
    await fill(app, '#create-student-password', 'secret-pass-9');
    await tap(app, '#create-student-submit');
    expect(hasTestId(app, 'create-student-sheet')).toBe(true);
    expect(visibleText(app)).toContain('Ученик с таким логином уже существует');
  });

  it('opens the actions of a student: login and password reset, no deletion', async () => {
    // A row of the list is one pressable element: it opens the student card, whose «⋯» menu holds the
    // login to copy and the password reset. Deleting a student is the developer's (`/developer/accounts`).
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await tap(app, '#student-open-usr_timur');
    expect(app.path()).toBe('/teacher/students/usr_timur');
    await tap(app, '#student-card-menu');
    expect(hasTestId(app, 'student-menu-login')).toBe(true);
    await tap(app, '#student-menu-reset');
    expect(hasTestId(app, 'reset-password-sheet')).toBe(true);
    const again = await visit({ as: ANNA, url: '/teacher/students/usr_timur' });
    await tap(again, '#student-card-menu');
    expect(hasTestId(again, 'student-menu-delete')).toBe(false);
  });

  it('records a parent call (reached, then not reached) and opens the history', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls' });
    await tap(app, '#call-record-usr_kirill');
    await fill(app, '#call-record-comment', 'Обсудили пропуски и план на неделю.');
    await tap(app, '#call-record-save');
    await tap(app, '#call-record-usr_artem');
    await tap(app, 'radio:Не дозвонились');
    await tap(app, '#call-record-save');
    // A teacher's row opens one sheet: the form, and the student's earlier calls under it.
    await tap(app, '#call-record-usr_kirill');
    expect(hasTestId(app, 'call-record-sheet')).toBe(true);
    expect(hasTestId(app, 'call-history-list')).toBe(true);
  });

  it('assigns a homework: topic, numbers, deadline, title', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_timur/assign' });
    await tap(app, '#assign-submit'); // nothing chosen yet
    await tap(app, '#assign-topic');
    await tap(app, 'menuitem:Квадратные функции');
    await tap(app, '#assign-number-204');
    await tap(app, '#assign-number-207');
    await tap(app, '#assign-deadline');
    await tap(app, 'button:Сегодня');
    await tap(app, 'button:Готово');
    await tap(app, '#assign-title-open');
    await fill(app, '#assign-title-input', 'Проверочное ДЗ');
    await tap(app, '#assign-title-done');
    await tap(app, '#assign-submit');
    await tap(app, 'tab:Проверка');
    expect(visibleText(app)).toContain('Проверочное ДЗ');
  });

  it('asks the AI to pick the homework numbers', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/assign' });
    await tap(app, '#assign-pick-ai');
    await wait(app, 60_000, 'assign: after the AI pick had time to finish');
  });

  it('reviews a homework: sets a number status, opens the history, cancels the homework', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    await tap(app, '#review-assignment-toggle-hw_ilya_uncertain');
    // The unfolded card lists the numbers that wait for the teacher, each with the three marks.
    await tap(app, '#review-number-status-num_211-RED');
    // Everything else about a number is in the window its row or its tile opens.
    await tap(app, '#review-tile-num_207');
    await tap(app, '#review-number-diagnostics-num_207');
    await tap(app, '#review-number-footer-done');
    await wait(app, 1000, 'number: the window has left');
    await tap(app, '#review-tile-num_204');
    await tap(app, '#review-number-history-num_204');
    expect(hasTestId(app, 'progress-history-sheet')).toBe(true);
    const again = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    // «Отменить ДЗ» is in the «⋯» of the card head (the issuer's right).
    await tap(again, '#review-more-actions-hw_ilya_uncertain');
    await tap(again, '#review-more-sheet-hw_ilya_uncertain-cancel');
    await wait(again, 1000, 'cancel: the menu has left');
    expect(hasTestId(again, 'cancel-homework-dialog')).toBe(true);
    await tap(again, 'button:Не отменять');
    await tap(again, '#review-completed-toggle');
    await wait(again, 1000, 'cancel: the question has left');
    await tap(again, '#student-card-menu');
    await tap(again, '#review-lesson-mode');
  });

  it('composes an individual lesson with an AI plan and marks the results', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya' });
    await fill(app, '#lesson-new-title', 'Разбор линейных уравнений');
    await tap(app, '#lesson-new-duration-plus');
    // Every lesson start needs a time (93-sync-lessons §2.5.3).
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    // No topic picker (site 01.12.2026): the topic is written in words in the comment for the AI.
    await tap(app, '#lesson-new-speed');
    await tap(app, 'menuitem:9');
    await fill(app, '#lesson-new-note', 'Линейные уравнения, упор на задачи с дробями.');
    await tap(app, '#lesson-new-submit');
    expect(app.path()).toMatch(/^\/teacher\/lessons\/les_/);
    // The plan is generated by a deferred job of the mock server.
    await wait(app, 60_000, 'lesson board: after the plan was generated');
    const option = (result: string) => app.screen.getAllByTestId(new RegExp(`^lesson-item-result-.+-${result}$`))[0]!.props.testID as string;
    await tap(app, `#${option('SOLVED')}`);
    await tap(app, `#${option('PARTIAL')}`);
    await tap(app, '#lesson-board-menu');
  });

  // Groups are gone (site 27.11.2026): a lesson for several students is an open lesson of the schedule, and its
  // leader asks the AI for each signed-up student's set from that student's card on the board.
  it('composes the sets of an open lesson with the AI, one student at a time', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_open_avail' });
    const pending = app.mock.planner.getLessonBoard('les_open_avail');
    await app.advance(3_000);
    const board = await pending;
    const empty = board.participants.filter((row) => row.items.length === 0).slice(0, 2);
    expect(empty).toHaveLength(2);
    for (const [index, participant] of empty.entries()) {
      await tap(app, `#lesson-participant-toggle-${participant.id}`);
      await wait(app, 400, 'open lesson board: the card is open');
      expect(await tap(app, `#lesson-participant-ai-${participant.id}`)).toBe(true);
      await wait(app, 400, 'open lesson board: the AI sheet slid up');
      // Topics the two still have numbers of: the pick keeps to the topic the comment means.
      await fill(app, '#lesson-ai-pick-note', index === 0 ? 'Показательные уравнения' : 'Логарифмы, уровень 1');
      await tap(app, '#lesson-ai-pick-submit');
      await wait(app, 400, 'open lesson board: the AI sheet closed');
    }
    await wait(app, 5_000, 'open lesson board: while the plans are generated');
    await wait(app, 120_000, 'open lesson board: after the plans were generated');
    const after = app.mock.planner.getLessonBoard('les_open_avail');
    await app.advance(3_000);
    const planned = (await after).participants.filter((row) => empty.some((picked) => picked.id === row.id));
    expect(planned.every((row) => row.items.length > 0)).toBe(true);
  });

  it('composes a lesson by hand (no plan)', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya' });
    // One form for the AI pick and the manual choice (the site's `SoloLessonComposeForm`): the switch, then
    // the one number grid of the platform (94 R18).
    await tap(app, 'radio:Выбрать вручную');
    await tap(app, '#lesson-new-numbers-topic');
    await tap(app, 'menuitem:Линейные уравнения');
    // 112 counts as done and 118 is in a homework of his: each under its fold (round 9), and the second is open where nothing else is left
    // (round 10).
    await tap(app, '#lesson-new-numbers-counted-toggle');
    await tap(app, '#lesson-new-numbers-number-112');
    await tap(app, '#lesson-new-numbers-number-118');
    await tap(app, '#lesson-new-duration-plus');
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    await tap(app, '#lesson-new-submit');
    expect(app.path()).toMatch(/^\/teacher\/lessons\/les_/);
    await wait(app, 5_000, 'manual lesson board');
  });

  it('works on a lesson board: adds a number, removes one, schedules, finishes', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(app, '#lesson-participant-toggle-lp_les_live_artem');
    await tap(app, '#lesson-participant-add-lp_les_live_artem');
    await tap(app, '#lesson-board-menu');
    const board = await visit({ as: ANNA, url: '/teacher/lessons/les_unscheduled' });
    await pickLessonStartToday(board, '#lesson-schedule-value');
    await tap(board, '#lesson-schedule-submit');
  });

  it('creates a homework draft from a lesson, waits for the plan and issues it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/new?lessonId=les_g4' });
    await tap(app, '#draft-new-deadline');
    await tap(app, 'button:Сегодня');
    await tap(app, 'button:Готово');
    await tap(app, '#draft-new-daily-minutes-plus');
    await fill(app, '#draft-new-note', 'Закрепить вершину параболы.');
    await tap(app, '#draft-new-submit');
    await wait(app, 5_000, 'homework draft: while the plan is generated');
    await wait(app, 120_000, 'homework draft: after the plan was generated');
    const ready = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_ready' });
    await tap(ready, '#draft-participant-toggle-lp_hp_ready_ilya');
    await tap(ready, '#draft-issue-all');
    await wait(ready, 5_000, 'homework draft: after issuing');
    await tap(ready, '#draft-board-menu');
  });
});

describe('student forms', () => {
  it('saves a note to a number of a homework and of the theory', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_open' });
    await openQuestion(app, '302');
    await fill(app, '#number-note-302', 'Не понял, как искать промежутки. Спросить на уроке.');
    await wait(app, 5_000, 'homework: after the note was saved');
    const number = await visit({ as: ILYA, url: '/student/numbers/118' });
    const input = number.screen.queryAllByPlaceholderText(/./)[0];
    if (input) await number.rntl.fireEvent.changeText(input, 'Разобрать ещё раз.');
    await wait(number, 5_000, 'number: after the note was saved');
  });

  it('keeps a note typed without a connection and sends it later', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_open' });
    const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
    await app.rntl.act(async () => setSimulatedOffline(true));
    await showHomeworkNumber(app, '305'); // the homework shows the card of one number
    await openQuestion(app, '305');
    await fill(app, '#number-note-305', 'Заметка без сети.');
    await wait(app, 5_000, 'homework: note typed offline');
    await app.rntl.act(async () => setSimulatedOffline(false));
    await wait(app, 5_000, 'homework: back online');
  });

  it.each(['#photo-source-library', '#photo-source-camera'])('attaches a photo from %s and starts the AI check', async (source) => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_soon' });
    device().picker.nextAssets = [PHOTO];
    await tap(app, ADD_PHOTO);
    await tap(app, source);
    await keepPickedPhotosWhole(app);
    await wait(app, 3_000, 'homework: after the upload');
    await tap(app, '#homework-check-start');
    await wait(app, 2_000, 'homework: check queued');
    await wait(app, 20_000, 'homework: check running');
    await wait(app, 120_000, 'homework: check finished');
  });

  it('cancels the photo picker, is refused the camera, deletes a photo', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_today' });
    await tap(app, ADD_PHOTO);
    await tap(app, '#photo-source-library'); // the user cancels: nextAssets is null
    // The add tile is busy («Готовим фото…») until the system picker has left the screen.
    await wait(app, 1_000, 'homework: the cancelled picker has left the screen');
    device().picker.cameraPermission = false;
    await tap(app, ADD_PHOTO);
    await tap(app, '#photo-source-camera');
    await wait(app, 1_000, 'homework: the camera was refused');
    expect(hasTestId(app, 'homework-photos-pick-problem')).toBe(true);
    const again = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_today' });
    await tap(again, 'button:Удалить фото');
    await wait(again, 8_000, 'homework: after the undo window of a deleted photo');
  });

  it('opens a photo of a homework in the viewer', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_open' });
    await tap(app, 'imagebutton:Открыть фото');
  });

  it.each(['polina@example.com', 'artem@example.com'] as const)('hands in a photo for a number of the live lesson as %s', async (as) => {
    const app = await visit({ as, url: '/student/lesson' });
    device().picker.nextAssets = [PHOTO];
    const submit = app.screen.queryAllByRole('button').find((node) => /lesson-item-submit|lesson-submit/.test(String(node.props.testID)));
    if (submit) {
      await app.rntl.fireEvent.press(submit);
      await app.settle();
      if (hasTestId(app, 'photo-source-library')) await tap(app, '#photo-source-library');
    }
    await wait(app, 3_000, 'live lesson: after handing in');
    await wait(app, 120_000, 'live lesson: after the check');
  });

  it('watches a lesson begin (the lesson of Dasha starts three minutes after the seed)', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/student/lesson' });
    await wait(app, 4 * 60_000, 'lesson: after it started');
    await wait(app, 60 * 60_000, 'lesson: an hour later');
  });
});

describe('developer forms', () => {
  it('edits and deletes the LaTeX condition and answer of a number', async () => {
    const app = await visit({ as: DEV, url: '/developer/topics/top_linear/numbers/118' });
    await fill(app, '#latex-condition-input', 'Решите уравнение $\\frac{2x-1}{3} = x + 5$ и запишите корень.');
    const save = ['#latex-condition-save', 'button:Сохранить'].find((selector) => (selector.startsWith('#') ? hasTestId(app, selector.slice(1)) : true));
    if (save) await tap(app, save);
    // A phone shows one editor at a time; «Условие | Ответ» in the header switches (both keep their draft).
    await tap(app, 'tab:Ответ');
    await fill(app, '#latex-answer-input', '$x = -16$');
    await tap(app, 'tab:Условие');
    await fill(app, '#latex-condition-input', 'Сломанная формула $\\frac{1}{$');
    // Deleting is in the «⋯» of the number (95-sync-developer C10): the editor of the value opens with its question.
    for (const part of ['answer', 'condition']) {
      await tap(app, '#number-actions');
      await wait(app, 500, 'number: the actions slid up');
      await tap(app, `#number-actions-sheet-${part}`);
      await wait(app, 500, 'number: the question opened');
      expect(hasTestId(app, `latex-${part}-confirm`)).toBe(true);
      await tap(app, 'button:Да, удалить');
      await wait(app, 2_000, 'number: the value was deleted');
      expect(hasTestId(app, `latex-${part}-success`)).toBe(true);
    }
    // Nothing is saved any more: the «⋯» has the same three rows, and the two deletions say why they are grey (99 §6.4).
    await tap(app, '#number-actions');
    await wait(app, 500, 'number: the actions slid up again');
    expect(hasTestId(app, 'number-actions-sheet-edit-topic')).toBe(true);
    for (const [part, spoken] of [['condition', 'Удалить условие. Условия пока нет'], ['answer', 'Удалить ответ. Ответа пока нет']] as const) {
      const row = byTestId(app, `number-actions-sheet-${part}`);
      expect(row?.props.accessibilityState).toMatchObject({ disabled: true });
      expect(row?.props.accessibilityLabel).toBe(spoken);
    }
  });

  // Students are shared (site 27.11.2026): a student account has no owner teacher. The form is the site's
  // `AccountCreateForm`: the role, one name field, the login and the password.
  it('creates a student and a teacher account, then opens the actions of a teacher', async () => {
    const app = await visit({ as: DEV, url: '/developer/accounts' });
    const create = jest.spyOn(app.runtime.api.accounts, 'createAccount');
    await tap(app, '#accounts-add');
    // The student is the default role.
    await fill(app, '#create-account-name', 'Новый Ученик');
    await fill(app, '#create-account-login', 'novyi.uchenik');
    await fill(app, '#create-account-password', 'secret-pass-9');
    await tap(app, '#create-account-submit');
    await wait(app, 3_000, 'accounts: the student was created');
    expect(create.mock.calls[0]?.[0]).toMatchObject({ role: 'STUDENT', name: 'Новый Ученик', login: 'novyi.uchenik' });
    expect(create.mock.calls[0]?.[0]).not.toHaveProperty('teacherId');

    const teacher = await visit({ as: DEV, url: '/developer/accounts' });
    const createTeacher = jest.spyOn(teacher.runtime.api.accounts, 'createAccount');
    await tap(teacher, '#accounts-add');
    await tap(teacher, 'radio:Учитель');
    await fill(teacher, '#create-account-name', 'Новый Преподаватель');
    await fill(teacher, '#create-account-login', 'teacher9@example.com');
    await fill(teacher, '#create-account-password', 'secret-pass-9');
    await tap(teacher, '#create-account-submit');
    await wait(teacher, 3_000, 'accounts: the teacher was created');
    expect(createTeacher.mock.calls.at(-1)?.[0]).toMatchObject({ role: 'TEACHER', login: 'teacher9@example.com' });

    const teachers = await visit({ as: DEV, url: '/developer/accounts' });
    await tap(teachers, '#accounts-toolbar-open');
    await wait(teachers, 500, 'accounts: the «что показано» sheet slid up');
    await tap(teachers, '#accounts-toolbar-option-role-teachers');
    await wait(teachers, 2_000, 'accounts: the teachers tab loaded');
    await tap(teachers, '#accounts-toolbar-done');
    await wait(teachers, 500, 'accounts: the sheet closed');
    await tap(teachers, '#account-teacher-usr_igor');
    await wait(teachers, 500, 'accounts: the teacher\'s actions slid up');
    await tap(teachers, '#teacher-actions-delete');
    await wait(teachers, 500, 'accounts: the deletion dialog opened');
    expect(hasTestId(teachers, 'delete-teacher-dialog')).toBe(true);
    const students = await visit({ as: DEV, url: '/developer/accounts' });
    await fill(students, '#accounts-toolbar-search', 'илья');
  });

  it('saves a runtime setting and sends a broadcast', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel?tab=settings' });
    const input = app.screen.queryAllByDisplayValue(/^\d+$/)[0];
    if (input) await app.rntl.fireEvent.changeText(input, '7');
    await wait(app, 1_000, 'dev panel: a setting was changed');
    const save = app.screen.queryAllByRole('button').find((node) => /save|submit/.test(String(node.props.testID)));
    if (save) {
      await app.rntl.fireEvent.press(save);
      await wait(app, 3_000, 'dev panel: after saving');
    }
    const broadcast = await visit({ as: DEV, url: '/developer/panel?tab=broadcast' });
    for (const [index, field] of broadcast.screen.queryAllByPlaceholderText(/./).entries()) {
      await broadcast.rntl.fireEvent.changeText(field, index === 0 ? 'Технические работы' : 'Сегодня в 22:00 сайт будет недоступен 10 минут.');
    }
    await wait(broadcast, 1_000, 'dev panel: broadcast typed');
    const send = broadcast.screen.queryAllByRole('button').find((node) => /send|submit/.test(String(node.props.testID)));
    if (send) {
      await broadcast.rntl.fireEvent.press(send);
      await wait(broadcast, 3_000, 'dev panel: after sending');
    }
  });
});

describe('settings', () => {
  it.each([ILYA, ANNA, DEV] as const)('%s changes the name, the theme, the hints and the language', async (as) => {
    const app = await visit({ as, url: '/settings' });
    // The name form is folded behind «Имя и пароль»; the profile card shows the saved name.
    await tap(app, '#settings-account');
    await fill(app, '#settings-name', 'Имя Изменено');
    await tap(app, '#settings-save-name');
    expect(hasTestId(app, 'settings-name-saved')).toBe(true);
    const profile = byTestId(app, 'settings-profile-row');
    expect(profile ? textOf(profile) : '').toContain('Имя Изменено');
    const prefs = await visit({ as, url: '/settings' });
    await tap(prefs, 'radio:Светлая');
    for (const node of prefs.screen.queryAllByRole('radio')) {
      if (!/^(Русский|English)$/.test(String(node.props.accessibilityLabel))) {
        await prefs.rntl.fireEvent.press(node);
        await prefs.settle();
      }
    }
    // The hints are a switch now: off, then on again.
    await tap(prefs, '#settings-hints');
    await tap(prefs, '#settings-hints');
    await wait(prefs, 500, 'settings: every theme option and the hints switch pressed');
    await tap(prefs, 'radio:English');
    await wait(prefs, 2_000, 'settings: in English');
    expect(visibleText(prefs)).toMatch(/Profile/);
    expect(visibleText(prefs)).toMatch(/Sign out/);
    expect(visibleText(prefs)).toMatch(/Theme/);
  });

  it('changes the password, and shows the limiter of the pinned account', async () => {
    // The password form is in the «Имя и пароль» sheet.
    const app = await visit({ as: ILYA, url: '/settings' });
    await tap(app, '#settings-account');
    await tap(app, '#settings-update-password'); // empty: validation
    await fill(app, '#settings-current-password', 'student123');
    await fill(app, '#settings-new-password', 'new-secret-123');
    await fill(app, '#settings-repeat-password', 'new-secret-123');
    await tap(app, '#settings-update-password');
    const egor = await visit({ as: 'egor@example.com', url: '/settings' });
    await tap(egor, '#settings-account');
    await fill(egor, '#settings-current-password', 'student123');
    await fill(egor, '#settings-new-password', 'new-secret-123');
    await fill(egor, '#settings-repeat-password', 'new-secret-123');
    await tap(egor, '#settings-update-password');
  });

  it('switches the biometric lock and the reminders on (the OS permission is granted)', async () => {
    const app = await visit({ as: ILYA, url: '/settings' });
    await tap(app, '#settings-biometric-lock');
    await tap(app, '#settings-reminder-homeworkDeadlines');
    await tap(app, '#settings-reminder-lessonStart');
    await wait(app, 3_000, 'settings: reminders scheduled');
    expect(device().notifications.scheduled.length).toBeGreaterThan(0);
    await tap(app, '#settings-clear-cache');
  });

  it('is refused the notification permission and biometry that is not enrolled', async () => {
    const app = await visit({
      as: ANNA,
      url: '/settings',
      device: (state) => {
        state.notifications.status = 'denied';
        state.biometrics.enrolled = false;
      },
    });
    for (const node of app.screen.queryAllByRole('switch')) {
      await app.rntl.fireEvent.press(node);
      await app.settle();
    }
    await wait(app, 1_000, 'settings: every switch pressed without permissions');
  });

  it('signs out', async () => {
    const app = await visit({ as: ILYA, url: '/settings' });
    await tap(app, '#settings-logout');
    if (app.path() !== '/login') await tap(app, 'button:Выйти');
    await wait(app, 2_000, 'after signing out');
    expect(app.path()).toBe('/login');
  });
});
