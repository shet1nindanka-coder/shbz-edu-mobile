/**
 * The own camera of the demo engine (docs/spec/95-sync-lesson-call.md §3.4.4). `expo-camera` opens the camera when its
 * VIEW mounts and lets it go when the view unmounts, not on a command; the engine speaks in commands. This store stands
 * between them: `open()` makes the view appear (`OwnCameraView`) and waits for its first picture, `close()` makes it
 * disappear and waits until it is gone.
 *
 * Pure: the view is a listener (`tests/call-engine.test.ts` plays it).
 */
import type { MediaErrorKind } from "@/domain/lesson-call-view";

import { CallDeviceError } from "../base-engine";
import type { CallPrefs } from "../call-storage";

/** No picture for this long after the view has appeared: somebody else holds the camera. */
export const CAMERA_START_TIMEOUT_MS = 8_000;
/** A view that does not say that it has gone (a crashed screen) must not hold a solution photo up. */
const CAMERA_STOP_TIMEOUT_MS = 1_000;

export type OwnCameraState = {
  /** The view must be mounted. */
  active: boolean;
  /** A new number is a new view: a camera that was closed and opened again starts anew. */
  session: number;
  facing: CallPrefs["facing"];
};

type Waiting = { resolve(): void; reject(error: Error): void };

export class OwnCamera {
  private state: OwnCameraState = { active: false, session: 0, facing: "user" };
  private readonly listeners = new Set<() => void>();
  private waiting: Waiting | null = null;
  private timeout: ReturnType<typeof setTimeout> | undefined;
  private views = 0;
  private readonly releases = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = (): OwnCameraState => this.state;

  private set(patch: Partial<OwnCameraState>): void {
    this.state = { ...this.state, ...patch };
    [...this.listeners].forEach((listener) => listener());
  }

  open(facing: CallPrefs["facing"]): Promise<void> {
    const started = this.firstPicture();
    this.set({ active: true, facing, session: this.state.session + 1 });
    return started;
  }

  /** The same view shows the other side. */
  turn(facing: CallPrefs["facing"]): Promise<void> {
    if (!this.state.active || this.state.facing === facing) return Promise.resolve();
    const started = this.firstPicture();
    this.set({ facing });
    return started;
  }

  /** Resolves when the view has gone; nobody waits for the camera any more. */
  close(): Promise<void> {
    this.settle(new CallDeviceError("other"));
    if (this.state.active) this.set({ active: false });
    if (this.views === 0) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.releases.delete(done);
        resolve();
      };
      const timer = setTimeout(done, CAMERA_STOP_TIMEOUT_MS);
      this.releases.add(done);
    });
  }

  private firstPicture(): Promise<void> {
    this.settle(new CallDeviceError("other"));
    const started = new Promise<void>((resolve, reject) => {
      this.waiting = { resolve, reject };
    });
    if (this.views > 0) this.limitWaiting();
    return started;
  }

  /** Counted from the view: a page that is still being built is not a busy camera. */
  private limitWaiting(): void {
    clearTimeout(this.timeout);
    this.timeout = setTimeout(() => this.failed("busy"), CAMERA_START_TIMEOUT_MS);
  }

  private settle(error: Error | null): void {
    const waiting = this.waiting;
    this.waiting = null;
    clearTimeout(this.timeout);
    if (error) waiting?.reject(error);
    else waiting?.resolve();
  }

  // ── what the view says

  ready = (): void => this.settle(null);

  /**
   * Counts only while a picture is waited for: on an iPhone the camera also reports «session was reset», which it
   * repairs by itself.
   */
  failed = (kind: MediaErrorKind): void => this.settle(new CallDeviceError(kind));

  /** The view is there; returns what to call when it has gone. */
  mounted = (): (() => void) => {
    this.views += 1;
    if (this.waiting) this.limitWaiting();
    return () => {
      this.views -= 1;
      if (this.views === 0) [...this.releases].forEach((release) => release());
    };
  };
}
