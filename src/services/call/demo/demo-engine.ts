/**
 * The demo engine of a lesson call (docs/spec/95-sync-lesson-call.md §3.4.4; owner 23.12.2026, «экраны сейчас, связь
 * потом»): the own camera is real, the other participants are scripted by the mock (`DemoCallBackend`), and there is no
 * sound. The microphone is a state only — no permission is asked, nothing is recorded, and no level is made up.
 *
 * Goes away when LiveKit arrives together with the server; `base-engine.ts` and every screen stay (§3.14 there).
 *
 * Pure: the views and the permission come from outside (`./index.ts`), so the whole engine is tested without a phone.
 */
import type { LessonCallPass } from "@/api/types";
import type { DemoCallBackend, DemoCallPerson, DemoCallVideo } from "@/domain/lesson-call-demo";

import { BaseCallEngine, CallDeviceError, type BaseCallEngineOptions, type CallPerson, type CallRoom } from "../base-engine";
import type { CallPrefs } from "../call-storage";
import type { CallVideo } from "../types";
import { OwnCamera } from "./own-camera";
import { POSTER_HIGH_SIDE, PosterSource, posterAspect } from "./poster-source";

/** The phone's camera as the engine needs it before the view opens it. */
export interface CameraPort {
  /** The device and the browser can show a camera at all. */
  isSupported(): boolean;
  hasCamera(): Promise<boolean>;
  /** `ask: false` — answers what is known without a system question. `blocked`: the OS will not ask again. */
  ensurePermission(options: { ask: boolean }): Promise<"granted" | "denied" | "blocked">;
  /** The OS asks once in its life (an iPhone): a refusal is changed in the settings only. */
  readonly asksOnce: boolean;
  /** width / height of the own picture: a camera's 4:3, upright while the window is taller than wide. */
  aspect(): number;
  /** Returns the unsubscribe function. */
  onAspectChange(listener: () => void): () => void;
}

export type DemoCallViews = {
  own(camera: OwnCamera): CallVideo["View"];
  poster(source: PosterSource): CallVideo["View"];
};

export type DemoCallEngineOptions = Omit<BaseCallEngineOptions, "features"> & {
  backend: DemoCallBackend;
  camera: CameraPort;
  views: DemoCallViews;
  /** Two cameras: every phone, not the web build. */
  canFlip: boolean;
};

type Poster = { source: PosterSource; key: DemoCallVideo["key"]; sideways: boolean; video: CallVideo };

export class DemoCallEngine extends BaseCallEngine {
  private readonly backend: DemoCallBackend;
  private readonly port: CameraPort;
  private readonly pictures: DemoCallViews;
  private readonly own = new OwnCamera();
  private ownPicture: CallVideo;
  private readonly unwatchAspect: () => void;
  /** One per person and kind: the same id is the same view for the screens. */
  private readonly posters = new Map<string, Poster>();
  /** «Демо-данные»: the next flip fails. */
  private flipFails = false;

  constructor({ backend, camera, views, canFlip, ...options }: DemoCallEngineOptions) {
    super({ ...options, features: { can: { shareScreen: false, pickAudioRoute: false }, canFlip, demo: true } });
    this.backend = backend;
    this.port = camera;
    this.pictures = views;
    this.ownPicture = { id: "own", aspect: camera.aspect(), View: views.own(this.own) };
    this.unwatchAspect = camera.onAspectChange(() => {
      this.ownPicture = { ...this.ownPicture, aspect: camera.aspect() };
      this.emit();
    });
  }

  // ───────────────────────────── the own camera ─────────────────────────────

  protected isSupported(): boolean {
    return this.port.isSupported();
  }

  protected ownVideo(): CallVideo | null {
    return this.own.getState().active ? this.ownPicture : null;
  }

  protected async openCamera(facing: CallPrefs["facing"], { ask, isCurrent }: { ask: boolean; isCurrent: () => boolean }): Promise<void> {
    const armed = this.backend.deviceOverride().camera;
    if (armed) throw new CallDeviceError(armed, armed === "denied" && this.port.asksOnce);
    // First the camera, then the question: a browser answers «denied» also when there is nothing to allow.
    if (!(await this.port.hasCamera())) throw new CallDeviceError("missing");
    const permission = await this.port.ensurePermission({ ask });
    if (permission !== "granted") throw new CallDeviceError("denied", permission === "blocked");
    if (!isCurrent()) return;
    const started = this.own.open(facing);
    this.emit();
    await started;
  }

  protected async turnCamera(facing: CallPrefs["facing"]): Promise<void> {
    if (this.flipFails) {
      this.flipFails = false;
      throw new CallDeviceError("other");
    }
    await this.own.turn(facing);
  }

  protected closeCamera(): Promise<void> {
    return this.own.close();
  }

  // ───────────────────────────── the microphone: a state only ─────────────────────────────

  protected async openMic(): Promise<void> {
    const armed = this.backend.deviceOverride().mic;
    if (armed) throw new CallDeviceError(armed, armed === "denied" && this.port.asksOnce);
  }

  protected closeMic(): void {}

  // ───────────────────────────── the room ─────────────────────────────

  protected async connectMedia(pass: LessonCallPass): Promise<CallRoom> {
    const connection = await this.backend.connect(this.lessonId, pass);
    const room: CallRoom = {
      me: connection.me,
      people: () => connection.people().map(this.personOf),
      publish: (own) => connection.update(own),
      leave: () => {
        unsubscribe();
        connection.disconnect();
      },
    };
    const unsubscribe = connection.subscribe((event) => {
      switch (event.type) {
        case "people":
          this.peopleChanged();
          break;
        case "own":
          this.ownLinkChanged(event.link);
          break;
        case "mutedByLeader":
          this.micSilenced("leader");
          break;
        case "flipFails":
          this.flipFails = true;
          break;
        case "disconnected":
          this.roomEnded(room, event.reason);
          break;
      }
    });
    return room;
  }

  private personOf = (person: DemoCallPerson): CallPerson => {
    const { id, name, role, micOn, speaking, link } = person;
    return { id, name, role, micOn, speaking, link, camera: this.posterOf(person, "camera"), screen: this.posterOf(person, "screen"), sentSize: POSTER_HIGH_SIDE };
  };

  private posterOf(person: DemoCallPerson, kind: "camera" | "screen"): CallVideo | null {
    const video = person[kind];
    if (!video) return null;
    const id = `${person.id}:${kind}`;
    const state = { weak: person.link !== "good", frozen: person.frozen };
    let poster = this.posters.get(id);
    if (!poster || poster.key !== video.key || poster.sideways !== Boolean(video.sideways)) {
      const source = new PosterSource(id, { video, ...state });
      poster = {
        source,
        key: video.key,
        sideways: Boolean(video.sideways),
        video: { id: `${id}:${video.key}`, aspect: posterAspect(video), View: this.pictures.poster(source) },
      };
      this.posters.set(id, poster);
    } else poster.source.update(state);
    return poster.video;
  }

  /** No link, no pictures: the last ones stand still until the call is back. */
  protected onLinkBroken(): void {
    for (const { source } of this.posters.values()) source.update({ frozen: true });
  }

  protected onDispose(): void {
    this.unwatchAspect();
    this.posters.clear();
  }
}
