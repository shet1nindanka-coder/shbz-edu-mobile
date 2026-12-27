/**
 * The error line of the login form, kept as a CODE and rendered on every pass (pure).
 *
 * The server's `message` is already localised — in the language of the request. The login screen has a
 * language switch right above the form, so a stored message would stay in the old language after a
 * switch. The site renders this notice from the dictionary by its code (docs/spec/01-shell-auth.md, table
 * of login errors); so does this module. Only an answer whose code has no login text keeps the server's
 * own message.
 */
import type { Locale } from '@/api/types';
import { format, plural } from '@/lib/i18n/format';

export type LoginFailure = {
  /** `ApiError.code`, or `empty` / `emptyLogin` / `emptyPassword` (client-side check) / `unknown` (not an API error). */
  code: string;
  /** `params.minutes` of a rate-limit refusal (1..60), when the server named it. */
  minutes?: number;
  /** The server's message in the language of the request — the fallback for codes without a login text. */
  message?: string;
  /** The device had no connection then: it says nothing once the connection is back. */
  offline?: boolean;
  /** Of a wrong login or password: what to look at. */
  check?: LoginCheck;
};

/**
 * What a refused sign-in may have been about. Three pupils typed a right password anew over a wrong login, or a password in Russian letters,
 * and read the same sentence every time (Алиса, Мария, Марк, round 8). Only the kind of the slip is kept, never the password; none of it says
 * whether there is such a login.
 */
export type LoginCheck =
  /** The password had a space at an end, or Cyrillic letters. A fact, not advice: there are such passwords. */
  | { kind: 'edgeSpace' | 'cyrillic' }
  /** One login has been refused so often that the sign-in is about to be locked. */
  | { kind: 'lockNear' }
  /** Nothing is seen in the password: the login as it was typed, to stand beside the one he was given. */
  | { kind: 'login'; login: string };

/** The server locks a login after eight refusals. */
const LOCK_NEAR_FROM = 5;

/** `refusals` — how many in a row this login has had on this visit, with this one. */
export function loginCheckOf(login: string, password: string, refusals: number): LoginCheck {
  if (password !== password.trim()) return { kind: 'edgeSpace' };
  if (/[а-яё]/i.test(password)) return { kind: 'cyrillic' };
  return refusals >= LOCK_NEAR_FROM ? { kind: 'lockNear' } : { kind: 'login', login: login.trim() };
}

export type LoginErrorTexts = {
  login: {
    rateLimitedFor: string;
    minuteForms: readonly string[];
    errors: { invalid: string; rateLimited: string };
  };
  /** `m.shell.login`: which field is empty (the site says «Введите логин и пароль.» of either), and the second line of a refusal. */
  field: { empty: string; emptyLogin: string; emptyPassword: string; hadEdgeSpace: string; hadCyrillic: string; lockNear: string; loginWas: string };
  /** `dict.connection.offlineAny` */
  network: string;
  /** `dict.connection.serverFailed` */
  serverFailed: string;
};

/** The site never names a longer wait (`params.minutes` is 1..60): the limits of a day end hours later, not in «1380 минут». */
const MAX_WAIT_MINUTES = 60;

/** Whole minutes of a wait as the notice says them, 1..60. */
export function loginWaitMinutes(seconds: number): number {
  return Math.min(MAX_WAIT_MINUTES, Math.max(1, Math.ceil(seconds / 60)));
}

/** Which field was left empty; `empty` — both, or one that is too long for the server. */
export function emptyFieldOf(login: string, password: string): 'emptyLogin' | 'emptyPassword' | 'empty' {
  if (login !== '' && password === '') return 'emptyPassword';
  return login === '' && password !== '' ? 'emptyLogin' : 'empty';
}

/** What to remember about a rejected sign-in. */
export function loginFailureOf(error: { code: string; message: string; params?: Record<string, unknown> }): LoginFailure {
  const minutes = error.params?.minutes;
  return typeof minutes === 'number' && Number.isFinite(minutes) && minutes >= 1
    ? { code: error.code, minutes: Math.min(MAX_WAIT_MINUTES, Math.floor(minutes)), message: error.message }
    : { code: error.code, message: error.message };
}

/**
 * Whether the typed password stays in its field after a rejected sign-in. Only when the attempt got no answer — it is
 * sent again as it is; whatever the server answered, the password is typed anew (95-sync-shell §2.6).
 */
export function keepsPassword(failure: LoginFailure): boolean {
  return failure.code === 'network';
}

/** The text of the notice in the current interface language. */
export function loginFailureText(failure: LoginFailure, locale: Locale, texts: LoginErrorTexts): string {
  switch (failure.code) {
    case 'empty':
    case 'emptyLogin':
    case 'emptyPassword':
      return texts.field[failure.code];
    case 'invalidCredentials':
      // A line of its own: what was refused, then where to look.
      return failure.check ? `${texts.login.errors.invalid}\n${checkText(failure.check, texts.field)}` : texts.login.errors.invalid;
    case 'rateLimited':
      return failure.minutes === undefined
        ? texts.login.errors.rateLimited
        : format(texts.login.rateLimitedFor, { minutes: plural(locale, failure.minutes, texts.login.minuteForms) });
    case 'network':
      return texts.network;
    default:
      return failure.message || texts.serverFailed;
  }
}

function checkText(check: LoginCheck, texts: LoginErrorTexts['field']): string {
  switch (check.kind) {
    case 'edgeSpace':
      return texts.hadEdgeSpace;
    case 'cyrillic':
      return texts.hadCyrillic;
    case 'lockNear':
      return texts.lockNear;
    case 'login':
      return format(texts.loginWas, { login: check.login });
  }
}
