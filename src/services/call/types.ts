/**
 * The seam between a lesson call and its screens (docs/spec/95-sync-lesson-call.md §3.4.2). The screens draw a
 * `CallSnapshot` and call `CallEngine`; what stands behind it — the demo engine today, LiveKit together with the
 * server — is chosen in one line of the composition root (`src/providers/services.ts`, `createCallEngine`).
 *
 * Nothing here knows about React Native: a video is a component the engine gives and a screen puts into a box.
 */
import type { ComponentType } from "react";

import type { LessonCallRole } from "@/domain/lesson-call";
import type { CallLink, CallQuality, MediaErrorKind, VideoView } from "@/domain/lesson-call-view";

export type CallStatus = "preview" | "connecting" | "connected" | "reconnecting" | "ended";

export type CallEnd = "left" | "moved" | "removed" | "finished" | "lost" | "denied";

export type CallProblem =
  | { kind: "unsupported" | "server" | "elsewhere" }
  /**
   * The media did not connect, or — `offline` — the phone itself has no internet: advice about a VPN is no help then, and the
   * engine drops the problem by itself once the connection is back.
   */
  | { kind: "network"; offline: boolean }
  /** The server's own words: closed, no seats, removed. */
  | { kind: "refused"; text: string };

export type CallNotice = "mutedByLeader" | "screenStopped" | "screenLost" | "flipFailed" | "screenFailed";

/** What a video tile shows. The engine gives the component; the screen gives it a box and never crops it. */
export type CallVideoProps = {
  quality: CallQuality;
  /** Short side of the picture that really arrived, px (weak-link detection). */
  onSize?: (shortSidePx: number) => void;
  /** The camera is on but no new picture has come for 4 s. */
  onFrozen?: (frozen: boolean) => void;
};

export type CallVideo = {
  /** Same id = same source: a view with the same id is never remounted by the screens. */
  id: string;
  /** width / height of the picture as sent, before the viewer's rotation. */
  aspect: number;
  /** Fills its parent. Mirroring (own front camera only) is the view's own business. */
  View: ComponentType<CallVideoProps>;
};

export type CallTile = {
  /** `tileKey(userId, screen)` of `@/domain/lesson-call-view`. */
  key: string;
  userId: string;
  /** "" for the viewer before joining. */
  name: string;
  role: LessonCallRole;
  self: boolean;
  /** A shared screen; the same person has a camera tile next to it. */
  screen: boolean;
  /** Null = the camera is off: the avatar with initials. */
  video: CallVideo | null;
  micOn: boolean;
  speaking: boolean;
  link: CallLink;
  /** Short side the participant's camera shoots, px; 0 = unknown. */
  sentSize: number;
};

export type CallSnapshot = {
  status: CallStatus;
  ended: CallEnd | null;
  problem: CallProblem | null;
  cameraProblem: MediaErrorKind | null;
  micProblem: MediaErrorKind | null;
  /** [MOBILE] The OS will not ask again: offer the settings. */
  permissionBlocked: boolean;
  /** Disappears after 7 s. */
  notice: { kind: CallNotice; at: number } | null;
  /** Others by role (leaders first), then name; the viewer last. Before joining: one own tile. */
  tiles: readonly CallTile[];
  speakerId: string | null;
  ownLink: CallLink;
  micOn: boolean;
  cameraOn: boolean;
  /** The camera is being opened or turned over: its buttons show a spinner. */
  cameraBusy: boolean;
  facing: "user" | "environment";
  /** Two cameras (every phone; false on the web build). */
  canFlip: boolean;
  pinnedKey: string | null;
  /** Resolved: pinned → false; the viewer's choice; else a leader's grid unless someone shares a screen. */
  grid: boolean;
  /** By tile key. */
  rotation: Readonly<Record<string, 0 | 90 | 180 | 270>>;
  /** What this engine can do; a false one hides its control. */
  can: { shareScreen: false; pickAudioRoute: boolean };
  /** [MOBILE] The other participants are simulated and there is no sound: the check before the call says so. */
  demo: boolean;
};

export interface CallEngine {
  readonly lessonId: string;
  /** Zoom and shift of the large video in shares of its box; outlive every change of place (the site's `views`). */
  readonly views: Map<string, VideoView>;
  /** Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Same reference until something changes (`useSyncExternalStore`). Changes of one microtask are one emit. */
  getSnapshot(): CallSnapshot;

  /**
   * Before joining: turns on what was on the last time (the site's `startDevices`), for a pupil at first nothing. Asks for the permission once,
   * and only when the camera is to be on.
   */
  prepare(): Promise<void>;
  /** From `preview` / `ended`; no-op while connecting or live. Never rejects: a failure is `problem`. */
  join(options?: { takeover?: boolean }): Promise<void>;
  /** After «moved» / «lost»: back to `preview` and `join`. */
  restart(options?: { takeover?: boolean }): Promise<void>;
  leave(): void;
  /** Frees everything; the engine is dead afterwards. Idempotent. */
  dispose(): void;

  setMic(on: boolean): Promise<void>;
  /** «Повторить» after a microphone problem. */
  retryMic(): Promise<void>;
  setCamera(on: boolean): Promise<void>;
  retryCamera(): Promise<void>;
  /** Front ↔ back; with the camera off it turns the other side on. A failure keeps the old side + notice `flipFailed`. */
  flipCamera(): Promise<void>;
  /** «Скрыть»: the user stays without the device. */
  dismissDeviceProblems(): void;
  /**
   * Hands the camera over (a solution photo). Resolves when it is free, with the release function; nested calls are
   * counted, the camera returns after the last release and only if it was on by the user's wish.
   */
  suspendCamera(): Promise<() => void>;
  /** The app went to the background / came back (and is not behind the lock cover). Repeated values are ignored. */
  setForeground(foreground: boolean): void;

  /** Null unpins: the previous view (grid or speaker) returns. */
  setPinned(key: string | null): void;
  /** True also unpins. */
  setGrid(grid: boolean): void;
  /** +90°. */
  rotate(key: string): void;
  /** What quality each remote tile needs; the last opened place wins; a missing key = "off". */
  setQuality(owner: object, plan: ReadonlyMap<string, CallQuality>): void;
  clearQuality(owner: object): void;

  /** Level of the own microphone, 0…1; null = this engine does not measure it, and no meter is drawn. */
  micLevel(): { read(): number; stop(): void } | null;
  /** The system's audio route picker; only when `can.pickAudioRoute`. */
  pickAudioRoute(): void;
}

/** The factory of the composition root (`AppRuntime.createCallEngine`). `userId` — whose devices: what was on the last time is his own; null — nobody is known. */
export type CreateCallEngine = (input: { lessonId: string; role: LessonCallRole; userId: string | null }) => CallEngine;
