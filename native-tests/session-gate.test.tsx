// The rules of the platform in front of the role's tree (docs/spec/100-sync-contract.md §8.1): the session, the guards of the root stack and the way in
// after they were accepted. The screen itself — its words, its tick — is the shell's (`auth.terms`).
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, visit } from './support/drive';
import { secureStoreFake } from './support/fakes';
import { launch, passwordFor, type AppHandle, type PersonaLogin } from './support/launch';

const SVETLANA = 'teacher4@example.com';
type Session = { applyLegal: (legal: { gate: 'ok' | 'accept'; termsAcceptedAt: string | null }) => void };
type Fiber = { memoizedProps: { value?: unknown } | null; return: Fiber | null };

/** What the screen of the rules calls once the server has written them down: the context of the session, found above the page. */
function session(app: AppHandle, testID: string): Session {
  const node = byTestId(app, testID) as unknown as { unstable_fiber: Fiber };
  for (let fiber: Fiber | null = node.unstable_fiber; fiber; fiber = fiber.return) {
    const value = fiber.memoizedProps?.value as Partial<Session> | undefined;
    if (typeof value?.applyLegal === 'function') return value as Session;
  }
  throw new Error('no session above the page');
}

async function accept(app: AppHandle): Promise<void> {
  const pending = app.mock.shell.acceptTerms();
  await app.advance(1500);
  const legal = await pending;
  await app.rntl.act(async () => session(app, 'terms-screen').applyLegal(legal));
  await app.settle();
}

const inTree = (app: AppHandle) => hasTestId(app, 'dock');
const token = () => secureStoreFake.get('shbz.session.token');

describe('a teacher who has not accepted the rules', () => {
  it('sees them instead of every page of his, by whatever link he came; accepted — his overview, and the rules are gone', async () => {
    for (const url of ['/', '/teacher/students', '/settings', '/board/les_live']) {
      const app = await visit({ as: SVETLANA, url, expectPath: '/consent' });
      expect(inTree(app)).toBe(false);
      await accept(app);
      expect([app.path(), inTree(app)]).toEqual(['/teacher', true]);
      await app.open('/consent');
      expect(app.path()).not.toBe('/consent');
      await app.unmount();
    }
  });

  it('is asked right after signing in, without a flash of the overview', async () => {
    const app = await visit({ url: '/login' });
    const type = async (id: string, text: string) => app.rntl.fireEvent.changeText(byTestId(app, id) as never, text);
    await type('login-input', SVETLANA);
    await type('password-input', passwordFor(SVETLANA as PersonaLogin));
    await app.rntl.fireEvent.press(byTestId(app, 'login-submit') as never);
    const seen = new Set<string>();
    for (let step = 0; step < 30; step += 1) {
      await app.advance(50);
      seen.add(app.path());
    }
    expect([...seen].filter((path) => path.startsWith('/teacher'))).toEqual([]);
    expect(app.path()).toBe('/consent');
  });

  it('reads a document from there and comes back; a document opens for nobody signed in as well', async () => {
    const app = await visit({ as: SVETLANA, expectPath: '/consent' });
    await app.open('/legal/privacy');
    expect(app.path()).toBe('/legal/privacy');
    await app.rntl.act(async () => app.router.back());
    await app.settle();
    expect(app.path()).toBe('/consent');
    await visit({ url: '/legal/privacy' });
    await visit({ url: '/legal' });
  });
});

describe('403 legalRequired in the middle of work', () => {
  it('puts the rules in front and signs nobody out', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher' });
    const before = token();
    app.mock.controls.forgetAcceptedTerms();
    await app.open('/teacher/schedule');
    expect([app.path(), inTree(app)]).toEqual(['/consent', false]);
    expect(token()).toBe(before);
    await accept(app);
    expect([app.path(), inTree(app)]).toEqual(['/teacher', true]);
  });

  // The queue of typed notes had read this 403 as a refusal, and nothing sent the note after the rules were accepted (the review of the sync 100).
  it('a note about a pupil that met the rules on its way goes by itself once they are accepted', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/teacher' });
    app.mock.controls.forgetAcceptedTerms();
    const { getPendingWrites, saveStudentProfile } = jest.requireActual<typeof import('@/providers')>('@/providers');
    const saved = saveStudentProfile('usr_ilya', { speed: 6, aiNote: 'просит разбирать вслух' });
    await app.advance(2000);
    expect((await saved).status).toBe('queued');
    expect(app.path()).toBe('/consent');
    // Back from the background with the rules still in front: nothing is asked for, nothing is refused.
    expect(getPendingWrites().list().map((write) => write.refusal)).toEqual([undefined]);
    await accept(app);
    await app.advance(2000);
    expect(getPendingWrites().list()).toEqual([]);
    expect(app.mock.backend.store.profiles.findUnique('userId', 'usr_ilya')?.aiNote).toBe('просит разбирать вслух');
  });

  it('a pupil and the rest of the staff never see them', async () => {
    for (const as of ['ilya@example.com', 'teacher2@example.com', 'dev@example.com'] as const) {
      const app = await launch({ as });
      expect(inTree(app)).toBe(true);
    }
  });
});
