/**
 * The client of ONE session (101-sync-contract §18.3). A request belongs to the session in which its chain was begun: «wait, then send» and «upload, then
 * submit» went on after a sign-out, and the second request left with the token of whoever had signed in since — a solution handed in, a homework check
 * begun, a parent call written down in the name of the next user of the phone. And what an answer writes lies in memory under keys two users share.
 *
 * So `useApi()` is a client of the session its page was opened in (`SessionProvider`). Once that is over, nothing more is sent: what is asked of it is refused as
 * the server refuses who has no session, and the one who is signed in hears nothing of it. An answer that is still on its way is not told at all: the chain
 * waits for good, and goes with the page that began it. (Not so what is asked later: a page that is just leaving reads once more, and such a read would stand in
 * the cache as running for ever.) Pure: no React.
 */
import { API_MEMBERS, type ApiClient, type ApiMember, type FileService } from '@/api/client';
import { ApiError } from '@/api/errors';

type Call = (...args: unknown[]) => unknown;
/** The methods that answer at once. */
type AtOnce = { [M in ApiMember]: { [K in keyof ApiClient[M]]: ApiClient[M][K] extends (...args: never[]) => Promise<unknown> ? never : K }[keyof ApiClient[M]] }[ApiMember];

/** They are not stopped: a subscription has to give its «off», the address of a file is only a text. */
const AT_ONCE: Readonly<Record<AtOnce, true>> = { subscribeRealtime: true, subscribe: true, getHandoutUrl: true };

function whileOn<T>(isOver: () => boolean, ask: () => T | PromiseLike<T>): Promise<T> {
  if (isOver()) return Promise.reject(new ApiError({ code: 'sessionExpired', status: 401, message: '' }));
  const answer = Promise.resolve(ask());
  return new Promise((resolve, reject) => {
    answer.then(
      (value) => (isOver() ? undefined : resolve(value)),
      (error: unknown) => (isOver() ? undefined : reject(error)),
    );
  });
}

export function apiOfSession<T extends ApiClient>(client: T, isOver: () => boolean): T {
  const bound = { ...client };
  for (const member of API_MEMBERS) {
    const methods = client[member] as unknown as Record<string, Call>;
    (bound as ApiClient)[member] = Object.fromEntries(
      // Looked up at the call: a test, or the demo, may have put another one in its place.
      Object.keys(methods).map((name) => [name, (...args: unknown[]) => (name in AT_ONCE ? methods[name](...args) : whileOn(isOver, () => methods[name](...args)))]),
    ) as never;
  }
  return bound;
}

/** The same of the files: a document of the former user opened the sharing of the phone in front of the next one. */
export function filesOfSession(files: FileService, isOver: () => boolean): FileService {
  return {
    source: (...args) => files.source(...args),
    download: (...args) => whileOn(isOver, () => files.download(...args)),
    describe: (...args) => whileOn(isOver, () => files.describe(...args)),
  };
}
