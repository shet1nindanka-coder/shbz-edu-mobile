// Regressions of the planner, calls and statistics areas (bug-hunt round 4), driven through the UI
// on the real mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { pickLessonStartToday } from './support/planner';
import { all, textOf as textOfNode, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const REFUSED = 'Сервис временно недоступен. Попробуйте снова позже.';

function arm(app: AppHandle, method: string, error: 'rateLimited' | 'notFound' | 'serviceUnavailable', times = 1): void {
  app.mock.controls.set('forceNextError', { method, error, times });
}

async function call<T>(app: AppHandle, request: () => Promise<T>): Promise<T> {
  const pending = request();
  await app.advance(3000);
  return pending;
}

describe('lesson board «add a problem»: a bank refetch that reorders the topics (#318, review)', () => {
  it('keeps the shown topic and the picked number', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_d2' });
    const add = app.screen.queryAllByTestId(/^lesson-participant-add-/)[0];
    expect(add).toBeDefined();
    await app.rntl.fireEvent.press(add);
    await app.settle();
    const { qk } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
    type Bank = { topics: { topicId: string; topicTitle: string }[] };
    const key = qk('planner', 'getNumberBank');
    const bank = app.queryClient.getQueryData<Bank>(key);
    expect(bank && bank.topics.length > 1).toBe(true);
    // The topic select shows «Тема · N номеров»; a number is picked by its card (the one number grid, 94 R18).
    const topicSelect = () => String((byTestId(app, 'lesson-add-topic')?.props.accessibilityValue as { text?: string } | undefined)?.text ?? '').replace(/\u00a0/g, ' ').split(' · ')[0];
    const pickedCards = () =>
      app.screen
        .queryAllByTestId(/^lesson-add-number-/)
        .filter((node) => ((node.props.accessibilityState ?? {}) as { selected?: boolean }).selected === true)
        .map((node) => String(node.props.testID));
    // The sheet opens on the topic of the set, not on the first one of the bank.
    const shown = topicSelect();
    expect(shown).toBe('Логарифмические уравнения');
    expect(shown).not.toBe(bank!.topics[0].topicTitle);
    // Every number of it may be one he has already: then the cards are behind the fold.
    if (app.screen.queryAllByTestId(/^lesson-add-number-/).length === 0) await app.rntl.fireEvent.press(app.screen.getAllByTestId(/^lesson-add-(given|counted)-toggle$/)[0]);
    await app.rntl.fireEvent.press(app.screen.getAllByTestId(/^lesson-add-number-/)[0]);
    await app.settle();
    const pickedBefore = pickedCards();
    expect(pickedBefore).toHaveLength(1);

    // Another topic moved to the top: the next answer has a different order.
    await app.rntl.act(async () => {
      app.queryClient.setQueryData<Bank>(key, (current) => (current ? { ...current, topics: [...current.topics].reverse() } : current));
    });
    await app.settle();
    expect(topicSelect()).toBe(shown);
    expect(pickedCards()).toEqual(pickedBefore);
  });
});

describe('calls tab: the same parent-call notification opened again (#343)', () => {
  const go = async (app: AppHandle, url: string) => {
    await app.rntl.act(async () => {
      app.router.navigate(url as never);
    });
    await app.advance(200);
  };

  it('flashes the row again after the teacher left the tab during the first flash', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls?studentId=usr_maria', expectPath: null });
    await app.advance(200);
    expect(hasTestId(app, 'call-row-highlight-usr_maria')).toBe(true);
    // Away before the flash ends — to another tab: «Ученики» of the same section would replace the page.
    await go(app, '/teacher/schedule');
    await app.advance(3000);
    expect(hasTestId(app, 'call-row-highlight-usr_maria')).toBe(false);

    await go(app, '/teacher/calls?studentId=usr_maria');
    expect(hasTestId(app, 'call-row-highlight-usr_maria')).toBe(true);
    await app.advance(3000);
    expect(hasTestId(app, 'call-row-highlight-usr_maria')).toBe(false);
    // Once shown in front, the parameter is dropped, as on the site.
    expect(app.path()).toBe('/teacher/calls');

    await go(app, '/teacher/calls?studentId=usr_maria');
    expect(hasTestId(app, 'call-row-highlight-usr_maria')).toBe(true);
  });
});

function spyAnnouncements(): () => string[] {
  const RN = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const plain = jest.spyOn(RN.AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  const queued = jest.spyOn(RN.AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => undefined);
  plain.mockClear();
  queued.mockClear();
  return () => [...plain.mock.calls.map((c) => String(c[0])), ...queued.mock.calls.map((c) => String(c[0]))];
}

const platform = () => (require('react-native') as typeof import('react-native')).Platform.OS; // eslint-disable-line @typescript-eslint/no-require-imports
const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;

/** Whether a screen reader can reach `node`: no ancestor hides it from accessibility. */
function readable(node: HostNode): boolean {
  for (let current: HostNode | null = node; current; current = current.parent) {
    const props = current.props;
    if (props.accessibilityElementsHidden === true || props.importantForAccessibility === 'no-hide-descendants' || props['aria-hidden'] === true) return false;
  }
  return true;
}

describe('lesson board: what a screen reader hears (#328, #332)', () => {
  it('a refused result mark is spoken on both platforms', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const board = await call(app, () => app.mock.planner.getLessonBoard('les_live'));
    const participant = board.participants.find((row) => row.items.length > 0 && row.items[0].result === null);
    expect(participant).toBeDefined();
    if (!participant) return;
    await tap(app, `#lesson-participant-toggle-${participant.id}`);
    const spoken = spyAnnouncements();
    arm(app, 'planner.setItemResult', 'serviceUnavailable');
    const item = participant.items[0];
    await app.rntl.fireEvent.press(app.rntl.within(app.screen.getByTestId(`lesson-item-result-${item.id}`)).getAllByRole('radio')[1]);
    await app.settle();
    expect(hasTestId(app, `lesson-item-error-${item.id}`)).toBe(true);
    expect(byTestId(app, `lesson-item-error-${item.id}`)?.props.accessibilityLiveRegion).toBeUndefined();
    expect(spoken().filter((text) => text === REFUSED)).toHaveLength(1);
  });

  it('result options, the history button and the photos name their number', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const board = await call(app, () => app.mock.planner.getLessonBoard('les_live'));
    const participant = board.participants.find((row) => row.items.some((item) => (item.submission?.photoFileIds.length ?? 0) > 0));
    expect(participant).toBeDefined();
    if (!participant) return;
    await tap(app, `#lesson-participant-toggle-${participant.id}`);
    const item = participant.items.find((row) => (row.submission?.photoFileIds.length ?? 0) > 0);
    if (!item?.submission) return;
    // The student's sheet shows ONE number — its card and its result buttons: the tile picks it.
    await tap(app, `#lesson-tile-${item.id}`);
    const sign = `№ ${item.number}`;
    const group = app.screen.getByTestId(`lesson-item-result-${item.id}`);
    expect(group.props.accessibilityLabel).toBe(`Итог занятия, ${sign}`);
    const options = app.rntl.within(group).getAllByRole('radio').map((radio) => String(radio.props.accessibilityLabel));
    expect(options[0]).toBe(`решил, ${sign}`);
    for (const option of options) expect(option).toContain(sign);
    expect(byTestId(app, `lesson-item-history-${item.id}`)?.props.accessibilityLabel).toBe(`История статуса, ${sign}`);
    const total = item.submission.photoFileIds.length;
    const submission = byTestId(app, `lesson-item-submission-${item.id}`);
    expect(submission).toBeTruthy();
    if (!submission) return;
    const thumbs = all(submission, (node) => typeof node.props.accessibilityLabel === 'string' && node.props.accessibilityLabel.startsWith('Открыть фото'));
    expect(thumbs.length).toBeGreaterThan(0);
    expect(String(thumbs[0].props.accessibilityLabel)).toBe(`Открыть фото 1 из ${total}, ${sign}`);
  });
});

describe('new lesson: an individual lesson is for the one picked student (#328, groups removed 27.11.2026)', () => {
  // There is no student list to tick any more, so «select at least one student» cannot happen: the form is
  // for the student picked in the chooser, whose speed is a select of its own.
  it('has no checkbox to untick the student, and sends him with the speed the teacher picked', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya' });
    await app.settle();
    // The solo form (93-sync-lessons §2.5.3): the student is one row that goes back to the chooser.
    expect(hasTestId(app, 'lesson-new-solo')).toBe(true);
    expect(hasTestId(app, 'lesson-new-student')).toBe(true);
    expect(hasTestId(app, 'lesson-new-student-usr_ilya')).toBe(false);
    expect(hasTestId(app, 'lesson-new-speed')).toBe(true);
    await tap(app, '#lesson-new-speed');
    await tap(app, 'menuitem:9');
    await app.settle();
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    const create = jest.spyOn(app.runtime.api.planner, 'createLesson');
    await app.rntl.fireEvent.press(app.screen.getByTestId('lesson-new-submit'));
    await app.advance(3000);
    expect(create).toHaveBeenCalledTimes(1);
    const body = create.mock.calls[0][0] as { studentIds: string[]; speeds: Record<string, number | null> };
    expect(body.studentIds).toEqual(['usr_ilya']);
    expect(body.speeds).toEqual({ usr_ilya: 9 });
  });
});

describe('lesson duration stepper (#335)', () => {
  it('says the new value on iOS; Android reads the live region', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya' });
    await app.settle();
    const spoken = spyAnnouncements();
    const before = String(byTestId(app, 'lesson-new-duration-value')?.props.accessibilityLabel);
    await tap(app, '#lesson-new-duration-plus');
    const after = String(byTestId(app, 'lesson-new-duration-value')?.props.accessibilityLabel);
    expect(after).not.toBe(before);
    expect(byTestId(app, 'lesson-new-duration-value')?.props.accessibilityLiveRegion).toBe('polite');
    expect(spoken()).toEqual(platform() === 'ios' ? [after] : []);
  });
});

describe('sticky list headers are read once (#336)', () => {
  // The summary sentence («Просрочено: 1 · Пора позвонить: 2 · …») and its sticky copy are gone: the screen
  // is its list. What the sentence told is spoken by the rows themselves, each reachable exactly once.
  it('calls: no summary is left to be read twice — every row is reachable once and speaks its own state', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls' });
    await app.settle();
    expect(all(rootOf(app), (node) => node.props.testID === 'calls-summary')).toEqual([]);
    expect(visibleText(app)).not.toMatch(/Просрочено: \d|Пора позвонить: \d|Всего учеников/);
    const overview = await call(app, () => app.mock.calls.getParentCallsOverview());
    expect(overview.students.length).toBeGreaterThan(0);
    const spokenState = { overdue: 'Просрочено', due: 'Пора позвонить' } as const;
    let due = 0;
    for (const student of overview.students) {
      const rows = all(rootOf(app), (node) => node.props.testID === `call-record-${student.studentId}`).filter(readable);
      expect(rows).toHaveLength(1);
      const label = String(rows[0].props.accessibilityLabel);
      expect(label).toContain(student.studentName);
      const state = student.reminder.state;
      if (state === 'ok') {
        expect(label).not.toMatch(/Просрочено|Пора позвонить/);
        continue;
      }
      due += 1;
      expect(label).toContain(spokenState[state]);
    }
    // The fixture has students of both kinds, or the loop proves nothing.
    expect(due).toBeGreaterThan(0);
    expect(due).toBeLessThan(overview.students.length);
  });

  it('lessons: each section header is reachable once', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons' });
    await app.settle();
    const headers = all(rootOf(app), (node) => node.props.accessibilityRole === 'header' && readable(node)).map((node) =>
      visibleText({ screen: { container: node } } as never),
    );
    expect(headers.length).toBeGreaterThan(0);
    expect(new Set(headers).size).toBe(headers.length);
  });
});

// The weekly lessons chart (#337) went with the old statistics page (94 R23).

describe('calls: the row that opens the history (#339)', () => {
  /** The texts the eye reads on a row (the avatar's initials are decoration, hidden from readers). */
  const shownOn = (row: HostNode) =>
    all(
      row,
      (node) => node.type === 'Text' && node.children.some((child) => typeof child === 'string') && node.props.accessibilityElementsHidden !== true,
    ).map((node) => textOfNode(node).trim());

  it('teacher: the row is one control — it says what a press opens and holds what the eye reads', async () => {
    // The «История (N)» button is gone: the history is in the sheet the row opens, under the form.
    const app = await visit({ as: ANNA, url: '/teacher/calls' });
    await app.settle();
    const overview = await call(app, () => app.mock.calls.getParentCallsOverview());
    const student = overview.students.find((row) => row.totalCalls > 0);
    expect(student).toBeDefined();
    if (!student) return;
    expect(hasTestId(app, `call-history-${student.studentId}`)).toBe(false);
    const row = byTestId(app, `call-record-${student.studentId}`);
    expect(row).toBeTruthy();
    if (!row) return;
    const label = String(row.props.accessibilityLabel);
    expect(label.startsWith(`Записать звонок: ${student.studentName}`)).toBe(true);
    // A row is its name and how long ago the parents were reached; one whose call is due adds a one-word
    // chip («пора» / «просрочено») — the row speaks the site's label of that state («Пора позвонить» /
    // «Просрочено») and its whole line of dates, so the words differ only by the case, by the space that keeps
    // «3 дня назад» on one line and by the site's «Пытались дозвониться» for an unanswered try (round 10: it stands behind the days).
    const spoken = (text: string) => text.replace(/\u00a0/g, ' ').toLowerCase().replace(/^не дозвонились/, 'пытались дозвониться');
    const shown = shownOn(row);
    expect(shown[0]).toBe(student.studentName);
    for (const text of shown) expect(spoken(label)).toContain(spoken(text));
    const dueStudent = overview.students.find((each) => each.reminder.state !== 'ok');
    expect(dueStudent).toBeDefined();
    if (!dueStudent) return;
    const dueRow = byTestId(app, `call-record-${dueStudent.studentId}`);
    expect(dueRow).toBeTruthy();
    if (!dueRow) return;
    const dueLabel = String(dueRow.props.accessibilityLabel);
    const dueShown = shownOn(dueRow);
    // The name, the days since the talk, an unanswered try since, and the chip.
    const tried = dueStudent.lastReachedAt !== null && dueStudent.attemptAfterLastReached;
    expect(dueShown).toHaveLength(tried ? 4 : 3);
    expect(dueShown[0]).toBe(dueStudent.studentName);
    expect(/^не дозвонились/.test(dueShown[2])).toBe(tried);
    expect(dueShown.at(-1)).toBe(dueStudent.reminder.state === 'overdue' ? 'просрочено' : 'пора');
    for (const text of dueShown) expect(spoken(dueLabel)).toContain(spoken(text));
    expect(dueLabel).toContain(dueStudent.reminder.state === 'overdue' ? 'Просрочено' : 'Пора позвонить');

    await tap(app, `#call-record-${student.studentId}`);
    expect(hasTestId(app, 'call-record-sheet')).toBe(true);
    expect(all(rootOf(app), (node) => typeof node.props.testID === 'string' && /^call-history-entry-/.test(node.props.testID))).toHaveLength(
      Math.min(student.totalCalls, student.history.length),
    );
  });

  it('read-only viewer: the accessible name of the row starts with «История» and its count', async () => {
    const app = await visit({ as: 'dev@example.com', url: '/developer/calls' });
    await app.settle();
    const overview = await call(app, () => app.mock.calls.getParentCallsOverview());
    const student = overview.students.find((row) => row.totalCalls > 0);
    expect(student).toBeDefined();
    if (!student) return;
    const label = String(byTestId(app, `call-history-${student.studentId}`)?.props.accessibilityLabel);
    expect(label.startsWith(`История (${student.totalCalls}) — звонки родителям: ${student.studentName}`)).toBe(true);
  });
});

describe('sheets with a request in flight when the screen loses focus', () => {
  const go = async (app: AppHandle, url: string) => {
    await app.rntl.act(async () => {
      app.router.navigate(url as never);
    });
    await app.advance(200);
  };

  it('record call: a refusal and the typed comment are still there on return', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls' });
    await app.settle();
    const overview = await call(app, () => app.mock.calls.getParentCallsOverview());
    const student = overview.students[0];
    await tap(app, `#call-record-${student.studentId}`);
    await app.settle();
    const comment = app.screen.getByTestId('call-record-comment');
    await app.rntl.fireEvent.changeText(comment, 'Мама просила перезвонить вечером');
    app.mock.controls.set('latency', { minMs: 2500, maxMs: 2500 });
    arm(app, 'calls.recordParentCall', 'serviceUnavailable');
    await app.rntl.fireEvent.press(app.screen.getByTestId('call-record-save'));
    await app.advance(100);
    // «Звонки» is the second page of the «ученики» tab now (92 §4): «Ученики» REPLACES it, so the screen loses
    // focus — and keeps its state — when another tab is opened.
    await go(app, '/teacher/schedule');
    await app.settle(20_000);
    await go(app, '/teacher/calls');
    await app.settle();
    expect(hasTestId(app, 'call-record-error')).toBe(true);
    expect(byTestId(app, 'call-record-comment')?.props.value).toBe('Мама просила перезвонить вечером');
  });
});
