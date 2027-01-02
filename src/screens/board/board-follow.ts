// Who follows whom on the lesson whiteboard, and with it which sheet is open (docs/spec/101-sync-contract.md §5; the site's `followView`, `stayOnPage`,
// `receiveState`, `answerCall` in `components/lesson-whiteboard.tsx`). A small store with no React in it — `tests/board-follow.test.ts`.
//
// A student is in one of four states: **F** follows the teacher (everybody begins so) · **S** has scrolled: his own view, but he goes along to the next
// sheet · **O** is at his own sheet: he has chosen it, or has done something on it · **M** watches a member he has pressed. A leader is led by nobody; he
// may watch a member, and goes on watching while he marks on that sheet.
//
// The teacher who turns the sheets does not carry away a student who is at his own one (owner 01.01.2027). Sheets are changed only after the GUIDE — the
// device of a leader that has turned or called last: two leaders, or the laptop and the iPad of one, do not pull the students to and fro.
//
// Nothing changes the sheet under a hand that writes: what comes meanwhile — a call, the answer to «Новый лист», the first state of the server — waits for the
// hand to be lifted (`whenFree`). A finger that only holds or zooms the sheet keeps nobody: it goes on with the new one. But what the board moves by itself on
// the sheet that is open — out from under a bar, back once it has gone, to a photo that has waited — waits for that finger too (`whenStill`).
import type { WhiteboardMember } from '@/api/types';
import type { WhiteboardCall, WhiteboardRole, WhiteboardState, WhiteboardView } from '@/domain/whiteboard';
import { isForeignSheet } from '@/domain/whiteboard-owners';
import type { PresenceView } from '@/domain/whiteboard-select';
import { followSheetView, sheetPart } from '@/domain/whiteboard-sheet';

import { DEFAULT_TIMERS, type BoardCall, type BoardStateSource, type BoardTimers } from './board-engine';
import { latestFollowedView, type FollowTarget, type LastView } from './board-logic';
import type { BoardOpening } from './board-memory';
import { windowInSight, type BoardViewStore } from './board-view';

/** What following needs from the board, and what it asks of it. */
export type BoardFollowHost = {
  /** The board as this device knows it now. */
  state: () => WhiteboardState;
  /** A finger, a stylus or a mouse writes, rubs out, moves or frames: the sheet is not changed or moved under it. */
  working: () => boolean;
  /** Any finger is on the sheet, whatever it does. */
  touched: () => boolean;
  /** Another sheet is open (`getSnapshot().page`); `from` — the one that was. */
  turned: (from: number) => void;
  /** The same sheet, the part of it that whoever is followed sees. */
  show: (view: WhiteboardView) => void;
  /** A leader is on another sheet than the board knows: everybody is told. */
  announce: (page: number) => void;
  /** The own sheet of a student, for the next time; null — he goes with the teacher. */
  remember: (own: number | null) => void;
  /** He has been taken to another sheet by a call. */
  say: (call: WhiteboardCall) => void;
  /** Where the teacher is, by his call. */
  teacherAt: (page: number) => void;
};

/** An immutable picture of it: the screen draws this and never reads the store itself. */
export type BoardFollowState = {
  /** The sheet that is open. */
  page: number;
  following: FollowTarget;
  /** He has chosen a sheet or done something on one (O; M, once it has changed his sheet). */
  stays: boolean;
  /** The last of his own sheets he was at: «Мой лист» leads there. */
  ownSheet: number | null;
};

type Listener = () => void;

export class BoardFollow {
  private state: BoardFollowState;
  /** The sheet he was at last time; the kept answer of the server does not know it yet. */
  private awaited: number | null;
  /** A leader who has opened the board where its teacher is: a newer sheet of the first state moves him. */
  private atTeacher: boolean;
  /** A leader to whom the server has told its state, and who has not been compared with it yet (`meetBoard`). */
  private unmet = false;
  /** … and who has done nothing on the board on this visit: he may still be led to where the class is. */
  private untouched = true;
  private guide: string | null = null;
  /** What waits for the hand to be lifted; of several turns of the sheet the last one. */
  private waiting: { act: () => void; turns: boolean }[] = [];
  /** By device, not by person: the laptop and the iPad of a teacher look at different places. */
  private readonly lastViews = new Map<string, LastView>();
  private members: readonly WhiteboardMember[] = [];
  private turnedAt = -Infinity;
  private readonly listeners = new Set<Listener>();
  private host: BoardFollowHost | null = null;

  constructor(
    private readonly viewStore: Pick<BoardViewStore, 'size'>,
    private readonly viewer: { role: WhiteboardRole; userId: string; clientId: string },
    opening: BoardOpening,
    private readonly timers: Pick<BoardTimers, 'now'> = DEFAULT_TIMERS,
  ) {
    const { page, following, stays, ownSheet, awaited, atTeacher } = opening;
    this.state = { page, following, stays, ownSheet };
    this.awaited = awaited;
    this.atTeacher = atTeacher;
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): BoardFollowState => this.state;

  setHost(host: BoardFollowHost | null): void {
    this.host = host;
  }

  /** How long ago another sheet has come. */
  get sinceTurn(): number {
    return this.timers.now() - this.turnedAt;
  }

  private get student(): boolean {
    return this.viewer.role === 'student';
  }

  private set(patch: Partial<BoardFollowState>): void {
    const from = this.state.page;
    const next = { ...this.state, ...patch };
    const { page: at, following, stays, ownSheet } = this.state;
    // Every stroke says «he stays here»: the screen hears only what is new.
    if (next.page === at && next.following === following && next.stays === stays && next.ownSheet === ownSheet) return;
    this.state = next;
    const { page } = this.state;
    if (page !== from) {
      this.turnedAt = this.timers.now();
      this.atTeacher = false;
      this.host?.turned(from);
      // Every change of a leader's sheet, also one made by following a student: «Учитель на листе …» is read from it.
      if (!this.student && this.host && this.host.state().teacherPage !== page) this.host.announce(page);
    }
    this.listeners.forEach((listener) => listener());
  }

  private turnTo(page: number, patch: Partial<BoardFollowState> = {}): void {
    const last = (this.host?.state().pageCount ?? 1) - 1;
    this.set({ ...patch, page: Math.max(0, Math.min(page, last)) });
  }

  /* ───── a hand that writes ───── */

  /** Now, or once the hand is off the sheet — never after a later gesture: it may be out of date by then. `turns` — another sheet; a newer one takes its place. */
  whenFree(act: () => void, turns = false): void {
    if (turns) this.waiting = this.waiting.filter((other) => !other.turns);
    if (this.host?.working()) this.waiting.push({ act, turns });
    else act();
  }

  /** Now, or once no finger is on the sheet at all: nothing moves under one that scrolls. */
  whenStill(act: () => void): void {
    if (this.host?.touched()) this.waiting.push({ act, turns: false });
    else act();
  }

  /** The hand is lifted; what it has done on the sheet has been told already (`workDone`). */
  released(): void {
    if (this.waiting.length === 0 || this.host?.working()) return;
    for (const { act } of this.waiting.splice(0)) act();
  }

  /* ───── what he does himself ───── */

  /** O: at this sheet, until he goes to the teacher himself. */
  private stay(page = this.state.page): void {
    if (!this.student || !this.host) return;
    const state = this.host.state();
    this.awaited = null;
    this.set({ page, following: null, stays: true, ...(state.owners[page]?.id === this.viewer.userId ? { ownSheet: page } : null) });
    // He has gone to look at somebody else's: he comes back to his own all the same.
    if (!isForeignSheet(this.viewer.role, this.viewer.userId, state, page)) this.host.remember(page);
  }

  /** He turns the sheets, takes a row of the list, goes to his own one, to one he has just added, or back to the one he has chosen a photo for. `then` — of the turn. */
  go(page: number, then?: () => void): void {
    this.whenFree(() => {
      if (!this.host || page < 0 || page >= this.host.state().pageCount) return;
      this.untouched = false;
      if (this.student) this.stay(page);
      // Also of the sheet he is on: whoever he watched may leave it, and he has just said that he stays.
      else this.set({ page, following: null });
      then?.();
    }, true);
  }

  /**
   * He has done something on this sheet, or begins something that will need it: written, moved, framed, copied, pressed «Фото», taken «Сдать». A leader who
   * marks on the sheet of whom he watches goes on watching.
   */
  workDone(): void {
    this.untouched = false;
    this.stay();
  }

  /** He has scrolled or zoomed: his own view, and the sheet still changes with the teacher unless he is at his own one. */
  moved(): void {
    if (this.state.following !== null) this.set({ following: null });
  }

  /** Follows the teacher again and is at his place at once; also when the teacher has not moved since. */
  toTeacher(): void {
    this.whenFree(() => {
      this.host?.remember(null);
      this.joinTeacher();
    }, true);
  }

  /** F, at his place as it is known now: by his last view, else by the state of the board. */
  private joinTeacher(): void {
    const { host } = this;
    if (!host) return;
    this.awaited = null;
    this.set({ following: 'leaders', stays: false });
    const seen = this.latest();
    if (seen && seen.page < host.state().pageCount) this.follow(seen.view, seen.page);
    else this.turnTo(host.state().teacherPage);
  }

  /** The eye: on — he stays here. */
  toggleTeacher(): void {
    if (this.state.following === 'leaders') this.stay();
    else this.toTeacher();
  }

  /** A press on a person: watches him, at once what he sees; the same one once more — nobody. The teacher is followed in one way only. */
  toggleMember(userId: string): void {
    if (this.student && this.members.some((member) => member.userId === userId && member.role === 'leader')) {
      this.toTeacher();
      return;
    }
    if (this.state.following === userId) {
      this.moved();
      return;
    }
    this.whenFree(() => {
      this.untouched = false;
      this.set({ following: userId });
      const seen = this.latest();
      const page = this.members.find((member) => member.userId === userId && member.page !== undefined)?.page;
      if (seen) this.follow(seen.view, seen.page);
      else if (page !== undefined && page < (this.host?.state().pageCount ?? 0)) this.turnTo(page, { stays: this.student });
    }, true);
  }

  /* ───── what the others do ───── */

  /**
   * Whether the students go to this sheet after this device. While nobody knows who leads, or he has gone, only to the sheet the board itself names [MOBILE]: every
   * turn of a leader is told there, and a device that says another one has led nobody — a second teacher at the sheet he had left, the phone beside the iPad.
   */
  private leads(clientId: string, page: number): boolean {
    if (this.guide !== null && this.members.some((member) => member.clientId === this.guide)) return this.guide === clientId;
    return page === this.host?.state().teacherPage;
  }

  /** null — a leader, and it is not known from which device. */
  private setGuide(guide: string | null, page: number): void {
    this.guide = guide;
    // What he saw of the sheet he has left says nothing of the new one, and his view of that is still on its way.
    for (const [clientId, seen] of this.lastViews) {
      if ((guide === null ? seen.leader : clientId === guide) && seen.page !== page) this.lastViews.delete(clientId);
    }
  }

  /** The last view of whom he follows; of the leaders — of the one who leads. */
  private latest(): LastView | null {
    const here = new Map([...this.lastViews].filter(([clientId]) => this.members.some((member) => member.clientId === clientId)));
    return latestFollowedView(here, this.state.following, (clientId, page) => this.leads(clientId, page));
  }

  /** The followed view of a sheet that is being opened; null — nobody is followed, or he is not known to be there. */
  viewOn(page: number): WhiteboardView | null {
    const seen = this.latest();
    return seen?.page === page ? this.viewOf(seen.view) : null;
  }

  /** The part of the sheet, not of the desk round it: a wide screen of the teacher would make it half as large on a phone. */
  private viewOf(view: PresenceView): WhiteboardView | null {
    const part = sheetPart(view);
    return part && followSheetView(part, windowInSight(this.viewStore.size));
  }

  /** A member has told what he sees (a `cursor` event with a view). */
  onView = (member: WhiteboardMember, view: PresenceView, page: number): void => {
    const leader = member.role === 'leader';
    this.lastViews.set(member.clientId, { view, page, leader, userId: member.userId, at: this.timers.now() });
    const { following } = this.state;
    if (following === 'leaders' ? leader && (page === this.state.page || this.leads(member.clientId, page)) : following === member.userId) this.follow(view, page);
  };

  private follow(view: PresenceView, page: number): void {
    const { host } = this;
    if (!host) return;
    if (page !== this.state.page) {
      if (page < 0 || page >= host.state().pageCount) return;
      if (host.working()) {
        if (this.student) this.stay();
        // A leader marks on the sheet of whom he watches, and goes on watching: after him once the hand is off. Not in the place of a turn of his own.
        else if (!this.waiting.some(({ turns }) => turns)) this.whenFree(() => this.catchUp(), true);
        return;
      }
      // Gone to look at a member: a teacher who turns the sheets does not take him from there.
      this.turnTo(page, { stays: this.student && this.state.following !== 'leaders' });
      return;
    }
    // He writes this very moment: the sheet does not move under the pen.
    if (host.working()) return;
    const next = this.viewOf(view);
    if (next) host.show(next);
  }

  /** To where whoever he watches is by now; he may have stopped watching him in the meantime. */
  private catchUp(): void {
    const seen = this.latest();
    if (seen) this.follow(seen.view, seen.page);
  }

  /** The presence list changed: whom he watches may have left. The sheet stays as it is. */
  onMembers = (members: readonly WhiteboardMember[]): void => {
    this.members = members;
    const { following } = this.state;
    if (following && following !== 'leaders' && !members.some((member) => member.userId === following)) this.set({ following: null });
    this.meetBoard();
  };

  /** The state of the board as the server has it. */
  onState = (next: WhiteboardState, previous: WhiteboardState, { clientId, first }: BoardStateSource): void => {
    const turned = next.teacherPage !== previous.teacherPage;
    // Learnt from a read of the board: the turn itself was missed, and with it who leads now. The old guide would take him back to his sheet.
    if (turned && !this.members.some((member) => member.clientId === clientId && member.role === 'student')) this.setGuide(clientId, next.teacherPage);
    if (!this.student) {
      this.unmet ||= first;
      this.meetBoard();
      return;
    }
    if (this.awaited !== null) {
      this.whenFree(() => this.comeToAwaited(), true);
      return;
    }
    const { following, stays } = this.state;
    if (!turned || (following === null ? stays : following !== 'leaders')) return;
    // Turned in the middle of a stroke: he finishes it and stays.
    if (this.host?.working()) this.stay();
    else this.turnTo(next.teacherPage);
  };

  /** The sheet he was at last time is known now — unless he has done something at this one in the meantime: that is his choice then. */
  private comeToAwaited(): void {
    const { host, awaited } = this;
    if (!host || awaited === null) return;
    this.awaited = null;
    const { pageCount, teacherPage } = host.state();
    if (awaited < pageCount) {
      this.set({ page: awaited });
      return;
    }
    // There is no such sheet any more: as everybody begins.
    host.remember(null);
    this.set({ following: 'leaders', stays: false });
    this.turnTo(teacherPage);
  }

  /**
   * A leader has come, and the server has told its state: another leader may have turned the sheets since the kept answer, or he himself on another device. Asked
   * once, and not before it is known who is there.
   */
  private meetBoard(): void {
    if (!this.unmet || !this.members.some((member) => member.clientId === this.viewer.clientId)) return;
    this.whenFree(() => {
      const { host, viewer } = this;
      if (!host || !this.unmet) return;
      this.unmet = false;
      const { teacherPage } = host.state();
      const others = this.members.filter((member) => member.role === 'leader' && member.clientId !== viewer.clientId);
      // His laptop is there: where it has led the class is where he is, and not the sheet this iPad was left at.
      if (this.untouched && (this.atTeacher || others.some((member) => member.userId === viewer.userId))) this.turnTo(teacherPage);
      // He has come back to the sheet he had left, and nobody else leads: that is where the teacher is.
      else if (others.length === 0 && teacherPage !== this.state.page) host.announce(this.state.page);
    });
  }

  /** A leader gathers the students. In the middle of a stroke the call waits for its end, and is then answered by where the teacher is by that time. */
  onCall = ({ to, guide, page }: BoardCall): void => {
    const { host } = this;
    if (!this.student || !host) return;
    if (to === 'own') {
      this.whenFree(() => this.comeToOwn(), true);
      return;
    }
    const at = Math.max(0, Math.min(page, host.state().pageCount - 1));
    this.setGuide(guide || null, at);
    host.teacherAt(at);
    this.whenFree(() => {
      const from = this.state.page;
      // His own sheet is still remembered: he comes back to it the next time.
      this.joinTeacher();
      if (this.state.page !== from) host.say('teacher');
    }, true);
  };

  private comeToOwn(): void {
    const { host } = this;
    const own = this.state.ownSheet ?? host?.state().owners.findIndex((owner) => owner?.id === this.viewer.userId) ?? -1;
    if (!host || own < 0) return;
    const isElsewhere = own !== this.state.page;
    // Who is there already stays there, too, when the teacher goes on.
    this.stay(own);
    if (isElsewhere) host.say('own');
  }
}
