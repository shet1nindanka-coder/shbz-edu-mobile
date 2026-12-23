/**
 * The call link of a person who is not signed in yet.
 *
 * A lesson's video call is joined by a shared link, `/call/<id>` (96 §4.3, the site's `/login?next=`). Opened signed
 * out, the route does not exist for the navigator and the app lands on the login form; the path waits here and is
 * opened after the sign-in. Only a call link is kept, and only through the site's own check (`safeCallNextPath`): no
 * other address may choose what opens after a sign-in. In memory only, never on disk.
 *
 * Pure: `use-pending-link.ts` listens to the device, `linkAfterSignIn` is asked once by the shell.
 */
import { safeCallNextPath } from "@/domain/lesson-call-link";

import type { AppLink } from "./routes";

const CALL_PREFIX = "/call/";

let pendingPath: string | null = null;

/**
 * The path of a URL the app was opened with: `shbz://call/x` and `shbz:///call/x` (the scheme has no host, so the first
 * segment is in its place), `exp://host:8081/--/call/x` (Expo Go), `https://host/call/x` (web), or a bare path.
 */
function pathOfUrl(url: string): string {
  const bare = url.replace(/[?#].*$/, "");
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(bare);
  if (!scheme) return bare;
  const rest = bare.slice(scheme[0].length);
  const expoGo = rest.indexOf("/--/");
  if (expoGo >= 0) return rest.slice(expoGo + 3);
  if (/^https?$/i.test(scheme[1] ?? "")) return rest.includes("/") ? rest.slice(rest.indexOf("/")) : "/";
  return `/${rest.replace(/^\/+/, "")}`;
}

/** Keeps `url` when it is a call link (the latest one wins); anything else is ignored. True when it was kept. */
export function rememberPendingLink(url: string | null | undefined): boolean {
  const path = url ? safeCallNextPath(pathOfUrl(url).replace(/\/+$/, "")) : null;
  if (path === null) return false;
  pendingPath = path;
  return true;
}

/** The kept link, once: it is forgotten as soon as it is read. */
export function takePendingLink(): AppLink | null {
  const path = pendingPath;
  pendingPath = null;
  return path === null ? null : { screen: "lessonCall.main", lessonId: path.slice(CALL_PREFIX.length) };
}

/**
 * What opens over the role's home right after a sign-in: the call the person came for, else the settings when his
 * password is weak, else nothing. The link wins, as on the site (95-sync-shell §2.3).
 */
export function linkAfterSignIn(options: { passwordWeak?: boolean } = {}): AppLink | null {
  return takePendingLink() ?? (options.passwordWeak ? { screen: "shell.settings", passwordWeak: true } : null);
}
