// «Следить» on the lesson whiteboard (93-sync-whiteboard §3.8.6, the site's `followView` / `following` in
// `components/lesson-whiteboard.tsx`): whom the board follows — the leaders (a student from the start), one
// member (a tap on their avatar) or nobody — the last view of every member, and applying the followed view
// (switching the page first when it is on another one). Moving the board oneself stops following; the
// followed member leaving goes back to the leaders (a student) or nobody. A small store with no React in it.
import type { WhiteboardMember } from '@/api/types';
import { WHITEBOARD_MAX_SCALE, fitView, type WhiteboardRole } from '@/domain/whiteboard';
import type { PresenceView } from '@/domain/whiteboard-select';

import { DEFAULT_TIMERS, type BoardTimers } from './board-engine';
import { followAfterMembers, followsMember, initialFollow, latestFollowedView, type FollowTarget, type LastView } from './board-logic';
import type { BoardViewStore } from './board-view';

/** What following needs from the screen at the moment a view arrives. */
export type BoardFollowHost = {
  page: () => number;
  pageCount: () => number;
  /** Goes to the followed member's page (the screen fits that page, the next view lands on it). */
  setPage: (page: number) => void;
  /** The own view changed (it is told to those who follow this viewer). */
  viewChanged: () => void;
};

type Listener = () => void;

export class BoardFollow {
  private target: FollowTarget;
  private readonly lastViews = new Map<string, LastView>();
  /** A followed view is being applied: that is not «moved the board oneself». */
  private applying = false;
  private readonly listeners = new Set<Listener>();
  private host: BoardFollowHost | null = null;

  constructor(
    private readonly viewStore: BoardViewStore,
    private readonly role: WhiteboardRole,
    private readonly timers: Pick<BoardTimers, 'now'> = DEFAULT_TIMERS,
  ) {
    this.target = initialFollow(role);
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

  /** The presence list changed: the followed member may have left. */
  onMembers = (members: readonly WhiteboardMember[]): void => {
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

  /** A tap on a member: follow them, or stop when they are already followed. */
  toggleMember(userId: string): void {
    this.follow(this.target === userId ? null : userId);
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
      // The followed member is on another page: go there; their next view lands on it.
      if (viewPage >= 0 && viewPage < host.pageCount()) host.setPage(viewPage);
      return;
    }
    const { width, height } = this.viewStore.size;
    this.applying = true;
    try {
      this.viewStore.setView(fitView(view, width, height, 0, WHITEBOARD_MAX_SCALE), true);
      host.viewChanged();
    } finally {
      this.applying = false;
    }
  }
}
