/**
 * `ShellApi` on the mock store: session, profile, notifications, streak, number search, realtime
 * (docs/spec/01-shell-auth.md §3 – §5; 00 §2.1 – §2.4; 90-addendum-6 §7 – §8).
 */
import type { ShellApi } from "@/api/client";
import type { ApiError } from "@/api/errors";
import { LIMITS, META_LIMITS, RATE_LIMITS, SERVER_TIME_ZONE } from "@/api/types";
import { normalizeUserName, validateLoginInput, validatePasswordChangeInput } from "@/domain/account-validation";
import { MINUTE_MS } from "@/domain/moscow-time";
import { suggestNearNumbers, suggestNumbers } from "@/domain/number-suggest";
import { isPasswordFromName } from "@/domain/password-policy";
import { computeStudentStreak } from "@/domain/student-streak";
import { personNameKey } from "@/domain/text";
import { format, plural } from "@/lib/i18n/format";

import type { MockContext } from "../context";
import { MOCK_CLIENT_IP } from "../controls";
import { DEMO_PASSWORDS } from "../fixtures/ids";
import { HOMEWORK_SUBMITTED_TYPE } from "../rules/homework-notice";
import { clearLoginAttempts, consumeLoginAttempt } from "../rules/login-limits";
import { retryAfterSeconds, type RateLimitResult } from "../rules/rate-limit";

/**
 * The site's `LOGIN_BLOCKED_AUDIT_COOLDOWN_MS` (`actions/auth.ts`): under a brute force every attempt is refused,
 * the journal gets one `auth.login_blocked` row in 10 minutes per address (the address limits) or per login (the
 * account limits); the repeats go to `meta.suppressed`.
 */
const LOGIN_BLOCKED_AUDIT_COOLDOWN_MS = 10 * MINUTE_MS;

/** [MOBILE] The shared demo passwords are never «слабый»: `teacher123` of `teacher@…` would be, at every sign-in. */
const DEMO_PASSWORD_VALUES: readonly string[] = Object.values(DEMO_PASSWORDS);

export function createShell(ctx: MockContext): ShellApi {
  const { store, errors, auth, limits } = ctx;

  /** `429 rateLimited` of the login: «…через N минут», `params.minutes` 1..60, `retryAfterSeconds`. */
  const loginRateLimited = (result: RateLimitResult): ApiError => {
    const seconds = retryAfterSeconds(result);
    const minutes = Math.min(60, Math.max(1, Math.ceil(seconds / 60)));
    const texts = ctx.dict().login;
    return errors.make({
      status: 429,
      code: "rateLimited",
      message: format(texts.rateLimitedFor, { minutes: plural(ctx.locale(), minutes, texts.minuteForms) }),
      params: { minutes },
      retryAfterSeconds: seconds,
    });
  };

  /**
   * The login for the journal: people type their password into the login field, and the journal lives for months — a
   * login that does not exist on the platform is written masked (95-sync-shell §2.2).
   */
  const loginForJournal = (login: string): string => (store.users.findUnique("email", login) ? login : `${login.slice(0, 2)}…`);

  /**
   * A refused attempt. `auditLoginBlocked` of the site (93-sync-shell §2.10, §3.6.7): the limits of the address share
   * the key of the address, the limits of the account have the key of the login. No actor: nobody is signed in.
   */
  const refuseLogin = (limit: "address" | "account", login: string, result: RateLimitResult): never => {
    const throttleKey = limit === "account" ? `login:${login}` : `ip:${MOCK_CLIENT_IP}`;
    const minutes = Math.max(1, Math.ceil(retryAfterSeconds(result) / 60));
    const shown = loginForJournal(login);
    ctx.audit.throttled(`auth.login_blocked:${throttleKey}`, LOGIN_BLOCKED_AUDIT_COOLDOWN_MS, (suppressed) => {
      ctx.audit.write({
        category: "AUTH",
        action: "auth.login_blocked",
        outcome: "failed",
        text: { key: "auth.login.blocked", params: { login: shown, minutes } },
        meta: { login: shown, limit, suppressed },
      });
    });
    throw loginRateLimited(result);
  };

  const consumeSlidingLogin = (scope: "login:ip" | "login:ip-login" | "login:success", identifier: string): RateLimitResult => {
    const rule = RATE_LIMITS[scope];
    return limits.consumeSliding(scope, identifier, rule.limit, rule.windowSeconds * 1000);
  };

  /**
   * The name of a teacher or of the developer, whatever way it is spelled: in a call and on a whiteboard nobody's role
   * is written, and such a student would be taken for him.
   */
  const isStaffName = (name: string): boolean => {
    const key = personNameKey(name);
    return store.users.some((person) => person.role !== "STUDENT" && personNameKey(person.name) === key);
  };

  return {
    async getMeta() {
      return {
        serverNow: ctx.nowIso(),
        timeZone: SERVER_TIME_ZONE,
        locales: ["ru", "en"],
        loginHelpContact: ctx.settings().loginHelpContact,
        limits: META_LIMITS,
      };
    },

    async login(input) {
      // 1. Shape. Consumes no limiter slot.
      const parsed = validateLoginInput(String(input?.login ?? ""), String(input?.password ?? ""));
      if (!parsed.ok) return errors.fail({ status: 400, code: "empty", message: (dict) => dict.login.errors.empty });
      const { login, password } = parsed;

      // 2–3. The limiters run BEFORE the credentials are checked: a refused attempt is refused even with the correct
      // password and for a login that does not exist. The device plays the client address. Only failures count: a
      // correct sign-in gives its hit back below. A refusal writes the throttled `auth.login_blocked` journal row.
      const address = consumeSlidingLogin("login:ip", MOCK_CLIENT_IP);
      if (!address.allowed) return refuseLogin("address", login, address);
      const addressLogin = consumeSlidingLogin("login:ip-login", `${MOCK_CLIENT_IP}:${login}`);
      if (!addressLogin.allowed) return refuseLogin("address", login, addressLogin);
      const account = consumeLoginAttempt(limits, login);
      if (!account.allowed) return refuseLogin("account", login, account);

      // 4–5. Credentials. Demo accounts only: the mock compares plain text.
      const user = store.users.findUnique("email", login);
      if (!user || user.password !== password) {
        const shown = loginForJournal(login);
        ctx.audit.write({
          category: "AUTH",
          action: "auth.login",
          outcome: "failed",
          text: { key: "auth.login.failed", params: { login: shown } },
          meta: { login: shown, reason: "invalid_credentials" },
        });
        return errors.fail({ status: 401, code: "invalidCredentials", message: (dict) => dict.login.errors.invalid });
      }

      // 6. A success gives the address its hit back and clears the counters of the login — not without end: past 20
      // sign-ins into one account in 10 minutes they stay as they are.
      limits.refundSliding("login:ip", MOCK_CLIENT_IP);
      if (consumeSlidingLogin("login:success", user.id).allowed) {
        limits.reset("login:ip-login", `${MOCK_CLIENT_IP}:${login}`);
        clearLoginAttempts(limits, login);
      }
      auth.purgeExpiredSessions(user.id);
      const session = auth.createSession(user.id);
      ctx.audit.write({ category: "AUTH", action: "auth.login", actor: user, text: { key: "auth.login" } });

      // An old password made from the name or the login is easy to guess: the person is asked to change it (§2.3).
      const passwordWeak = !DEMO_PASSWORD_VALUES.includes(password) && isPasswordFromName(password, { name: user.name, login: user.email });
      return {
        token: session.token,
        expiresAt: session.expiresAt,
        user: auth.toAuthenticatedUser(user),
        ...(passwordWeak ? { passwordWeak: true as const } : {}),
        legal: ctx.legal.status(user),
      };
    },

    async logout() {
      const user = auth.requireUser(undefined, { legal: false });
      const token = auth.token();
      if (token) auth.deleteSession(token);
      ctx.audit.write({ category: "AUTH", action: "auth.logout", actor: user, text: { key: "auth.logout" } });
      // The stream of the signed-out user closes and frees its slot.
      ctx.realtime.sessionChanged();
    },

    async getMe() {
      const info = auth.session();
      if (!info) throw errors.sessionExpired();
      return { user: auth.toAuthenticatedUser(info.user), sessionExpiresAt: info.session.expiresAt, legal: ctx.legal.status(info.user) };
    },

    async updateProfile(input) {
      const user = auth.requireUser();
      // The site's order (`actions/profile.ts`): shape → limiter → a name of the staff → write.
      const name = normalizeUserName(String(input?.name ?? ""));
      if (name === null) return errors.fail({ status: 400, code: "infoInvalid", message: (dict) => dict.settings.notices.infoInvalid });
      limits.enforce("profile:name-update", { message: (dict) => dict.settings.notices.infoRateLimited });
      // His own name in another spelling stays allowed, also when a teacher who came later has the same one.
      if (user.role === "STUDENT" && personNameKey(name) !== personNameKey(user.name) && isStaffName(name)) {
        return errors.fail({ status: 409, code: "infoNameTaken", message: (dict) => dict.settings.notices.infoNameTaken });
      }

      const updated = store.users.update(user.id, { name, updatedAt: ctx.nowIso() });
      if (name !== user.name) {
        // The name is the only thing a student is known by in a call, on a board and in a request to join.
        ctx.audit.write({
          category: "DATA",
          action: "profile.name_change",
          actor: user,
          targetType: "User",
          targetId: user.id,
          targetLabel: name,
          text: { key: "profile.name_changed", params: { from: user.name, to: name } },
        });
      }
      return { user: auth.toAuthenticatedUser(updated) };
    },

    async changePassword(input) {
      const user = auth.requireUser();
      const parsed = validatePasswordChangeInput({
        currentPassword: String(input?.currentPassword ?? ""),
        newPassword: String(input?.newPassword ?? ""),
        confirmPassword: String(input?.confirmPassword ?? ""),
        // A password made from his own name or login is refused like a common one (95-sync-shell §2.3).
        owner: { name: user.name, login: user.email },
      });
      if (!parsed.ok) {
        if (parsed.error === "mismatch") {
          return errors.fail({ status: 400, code: "passwordMismatch", message: (dict) => dict.settings.notices.passwordMismatch });
        }
        return errors.fail({
          status: 400,
          code: "passwordInvalid",
          message: (dict) => dict.settings.notices.passwordInvalid,
          ...(parsed.passwordProblem ? { details: { problem: parsed.passwordProblem } } : {}),
        });
      }

      // Consumed only by attempts that passed validation, BEFORE the current password is verified: a wrong
      // current password and a successful change both burn a slot, and nothing resets the bucket.
      const rule = RATE_LIMITS["profile:password-update"];
      const limit = limits.consumeFixed("profile:password-update", user.id, rule.limit, rule.windowSeconds * 1000);
      if (!limit.allowed) {
        throw errors.rateLimited(retryAfterSeconds(limit), (dict) => dict.settings.notices.passwordRateLimited);
      }

      if (user.password !== parsed.currentPassword) {
        // The site's journal rows of `actions/profile.ts` (93-sync-developer §3.3.5): a wrong current password
        // and a change, both on the user himself.
        ctx.audit.write({
          category: "AUTH",
          action: "profile.password_change",
          outcome: "failed",
          actor: user,
          targetType: "User",
          targetId: user.id,
          text: { key: "profile.password_change_rejected" },
        });
        return errors.fail({ status: 403, code: "passwordCurrent", message: (dict) => dict.settings.notices.passwordCurrent });
      }

      // One transaction: new password, every session of the user deleted, one new session for this device.
      const session = store.transaction(() => {
        store.users.update(user.id, { password: parsed.newPassword, updatedAt: ctx.nowIso() });
        auth.deleteSessionsOfUser(user.id);
        return auth.createSession(user.id);
      });
      // Signed out everywhere — and out of a running call.
      ctx.lessonCalls.removeUser(user.id);
      ctx.audit.write({
        category: "AUTH",
        action: "profile.password_change",
        actor: user,
        targetType: "User",
        targetId: user.id,
        text: { key: "profile.password_changed" },
      });
      // The old token is gone: the stream closes until the client installs the rotated token.
      ctx.realtime.sessionChanged();

      return { token: session.token, expiresAt: session.expiresAt };
    },

    async listNotifications() {
      const user = auth.requireUser();
      limits.enforce("api:notifications");
      // Lazy generation before listing; throttled inside. Parent-call reminders go to DEVELOPER readers only.
      if (user.role === "DEVELOPER") {
        ctx.notify.ensureParentCallReminders(user.id);
        ctx.notify.ensureDeveloperAlerts(user.id);
      }
      const response = ctx.notify.list(user.id, user.role);
      // «N фото ждут проверки» is a read of the check too: a seeded one starts its timer here (90-addendum-6 §5), or a teacher
      // who only watches the bell would never see it end (97-sync-student-shell §3.5).
      for (const { type, params } of response.notifications) {
        if (type !== HOMEWORK_SUBMITTED_TYPE || typeof params?.assignmentId !== "string") continue;
        const check = ctx.q.activeHomeworkCheck(params.assignmentId);
        if (check) ctx.jobs.touch(check.id);
      }
      return response;
    },

    async markNotificationsRead(input) {
      const user = auth.requireUser();
      limits.enforce("api:notifications");
      // Only a string id is honoured; anything else means "all".
      const notificationId = typeof input?.notificationId === "string" && input.notificationId ? input.notificationId : undefined;
      return { unreadCount: ctx.notify.markRead(user.id, notificationId) };
    },

    async getStreak() {
      const user = auth.requireStudent();
      limits.enforce("api:streak");
      return { streak: computeStudentStreak(ctx.q.timelineRows(user.id), ctx.now(), ctx.locale()) };
    },

    async suggestNumbers(query) {
      // The numbers of the bank say nothing about a pupil: open before the rules are accepted, as on the site (100 §8.1).
      auth.requireUser(undefined, { legal: false });
      limits.enforce("api:number-suggest");
      const typed = typeof query === "string" ? query : null;
      const bank = ctx.q.topicsOrdered().map((topic) => ({ id: topic.id, title: topic.title, homeworkNumbers: ctx.q.numbersOfTopic(topic.id) }));
      // One more than is shown: it says there are others. Rubbish in the query answers with empty lists, not with an error.
      const found = suggestNumbers(bank, typed, LIMITS.numberSuggestions + 1);
      return {
        items: found.slice(0, LIMITS.numberSuggestions),
        near: found.length === 0 ? suggestNearNumbers(bank, typed, LIMITS.numberSuggestions) : [],
        more: found.length > LIMITS.numberSuggestions,
      };
    },

    subscribeRealtime(listener, options) {
      return ctx.realtime.subscribe(listener, options);
    },

    async getLegalDocuments() {
      return ctx.legal.documents();
    },

    async acceptTerms() {
      const user = auth.requireStaff({ legal: false });
      // No journal row: the record of the acceptance is its own journal (100 §7.4).
      return ctx.legal.accept(user);
    },
  };
}
