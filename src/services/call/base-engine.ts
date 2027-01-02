/**
 * The lesson call without React and without a media library (docs/spec/95-sync-lesson-call.md §3.4.3; the site's
 * `components/lesson-call/call-engine.ts`): the status machine, the attempts, coming back after a drop, the devices and
 * their problems, notices, the wishes that are remembered, pin / grid / rotation, the order of the tiles.
 *
 * An engine adds the media: `DemoCallEngine` today (the own camera is real, the others are scripted), LiveKit together
 * with the server. It fills the `protected abstract` half and reports what happens through the `protected` methods.
 *
 * - The check before the call and the call itself use the same devices: the camera does not blink on joining, nothing is
 *   asked twice.
 * - One attempt counter: every join, exit and rejoin bumps it, and the answer of an older attempt is dropped.
 * - Coming back always takes a new pass, without a takeover: a call moved to another device is never taken back.
 *
 * Pure: `tests/call-engine.test.ts`.
 */
import { ApiError } from "@/api/errors";
import type { LessonCallPass } from "@/api/types";
import type { LessonCallFailure, LessonCallRole } from "@/domain/lesson-call";
import {
  SPEAKER_HOLD_MS,
  nextSpeaker,
  rejoinDelay,
  tileKey,
  type CallLink,
  type CallQuality,
  type MediaErrorKind,
  type VideoView,
} from "@/domain/lesson-call-view";

import type { CallPrefs } from "./call-storage";
import type { CallEnd, CallEngine, CallNotice, CallProblem, CallSnapshot, CallStatus, CallTile, CallVideo } from "./types";

/** A notice over the video goes away by itself, wherever the call is shown (the site's `NOTICE_MS`). */
export const CALL_NOTICE_MS = 7_000;
/** The own tile before joining: nobody has an identity yet. */
const PREVIEW_ID = "self";

/** The names `getUserMedia` gives to the same failures, for the journal. */
const DEVICE_ERROR_CODES: Record<MediaErrorKind, string> = {
  denied: "NotAllowed",
  busy: "NotReadable",
  missing: "NotFound",
  unsupported: "NotSupported",
  other: "Unknown",
};

/** A camera or a microphone did not start. */
export class CallDeviceError extends Error {
  constructor(
    readonly kind: MediaErrorKind,
    /** The OS will not ask for the permission again: only its settings help. */
    readonly blocked = false,
  ) {
    super(DEVICE_ERROR_CODES[kind]);
    this.name = "CallDeviceError";
  }
}

/** The pass was given, but the media did not connect: a network that lets no call through. */
export class CallMediaError extends Error {
  constructor(message = "NotConnected") {
    super(message);
    this.name = "CallMediaError";
  }
}

/** Another participant as the media library sees him. */
export type CallPerson = {
  id: string;
  name: string;
  role: LessonCallRole;
  micOn: boolean;
  speaking: boolean;
  link: CallLink;
  /** Null: the camera is off. */
  camera: CallVideo | null;
  screen: CallVideo | null;
  /** Short side the camera shoots, px; 0 = unknown. */
  sentSize: number;
};

/** The room the engine is in. */
export interface CallRoom {
  readonly me: { id: string; name: string };
  /** Everybody without the viewer. */
  people(): readonly CallPerson[];
  /** What the viewer sends now. */
  publish(own: { micOn: boolean; cameraOn: boolean }): void;
  /** Leaves without a word; nothing of this room is reported afterwards. */
  leave(): void;
}

export type BaseCallEngineOptions = {
  lessonId: string;
  role: LessonCallRole;
  /** What was on the last time, already read. */
  prefs: CallPrefs;
  savePrefs(prefs: CallPrefs): void;
  /** `lessonCalls.issueCallToken` of this device. */
  issuePass(takeover: boolean): Promise<LessonCallPass>;
  /** `lessonCalls.reportCallFailure`: fire and forget. */
  report(reason: LessonCallFailure, detail: string): void;
  /** The internet of the device. */
  connection: { isOnline(): boolean; subscribe(listener: (online: boolean) => void): () => void };
  /** What this engine can do. */
  features: Pick<CallSnapshot, "can" | "canFlip" | "demo">;
};

type RoomEnd = Exclude<CallEnd, "left" | "denied"> | "network";

export abstract class BaseCallEngine implements CallEngine {
  readonly lessonId: string;
  readonly views = new Map<string, VideoView>();

  protected readonly role: LessonCallRole;
  protected disposed = false;
  private readonly options: BaseCallEngineOptions;
  private readonly listeners = new Set<() => void>();
  /** What is wanted in this call: a leader who mutes the person ends his wish to be heard, too. */
  private prefs: CallPrefs;
  /** What he has wished himself, for the next call: nobody else changes it (102 · 3.8). */
  private saved: CallPrefs;

  private status: CallStatus = "preview";
  private ended: CallEnd | null = null;
  private problem: CallProblem | null = null;
  /** Waits for the internet while the problem is that there is none. */
  private stopWaiting: (() => void) | null = null;
  private notice: CallSnapshot["notice"] = null;
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;
  /** Bumped by every entry and exit. */
  private attempt = 0;
  private room: CallRoom | null = null;
  /** The room whose link broke, while the call is coming back: leaving the call leaves it, too. */
  private brokenRoom: CallRoom | null = null;
  private me: { id: string; name: string } | null = null;
  /** The people of the last picture: while the link is broken they stay on the screen, standing still. */
  private people: readonly CallPerson[] = [];
  private ownLink: CallLink = "unknown";
  private speaker: { id: string | null; since: number } = { id: null, since: 0 };
  private speakerTimer: ReturnType<typeof setTimeout> | undefined;

  /** The devices have been asked for: a return to the app may turn them on again. */
  private prepared = false;
  /** The permission is asked for once in the life of the engine; later only when the person presses a button. */
  private cameraAsked = false;
  private camera: "off" | "starting" | "on" = "off";
  private cameraBusy = false;
  /** Bumped by everything that starts, turns or stops the camera: an older operation does not touch the state. */
  private cameraOp = 0;
  private cameraClosed: Promise<void> = Promise.resolve();
  private cameraProblem: MediaErrorKind | null = null;
  /** What stopped the camera the last time, also after «Скрыть»: a refusal is not asked about on every return. */
  private lastCameraFailure: MediaErrorKind | null = null;
  private permissionBlocked = false;
  /** How many borrowers hold the camera (a solution photo). */
  private loans = 0;
  private foreground = true;
  private micOn = false;
  private micProblem: MediaErrorKind | null = null;

  private pinnedKey: string | null = null;
  /** Null: the person has not chosen; a leader then sees the grid, a student one large. */
  private grid: boolean | null = null;
  private rotation: CallSnapshot["rotation"] = {};
  /** The plans of the places that show the call; the last opened one is in force (the window over the page). */
  private readonly plans = new Map<object, ReadonlyMap<string, CallQuality>>();

  private queued = false;
  private snapshot: CallSnapshot;

  constructor(options: BaseCallEngineOptions) {
    this.options = options;
    this.lessonId = options.lessonId;
    this.role = options.role;
    this.prefs = this.saved = options.prefs;
    this.snapshot = this.build();
  }

  // ───────────────────────────── the media half ─────────────────────────────

  /** False: this device or browser cannot hold a call at all. */
  protected abstract isSupported(): boolean;
  /** Enters the room. Any rejection means that the media did not connect. */
  protected abstract connectMedia(pass: LessonCallPass): Promise<CallRoom>;
  /**
   * Opens the camera; resolves with the first picture, rejects with a `CallDeviceError`. `ask` — the permission may be
   * asked for now. When `isCurrent()` turns false the result is not needed any more: the camera must not open.
   */
  protected abstract openCamera(facing: CallPrefs["facing"], options: { ask: boolean; isCurrent: () => boolean }): Promise<void>;
  /** Turns the running camera over; a rejection leaves the engine to turn it back. */
  protected abstract turnCamera(facing: CallPrefs["facing"]): Promise<void>;
  /** Resolves when the camera is free for somebody else. Idempotent. */
  protected abstract closeCamera(): Promise<void>;
  protected abstract openMic(): Promise<void>;
  protected abstract closeMic(): void;
  /** The own picture from the moment the camera is being opened. */
  protected abstract ownVideo(): CallVideo | null;
  /** The room is gone but the call comes back: the last pictures must stand still. */
  protected onLinkBroken(): void {}
  /** What size every remote tile needs now; a key that is not there is not shown. */
  protected onQuality(_plan: ReadonlyMap<string, CallQuality>): void {}
  protected onDispose(): void {}

  // ───────────────────────────── the snapshot ─────────────────────────────

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): CallSnapshot => this.snapshot;

  /** Several things change at once: the screen is drawn once per microtask. */
  protected emit(): void {
    if (this.queued || this.disposed) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      if (this.disposed) return;
      this.snapshot = this.build();
      [...this.listeners].forEach((listener) => listener());
    });
  }

  private build(): CallSnapshot {
    if (this.room) this.people = this.room.people();
    const tiles = keepSame(this.snapshot?.tiles ?? [], this.tiles());
    const pinnedKey = tiles.some((tile) => tile.key === this.pinnedKey) ? this.pinnedKey : null;
    return {
      status: this.status,
      ended: this.ended,
      problem: this.problem,
      cameraProblem: this.cameraProblem,
      micProblem: this.micProblem,
      permissionBlocked: this.permissionBlocked && this.cameraProblem === "denied",
      notice: this.notice,
      tiles,
      speakerId: this.speaker.id,
      ownLink: this.ownLink,
      micOn: this.micOn,
      cameraOn: this.camera === "on",
      cameraBusy: this.cameraBusy,
      facing: this.prefs.facing,
      pinnedKey,
      grid: pinnedKey ? false : (this.grid ?? (this.role === "leader" && !tiles.some((tile) => tile.screen))),
      rotation: this.rotation,
      ...this.options.features,
    };
  }

  private tiles(): CallTile[] {
    const inRoom = this.me !== null && (this.status === "connected" || this.status === "reconnecting");
    const me = inRoom && this.me ? this.me : { id: PREVIEW_ID, name: "" };
    const tiles: CallTile[] = [];
    for (const person of inRoom ? this.people : []) {
      const base = { userId: person.id, name: person.name, role: person.role, self: false, micOn: person.micOn, link: person.link, sentSize: person.sentSize };
      const speaking = person.speaking && this.status === "connected";
      tiles.push({ ...base, key: tileKey(person.id, false), screen: false, video: person.camera, speaking });
      if (person.screen) tiles.push({ ...base, key: tileKey(person.id, true), screen: true, video: person.screen, speaking });
    }
    // A stable order: the leaders, then by name; the viewer is the last one.
    tiles.sort(
      (left, right) =>
        Number(right.role === "leader") - Number(left.role === "leader") || left.name.localeCompare(right.name, "ru") || left.key.localeCompare(right.key),
    );
    tiles.push({
      key: tileKey(me.id, false),
      userId: me.id,
      name: me.name,
      role: this.role,
      self: true,
      screen: false,
      video: this.camera === "off" ? null : this.ownVideo(),
      micOn: this.micOn,
      speaking: false,
      link: this.ownLink,
      sentSize: 0,
    });
    return tiles;
  }

  // ───────────────────────────── what the media reports ─────────────────────────────

  /** Somebody came, left, turned something on or off, or speaks. */
  protected peopleChanged(): void {
    this.followSpeaker();
    this.emit();
  }

  private followSpeaker = (): void => {
    clearTimeout(this.speakerTimer);
    const loudest = this.room?.people().find((person) => person.speaking)?.id ?? null;
    const now = Date.now();
    this.speaker = nextSpeaker(this.speaker, loudest, now);
    // The previous one is held for a moment; nobody may report anything when it is over.
    if (loudest && this.speaker.id !== loudest) {
      this.speakerTimer = setTimeout(() => {
        this.followSpeaker();
        this.emit();
      }, this.speaker.since + SPEAKER_HOLD_MS - now);
    }
  };

  protected ownLinkChanged(link: CallLink): void {
    if (!this.room) return;
    this.ownLink = link;
    this.emit();
  }

  /** The own microphone went off without the viewer: a leader did it, or the system took the device. */
  protected micSilenced(by: "leader" | "system"): void {
    if (!this.prefs.mic || !this.micOn) return;
    this.micOn = false;
    if (by === "leader") {
      this.prefs = { ...this.prefs, mic: false };
      this.setNotice("mutedByLeader");
    } else this.micProblem = "busy";
    this.publish();
    this.emit();
  }

  /** The room let the viewer go. A report of a room that has been left already means nothing. */
  protected roomEnded(room: CallRoom, reason: RoomEnd): void {
    if (this.room !== room || this.status === "ended") return;
    this.room = null;
    if (reason === "network") {
      this.brokenRoom = room;
      this.onLinkBroken();
      void this.rejoin();
      return;
    }
    room.leave();
    if (reason === "lost") this.options.report("lost", "link");
    this.finish(reason);
  }

  // ───────────────────────────── entering, dropping, leaving ─────────────────────────────

  async prepare(): Promise<void> {
    if (this.disposed) return;
    if (!this.isSupported()) {
      this.prepared = true;
      this.problem = { kind: "unsupported" };
      this.options.report("unsupported", "no media devices");
      this.emit();
      return;
    }
    await this.startDevices();
  }

  /** Turns on what was on the last time. */
  private async startDevices(): Promise<void> {
    this.prepared = true;
    if (this.prefs.mic && !this.micOn && !this.micProblem) await this.startMic();
    if (this.prefs.camera && !isHopeless(this.lastCameraFailure)) await this.startCamera(false);
  }

  async join({ takeover = false }: { takeover?: boolean } = {}): Promise<void> {
    if (this.disposed || (this.status !== "preview" && this.status !== "ended")) return;
    const attempt = (this.attempt += 1);
    this.status = "connecting";
    this.ended = null;
    this.setProblem(null);
    this.emit();
    // A call that is joined at once has no check before it, and an ended one has let the devices go.
    void (this.prepared ? this.startDevices() : this.prepare());
    try {
      await this.enter(attempt, takeover);
    } catch (error) {
      if (attempt !== this.attempt) return;
      this.status = "preview";
      this.setProblem(this.problemOf(error));
      this.emit();
    }
  }

  /** «Нет интернета» is true only while there is none. Back on, nobody enters by itself: the camera goes on by a press alone. */
  private setProblem(problem: CallProblem | null): void {
    this.problem = problem;
    this.stopWaiting?.();
    this.stopWaiting = null;
    if (problem?.kind !== "network" || !problem.offline) return;
    this.stopWaiting = this.options.connection.subscribe((online) => {
      if (!online) return;
      this.setProblem(null);
      this.emit();
    });
  }

  private async enter(attempt: number, takeover: boolean): Promise<void> {
    const pass = await this.options.issuePass(takeover);
    if (attempt !== this.attempt) return;
    let room: CallRoom;
    try {
      room = await this.connectMedia(pass);
    } catch (error) {
      throw new CallMediaError(error instanceof Error ? error.name : undefined);
    }
    if (attempt !== this.attempt) {
      room.leave();
      return;
    }
    this.room = room;
    this.brokenRoom = null;
    this.me = room.me;
    this.status = "connected";
    this.setProblem(null);
    this.ownLink = "good";
    this.publish();
    this.peopleChanged();
  }

  private problemOf(error: unknown): CallProblem {
    const offline = !this.options.connection.isOnline();
    if (error instanceof ApiError) {
      if (error.code === "lessonCallElsewhere") return { kind: "elsewhere" };
      const kind = error.code === "network" ? "network" : error.status >= 500 ? "server" : null;
      // Closed, no seats, removed: the server's own words, and nothing for the journal.
      if (!kind) return { kind: "refused", text: error.message };
      this.options.report(kind, "token");
      // The internet is there and our server is silent: no VPN has done that.
      return offline ? { kind: "network", offline } : { kind: "server" };
    }
    this.options.report("network", error instanceof Error ? error.message : "");
    return { kind: "network", offline };
  }

  private async rejoin(): Promise<void> {
    const attempt = (this.attempt += 1);
    this.status = "reconnecting";
    this.ownLink = "unknown";
    clearTimeout(this.speakerTimer);
    this.emit();
    for (let index = 0; ; index += 1) {
      const delay = rejoinDelay(index);
      if (delay === null) {
        this.options.report("lost", "rejoin");
        this.finish("lost");
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
      if (attempt !== this.attempt) return;
      try {
        await this.enter(attempt, false);
        return;
      } catch (error) {
        if (attempt !== this.attempt) return;
        const end = refusalEnd(error);
        if (end) {
          this.finish(end);
          return;
        }
      }
    }
  }

  private finish(end: CallEnd): void {
    this.attempt += 1;
    (this.room ?? this.brokenRoom)?.leave();
    this.room = this.brokenRoom = null;
    this.people = [];
    this.status = "ended";
    this.ended = end;
    this.ownLink = "unknown";
    this.speaker = { id: null, since: 0 };
    clearTimeout(this.speakerTimer);
    void this.stopCamera();
    this.stopMic();
    this.setNotice(null);
    this.emit();
  }

  leave(): void {
    if (this.disposed || this.status === "ended") return;
    this.finish("left");
  }

  async restart(options: { takeover?: boolean } = {}): Promise<void> {
    if (this.disposed) return;
    if (this.status === "ended") {
      this.status = "preview";
      this.ended = null;
      this.setProblem(null);
      this.emit();
    }
    await this.join(options);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.attempt += 1;
    this.cameraOp += 1;
    this.stopWaiting?.();
    (this.room ?? this.brokenRoom)?.leave();
    this.room = this.brokenRoom = null;
    void this.closeCamera();
    this.closeMic();
    clearTimeout(this.noticeTimer);
    clearTimeout(this.speakerTimer);
    this.listeners.clear();
    this.onDispose();
  }

  private publish(): void {
    this.room?.publish({ micOn: this.micOn, cameraOn: this.camera === "on" });
  }

  // ───────────────────────────── the devices ─────────────────────────────

  /**
   * A wish of the person, written down with what he had wished before: muted by the teacher, he would otherwise begin every later lesson silent,
   * because he had pressed the camera afterwards.
   */
  private setPrefs(patch: Partial<CallPrefs>): void {
    this.prefs = { ...this.prefs, ...patch };
    this.saved = { ...this.saved, ...patch };
    this.options.savePrefs(this.saved);
  }

  /** Nobody needs a device any more: the call is over. */
  private gone(): boolean {
    return this.disposed || this.status === "ended";
  }

  /** `pressed` — by a button: the permission may be asked for again. */
  private async startCamera(pressed: boolean): Promise<void> {
    if (this.camera !== "off" || this.loans > 0 || !this.foreground || this.gone()) return;
    const ask = pressed || !this.cameraAsked;
    this.cameraAsked = true;
    const op = (this.cameraOp += 1);
    this.camera = "starting";
    this.cameraBusy = true;
    this.cameraProblem = this.lastCameraFailure = null;
    this.permissionBlocked = false;
    this.emit();
    try {
      await this.openCamera(this.prefs.facing, { ask, isCurrent: () => op === this.cameraOp });
      if (op !== this.cameraOp) return;
      this.camera = "on";
      this.cameraBusy = false;
      this.publish();
      this.emit();
    } catch (error) {
      if (op === this.cameraOp) this.cameraFailed(error);
    }
  }

  private cameraFailed(error: unknown): void {
    this.cameraProblem = this.lastCameraFailure = this.reportDevice("camera", error);
    this.permissionBlocked = error instanceof CallDeviceError && error.blocked;
    void this.stopCamera();
  }

  /** Resolves when the camera is free. */
  private stopCamera(): Promise<void> {
    if (this.camera !== "off") {
      this.cameraOp += 1;
      this.camera = "off";
      this.cameraBusy = false;
      this.cameraClosed = this.closeCamera();
      this.publish();
      this.emit();
    }
    return this.cameraClosed;
  }

  /** Back from the background, or a borrower has returned the camera. A refusal is not asked about again. */
  private resumeCamera(): void {
    if (this.prepared && this.prefs.camera && !isHopeless(this.lastCameraFailure)) void this.startCamera(false);
  }

  async setCamera(on: boolean): Promise<void> {
    if (this.disposed) return;
    this.setPrefs({ camera: on });
    if (on) await this.startCamera(true);
    else {
      this.cameraProblem = null;
      await this.stopCamera();
      this.emit();
    }
  }

  async retryCamera(): Promise<void> {
    await this.setCamera(true);
  }

  async flipCamera(): Promise<void> {
    if (!this.options.features.canFlip || this.cameraBusy || this.gone()) return;
    this.setNotice(null);
    const previous = this.prefs.facing;
    const facing = previous === "user" ? "environment" : "user";
    if (this.camera !== "on") {
      // The camera was off: turning it over is a request to show the other side.
      this.setPrefs({ camera: true, facing });
      await this.startCamera(true);
      return;
    }
    const op = (this.cameraOp += 1);
    const isCurrent = () => op === this.cameraOp;
    this.cameraBusy = true;
    this.prefs = { ...this.prefs, facing };
    this.emit();
    try {
      await this.turnCamera(facing);
    } catch (error) {
      // Switched off meanwhile: the wish stays, the camera opens on that side the next time.
      if (isCurrent()) {
        this.prefs = { ...this.prefs, facing: previous };
        this.reportDevice("camera", error);
        this.setNotice("flipFailed");
        try {
          await this.turnCamera(previous);
        } catch (failure) {
          if (isCurrent()) this.cameraFailed(failure);
        }
      }
    }
    if (isCurrent()) this.cameraBusy = false;
    if (this.disposed) return;
    this.setPrefs({ facing: this.prefs.facing });
    this.emit();
  }

  async setMic(on: boolean): Promise<void> {
    if (this.disposed) return;
    this.setPrefs({ mic: on });
    if (on) await this.startMic();
    else {
      this.micProblem = null;
      this.stopMic();
    }
  }

  async retryMic(): Promise<void> {
    await this.setMic(true);
  }

  private async startMic(): Promise<void> {
    if (this.gone()) return;
    this.micProblem = null;
    try {
      await this.openMic();
      if (this.gone() || !this.prefs.mic) {
        this.closeMic();
        return;
      }
      this.micOn = true;
    } catch (error) {
      if (this.gone()) return;
      this.micOn = false;
      this.micProblem = this.reportDevice("mic", error);
    }
    this.publish();
    this.emit();
  }

  private stopMic(): void {
    if (this.micOn) this.closeMic();
    this.micOn = false;
    this.publish();
    this.emit();
  }

  dismissDeviceProblems(): void {
    this.cameraProblem = null;
    this.micProblem = null;
    this.emit();
  }

  async suspendCamera(): Promise<() => void> {
    this.loans += 1;
    await this.stopCamera();
    let returned = false;
    return () => {
      if (returned) return;
      returned = true;
      this.loans -= 1;
      if (this.loans === 0) this.resumeCamera();
    };
  }

  setForeground(foreground: boolean): void {
    if (foreground === this.foreground || this.disposed) return;
    this.foreground = foreground;
    if (foreground) this.resumeCamera();
    else void this.stopCamera();
  }

  private reportDevice(device: "camera" | "mic", error: unknown): MediaErrorKind {
    const kind = error instanceof CallDeviceError ? error.kind : "other";
    const reason: LessonCallFailure =
      kind === "denied" ? `${device}_denied` : kind === "busy" ? "device_busy" : kind === "missing" ? "device_missing" : kind;
    this.options.report(reason, `${device} ${DEVICE_ERROR_CODES[kind]}`);
    return kind;
  }

  // ───────────────────────────── how it is shown ─────────────────────────────

  /** One short message over the video. */
  protected setNotice(kind: CallNotice | null): void {
    clearTimeout(this.noticeTimer);
    this.notice = kind ? { kind, at: Date.now() } : null;
    if (kind) this.noticeTimer = setTimeout(() => this.setNotice(null), CALL_NOTICE_MS);
    this.emit();
  }

  setPinned(key: string | null): void {
    this.pinnedKey = key;
    this.emit();
  }

  setGrid(grid: boolean): void {
    this.grid = grid;
    if (grid) this.pinnedKey = null;
    this.emit();
  }

  rotate(key: string): void {
    this.rotation = { ...this.rotation, [key]: (((this.rotation[key] ?? 0) + 90) % 360) as 0 | 90 | 180 | 270 };
    this.emit();
  }

  setQuality(owner: object, plan: ReadonlyMap<string, CallQuality>): void {
    this.plans.set(owner, plan);
    this.applyPlan();
  }

  clearQuality(owner: object): void {
    this.plans.delete(owner);
    this.applyPlan();
  }

  private applyPlan(): void {
    const plan = [...this.plans.values()].at(-1);
    // Between two places (from the page to the window) the sizes stay as they were.
    if (plan && !this.disposed) this.onQuality(plan);
  }

  micLevel(): { read(): number; stop(): void } | null {
    return null;
  }

  pickAudioRoute(): void {}
}

/** Without a permission or without the device there is nothing to turn on by itself. */
function isHopeless(failure: MediaErrorKind | null): boolean {
  return failure === "denied" || failure === "missing" || failure === "unsupported";
}

/** How a refusal ends the attempts to come back; null — the link or the server, and the next attempt may work. */
function refusalEnd(error: unknown): CallEnd | null {
  if (!(error instanceof ApiError) || error.code === "network" || error.status >= 500) return null;
  switch (error.code) {
    case "lessonCallElsewhere":
      return "moved";
    case "lessonCallClosed":
      return "finished";
    case "lessonCallRemoved":
      return "removed";
    default:
      return "denied";
  }
}

/** The tiles that have not changed keep their reference: a video is not drawn again because somebody else has spoken. */
function keepSame(previous: readonly CallTile[], next: CallTile[]): readonly CallTile[] {
  const known = new Map(previous.map((tile) => [tile.key, tile]));
  const tiles = next.map((tile) => {
    const old = known.get(tile.key);
    return old && (Object.keys(tile) as (keyof CallTile)[]).every((key) => old[key] === tile[key]) ? old : tile;
  });
  return tiles.length === previous.length && tiles.every((tile, index) => tile === previous[index]) ? previous : tiles;
}
