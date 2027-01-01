// Navigation state of the real route tree: what is under a tab root (hardware back / the iOS edge swipe),
// where a deep entry goes back to, how links into the teacher's segmented «занятия» tab land, what a number search
// opened as the first screen opens, what a card opened from a sheet leaves under it, and where a call link followed
// signed out waits. The state is read from the navigation container, and
// "hardware back" does what the native back handler does: `canGoBack() ? goBack() : leave the app`.
import { describe, expect, it } from '@jest/globals';

import type { UserRole } from '@/api/types';
import type { AppLink } from '@/navigation';

import { byTestId, pressTestId, typeTestId, visit } from './support/drive';
import { T0, type AppHandle } from './support/launch';
import { all, isHidden, type HostNode } from './support/tree';

type State = { index?: number; routes: { name: string; key: string; state?: State }[] };
type Ref = { getRootState(): State; canGoBack(): boolean; goBack(): void };

const ref = (): Ref => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('expo-router/build/global-state/navigationRef') as { navigationRef: Ref }).navigationRef;
};

/** Route names of the root layout's stack (inside expo-router's `__root` wrapper). */
function rootStack(): string[] {
  const root = ref().getRootState();
  const stack = root.routes.length === 1 && root.routes[0].name === '__root' ? root.routes[0].state : root;
  return stack?.routes.map((route) => route.name) ?? [];
}

/** Route names of the stack of one tab of the focused role tree. */
function tabStack(tabName: string): string[] {
  let state: State | undefined = ref().getRootState();
  while (state && !state.routes.some((route) => route.name === tabName)) state = state.routes[state.index ?? 0]?.state;
  return state?.routes.find((route) => route.name === tabName)?.state?.routes.map((route) => route.name) ?? [];
}

/** What Android's back button does (expo-router's useBackButton): pop, or leave the app. */
async function hardwareBack(app: AppHandle): Promise<'went-back' | 'exit-app'> {
  if (!ref().canGoBack()) return 'exit-app';
  await app.rntl.act(async () => {
    ref().goBack();
  });
  await app.settle();
  return 'went-back';
}

async function signIn(login: string, password: string): Promise<AppHandle> {
  const app = await visit({ url: '/login' });
  await typeTestId(app, 'login-input', login);
  await typeTestId(app, 'password-input', password);
  await pressTestId(app, 'login-submit');
  return app;
}

describe('the bottom of the root stack', () => {
  it.each([
    ['ilya@example.com', 'student123', '(student)', '/student'],
    ['teacher@example.com', 'teacher123', '(teacher)', '/teacher'],
    ['dev@example.com', 'developer123', '(developer)', '/developer/topics'],
  ])('after %s signs in, the role tree is the only route and back on the first tab leaves the app', async (login, password, tree, home) => {
    const app = await signIn(login, password);
    expect(app.path()).toBe(home);
    expect(rootStack()).toEqual([tree]);
    expect(await hardwareBack(app)).toBe('exit-app');
  });

  it('back from a second tab returns to the first one without rebuilding the role tree', async () => {
    const app = await signIn('ilya@example.com', 'student123');
    const homeKey = ref().getRootState().routes[0].state?.routes[0].key;
    await pressTestId(app, 'dock-deadlines');
    expect(app.path()).toBe('/student/deadlines');
    expect(await hardwareBack(app)).toBe('went-back');
    expect(app.path()).toBe('/student');
    expect(ref().getRootState().routes[0].state?.routes[0].key).toBe(homeKey);
    expect(await hardwareBack(app)).toBe('exit-app');
  });

  it.each([
    ['ilya@example.com', '/student/deadlines', '(student)'],
    ['teacher@example.com', '/teacher/students', '(teacher)'],
    ['dev@example.com', '/developer/accounts', '(developer)'],
  ] as const)('a deep entry of %s into %s keeps only the role tree under it', async (as, url, tree) => {
    await visit({ as, url });
    expect(rootStack()).toEqual([tree]);
  });

  it('after a sign-out the login form is the only route', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/demo' });
    await pressTestId(app, 'demo-persona-teacher@example.com');
    expect(app.path()).toBe('/login');
    expect(rootStack()).toEqual(['login']);
    expect(await hardwareBack(app)).toBe('exit-app');
  });

  it('an overlay opened as the first screen has the role tree under it', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/settings' });
    expect(rootStack()).toEqual(['(teacher)', 'settings']);
    expect(await hardwareBack(app)).toBe('went-back');
    expect(app.path()).toBe('/teacher');
  });
});

describe('deep entries go back to the role home', () => {
  it.each([
    ['/developer/topics/top_linear/edit', '/developer/topics'],
    ['/developer/topics/top_linear/numbers/112', '/developer/topics'],
  ])('developer: back from %s lands on %s', async (url, home) => {
    const app = await visit({ as: 'dev@example.com', url });
    expect(await hardwareBack(app)).toBe('went-back');
    // The list seeded under a deep entry keeps the entry's params in its URL; only the screen matters here.
    expect(app.path().split('?')[0]).toBe(home);
  });

  // `/developer` has no screen of its own: it redirects to the role home, as the site does (the redirect tab
  // stays out of the history, so back from there leaves the app).
  it('developer: /developer opens the topics tab', async () => {
    const app = await visit({ as: 'dev@example.com', url: '/developer', expectPath: '/developer/topics' });
    expect(await hardwareBack(app)).toBe('exit-app');
  });
});

describe('number search opened as the first screen', () => {
  it.each([
    ['ilya@example.com', '118', '/student/numbers/118'],
    ['teacher@example.com', '112', '/teacher/topics/top_linear/numbers/112'],
    ['dev@example.com', '112', '/developer/topics/top_linear/numbers/112'],
  ] as const)('%s: a hit for %s opens %s and back returns to the role tree', async (as, number, target) => {
    const app = await visit({ as, url: '/number-search' });
    await typeTestId(app, 'number-search-input', number);
    const input = byTestId(app, 'number-search-input');
    await app.rntl.act(async () => {
      app.rntl.fireEvent(input as never, 'submitEditing', { nativeEvent: { text: number } });
    });
    await app.settle();
    expect(app.path()).toBe(target);
    expect(rootStack()[0]).toMatch(/^\((student|teacher|developer)\)$/);
    expect(rootStack()).not.toContain('number-search');
  });
});

describe('links into the teacher «занятия» tab keep one list in its stack', () => {
  const open = async (app: AppHandle, link: { screen: 'planner.lessons' | 'planner.drafts' }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { navigateTo } = require('@/navigation') as typeof import('@/navigation');
    await app.rntl.act(async () => {
      navigateTo(link, 'TEACHER');
    });
    await app.settle();
  };

  it('the lessons link from another tab while the drafts segment is the root', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher/homework-plans' });
    expect(tabStack('(planner)')).toEqual(['homework-plans']);
    // Another tab: «расписание», from the dock.
    await pressTestId(app, 'dock-schedule');
    expect(app.path()).toBe('/teacher/schedule');
    await open(app, { screen: 'planner.lessons' });
    expect(app.path()).toBe('/teacher/lessons');
    expect(tabStack('(planner)')).toEqual(['lessons']);
  });

  it('the drafts link from a draft board while the drafts segment is the root', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher/homework-plans' });
    await app.open('/teacher/homework-plans/hp_ready');
    expect(app.path()).toBe('/teacher/homework-plans/hp_ready');
    await open(app, { screen: 'planner.drafts' });
    expect(app.path()).toBe('/teacher/homework-plans');
    expect(tabStack('(planner)')).toEqual(['homework-plans']);
    // Back leaves the tab (to the first one) instead of showing a second copy of the same list.
    expect(await hardwareBack(app)).toBe('went-back');
    expect(app.path()).toBe('/teacher');
  });

  it('the drafts link while the lessons segment is the root replaces it', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher/lessons' });
    await app.open('/teacher/lessons/les_g4');
    await open(app, { screen: 'planner.drafts' });
    expect(app.path()).toBe('/teacher/homework-plans');
    expect(tabStack('(planner)')).toEqual(['homework-plans']);
  });
});

/** `navigateTo` / `navigateBackTo` / `linkAfterSignIn` of the app that is running now. */
function navigation(): typeof import('@/navigation') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/navigation') as typeof import('@/navigation');
}

async function navigate(app: AppHandle, link: AppLink, role: UserRole): Promise<void> {
  await app.rntl.act(async () => {
    navigation().navigateTo(link, role);
  });
  await app.settle();
}

// 96 R28: the board, its PDF, the call and the file viewer are cards. On iOS a card pushed over a transparent modal (the
// bell, the number search) lands under it, and «back» ends on the empty sheet.
describe('a full-screen card opened from a sheet replaces the sheet', () => {
  it('the board PDF from the bell: back returns to the screen under the sheet', async () => {
    const app = await visit({
      as: 'ilya@example.com',
      url: '/student/deadlines',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const sample = store.notifications.by('userId', 'usr_ilya')[0];
        store.notifications.insert({
          ...sample,
          id: 'ntf_board_pdf',
          type: 'whiteboard-pdf',
          title: 'PDF доски готов',
          body: null,
          params: null,
          href: '/board/les_open_past/pdf',
          readAt: null,
          createdAt: T0,
        });
      },
    });
    await app.open('/notifications');
    expect(rootStack()).toEqual(['(student)', 'notifications']);
    await pressTestId(app, 'notification-ntf_board_pdf');
    expect(app.path()).toBe('/board/les_open_past/pdf');
    expect(rootStack()).toEqual(['(student)', 'board/[lessonId]/pdf']);
    expect(await hardwareBack(app)).toBe('went-back');
    expect(app.path()).toBe('/student/deadlines');
    expect(rootStack()).toEqual(['(student)']);
  });

  it('settings and the call do the same over the number search', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher/topics' });
    for (const [link, path] of [
      [{ screen: 'lessonCall.main', lessonId: 'les_live' }, '/call/les_live'],
      [{ screen: 'shell.settings', passwordWeak: true }, '/settings?passwordWeak=1'],
    ] as const) {
      await app.open('/number-search');
      await navigate(app, link, 'TEACHER');
      expect(app.path()).toBe(path);
      expect(rootStack()).not.toContain('number-search');
      expect(await hardwareBack(app)).toBe('went-back');
      expect(app.path()).toBe('/teacher/topics');
    }
  });
});

describe('a link to the page that is already on top (98 R24)', () => {
  /** Route names of the stack that holds the student card, the tabs under it included. */
  const cardStack = (): string[] => {
    const tree = ref().getRootState().routes[0].state?.routes[0] ?? ref().getRootState().routes[0];
    return tree.state?.routes.map((route) => route.name) ?? [];
  };
  const row = (assignmentId: string) => `notification-homework-submitted:${assignmentId}:usr_anna`;

  it('the bell over the review of a student shows his homework there: one review in the stack, back leaves it', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher/students' });
    await app.open('/teacher/students/usr_ilya/review');
    const reviews = () => cardStack().filter((name) => name.endsWith('review')).length;
    expect(reviews()).toBe(1);

    for (const assignmentId of ['hw_ilya_later', 'hw_ilya_uncertain']) {
      await app.open('/notifications');
      expect(rootStack()).toEqual(['(teacher)', 'notifications']);
      await pressTestId(app, row(assignmentId));
      // A link that has done its work leaves the address: a homework with more histories to read takes longer to settle than its flash does.
      expect(app.path()).toMatch(new RegExp(`^/teacher/students/usr_ilya/review\\?assignmentId=(${assignmentId}|undefined)$`));
      expect(byTestId(app, `review-assignment-toggle-${assignmentId}`)?.props.accessibilityState).toMatchObject({ expanded: true });
      expect(rootStack()).toEqual(['(teacher)']);
      expect(reviews()).toBe(1);
    }

    // Another student is another page.
    await app.open('/notifications');
    await pressTestId(app, row('hw_artem_running'));
    expect(app.path()).toBe('/teacher/students/usr_artem/review?assignmentId=hw_artem_running');
    expect(reviews()).toBe(2);
    expect(await hardwareBack(app)).toBe('went-back');
    expect(await hardwareBack(app)).toBe('went-back');
    expect(app.path()).toBe('/teacher/students');
  });
});

describe('a screen of the role opened from above two overlays', () => {
  it('leaves one role tree and none of the overlays', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher/schedule' });
    // The call page over the settings: what its floating window does over any screen.
    await navigate(app, { screen: 'shell.settings' }, 'TEACHER');
    await navigate(app, { screen: 'lessonCall.main', lessonId: 'les_live' }, 'TEACHER');
    expect(rootStack()).toEqual(['(teacher)', 'settings', 'call/[lessonId]']);
    await navigate(app, { screen: 'planner.lessonBoard', lessonId: 'les_g4' }, 'TEACHER');
    expect(app.path()).toBe('/teacher/lessons/les_g4');
    expect(rootStack()).toEqual(['(teacher)']);
    expect(await hardwareBack(app)).toBe('went-back');
    expect(app.path()).toBe('/teacher/schedule');
  });
});

describe('«back» of a screen that a link may open by itself (96 §4.2)', () => {
  const back = async (app: AppHandle, parent: AppLink, role: UserRole) => {
    await app.rntl.act(async () => {
      navigation().navigateBackTo(parent, role);
    });
    await app.settle();
  };

  it('the board of a closed lesson: to the lesson after a link, the way he came otherwise', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/board/les_d2' });
    expect(rootStack()).toEqual(['(student)', 'board/[lessonId]']);
    await pressTestId(app, 'detail-app-bar-back');
    expect(app.path()).toBe('/student/lesson');
    expect(rootStack()).toEqual(['(student)']);
    await pressTestId(app, 'dock-deadlines');
    await navigate(app, { screen: 'board.main', lessonId: 'les_d2' }, 'STUDENT');
    await pressTestId(app, 'detail-app-bar-back');
    expect(app.path()).toBe('/student/deadlines');
  });

  it('the call opened by a link leads the staff to the lesson, over the role home', async () => {
    const app = await visit({ as: 'dev@example.com', url: '/call/les_g4' });
    await back(app, { screen: 'planner.lessonBoard', lessonId: 'les_g4' }, 'DEVELOPER');
    expect(app.path()).toBe('/developer/lessons/les_g4');
    expect(rootStack()).toEqual(['(developer)']);
    expect(await hardwareBack(app)).toBe('went-back');
    expect(app.path().split('?')[0]).toBe('/developer/topics');
  });

  it('the students of the statistics: over the page they were opened from, or to a fresh page after a link', async () => {
    const students: AppLink = { screen: 'stats.students', topic: 'top_linear' };
    const app = await visit({ as: 'dev@example.com', url: '/developer/topics' });
    // From another tab, through the panel: the list lies over the statistics, not over «Дев-панель».
    await navigate(app, students, 'DEVELOPER');
    expect(app.path()).toBe('/developer/panel/statistics/students?topic=top_linear');
    expect(tabStack('panel')).toEqual(['statistics', 'statistics/students']);
    await back(app, { screen: 'stats.main' }, 'DEVELOPER');
    expect(app.path()).toBe('/developer/panel/statistics');
    expect(tabStack('panel')).toEqual(['statistics']);
    // From the page itself, with `push`: the period is still there on the way back.
    await app.open('/developer/panel/statistics?period=prev-month');
    await app.rntl.act(async () => {
      app.router.push('/developer/panel/statistics/students' as never);
    });
    await app.settle();
    await back(app, { screen: 'stats.main' }, 'DEVELOPER');
    expect(app.path()).toBe('/developer/panel/statistics?period=prev-month');
  });

  it('the students of the statistics opened by a link are alone in the panel', async () => {
    const app = await visit({ as: 'dev@example.com', url: '/developer/panel/statistics/students?topic=top_linear' });
    expect(tabStack('panel')).toEqual(['statistics/students']);
    await back(app, { screen: 'stats.main' }, 'DEVELOPER');
    expect(app.path()).toBe('/developer/panel/statistics');
    expect(tabStack('panel')).toEqual(['statistics']);
    // A link into the panel replaces the lonely page instead of lying over it.
    await app.open('/developer/topics');
    const again = await visit({ as: 'dev@example.com', url: '/developer/panel/statistics/students' });
    await navigate(again, { screen: 'developer.panel', tab: 'actions' }, 'DEVELOPER');
    expect(tabStack('panel')).toEqual(['index']);
    expect(again.path()).toBe('/developer/panel?tab=actions');
  });
});

// 95-sync-lesson-call §3.8.1: the shared link of a call, followed signed out, is kept until the sign-in.
describe('a call link that opened the app signed out', () => {
  const openedWith = (url: string | null) => () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Linking } = require('react-native') as typeof import('react-native');
    Linking.getInitialURL = async () => url;
  };

  it('waits for the sign-in and is given out once', async () => {
    const app = await visit({ url: '/login', arrange: openedWith('shbz://call/les_live') });
    expect(app.path()).toBe('/login');
    expect(navigation().linkAfterSignIn({ passwordWeak: true })).toEqual({ screen: 'lessonCall.main', lessonId: 'les_live' });
    expect(navigation().linkAfterSignIn()).toBeNull();
  });

  it('any other link is not kept', async () => {
    await visit({ url: '/login', arrange: openedWith('shbz://student/homeworks/hw_ilya_1') });
    expect(navigation().linkAfterSignIn()).toBeNull();
  });

  it('a link that opened the app signed in is not handed to the next person', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/demo', arrange: openedWith('shbz://call/les_live') });
    await pressTestId(app, 'demo-persona-teacher@example.com');
    expect(app.path()).toBe('/login');
    expect(navigation().linkAfterSignIn()).toBeNull();
  });
});

// The dock replaced the tab bar. Where its lens stands is `tests/dock-slots.test.ts`: the mock of Reanimated forgets shared values.
describe('dock', () => {
  it('lights the section a page belongs to, and every item reports its own place to the lens', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher/calls' });
    const dock = byTestId(app, 'dock');
    expect(dock).not.toBeNull();
    const row = all(dock as HostNode, (node) => node.props.accessibilityRole === 'tablist' && !isHidden(node))[0];
    expect(row).toBeDefined();
    const items = all(row, (node) => node.props.accessibilityRole === 'tab');
    expect(items.map((node) => node.props.testID)).toEqual(['dock-overview', 'dock-topics', 'dock-students', 'dock-lessons', 'dock-schedule']);
    // «звонки» is a page of «ученики» (92 §4).
    expect(items.map((node) => (node.props.accessibilityState as { selected?: boolean }).selected)).toEqual([false, false, true, false, false]);
    expect(items.every((node) => typeof node.props.onLayout === 'function')).toBe(true);
  });
});
