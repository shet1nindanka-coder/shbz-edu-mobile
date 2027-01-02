// [MOBILE] The port between the demo engine of the lesson call and the mock backend (docs/spec/95-sync-lesson-call.md
// §3.5.7). Types only, and in the domain on purpose: the mock (`src/mock/rules/lesson-call-script.ts`) must not import
// the device layer, and the engine (`src/services/call`) must not import the mock. The composition root hands one to the
// other. Goes away together with the demo engine when LiveKit arrives (§3.14 there).
import type { LessonCallRole } from "./lesson-call";
import type { CallLink, MediaErrorKind } from "./lesson-call-view";

/** What a scripted person shows — never a person: a drawn blackboard, a shared screen, the notebooks of the fixtures. */
export type DemoCallVideoKey = "room" | "screen" | `photo${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;

export type DemoCallVideo = {
  key: DemoCallVideoKey;
  /** Arrives lying on its side: the viewer turns it. */
  sideways?: boolean;
};

export type DemoCallPerson = {
  id: string;
  /** For a student the short form of every other student, «Артём К.»; the leaders' names are whole (102, call-names). */
  name: string;
  role: LessonCallRole;
  micOn: boolean;
  /** Never true while `micOn` is false. */
  speaking: boolean;
  link: CallLink;
  /** Null: the camera is off, the tile shows the avatar. */
  camera: DemoCallVideo | null;
  screen: DemoCallVideo | null;
  /** The picture stopped (the link is there, no frames). */
  frozen: boolean;
};

export type DemoCallEvent =
  /** `people()` has changed. */
  | { type: "people" }
  /** The viewer's own link. */
  | { type: "own"; link: CallLink }
  | { type: "mutedByLeader" }
  /** Armed on «Демо-данные»: the next flip of the own camera fails. */
  | { type: "flipFails" }
  /** `network` — the link broke, entering again may work; `lost` — it broke for good (only the demo can know that). */
  | { type: "disconnected"; reason: "moved" | "removed" | "finished" | "network" | "lost" };

export interface DemoCallConnection {
  /** The viewer as the room knows him (a real room answers it with his identity). */
  readonly me: { id: string; name: string };
  /** Everyone in the room without the viewer. */
  people(): readonly DemoCallPerson[];
  /** What the viewer sends now; the room (the counter of the call, moderation) sees it. */
  update(me: { micOn: boolean; cameraOn: boolean }): void;
  /** Returns the unsubscribe function. */
  subscribe(listener: (event: DemoCallEvent) => void): () => void;
  disconnect(): void;
}

export interface DemoCallBackend {
  /** Rejects with `ApiError network` while the link is down (offline, or a drop armed on «Демо-данные»). */
  connect(lessonId: string, pass: { url: string; token: string }): Promise<DemoCallConnection>;
  /** Device problems armed on «Демо-данные»; null = the real camera decides. */
  deviceOverride(): { camera: MediaErrorKind | null; mic: MediaErrorKind | null };
}
