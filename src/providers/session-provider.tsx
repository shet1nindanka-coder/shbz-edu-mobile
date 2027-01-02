import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { ApiProvider } from '@/api';
import { isApiError, isSessionExpired, type ApiError } from '@/api/errors';
import type { AuthenticatedUser, LegalStatus, LoginRequest, UserRole } from '@/api/types';
import { clearViewerHandoff } from '@/navigation/viewer-handoff';
import { forgetParkedBoards } from '@/services/board-outbox';
import { FileServiceProvider, clearFileCache } from '@/services/files';
import { forgetHomeworkMemory } from '@/services/homework-memory';
import { subscribeOnline } from '@/services/network';
import { clearOneShotNotices } from '@/services/notices';
import { clearNumberDrafts } from '@/services/number-drafts';
import { localNotifications, registerRemotePush, unregisterRemotePush } from '@/services/notifications';
import { applyPrefsOwner } from '@/services/preferences';
import { removePersistedQueries } from '@/services/query';
import { tokenStorage } from '@/services/session';

import { getPendingWrites, holdPendingWritesForExpiredSession, setPendingWritesUser } from './pending-writes';
import { usePreferences } from './preferences-provider';
import { getQueryClient } from './query';
import { getAppRuntime, getRequestLocale, setSessionErrorHandlers } from './services';
import { clearUnsentPhotos, openUnsentPhotos, releaseUnsentPhotos } from './unsent-photos';

export type SessionStatus =
  /** Reading the stored token and asking `GET /me`. */
  | 'restoring'
  /** A token exists but the user could not be loaded (no connection on a first start). */
  | 'restoreFailed'
  | 'signedOut'
  | 'signedIn';

export type SignOutOptions = {
  /** Also delete the unsent writes of this device. Destructive: only after an explicit confirmation. */
  discardUnsentWrites?: boolean;
};

export type SessionValue = {
  status: SessionStatus;
  user: AuthenticatedUser | null;
  /** True when this session came from the stored token at start-up (the biometric lock applies to it). */
  restored: boolean;
  /**
   * This sign-in answered that the password is made from the person's name or login (95-sync-shell §2.3): the shell
   * opens the settings with the request to change it, once (`ShellEffects`). False for a restored session.
   */
  passwordWeak: boolean;
  /**
   * `gate: "accept"` — a teacher or a developer has to accept the rules of the platform: `auth.terms` stands instead of his tree (100 §8.1).
   * Known from the sign-in and `GET /me`, or from the first `403 legalRequired` in the middle of work.
   */
  legal: LegalStatus;
  /** What the person came for is still to be opened (`SignInLanding`): after a sign-in, and after the rules were accepted. */
  landing: boolean;
  /** Shown on the login screen after a forced sign-out (`apiCommon.sessionExpired`, already localised). */
  notice: string | null;
  /**
   * The last sign-out could not remove the saved session from this device (every fallback of
   * `TokenStorage.clear()` failed). The sign-out itself completed; the login screen says so.
   */
  tokenNotRemoved: boolean;
  /** Hides the session-expired `notice` only; the token warning has its own dismiss. */
  dismissNotice: () => void;
  /** Hides the `tokenNotRemoved` warning only (an independent message about a session left on the device). */
  dismissTokenNotice: () => void;
  /** Rejects with the `ApiError` of `POST /auth/login`; on success the role's tree replaces the auth stack. */
  signIn: (input: LoginRequest) => Promise<AuthenticatedUser>;
  /**
   * Deletes this session on the server (best effort) and everything it left on the device — except the
   * unsent writes (note drafts, photos of a solution): they stay tied to this user (as after an expiry), are sent when the same
   * user signs in again and are dropped when another account signs in. Only `discardUnsentWrites: true`
   * deletes them; pass it only after the user confirmed losing them (Settings names them first).
   */
  signOut: (options?: SignOutOptions) => Promise<void>;
  /** After `POST /legal/terms`: the role's tree takes the place of the rules. */
  applyLegal: (legal: LegalStatus) => void;
  /** After `PATCH /me`: the header and settings show the new name at once. */
  applyUser: (user: AuthenticatedUser) => void;
  /** After `POST /me/password`: the rotated token replaces the stored one. */
  applyRotatedToken: (token: string) => Promise<void>;
  /** Re-reads `GET /me` (after a 403: the role may have changed). */
  refreshUser: () => Promise<void>;
  /** `restoreFailed` only: try the stored token again. */
  retryRestore: () => void;
};

const SessionContext = createContext<SessionValue | null>(null);

type State = {
  status: SessionStatus;
  user: AuthenticatedUser | null;
  restored: boolean;
  passwordWeak: boolean;
  legal: LegalStatus;
  landing: boolean;
  notice: string | null;
  tokenNotRemoved: boolean;
};

const NO_GATE: LegalStatus = { gate: 'ok', termsAcceptedAt: null };

/** Nobody is signed in and there is nothing to say: what every state of the session starts from. */
const NO_SESSION: Omit<State, 'status'> = {
  user: null,
  restored: false,
  passwordWeak: false,
  legal: NO_GATE,
  landing: false,
  notice: null,
  tokenNotRemoved: false,
};

const ROLE_REFRESH_MIN_INTERVAL_MS = 5000;

/**
 * Removes everything a session leaves on the device. NOT part of it: the interface preferences, and — in a
 * mock build — the files picked on this device (`local-file-store`): they are the mock server's storage,
 * so the teacher who signs in next still sees the photo the student handed in. Access to them is decided
 * by the mock backend per signed-in user; they go away with a reset of the demo dataset.
 */
async function clearSessionData(options: { keepPendingWrites: boolean }): Promise<{ tokenRemoved: boolean }> {
  const runtime = getAppRuntime();
  runtime.setSessionToken(null);
  // Neither a forced expiry nor a plain sign-out (the lock screen's «use password», «sign in again» after a
  // failed start) is the user's choice to lose unsent drafts: they stay on the device, tied to their user,
  // and are sent when the same user signs in again (another account drops them). Only a sign-out that asked
  // first deletes them — the caller has to say so.
  const { keepPendingWrites } = options;
  if (!keepPendingWrites) setPendingWritesUser(null);
  // The shots that have not been sent, by the same rule. Nothing of them is shown from here on.
  releaseUnsentPhotos();
  getQueryClient().clear();
  clearViewerHandoff();
  clearOneShotNotices();
  clearNumberDrafts();
  forgetHomeworkMemory();
  const boardsForgotten = forgetParkedBoards();
  try {
    clearFileCache();
  } catch {
    // The cache directory may not exist yet.
  }
  // `tokenStorage.clear()` falls back to overwriting the token and then to a signed-out marker that the
  // next start honours, so a sign-out never leaves a token that restores the session.
  const [tokenRemoved] = await Promise.all([
    tokenStorage.clear().catch(() => false),
    runtime.sessionCache.clear(),
    keepPendingWrites ? Promise.resolve() : getPendingWrites().clear(),
    keepPendingWrites ? Promise.resolve() : clearUnsentPhotos(),
    localNotifications.removeAll(),
    boardsForgotten,
  ]);
  // The cache in memory is empty already; its copy on disk is removed now, not left to the persister's
  // throttled write a second later. The removal is issued one tick after `clear()`: the persister answers
  // the first "query removed" event with an immediate write of a still half-full snapshot, and a removal
  // issued before that write would be undone by it.
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  await removePersistedQueries(runtime.storage);
  return { tokenRemoved };
}

type RestoreOutcome =
  /** No stored token. */
  | { kind: 'none' }
  /** `GET /me` answered. */
  | { kind: 'confirmed'; user: AuthenticatedUser; legal: LegalStatus }
  /** No answer, but the last known user is cached. */
  | { kind: 'cached'; user: AuthenticatedUser; legal: LegalStatus }
  /** The server no longer knows the token. */
  | { kind: 'expired'; message: string }
  /** No answer and nothing cached. */
  | { kind: 'failed'; message: string | null };

/** Start-up (docs/spec/01-shell-auth.md §1.1): read the stored token and ask `GET /me`. */
async function resolveStoredSession(): Promise<RestoreOutcome> {
  const runtime = getAppRuntime();
  // The queue of unsent writes is loaded together with the token, i.e. before any screen of a role tree
  // mounts: a note typed offline is in its field from the first frame, on every start path (also the
  // offline one, where nothing is flushed).
  const [token] = await Promise.all([tokenStorage.read(), getPendingWrites().hydrate()]);
  if (!token) return { kind: 'none' };
  runtime.setSessionToken(token);
  try {
    const { user, legal } = await runtime.api.shell.getMe();
    return { kind: 'confirmed', user, legal };
  } catch (error) {
    if (isSessionExpired(error)) {
      await clearSessionData({ keepPendingWrites: true });
      return { kind: 'expired', message: error.message };
    }
    const cached = await runtime.sessionCache.read();
    if (cached) return { kind: 'cached', ...cached };
    return { kind: 'failed', message: isApiError(error) ? error.message : null };
  }
}

/**
 * Owns the session (docs/spec/01-shell-auth.md §1.1, §4.1; 90-addendum-1 A.3): restores it at start,
 * signs in and out, and reacts centrally to `sessionExpired` (sign out + notice on the login screen) and
 * to role refusals (re-read `GET /me`). It also provides the guarded `ApiClient` to the tree.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const runtime = getAppRuntime();
  const [state, setState] = useState<State>({ ...NO_SESSION, status: 'restoring' });
  // Callbacks that outlive a render (API guard, listeners) read the latest state from here.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  /** The cached user is shown but `GET /me` has not confirmed it yet (offline cold start). */
  const unconfirmed = useRef(false);
  /** A sign-out is running: a `sessionExpired` answer to its own `logout` call is success, not a notice. */
  const signingOut = useRef(false);
  const lastRoleRefresh = useRef(0);
  /** The reconnect listener is registered once; it reaches the current `retryRestore` through this. */
  const retryRestoreRef = useRef<() => void>(() => undefined);
  const { resetOwnedPreferences } = usePreferences();

  /**
   * The device's theme and hints pass to the user who signs in (docs/spec/93-sync-shell.md §3.8): awaited
   * before the signed-in state is set, so the first authenticated screen already renders with them.
   */
  const claimPreferences = useCallback(
    async (userId: string) => {
      if (await applyPrefsOwner(getAppRuntime().storage, userId)) resetOwnedPreferences();
    },
    [resetOwnedPreferences],
  );

  /** Start-up and its retry: the stored session, its user claiming the preferences first. */
  const restoreSession = useCallback(async (): Promise<RestoreOutcome> => {
    const outcome = await resolveStoredSession();
    if (outcome.kind === 'confirmed' || outcome.kind === 'cached') await claimPreferences(outcome.user.id);
    return outcome;
  }, [claimPreferences]);

  const enter = useCallback((user: AuthenticatedUser, from: { restored: boolean; legal: LegalStatus; passwordWeak?: boolean }) => {
    const { restored, legal } = from;
    setPendingWritesUser(user.id);
    setState({ ...NO_SESSION, status: 'signedIn', user, restored, legal, landing: !restored, passwordWeak: from.passwordWeak === true });
    void getAppRuntime().sessionCache.write(user, legal);
    void registerRemotePush({ locale: getRequestLocale() });
    // Drafts kept from an expired session of another account are never shown or sent to this one.
    void getPendingWrites().dropOtherUsers(user.id);
    // Nothing of him is taken before the rules are accepted: they go then (`setLegal`).
    if (legal.gate === 'ok') void getPendingWrites().flush();
    openUnsentPhotos(user.id);
  }, []);

  const expire = useCallback((error: ApiError) => {
    // Several requests usually fail together; only the first one signs out.
    const { status } = stateRef.current;
    if (status === 'signedOut' || signingOut.current) return;
    stateRef.current = { ...stateRef.current, status: 'signedOut' };
    unconfirmed.current = false;
    holdPendingWritesForExpiredSession();
    const cleared = clearSessionData({ keepPendingWrites: true });
    setState({ ...NO_SESSION, status: 'signedOut', notice: error.message });
    void cleared.then(({ tokenRemoved }) => {
      if (!tokenRemoved) setState((current) => (current.status === 'signedOut' ? { ...current, tokenNotRemoved: true } : current));
    });
  }, []);

  const refreshUser = useCallback(async () => {
    if (stateRef.current.status !== 'signedIn') return;
    // An answer to the session that asked: after a sign-out / another sign-in / a rotated token it is about
    // a session that is gone — it must neither install its user nor sign out the one signed in now.
    const generation = getAppRuntime().sessionGeneration();
    const stale = () => getAppRuntime().sessionGeneration() !== generation;
    try {
      const { user, legal } = await getAppRuntime().api.shell.getMe();
      if (stale()) return;
      const { user: previous, legal: before } = stateRef.current;
      // The server answers again after a start without an answer, or he has accepted the rules on another device: send what was waiting.
      const maySend = (unconfirmed.current || before.gate !== 'ok') && legal.gate === 'ok';
      unconfirmed.current = false;
      // Another role means another tree and other data: nothing cached for the old role may leak into it.
      if (previous && previous.role !== user.role) getQueryClient().clear();
      setPendingWritesUser(user.id);
      setState((current) => (current.status === 'signedIn' ? { ...current, user, legal } : current));
      void getAppRuntime().sessionCache.write(user, legal);
      if (maySend) void getPendingWrites().flush();
    } catch (error) {
      if (!stale() && isSessionExpired(error)) expire(error);
      // Any other failure keeps the current user; the next request reports for itself.
    }
  }, [expire]);

  const onRoleRefused = useCallback(() => {
    // A burst of 403s is one question to the server, not ten.
    const now = Date.now();
    if (now - lastRoleRefresh.current < ROLE_REFRESH_MIN_INTERVAL_MS) return;
    lastRoleRefresh.current = now;
    void refreshUser();
  }, [refreshUser]);

  const setLegal = useCallback((legal: LegalStatus) => {
    const { status, user } = stateRef.current;
    if (status !== 'signedIn' || !user) return;
    setState((current) => {
      if (current.status !== 'signedIn') return current;
      // Asked in the middle of his work: what he had come for is opened long ago. Accepted: it is opened now, also in a restored session.
      if (legal.gate === 'accept') return { ...current, legal, landing: false, passwordWeak: current.legal.gate === 'accept' && current.passwordWeak };
      return { ...current, legal, landing: current.landing || current.legal.gate === 'accept' };
    });
    void getAppRuntime().sessionCache.write(user, legal);
    // A note that met the rules on its way waits in the queue: it goes now, by itself.
    if (legal.gate === 'ok') void getPendingWrites().flush();
  }, []);

  /** The rules have changed since he accepted them, or an older snapshot had let him in: they stand in front of his tree from here on. */
  const onLegalRequired = useCallback(() => setLegal({ gate: 'accept', termsAcceptedAt: null }), [setLegal]);

  // The client reports session-level errors to whoever is registered; that is this provider.
  useEffect(() => {
    setSessionErrorHandlers({ onSessionExpired: expire, onRoleRefused, onLegalRequired });
    return () => setSessionErrorHandlers(null);
  }, [expire, onRoleRefused, onLegalRequired]);

  const applyRestored = useCallback(
    (outcome: RestoreOutcome) => {
      switch (outcome.kind) {
        case 'none':
          setState({ ...NO_SESSION, status: 'signedOut' });
          break;
        case 'confirmed':
          unconfirmed.current = false;
          enter(outcome.user, { restored: true, legal: outcome.legal });
          break;
        case 'cached':
          // No answer from the server: the last known user's tree opens on cached data; confirmed later.
          unconfirmed.current = true;
          setPendingWritesUser(outcome.user.id);
          setState({ ...NO_SESSION, status: 'signedIn', user: outcome.user, legal: outcome.legal, restored: true });
          // `GET /me` got no answer, but the device may be online (a timeout, a server error): try the
          // waiting writes now; a failure without an answer re-tries them with backoff by itself.
          void getPendingWrites().dropOtherUsers(outcome.user.id);
          if (outcome.legal.gate === 'ok') void getPendingWrites().flush();
          openUnsentPhotos(outcome.user.id);
          break;
        case 'expired':
          setState({ ...NO_SESSION, status: 'signedOut', notice: outcome.message });
          break;
        case 'failed':
          setState({ ...NO_SESSION, status: 'restoreFailed', notice: outcome.message });
          break;
      }
    },
    [enter],
  );

  useEffect(() => {
    let active = true;
    void restoreSession().then((outcome) => {
      if (active) applyRestored(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyRestored, restoreSession]);

  // Back online or back in the foreground: confirm an unconfirmed user and send what was waiting. A start
  // that failed for lack of a connection is tried again by itself.
  useEffect(() => {
    const onReachable = () => {
      if (stateRef.current.status === 'restoreFailed') {
        retryRestoreRef.current();
        return;
      }
      // A sign-out in progress still reads 'signedIn': what waits now belongs to the user who is leaving.
      if (stateRef.current.status !== 'signedIn' || signingOut.current) return;
      if (unconfirmed.current) void refreshUser();
      if (stateRef.current.legal.gate === 'ok') void getPendingWrites().flush();
    };
    const unsubscribeOnline = subscribeOnline((online) => {
      if (online) onReachable();
    });
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') onReachable();
    });
    return () => {
      unsubscribeOnline();
      appState.remove();
    };
  }, [refreshUser]);

  const signIn = useCallback(
    async (input: LoginRequest) => {
      const response = await getAppRuntime().api.shell.login(input);
      // A previous user's cache must never be visible to the next one.
      getQueryClient().clear();
      getAppRuntime().setSessionToken(response.token);
      await tokenStorage.write(response.token);
      await claimPreferences(response.user.id);
      unconfirmed.current = false;
      enter(response.user, { restored: false, legal: response.legal, passwordWeak: response.passwordWeak });
      return response.user;
    },
    [enter, claimPreferences],
  );

  const signOut = useCallback(async (options: SignOutOptions = {}) => {
    // Also from `restoreFailed` ("Sign in again" on the launch screen): the stored token is given up there.
    const discardUnsentWrites = options.discardUnsentWrites === true;
    const { status } = stateRef.current;
    if ((status !== 'signedIn' && status !== 'restoreFailed') || signingOut.current) return;
    signingOut.current = true;
    try {
      await unregisterRemotePush();
      await getAppRuntime().api.shell.logout();
    } catch {
      // Offline or already expired: the local sign-out still happens; the server session ends by its TTL.
    } finally {
      stateRef.current = { ...stateRef.current, status: 'signedOut' };
      unconfirmed.current = false;
      // Kept drafts — queued ones and those the editors flush as the tree unmounts — stay this user's.
      if (!discardUnsentWrites) holdPendingWritesForExpiredSession();
      const { tokenRemoved } = await clearSessionData({ keepPendingWrites: !discardUnsentWrites });
      signingOut.current = false;
      setState({ ...NO_SESSION, status: 'signedOut', tokenNotRemoved: !tokenRemoved });
    }
  }, []);

  const applyUser = useCallback((user: AuthenticatedUser) => {
    setState((current) => (current.status === 'signedIn' ? { ...current, user } : current));
    void getAppRuntime().sessionCache.write(user, stateRef.current.legal);
  }, []);

  const applyRotatedToken = useCallback(async (token: string) => {
    getAppRuntime().setSessionToken(token);
    await tokenStorage.write(token);
    // A write sent with the old token while the password changed was answered "session gone" and kept
    // (held); the session goes on under the new token, so it is sent now instead of at the next reconnect.
    if (stateRef.current.status === 'signedIn') void getPendingWrites().flush();
  }, []);

  const dismissNotice = useCallback(() => {
    setState((current) => (current.notice === null ? current : { ...current, notice: null }));
  }, []);

  const dismissTokenNotice = useCallback(() => {
    setState((current) => (!current.tokenNotRemoved ? current : { ...current, tokenNotRemoved: false }));
  }, []);

  const retryRestore = useCallback(() => {
    // One attempt at a time, and never over a sign-out that is clearing the stored token.
    if (stateRef.current.status !== 'restoreFailed' || signingOut.current) return;
    stateRef.current = { ...stateRef.current, status: 'restoring' };
    setState({ ...NO_SESSION, status: 'restoring' });
    void restoreSession().then(applyRestored);
  }, [applyRestored, restoreSession]);
  useEffect(() => {
    retryRestoreRef.current = retryRestore;
  }, [retryRestore]);

  // A request belongs to the session in which its chain was begun: the tree of a user has a client of its own, and it falls silent with him (`apiOfSession`).
  // By the status as well: a stored session may end before its user was shown — the page of the sign-in reads the contact of the school and the legal documents.
  const owner = `${state.status} ${state.user?.id ?? ''}`;
  const [session, setSession] = useState(() => ({ owner, ...runtime.ofSession() }));
  if (session.owner !== owner) setSession({ owner, ...runtime.ofSession() });

  const value = useMemo<SessionValue>(
    () => ({
      status: state.status,
      user: state.user,
      restored: state.restored,
      passwordWeak: state.passwordWeak,
      legal: state.legal,
      landing: state.landing,
      notice: state.notice,
      tokenNotRemoved: state.tokenNotRemoved,
      dismissNotice,
      dismissTokenNotice,
      signIn,
      signOut,
      applyLegal: setLegal,
      applyUser,
      applyRotatedToken,
      refreshUser,
      retryRestore,
    }),
    [state, dismissNotice, dismissTokenNotice, signIn, signOut, setLegal, applyUser, applyRotatedToken, refreshUser, retryRestore],
  );

  return (
    <SessionContext value={value}>
      <FileServiceProvider service={session.files}>
        <ApiProvider client={session.api}>{children}</ApiProvider>
      </FileServiceProvider>
    </SessionContext>
  );
}

/** The session: status, the signed-in user and the sign-in / sign-out actions. */
export function useSession(): SessionValue {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession() must be called inside <SessionProvider>.');
  return value;
}

/** The signed-in user. Use only on screens of a role tree (they are mounted for signed-in users only). */
export function useCurrentUser(): AuthenticatedUser {
  const { user } = useSession();
  if (!user) throw new Error('useCurrentUser() was called on a screen that is reachable while signed out.');
  return user;
}

/** The role of whoever looks, for a shared piece that is drawn outside the app's tree as well (a gallery, a test): null there, and signed out. */
export function useViewerRole(): UserRole | null {
  return use(SessionContext)?.user?.role ?? null;
}

/** The current role, or null while signed out. */
export function useRole(): UserRole | null {
  return useSession().user?.role ?? null;
}

/**
 * The role whose tree is mounted: null while signed out and while the rules of the platform wait to be accepted (100 §8.1) — nothing of the role
 * can be opened then. For the navigation and the background work; a screen of a tree has `useRole`.
 */
export function useOpenRole(): UserRole | null {
  const { status, user, legal } = useSession();
  return status === 'signedIn' && legal.gate === 'ok' ? (user?.role ?? null) : null;
}
