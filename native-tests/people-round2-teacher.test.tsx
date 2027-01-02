// What the teachers of the second walk of the test people stumbled over on the student card, driven through the UI on the mock
// server: a number is checked in one window, a doubt of the AI about a number that had a mark, the student's question, the grey
// «Изменить с ИИ», the question before a cancel, the row of the bell, «Выдать» without a deadline, what the AI has not changed.
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, press, tap, typeTestId, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const isDisabled = (node: HostNode | null): boolean => (node?.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled === true;
const isLit = (app: AppHandle, id: string): boolean => (byTestId(app, id)!.props.accessibilityState as { checked?: boolean }).checked === true;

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

describe('a number of a homework in one window', () => {
  it('shows the statement, the photos, the answer and the marks; the photo and the history come back to it; «Дальше» goes on', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/students/usr_ilya/review' });
    await tap(app, '#review-assignment-toggle-hw_ilya_open');
    await app.settle();
    // Every number is on the card at once: two to be marked, one solved.
    expect(hasTestId(app, 'review-number-open-num_302')).toBe(true);
    expect(hasTestId(app, 'review-number-open-num_305')).toBe(true);
    expect(textAt(app, 'review-tile-num_301')).toContain('301');
    expect(plain(visibleText(app))).not.toContain('Проверять нечего');

    await tap(app, '#review-number-open-num_302');
    await app.settle();
    for (const part of ['condition', 'photos', 'answer', 'sheet-status']) expect(hasTestId(app, `review-number-${part}-num_302`)).toBe(true);
    const photo = all(byTestId(app, 'review-number-photos-num_302')!, (node) => /^Открыть фото/.test(String(node.props.accessibilityLabel ?? '')))[0];
    // The grid measures itself first; the headless one has no width and draws no tiles then.
    if (photo) {
      await press(app, photo, 'the photo');
      await slide(app);
      await tap(app, '#review-number-photo-close');
      await slide(app);
    }
    expect(app.path().split('?')[0]).toBe('/teacher/students/usr_ilya/review');
    expect(hasTestId(app, 'review-number-condition-num_302')).toBe(true);

    await tap(app, '#review-number-history-num_302');
    await slide(app);
    expect(hasTestId(app, 'progress-history-sheet')).toBe(true);
    const close = all(byTestId(app, 'progress-history-sheet')!, (node) => node.props.accessibilityLabel === 'Закрыть' && node.props.accessibilityRole === 'button')[0];
    await press(app, close!, 'the cross of the history');
    await slide(app);
    expect(hasTestId(app, 'review-number-condition-num_302')).toBe(true);

    await tap(app, '#review-number-sheet-status-num_302-GREEN');
    await app.settle();
    expect(textAt(app, 'review-number-footer-next')).toBe('Дальше: № 305');
    await tap(app, '#review-number-footer-next');
    await app.settle();
    expect(hasTestId(app, 'review-number-condition-num_305')).toBe(true);
    // 305 is the last one without a mark: from it there is nowhere to go on to.
    expect(textAt(app, 'review-number-footer-done')).toBe('Готово');
    await tap(app, '#review-number-footer-done');
    await slide(app);
    // The marked row has stayed where it was, and the homework says that a number is left.
    expect(hasTestId(app, 'review-number-open-num_302')).toBe(true);
    expect(textAt(app, 'review-unmarked-hw_ilya_open')).toBe('без отметки · 1 номер');
  });
});

describe('the window of a number on a tablet', () => {
  it('has one height for every number: «Дальше» stays under the finger', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review', arrange: onTablet });
    await tap(app, '#review-question-hw_ilya_overdue');
    await app.settle();
    const height = () => flattenStyle(byTestId(app, 'review-numbers-sheet')!.props.style).height;
    const first = height();
    expect(typeof first).toBe('number');
    await tap(app, '#review-number-footer-next');
    await app.settle();
    expect(height()).toBe(first);
  });
});

describe('a doubt of the AI about a number that had a mark', () => {
  it('waits on the card as it does on the overview; the same mark once more is the answer', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_sasha/review' });
    expect(textAt(app, 'review-waiting-hw_sasha_open')).toBe('на проверку · 1 номер');
    await tap(app, '#review-assignment-toggle-hw_sasha_open');
    await app.settle();
    expect(textAt(app, 'review-number-open-num_218')).toBe('218ИИ не уверен · было «не решено»');
    expect(isLit(app, 'review-number-status-num_218-RED')).toBe(false);
    expect(isLit(app, 'review-number-status-num_211-RED')).toBe(true);

    await tap(app, '#review-number-status-num_218-RED');
    await app.settle();
    expect(app.mock.backend.store.progressEvents.all().at(-1)).toMatchObject({ homeworkNumberId: 'num_218', status: 'RED', decision: 'reaffirmed' });
    expect(isLit(app, 'review-number-status-num_218-RED')).toBe(true);
    expect(hasTestId(app, 'review-waiting-hw_sasha_open')).toBe(false);

    // Come again: the history says it, not the memory of the page.
    await tap(app, 'tab:Выдать');
    await app.settle();
    await tap(app, 'tab:Проверка ДЗ');
    await app.settle();
    expect(hasTestId(app, 'review-waiting-hw_sasha_open')).toBe(false);
  });

  it('opens again when the server has refused the mark', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_sasha/review' });
    await tap(app, '#review-assignment-toggle-hw_sasha_open');
    await app.settle();
    app.mock.controls.set('forceNextError', { method: 'teacherStudents.setNumberStatus', error: 'serviceUnavailable', times: 1 });
    await tap(app, '#review-number-status-num_218-RED');
    await app.settle();
    // First of all that the mark was not saved (round 5); under it the number still waits.
    expect(textAt(app, 'review-lost-hw_sasha_open')).toBe('не сохранилось: 1');
    expect(isLit(app, 'review-number-status-num_218-RED')).toBe(false);
    await tap(app, '#review-lost-marks-close');
    expect(textAt(app, 'review-waiting-hw_sasha_open')).toBe('на проверку · 1 номер');
  });
});

describe('the student’s question', () => {
  it('is on the folded card, in the row and first in the window of the number', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    expect(textAt(app, 'review-question-hw_ilya_overdue')).toBe('Вопрос к № 120');
    await tap(app, '#review-question-hw_ilya_overdue');
    await app.settle();
    expect(textAt(app, 'review-number-note-num_120')).toMatch(/^Вопрос ученика/);
    const cross = all(byTestId(app, 'review-numbers-sheet')!, (node) => node.props.accessibilityLabel === 'Закрыть' && node.props.accessibilityRole === 'button')[0]!;
    await press(app, cross, 'the cross of the number');
    await slide(app);
    await tap(app, '#review-assignment-toggle-hw_ilya_overdue');
    await app.settle();
    expect(textAt(app, 'review-number-question-num_120')).toMatch(/^Вопрос: /);
    expect(labelOf(app, 'review-number-open-num_120')).toContain('Вопрос: ');
    // Marked, the number keeps it while the page is open: the lines that went out brought the next number under the finger.
    await tap(app, '#review-number-status-num_120-GREEN');
    await app.settle();
    expect(isLit(app, 'review-number-status-num_120-GREEN')).toBe(true);
    expect(textAt(app, 'review-question-hw_ilya_overdue')).toBe('Вопрос к № 120');
    expect(hasTestId(app, 'review-number-question-num_120')).toBe(true);
  });
});

describe('a homework nothing has been sent for', () => {
  it('says so on the folded card, and that its marks are from earlier work', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    expect(textAt(app, 'review-photos-state-hw_ilya_multi')).toBe('фото нет');
    // Solved, with mistakes, not solved, not marked: four figures, spoken in the words of the marks.
    expect(labelOf(app, 'review-stats-hw_ilya_multi')).toBe('Статусы номеров: решено 1/5, с ошибками 1, не решено 1, не отмечено 3');
    await tap(app, '#review-assignment-toggle-hw_ilya_multi');
    await app.settle();
    expect(textAt(app, 'review-old-marks-hw_ilya_multi')).toBe('Отметки — с прошлых работ по этим номерам');
    expect(textAt(app, 'review-photos-hw_ilya_multi')).toBe('Фото решений пока нет');
    await tap(app, '#review-tile-num_220');
    await app.settle();
    await tap(app, '#review-number-sheet-status-num_220-GREEN');
    await app.settle();
    // Nothing to mark the others by: no «Дальше».
    expect(textAt(app, 'review-number-footer-done')).toBe('Готово');
    await tap(app, '#review-number-footer-done');
    await slide(app);
    // It stands over the numbers now (round 6) and stays until he leaves: its going would move the next number under the finger.
    expect(hasTestId(app, 'review-old-marks-hw_ilya_multi')).toBe(true);
  });
});

describe('the actions of a homework', () => {
  it('the grey «Изменить с ИИ» of a folded card answers the press', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/students/usr_sasha/review' });
    expect(hasTestId(app, 'review-ai-edit-why-hw_sasha_open')).toBe(false);
    await tap(app, '#review-ai-edit-ask-hw_sasha_open');
    await app.settle();
    expect(textAt(app, 'review-ai-edit-why-hw_sasha_open')).toBe('Изменить может только выдавший');
    // The card stays folded, and the button disabled.
    expect(hasTestId(app, 'review-number-open-num_218')).toBe(false);
    expect(isDisabled(byTestId(app, 'review-ai-edit-hw_sasha_open'))).toBe(true);
  });

  it('the question before a cancel names the homework and its deadline; its buttons are not two cancels', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_kirill/review' });
    await tap(app, '#review-more-actions-hw_kirill_overdue2');
    await tap(app, '#review-more-sheet-hw_kirill_overdue2-cancel');
    await slide(app);
    const asked = textAt(app, 'cancel-homework-dialog');
    // The first homework of a topic has no number (102 · 1.10).
    expect(asked).toMatch(/^Отменить «ДЗ · Производная и исследование функций»\?/);
    expect(hasTestId(app, 'cancel-homework-renumber')).toBe(false);
    expect(textAt(app, 'cancel-homework-deadline')).toMatch(/^до .+, \d\d:\d\d$/);
    expect(asked).toMatch(/Не отменять.*Отменить ДЗ$/);
    expect(asked).not.toContain('дедлайн');
  });

  // 102 · 1.10: «ДЗ 2 станет ДЗ 1» would name a homework that is nowhere called so.
  it('… and says that «ДЗ 2» becomes the first one and loses its number; that later ones move down as before', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    const asked = async (homework: string) => {
      await tap(app, `#review-more-actions-${homework}`);
      await app.settle();
      await tap(app, `#review-more-sheet-${homework}-cancel`);
      await slide(app);
      const words = textAt(app, 'cancel-homework-renumber');
      await press(app, all(byTestId(app, 'cancel-homework-dialog')!, (node: HostNode) => node.props.accessibilityRole === 'button' && textOf(node) === 'Не отменять')[0]!, '«Не отменять»');
      await slide(app);
      return words;
    };
    // His own titles of the first ones stay out of it: what follows is what is renamed.
    expect(await asked('hw_ilya_failed')).toBe('ДЗ 2 этой темы станет первым, без номера.');
    expect(await asked('hw_ilya_uncertain')).toBe('ДЗ 2, 3 этой темы станут на номер меньше, ДЗ 2 — без номера.');
    expect(await asked('hw_ilya_overdue')).toBe('ДЗ 3 станет ДЗ 2.');
  });

  it('«Скрыть диагностику» is a row of «⋯» on «ДЗ», disabled where there is nothing to hide', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review?assignmentId=hw_ilya_uncertain' });
    expect(visibleText(app)).toContain('На фото приписка для проверяющего');
    await tap(app, '#student-card-menu');
    await app.settle();
    expect(textAt(app, 'review-lesson-mode')).toBe('Скрыть диагностику на время занятия');
    await tap(app, '#review-lesson-mode');
    await slide(app);
    expect(visibleText(app)).not.toContain('На фото приписка для проверяющего');
    await app.unmount();

    const kirill = await visit({ as: ANNA, url: '/teacher/students/usr_kirill/review' });
    await tap(kirill, '#student-card-menu');
    await kirill.settle();
    expect(textAt(kirill, 'review-lesson-mode')).toBe('Служебной диагностики нет');
    expect(isDisabled(byTestId(kirill, 'review-lesson-mode'))).toBe(true);
    await kirill.unmount();

    const about = await visit({ as: ANNA, url: '/teacher/students/usr_ilya' });
    await tap(about, '#student-card-menu');
    await about.settle();
    expect(hasTestId(about, 'review-lesson-mode')).toBe(false);
  });

  it('an open homework reads its row of the bell, a folded one does not', async () => {
    for (const arrange of [undefined, onTablet]) {
      const app = await visit({ as: IGOR, url: '/teacher/students/usr_ilya/review', arrange });
      const { store } = app.mock.backend;
      const unread = () => store.notifications.filter((row) => row.userId === 'usr_igor' && row.params?.assignmentId === 'hw_ilya_open' && row.readAt === null).length;
      expect(unread()).toBe(1);
      await tap(app, '#review-assignment-toggle-hw_ilya_open');
      await app.settle();
      expect(unread()).toBe(0);
      await app.unmount();
    }
  });
});

describe('«Изменить с ИИ»', () => {
  const answerOf = async (app: AppHandle, homework: string) => {
    // The model, then the poll of the card.
    for (let i = 0; i < 12 && /^ИИ меняет/.test(textAt(app, `review-ai-edit-status-${homework}`)); i++) {
      await app.advance(2600);
      await app.settle();
    }
    return textAt(app, `review-ai-edit-status-${homework}`);
  };

  it('a press on a number writes it into the wish; the result names it, together with the new set', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    await tap(app, '#review-ai-edit-hw_ilya_far');
    await app.settle();
    const free = all(byTestId(app, 'homework-ai-edit-sheet')!, (node: HostNode) => /: убрать$/.test(String(node.props.accessibilityLabel ?? '')))[0]!;
    const code = String(free.props.testID).replace('homework-ai-edit-tile-', '');
    await press(app, free, 'the tile');
    await app.settle();
    expect(byTestId(app, 'homework-ai-edit-instruction')!.props.value).toBe(`убери ${code}`);
    const before = textAt(app, 'review-stats-hw_ilya_far');
    await tap(app, '#homework-ai-edit-submit');
    await slide(app);
    expect(textAt(app, 'review-ai-edit-status-hw_ilya_far')).toMatch(/^ИИ меняет набор/);
    expect(textAt(app, 'review-stats-hw_ilya_far')).toBe(before);
    expect(await answerOf(app, 'hw_ilya_far')).toBe(`ИИ изменил ДЗУбран № ${code}`);
    expect(textAt(app, 'review-stats-hw_ilya_far')).not.toBe(before);
  });

  it('a pale number says why it stays', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    await tap(app, '#review-ai-edit-hw_ilya_multi');
    await app.settle();
    await tap(app, '#homework-ai-edit-tile-223');
    expect(textAt(app, 'homework-ai-edit-locked')).toBe('№ 223 ученик уже решал — он остаётся');
    expect(byTestId(app, 'homework-ai-edit-instruction')!.props.value).toBe('');
    await tap(app, '#homework-ai-edit-tile-220');
    expect(hasTestId(app, 'homework-ai-edit-locked')).toBe(false);
  });

  it('a number it has added is not «на фото не нашли» in the photos that came before', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    await tap(app, '#review-assignment-toggle-hw_ilya_overdue');
    await app.settle();
    expect(textAt(app, 'review-number-open-num_124')).toBe('124на фото не нашли');
    await tap(app, '#review-ai-edit-hw_ilya_overdue');
    await app.settle();
    await typeTestId(app, 'homework-ai-edit-instruction', 'добавь один номер');
    await tap(app, '#homework-ai-edit-submit');
    await slide(app);
    const added = /Добавлен № (\d+)/.exec(await answerOf(app, 'hw_ilya_overdue'))?.[1];
    expect(added).toBeDefined();
    // Since round 9 it says that it is not handed in. It is red of an older work, so it is a row, the last one: a red tile under «Ещё не сдано» said two things.
    expect(textAt(app, `review-number-open-num_${added}`)).toBe(`${added}ещё не сдано`);
    expect(hasTestId(app, 'review-not-sent-hw_ilya_overdue')).toBe(false);
    expect(textAt(app, 'review-number-open-num_124')).toBe('124на фото не нашли');
  });

  it('says why nothing has changed, and never «вручную»', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    await tap(app, '#review-ai-edit-hw_ilya_far');
    await app.settle();
    await typeTestId(app, 'homework-ai-edit-instruction', 'Добавь номер 112 и перенеси срок на 30 декабря');
    await tap(app, '#homework-ai-edit-submit');
    await slide(app);
    const said = await answerOf(app, 'hw_ilya_far');
    expect(said).toBe('По просьбе «Добавь номер 112 и перенеси срок на 30 декабря» ничего не изменилось№ 112 уже засчитан ученику\nСрок ИИ не меняет');
    const cross = all(byTestId(app, 'review-ai-edit-status-hw_ilya_far')!, (node) => node.props.accessibilityLabel === 'Закрыть')[0]!;
    await press(app, cross, 'the cross');
    await app.settle();
    expect(hasTestId(app, 'review-ai-edit-status-hw_ilya_far')).toBe(false);
  });
});

describe('«Выдать»', () => {
  it('opens on the topic of the student and asks for the deadline that is missing', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/students/usr_sofia/assign' });
    expect(textAt(app, 'assign-topic')).toContain('Квадратные функции');
    // The number of today's lesson, still without a result: he has it already, under the fold.
    await tap(app, '#assign-given-toggle');
    await app.settle();
    expect(textAt(app, 'assign-number-207')).toContain('На занятии сегодня, ещё без отметки');
    // Never grey without a word: with nothing chosen it leads to the numbers (round 8).
    expect(textAt(app, 'assign-submit')).toBe('Выбрать номера');
    await tap(app, '#assign-number-211');
    await app.settle();
    expect(textAt(app, 'assign-submit')).toBe('Поставить срок');
    await tap(app, '#assign-submit');
    await slide(app);
    expect(visibleText(app)).toContain('Готово');
  });
});

describe('«Подобрать ИИ»', () => {
  it('takes the topic and the deadline into «Новое ДЗ»', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/students/usr_sofia/assign' });
    await tap(app, '#assign-deadline');
    await tap(app, 'button:Сегодня');
    await tap(app, 'button:Готово');
    await slide(app);
    const deadline = String(byTestId(app, 'assign-deadline')!.props.accessibilityLabel);
    await tap(app, '#assign-pick-ai');
    await slide(app);
    expect(byTestId(app, 'draft-new-note')!.props.value).toBe('Квадратные функции');
    expect(String(byTestId(app, 'draft-new-deadline')!.props.accessibilityLabel)).toContain(deadline.replace(/^.*?(?=\S+, \d)/, ''));
  });
});

describe('«Сводка»', () => {
  it('calls the last homework as «ДЗ» does', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya' });
    expect(textAt(app, 'about-current')).toMatch(/Последние ДЗ.*ДЗ \d · /);
  });
});
