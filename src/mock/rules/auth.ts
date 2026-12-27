/**
 * Sessions and role checks of the mock backend (docs/spec/01-shell-auth.md §4.1 – §4.2,
 * 90-addendum-1 A.1 rule 3, 90-addendum-5 B.6 rule 4):
 * - no valid session → `401 sessionExpired` (the only error that signs the user out);
 * - valid session, wrong role → `403 unauthorized` (`403 developerRightsRequired` on developer-only endpoints);
 * - a foreign resource is a `404`, never a 403 — see `guards.ts`;
 * - a TEACHER or a DEVELOPER who has not accepted the rules of the platform → `403 legalRequired`, before the role is looked at: to him every
 *   method is closed but the few that pass `{ legal: false }` (100 §8.1, `rules/legal.ts`). A STUDENT accepts nothing.
 *
 * A session lives 30 days from the LAST visit (owner 22.12.2026, 95-sync-shell §2.1): every authenticated call extends
 * it to now + 30 days, at most once a day; the token stays the same. A user keeps at most 20 sessions.
 */
import type { AuthenticatedUser, IsoDateTime, Session, UserRole } from "@/api/types";
import { LIMITS } from "@/api/types";
import { isSessionExtensionDue, sessionExpiry } from "@/domain/session-lifetime";

import type { MockUser } from "../store/schema";
import type { MockCore } from "./core";
import { legalStatusOf } from "./legal";

export type SessionInfo = { session: Session; user: MockUser };

/** `legal: false` — one of the methods that are open before the rules are accepted (`tests/mock-legal-gate.test.ts` holds the list). */
export type RequireOptions = { legal?: false };

export interface MockAuth {
  /** The bearer token the client currently sends (set by `MockApiClient.setSessionToken`). */
  token(): string | null;
  /**
   * Resolves the current token to its session and user, and extends a session that was last extended more than a day
   * ago. An unknown token → null; an expired session is deleted and → null. Never throws.
   */
  session(): SessionInfo | null;
  /** The signed-in user, or null (no error). */
  currentUser(): MockUser | null;
  /**
   * The signed-in user, or `401 sessionExpired`. With `roles`, a user of another role → `403 unauthorized`.
   * This is the first line of almost every mock method.
   */
  requireUser(roles?: UserRole | readonly UserRole[], options?: RequireOptions): MockUser;
  /** `requireUser("STUDENT")`. */
  requireStudent(): MockUser;
  /** `requireUser("TEACHER")` — endpoints a developer may not call (e.g. recording a parent call). */
  requireTeacher(): MockUser;
  /** `requireUser(["TEACHER", "DEVELOPER"])`. */
  requireStaff(options?: RequireOptions): MockUser;
  /** A DEVELOPER, else `403 developerRightsRequired` (developer-only endpoints). */
  requireDeveloper(): MockUser;
  /**
   * Creates a session for the user: a new opaque token, `expiresAt = now + 30 days`. Beyond
   * `LIMITS.maxSessionsPerUser` the oldest ones (by `expiresAt`, i.e. the longest unused) are closed.
   */
  createSession(userId: string): Session;
  /** Deletes the session of this token (logout). */
  deleteSession(token: string): void;
  /** Deletes every session of the user (password change / reset, account deletion). Returns the number removed. */
  deleteSessionsOfUser(userId: string): number;
  /** Deletes the user's OWN expired sessions (the site does it on every successful sign-in). */
  purgeExpiredSessions(userId: string): void;
  /** The wire projection of a user (`AuthenticatedUser`) — never carries the password. */
  toAuthenticatedUser(user: MockUser): AuthenticatedUser;
}

const TOKEN_BYTES = 32;

/** 64 hex characters, like the site's session token. Random on purpose: a token is a secret, not fixture data. */
function generateToken(): string {
  const bytes = new Uint8Array(TOKEN_BYTES);
  const source = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (source?.getRandomValues) {
    source.getRandomValues(bytes);
  } else {
    // Demo data only: the mock never leaves the device, so a non-cryptographic fallback is acceptable.
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  }
  let token = "";
  for (const byte of bytes) token += byte.toString(16).padStart(2, "0");
  return token;
}

export function createAuth(core: MockCore, getToken: () => string | null): MockAuth {
  const { store, errors } = core;

  const session = (): SessionInfo | null => {
    const token = getToken();
    if (!token) return null;
    const row = store.sessions.findUnique("token", token);
    if (!row) return null;
    if (new Date(row.expiresAt).getTime() <= core.now()) {
      store.sessions.delete(row.id);
      return null;
    }
    const user = store.users.get(row.userId);
    if (!user) {
      store.sessions.delete(row.id);
      return null;
    }
    // The visit counts as the new start of the term (at most one write a day).
    const now = core.now();
    if (!isSessionExtensionDue(new Date(row.expiresAt), now)) return { session: row, user };
    return { session: store.sessions.update(row.id, { expiresAt: sessionExpiry(now).toISOString() }), user };
  };

  const signedIn = (options?: RequireOptions): MockUser => {
    const info = session();
    if (!info) throw errors.sessionExpired();
    if (options?.legal !== false && legalStatusOf(store, info.user).gate !== "ok") throw errors.legalRequired();
    return info.user;
  };

  const requireUser = (roles?: UserRole | readonly UserRole[], options?: RequireOptions): MockUser => {
    const user = signedIn(options);
    if (roles !== undefined) {
      const allowed: readonly UserRole[] = typeof roles === "string" ? [roles] : roles;
      if (!allowed.includes(user.role)) throw errors.unauthorized();
    }
    return user;
  };

  return {
    token: getToken,
    session,
    currentUser: () => session()?.user ?? null,
    requireUser,
    requireStudent: () => requireUser("STUDENT"),
    requireTeacher: () => requireUser("TEACHER"),
    requireStaff: (options) => requireUser(["TEACHER", "DEVELOPER"], options),
    requireDeveloper() {
      const user = signedIn();
      if (user.role !== "DEVELOPER") throw errors.developerRightsRequired();
      return user;
    },
    createSession(userId) {
      const createdAt: IsoDateTime = core.nowIso();
      const surplus = store.sessions
        .by("userId", userId)
        .sort((left, right) => right.expiresAt.localeCompare(left.expiresAt) || right.createdAt.localeCompare(left.createdAt))
        .slice(LIMITS.maxSessionsPerUser - 1);
      for (const row of surplus) store.sessions.delete(row.id);
      return store.sessions.insert({
        id: store.nextId("ses"),
        token: generateToken(),
        userId,
        expiresAt: sessionExpiry(core.now()).toISOString(),
        createdAt,
      });
    },
    deleteSession(token) {
      const row = store.sessions.findUnique("token", token);
      if (row) store.sessions.delete(row.id);
    },
    deleteSessionsOfUser(userId) {
      const rows = store.sessions.by("userId", userId);
      for (const row of rows) store.sessions.delete(row.id);
      return rows.length;
    },
    purgeExpiredSessions(userId) {
      const now = core.now();
      for (const row of store.sessions.by("userId", userId)) if (new Date(row.expiresAt).getTime() <= now) store.sessions.delete(row.id);
    },
    toAuthenticatedUser: (user) => ({ id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt }),
  };
}
