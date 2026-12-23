/**
 * Failed sign-ins of one account — the mock port of the site's `lib/login-limits.ts` (95-sync-shell §2.2): 20 in 15
 * minutes from everywhere, and by the day 40 from one address and 400 from everywhere. The device is one address
 * (`MOCK_CLIENT_IP`). The site's «знакомое устройство» is not modelled: there is no second person on it.
 */
import { RATE_LIMITS } from "@/api/types";

import { MOCK_CLIENT_IP } from "../controls";
import type { MockLimiter, RateLimitResult } from "./rate-limit";

const WINDOWS = [
  { scope: "login:login", identifier: (login: string) => login },
  { scope: "login:address-day", identifier: (login: string) => `${MOCK_CLIENT_IP}|${login}` },
  { scope: "login:login-day", identifier: (login: string) => login },
] as const;

/** Counts an attempt. A refusal is the first exceeded window. */
export function consumeLoginAttempt(limits: MockLimiter, login: string): RateLimitResult & { scope: (typeof WINDOWS)[number]["scope"] } {
  let last: ReturnType<typeof consumeLoginAttempt> | undefined;
  for (const { scope, identifier } of WINDOWS) {
    const rule = RATE_LIMITS[scope];
    last = { ...limits.consumeFixed(scope, identifier(login), rule.limit, rule.windowSeconds * 1000), scope };
    if (!last.allowed) break;
  }
  return last!;
}

/** A correct sign-in starts the counters anew. */
export function clearLoginAttempts(limits: MockLimiter, login: string): void {
  for (const { scope, identifier } of WINDOWS) limits.reset(scope, identifier(login));
}

/**
 * The password was set by a teacher or the developer: the old failures have nothing to do with the new one. The count
 * by addresses stays until its 24 hours end.
 */
export function forgetLoginAttempts(limits: MockLimiter, login: string): void {
  limits.reset("login:login", login);
  limits.reset("login:login-day", login);
}
