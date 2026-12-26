// «Следить» on the lesson whiteboard (93-sync-whiteboard §3.8.6, the site's `followView` / `following` in
// `components/lesson-whiteboard.tsx`): whom the board follows — the leaders (a student from the start), one
// member (a tap on their avatar) or nobody — the last view of every member, and applying the followed view
// (switching the page first when it is on another one). Moving the board oneself stops following; the
// followed member leaving goes back to the leaders (a student) or nobody. A small store with no React in it.
// [MOBILE] A student also moves the board himself with his page arrows and with the first touch of a tool: the sheet never goes from
// under a hand that writes or frames. There is one kind of following the teacher: a tap on him is the same as «Следить за учителем».
import type { WhiteboardMember } from '@/api/types';
import type { WhiteboardRole, WhiteboardView } from '@/domain/whiteboard';
import type { PresenceView } from '@/domain/whiteboard-select';

import { DEFAULT_TIMERS, type BoardTimers } from './board-engine';
import { followAfterMembers, followsMember, initialFollow, latestFollowedView, type FollowTarget, type LastView } from './board-logic';
import type { Focus } from './board-places';
import type { BoardViewStore } from './board-view';

/** What following needs from the screen at the moment a view arrives. */
export type BoardFollowHost = {
  page: () => number;
  pageCount: () => number;
  /** Goes to the followed member's page (the screen fits that page, the next view lands on it). */
  setPage: (page: number) => void;
  /** The own view changed (it is told to those who follow this viewer). */
  viewChanged: () => void;
  /**
   * What the followed member sees, in this window; `focus` — where he last pointed with the laser or wrote, null — unknown. `opening` — the page is being
   * opened: what is on the screen now is of another one.
   */
  viewOf: (seen: PresenceView, focus: Focus | null, opening: boolean) => WhiteboardView;
};

/** The last place somebody pointed at with the laser or wrote at. */
export type LastPoint = Focus & { userId: string; page: number; at: number };

type Listener = () => void;

export class BoardFollow {
  private target: FollowTarget;
  private readonly lastViews = new Map<string, LastView>();
  private readonly lastPoints = new Map<string, LastPoint>();
  private members: readonly WhiteboardMember[] = [];
  /** A followed view is being applied: that is not «moved the board oneself». */
  private applying = false;
  private readonly listeners = new Set<Listener>();
  private host: BoardFollowHost | null = null;

  constructor(
    private readonly viewStore: BoardViewStore,
    private readonly role: WhiteboardRole,
    private readonly timers: Pick<BoardTimers, 'now'> = DEFAULT_TIMERS,
    initial: FollowTarget = initialFollow(role),
  ) {
    this.target = initial;
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): FollowTarget => this.target;

  setHost(host: BoardFollowHost | null): void {
    this.host = host;
  }

  /** A member reported what they see (a `cursor` event with a view). */
  onView = (member: WhiteboardMember, view: PresenceView, page: number): void => {
    this.lastViews.set(member.userId, { view, page, leader: member.role === 'leader', at: this.timers.now() });
    if (followsMember(this.target, member)) this.apply(view, page);
  };

  /** Somebody points or writes: what he is followed by has to show that place. */
  onPoint = (point: LastPoint): void => {
    const last = this.lastPoints.get(point.userId);
    if (last && (last.at > point.at || (last.at === point.at && last.x === point.x && last.y === point.y))) return;
    this.lastPoints.set(point.userId, point);
    const latest = latestFollowedView(this.lastViews, this.target);
    if (latest && latest.page === point.page && latest.page === this.host?.page() && this.isFollowed(point.userId)) this.apply(latest.view, latest.page);
  };

  /** The presence list changed: the followed member may have left. */
  onMembers = (members: readonly WhiteboardMember[]): void => {
    this.members = members;
    const next = followAfterMembers(this.target, members, this.role);
    if (next !== this.target) this.follow(next);
  };

  /** Follows `target` and shows at once what they see (their last known view). */
  follow(target: FollowTarget): void {
    if (target === this.target) return;
    this.target = target;
    this.listeners.forEach((listener) => listener());
    const latest = latestFollowedView(this.lastViews, target);
    if (latest) this.apply(latest.view, latest.page);
  }

  /** A tap on a member: follow them, or stop when they are already followed. The teacher is followed in one way only. */
  toggleMember(userId: string): void {
    if (this.role === 'student' && this.isLeader(userId)) this.follow('leaders');
    else this.follow(this.target === userId ? null : userId);
  }

  /** «К учителю»: follows the leaders and shows their place at once; false — where they look is not known yet. */
  toLeaders(): boolean {
    this.follow('leaders');
    return latestFollowedView(this.lastViews, 'leaders') !== null;
  }

  private isLeader(userId: string): boolean {
    return this.members.some((member) => member.userId === userId && member.role === 'leader');
  }

  private isFollowed(userId: string): boolean {
    return this.target === 'leaders' ? this.isLeader(userId) : this.target === userId;
  }

  /** Where whoever is followed points or writes on this page. */
  private focusOn(page: number): Focus | null {
    let newest: LastPoint | null = null;
    for (const point of this.lastPoints.values()) {
      if (point.page === page && this.isFollowed(point.userId) && (!newest || point.at > newest.at)) newest = point;
    }
    return newest;
  }

  /** The followed view of a page that is being opened; null — nobody is followed, or he is not known to be there. */
  viewOn(page: number): WhiteboardView | null {
    const latest = latestFollowedView(this.lastViews, this.target);
    return latest && latest.page === page && this.host ? this.host.viewOf(latest.view, this.focusOn(page), true) : null;
  }

  /** The student's «Следить за учителем» switch. */
  toggleLeaders(): void {
    this.follow(this.target === 'leaders' ? null : 'leaders');
  }

  /** The viewer moved or zoomed the board: following stops. */
  stop(): void {
    if (this.target !== null && !this.applying) this.follow(null);
  }

  private apply(view: PresenceView, viewPage: number): void {
    const host = this.host;
    if (!host) return;
    if (viewPage !== host.page()) {
      // The followed member is on another page: go there; the page opens at the place they see (`viewOn`).
      if (viewPage >= 0 && viewPage < host.pageCount()) host.setPage(viewPage);
      return;
    }
    const next = host.viewOf(view, this.focusOn(viewPage), false);
    const now = this.viewStore.view;
    if (next.x === now.x && next.y === now.y && next.scale === now.scale) return;
    this.applying = true;
    try {
      this.viewStore.setView(next, true);
      host.viewChanged();
    } finally {
      this.applying = false;
    }
  }
}
