// The lesson board of a running lesson, driven through the UI on the real mock server (95-sync-lessons §2.4, §2.6,
// 96 §7.2): the solution of a submission without the AI check, the finish dialog, «⋯» by the caller's right.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import type { HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';

const POLINA = 'lp_les_live_polina';
const UNCHECKED = 'li_les_live_polina_010209';

const isDisabled = (node: HostNode | null) => ((node?.props.accessibilityState ?? {}) as { disabled?: boolean }).disabled === true;
const plain = (text: string): string => text.replace(/\u00a0/g, ' ');

describe('lesson board: the solution of an unchecked submission', () => {
  it('opens over the student, says why there is no verdict, and closing it returns to the student', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(app, `#lesson-participant-toggle-${POLINA}`);
    await app.settle();
    await tap(app, `#lesson-tile-${UNCHECKED}`);
    await app.settle();
    await tap(app, `#lesson-item-submission-${UNCHECKED}-review`);
    await app.settle();
    expect(hasTestId(app, 'lesson-review-sheet')).toBe(true);
    const text = plain(visibleText(app));
    // Whatever the cause is, it is not named (100 §2.5).
    expect(text).toContain('не запускалась, отметьте номер сами');
    // Nothing was read and nothing was judged: no recognised answer, no comment.
    expect(hasTestId(app, 'lesson-review-recognized')).toBe(false);
    expect(hasTestId(app, 'lesson-review-comment')).toBe(false);
    expect(hasTestId(app, 'lesson-review-reference')).toBe(true);
  });
});

describe('lesson board: finishing a running lesson', () => {
  it('says what will happen before it happens; «Отмена» finishes nothing', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const finish = jest.spyOn(app.runtime.api.planner, 'finishLesson');
    await tap(app, '#lesson-finish');
    await app.settle();
    const text = plain(visibleText(app));
    expect(text).toMatch(/До конца по расписанию \d+ мин\. Отметки можно поправить и потом\./);
    expect(text).toContain('Видеозвонок завершится у всех участников');
    await tap(app, 'button:Отмена');
    await app.settle();
    expect(finish).not.toHaveBeenCalled();
    expect(plain(visibleText(app))).not.toContain('Видеозвонок завершится у всех участников');
  });
});

describe('lesson board: «⋯» by the right of the caller', () => {
  it('the primary leader deletes; a co-leader sees whose right it is', async () => {
    const anna = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(anna, '#lesson-board-menu');
    await anna.settle();
    expect(hasTestId(anna, 'lesson-board-actions-delete')).toBe(true);
    expect(isDisabled(byTestId(anna, 'lesson-board-actions-delete'))).toBe(false);

    const igor = await visit({ as: IGOR, url: '/teacher/lessons/les_live' });
    await tap(igor, '#lesson-board-menu');
    await igor.settle();
    expect(isDisabled(byTestId(igor, 'lesson-board-actions-delete'))).toBe(true);
    expect(visibleText(igor)).toContain('Удалить может только Анна Петрова');
  });
});
