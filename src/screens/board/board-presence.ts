// Presence on the lesson whiteboard (93-sync-whiteboard §3.8.5): a port of the site's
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

import { DEFAULT_TIMERS, type BoardTimers } from './board-engine';

export const PRESENCE_INTERVAL_MS = 50;
export const VIEW_INTERVAL_MS = 200;
/** A cursor that has not moved for this long dims (the member looked away). */
export const CURSOR_IDLE_MS = 5000;
/** How long a laser point lives. */
export const LASER_TRAIL_MS = 700;
/** The own laser's colour (the site's `#e03131`). */
export const OWN_LASER_COLOR = '#e03131';

export type BoardCursor = { clientId: string; userId: string; name: string; page: number; x: number; y: number; lastAt: number };
export type TrailPoint = LaserPoint & { at: number };
export type LaserTrail = { key: string; color: string; points: TrailPoint[]; page: number; lastStroke: string | null };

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
  members: WhiteboardMember[] = [];
  readonly cursors = new Map<string, BoardCursor>();
  readonly trails = new Map<string, LaserTrail>();

  private readonly clientId: string;
  private readonly send: (update: Outgoing) => Promise<void>;
  private onViewListener: BoardPresenceOptions['onView'];
  private readonly timers: BoardTimers;
  private membersByClient = new Map<string, WhiteboardMember>();
  /** The own clientId is in the presence list: the server accepts the pointer. */
  private joined = false;
  private outgoing: Outgoing | null = null;
  private readonly sender = { timer: null as unknown, lastAt: -Infinity, lastViewAt: -Infinity, inFlight: false };
  private frame: unknown = null;
  private idleTimer: unknown = null;
  private readonly memberListeners = new Set<Listener>();
  private readonly overlayListeners = new Set<Listener>();
  private overlayVersion = 0;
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

  /* ───── store ───── */

  subscribeMembers = (listener: Listener): (() => void) => {
    this.memberListeners.add(listener);
    return () => this.memberListeners.delete(listener);
  };

  getMembers = (): WhiteboardMember[] => this.members;

  /** Cursors and laser trails change many times a second: the overlay layer listens on its own. */
  subscribeOverlay = (listener: Listener): (() => void) => {
    this.overlayListeners.add(listener);
    return () => this.overlayListeners.delete(listener);
  };

  getOverlayVersion = (): number => this.overlayVersion;

  /** When the overlay last changed (the clock of its render: idle cursors are dimmed against it). */
  overlayAt = 0;

  private bumpOverlay(): void {
    this.overlayVersion += 1;
    this.overlayAt = this.timers.now();
    this.overlayListeners.forEach((listener) => listener());
  }

  get isJoined(): boolean {
    return this.joined;
  }

  /* ───── laser trails ───── */

  private animate = (): void => {
    this.frame = null;
    const now = this.timers.now();
    let alive = false;
    this.trails.forEach((trail, key) => {
      trail.points = trail.points.filter((point) => now - point.at < LASER_TRAIL_MS);
      if (trail.points.length === 0) {
        this.trails.delete(key);
        return;
      }
      alive = true;
    });
    this.bumpOverlay();
    if (alive && !this.disposed) this.frame = this.timers.requestFrame(this.animate);
  };

  /** A laser point; `stroke` — the touch number: a new touch starts a new piece of the trail. */
  addLaserPoint(key: string, x: number, y: number, page: number, color: string, stroke: string): void {
    let trail = this.trails.get(key);
    if (!trail) {
      trail = { key, color, points: [], page, lastStroke: null };
      this.trails.set(key, trail);
    }
    const brk = trail.lastStroke !== stroke || trail.page !== page;
    trail.lastStroke = stroke;
    trail.page = page;
    trail.color = color;
    trail.points.push({ x, y, at: this.timers.now(), ...(brk ? { brk: true } : {}) });
    this.bumpOverlay();
    if (this.frame === null && !this.disposed) this.frame = this.timers.requestFrame(this.animate);
  }

  /* ───── the others' cursors ───── */

  private placeCursor(clientId: string, member: WhiteboardMember | undefined, page: number, x: number | null, y: number | null): void {
    if (x === null || y === null) {
      if (this.cursors.delete(clientId)) this.bumpOverlay();
      return;
    }
    this.cursors.set(clientId, { clientId, userId: member?.userId ?? clientId, name: member?.name ?? '', page, x, y, lastAt: this.timers.now() });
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
    this.send(payload)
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

  /** The own visible part of the board, for those who follow. */
  sendView(page: number, view: PresenceView): void {
    const now = this.timers.now();
    const previous = this.outgoing;
    if (previous && now - this.sender.lastViewAt < VIEW_INTERVAL_MS && previous.view) {
      previous.view = view;
      return;
    }
    this.sender.lastViewAt = now;
    this.outgoing = { page, x: previous?.x ?? null, y: previous?.y ?? null, laser: false, trail: previous?.trail ?? [], view };
    this.schedule();
  }

  /* ───── events ───── */

  /** The stream left `open` (or the app went away): nothing is sent until the next presence list. */
  disconnected(): void {
    this.joined = false;
  }

  /** `presence` and `cursor` events; true when the event was one of them. */
  handle = (event: BoardStreamEvent): boolean => {
    if (event.type === 'presence') {
      this.members = event.members;
      this.membersByClient = new Map(event.members.map((member) => [member.clientId, member]));
      const joined = event.members.some((member) => member.clientId === this.clientId);
      const justJoined = joined && !this.joined;
      this.joined = joined;
      this.memberListeners.forEach((listener) => listener());
      if (justJoined && this.outgoing) this.schedule();
      return true;
    }
    if (event.type !== 'cursor') return false;
    if (event.clientId === this.clientId) return true;
    const member = this.membersByClient.get(event.clientId);
    this.placeCursor(event.clientId, member, event.page, event.x, event.y);
    const color = presenceColor(member?.userId ?? event.clientId);
    for (const segment of event.trail) {
      for (let index = 0; index + 1 < segment.p.length; index += 2) {
        this.addLaserPoint(event.clientId, segment.p[index], segment.p[index + 1], event.page, color, String(segment.s));
      }
    }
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
