// What the teachers of the fourth walk of the test people stumbled over on the overview, the student card and the long lists, driven
// through the UI on the mock server: a row that only counted one lesson, a second lesson without its end, «Открыть» under nine numbers,
// homework from a lesson that has not been, a lesson with another teacher that one page names and the other hides.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visit, wait } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf, walk, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const DEV = 'dev@example.com';
const MINUTE = 60_000;

const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;
const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const hintOf = (app: AppHandle, id: string): unknown => byTestId(app, id)?.props.accessibilityHint;
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(rootOf(app), (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));

function disabled(app: AppHandle, id: string): boolean {
  const node = byTestId(app, id)!;
  return Boolean((node.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled ?? node.props.disabled);
}

/** The test IDs inside `id` that match, in their order on the screen. */
function orderIn(app: AppHandle, id: string, pattern: RegExp): string[] {
  const found: string[] = [];
  walk(byTestId(app, id)!, (node) => {
    const match = pattern.exec(String(node.props.testID ?? ''))?.[1];
    if (match && found.at(-1) !== match) found.push(match);
  });
  return found;
}

const onTablet = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width: 820, height: 1180, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

/** One more lesson of Игорь today, after his five. */
const withSixthLesson: NonNullable<LaunchOptions['arrange']> = ({ mock }) => {
  const { store } = mock.backend;
  const last = store.lessons.get('les_igor_day_5')!;
  const startsAt = new Date(Date.parse(last.startsAt!) + 50 * MINUTE).toISOString();
  store.lessons.insert({ ...last, id: 'les_igor_day_6', startsAt });
  const [person] = store.participants.by('lessonId', last.id);
  store.participants.insert({ ...person!, id: 'part_igor_day_6', lessonId: 'les_igor_day_6' });
};

describe('the overview', () => {
  it('shows the fifth lesson of the day itself, not a row that counts it', async () => {
    const app = await visit({ as: IGOR, url: '/teacher' });
    expect(idsOf(app, /^teacher-home-later-les_/)).toHaveLength(5);
    expect(hasTestId(app, 'teacher-home-later-more')).toBe(false);
    await tap(app, '#teacher-home-later-les_igor_day_5');
    expect(app.path()).toBe('/teacher/lessons/les_igor_day_5');
  });

  it('counts from two on, and that row opens today, whatever day the schedule was left on', async () => {
    const app = await visit({ as: IGOR, url: '/teacher', arrange: withSixthLesson });
    expect(idsOf(app, /^teacher-home-later-les_/)).toHaveLength(4);
    expect(textAt(app, 'teacher-home-later-more')).toBe('Ещё сегодня: 2');
    const { router } = require('expo-router') as typeof import('expo-router'); // eslint-disable-line @typescript-eslint/no-require-imports
    const asked: string[] = [];
    for (const way of ['navigate', 'push', 'replace', 'dismissTo'] as const) {
      const real = router[way].bind(router) as (href: never) => void;
      jest.spyOn(router, way).mockImplementation(((href: unknown) => {
        asked.push(JSON.stringify(href));
        real(href as never);
      }) as never);
    }
    try {
      await tap(app, '#teacher-home-later-more');
      await app.settle();
    } finally {
      jest.restoreAllMocks();
    }
    expect(app.path()).toMatch(/^\/teacher\/schedule/);
    expect(`${asked.join(' ')} ${app.path()}`).toContain('2026-11-16');
  });

  it('says till when the second lesson that is on goes, to the eye and to a screen reader', async () => {
    const app = await visit({ as: IGOR, url: '/teacher' });
    expect(textAt(app, 'teacher-home-live-les_live')).toMatch(/^до \d\d:\d\dОткрытое занятие/);
    expect(labelOf(app, 'teacher-home-live-les_live')).toMatch(/^Идёт до \d\d:\d\d, Открытое занятие · /);
  });
});

describe('a lesson in the student card', () => {
  const START = 'les_dasha_soon';

  it('has its actions first, over the notice and the numbers', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_dasha/lessons' });
    await tap(app, `#student-lesson-toggle-${START}`);
    expect(orderIn(app, `student-lesson-${START}`, /^(?:student-)?(lesson-open|lesson-homework-later|lesson-plan-error|lesson-item)/)).toEqual([
      'lesson-open',
      'lesson-homework-later',
      'lesson-plan-error',
      ...orderIn(app, `student-lesson-${START}`, /^(?:student-)?(lesson-item)/),
    ]);
  });

  it('has nothing to give homework from until it begins, and says so once; at the start the button comes alive', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_dasha/lessons' });
    await tap(app, `#student-lesson-toggle-${START}`);
    const homework = `student-lesson-homework-${START}`;
    expect(disabled(app, homework)).toBe(true);
    expect(hintOf(app, homework)).toBe('ДЗ по итогам — после занятия');
    expect(textAt(app, `student-lesson-homework-later-${START}`)).toBe('ДЗ по итогам — после занятия');
    // The set has numbers: they can be printed for the lesson ahead.
    expect(disabled(app, `student-lesson-pdf-${START}`)).toBe(false);
    const start = Date.parse(app.mock.backend.store.lessons.get(START)!.startsAt!);
    await wait(app, start - Date.now() + MINUTE, 'student lessons: the lesson has begun');
    expect(disabled(app, homework)).toBe(false);
    expect(hintOf(app, homework)).toBeUndefined();
    expect(hasTestId(app, `student-lesson-homework-later-${START}`)).toBe(false);
  });

  it('has nothing to print while its set is empty; what is over has both', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_dasha/lessons' });
    await tap(app, '#student-lesson-toggle-les_stale');
    expect(disabled(app, 'student-lesson-pdf-les_stale')).toBe(true);
    expect(hintOf(app, 'student-lesson-pdf-les_stale')).toBe('Пока в наборе нет номеров');

    await app.open('/teacher/students/usr_ilya/lessons');
    await tap(app, '#student-lessons-past');
    await tap(app, '#student-lesson-toggle-les_d2');
    expect(disabled(app, 'student-lesson-homework-les_d2')).toBe(false);
    expect(disabled(app, 'student-lesson-pdf-les_d2')).toBe(false);
    expect(hasTestId(app, 'student-lesson-homework-later-les_d2')).toBe(false);
  });

  it('names a lost pick at once, in the words of the lesson page, with one way out', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_dasha/lessons' });
    await tap(app, '#student-lesson-toggle-les_stale');
    await app.settle();
    // Anna watched the spinner for a quarter of an hour, and the page of that lesson had known all along.
    expect(hasTestId(app, 'student-lesson-pending-les_stale')).toBe(false);
    expect(textAt(app, 'student-lesson-stale-les_stale')).toBe('ИИ не подобрал номераПовторить');
    expect(hasTestId(app, 'student-lesson-empty-les_stale')).toBe(false);
    // «Повторить» is a new pick, not a lost one.
    await tap(app, '#student-lesson-retry-les_stale');
    await app.advance(1_000);
    expect(hasTestId(app, 'student-lesson-pending-les_stale')).toBe(true);
  });

  it('offers «Повторить» only where the same request can end otherwise', async () => {
    const fail = (code: string): NonNullable<LaunchOptions['arrange']> => ({ mock }) => {
      const [participant] = mock.backend.store.participants.by('lessonId', 'les_stale');
      mock.backend.store.participants.update(participant!.id, { planError: `plan-error:${code}` });
    };
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_dasha/lessons', arrange: fail('noCandidates') });
    await tap(app, '#student-lesson-toggle-les_stale');
    expect(textAt(app, 'student-lesson-plan-error-les_stale')).toMatch(/^ИИ не подобрал номера./);
    expect(hasTestId(app, 'student-lesson-retry-les_stale')).toBe(false);
    // The set of this one is whole: nothing is broken, and the request was only refused.
    await tap(app, `#student-lesson-toggle-${START}`);
    expect(textAt(app, `student-lesson-plan-error-${START}`)).toMatch(/^ИИ не изменил набор/);
    expect(byTestId(app, `student-lesson-plan-error-${START}`)!.props.accessibilityRole).not.toBe('alert');

    const again = await visit({ as: ANNA, url: '/teacher/students/usr_dasha/lessons', arrange: fail('failed') });
    await tap(again, '#student-lesson-toggle-les_stale');
    expect(textAt(again, 'student-lesson-plan-error-les_stale')).toMatch(/^ИИ не подобрал номера.+Повторить$/);
  });
});

describe('«Занятия» of a student', () => {
  it('says that the nearest lesson is with another teacher: the list of students names it', async () => {
    for (const arrange of [undefined, onTablet]) {
      const app = await visit({ as: ANNA, url: '/teacher/students/usr_sofia/lessons', arrange });
      expect(textAt(app, 'student-lessons-other')).toMatch(/^Сегодня, \d\d:10 — занятие с другим учителем$/);
    }
    // Over the fold (the rows of a phone's list lie where they were made: their order is in tests/teacher-card.test.ts).
    const tablet = await visit({ as: ANNA, url: '/teacher/students/usr_sofia/lessons', arrange: onTablet });
    expect(orderIn(tablet, 'student-lessons-list', /^student-lessons-(other|past)$/)).toEqual(['other', 'past']);
  });

  it('in an empty segment too, and does not say there that such lessons are not shown', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_vera/lessons' });
    expect(textAt(app, 'student-lessons-empty')).toMatch(/^Ваших занятий с учеником пока нет[А-Я][а-я]+, .*\d\d:\d\d — занятие с другим учителем$/);
  });

  it('says nothing when the two pages agree, and nothing to the developer, who sees every lesson', async () => {
    const own = await visit({ as: IGOR, url: '/teacher/students/usr_sofia/lessons' });
    expect(hasTestId(own, 'student-lessons-other')).toBe(false);
    const ilya = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/lessons' });
    expect(hasTestId(ilya, 'student-lessons-other')).toBe(false);
    const dev = await visit({ as: DEV, url: '/developer/students/usr_sofia/lessons' });
    expect(hasTestId(dev, 'student-lessons-list')).toBe(true);
    expect(hasTestId(dev, 'student-lessons-other')).toBe(false);
  });

  it('stands in the panel beside the list of a tablet too', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students', arrange: onTablet });
    await tap(app, '#students-toolbar-open');
    await tap(app, '#students-toolbar-option-scope-all');
    await tap(app, '#students-toolbar-done');
    await app.settle();
    await tap(app, '#student-open-usr_sofia');
    await app.settle();
    expect(textAt(app, 'student-summary-usr_sofia')).toMatch(/Сегодня, \d\d:10 — занятие с другим учителем$/);
  });

  it('tells a lesson of several from an hour with him alone', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/students/usr_sofia/lessons' });
    const captions = idsOf(app, /^student-lesson-toggle-/).map((id) => textAt(app, id));
    expect(captions.some((caption) => /до \d\d:\d\d5 учеников$/.test(caption))).toBe(true);
    expect(captions.some((caption) => /до \d\d:\d\d$/.test(caption))).toBe(true);
    const several = idsOf(app, /^student-lesson-toggle-/).find((id) => /5 учеников$/.test(textAt(app, id)))!;
    expect(labelOf(app, several)).toMatch(/\d\d:\d\d · до \d\d:\d\d · 5 учеников/);
  });
});

describe('less words', () => {
  it('a draft over the homework has its deadline under the name of the fold; that the student does not see it is said to a screen reader', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    // Three of them are one closed row (round 6).
    await tap(app, '#student-drafts-toggle');
    const [draft] = idsOf(app, /^student-draft-/);
    // «Черновик» under «Черновики ДЗ (3)» was the same word in every row (round 10).
    expect(textAt(app, draft!)).toMatch(/(до|сегодня|завтра|просрочено|без срока).*\d номер/);
    expect(textAt(app, draft!)).not.toContain('не видит');
    expect(labelOf(app, draft!)).toContain('Черновик, ученик его не видит');
  });

  it('the grey figure is not drawn beside «без отметки · 2 номера», and is spoken as before', async () => {
    for (const arrange of [undefined, onTablet]) {
      const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review', arrange });
      expect(textAt(app, 'review-unmarked-hw_ilya_overdue')).toBe('без отметки · 2 номера');
      expect(textAt(app, 'review-stats-hw_ilya_overdue')).toBe('0/31');
      expect(labelOf(app, 'review-stats-hw_ilya_overdue')).toMatch(/не решено 1, не отмечено 2$/);
    }
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    // Another chip says another thing: the figure stays.
    expect(textAt(app, 'review-waiting-hw_ilya_uncertain')).toContain('на проверку');
    expect(textAt(app, 'review-stats-hw_ilya_uncertain')).toBe('3/4211');
  });
});

describe('a second press on the lit item of the dock', () => {
  it('brings the long list of «Аккаунты» to its top', async () => {
    for (const arrange of [undefined, onTablet]) {
      const app = await visit({ as: DEV, url: '/developer/accounts', arrange });
      // Every ScrollView of the jest preset shares one `scrollTo`.
      const { scrollTo } = (require('react-native') as unknown as { ScrollView: { prototype: { scrollTo: jest.Mock } } }).ScrollView.prototype; // eslint-disable-line @typescript-eslint/no-require-imports
      const lists = () => scrollTo.mock.instances.filter((instance) => (instance as { props?: { testID?: string } }).props?.testID === 'accounts-list').length;
      const before = lists();
      await tap(app, '#dock-accounts');
      await app.settle();
      expect(app.path()).toBe('/developer/accounts');
      expect(lists()).toBe(before + 1);
    }
  });
});
