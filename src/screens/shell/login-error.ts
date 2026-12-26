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
};

export type LoginErrorTexts = {
  login: {
    rateLimitedFor: string;
    minuteForms: readonly string[];
    errors: { empty: string; invalid: string; rateLimited: string };
  };
  /** `m.shell.login`: one field alone is empty (the site says «Введите логин и пароль» of either). */
  field: { emptyLogin: string; emptyPassword: string };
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
      return texts.login.errors.empty;
    case 'emptyLogin':
    case 'emptyPassword':
      return texts.field[failure.code];
    case 'invalidCredentials':
      return texts.login.errors.invalid;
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
