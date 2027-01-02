// Presence on the lesson whiteboard (93-sync-whiteboard §3.8.5, 95-sync-whiteboard C4): a port of the site's
// `components/use-whiteboard-presence.ts`. Who is on the board, the others' cursors with names, the laser
// trails (own and others') and the visible part of the board each member reports (for «следить»). Nothing
// is stored on the server: the own pointer goes to `sendPresence` at most every 50 ms (the last position and
// every laser point since the previous send), the view at most every 200 ms. Plain TypeScript with injected
// timers; `use-board-presence.ts` binds it to the screen and `tests/board-presence.test.ts` checks it.
import type { BoardStreamEvent, WhiteboardMember, WhiteboardPresenceUpdate } from '@/api/types';
import {
  PRESENCE_MAX_TRAIL_POINTS,
  presenceColor,
  type LaserPoint,
  type LaserSegment,
  type PresenceView,
} from '@/domain/whiteboard-select';

import { DEFAULT_TIMERS, withTimeout, type BoardTimers } from './board-engine';
import { PRESENCE_TIMEOUT_MS, type BoardMemberAt } from './board-logic';

export const PRESENCE_INTERVAL_MS = 50;
export const VIEW_INTERVAL_MS = 200;
/** A cursor that has not moved for this long dims (the member looked away). */
export const CURSOR_IDLE_MS = 5000;
/**
 * The laser trail (owner 19.12.2026): while the touch is held it does not fade; let go, it fades from its start to its end
 * over `LASER_RELEASE_MS`. A member lost in the middle of a touch: released after `LASER_HOLD_MAX_MS` without a point. A
 * long touch keeps its last `LASER_MAX_POINTS` points.
 */
export const LASER_RELEASE_MS = 900;
export const LASER_HOLD_MAX_MS = 15_000;
export const LASER_MAX_POINTS = 600;
/** The own laser's colour (the site's `#e03131`). */
export const OWN_LASER_COLOR = '#e03131';

export type BoardCursor = { clientId: string; userId: string; name: string; page: number; x: number; y: number; /** He points with the laser now. */ laser: boolean; lastAt: number };
/** `expiresAt` is Infinity while the touch is held; `stroke` — the touch the point belongs to. */
export type TrailPoint = LaserPoint & { expiresAt: number; stroke: string };
export type LaserTrail = { key: string; color: string; points: TrailPoint[]; page: number; lastStroke: string | null; lastInputAt: number };

/** The touch is let go: its points expire one after another, from the start of the trail to its end. */
function releaseTrailPoints(trail: LaserTrail, now: number, keepStroke: string | null = null): void {
  const held = trail.points.filter((point) => point.expiresAt === Infinity && point.stroke !== keepStroke);
  held.forEach((point, index) => {
    point.expiresAt = now + (LASER_RELEASE_MS * (index + 1)) / held.length;
  });
}

/**
 * What the overlay draws, a new object on every change. The layer reads only this: a component that took the maps out of the
 * model would be memoised by the React Compiler on the model itself, which never changes, and would stand still.
 */
export type BoardOverlay = {
  /** When it changed (idle cursors are dimmed against it). */
  at: number;
  cursors: readonly BoardCursor[];
  trails: readonly { key: string; color: string; page: number; points: readonly LaserPoint[] }[];
};

type Outgoing = WhiteboardPresenceUpdate;

export type BoardPresenceOptions = {
  clientId: string;
  send: (update: Outgoing) => Promise<void>;
  /** A member reported the part of the board they see (for following). */
  onView: (member: WhiteboardMember, view: PresenceView, page: number) => void;
  timers?: BoardTimers;
};

type Listener = () => void;

export class BoardPresence {
  /** Who is there, and on which sheet: from the list, then from each pointer that comes from another one. */
  members: BoardMemberAt[] = [];
  readonly cursors = new Map<string, BoardCursor>();
  readonly trails = new Map<string, LaserTrail>();

  private readonly clientId: string;
  private readonly send: (update: Outgoing) => Promise<void>;
  private onViewListener: BoardPresenceOptions['onView'];
  private readonly timers: BoardTimers;
  private membersByClient = new Map<string, BoardMemberAt>();
  /** The own clientId is in the presence list: the server accepts the pointer. */
  private joined = false;
  private outgoing: Outgoing | null = null;
  private readonly sender = { timer: null as unknown, lastAt: -Infinity, lastViewAt: -Infinity, inFlight: false };
  private frame: unknown = null;
  private idleTimer: unknown = null;
  private joinListener: (() => void) | null = null;
  private readonly memberListeners = new Set<Listener>();
  private readonly overlayListeners = new Set<Listener>();
  private overlay: BoardOverlay = { at: 0, cursors: [], trails: [] };
  private disposed = false;

  constructor(options: BoardPresenceOptions) {
    this.clientId = options.clientId;
    this.send = options.send;
    this.onViewListener = options.onView;
    this.timers = options.timers ?? DEFAULT_TIMERS;
  }

  /** Starts the timers (an effect calls it; `dispose` in its cleanup). */
  start(): void {
    this.disposed = false;
    if (this.idleTimer === null) this.scheduleIdleSweep();
  }

  setOnView(listener: BoardPresenceOptions['onView']): void {
    this.onViewListener = listener;
  }

  /** The server has this device in its list again, and knows nothing of its sheet: the own view is told once more. */
  onJoined(listener: (() => void) | null): void {
    this.joinListener = listener;
  }

  /* ───── store ───── */

  subscribeMembers = (listener: Listener): (() => void) => {
    this.memberListeners.add(listener);
    return () => this.memberListeners.delete(listener);
  };

  getMembers = (): BoardMemberAt[] => this.members;

  /** Cursors and laser trails change many times a second: the overlay layer listens on its own. */
  subscribeOverlay = (listener: Listener): (() => void) => {
    this.overlayListeners.add(listener);
    return () => this.overlayListeners.delete(listener);
  };

  getOverlay = (): BoardOverlay => this.overlay;

  private bumpOverlay(): void {
    this.overlay = {
      at: this.timers.now(),
      cursors: [...this.cursors.values()],
      trails: [...this.trails.values()].map(({ key, color, page, points }) => ({ key, color, page, points: [...points] })),
    };
    this.overlayListeners.forEach((listener) => listener());
  }

  get isJoined(): boolean {
    return this.joined;
  }

  /* ───── laser trails ───── */

  private animate = (): void => {
    this.frame = null;
    const now = this.timers.now();
    let changed = false;
    this.trails.forEach((trail, key) => {
      if (now - trail.lastInputAt > LASER_HOLD_MAX_MS) releaseTrailPoints(trail, now);
      // The touch marks (`brk`) stay on their points: old points go, touches do not merge.
      const points = trail.points.filter((point) => point.expiresAt > now);
      if (points.length === trail.points.length) return;
      changed = true;
      trail.points = points;
      if (points.length === 0) this.trails.delete(key);
    });
    // A held trail stands still: nothing is drawn again until its points start to go.
    if (changed) this.bumpOverlay();
    if (this.trails.size > 0) this.queueFrame();
  };

  private queueFrame(): void {
    if (this.frame === null && !this.disposed) this.frame = this.timers.requestFrame(this.animate);
  }

  /** A laser point; `stroke` — the touch number: a new touch starts a new piece of the trail. */
  addLaserPoint(key: string, x: number, y: number, page: number, color: string, stroke: string): void {
    const now = this.timers.now();
    let trail = this.trails.get(key);
    if (!trail) {
      trail = { key, color, points: [], page, lastStroke: null, lastInputAt: now };
      this.trails.set(key, trail);
    }
    const brk = trail.lastStroke !== stroke || trail.page !== page;
    // A new touch: the previous one counts as let go (the message about it may have been lost).
    if (brk) releaseTrailPoints(trail, now, stroke);
    trail.lastStroke = stroke;
    trail.page = page;
    trail.color = color;
    trail.lastInputAt = now;
    trail.points.push({ x, y, expiresAt: Infinity, stroke, ...(brk ? { brk: true } : {}) });
    if (trail.points.length > LASER_MAX_POINTS) {
      trail.points.splice(0, trail.points.length - LASER_MAX_POINTS);
      trail.points[0]!.brk = true;
    }
    this.bumpOverlay();
    this.queueFrame();
  }

  /** The touch of the laser is over: its trail starts to fade. */
  private releaseTrail(key: string): void {
    const trail = this.trails.get(key);
    if (!trail) return;
    releaseTrailPoints(trail, this.timers.now());
    this.queueFrame();
  }

  /* ───── the others' cursors ───── */

  private placeCursor(clientId: string, member: WhiteboardMember | undefined, { page, x, y, laser }: { page: number; x: number | null; y: number | null; laser: boolean }): void {
    if (x === null || y === null) {
      if (this.cursors.delete(clientId)) this.bumpOverlay();
      return;
    }
    this.cursors.set(clientId, { clientId, userId: member?.userId ?? clientId, name: member?.name ?? '', page, x, y, laser, lastAt: this.timers.now() });
    this.bumpOverlay();
  }

  /** Cursors of members who left go away; idle ones are dimmed by the overlay (it reads `lastAt`). */
  private scheduleIdleSweep(): void {
    this.idleTimer = this.timers.setTimeout(() => {
      this.idleTimer = null;
      if (this.disposed) return;
      let changed = false;
      const now = this.timers.now();
      this.cursors.forEach((cursor, id) => {
        if (!this.membersByClient.has(id)) {
          this.cursors.delete(id);
          changed = true;
        } else if (now - cursor.lastAt > CURSOR_IDLE_MS && now - cursor.lastAt < CURSOR_IDLE_MS + 1000) {
          changed = true;
        }
      });
      if (changed) this.bumpOverlay();
      this.scheduleIdleSweep();
    }, 1000);
  }

  /* ───── the own pointer, laser and view: only the last state, at most every interval ───── */

  private flush = (): void => {
    const payload = this.outgoing;
    if (!payload || this.sender.inFlight || !this.joined || this.disposed) return;
    this.outgoing = null;
    this.sender.inFlight = true;
    this.sender.lastAt = this.timers.now();
    withTimeout(this.timers, this.send(payload), PRESENCE_TIMEOUT_MS)
      .catch(() => {
        // A pointer is not worth a retry: the next one goes with a new position.
      })
      .finally(() => {
        this.sender.inFlight = false;
        if (this.outgoing) this.schedule();
      });
  };

  private schedule(): void {
    if (this.sender.timer !== null || this.sender.inFlight || this.disposed) return;
    const wait = Math.max(0, PRESENCE_INTERVAL_MS - (this.timers.now() - this.sender.lastAt));
    this.sender.timer = this.timers.setTimeout(() => {
      this.sender.timer = null;
      this.flush();
    }, wait);
  }

  /** The own pointer (null — left the sheet); `laserStroke` — the laser touch number (null — not the laser). */
  sendPointer(page: number, point: { x: number; y: number } | null, laserStroke: number | null = null): void {
    const previous = this.outgoing;
    // Laser points pile up until the send, per touch: a fast move keeps its trail, touches do not merge.
    const trail: LaserSegment[] = previous?.page === page ? previous.trail : [];
    const laser = laserStroke !== null && point !== null;
    if (laser) {
      const total = trail.reduce((sum, segment) => sum + segment.p.length / 2, 0);
      const last = trail[trail.length - 1];
      if (total < PRESENCE_MAX_TRAIL_POINTS) {
        const x = Math.round(point.x * 10) / 10;
        const y = Math.round(point.y * 10) / 10;
        if (last && last.s === laserStroke) last.p.push(x, y);
        else trail.push({ s: laserStroke, p: [x, y] });
      }
      this.addLaserPoint(`self:${this.clientId}`, point.x, point.y, page, OWN_LASER_COLOR, String(laserStroke));
    }
    this.outgoing = { page, x: point?.x ?? null, y: point?.y ?? null, laser, trail, view: previous?.view ?? null };
    this.schedule();
  }

  /** The own laser touch ended (or was dropped): the trail fades here, the others get the pointer without the laser. */
  releaseLaser(page: number): void {
    this.releaseTrail(`self:${this.clientId}`);
    const previous = this.outgoing;
    this.outgoing = {
      page,
      x: previous?.x ?? null,
      y: previous?.y ?? null,
      laser: false,
      trail: previous?.page === page ? previous.trail : [],
      view: previous?.view ?? null,
    };
    this.schedule();
  }

  /** The own visible part of the board, for those who follow. */
  sendView(page: number, view: PresenceView): void {
    const now = this.timers.now();
    const previous = this.outgoing;
    // What has not gone from the page before is not completed by this view: it would go with that page's number and take the followers back there.
    if (previous?.view && previous.page === page && now - this.sender.lastViewAt < VIEW_INTERVAL_MS) {
      previous.view = view;
      return;
    }
    this.sender.lastViewAt = now;
    this.outgoing = { page, x: previous?.x ?? null, y: previous?.y ?? null, laser: false, trail: previous?.page === page ? previous.trail : [], view };
    this.schedule();
  }

  /* ───── events ───── */

  /** The stream left `open` (or the app went away): nothing is sent until the next presence list. */
  disconnected(): void {
    this.joined = false;
  }

  /** He has turned the sheets: in the list his round goes to another row. A new list only then — the pointers go without React. */
  private cameTo(clientId: string, page: number): BoardMemberAt | undefined {
    const member = this.membersByClient.get(clientId);
    if (!member || member.page === page) return member;
    const moved = { ...member, page, pageAt: this.timers.now() };
    this.membersByClient.set(clientId, moved);
    this.members = [...this.membersByClient.values()];
    this.memberListeners.forEach((listener) => listener());
    return moved;
  }

  /** `presence` and `cursor` events; true when the event was one of them. */
  handle = (event: BoardStreamEvent): boolean => {
    if (event.type === 'presence') {
      this.members = event.members.map((member) => ({ ...member, pageAt: this.membersByClient.get(member.clientId)?.pageAt }));
      this.membersByClient = new Map(this.members.map((member) => [member.clientId, member]));
      const joined = event.members.some((member) => member.clientId === this.clientId);
      const justJoined = joined && !this.joined;
      this.joined = joined;
      this.memberListeners.forEach((listener) => listener());
      if (justJoined) this.joinListener?.();
      if (justJoined && this.outgoing) this.schedule();
      return true;
    }
    if (event.type !== 'cursor') return false;
    if (event.clientId === this.clientId) return true;
    const member = this.cameTo(event.clientId, event.page);
    this.placeCursor(event.clientId, member, event);
    const color = presenceColor(member?.userId ?? event.clientId);
    for (const segment of event.trail) {
      for (let index = 0; index + 1 < segment.p.length; index += 2) {
        this.addLaserPoint(event.clientId, segment.p[index], segment.p[index + 1], event.page, color, String(segment.s));
      }
    }
    // The pointer is not the laser any more: everyone's trail of this member fades.
    if (!event.laser) this.releaseTrail(event.clientId);
    if (event.view && member) this.onViewListener(member, event.view, event.page);
    return true;
  };

  dispose(): void {
    this.disposed = true;
    if (this.frame !== null) this.timers.cancelFrame(this.frame);
    if (this.sender.timer !== null) this.timers.clearTimeout(this.sender.timer);
    if (this.idleTimer !== null) this.timers.clearTimeout(this.idleTimer);
    this.frame = null;
    this.sender.timer = null;
    this.idleTimer = null;
  }
}
