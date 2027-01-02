// The pointer logic of the lesson whiteboard (101-sync-board §2.3, 93-sync-whiteboard §3.8.7, 95-sync-whiteboard A1.4, C3, C4): a port of the site's
// `onPointerDown` / `onPointerMove` / `onPointerEnd` / `finishGesture` (`components/lesson-whiteboard.tsx`).
// The sheet is A4 and nothing is drawn beside it: a pen put down there moves it, a line led over the edge ends with the paper, and what is moved, made
// larger or drawn as a shape stays on it.
// Pen, marker, eraser, laser, shapes, selection (marquee, move, corner scale), the frame of «Сдать», pan and pinch; a stylus
// or a mouse always uses the tool, a finger only until a stylus was seen (`touchDraws`, palm rejection).
// `use-board-gestures.ts` feeds it the touches of one RNGH manual gesture.
import {
  WHITEBOARD_MAX_STROKE_POINTS,
  WHITEBOARD_REGION_MIN,
  canEditWhiteboardItem,
  itemBounds,
  screenToWorld,
  strokeHit,
  thinStrokePoints,
  touchDraws,
  zoomAt,
  type Box,
  type StrokeData,
  type TextData,
  type WhiteboardItem,
  type WhiteboardItemData,
  type WhiteboardView,
  strokeBounds,
  unionBounds,
} from '@/domain/whiteboard';
import {
  itemsInMarquee,
  normalizeBox,
  scaleItemData,
  shapePoints,
  topStrokeAt,
  translateItemData,
  type ShapeKind,
} from '@/domain/whiteboard-select';
import { SHEET_BLEED, SHEET_BOX, clampShift, clampToSheet, fitsSheet, isOnSheet, maxSheetScale, sheetPart } from '@/domain/whiteboard-sheet';

import { DEFAULT_TIMERS, type BoardEngine, type BoardTimers, type LiveDraft } from './board-engine';
import { ERASER_RADIUS_PX, LIVE_MOVE_MAX_ITEMS, MOVE_SEND_INTERVAL_MS, boxContains, groupScaleFactor, sortByCreated, type ItemChange } from './board-logic';
import type { BoardPresence } from './board-presence';
import type { BoardViewStore } from './board-view';

export type BoardTool = 'select' | 'hand' | 'pen' | 'highlighter' | 'eraser' | 'laser' | 'shape' | 'submit';
export type BoardPointerType = 'touch' | 'pen' | 'mouse';

const DRAWS: readonly BoardTool[] = ['pen', 'highlighter', 'eraser', 'shape'];

/**
 * The tool a finger really has now — the one that is lit. «Сдать» goes away with the lesson's window: the pen again, or a
 * finger would draw frames with no tool lit. On a board that may not be drawn on (locked, closed) a drawing tool moves the
 * sheet, so it is the hand; the chosen one comes back when drawing is allowed again. On the sheet of another student (`foreign`) nothing
 * is handed in either, so there «Сдать» is the hand, too. And so it is while his framed solution waits on its own sheet and the teacher has led him to another
 * one (`led`): a touch to scroll to what he is shown framed something there, and the solution was not framed any more.
 */
export function toolInForce(chosen: BoardTool, may: { submit: boolean; draw: boolean; foreign?: boolean; led?: boolean }): BoardTool {
  const tool = chosen === 'submit' && !may.submit ? 'pen' : chosen;
  if (tool === 'submit' && (may.foreign || may.led)) return 'hand';
  return !may.draw && DRAWS.includes(tool) ? 'hand' : tool;
}

/** The tool once a hand-in has been accepted: «Сдать» has done its work; one he has taken while it was on its way stays in his hand. */
export const afterHandIn = (tool: BoardTool): BoardTool => (tool === 'submit' ? 'pen' : tool);

/** What the pointer logic reads from the screen at the moment of a touch. */
export type BoardPointerUi = {
  tool: BoardTool;
  shapeKind: ShapeKind;
  penColor: string;
  penWidth: number;
  highlighterColor: string;
  highlighterWidth: number;
  page: number;
  selectedIds: readonly string[];
  selectionBox: Box | null;
  /** A framed part is being handed in — the frame on the sheet is the one that was sent — or there is nothing to hand in: no new one is drawn. */
  submitBusy: boolean;
};

export type BoardPointerHost = {
  setSelectedIds: (ids: string[]) => void;
  /** The user has moved or zoomed the board: following stops. */
  moved: () => void;
  /** Something has been done on the sheet and the finger is lifted: a student stays at it. */
  workDone: () => void;
  /** A gesture is over, whatever it was: what has waited for it goes on (a call of the teacher). */
  released: () => void;
  /** The view changed (followers are told). */
  viewChanged: () => void;
  /** An item's real box (texts are measured on screen). */
  boundsOf: (item: WhiteboardItem) => Box;
  /** The framed part of the board waits for «Сдать»; null — a new frame is being drawn. */
  setSubmitArea: (area: { page: number; box: Box } | null) => void;
  /** The eraser went over lines of the others only, once per touch. */
  erasedNothing: () => void;
  /** «Выбрать»: a tap on an item the viewer may not change. */
  tappedForeign: (item: WhiteboardItem) => void;
  /** «Двигать»: a tap on an item; with a pen in the hand — on a condition. */
  tapped: (item: WhiteboardItem) => void;
};

const NO_HOST: BoardPointerHost = {
  setSelectedIds: () => undefined,
  moved: () => undefined,
  workDone: () => undefined,
  released: () => undefined,
  viewChanged: () => undefined,
  boundsOf: itemBounds,
  setSubmitArea: () => undefined,
  erasedNothing: () => undefined,
  tappedForeign: () => undefined,
  tapped: () => undefined,
};

type Selection = Map<string, Pick<WhiteboardItem, 'kind' | 'data'>>;

/** What lasts while it is done: `page` — the sheet it was begun on. */
type Gesture =
  /** A finger with a pen in the hand has come down on a condition: let go where it is, it opens it; led on, it draws from there. */
  | { kind: 'press'; pointerId: number; startX: number; startY: number; card: WhiteboardItem }
  | { kind: 'draw'; pointerId: number; pointerType: BoardPointerType; draft: LiveDraft }
  | { kind: 'erase'; pointerId: number; page: number; ids: string[]; /** A line somebody else has drawn was under the eraser. */ foreign: boolean }
  /** `tap` — let go where it came down, it presses what lies there. `view` — of the sheet as it began, `left` — as these fingers have left it last. */
  | { kind: 'pan'; pointerId: number; startX: number; startY: number; view: WhiteboardView; left: WhiteboardView; moved: boolean; tap: boolean }
  | { kind: 'pinch'; ids: [number, number]; startDistance: number; startMid: { x: number; y: number }; view: WhiteboardView; left: WhiteboardView }
  /** `box` — of what is selected, before it: it does not leave the sheet. */
  | { kind: 'groupMove'; pointerId: number; startX: number; startY: number; box: Box; before: Selection; moved: boolean; sentAt: number }
  | { kind: 'groupScale'; pointerId: number; box: Box; before: Selection; moved: boolean; sentAt: number }
  | { kind: 'marquee'; pointerId: number; startX: number; startY: number; endX: number; endY: number; moved: boolean; /** What was under the finger and is not the viewer's to take. */ foreign: WhiteboardItem | null }
  | { kind: 'shape'; pointerId: number; page: number; shape: ShapeKind; startX: number; startY: number; points: number[] }
  | { kind: 'laser'; pointerId: number }
  /** The frame is the box around the whole way of the finger: a loop ends where it began, and between its ends there was nothing. `earlier` — of another sheet. */
  | { kind: 'submitArea'; pointerId: number; page: number; box: Box; moved: boolean; earlier: { page: number; box: Box } | null };

/** He does something on the sheet this moment: writes, rubs out, moves, frames. To scroll, to zoom, to point and to press are no work. */
function isWorking(gesture: Gesture | null): gesture is Exclude<Gesture, { kind: 'pan' | 'pinch' | 'laser' | 'press' }> {
  return gesture !== null && gesture.kind !== 'pan' && gesture.kind !== 'pinch' && gesture.kind !== 'laser' && gesture.kind !== 'press';
}

/** Something has come of it: an empty tap of «Выбрать» or of a shape, and an eraser that has met no line, do not count. */
function leavesWork(gesture: Gesture): boolean {
  if (gesture.kind === 'erase') return gesture.ids.length > 0;
  if (gesture.kind === 'shape') return gesture.points.length > 0;
  return isWorking(gesture) && ('moved' in gesture ? gesture.moved : true);
}

/** A rectangle starts to be drawn once the finger has moved this far on screen. */
const DRAG_START_PX = 3;
/** Half of the corner handle's touch target (44 pt). */
const HANDLE_REACH = 22;

export class BoardPointer {
  private readonly pointers = new Map<number, { x: number; y: number; type: BoardPointerType }>();
  private gesture: Gesture | null = null;
  private penSeen = false;
  /** The laser touch number: every touch is its own trail. */
  private laserStroke = 0;
  /** What the selection rectangle takes is counted at most once per frame. */
  private hitsFrame: unknown = null;

  /** The screen's state at the last render (tool, colours, page, selection); the screen sets it after each one. */
  private ui: BoardPointerUi;
  /** The screen's callbacks; set by an effect (no touch arrives before the first commit). */
  private host: BoardPointerHost = NO_HOST;

  constructor(
    private readonly engine: BoardEngine,
    private readonly presence: BoardPresence,
    private readonly viewStore: BoardViewStore,
    ui: BoardPointerUi,
    private readonly timers: Pick<BoardTimers, 'requestFrame' | 'cancelFrame'> = DEFAULT_TIMERS,
  ) {
    this.ui = ui;
  }

  setUi(ui: BoardPointerUi): void {
    this.ui = ui;
  }

  setHost(host: BoardPointerHost | null): void {
    this.host = host ?? NO_HOST;
  }

  private get view(): WhiteboardView {
    return this.viewStore.view;
  }

  /** The fingers of this gesture move the sheet. */
  private setView(view: WhiteboardView, gesture: Extract<Gesture, { kind: 'pan' | 'pinch' }>): void {
    this.viewStore.setView(view, true);
    gesture.left = this.view;
    this.host.viewChanged();
  }

  private selectable(item: WhiteboardItem): boolean {
    return !this.engine.closed && canEditWhiteboardItem(this.engine.role, this.engine.userId, item, this.engine.state);
  }

  private snapshotSelection(ids: readonly string[]): Selection {
    const before: Selection = new Map();
    for (const id of ids) {
      const item = this.engine.items.get(id);
      if (item && this.selectable(item)) before.set(id, { kind: item.kind, data: item.data });
    }
    return before;
  }

  /** An intermediate position of the group: on screen at once, to the others every 100 ms for ≤ 20 items. */
  private applyGroupFrame(gesture: Extract<Gesture, { kind: 'groupMove' | 'groupScale' }>, transform: (entry: Pick<WhiteboardItem, 'kind' | 'data'>) => WhiteboardItemData): void {
    const now = Date.now();
    const sendLive = gesture.before.size <= LIVE_MOVE_MAX_ITEMS && now - gesture.sentAt >= MOVE_SEND_INTERVAL_MS;
    if (sendLive) gesture.sentAt = now;
    gesture.before.forEach((entry, id) => {
      const data = transform(entry);
      this.engine.setItemData(id, data, false);
      if (sendLive) this.engine.enqueue({ type: 'update', id, data });
    });
    this.engine.touch();
  }

  private eraseAt(gesture: Extract<Gesture, { kind: 'erase' }>, sx: number, sy: number): void {
    const view = this.view;
    const world = screenToWorld(view, sx, sy);
    const radius = ERASER_RADIUS_PX / view.scale;
    const { page } = gesture;
    const hits: string[] = [];
    for (const item of this.engine.items.values()) {
      if (item.kind !== 'STROKE' || item.page !== page || !strokeHit(item.data as StrokeData, world.x, world.y, radius)) continue;
      if (canEditWhiteboardItem(this.engine.role, this.engine.userId, item, this.engine.state)) hits.push(item.id);
      else gesture.foreign = true;
    }
    if (hits.length > 0) {
      gesture.ids.push(...hits);
      // Erased strokes disappear for everyone at once; one undo entry for the whole gesture.
      this.engine.removeLocal(hits);
      this.engine.enqueue({ type: 'remove', ids: hits });
    }
  }

  private startPinch(): void {
    const [a, b] = [...this.pointers.entries()].slice(0, 2);
    if (!a || !b) return;
    const startMid = { x: (a[1].x + b[1].x) / 2, y: (a[1].y + b[1].y) / 2 };
    const startDistance = Math.max(1, Math.hypot(a[1].x - b[1].x, a[1].y - b[1].y));
    this.gesture = { kind: 'pinch', ids: [a[0], b[0]], startDistance, startMid, view: this.view, left: this.view };
  }

  /** The ids the selection rectangle takes. */
  private marqueeItems(gesture: Extract<Gesture, { kind: 'marquee' }>): string[] {
    const page = this.ui.page;
    const candidates = [...this.engine.items.values()].filter((item) => item.page === page && this.selectable(item));
    return itemsInMarquee(candidates, normalizeBox(gesture.startX, gesture.startY, gesture.endX, gesture.endY), this.host.boundsOf);
  }

  /** Outlines what the rectangle touches while it is being drawn, at most once per frame. */
  private queueHits(): void {
    if (this.hitsFrame !== null) return;
    this.hitsFrame = this.timers.requestFrame(() => {
      this.hitsFrame = null;
      if (this.gesture?.kind === 'marquee') this.engine.setMarqueeHits(this.marqueeItems(this.gesture));
    });
  }

  private clearMarquee(): void {
    if (this.hitsFrame !== null) this.timers.cancelFrame(this.hitsFrame);
    this.hitsFrame = null;
    this.engine.setMarquee(null);
    this.engine.setMarqueeHits([]);
  }

  /** Drops the running gesture without a result (a second finger, the palm). */
  private dropGesture(): void {
    const current = this.gesture;
    if (!current) return;
    if (current.kind === 'draw') {
      this.gesture = null;
      this.engine.setOwnStroke(null);
      this.engine.cancelDraft(current.draft);
    } else if (current.kind === 'shape') {
      this.gesture = null;
      this.engine.setOwnStroke(null);
    } else if (current.kind === 'marquee') {
      this.gesture = null;
      this.clearMarquee();
    } else if (current.kind === 'submitArea') {
      this.gesture = null;
      this.engine.setSubmitFrame(current.earlier);
    } else if (current.kind === 'laser') {
      this.gesture = null;
      this.presence.releaseLaser(this.ui.page);
    } else if (current.kind === 'erase' || current.kind === 'groupMove' || current.kind === 'groupScale') {
      this.finish(false);
    } else {
      this.gesture = null;
    }
  }

  /** The item under a point: a text or an image under the finger, else the top stroke. */
  private itemAt(world: { x: number; y: number }): WhiteboardItem | null {
    const page = this.ui.page;
    const onPage = [...this.engine.items.values()].filter((item) => item.page === page).sort(sortByCreated);
    for (const kind of ['TEXT', 'IMAGE'] as const) {
      const list = onPage.filter((item) => item.kind === kind);
      for (let index = list.length - 1; index >= 0; index -= 1) {
        if (boxContains(this.host.boundsOf(list[index]), world.x, world.y)) return list[index];
      }
    }
    const id = topStrokeAt(onPage, world.x, world.y, 8 / this.view.scale);
    return id ? (this.engine.items.get(id) ?? null) : null;
  }

  private onHandle(point: { x: number; y: number }, box: Box | null): boolean {
    if (!box) return false;
    const view = this.view;
    const hx = view.x + box.maxX * view.scale;
    const hy = view.y + box.maxY * view.scale;
    return Math.abs(point.x - hx) <= HANDLE_REACH && Math.abs(point.y - hy) <= HANDLE_REACH;
  }

  private startPan(pointerId: number, x: number, y: number, tap: boolean): void {
    this.gesture = { kind: 'pan', pointerId, startX: x, startY: y, view: this.view, left: this.view, moved: false, tap };
  }

  private startMove(pointerId: number, world: { x: number; y: number }, ids: readonly string[], box: Box): void {
    this.gesture = { kind: 'groupMove', pointerId, startX: world.x, startY: world.y, box, before: this.snapshotSelection(ids), moved: false, sentAt: 0 };
  }

  down(pointerId: number, x: number, y: number, type: BoardPointerType): void {
    const point = { x, y };
    this.pointers.set(pointerId, { ...point, type });
    if (type === 'pen') this.penSeen = true;

    // A second finger: pinch and pan with two fingers; a stroke started by a finger is dropped.
    if (this.pointers.size >= 2 && type === 'touch') {
      const current = this.gesture;
      // Writing with a stylus while the palm touches the screen: the pen goes on.
      if (current?.kind === 'draw' && current.pointerType === 'pen') return;
      this.dropGesture();
      this.host.moved();
      this.startPinch();
      return;
    }

    // The palm touched before the pen (the usual way of writing on a tablet): its gesture goes, the pen writes.
    const palm = this.gesture;
    if (type === 'pen' && palm && palm.kind !== 'pinch' && this.pointers.get(palm.pointerId)?.type === 'touch') {
      this.dropGesture();
    }
    if (this.gesture) return;

    const ui = this.ui;
    const navigate = ui.tool === 'hand' || (type === 'touch' && !touchDraws(this.penSeen));
    const world = screenToWorld(this.view, x, y);
    if (navigate) {
      // [MOBILE] The text of a card is 5 – 7 points on a phone at full width: with the hand a tap opens it large (101 R6). Not for the palm beside a stylus.
      this.startPan(pointerId, x, y, ui.tool === 'hand');
      return;
    }
    // SPEC-GAP: the stylus eraser end is not reported in RNGH touch events; the eraser tool erases.
    const tool = ui.tool;
    // «Сдать» works while drawing is locked too: the frame leaves nothing on the board.
    if (tool === 'submit') {
      // A stylus may have put an end to what the palm was doing: what has waited for the hand waits no longer.
      if (ui.submitBusy) return this.host.released();
      // A frame of another sheet waits there until a new one is really drawn: the first touch here threw it away, and nothing said so.
      const earlier = this.engine.submitFrame?.page === ui.page ? null : this.engine.submitFrame;
      if (!earlier) {
        this.host.setSubmitArea(null);
        this.engine.setSubmitFrame(null);
      }
      this.gesture = { kind: 'submitArea', pointerId, page: ui.page, box: normalizeBox(world.x, world.y, world.x, world.y), moved: false, earlier };
      return;
    }
    // The laser is for everyone, also when drawing is locked: it leaves nothing on the board.
    if (tool === 'laser') {
      this.laserStroke += 1;
      this.gesture = { kind: 'laser', pointerId };
      this.presence.sendPointer(ui.page, world, this.laserStroke);
      return;
    }
    if (tool === 'select') {
      if (this.onHandle(point, ui.selectionBox) && ui.selectionBox) {
        const before = this.snapshotSelection(ui.selectedIds);
        if (before.size > 0) {
          this.gesture = { kind: 'groupScale', pointerId, box: ui.selectionBox, before, moved: false, sentAt: 0 };
          return;
        }
      }
      const item = this.itemAt(world);
      if (item && this.selectable(item)) {
        const ids = ui.selectedIds.includes(item.id) ? [...ui.selectedIds] : [item.id];
        this.host.setSelectedIds(ids);
        const box = unionBounds(ids.flatMap((id) => this.engine.items.get(id) ?? []).map(this.host.boundsOf));
        this.startMove(pointerId, world, ids, box ?? SHEET_BOX);
        return;
      }
      // Inside the selection's frame but beside its items: the whole group moves too.
      if (ui.selectionBox && boxContains(ui.selectionBox, world.x, world.y)) {
        this.startMove(pointerId, world, ui.selectedIds, ui.selectionBox);
        return;
      }
      // Empty space: a selection rectangle.
      this.host.setSelectedIds([]);
      this.gesture = { kind: 'marquee', pointerId, startX: world.x, startY: world.y, endX: world.x, endY: world.y, moved: false, foreign: item };
      return;
    }
    // Drawing is off, or the pen has come down beside the sheet: it moves the sheet. The eraser works there, too: the ends of lines lie in the bleed.
    if (!this.engine.canDraw(ui.page) || (tool !== 'eraser' && !isOnSheet(world.x, world.y))) {
      this.startPan(pointerId, x, y, false);
      return;
    }
    if (tool === 'shape') {
      this.gesture = { kind: 'shape', pointerId, page: ui.page, shape: ui.shapeKind, startX: world.x, startY: world.y, points: [] };
      return;
    }
    if (tool === 'eraser') {
      const gesture: Gesture = { kind: 'erase', pointerId, page: ui.page, ids: [], foreign: false };
      this.gesture = gesture;
      this.eraseAt(gesture, x, y);
      return;
    }
    // [MOBILE] The board opens with a pen in the hand, and the text of a condition is 5 – 7 points on a phone: a tap on it opens it large, where it left a dot on the
    // formula for everybody to see. A stylus writes at once: a dot of it may be meant.
    const card = type === 'touch' ? this.itemAt(world) : null;
    if (card?.kind === 'TEXT' && (card.data as TextData).card) this.gesture = { kind: 'press', pointerId, startX: x, startY: y, card };
    else this.startLine(pointerId, type, world);
  }

  /** False — there is no pen in the hand, or nothing may be drawn here. */
  private startLine(pointerId: number, pointerType: BoardPointerType, { x, y }: { x: number; y: number }): boolean {
    const { tool, page, penColor, penWidth, highlighterColor, highlighterWidth } = this.ui;
    if ((tool !== 'pen' && tool !== 'highlighter') || !this.engine.canDraw(page)) return false;
    const look = tool === 'pen' ? { color: penColor, width: penWidth } : { color: highlighterColor, width: highlighterWidth };
    const draft = this.engine.startDraft({ page, tool, ...look, x, y });
    this.gesture = { kind: 'draw', pointerId, pointerType, draft };
    this.showDraft(draft);
    return true;
  }

  private showDraft({ page, tool, color, width, points }: LiveDraft): void {
    this.engine.setOwnStroke({ page, tool, color, width, points });
  }

  move(pointerId: number, x: number, y: number, type: BoardPointerType): void {
    const world = screenToWorld(this.view, x, y);
    if (!this.pointers.has(pointerId)) return;
    this.pointers.set(pointerId, { x, y, type });
    const gesture = this.gesture;
    // The own pointer goes to the others (a cursor with the name); a finger does not hover.
    if (type !== 'touch' && gesture?.kind !== 'laser') this.presence.sendPointer(this.ui.page, world);
    if (!gesture) return;

    if (gesture.kind === 'pinch') {
      const a = this.pointers.get(gesture.ids[0]);
      const b = this.pointers.get(gesture.ids[1]);
      if (!a || !b) return;
      // Somebody else has moved the sheet since these fingers did — a call of the teacher, whom he follows, the other hand —: they go on from where it is now.
      // From where it was it leapt back.
      if (gesture.left !== this.view) return this.startPinch();
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      // Said again: a call of the teacher may have made him follow while the fingers were on the sheet.
      this.host.moved();
      const start = gesture.view;
      const zoomed = zoomAt(start, gesture.startMid.x, gesture.startMid.y, (start.scale * distance) / gesture.startDistance);
      this.setView({ ...zoomed, x: zoomed.x + (mid.x - gesture.startMid.x), y: zoomed.y + (mid.y - gesture.startMid.y) }, gesture);
      return;
    }
    if (gesture.pointerId !== pointerId) return;
    if (gesture.kind === 'press') {
      if (Math.hypot(x - gesture.startX, y - gesture.startY) <= DRAG_START_PX) return;
      // While the finger rested the drawing was switched off, or the other hand took another tool: it moves the sheet, as it would put down now.
      if (!this.startLine(pointerId, type, screenToWorld(this.view, gesture.startX, gesture.startY))) this.startPan(pointerId, x, y, false);
      this.move(pointerId, x, y, type);
      return;
    }
    if (gesture.kind === 'pan') {
      if (!gesture.moved) {
        if (Math.hypot(x - gesture.startX, y - gesture.startY) <= DRAG_START_PX) return;
        gesture.moved = true;
        gesture.view = this.view;
        this.host.moved();
      } else if (gesture.left !== this.view) {
        // As with two fingers; and he may follow again.
        Object.assign(gesture, { startX: x, startY: y, view: this.view });
        this.host.moved();
      }
      this.setView({ ...gesture.view, x: gesture.view.x + x - gesture.startX, y: gesture.view.y + y - gesture.startY }, gesture);
      return;
    }
    if (gesture.kind === 'laser') {
      this.presence.sendPointer(this.ui.page, world, this.laserStroke);
      return;
    }
    if (gesture.kind === 'erase') {
      this.eraseAt(gesture, x, y);
      return;
    }
    if (gesture.kind === 'shape') {
      // No Shift on touch: shapes are never constrained (93-sync-whiteboard §4).
      const end = clampToSheet(world.x, world.y);
      const points = shapePoints(gesture.shape, gesture.startX, gesture.startY, end.x, end.y, false);
      if (!fitsSheet(strokeBounds(points))) return;
      gesture.points = points;
      const ui = this.ui;
      this.engine.setOwnStroke({ page: gesture.page, tool: 'pen', color: ui.penColor, width: ui.penWidth, points: gesture.points, straight: true, arrow: gesture.shape === 'arrow' });
      return;
    }
    if (gesture.kind === 'submitArea') {
      const { minX, minY, maxX, maxY } = gesture.box;
      gesture.box = { minX: Math.min(minX, world.x), minY: Math.min(minY, world.y), maxX: Math.max(maxX, world.x), maxY: Math.max(maxY, world.y) };
      gesture.moved = gesture.moved || Math.hypot(gesture.box.maxX - gesture.box.minX, gesture.box.maxY - gesture.box.minY) * this.view.scale > DRAG_START_PX;
      const part = sheetPart(gesture.box);
      if (gesture.moved && part) this.engine.setSubmitFrame({ page: gesture.page, box: part });
      return;
    }
    if (gesture.kind === 'marquee') {
      gesture.endX = world.x;
      gesture.endY = world.y;
      gesture.moved = gesture.moved || Math.hypot(world.x - gesture.startX, world.y - gesture.startY) * this.view.scale > DRAG_START_PX;
      if (!gesture.moved) return;
      this.engine.setMarquee(normalizeBox(gesture.startX, gesture.startY, gesture.endX, gesture.endY));
      this.queueHits();
      return;
    }
    if (gesture.kind === 'groupMove') {
      const dx = world.x - gesture.startX;
      const dy = world.y - gesture.startY;
      gesture.moved = gesture.moved || Math.abs(dx) + Math.abs(dy) > 2 / this.view.scale;
      if (gesture.moved) {
        const shift = clampShift(gesture.box, Math.round(dx), Math.round(dy));
        this.applyGroupFrame(gesture, (entry) => translateItemData(entry, shift.dx, shift.dy));
      }
      return;
    }
    if (gesture.kind === 'groupScale') {
      const { minX, minY } = gesture.box;
      const factor = Math.min(groupScaleFactor(world, gesture.box), maxSheetScale(gesture.box));
      gesture.moved = true;
      this.applyGroupFrame(gesture, (entry) => scaleItemData(entry, minX, minY, factor));
      return;
    }
    if (gesture.kind === 'draw') {
      const draft = gesture.draft;
      if (draft.points.length >= WHITEBOARD_MAX_STROKE_POINTS * 2) return;
      const lastX = draft.points[draft.points.length - 2];
      const lastY = draft.points[draft.points.length - 1];
      const next = clampToSheet(world.x, world.y, SHEET_BLEED);
      if (Math.hypot(next.x - lastX, next.y - lastY) >= 0.75 / this.view.scale) {
        draft.points.push(next.x, next.y);
        this.showDraft(draft);
        this.engine.scheduleLive(draft);
      }
    }
  }

  end(pointerId: number, cancelled: boolean): void {
    if (!this.pointers.has(pointerId)) return;
    this.pointers.delete(pointerId);
    const gesture = this.gesture;
    if (!gesture) return;
    if (gesture.kind === 'pinch') {
      // One finger left: the gesture is over, without a jump into a pan.
      if (gesture.ids.includes(pointerId)) {
        this.gesture = null;
        this.host.released();
      }
      return;
    }
    if (gesture.pointerId !== pointerId) return;
    // Not as the finger comes down: a pinch begins with the same touch, and to zoom is no work.
    if (!cancelled && leavesWork(gesture)) this.host.workDone();
    this.finish(cancelled);
    this.host.released();
  }

  /** A mouse or a hovering stylus over the sheet: the own cursor for the others. */
  hover(x: number, y: number): void {
    if (this.gesture) return;
    this.presence.sendPointer(this.ui.page, screenToWorld(this.view, x, y));
  }

  hoverEnd(): void {
    if (this.pointers.size > 0) return;
    this.presence.sendPointer(this.ui.page, null);
  }

  /** A finger, a stylus or a mouse is on the sheet. */
  get busy(): boolean {
    return this.gesture !== null;
  }

  /** … and writes, rubs out, moves or frames: the sheet does not go from under it. */
  get working(): boolean {
    return isWorking(this.gesture);
  }

  /** The view has changed under the fingers that move it (another sheet is open, the window is turned): they go on from where the sheet is now. */
  sheetChanged(): void {
    const { gesture } = this;
    if (gesture?.kind === 'pinch') this.startPinch();
    else if (gesture?.kind === 'pan' || gesture?.kind === 'press') {
      const at = this.pointers.get(gesture.pointerId);
      this.startPan(gesture.pointerId, at?.x ?? gesture.startX, at?.y ?? gesture.startY, false);
    }
  }

  /** Every pointer is gone (the sheet lost its touches): drop whatever ran. */
  reset(): void {
    const wasBusy = this.busy;
    this.dropGesture();
    this.pointers.clear();
    if (wasBusy) this.host.released();
  }

  private finish(cancelled: boolean): void {
    const gesture = this.gesture;
    this.gesture = null;
    if (!gesture) return;

    if (gesture.kind === 'draw') {
      const draft = gesture.draft;
      this.engine.setOwnStroke(null);
      // A finger touch cut by the system (a gesture, the other hand) leaves no trace.
      if ((cancelled && gesture.pointerType === 'touch') || draft.points.length < 2) {
        this.engine.cancelDraft(draft);
        return;
      }
      this.engine.endDraft(draft);
      const points = thinStrokePoints(draft.points, 0.6 / this.view.scale).map((value) => Math.round(value * 10) / 10);
      this.engine.create('STROKE', draft.page, { tool: draft.tool, color: draft.color, width: draft.width, points }, draft.id);
      return;
    }
    if (gesture.kind === 'shape') {
      this.engine.setOwnStroke(null);
      const ui = this.ui;
      const box = gesture.points.length > 0 ? itemBounds({ kind: 'STROKE', data: { tool: 'pen', color: ui.penColor, width: 0, points: gesture.points } }) : null;
      // A touch without a drag places no shape.
      if (cancelled || !box || Math.max(box.maxX - box.minX, box.maxY - box.minY) * this.view.scale < 4) return;
      this.engine.create('STROKE', gesture.page, {
        tool: 'pen',
        color: ui.penColor,
        width: ui.penWidth,
        points: gesture.points,
        straight: true,
        ...(gesture.shape === 'arrow' ? { arrow: true as const } : {}),
      });
      return;
    }
    if (gesture.kind === 'erase') {
      // The erasing went out during the gesture; here only the one undo entry.
      if (gesture.ids.length > 0) this.engine.pushUndo({ kind: 'remove', ids: gesture.ids });
      else if (gesture.foreign && !cancelled) this.host.erasedNothing();
      return;
    }
    if (gesture.kind === 'laser') {
      this.presence.releaseLaser(this.ui.page);
      return;
    }
    if (gesture.kind === 'submitArea') {
      const box = sheetPart(gesture.box);
      const big = box !== null && box.maxX - box.minX >= WHITEBOARD_REGION_MIN && box.maxY - box.minY >= WHITEBOARD_REGION_MIN;
      if (cancelled || !gesture.moved || !big) {
        this.engine.setSubmitFrame(gesture.earlier);
        return;
      }
      // The frame stays on the sheet while the question is on screen.
      const area = { page: gesture.page, box };
      this.engine.setSubmitFrame(area);
      this.host.setSubmitArea(area);
      return;
    }
    if (gesture.kind === 'press') {
      if (!cancelled) this.host.tapped(gesture.card);
      return;
    }
    if (gesture.kind === 'pan') {
      const item = gesture.tap && !gesture.moved && !cancelled ? this.itemAt(screenToWorld(this.view, gesture.startX, gesture.startY)) : null;
      if (item) this.host.tapped(item);
      return;
    }
    if (gesture.kind === 'marquee') {
      this.clearMarquee();
      if (gesture.moved) this.host.setSelectedIds(this.marqueeItems(gesture));
      else if (gesture.foreign && !cancelled) this.host.tappedForeign(gesture.foreign);
      return;
    }
    if ((gesture.kind === 'groupMove' || gesture.kind === 'groupScale') && gesture.moved) {
      const changes: ItemChange[] = [];
      gesture.before.forEach((entry, id) => {
        const item = this.engine.items.get(id);
        if (item) {
          changes.push({ id, before: entry.data, after: item.data });
          this.engine.enqueue({ type: 'update', id, data: item.data });
        }
      });
      if (changes.length > 0) this.engine.pushUndo({ kind: 'updates', changes });
    }
  }
}

