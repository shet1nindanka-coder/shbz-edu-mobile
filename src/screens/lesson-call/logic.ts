/**
 * What the screens of a lesson call show, without React (docs/spec/95-sync-lesson-call.md §3.8.4, §3.9; the site's
 * `use-call-stage.ts`, `call-stage.tsx`, `call-problem.tsx`): the state of the page, names on narrow tiles, the one
 * message line, the one problem card, the quality of every tile. Pure: `tests/lesson-call-screen.test.ts`.
 */
import type { LessonCallPage } from "@/api/types";
import { pickMainTile, tileQuality, weakLink, type CallQuality, type MediaErrorKind } from "@/domain/lesson-call-view";
import type { CallEnd, CallSnapshot, CallStatus, CallTile } from "@/services/call";

// ───────────────────────────── the page ─────────────────────────────

/**
 * `call` — `CallHost` draws it: the check, the stage, the card of a call that has ended. `ready` — nothing is open yet
 * and it may be opened. `reopen` — a leader had removed the viewer and has let him back.
 */
export type CallPageState = "call" | "loading" | "failed" | "denied" | "disabled" | "upcoming" | "unscheduled" | "closed" | "blocked" | "ready" | "reopen";

export function callPageState(input: {
  /** The call of this lesson on this device. */
  here: { status: CallStatus; ended: CallEnd | null } | null;
  page: Pick<LessonCallPage, "enabled" | "phase" | "blocked"> | undefined;
  notFound: boolean;
  failed: boolean;
  /** «Удалён» holds until the server has said what is now. */
  rechecked: boolean;
}): CallPageState {
  const { here, page, rechecked } = input;
  const canEnter = page?.enabled === true && page.phase === "open" && !page.blocked;
  if (here) {
    // The leader has let the student back: the check comes by itself. Every other end stays until its card is closed.
    return here.status === "ended" && here.ended === "removed" && rechecked && canEnter ? "reopen" : "call";
  }
  if (input.notFound) return "denied";
  if (!page) return input.failed ? "failed" : "loading";
  if (!page.enabled) return "disabled";
  if (page.phase !== "open") return page.phase;
  return page.blocked ? "blocked" : "ready";
}

/** What the picture of the call is now. `setup` — before joining, and while the button of the check is joining. */
export type CallShape = "setup" | "stage" | "end";

/**
 * `straight` — «Вернуться в звонок» joins at once: there is no check, and none flashes by. `failedAway` — the way back has
 * failed while the call stands in its window: it stays there with the reason until its page is in front, and only a check
 * that was left goes away.
 */
export function callShape(previous: CallShape | null, status: CallStatus, straight = false, failedAway = false): CallShape {
  if (status === "ended") return "end";
  if (status === "preview") return (previous === null ? straight : failedAway && previous !== "setup") ? "stage" : "setup";
  return status === "connecting" && previous === "setup" ? "setup" : "stage";
}

// ───────────────────────────── names ─────────────────────────────

const words = (name: string) => name.trim().split(/\s+/).filter(Boolean);

/**
 * First names for narrow tiles; two namesakes get the first letter of the surname («Полина М.»), and if that is the same, too, the
 * whole name. Full namesakes cannot be told apart by any of it, so theirs stay short.
 */
export function shortNames(people: readonly { userId: string; name: string }[]): ReadonlyMap<string, string> {
  const byId = new Map(people.map((person) => [person.userId, person.name]));
  const first = (name: string) => words(name)[0] ?? name;
  const withInitial = (name: string) => [first(name), words(name)[1]?.[0]].filter(Boolean).join(" ").replace(/ (\S)$/, " $1.");
  const forms = [first, withInitial];
  return new Map(
    [...byId].map(([id, name]) => {
      const own = forms.find((form) => ![...byId].some(([other, otherName]) => other !== id && otherName !== name && form(otherName) === form(name)));
      return [id, own ? own(name) : name];
    }),
  );
}

/** From this width a tile has room for the whole name. */
export const FULL_NAME_FROM = 200;

// ───────────────────────────── who is large, and how well ─────────────────────────────

export function mainTileOf(snapshot: Pick<CallSnapshot, "tiles" | "pinnedKey" | "speakerId">, previousKey: string | null): CallTile | null {
  const { tiles, pinnedKey, speakerId } = snapshot;
  const picked = pickMainTile(
    tiles.map((tile) => ({ ...tile, track: tile.video })),
    { pinnedKey, speakerId, previousKey },
  );
  // The tile itself, not its copy: an unchanged one must not be drawn again.
  return tiles.find((tile) => tile.key === picked?.key) ?? null;
}

/**
 * [MOBILE] Who is in the floating window. It is small and it is there for the picture: somebody who speaks with the camera off does not
 * put his initials in place of the teacher's notebook — his name is heard, the ring and the page of the call show him. Pinned → a
 * shared screen → the speaker, if he has a picture → the one shown before → a leader → anybody with a picture; nobody has one —
 * as on the page.
 */
export function windowTileOf(snapshot: Pick<CallSnapshot, "tiles" | "pinnedKey" | "speakerId">, previousKey: string | null): CallTile | null {
  const { tiles, pinnedKey, speakerId } = snapshot;
  const seen = tiles.filter((tile) => !tile.self && tile.video !== null);
  return (
    tiles.find((tile) => tile.key === pinnedKey) ??
    tiles.find((tile) => !tile.self && tile.screen) ??
    seen.find((tile) => tile.userId === speakerId) ??
    seen.find((tile) => tile.key === previousKey) ??
    seen.find((tile) => tile.role === "leader") ??
    seen[0] ??
    mainTileOf(snapshot, previousKey)
  );
}

// ───────────────────────────── the small tiles ─────────────────────────────

/** A pupil finds the teacher at one place: the leaders stand first among the small tiles, the rest as they came in. */
export function smallTiles(tiles: readonly CallTile[], mainKey: string | null, viewer: CallTile["role"]): CallTile[] {
  const others = tiles.filter((tile) => !tile.self && tile.key !== mainKey);
  return viewer === "student" ? [...others.filter((tile) => tile.role === "leader"), ...others.filter((tile) => tile.role !== "leader")] : others;
}

/** So long after the large picture has changed a press is still meant for who stood there before. */
const PRESS_MEANT_BEFORE_MS = 700;

/** The row of the small tiles as it was before the large one changed, and when that was. */
export type TilesBefore = { at: number; keys: readonly string[] };

/**
 * Whom a press on the small tile at `index` is for. In a call of three every new speaker puts the former large one into the very place the
 * finger is on its way to: Артём pressed «Анна» and pinned Полина. `keys` — who stands there now.
 */
export function pressedTile(input: { index: number; keys: readonly string[]; before: TilesBefore | null; inCall: readonly string[]; now: number }): string | null {
  const { index, keys, before, inCall, now } = input;
  const meant = before && now - before.at < PRESS_MEANT_BEFORE_MS ? before.keys[index] : undefined;
  return (meant !== undefined && inCall.includes(meant) ? meant : keys[index]) ?? null;
}

export function qualityPlan(input: {
  tiles: readonly CallTile[];
  mainKey: string | null;
  pinnedKey: string | null;
  /** False: collapsed, or the app is in the background — nothing is shown and nothing is asked for. */
  visible: boolean;
  /** The others are on the screen, too: the grid, the strip. */
  showOthers: boolean;
  zoomed: boolean;
  /** Pixels, not points. */
  mainWidth: number;
  tileWidth: number;
}): Map<string, CallQuality> {
  const remote = input.tiles.filter((tile) => !tile.self);
  const remoteCount = new Set(remote.map((tile) => tile.userId)).size;
  return new Map(
    remote.map((tile) => {
      const main = tile.key === input.mainKey;
      return [
        tile.key,
        tileQuality({
          visible: input.visible && (main || input.showOthers),
          main,
          pinned: tile.key === input.pinnedKey,
          screen: tile.screen,
          zoomed: input.zoomed,
          remoteCount,
          widthPx: main ? input.mainWidth : input.tileWidth,
        }),
      ];
    }),
  );
}

/** Whose link spoils the large picture right now; it is named only when this has lasted (`WEAK_AFTER_MS`). */
export function weakNow(snapshot: Pick<CallSnapshot, "status" | "ownLink">, main: CallTile | null, wanted: CallQuality, received: number): "own" | "remote" | null {
  if (snapshot.status !== "connected") return null;
  if (main && !main.self && main.video) return weakLink({ wanted, received, sent: main.sentSize, own: snapshot.ownLink, remote: main.link });
  return snapshot.ownLink === "poor" || snapshot.ownLink === "lost" ? "own" : null;
}

export const isAlone = ({ status, tiles }: Pick<CallSnapshot, "status" | "tiles">): boolean => status === "connected" && !tiles.some((tile) => !tile.self);

/**
 * [MOBILE] (102 · 3.8) A pupil comes in silent, and alone with his teacher he would talk for minutes before he finds out that nobody hears him. In a
 * lesson of several silence is normal, so nothing is said there. `heard` — his microphone has been on since he came in: then he knows the button.
 */
export function isUnheard({ status, micOn, micProblem, tiles }: Pick<CallSnapshot, "status" | "micOn" | "micProblem" | "tiles">, viewer: CallTile["role"], heard: boolean): boolean {
  if (viewer !== "student" || status !== "connected" || micOn || micProblem || heard) return false;
  const others = tiles.filter((tile) => !tile.self);
  return new Set(others.map((tile) => tile.userId)).size === 1 && others[0]?.role === "leader";
}

// ───────────────────────────── one message, one card ─────────────────────────────

/** What a press has done, and what is on right after joining: a few seconds in the place of the other messages. */
export type CallSaid = "unseen" | "micOn" | "micOff" | "cameraOn" | "cameraOff" | "rotated" | "enlarged";

/** Right after joining: whatever is off is named, both together in one phrase; null — he is seen and heard. */
export function saidOnJoin({ micOn, cameraOn, cameraBusy }: Pick<CallSnapshot, "micOn" | "cameraOn" | "cameraBusy">): CallSaid | null {
  const camera = cameraOn || cameraBusy;
  if (!micOn && !camera) return "unseen";
  return micOn ? (camera ? null : "cameraOff") : "micOff";
}

/**
 * A leader's shared screen that has come while another picture is pinned: a pin holds the large place (the site's rule), and she watched the
 * wrong picture for a minute (Софья, round 8). `known` — the shared screens of the moment before; `asked` — the one that is being told of. It
 * is told of until the pin is off or the sharing ends. One that was there already when he pinned another is his own choice.
 */
export function sharedBehindPin(input: { tiles: readonly CallTile[]; pinnedKey: string | null; known: readonly string[]; asked: string | null }): string | null {
  const { tiles, pinnedKey, known, asked } = input;
  const shared = leaderScreens(tiles).filter((key) => key !== pinnedKey);
  if (pinnedKey === null) return null;
  if (asked !== null && shared.includes(asked)) return asked;
  return shared.find((key) => !known.includes(key)) ?? null;
}

export const leaderScreens = (tiles: readonly CallTile[]): string[] => tiles.filter((tile) => tile.screen && !tile.self && tile.role === "leader").map((tile) => tile.key);

export type CallMessage =
  | { kind: "said"; said: CallSaid }
  | { kind: "sharing"; key: string; name: string }
  | { kind: "unheard" }
  | { kind: "failed" | "connecting" | "reconnecting" | "alone" | "frozen" | "weakOwn" | "weakRemote" }
  | { kind: "link"; /** Null — copied; otherwise the address itself: the clipboard refused. */ address: string | null }
  | { kind: "notice"; notice: NonNullable<CallSnapshot["notice"]>["kind"] };

/** One line at a time, the most important first (95 §3.9.2). */
export function callMessage(input: {
  snapshot: Pick<CallSnapshot, "status" | "notice" | "tiles">;
  /** The device has a connection. Without one the strip over the app says so, and «подключаемся снова» under it was the same once more. */
  online: boolean;
  failed: boolean;
  /** undefined — nothing was copied. */
  link: string | null | undefined;
  frozen: boolean;
  weak: "own" | "remote" | null;
  /** `sharedBehindPin`, with the first name of the leader. */
  sharing?: { key: string; name: string } | null;
  said?: CallSaid | null;
  /** `isUnheard`, on the page alone: in the window the white crossed microphone stands right under the picture. */
  unheard?: boolean;
}): CallMessage | null {
  const { snapshot } = input;
  if (input.failed) return { kind: "failed" };
  if (input.link !== undefined) return { kind: "link", address: input.link };
  if (snapshot.notice) return { kind: "notice", notice: snapshot.notice.kind };
  if (snapshot.status === "reconnecting" && !input.online) return null;
  if (snapshot.status === "connecting" || snapshot.status === "reconnecting") return { kind: snapshot.status };
  if (input.sharing) return { kind: "sharing", ...input.sharing };
  // For a moment, and over a line that stands there for minutes: the answer to a press, or nothing would seem to have come of it.
  // What is off right after joining has a better word, one that helps: only joining says these two while his microphone has not been on.
  const isOfJoining = input.said === "unseen" || input.said === "micOff";
  if (input.said && !(input.unheard && isOfJoining)) return { kind: "said", said: input.said };
  if (input.unheard) return { kind: "unheard" };
  if (isAlone(snapshot)) return { kind: "alone" };
  // A picture that stands still matters more than a weak link: it may be taken for a live notebook.
  if (input.frozen && snapshot.status === "connected") return { kind: "frozen" };
  return input.weak ? { kind: input.weak === "own" ? "weakOwn" : "weakRemote" } : null;
}

/** Advance of a letter of the 13-pt line, rounded up: enough to tell whether a message fits next to the round button. */
const LETTER = 7.6;
/** The same of the 12-pt line of the window. */
export const SMALL_LETTER = 6.8;
export const fitsLine = (text: string, width: number): boolean => text.length * LETTER <= width;

/**
 * How wide a message that takes several lines may be, so that its lines come out alike and no word is left alone on the
 * last one; undefined — it fits into one line.
 */
export function balancedWidth(text: string, room: number, letter = LETTER): number | undefined {
  const full = text.length * letter;
  if (full <= room) return undefined;
  const lines = Math.ceil(full / room);
  return Math.min(room, Math.round((full / lines) * 1.1));
}

type DeviceKind = Exclude<MediaErrorKind, "other">;
export type ProblemAction = "retryCamera" | "retryMic" | "retryBoth" | "settings";
export type CallProblemView =
  | { source: "join"; kind: "unsupported" | "offline" | "network" | "server" | "elsewhere" }
  | { source: "join"; kind: "refused"; text: string }
  | { source: "device"; device: "camera" | "mic" | "both"; kind: DeviceKind; action: ProblemAction | null }
  | { source: "weak" };

/** One card at a time: could not join › a device › a weak link of one's own. */
export function callProblem(snapshot: Pick<CallSnapshot, "problem" | "cameraProblem" | "micProblem" | "permissionBlocked">, weakOwn = false): CallProblemView | null {
  const { problem, cameraProblem, micProblem } = snapshot;
  if (problem?.kind === "refused") return { source: "join", kind: "refused", text: problem.text };
  if (problem) return { source: "join", kind: problem.kind === "network" && problem.offline ? "offline" : problem.kind };
  const kindOf = (kind: MediaErrorKind): DeviceKind => (kind === "other" ? "busy" : kind);
  if (cameraProblem === "denied" && micProblem === "denied") {
    return { source: "device", device: "both", kind: "denied", action: snapshot.permissionBlocked ? "settings" : "retryBoth" };
  }
  if (cameraProblem) {
    const action = cameraProblem === "unsupported" ? null : snapshot.permissionBlocked ? "settings" : "retryCamera";
    return { source: "device", device: "camera", kind: kindOf(cameraProblem), action };
  }
  if (micProblem) return { source: "device", device: "mic", kind: kindOf(micProblem), action: micProblem === "unsupported" ? null : "retryMic" };
  return weakOwn ? { source: "weak" } : null;
}

/** What the main button of the check says it does. */
export type JoinPress = "joining" | "moveHere" | "retry" | "join" | "withoutCamera" | "withoutMic" | "withoutBoth";

/**
 * The main button of the check. The way out of a failed entry is the same press («нажать «Повторить»»), so the button says
 * it instead of a second one next to it. Whatever is off is named: «Войти» with a silent microphone was found out in the call.
 * Without the internet there is nothing to repeat: the button keeps its own words and waits (`joinBlocked`).
 */
export function joinButton(snapshot: Pick<CallSnapshot, "status" | "problem" | "cameraOn" | "cameraBusy" | "micOn">): JoinPress {
  if (snapshot.status === "connecting") return "joining";
  const { problem } = snapshot;
  if (problem?.kind === "elsewhere") return "moveHere";
  if (problem?.kind === "server" || (problem?.kind === "network" && !problem.offline)) return "retry";
  const camera = snapshot.cameraOn || snapshot.cameraBusy;
  if (camera) return snapshot.micOn ? "join" : "withoutMic";
  return snapshot.micOn ? "withoutCamera" : "withoutBoth";
}

/** The main button of the check cannot help now, and the card over it says why. */
export const joinBlocked = ({ problem }: Pick<CallSnapshot, "problem">): boolean => problem?.kind === "unsupported" || (problem?.kind === "network" && problem.offline);

/** Whom a leader may mute or remove: the students of the lesson. */
export const canModerate = (role: CallTile["role"], tile: CallTile): boolean => role === "leader" && !tile.self && tile.role === "student";
