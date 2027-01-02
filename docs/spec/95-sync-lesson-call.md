# 95 — Sync with the site: lesson video call (site changes 2026-12-21 … 2026-12-23)

> CORRECTION (96 R2): the row next to «Доска» is the hook `useLessonHeaderActions` of `src/components/lesson-call-button/`, used by both screens (§3.10.1).
>
> CORRECTION (96 R4): `LessonCallProvider` is mounted in `src/app/_layout.tsx` around `RootNavigator`, not in `app-providers.tsx`; `useDockFrame` lives in `src/navigation/dock-frame.ts`, not in `dock.tsx` (§3.8.3, §5).
>
> CORRECTION (96 R5): the lesson board has one clock, 15 s, not 30 (C3).
>
> CORRECTION (96 R10): a co-leader who leads another running lesson is not in the demo room: `les_live` has Анна, Артём, Полина, Кирилл (§3.11).

> CORRECTION (test people, round 3): from the start of the lesson on only those who are in the class are in the demo room (§3.5.7); the check before the call and the floating window as the notes in §3.9.1 and §3.9.3 say
>
> CORRECTION (102 · 3.8), owner 02.01.2027: a pupil begins with camera and microphone off, what each person had last is remembered for him and not for the device (§3.4.1, §3.4.3, §3.9.1); one to one he reads «Тебя не слышно · Включить» until his microphone has been on once.
>
> CORRECTION (102 · call-names): in the page and in the room a pupil gets the other pupils by their short names, «Артём К.» (`ctx.q.shortNameIn`); the staff get whole ones.
>
> CORRECTION (96 R28): a card is never pushed over the `notifications` / `number-search` sheets: `navigateTo` closes them first (C8).

Baseline of the mobile specs: site commit **af41b25** (2026-12-21). Site now: **437cbe8** (2026-12-23). This file
covers one new feature the app does not have at all: **the video call of a lesson («Видеозвонок занятия»)**. Deltas
are stated against the current `src/api/client.ts` (11 members, 125 methods), `src/navigation/**`, `src/mock/**`
(`FIXTURES_REVISION` 7) and the screens as they are today. Precedence as for the `93-*` files: this file overrides
`94`, `93-*`, `92`, `00`, `90-*`, `91-*` on the points it names; the reconciled contract of this sync (`96`) wins over
it.

Markers: **[CODE]** — fact read from the site's code (path from the site repo root, commit that introduced or last
changed it); **[DECISION]** — a choice, with who made it (the owner, dated where the site's `CLAUDE.md` or
`docs/video-calls-tz.md` dates it, or *here*, i.e. by this sync, for the owner to review); **[MOBILE]** — exists only
in the app / the mock.

Owner decisions that frame this file:

- **[DECISION] owner 21–22.12.2026** (site `CLAUDE.md` «Видеозвонок занятия», `docs/video-calls-tz.md`, c18df66):
  every lesson with a time has its own call; nobody creates it; up to 12 people with the teacher; no recording; the
  student's phone over a notebook is the main case, so the large video must be readable; whoever is pinned is large;
  when the link fails the user gets clear advice and no substitute link.
- **[DECISION] owner 22.12.2026** (6b9f360): there is **no «Видеозвонок» card**. The entry is a button next to
  «Доска». Frequent controls are in the row, rare ones in «⋯». Do not bring the card back.
- **[DECISION] owner 23.12.2026** (this app, asked and answered): **«Экраны сейчас, связь потом»**. The app gets the
  whole call as on the site; the user's **own camera is real** (`expo-camera`, the one new dependency), the other
  participants are **demo**. LiveKit needs native WebRTC, does not run in Expo Go, and is connected later together
  with the server.
- **[DECISION] owner** (this app, earlier): data stays mock; the design is «Стекло над листом»; a phone stays upright,
  a tablet turns both ways; the owner's phone is an iPhone with iOS 26.

Site sources read: `docs/video-calls-tz.md`; `CLAUDE.md` («Видеозвонок занятия»); `lib/lesson-call.ts`,
`lesson-call-view.ts`, `lesson-call-api.ts`, `lesson-call-link.ts`, `lesson-call-server.ts`, `lesson-call-job.ts`,
`lesson-presence.ts`, `site-settings.ts`, `server-monitor-data.ts`, `server-health-job.ts`;
`app/api/lesson-calls/[lessonId]/{,token/,moderate/,report/}route.ts`; `app/call/[lessonId]/page.tsx`;
`components/lesson-call/*`; `components/camera-capture-dialog.tsx`, `teacher-lesson-board.tsx`,
`lesson-live-panel.tsx`, `developer-panel.tsx`, `developer-server-monitor.tsx`;
`app/(dashboard)/{student/lesson,teacher/lessons/[lessonId],teacher/panel}/page.tsx`;
`lib/i18n/dictionaries/{call,api-common,records,planner}.ts`; tests `lesson-call.test.ts`, `lesson-call-view.test.ts`,
`lesson-presence.test.ts`, `site-settings.test.ts`; commits c18df66 … 7c4b100, 6b9f360, a8e943b, 16446ad.
`expo-camera` was read from its published package (58.0.15: types, iOS / Android / web sources); it is **not installed
yet**.

**Naming [DECISION] here.** The app already has `api.calls` and `src/screens/calls` = **parent calls**. Everything
here is `lessonCall(s)`: member `lessonCalls`, ScreenId `lessonCall.main`, screens `src/screens/lesson-call`, texts
`m.lessonCall` (`src/i18n/mobile/lesson-call.ts`), engine `src/services/call/**`, error codes `lessonCall*`. The site
dictionary is `dict.call`.

---

## 1. Removed

Nothing is removed from the app: it had no call. What the site built and dropped, or never had, must not appear here:

| # | What | Status | Mobile |
|---|---|---|---|
| LC-R1 | A «Видеозвонок» card on the lesson page | dropped 6b9f360 — **[DECISION] owner 22.12.2026** | the button next to «Доска» only (C1, C2) |
| LC-R2 | A third, middle video size | dropped 1121e36 / 3597f1d (measured 22.12.2026) | `CallQuality` is `off / low / high` |
| LC-R3 | Recording, chat, raised hand, background blur, joining without an account | never built (TZ §3) | none |
| LC-R4 | A call button in the schedule or in «Следующее занятие» | never built (TZ §2 «Ссылка») | none |

No dictionary key used by mobile code is removed or renamed by this area: `dict.call`, `dict.apiCommon.lessonCall` and
the `lesson.call_*` keys are new (§3.6).

---

## 2. Changed

**C1 — the student's «Занятие» tab (`student.lesson`).** [CODE] `app/(dashboard)/student/lesson/page.tsx` (6b9f360):
with an active lesson the header holds a pair of buttons, «Доска» and «Видеозвонок». Without an active lesson there is
no call button. Now: `ShellAppBar aside` = one «Доска» `Button` (`size="sm"`). New: `aside` = the row of §3.10.1.

**C2 — the lesson board (`planner.lessonBoard`, T · D).** [CODE] `components/teacher-lesson-board.tsx` (6b9f360): the
row is «Доска», «Видеозвонок», one action of the moment, «⋯». Now: `DetailAppBar aside` = «Доска» (`fullWidth` on a
phone; plus «Завершить занятие» on a tablet). New: «Видеозвонок» right after «Доска» (§3.10.1). The action of the
moment and the row itself (`LessonBoardActions`) belong to `95-sync-lessons` §2.3.

**C3 — «Завершить занятие» warns about the call.** [CODE] `components/lesson-live-panel.tsx` (`hasCall`, c18df66):
when the call of the lesson is open the confirmation adds `dict.call.finishWarning`. Mobile: one more line of the
finish `Dialog` (its other lines: `95-sync-lessons` §2.4) when `lesson.call?.phase === "open"` **now** (recomputed
with `lessonCallPhase` on the board's 30 s clock).

**C4 — the DTOs of the two lesson screens carry the call.** [CODE] both pages pass `initial = getLessonCallView(…)`,
`null` when calls are not enabled for the lesson. Mobile: `ActiveLessonDto.call` and
`LessonBoardModel.call: LessonCallView | null` (§3.1). So the header has its final shape in the first frame; the
button does not pop in after a second request.

**C5 — attendance.** [CODE] a8e943b, `lib/lesson-presence.ts`: `joinedAt` and «был» are now set by **any** of three
acts of a student: opening the «Занятие» tab, opening the board, **getting a pass into the call** (a submission marks
it itself). Only while `deriveLessonStatus(lesson) === "ACTIVE"`, only when `joinedAt` is null; the attendance changes
only from `UNKNOWN`; the participant's `updatedAt` is **not** touched (it is the time of the AI-pick request). Now:
`stampPresence` in `src/mock/members/student-homework-lesson.ts` does it for the tab and for submissions, and it does
bump `updatedAt`. The shared rule is `95-sync-student` M13 (`ctx.lessons.markPresence` / `notePresence`); this area
only calls it (§3.5.6).

**C6 — closing the call.** [CODE] `closeLessonCall` is called when a lesson is finished (`…/finish/route.ts`), deleted
(`…/[lessonId]/route.ts`, and with a deleted student's own lessons, `actions/student.ts`); `syncLessonCalls` after a
reschedule; `removeUserFromCalls` after a password reset or change (`actions/student.ts`, `account.ts`, `profile.ts`,
16446ad). Mock hooks: §3.5.4.

**C7 — settings and the panel.** [CODE] `lib/site-settings.ts`, `components/developer-panel.tsx`,
`developer-server-monitor.tsx` (c18df66): two settings, a list of teachers, a tile «Видеозвонки». Mobile:
`95-sync-developer` owns the form, the tile and the members; §3.12 states only what the two areas exchange.

**C8 — the board and the file viewer stop being iOS modals.** [MOBILE] `src/app/_layout.tsx` presents
`board/[lessonId]` and `file-viewer` as `fullScreenModal`. On iOS that is a separate view controller above the root
window, so nothing drawn in the root layout can be seen over it, and the call window must float over the board.
**[DECISION] here:** both become `presentation: "card"`, `animation: "fade"`, `gestureEnabled: false`. The look and
the back behaviour stay the same (the edge swipe was already off on the board; a modal never had one). Consequences:

- `src/app/board/[lessonId].tsx` and `src/app/file-viewer.tsx` drop `<ModalRouteFrame presentation="fullScreen">` (its
  insets scope and cover slot are for a separate window; the root cover of `LockGate` now covers both);
- `src/screens/board/board-room.tsx` and the file-viewer screen read `useSafeAreaInsets()` instead of
  `useWindowInsets()` (under the offline strip the root content already starts below the status bar);
- `FileViewerModal` (an RN `Modal`) is untouched: it stays above the call window, as every sheet does;
- `native-tests` that look for the modal frame of these two routes change with them;
- the new `board/[lessonId]/pdf` route of `95-sync-whiteboard` must be a card too, for the same reason.

Rejected: `FullWindowOverlay` of react-native-screens. It would put the window above sheets, dialogs and the biometric
lock cover, i.e. show a lesson over a locked app; and it exists on iOS only.

**C9 — the camera of the solution photo is borrowed from the call.** [CODE] `components/camera-capture-dialog.tsx`
(`suspendCamera`): an iPhone cannot open the camera twice. Mobile: `pickFromCamera`
(`src/services/photos/photo-picker.ts`) borrows it for every caller at once (lesson photo, homework photo, board
photo) — §3.4.5. No screen changes.

**C10 — camera permission texts.** [MOBILE] `NSCameraUsageDescription` (app.json, `locales/ru.json`,
`locales/en.json`, the `expo-image-picker` plugin) says «…сфотографировать решение…». It must name the call too: ru
«Камера нужна, чтобы сфотографировать решение и показать тетрадь на видеозвонке занятия.», en «The camera is used to
photograph a solution and to show your notebook on the lesson's video call.»

**C11 — `SITE_HOST` moves** from `src/screens/teacher/students/site-host.ts` to `src/domain/site-host.ts` (the same
move as in `95-sync-developer`): the call link needs it.

---

## 3. Added

### 3.1 Types — `src/api/types/lesson-calls.ts` (new, re-exported from `src/api/types/index.ts`)

```ts
import type { IsoDateTime } from "./primitives";
import type { LessonCallFailure, LessonCallPhase, LessonCallRole } from "@/domain/lesson-call";
export type { LessonCallFailure, LessonCallPhase, LessonCallRole, LessonCallsMode } from "@/domain/lesson-call";

/** [CODE] lib/lesson-call-server.ts `LessonCallView`. On a lesson DTO: null = calls are not enabled for this lesson. */
export type LessonCallView = {
  role: LessonCallRole;                 // "leader" | "student"
  phase: LessonCallPhase;               // "unscheduled" | "upcoming" | "open" | "closed"
  /** Of the viewer's role: leader −30 min, student −5 min. Null only when unscheduled. */
  opensAt: IsoDateTime | null;
  closesAt: IsoDateTime | null;
};

export type LessonCallParticipant = { id: string; name: string; role: LessonCallRole };

/** `GET /lesson-calls/{lessonId}` — the call page and its 10 s poll. Resolves in every phase. */
export type LessonCallPage = LessonCallView & {
  serverNow: IsoDateTime;
  lessonId: string;
  /** Display title (94 R1). */
  title: string;
  /** False: calls are off, or this lesson's leaders are not among the selected teachers. Everything below is then empty. */
  enabled: boolean;
  /** Who is in the call; [] unless `phase === "open"`. */
  people: LessonCallParticipant[];
  /** Device tag of the caller's own connection, null when he is not in the call. */
  myDevice: string | null;
  /** Leader only: students removed from the call and not let back (12 h), oldest first; [] for a student. */
  removed: { id: string; name: string }[];
  /** Student only: a leader removed him; no pass until he is let back. */
  blocked: boolean;
};

/** Short-lived pass into the media room. The engine is the only reader. */
export type LessonCallPass = { url: string; token: string };
export type LessonCallModeration = "mute" | "stopScreen" | "remove" | "allow";
export type LessonCallFailureReport = {
  reason: LessonCallFailure;
  /** Technical name of the error, ≤ 80 chars of `[\w .:-]`; never free text. */
  detail?: string;
  /** [MOBILE] «ШБЗ Школа 1.0.0 · iOS 26.1»: the site reads the User-Agent header, an app has none worth reading. */
  client: string;
};
```

Changed: `ActiveLessonDto.call: LessonCallView | null` (`student-homework-lesson.ts`),
`LessonBoardModel.call: LessonCallView | null` (`planner.ts`), `SiteSettings` + `lessonCallsMode`,
`lessonCallTeacherIds` (§3.12), `ScreenId` + `"lessonCall.main"`, `LessonParticipant` row (mock-internal) +
`callRemovedAt: IsoDateTime | null`.

**[DECISION] here:** `enabled: false` is a value, not a `409`, on the read: the site's page reads the access object
directly and explains the state in words; its polling route answers `409 disabled` only because the poller has nothing
to draw. One read serves both (the precedent is `board.getBoard`).

### 3.2 ApiClient — new member `lessonCalls` (★, 4 methods) — `src/api/client.ts`

```ts
/** The lesson video call (site `app/api/lesson-calls/**`, `app/call/[lessonId]`). Not `calls` — those are parent calls. */
export interface LessonCallsApi {
  /**
   * ★ `GET /lesson-calls/{lessonId}` · S T D · the state of the call: role, window, who is inside; resolves in every phase and with
   * `enabled: false`. Polled every 10 s while the call is open and its button or page is on screen. Scope `api:lesson-call-state` (60 / 60 s).
   * Errors: `404 lessonNotFound` (no such lesson, kind ≠ LESSON, or the caller neither leads it, nor takes part, nor is a DEVELOPER —
   * a foreign lesson and a missing one look the same) · `429 rateLimited`.
   */
  getCall(lessonId: string, opts?: Abortable): Promise<LessonCallPage>;

  /**
   * ★ `POST /lesson-calls/{lessonId}/token` · S T D · a pass into the room, valid 90 s, for entering only. `device` =
   * `^[A-Za-z0-9_-]{4,40}$`. `takeover: true` moves the call here from the caller's other device. Marks the student present (C5).
   * Scope `api:lesson-call-token` (30 / 60 s). Called by the engine, never by a screen, and never retried by TanStack.
   * Errors: `404 lessonNotFound` · `409 lessonCallDisabled` · `409 lessonCallNotOpenYet` · `409 lessonCallUnscheduled` ·
   * `410 lessonCallClosed` · `400 invalidData` · `409 lessonCallRemoved` · `409 lessonCallElsewhere` · `409 lessonCallFull` ·
   * `503 lessonCallServerDown` · `429 rateLimited`.
   */
  issueCallToken(lessonId: string, input: { device: string; takeover?: boolean }): Promise<LessonCallPass>;

  /**
   * ★ `POST /lesson-calls/{lessonId}/moderate` · T D (leader) · acts on a STUDENT of the lesson. `remove` works even when he is not in the call
   * at this moment; `allow` lets him back. Scope `api:lesson-call-moderate` (60 / 60 s).
   * Errors: `404 lessonNotFound` · `409 lessonCallDisabled` · `403 lessonCallLeaderOnly` · phase codes as above · `400 invalidData` ·
   * `409 lessonCallNotInCall` · `503 lessonCallServerDown` · `429 rateLimited`.
   */
  moderateCall(lessonId: string, input: { userId: string; action: LessonCallModeration }): Promise<void>;

  /**
   * ★ `POST /lesson-calls/{lessonId}/report` · S T D · «could not join», for the developer's journal: at most one row per person, lesson and reason in
   * 5 min. Fire and forget: the engine ignores its failure. Scope `api:lesson-call-report` (20 / 60 s).
   * Errors: `404 lessonNotFound` · `409 lessonCallDisabled` · `429 rateLimited`.
   */
  reportCallFailure(lessonId: string, input: LessonCallFailureReport): Promise<void>;
}
// ApiClient:  /** 95 — lesson video call (4). */  lessonCalls: LessonCallsApi;
```

`API_METHOD_TABLE.lessonCalls = { getCall, issueCallToken, moderateCall, reportCallFailure }` (all `true`);
`ApiMember` += `"lessonCalls"`; this area alone makes 11 → **12 members**, 125 → **129 methods**. Query key:
`["lessonCalls", "getCall", lessonId]`. No method leaves the client. ✎ doc comments: `studentWork.getLiveLesson`
(`active.call`), `planner.getLessonBoard` (`call`), `planner.finishLesson` / `deleteLesson` / `scheduleLesson` (they
close or re-check the call), `developer.saveSettings` (two keys), `developer.getServerMonitor` (`video`).

Media does not go through `ApiClient`: it is the engine's business (§3.4).

### 3.3 Error codes

Added to `EndpointErrorCode` (`src/api/types/shared.ts`). Prefix **[DECISION] here**: the site's codes `closed`,
`removed`, `full`, `forbidden` collide with other meanings of the app, and `call*` is taken by parent calls.

| Code | HTTP | Site code | `message` (dict leaf) |
|---|---|---|---|
| `lessonCallDisabled` | 409 | `disabled` | `apiCommon.lessonCall.disabled` |
| `lessonCallLeaderOnly` | 403 | `forbidden` | `apiCommon.lessonCall.leaderOnly` — an endpoint 403: no sign-out, no `/me` re-read |
| `lessonCallNotOpenYet` | 409 | `upcoming` | `apiCommon.lessonCall.notOpenYet` |
| `lessonCallUnscheduled` | 409 | `unscheduled` | `apiCommon.lessonCall.unscheduled` |
| `lessonCallClosed` | 410 | `closed` | `apiCommon.lessonCall.closed` |
| `lessonCallFull` | 409 | `full` | `apiCommon.lessonCall.full` |
| `lessonCallRemoved` | 409 | `removed` | `apiCommon.lessonCall.removed` |
| `lessonCallElsewhere` | 409 | `elsewhere` | `apiCommon.lessonCall.elsewhere` |
| `lessonCallNotInCall` | 409 | — (text only) | `apiCommon.lessonCall.notInCall` |
| `lessonCallServerDown` | 503 | `server` | `apiCommon.lessonCall.serverDown`; without `retryAfterSeconds` |

Existing codes in new places: `404 lessonNotFound`, `400 invalidData`, `429 rateLimited`. `RATE_LIMITS`
(`src/api/types/limits.ts`) += the four scopes of §3.2 (window `fixed`, per `user`).

### 3.4 The engine — `src/services/call/**`

[CODE] `components/lesson-call/call-engine.ts`: the whole call without React; components subscribe to a snapshot and
only draw it. The app keeps that split and puts an interface at the seam, so the LiveKit engine replaces the demo one
**without touching a screen**.

#### 3.4.1 Files

| File | What | RN imports |
|---|---|---|
| `src/services/call/types.ts` | `CallEngine`, `CallSnapshot`, `CallTile`, `CallVideo` … (§3.4.2) | type-only (`ComponentType`) |
| `src/services/call/base-engine.ts` | `BaseCallEngine`: everything of `call-engine.ts` that is not LiveKit — status machine, attempts counter, rejoin loop, problems, notices, preferences, suspend counter, pin / grid / rotation, quality plans, tile order | none — unit-tested |
| `src/services/call/demo-engine.ts` | `DemoCallEngine extends BaseCallEngine` over a `DemoCallBackend` (§3.5.7) and a `CameraPort` | none — unit-tested |
| `src/services/call/demo/own-camera-view.tsx`, `poster-video.tsx`, `camera-port.ts` | the two video views and the permission port of the demo engine | yes |
| `src/services/call/call-storage.ts` | preferences, device tag, resumable call (AsyncStorage) | storage injected |
| `src/services/call/index.ts` | `createCallEngine(lesson)` type, exports | — |
| `src/services/camera/index.ts` | `registerCameraHolder`, `borrowCamera` (§3.4.5) | none — unit-tested |

The factory is part of the composition root:
`AppRuntime.createCallEngine: (input: { lessonId: string; role: LessonCallRole }) => CallEngine` (CORRECTION (102 · 3.8): `input` also has `userId: string | null`)
(`src/providers/services.ts`); a mock build returns the demo engine wired to `mock.backend.lessonCalls`. Later:
`createLiveKitCallEngine`, one line.

#### 3.4.2 The interface

```ts
export type CallStatus = "preview" | "connecting" | "connected" | "reconnecting" | "ended";
export type CallEnd = "left" | "moved" | "removed" | "finished" | "lost" | "denied";
export type CallProblem =
  | { kind: "unsupported" | "network" | "server" | "elsewhere" }
  /** The server's own words: closed, no seats, removed. */
  | { kind: "refused"; text: string };
export type CallNotice = "mutedByLeader" | "screenStopped" | "screenLost" | "flipFailed" | "screenFailed";

/** What a video tile shows. The engine gives the component; the screen gives it a box and never crops it. */
export type CallVideoProps = {
  quality: CallQuality;                              // "off" | "low" | "high", domain
  /** Short side of the picture that really arrived, px (weak-link detection). */
  onSize?: (shortSidePx: number) => void;
  /** The camera is on but no new picture for 4 s. */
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
  key: string;                                       // tileKey(userId, screen)
  userId: string;
  name: string;                                      // "" for the viewer before joining
  role: LessonCallRole;
  self: boolean;
  screen: boolean;
  /** Null = the camera is off: the avatar with initials. */
  video: CallVideo | null;
  micOn: boolean;
  speaking: boolean;
  link: CallLink;                                    // "good" | "poor" | "lost" | "unknown"
  sentSize: number;                                  // short side the participant's camera shoots, px; 0 = unknown
};

export type CallSnapshot = {
  status: CallStatus;
  ended: CallEnd | null;
  problem: CallProblem | null;
  cameraProblem: MediaErrorKind | null;              // "denied" | "busy" | "missing" | "unsupported" | "other"
  micProblem: MediaErrorKind | null;
  /** The OS will not ask again: offer the settings. [MOBILE] */
  permissionBlocked: boolean;
  notice: { kind: CallNotice; at: number } | null;   // disappears after 7 s
  /** Others by role (leaders first), then name; the viewer last. Before joining: one own tile. */
  tiles: readonly CallTile[];
  speakerId: string | null;
  ownLink: CallLink;
  micOn: boolean;
  cameraOn: boolean;
  /** The camera is being opened or turned over: its buttons show a spinner. */
  cameraBusy: boolean;
  facing: "user" | "environment";
  canFlip: boolean;                                  // two cameras (every phone; false on the web build)
  pinnedKey: string | null;
  /** Resolved: pinned → false; the viewer's choice; else a leader's grid unless someone shares a screen. */
  grid: boolean;
  rotation: Readonly<Record<string, 0 | 90 | 180 | 270>>;
  /** What this engine can do; a false one hides its control. */
  can: { shareScreen: false; pickAudioRoute: boolean };
  /** [MOBILE] The other participants are simulated and there is no sound: the check before the call says so. */
  demo: boolean;
};

export interface CallEngine {
  readonly lessonId: string;
  /** Zoom and shift of the large video in shares of its box; outlive every change of place (site `views`). */
  readonly views: Map<string, VideoView>;
  subscribe(listener: () => void): () => void;
  /** Same reference until something changes (`useSyncExternalStore`). Changes of one microtask are one emit. */
  getSnapshot(): CallSnapshot;

  /** Before joining: turn on what was on the last time (site `startDevices`). Asks for the permission once. */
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
   * Hands the camera over (solution photo). Resolves when it is free, with the release function; nested calls are counted, the camera returns after
   * the last release and only if it was on by the user's wish.
   */
  suspendCamera(): Promise<() => void>;
  /** The app went to the background / came back (and is not behind the lock cover). */
  setForeground(foreground: boolean): void;

  /** null unpins: the previous view (grid or speaker) returns. */
  setPinned(key: string | null): void;
  setGrid(grid: boolean): void;                       // true also unpins
  rotate(key: string): void;                          // +90°
  /** What quality each remote tile needs; the last opened place wins; a missing key = "off". */
  setQuality(owner: object, plan: ReadonlyMap<string, CallQuality>): void;
  clearQuality(owner: object): void;

  /** Level of the own microphone, 0…1; null = this engine does not measure it, and no meter is drawn. */
  micLevel(): { read(): number; stop(): void } | null;
  /** The system's audio route picker; only when `can.pickAudioRoute`. */
  pickAudioRoute(): void;
}
```

Left out of the site's snapshot **[DECISION] here**: `fullscreen` (the call page *is* the full screen), `soundBlocked`
/ `enableSound` (a browser autoplay rule), `canShareScreen` / `screenOn` / `toggleScreen` (computer-only on the site;
`can.shareScreen` stays as a typed `false`), `micTrackId`, `mirror`, `selectDevice` / `selectedDevice` (a phone has
two cameras, switched by «Перевернуть»; microphones and speakers cannot be listed in Expo Go).

#### 3.4.3 Semantics kept from the site (`BaseCallEngine`)

- **One attempt counter.** Every join, leave and rejoin increments it; an answer of an older attempt is dropped.
  «Отмена» during connecting works at once.
- **Join**: `status = connecting` → `issueCallToken` → connect the media → `connected`; the devices opened by
  `prepare()` are reused, so the camera does not blink and nothing is asked twice. Failure → back to `preview` with
  `problem`: `lessonCallElsewhere` → `elsewhere`; `network` → `network`; `lessonCallServerDown` or any status ≥ 500 →
  `server`; the media did not connect → `network`; any other `ApiError` → `refused` with its `message`. `network` and
  `server` are reported (`detail: "token"`), `elsewhere` and `refused` are not.
- **A drop** → `reconnecting`; attempts after `rejoinDelay(i)` = 0.5, 1.5, 3, 5, 8, 12, 15, 20, 25, 30 s (about two
  minutes), each with a **new pass** and `takeover: false`, so a call moved to another device is never taken back.
  Ends: `elsewhere` → `moved`, `closed` → `finished`, `removed` → `removed`, other refusals → `denied`; no attempts
  left → `lost` + report `lost`.
- **Ended by the server**: duplicate identity → `moved`; removed → `removed`; room deleted → `finished`. `leave()` →
  `left`.
- **The leader mutes**: the microphone goes off while the user wanted it on and the device is alive → notice
  `mutedByLeader`, preference `mic = false` (CORRECTION (102 · 3.8): of this call alone, it is not written down). The device taken by the system → `micProblem = "busy"`, no notice.
- **Speaker**: `nextSpeaker` (1.8 s hold); the viewer is never the speaker; after silence the last speaker stays.
- **Preferences** `shbz-call-prefs`: `{ camera: true, mic: true, facing: "user" }` (CORRECTION (102 · 3.8): `{ [userId]: { camera, mic, facing } }`; who has none begins by `defaultCallPrefs(role)`, a pupil off / off); written on every wish of the user
  (off, on, flip), so the chosen side survives a drop and the next lesson. The factory gets them already read.
- **Device tag** `shbz-call-device`: random 24 hex. The site keeps it per browser tab; **[DECISION] here:** per
  install, so that restarting the app is a reload, not «another device».
- **Reports**: camera / microphone `denied` → `camera_denied` / `mic_denied`; `busy` → `device_busy`; `missing` →
  `device_missing`; `unsupported`; else `other`; `detail` = `"camera NotAllowed"`-like. `client` = «ШБЗ Школа
  {version} · {osName} {osVersion}» (expo-constants, expo-device); on the web build
  `describeBrowser(navigator.userAgent)`.

#### 3.4.4 The demo engine

- **Own camera — real.** `CameraPort` =
  `{ ensurePermission(): Promise<"granted" | "denied" | "blocked">; hasCamera(): Promise<boolean> }` over
  `Camera.getCameraPermissionsAsync` / `requestCameraPermissionsAsync` (`canAskAgain: false` → `blocked` →
  `cameraProblem "denied"` + `permissionBlocked`). `expo-camera` opens the camera when its **view** mounts, not on a
  command, so opening is: permission → own tile gets `video` (`cameraBusy`) → `<CameraView>` mounts → `onCameraReady`
  → `cameraOn`. `onMountError` → `mediaErrorKind(event)` on web, `busy` on a phone; no `onCameraReady` in 8 s →
  `busy`. A denied camera never blocks the entry: «Войти без камеры».
- `OwnCameraView`:
  `<CameraView facing={facing === "user" ? "front" : "back"} mode="picture" ratio="4:3" animateShutter={false} />`.
  Facts read from the package: the iOS preview is *aspect-fill* of a 4:3 session (`PictureSize.photo`), Android with
  `ratio` is *fit*, and iOS and web mirror the front preview themselves. So **the box must have the camera's own
  proportions** — `aspect` 3 / 4 while the window is taller than wide, 4 / 3 otherwise (web: 4 / 3) — and then nothing
  is cropped (TZ: «вертикальное видео показывается целиком»); nobody applies a mirror transform. `mode="picture"` adds
  no audio input. Nothing is ever captured, recorded or stored.
- **`setCamera(false)`, background, a loan** → the own tile's `video` becomes null: the view unmounts and the camera
  light goes out on all platforms (`active` is an iOS-only prop, so it is not used).
- **Microphone — a state only.** No permission is asked, no sound is recorded or played, **no level is invented**:
  `micLevel()` returns null and the meter and `dict.call.setup.levelHint` are not drawn. The app keeps `RECORD_AUDIO`
  blocked and no `NSMicrophoneUsageDescription` until the real engine. `can.pickAudioRoute = false`, `demo = true`.
- **Remote video** = `PosterVideo`: a bundled picture under slow camera-like motion (scale 1.02 … 1.06, drift ≤ 1.5 %
  of the box, a 9–14 s loop seeded by the user id; still with reduced motion). `quality: "low"` shows the thumbnail
  file and reports `onSize(360)`, `"high"` the full picture and `onSize(1080)`, `"off"` unmounts. Weak link → 360
  although `high` was asked; frozen → the motion stops and `onFrozen(true)` after 4 s.
- **Media connect**: 700 ms after the pass (mock clock). A drop: §3.5.7.
- **Honesty line [DECISION] here:** while `snapshot.demo` the check before the call shows one muted line
  `m.lessonCall.demoNote` («Демо: участники показаны, звука нет»). A real engine reports `demo: false` and the line is
  gone.

#### 3.4.5 Who holds the camera — `src/services/camera`

```ts
/** The running call registers itself; one holder at a time. Returns the unregister function. */
export function registerCameraHolder(holder: { suspend(): Promise<() => void> }): () => void;
/** Before any other use of the camera; resolves at once when nobody holds it. */
export function borrowCamera(): Promise<() => void>;
```

`pickFromCamera`: `const release = await borrowCamera()` after the permission check and before `launchCameraAsync`; in
`finally`, after `afterPickerExit`, `setTimeout(release, 150)` ([CODE] the site's 150 ms: the system must let the
camera go first). The gallery does not borrow. The call provider registers `engine.suspendCamera`. On Android the
system camera also sends the app to the background: both rules count, the camera returns when the loan is released
**and** the app is in front.

#### 3.4.6 Background, keep-awake, lock

- `AppState` `background` → `engine.setForeground(false)`: the camera goes off (the others see the avatar), the call
  goes on. `inactive` is ignored: iOS sends it for the permission dialog and Control Centre.
- Back to `active` → `setForeground(true)` once `useOverlayCovered()` is false (the biometric lock was passed) → the
  camera returns if it was wanted, not lent, and its last problem is not `denied` / `missing` / `unsupported` ([CODE]
  `recoverDevices`; the site's 1.2 s wait for a self-reviving browser track is not needed).
- **Nothing opens behind the lock**: a cold start by a call link draws the page under the lock cover, and it waits with
  `open()` until `useOverlayCovered()` is false — the camera, the question for it and the entry into a call the app was
  closed in come after the unlock.
- `useKeepScreenAwake(live && appActive)` in the call host ([CODE] `keepAwake`). It covers the lesson tab's own lock
  while the call runs over other screens.
- Sign-out or a change of user → the call is closed ([CODE] provider, `/login`).

### 3.5 Mock — `src/mock/members/lesson-calls.ts`, `src/mock/rules/lesson-call.ts`, `src/mock/rules/lesson-call-script.ts`

`MockContext` gains `lessonCalls: MockLessonCalls`:

```ts
export interface MockLessonCalls extends DemoCallBackend {
  /** Access + switch + phase; null = 404. */
  access(user: MockUser, lessonId: string): MockCallAccess | null;
  /** `call` of the lesson DTOs: null when calls are not enabled. */
  view(user: MockUser, lesson: Lesson): LessonCallView | null;
  page(user: MockUser, lessonId: string): LessonCallPage;
  issuePass(user: MockUser, lessonId: string, input: { device: string; takeover: boolean }): LessonCallPass;
  moderate(user: MockUser, lessonId: string, input: { userId: string; action: LessonCallModeration }): void;
  report(user: MockUser, lessonId: string, input: LessonCallFailureReport): void;
  close(lessonId: string): void;
  sync(lessonId?: string): void;
  removeUser(userId: string): void;
  /** For the panel tile (§3.12). */
  running(): { calls: number; people: number };
  dispose(): void;
}
```

#### 3.5.1 Access and windows ([CODE] `getLessonCallAccess`, `lib/lesson-call.ts`)

- Lesson of kind `LESSON`; DEVELOPER → `leader` on every lesson; TEACHER → `leader` when `lessonLedBy`; STUDENT →
  `student` when he has a `participants` row (a pending join request is not enough; an approved one is, at once).
  Otherwise `404 lessonNotFound`.
- `enabled = controls.videoServer !== "off" && lessonCallsEnabled(settings, leaderIds)`: `all` · `selected` (any
  leader or co-leader is in `lessonCallTeacherIds`) · `off`. `videoServer: "ok" | "down" | "off"` is the control of
  `95-sync-developer` §3.3.2 and stands for `LIVEKIT_*` and the server's health: `"down"` → `issueCallToken` and
  `moderateCall` answer `503 lessonCallServerDown`, `getCall` resolves with `people: []`, as on the site.
- Phase = `lessonCallPhase(lesson, role, ctx.now())`: opens **30 min** before the start for a leader, **5 min** for a
  student; closes **20 min** after the scheduled end, or at `finishedAt`; no start time → `unscheduled`.
- Order of refusals (as `resolveLessonCallRequest`): session → limit → 404 → `lessonCallDisabled` →
  `lessonCallLeaderOnly` → phase code → body.
- `blocked` / `removed`: `callRemovedAt` younger than 12 h (`isCallRemovalActive`).

#### 3.5.2 A pass ([CODE] `issueLessonCallToken`)

Order: blocked → `409 lessonCallRemoved`; the caller is in the room with **another** `device` and no `takeover` →
`409 lessonCallElsewhere`; seats — `hasCallSeat(role, others)` over the people in the room plus unexpired promised
seats (90 s), the caller excluded → `409 lessonCallFull` (**12** with the leader, at most 11 students, a leader always
enters, 14 is the hard limit); then the seat is promised for 90 s and `ctx.lessons.notePresence(user.id, lessonId)`
runs (students only). Result `{ url: "mock-call://" + lessonCallRoomName("mock", lessonId), token }`, the token
opaque, bound to user, device and lesson. A malformed `device` → `400 invalidData`.

#### 3.5.3 Moderation ([CODE] `moderateLessonCall`, 16446ad)

The target must be a participant of the lesson (`callUserId` strips «#…»), else `409 lessonCallNotInCall`. `remove`
writes `callRemovedAt = now` **even when he is not in the call**, drops his seat and connection, always succeeds.
`allow` clears it; succeeds only when it was set. `mute` / `stopScreen` need him in the call; an already muted one is
a success. Nobody can turn on a foreign camera or microphone. The participant's `updatedAt` is not touched. Journal
rows for `remove` and `allow` only (§3.5.5).

#### 3.5.4 Closing and the sweep ([CODE] `closeLessonCall`, `syncLessonCalls`, `removeUserFromCalls`)

- `close(lessonId)`: everybody gets `disconnected: "finished"`; seats are forgotten. From `planner.finishLesson` and
  `ctx.cascade.deleteLesson` (next to `ctx.board.forget`).
- `sync(lessonId)`: closes the room when the lesson is gone, its **leader** phase is not `open`, or calls are off for
  it; otherwise removes `callIntruders(…)` — people no longer in the lesson, students while the student phase is not
  open, removed students, users without a session. Runs after `planner.scheduleLesson`; every 60 s of mock time while
  a room has people (`ctx.jobs`, like the board sweep); and at `closesAt`. So «Отказаться», leaders changed by the
  developer and a cancelled sign-up act within a minute, as on the site.
- `removeUser(userId)`: from the password reset / change of a student or teacher and from account deletion.
- `developer.saveSettings` needs no hook: the minute sweep applies the switch.

#### 3.5.5 Journal rows (category `DATA`, target `Lesson`, label = `lesson.title`; section «lessons» by the `lesson.` prefix)

| `action` | outcome | `text.key` · params | `meta` |
|---|---|---|---|
| `lesson.call_failed` | failed | `lesson.call_failed.{reason}` · `{ browser: client }` | `{ reason, detail, browser: client, suppressed }` |
| `lesson.call_remove` | ok | `lesson.call_removed` · `{ name }` | `{ studentId }` |
| `lesson.call_allow` | ok | `lesson.call_allowed` · `{ name }` | `{ studentId }` |

`call_failed` goes through `ctx.audit.throttled("lesson.call_failed:{userId}:{lessonId}:{reason}", 5 min, …)`. Mute is
not journaled.

#### 3.5.6 Presence

Not defined here: `ctx.lessons.markPresence` / `notePresence` of `95-sync-student` M13 ([CODE]
`lib/lesson-presence.ts`). The call calls `notePresence` when a pass is issued, never for the scripted people.

#### 3.5.7 The demo room and its script [MOBILE]

Port types live in `src/domain/lesson-call-demo.ts` (pure; the mock must not import the device layer, and the engine
must not import the mock):

```ts
export type DemoCallVideoKey = "room" | "screen" | `photo${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;
export type DemoCallVideo = { key: DemoCallVideoKey; /** Arrives lying on its side: the viewer turns it. */ sideways?: boolean };
export type DemoCallPerson = {
  id: string; name: string; role: LessonCallRole; micOn: boolean; speaking: boolean; link: CallLink;
  camera: DemoCallVideo | null; screen: DemoCallVideo | null; frozen: boolean;
};
export type DemoCallEvent =
  | { type: "people" }
  | { type: "own"; link: CallLink }
  | { type: "mutedByLeader" }
  | { type: "disconnected"; reason: "moved" | "removed" | "finished" | "network" };
export interface DemoCallConnection {
  people(): readonly DemoCallPerson[];                       // without the viewer
  update(me: { micOn: boolean; cameraOn: boolean }): void;
  subscribe(listener: (event: DemoCallEvent) => void): () => void;
  disconnect(): void;
}
export interface DemoCallBackend {
  /** Rejects with `ApiError network` while the link is down (offline, or a drop armed on «Демо-данные»). */
  connect(lessonId: string, pass: { url: string; token: string }): Promise<DemoCallConnection>;
  /** Device problems armed on «Демо-данные»; null = the real camera decides. */
  deviceOverride(): { camera: MediaErrorKind | null; mic: MediaErrorKind | null };
}
```

**Who.** The other people of the lesson: its leaders, then participants by name, never the viewer; cut to 12 with him.
**They are in the room before he joins** (that is the number on the button): from the start of the lesson everyone but
the last participant by name; before the start the primary leader from −10 min and the first participant from −5 min.
This is a pure function of the lesson and the clock, so the button, the page and the room agree.
**CORRECTION (test people, round 3)**: that everyone holds before the start. From the start on a student is in the room only if he is in the class (`joinedAt`, PRESENT or
LATE): on the real server a pass marks him present, so the call and the class never disagree, while a scripted one talked in the call and the
class said «не в классе 28 минут». The roles below go to those who are left. Who was in the room when the lesson began stays; who opens the
lesson or gets the teacher's mark comes in at once (`ctx.lessonCalls.refresh`); nobody in the class — «В звонке пока никого».

**What they show.** Never a person: a leader shows `room` (a drawn blackboard, landscape); students show their
notebooks, `photo1` … `photo8` by a hash of the id (portrait); the **first** student's notebook arrives `sideways`, so
«Повернуть» has a reason. A shared screen = `screen`. Both new pictures are drawn by `scripts/build-mock-files.mjs`
(Playwright, seeded, KaTeX — like the notebook photos): `call-room.jpg` 1280 × 720 and `call-screen.jpg` 1440 × 900,
with 320-px thumbnails, ≤ 160 KB together.

**What happens** (`ctx.clock`, a PRNG seeded by the lesson id; stops while nobody real is in the room):

| Time after the viewer joined | Scene |
|---|---|
| 0 | the people of the rule above; the second student has the camera **off** (avatar), everyone but the leader is muted |
| +3 s | the last participant joins |
| all the time | turns of speech: 3–7 s, pauses 1–2 s, the leader about 60 %; a student unmutes, speaks, mutes; a muted person never speaks |
| +12 s | the second student turns the camera on: his notebook |
| +30 s, once, student viewer | the leader shows the screen for 25 s (takes the main place), then stops |
| +40 s | one student's camera off for 15 s |
| +60 s | one student leaves, returns after 15 s |
| every 50–70 s | one participant's link is `poor` for 12 s («Слабая связь у участника» shows after its 7 s) |

It obeys moderation: a muted student stays muted 20 s; a removed one is gone until `allow`, then returns in 4 s. With
`callScript: false` the room is empty («В звонке больше никого»).

**Offline** (`isOnline()` false, real or simulated) disconnects within 1 s with `network`; `connect` rejects until the
device is back.

#### 3.5.8 «Демо-данные»: every state on demand

`MockControls` (persisted) += `callScript: boolean` (true) · `callCrowd: boolean` (false; fills the room to 12 from
the other fixture students — the grid of 12; moderation accepts them) ·
`callNextJoin: null | "full" | "elsewhere" | "removed" | "closed" | "network"` (one-shot; «Видеосервер не отвечает» is
`videoServer: "down"`) · `callDevices: { camera: MediaErrorKind | null; mic: MediaErrorKind | null }`.

`MockControlActions` += `callEvent(event: MockCallEvent): boolean` (false when the signed-in user is not in a call):

| Event | Effect |
|---|---|
| `drop` | the link breaks; `connect` works again after 5 s → «Связь прервалась — подключаемся снова…» → live |
| `lose` | the link breaks and `connect` refuses finally → `lost` at once |
| `moved` / `removed` / `finished` | `disconnected` with that reason (`removed` also writes `callRemovedAt`, student only) |
| `mutedByLeader` | the own microphone is muted by the leader |
| `flipFails` | the next flip fails |
| `weakOwn` / `weakRemote` / `freeze` | own link poor · the large participant's link poor · his picture stops; each for 20 s |
| `screenShare` | the first other participant starts / stops showing the screen |

`DemoDataScreen`: a `SectionCard` «Video call» after «Lesson» (English literals, as the whole screen): two switches,
three `Select`s, a wrap of small outline buttons (disabled without a live call), and the setting `lessonCallsMode` as
a `Segmented` through `patchSettings`. The call window floats over this screen, so the buttons are pressed with the
call in sight.

### 3.6 Texts

Site dictionaries (`npm run sync:i18n -- /home/user/web_shetya`, never by hand): **new** `dict.call` ([CODE]
`lib/i18n/dictionaries/call.ts`; register `call` as on the site), `dict.apiCommon.lessonCall.*`, `records` leaves
`lesson.call_failed.*`, `lesson.call_removed`, `lesson.call_allowed`, journal action names
`lesson.call_failed / call_remove / call_allow`,
`planner.devPanel.settings.{calls, callsMode, callsModeHint, callsModes.*, callsTeachers, callsTeachersHint, callsNoTeachers, callsNotConfigured}`,
the monitor's `{video, videoStates.*, videoOffHint, videoNow}`.

Keys of `dict.call` the app uses: `title`, `opensAt {time}`, `inCall`, `expandCall`, `rejoin`, `dismissRejoin`,
`opening`, `empty`, `inside {names}`, `upcoming / upcomingToday {time}` (spoken only), `copyLink`, `linkCopied`,
`linkHint`, `cancel`, `hide`, `you`, `region`, `setup.{title, cameraOff, cameraStarting, join, joinWithout, joining}`,
`controls.{region, micOn, micOff, cameraOn, cameraOff, flip, flipShort, minimize, grid, speaker, more, leave, leaveAria}`,
`tile.*`, `moderate.*`, `floating.{region, collapse, expand, resize, move}`,
`status.{connecting, reconnecting, alone}`, `notices.*`, `ended.*`, `problems.*`,
`help.{busy, missing, unsupported, network, server, lost, denied_desktop}`, `retry`, `weakOwnHint`, `finishWarning`,
`page.{deniedTitle, denied, disabled, upcomingTitle, upcoming, closedTitle, closed, unscheduled}`.

Not used: `help.denied_ios` / `denied_android` (they explain Safari and Chrome), `setup.level / levelHint` until an
engine measures the level, `devices.*`, `controls.{screenOn, screenOff, devices, fullscreen, exitFullscreen}`,
`status.{soundBlocked, enableSound}`, `toCall`, `floating.toLesson`, `page.{title, home}`.

Mobile strings — new `src/i18n/mobile/lesson-call.ts` (register `lessonCall`):

| Key | ru | en |
|---|---|---|
| `demoNote` | Демо: участники показаны, звука нет | Demo: participants are simulated, no sound |
| `help.deniedCamera` | Разрешить камеру — в настройках телефона. | Allow the camera in the phone's settings. |
| `help.deniedMic` | Разрешить микрофон — в настройках телефона. | Allow the microphone in the phone's settings. |
| `help.deniedBoth` | Разрешить камеру и микрофон — в настройках телефона. | Allow the camera and the microphone in the phone's settings. |
| `actions.pin` | Закрепить крупно | Pin large |
| `removedTitle` | Удалены из звонка | Removed from the call |
| `a11y.speaking` | говорит | speaking |

The connection dot is spoken as `inCall`, `status.connecting` or `status.reconnecting`. Reuse
`m.common.actions.openSettings`. No sentence of the call is addressed to «ты» or «вы» ([CODE] header comment of
`call.ts`): keep it so.

### 3.7 Domain ports (pure, 1:1, no React / RN)

| Site file | Mobile file |
|---|---|
| `lib/lesson-call.ts` | `src/domain/lesson-call.ts` — every export |
| `lib/lesson-call-view.ts` | `src/domain/lesson-call-view.ts` — every export except `callPlatform`, `callLinkAction` (§4) |
| `lib/lesson-call-link.ts` | `src/domain/lesson-call-link.ts` — both exports |

```ts
// src/domain/lesson-call.ts
export type LessonCallRole = "leader" | "student";
export type LessonCallPhase = "unscheduled" | "upcoming" | "open" | "closed";
export const LESSON_CALL_MAX_PARTICIPANTS = 12;
export const LESSON_CALL_MAX_STUDENTS = 11;
export const LESSON_CALL_ROOM_CAPACITY = 14;
export const LESSON_CALL_LEADER_BEFORE_MS = 30 * 60_000;
export function lessonCallWindow(lesson: CallLesson, role: LessonCallRole): { opensAt: Date; closesAt: Date } | null;
export function lessonCallPhase(lesson: CallLesson, role: LessonCallRole, now?: number): LessonCallPhase;
export function lessonCallRoomName(prefix: string, lessonId: string): string;
export function lessonIdFromCallRoom(prefix: string, room: string): string | null;
export type LessonCallsMode = "off" | "selected" | "all";
export const LESSON_CALLS_MODES: readonly LessonCallsMode[];
export function lessonCallsEnabled(settings: { lessonCallsMode: LessonCallsMode; lessonCallTeacherIds: string }, leaderIds: readonly string[]): boolean;
export function parseIdList(value: string): string[];
export function hasCallSeat(role: LessonCallRole, others: ReadonlyArray<{ role: LessonCallRole }>): boolean;
export function callUserId(identity: string): string;
export const CALL_REMOVAL_TTL_MS = 12 * 60 * 60_000;
export function isCallRemovalActive(removedAt: Date | null, now?: number): boolean;
export function callIntruders<T extends { id: string; identity: string }>(people: readonly T[], lesson: {
  leaderIds: readonly string[]; studentIds: readonly string[]; removedIds: readonly string[]; developerIds: readonly string[]; signedInIds: readonly string[];
}): T[];
export const LESSON_CALL_FAILURES: readonly ["camera_denied", "mic_denied", "device_busy", "device_missing", "unsupported", "network", "server", "lost", "other"];
export type LessonCallFailure = (typeof LESSON_CALL_FAILURES)[number];
export function parseCallFailure(value: unknown): LessonCallFailure;
export function describeBrowser(userAgent: string): string;

// src/domain/lesson-call-view.ts
export type CallLink = "good" | "poor" | "lost" | "unknown";
export type TileInfo = { key: string; userId: string; self: boolean; screen: boolean; role: "leader" | "student"; track?: unknown };
export function tileKey(userId: string, screen: boolean): string;                       // "id:camera" | "id:screen"
export function pickMainTile<T extends TileInfo>(tiles: readonly T[], state: { pinnedKey: string | null; speakerId: string | null; previousKey: string | null }): T | null;
export const SPEAKER_HOLD_MS = 1_800;
export function nextSpeaker(current: { id: string | null; since: number }, loudest: string | null, now: number): { id: string | null; since: number };
export type CallQuality = "off" | "low" | "high";
export function tileQuality(input: { visible: boolean; main: boolean; pinned: boolean; screen: boolean; zoomed: boolean; remoteCount: number; widthPx: number }): CallQuality;
export const CAMERA_STEPS; export function cameraScale(step: number, captureSide: number): number;
export type CameraStepState; export const CAMERA_STEP_START: CameraStepState;
export function nextCameraStep(state: CameraStepState, check: { wanted: boolean; fps: number; availableKbps: number | null }): CameraStepState;
export function gridColumns(count: number, width: number, height: number): number;
export type VideoView = { scale: number; x: number; y: number };
export const VIEW_RESET: VideoView; export const VIEW_MAX_SCALE = 6;
export function clampView(view: VideoView, box: Size): VideoView;
export function zoomView(view: VideoView, factor: number, point: { x: number; y: number }, box: Size): VideoView;
export function rotatedBox(box: Size, rotation: number): Size;
export function weakLink(input: { wanted: CallQuality; received: number; sent: number; own: CallLink; remote: CallLink }): "own" | "remote" | null;
export type MediaErrorKind = "denied" | "busy" | "missing" | "unsupported" | "other";
export function mediaErrorKind(error: unknown): MediaErrorKind;
export function rejoinDelay(attempt: number): number | null;
export type FloatingBox = { x: number; y: number; width: number }; export const FLOATING_MIN_WIDTH = 200;
export function clampFloating(box: FloatingBox, height: number, screen: Size): FloatingBox;

// src/domain/lesson-call-link.ts
export function safeCallNextPath(value: unknown): string | null;                        // only /call/<id>
export function lessonCallPath(lessonId: string): string;
```

- The app's `CallTile` has `video` where the site has `track`; `pickMainTile` is called with
  `{ ...tile, track: tile.video }`.
- `clampView`, `zoomView`, `rotatedBox`, `clampFloating` start with the `"worklet"` directive, marked [MOBILE]:
  gestures call them on the UI thread. In Node it is a plain string.
- `CAMERA_STEPS` / `nextCameraStep` have no caller until the real engine; they are ported now because they carry the
  site's measurements, with their tests.

### 3.8 Screens and navigation

#### 3.8.1 Registry and route

| ScreenId | Roles | Route | Params | Placement |
|---|---|---|---|---|
| `lessonCall.main` ★ | S · T · D | `/call/[lessonId]` — `src/app/call/[lessonId].tsx` (root stack) | `{ lessonId: string }` | `overlay`, full screen, no dock |

`SHARED_ROUTES["lessonCall.main"] = { pattern: "/call/[lessonId]", placement: "overlay" }`; `OVERLAY_SEGMENTS` +=
`"call"`; `ScreenParams`, `paramsOf`, `SCREENS`, `screen-titles.ts` (37 → 38 screens). Root layout, inside the
`signedIn` guard:
`<Stack.Screen name="call/[lessonId]" options={{ presentation: "card", animation: "fade", gestureEnabled: false }} />`
— a card, for the reason of C8. `resolveHrefTarget`: `/call/{id}` → `lessonCall.main`.

**The link while signed out** ([CODE] `safeCallNextPath`, `/login?next=`): when the session resolves to `signedOut`
and the opening URL is `/call/<id>`, the path is kept in memory (`src/navigation/pending-link.ts`, only through
`safeCallNextPath`) and opened after sign-in. Not stored on disk. The site's `https://` link opens the browser (no
universal links without the server's association file); `shbz://call/<id>` opens the app.

#### 3.8.2 One call, three shapes — why a route *and* an overlay

[CODE] The site keeps the call in the root layout; the lesson page has a place for it, every other page a floating
window. **[DECISION] here** for a phone:

- **The call page is a route of its own**, not a block on the lesson page. Design doc §1.1: one screen, one task. The
  lesson page on a phone is the student's numbers or the teacher's class; a 56 %-high video block above them would
  leave neither usable, and a preview in a bottom sheet would sit in another native window. A route also gives the
  site's URL, Android back and a place for the «not open yet / closed / not yours» states.
- **The picture is not drawn by the route** but by `CallHost`, one overlay in the root layout (after `<DockHost>`,
  inside `LockGate`, so the lock covers it). The route only says «the full place is here» while it is focused (the
  site's `setStage`). Focused → `CallHost` fills the window; not focused → it is the floating window.
- Why it matters: `expo-camera` owns the camera inside its view. If the page and the window each drew their own, every
  minimise would restart the camera (a black picture for most of a second and a blinking indicator). With one host the
  own-camera view **mounts once**, from the check before the call to the end, and only its rectangle changes. The site
  keeps the same promise («камера не мигает»). It also gives the natural motion: the call shrinks into its window and
  grows back.

```
RootNavigator
└─ LockGate
   ├─ DockHost → Stack (tabs · lesson · board · settings · demo · call/[lessonId] …)
   └─ CallHost   absolute, box-none; nothing when there is no call
        surface (full window | floating box, animated)     ← ThemeProvider mode="dark": the video field is dark in both themes (site css)
          ├─ remote tiles: main · strip · grid
          ├─ own tile: ONE persistent layer, positioned by layout.ownRect
          └─ chrome: setup | stage | window | end card
```

Layers above `CallHost`: the lock cover; every RN `Modal` (sheets, dialogs, `FileViewerModal`); on iOS the transparent
modal routes (search, notifications). [CODE] the site has the same order («окна, открытые позже, выше него»).

#### 3.8.3 The provider — `src/providers/call-provider.tsx` (inside `SessionProvider`)

```ts
export type CallLesson = { lessonId: string; title: string; role: LessonCallRole };
export type LessonCallValue = {
  call: (CallLesson & { engine: CallEngine }) | null;
  live: boolean;                                                       // connected | reconnecting
  /** A call the app was closed in, ≤ 20 min ago. */
  resumable: CallLesson | null;
  open(lesson: CallLesson, options?: { joinNow?: boolean; takeover?: boolean }): void;   // replaces another call
  close(): void;                                                        // dispose + forget
  forget(): void;                                                       // «Не возвращаться»
  /** Set by the focused call page; null = no full place → the window. */
  setStage(lessonId: string | null): void;
  stageLessonId: string | null;
};
export function useLessonCall(): LessonCallValue;
```

- [CODE] kept: opening a call for another lesson disposes the previous one; leaving the page without having joined
  closes the preview after 800 ms (a camera must not stay on; a way back that has failed in the window is not a preview,
  §3.9.4); `resumable` is stored while live under `shbz-call` with
  the user id and dropped after 20 min, on end, on sign-out. The site forgets it with the tab; the app stores it in
  AsyncStorage because the OS kills apps.
- **Resume chip** ([CODE] `ResumeChip`): when `resumable` and no call and the call page is not in front — a glass
  capsule above the dock, right: `Button size="sm"` «Вернуться в звонок» (`rejoin`, icon `video`) and a 44 «✕»
  (`dismissRejoin`). It opens `lessonCall.main`, which joins at once.

#### 3.8.4 `LessonCallScreen` — states of the route

`useQuery(["lessonCalls", "getCall", lessonId], { refetchInterval: 10_000 while focused, app active and phase open })`;
a timer re-reads at `opensAt` (server-corrected; the site's `LessonStartWatcher`).

| State | What the user sees |
|---|---|
| loading | the dark field with a spinner and the round back button |
| load failed | `LoadFailure` on a paper screen |
| `404` | paper: `DetailAppBar` + `EmptyState` `page.deniedTitle`, hint `page.denied` |
| `enabled: false` | the same with `page.disabled` |
| `upcoming` | `EmptyState` icon `video`, title `format(call.opensAt, { time })` («Видеозвонок с 17:25»; not today: `page.upcomingTitle` + the date), `<Hint>` `page.upcoming`; opens by itself |
| `unscheduled` | `page.upcomingTitle`, hint `page.unscheduled` |
| `closed`, nothing live | `page.closedTitle`, hint `page.closed` |
| `blocked` | `ended.removed`; the 10 s poll turns it into the check once the leader lets the student back |
| `open` | `CallHost` full: the check (§3.9.1); with `resumable` for this lesson or a live call — straight to the stage |

**[DECISION] here:** a leader who opens the link also lands on the call page (the site sends him to the lesson page,
where the call is a block). Back: with history `router.back()`, else the lesson — `student.lesson` for a student,
`planner.lessonBoard` for staff.

**Back button and Android back**: an open sheet closes first; in the check → cancel (`close()`); in a live call →
**minimise** (the call goes on in the window); ended → `close()`. While the page is full the status bar is light.

### 3.9 Layouts of the call

Dark tokens (`ThemeProvider mode="dark"`) in both themes: field `pageBg`, tiles `softBg`, radius 16 for the main tile,
12 for the others. **Video is always shown whole** (`contain`): the tile is the field, the picture keeps its `aspect`
inside it. A speaking tile gets a 2-pt ring `accentSolid` (never the viewer's own large tile). Glass —
`<Glass variant="regular">` — only on controls. Controls never appear by animated opacity: iOS does not draw system
glass under a nearly transparent parent (`expo-glass-effect`, `GlassView.swift`); they move or switch.

Geometry is one pure function, so it is tested for every size:

```ts
// src/screens/lesson-call/layout.ts
export function callLayout(input: {
  mode: "setup" | "stage" | "window"; width: number; height: number; insets: EdgeInsets; tablet: boolean;
  grid: boolean; others: number; mainIsSelf: boolean; ownAspect: number; ownCameraOn: boolean;
}): {
  body: Rect; main: Rect | null; own: Rect;                      // the persistent own layer
  strip: { rect: Rect; vertical: boolean; tile: Size } | null;    // the others, scrolling; the own tile is fixed before it
  cells: Rect[] | null;                                           // grid; the own cell is the last one
  bar: Rect; topRow: Rect;
};
```

#### 3.9.1 The check before the call

[CODE] `CallSetup` (TZ §2.1). The camera is on by default; one can enter without it. CORRECTION (102 · 3.8): on for a leader; a pupil finds both off, and the phone asks for the camera at his press.

```
 390 × 844                          360 × 640
┌──────────────────────────────┐   top row 44: (‹)  Математика, среда 18:00
│ (‹)  Математика, среда 18:00 │   preview: 3:4, as high as the rest allows
│ ┌──────────────────────────┐ │     390×844 → 374 × 499    360×640 → 336 × 448
│ │                          │ │   over the preview, bottom: glass capsule
│ │      own camera 3:4      │ │     (mic) (flip) (camera), 52 each
│ │                          │ │   caption 13, one line: «В звонке: Анна Петрова, Полина…»
│ │   (mic) (flip) (cam)     │ │     or «В звонке пока никого.»
│ └──────────────────────────┘ │   main button 52, full width
│  В звонке: Анна Петрова      │   demoNote 12, muted (demo engine only)
│ [      Войти в звонок      ] │
│  Демо: участники показаны…   │
└──────────────────────────────┘
```

- «‹» = `dict.call.cancel` for the screen reader. The title is the lesson's (it says which call); `setup.title` is the
  page's accessibility name.
- Button: `join` / `joinWithout` (camera off) / `joining` with a spinner; disabled for `unsupported`. It keeps its
  place when anything else appears ([CODE] 38fa509).
- Camera off: icon `videoOff` and `setup.cameraOff` in the preview; opening: spinner and `cameraStarting`.
- **Problems lie over the preview**, centred, in one card on `cardBg` (§3.9.4). Moderation on this page for a leader:
  when `removed` is not empty — a row per student under the button, `ListRow` name + `TextButton` `moderate.allow`.
- **CORRECTION (test people, round 3)**: on a phone the frame is the whole room over the texts, whatever the camera sends; the picture stands in it whole, so
  neither the frame nor its buttons move. At the top of the frame `m.lessonCall.setup.unseen` («Вас пока не видно и не слышно»; a student
  `unseenStudent`, «Тебя …»). Under each round button its name and what it is now, two lines of 11 («микрофон / включён»). The main
  button names whatever is off: `joinWithout`, `setup.withoutMic`, `setup.withoutBoth` (`joinButton`).
- **Tablet**: preview on the left (up to 640 × 480, 4:3 when the window is wide, 3:4 when it is tall), on the right a
  320 column: title 20, people, button, note; the whole block centred. «Перевернуть» has its caption (`flipShort`).

#### 3.9.2 The stage

```
 one large (phone)                 grid (phone, leader, 5 people)     1 on 1
┌────────────────────────┐        ┌────────────────────────┐        ┌────────────────────────┐
│(v)  [ message ]     rot│        │(v)                     │        │(v)                  rot│
│                     pin│        │┌──────────┐┌──────────┐│        │                      + │
│      main video      + │        ││ Игорь    ││ Артём  ⋯ ││        │                      − │
│      3:4 / 16:9      − │        │└──────────┘└──────────┘│        │      main video        │
│                        │        │┌──────────┐┌──────────┐│        │                 ┌─────┐│
│ Полина Морозова        │        ││ Кирилл ⋯ ││ Полина ⋯ ││        │ Анна Петрова    │ own ││
│┌────┐┌────┐┌────┐┌────┐│        │└──────────┘└──────────┘│        │                 └─────┘│
││own ││    ││    ││    ││        │┌──────────┐            │        │                        │
│└────┘└────┘└────┘└────┘│        ││ Вы       │            │        │                        │
│ (mic)(flip)(cam)(⋯)(x) │        │└──────────┘            │        │  (mic)(flip)(cam)(x)   │
└────────────────────────┘        └────────────────────────┘        └────────────────────────┘
```

- **Which view** [CODE] `use-call-stage.ts`, `call-stage.tsx`: a grid when `snapshot.grid` and there are more than two
  tiles; otherwise one large = `pickMainTile` (pinned → shared screen → speaker → the previous one → leader → someone
  with a camera → anyone → the viewer alone). A leader in a group starts with the grid, a student with one large. A
  tap on a tile pins it (`tile.pin`); unpinning returns the previous view. Pins are personal.
- **Top left**: round glass 44, `chevronDown`, `controls.minimize` — back to where the user was.
- **Top centre, one line at a time** (13 on a dark glass capsule, below the top row on a phone when it is longer than
  the free width): a failed action `moderate.failed` (5 s) → «Ссылка скопирована» (2.5 s; if the clipboard refused,
  the link itself, 12 s) → `notices.*` (7 s) → `status.reconnecting` with a spinner → `status.alone` → weak link:
  `tile.frozen` › `tile.weakOwn` › `tile.weakRemote`. A weak link is named only after 7 s ([CODE] `WEAK_AFTER_MS`).
- **Right rail** (one vertical glass capsule, 44 wide, over the main tile): `rotate` (only with a video), pin (when
  pinned, or more than one other tile; pinned = filled), `zoomIn`, `zoomOut` (disabled at 1×), `reset` only when
  zoomed. The visible «+» and «−» stay: [CODE] 03d26ac, not everyone finds the pinch.
- **Zoom** (`ZoomableVideo`): pinch around the fingers, drag when zoomed, double tap 2.5× / back; up to 6×, never past
  the edge (`zoomView`, `clampView`). A hand never stands still: the place of the notebook between the fingers goes with
  them, and with one finger lifted the other one drags on without a jump (`src/domain/pinch-zoom.ts`). Rotation by 90°, fitted
  whole (`rotatedBox`). Kept per participant and angle in `engine.views`, so the page, the board and the window show the
  same place of the notebook.
- **A lying picture on an upright phone [DECISION] here:** the phone stays upright (owner's rule), there is no
  landscape layout. A landscape picture is shown whole across the width; to use the whole screen the user presses
  «Повернуть» and turns the phone: the picture then lies along the long side, the controls stay in place. That is the
  site's button, and it also fixes a notebook that arrives sideways.
- **Own tile**: 1 on 1 — bottom-right corner of the main tile (portrait 96 × 128, from 700 pt of height 108 × 144,
  tablet 132 × 176; landscape the same area; camera off 96 × 72). In a group on a phone — first in the strip and
  **does not scroll away**: the student must see what the camera shows. Tablet — last in the column. Grid — the last
  cell.
- **Strip**: phone — a row over the bar, tiles 112 × 84 from 700 pt of height, 112 × 63 (the site's) below, scrolling
  sideways; the own tile has the same size. Tablet — a 172-wide column on the right, tiles 16:9, scrolling.
- **Grid** (`gridColumns` over the body, gap 8, starts under the top row): 390 × 844 → 5 people 2 × 3 (183 × 204), 12
  → 3 × 4 (119 × 151); 360 × 640 → 12 → 3 × 4 (109 × 111); 820 × 1180 → 5 → 2 × 3, 12 → 3 × 4; 1180 × 820 → 12 → 4 ×
  3. Nothing scrolls.
- **Tile label**: bottom left, 12 (11 below 120 wide): `micOff` icon when muted, the name; the viewer is `call.you`; a
  screen is `tile.screenOf`.
- **The bar** — one glass capsule, buttons 52 round, gap 8, bottom = max(inset, 12): microphone · «Перевернуть» ·
  camera · [«⋯» or grid] · leave. Off = white fill, dark crossed icon; leave = the colours of the `dangerSolid`
  button, icon `phoneOff`; busy = spinner. Widest (five) = 52·5 + 8·4 + 8·2 = **308** ≤ 328 of a 360 phone. A tablet
  shows captions on «Перевернуть» and «Выйти». `accessibilityRole="toolbar"`, label `controls.region`.
- **«⋯»** ([CODE] extras; **[DECISION] here** for a phone): the full-screen button does not exist (the page is full
  screen), minimising is the top-left button, the device list does not exist in the demo engine. So: a **student** has
  at most one rare action — grid ↔ one large, more than two tiles — and it is a plain button (`grid` / `square`), as
  the site does for a menu of one. A **leader** always has «⋯» → `ActionSheet`: grid ↔ one large · `copyLink` · (when
  `can.pickAudioRoute`) the audio route; below, `removedTitle` with a row per removed student and `moderate.allow`.
- **The link**: `https://` + `SITE_HOST` + `lessonCallPath(lessonId)`, through `useCopyFeedback`. Leader only, as on
  the site; `linkHint` is the row's accessibility hint.
- **Moderation** ([CODE] `TileMenu`, leader, on students only): a 28 «⋯» on the tile with a 44 touch area →
  `ActionSheet` titled with the name: `actions.pin` / `tile.unpin`, `moderate.mute` (disabled when muted), on a shared
  screen `moderate.stopScreen`, `moderate.remove` (danger). In «one large» the same sheet opens from the rail. Remove
  → `Dialog` `removeTitle {name}`, `removeText`, `removing`. The dialog belongs to the stage, not to the tile: the
  student may drop out while the leader decides ([CODE] 16446ad).

#### 3.9.3 The floating window

[CODE] `call-floating.tsx`; owner 22.12.2026, «ориентир — VK Звонки». Shown whenever there is a call and the call page
is not in front — over tabs, pushed screens, settings, **the board**, the file viewer, «Демо-данные». Not in the check
before the call (that call is closed instead).

```
 phone, 200 wide            collapsed                    tablet, 280 … half of the screen
┌───────────────────┐      ╭───────────────────────╮    ┌────────────────────────────┐
│● Анна Петрова    v│      │● Анна Петрова (mic)(^)│    │● Полина Морозова          v│
│                   │      ╰───────────────────────╯    │      notebook, zoomed      │
│      video        │                                   │(rot)(pin)           ┌─────┐│
│             ┌────┐│                                   │⌟                    │ own ││
│⌟            │own ││                                   │ [strip: 82 × 46 each]      │
│             └────┘│                                   │   (mic)(flip)(cam)(x)      │
│(mic)(flip)(cam)(x)│                                   └────────────────────────────┘
└───────────────────┘
```

- **Size.** Width: phone 200 (the site's `FLOATING_MIN_WIDTH`; the site opens at 244, too much of a 360 phone
  **[DECISION] here**); tablet 280, 320 on the board or from 1500. Limits by `clampFloating`: 200 … the screen − 16 on
  a phone, … **half the screen** on a tablet. Radius 24. Header 44, bar 52.
- **Video height** — CORRECTION (test people, round 3): `floatingVideoHeight(width, screen, tablet)` depends on the width and the device, never on who is
  shown: with every speaker the window grew by up to 160 points under the finger. A phone — 4:3, at most 1/3 of the screen; a tablet — a
  square, at most 60 % of the height. Every picture is whole inside. The row of the others, once shown, keeps its room until the window is folded.
- **Place.** Free area = safe insets + 8, minus the dock (when it is shown), minus the keyboard. First time: bottom
  right; on the board 156 above the bottom on a phone (app: 168, and 204 under 375 pt — the shapes add a row, the widths a third), 136 on a tablet, 68 from 1100 wide ([CODE] tools live there).
  Dragged by the header or by the un-zoomed picture; on release it **snaps to the nearer side** (spring; a jump with
  reduced motion). Until it is moved it stays at the bottom, not where it was before the video appeared ([CODE] `fresh`).
  **CORRECTION (test people, round 3)**: let go, it holds on to the edge its middle is nearer to, top or bottom (`placeOf`), and there it folds, opens and
  changes its height. The whiteboard and all other screens are two rooms (`WindowRoom`): the place, and whether it was folded, are remembered
  in each (`shbz-call-window`), the width for both. On the board it stays between the islands, and on a phone under the row of «К учителю» too. Nobody has chosen yet (`opensCollapsed`) →
  folded on a phone's whiteboard, on a phone lower than 700 pt and over the pages of a leader's tablet; open elsewhere.
- **Resize**: a grip in the inner bottom corner of the video (44 touch area, 12 glyph), width by the drag;
  `accessibilityActions` increment / decrement by 40. The own tile sits in the outer corner.
- **Content** [CODE]: the large one by the same rules and the same pin — CORRECTION (test people, round 3): but somebody who speaks with the camera off does not
  take the place of a picture (`windowTileOf`: pinned → shared screen → the speaker with a picture → the previous one → a leader → anybody with a
  picture; nobody has one — as on the page); from 280 wide the others as a strip, below it
  only the own tile. The header names the large participant (the lesson's title when it is the viewer himself). The
  dot: mint when connected, `theme.status.YELLOW.solid` otherwise (the connection dot of the whiteboard is the
  precedent).
- **A tap on the picture opens the call page** (`expandCall`), as in every system window of a call; the site has a
  button for it. Pinch zooms inside the window and a drag moves the zoomed picture: the teacher reads the notebook and
  writes on the board. On a tablet two 36 chips: rotate, unpin.
  CORRECTION (test people, round 6): neither lies on the picture. Unpin is in the header; rotate stands beside or under the picture, and where a pupil's window has no room there it is on the page only.
- **Buttons**: microphone, flip, camera, leave — 44 each: 4·44 + 3·2 + 2·8 = 198 ≤ 200. CORRECTION (test people, round 3): for 400 ms after the window
  has appeared, folded or opened they take no press (`SETTLE_MS`): another button had stood under the finger.
- **Collapsed** (`floating.collapse`): one glass capsule 44 high — dot, name, microphone, `expand`. It asks
  for no video (`quality: off`, [CODE]). Leaving is one tap further, on purpose **[DECISION] here**. CORRECTION (test people, round 3): the name has 88 points of
  its own, so another speaker moves nothing (`capsuleSize`); the own camera that was on when it was folded has its button there too.
- **Messages** in the window: notice / alone / reconnecting / connecting over the picture; device problems — title and
  «Повторить» without the advice; an ended call — text and buttons (§3.9.4), width ≥ 280.
- **It never hides content for good** ([CODE] 38fa509): `Screen` gets
  `window height + 8` of extra bottom room, folded or open (`setFloatingInset` next to `useDockInset`, `src/ui/dock-inset.tsx`).
  **[DECISION] here**, two places get none, and there the window is dragged aside or folded into the capsule: the
  board; a tablet page of panels (`scroll={false}` — the panels run down to the dock, and the room taken from them would
  leave half of the screen empty, design doc §1.7). CORRECTION (test people, round 3): a pinned footer («Сдать фото») was covered; it is not lifted, the window
  stands above it (`usePinnedFooterInset`, `src/ui/dock-inset.tsx`), and where nothing is left between it and the top a phone shows the capsule.
- **Glass**: the window body is a dark card (video); glass are the collapsed capsule, the chips and the button bar.
  Two glasses are never nested.
- The window eats its touches: nothing reaches the whiteboard under it ([CODE] `stopPropagation`).

#### 3.9.4 Problems, notices, ends

Owner: «при сбое — понятные подсказки». These texts are the content of the state, so they are **not** `<Hint>`s.

| State | Where | Text | Actions |
|---|---|---|---|
| camera denied | over the picture | `problems.camera_denied` + `m…help.deniedCamera` | «Повторить», or «Открыть настройки» when `permissionBlocked` |
| both denied | same, one card | `problems.both_denied` + `help.deniedBoth` | the same; «Повторить» = microphone, then camera |
| camera / mic busy, other | same | `problems.*_busy` + `help.busy` | `retry` |
| missing | same | `problems.*_missing` + `help.missing` | `retry` |
| web build, denied | same | `help.denied_desktop` | `retry` |
| `unsupported` | check | `problems.unsupported` + `help.unsupported` | — (join disabled) |
| `network` / `server` | under the join button | `problems.{kind}` + `help.{kind}` | `retry` = join |
| `refused` | same | the server's words (full, closed, removed …) | — |
| `elsewhere` | same | `problems.elsewhere` | **primary** `ended.moveHere` = `join({ takeover: true })` |
| own link weak, 7 s | bottom card, with ✕ | `weakOwnHint` | ✕ until it recovers |
| the way back has failed while the call stands in its window | window, then the page | the title of the problem, or the server's words | pressed in the window → the call page opens with the advice and the main button; minimised on the way in → the window stays, with `retry` for `network` / `server`; ✕ closes the call |
| `ended: moved` | full page / window | `ended.moved` | primary `moveHere` · ✕ |
| `ended: lost` | same | `ended.lost` + `help.lost` | primary `rejoin` · ✕ |
| `ended: removed` | same | `ended.removed` | ✕; the page then follows `blocked` |
| `ended: finished`, `denied` | same | `ended.finished` | ✕ |
| `ended: left` | — | nothing: the page closes | — |

On the stage and in the window a device card has «✕» (`hide`) and lies over the picture, never pushing the buttons off
the screen. After `removed` / `finished` the state is re-read ([CODE] `recheckedEnd`): the leader may already have let
him back. One card at a time: join problem › device problem › weak link.

#### 3.9.5 Accessibility and motion

- Every control ≥ 44; labels from `dict.call`; toggles say what the press does (`micOff` = «Выключить микрофон»),
  `accessibilityState.selected` for pin.
- A tile is one button: name, role `call.leader`, `micOff`, `cameraOff`, `a11y.speaking`, then the action `tile.pin`.
  The own preview: `call.you`.
- `useStatusAnnouncement` for the message line; the end of a call is announced once. The page behind a full call
  leaves the accessibility tree; the floating window is a region `floating.region`.
- Page ↔ window, strip ↔ grid, snap: one spring (`theme.motion.lensSpring`-class, ~350 ms) on the surface rectangle;
  reduced motion → no animation, posters stand still. No blinking «live» dot.

### 3.10 Entry points

#### 3.10.1 `LessonCallButton` — `src/components/lesson-call-button/` (used by two areas)

`<LessonCallButton lessonId title call={LessonCallView | null} serverOffsetMs fill />`; polls `getCall` every 10 s
while the screen is live and the phase is open ([CODE] `POLL_MS`; not while closed), recomputes the phase at `opensAt`
/ `closesAt`.

| State ([CODE] `LessonCallButton`) | Button |
|---|---|
| `call === null`, `unscheduled`, `closed` (and no live call here), ended `finished` | none |
| `upcoming`, opens today | disabled, `format(opensAt, { time })` «Видеозвонок с 17:25»; spoken: `upcomingToday` |
| `upcoming`, another day | none — **[DECISION] here** (the site shows a dead «Видеозвонок» with a tooltip; a phone has no tooltip, and the button would say nothing) |
| `open` | `title` + the number of people inside; spoken: `inside {names}` / `empty`. A call that ended here as `finished`, `denied` or `left` is closed by the press: its page starts with the check, not with the card of that end |
| `open`, resumable or ended `lost` here | `rejoin` — joins at once |
| `open`, `blocked` | enabled; the page explains (**[DECISION] here**: the site disables it and explains below) |
| live here | mint dot + `inCall`; press = expand |

Variant **`outline`** always, icon `video`: «Доска» keeps the one accent where it has it (94 R8, R9), the number is a
plain counter (13, `softBg`), not the red `CountBadge`. The site makes both buttons primary; the app has one accent
per screen.

**The row next to «Доска».** Phone: one row, gap 8. «Доска» takes its own width (~112), the call button the rest
(`flex: 1`, `minWidth: 0`, one line). **[DECISION] here**, against the equal halves of `95-sync-lessons` §2.3.1 and
`95-sync-student` §2.5: half a row is 160 on a 360 phone, and «Видеозвонок с 17:25» at 15 pt with its icon needs about
215. The rest of the row is 208 at 360, 223 at 375, 238 at 390. When it does not fit, the icon goes first, then the
font shrinks down to 0.85 (enough for 320). With a large OS font (`useTextScale().large`) the two buttons stand in two
rows. Without «Доска» the call button fills the row. Tablet: inline, own widths.

```
student.lesson (active)                planner.lessonBoard
 Занятие                 (s)(b)(av)     ‹ Занятия
 Математика, среда 18:00                Математика, среда 18:00            ⋯
 [ Доска ][ Видеозвонок         3 ]     Ведут: Анна Петрова, вы
                                        [ Доска ][ Видеозвонок         3 ]
```

Both `aside`s: `size="sm"` on the student tab (as «Доска» is today), 44 on the board. Press →
`navigation.open({ screen: "lessonCall.main", lessonId })`. The student's call belongs to the **active** lesson only;
the no-lesson state has «Доска» alone. **Neither screen has a slot for the call**: it opens on its own page (§3.8.2),
so nothing on the lesson page moves.

#### 3.10.2 Others

The link (§3.8.1) and the resume chip (§3.8.3). No dock item, no notification, no button on the board: a call is
started on the lesson and then floats over the board ([CODE]).

### 3.11 Fixtures (`FIXTURES_REVISION` 7 → 8, once for the whole sync)

- Settings: as `95-sync-developer` §3.4 — the default stays `off`, the **seeded** value is `lessonCallsMode: "all"`,
  `lessonCallTeacherIds: ""` ([MOBILE]; the site's own visual fixtures use `all`).
- `participants` rows: `callRemovedAt: null`. In `les_live` nobody is removed.
- No new lesson: `les_live` (running; Анна, Игорь, Артём, Полина, Кирилл — a group of five) is open for all of them;
  `les_dasha_soon` is open for Анна from the seed and for Даша at +5 min, or at once after «Restart the lesson…» (1 on
  1); `les_ilya_tomorrow` → `upcoming`; `les_unscheduled` → `unscheduled`; `les_g_unfinalized` → `closed`.
- Journal: `lesson.call_failed` (`camera_denied`, «Safari 18.1 · iOS 18.1», Кирилл), `lesson.call_failed` (`network`,
  «ШБЗ Школа 1.0.0 · iOS 26.1», Артём), `lesson.call_remove` + `lesson.call_allow` (Анна, Кирилл), all on `les_g4` (−4
  days). These are the only `lesson.call_*` rows of the sync.
- `coverage.ts`: call open in a group, 1 on 1, upcoming today, unscheduled, closed. Persona notes: «the video call of
  the running lesson is open» for Полина, Артём, Кирилл, Анна.

### 3.12 Settings and panel (owner of the screens and members: `95-sync-developer`)

What this area relies on, all declared there: `SiteSettings.lessonCallsMode` (default `off`) and
`lessonCallTeacherIds` («id1,id2»); the control `videoServer`; `DeveloperPanelData.teachers`, `callsConfigured`;
`ServerMonitorView.video`.

What it gives: `src/domain/lesson-call.ts` (`LessonCallsMode`, `LESSON_CALLS_MODES`, `parseIdList`,
`lessonCallsEnabled`) and `ctx.lessonCalls.running(): { calls: number; people: number }` — the calls of the mock with
somebody inside, the scripted people included — for the tile's `videoNow`.

### 3.13 Dependency and config

- `EXPO_OFFLINE=1 npx expo install expo-camera` → **`~58.0.14`** (`expo/bundledNativeModules.json`, SDK 58). It is in
  Expo Go. It brings `barcode-detector` (web only, loaded lazily by scanning, which is never used).
- app.json plugin:
  `["expo-camera", { "cameraPermission": "<C10>", "microphonePermission": false, "recordAudioAndroid": false, "barcodeScannerEnabled": false }]`.
  `blockedPermissions: RECORD_AUDIO` stays. The camera text must be the same in the three places (plugin order decides
  otherwise).
- Known limits, accepted for now: Android draws the preview on a `SurfaceView`, so rounded corners, zoom and rotation
  of the **own** picture may not apply there (remote pictures are unaffected; the owner's phone is an iPhone); JS gets
  no event when an incoming phone call takes the camera away.

### 3.14 What changes when LiveKit arrives (so that nothing here is built against it)

A development build instead of Expo Go; `@livekit/react-native` with WebRTC;
`LiveKitCallEngine extends BaseCallEngine` (`connect` with `url` + `token`, `video.View` over the RTC view for remote
**and own** tracks, `setQuality` → layers, `nextCameraStep` for the sent size, `micLevel`, audio route); the
microphone permission and texts; a background audio mode (iOS) and a foreground service (Android). `createCallEngine`
picks it. Unchanged: every file of `src/screens/lesson-call`, the provider, the domain, the API member, all texts.
Removed: `demo-engine.ts`, `src/services/call/demo/**`, the room script and its controls.

---

## 4. Not ported

| What (site) | Why |
|---|---|
| LiveKit client and server, simulcast parameters, `checkCameraStep`, TURN and the `shbz-call-relay` flag, `scripts/video/**`, nginx, CSP / Permissions-Policy | no native WebRTC in Expo Go; comes with the server (§3.14) |
| Showing one's own screen | computer-only on the site («телефоны этого не умеют»); the app **watches** a shared screen, and a leader can stop it |
| Lists of cameras, microphones, speakers | two cameras are switched by «Перевернуть»; Expo Go cannot list audio devices |
| Microphone level | nothing is recorded; a level is never invented (§3.4.4) |
| Browser full screen, `beforeunload`, plain links intercepted (`callLinkAction`), `callPlatform`, sound blocked by autoplay, code loaded on demand, «Сайт обновился» | browser matters; the call page is already full screen and links never reload the app |
| The call as a block on the lesson page, `#call`, scrolling to it, the window appearing when the video scrolls away | the call has its own page (§3.8.2) |
| Landscape phone layout | the phone stays upright (owner) |
| Resizing the window by its left corner only | the window docks to either side; the grip is in the inner corner |
| 3 s cache of people, promised-seat memory across restarts, `createRoom` / re-check race, revoked tokens, rate-limit bucket details, minutely job as a timer | server internals; the mock is in-process |
| `server-health-job` problem `video` and its Telegram text, the bot's «Состояние» line, `lesson_call.*` log events | server monitoring; the app shows the panel tile only |

---

## 5. Checklist of mobile files

| File | Change |
|---|---|
| `package.json`, `package-lock.json`, `app.json`, `locales/ru.json`, `locales/en.json` | `expo-camera`, plugin, camera text (C10, §3.13) |
| `src/lib/i18n/**` | `npm run sync:i18n` |
| `src/domain/lesson-call.ts`, `lesson-call-view.ts`, `lesson-call-link.ts` | new, 1:1 (§3.7) |
| `src/domain/lesson-call-demo.ts` | new [MOBILE], the demo room port |
| `src/domain/site-host.ts` | moved (C11, once with the developer area) |
| `src/api/types/lesson-calls.ts`, `index.ts` | new types |
| `src/api/types/{student-homework-lesson,planner,entities,developer,server-monitor,shared,limits}.ts` | `call`, settings, `callRemovedAt`, panel data, `video`, 10 codes, `ScreenId`, 4 scopes |
| `src/api/client.ts` | `LessonCallsApi`, member, table, counts, doc comments |
| `src/mock/members/lesson-calls.ts` | new |
| `src/mock/rules/lesson-call.ts`, `lesson-call-script.ts` | new |
| `src/mock/{context,MockApiClient,controls}.ts`, `src/mock/rules/{index,jobs}.ts`, `src/mock/store/{schema,cascade}.ts` | `ctx.lessonCalls`, controls, `callEvent`, sweep job, dispose / reseed |
| `src/mock/members/{planner,student-homework-lesson,teacher-students,developer-accounts,shell,developer}.ts` | `call` in DTOs; close / sync / removeUser hooks; `running()` for the tile |
| `src/mock/fixtures/{journal,lessons,builder,coverage,personas,index}.ts` | §3.11, revision 8 |
| `scripts/build-mock-files.mjs`, `assets/mock-files/call-{room,screen}{,-thumb}.jpg`, `src/services/files/mock-sample-assets.ts` | two drawn pictures |
| `src/services/call/**`, `src/services/camera/index.ts` | new (§3.4.1) |
| `src/services/photos/photo-picker.ts` | `borrowCamera` around `launchCameraAsync` |
| `src/providers/{services,app-providers,index}.ts(x)`, `call-provider.tsx` | engine factory, provider |
| `src/navigation/{routes,registry,targets}.ts`, `pending-link.ts`, `dock.tsx` | route, link after sign-in, exported dock frame `useDockFrame(): { shown; inset }` |
| `src/app/_layout.tsx`, `src/app/call/[lessonId].tsx`, `src/app/board/[lessonId].tsx`, `src/app/file-viewer.tsx` | `CallHost`, the route, C8 |
| `src/screens/board/board-room.tsx`, `src/screens/shell/FileViewerScreen.tsx` | insets (C8) |
| `src/screens/lesson-call/` | `LessonCallScreen.tsx`, `CallHost.tsx`, `call-setup.tsx`, `call-stage.tsx`, `call-window.tsx`, `call-bar.tsx`, `call-tile.tsx`, `zoomable-video.tsx`, `call-problem.tsx`, `call-menus.tsx`, `call-end.tsx`, `resume-chip.tsx`, `use-call-stage.ts`, `layout.ts`, `window-logic.ts`, `logic.ts`, `index.ts` |
| `src/components/lesson-call-button/` | the button and its pure `logic.ts` |
| `src/screens/student/StudentLessonScreen.tsx`, `src/screens/planner/**` (`LessonBoardActions`) | the row (C1, C2), finish text (C3) |
| `src/screens/shell/DemoDataScreen.tsx` | «Video call» section |
| `src/ui/dock-inset.tsx` | `setFloatingInset` |
| `scripts/build-lucide-icons.mjs` + generated set | `video`, `videoOff` (`video-off`), `mic`, `micOff` (`mic-off`), `flipCamera` (`switch-camera`), `phoneOff` (`phone-off`), `pin`, `monitor`, `minimize`, `userX` (`user-x`) — all present in `lucide-static` |
| `src/i18n/mobile/lesson-call.ts`, `index.ts` | new area strings |
| `docs/design/glass-over-paper.md` | §2: the call field is dark in both themes, the white «off» button, the connection dot; §5: `/call` without the dock; §6 icons; §7 a recipe «Видеозвонок» |
| `docs/foundation.md`, `CLAUDE.md` | member, area `lesson-call`, engine seam, camera loan, `CallHost`, board is a card |

---

## 6. Tests to write

Pure, ported from the site (same cases):

- `tests/lesson-call.test.ts` ← site `tests/lesson-call.test.ts` (without the nginx case): windows (−30 / −5 / +20),
  finish closes, rooms, the switch, seats (12, 11 students, a leader always), `safeCallNextPath`, `parseCallFailure`,
  `describeBrowser`, `callUserId`, removal 12 h, `callIntruders`.
- `tests/lesson-call-view.test.ts` ← site `tests/lesson-call-view.test.ts` (without `callPlatform`, `callLinkAction`):
  who is large, speaker hold, `tileQuality`, camera steps, `gridColumns`, zoom, `weakLink`, `mediaErrorKind`,
  `rejoinDelay`, `clampFloating`.
- `lesson-presence.test.ts` of the site is ported by the student area (M13); here: a pass marks a student, not a
  leader and not a scripted person, and not before −5 min.

Mock (`createTestMock()`, manual clock):

- `tests/mock-lesson-calls.test.ts`: 404 for a foreign teacher, a non-participant and a homework draft; co-leader and
  developer are leaders; `enabled` by mode and selected teachers; phases on the fixtures; order of refusals; pass:
  elsewhere / takeover / full (student refused, leader let in) / removed / promised seat expires after 90 s;
  moderation rights, removal of an absent student, `allow` twice; journal rows and the 5-min throttle; finish, delete,
  reschedule, password reset end the call; lost membership ends it within a minute; `call` in both DTOs.
- `tests/mock-lesson-call-script.test.ts`: the same clock replays the same events; people before joining = the number
  on the button; a muted person never speaks; a removed one stays out; crowd = 12; no viewer among the fakes; every
  `callEvent`.

Engine (`BaseCallEngine` / `DemoCallEngine` with fakes, no RN):

- `tests/call-engine.test.ts`: prepare → join keeps the camera; cancel while connecting; every problem mapping; drop →
  rejoin with a new pass and no takeover → live; attempts run out → `lost` + one report; moved / removed / finished;
  pin overrides the grid and unpin returns it; default grid by role and shared screen; notice 7 s; muted by the leader
  vs taken by the system; nested `suspendCamera`; background + loan; denied is not asked again on return; `micLevel()`
  is null in the demo engine; one emit per microtask; dispose silences everything.
- `tests/camera-loan.test.ts`: borrow without a holder; release once; `pickFromCamera` releases after cancel and after
  an error.

Screen logic:

- `tests/call-layout.test.ts`: `callLayout` for 390 × 844, 360 × 640, 820 × 1180, 1180 × 820 in every mode with 1, 2,
  5 and 12 people: nothing outside the safe area, nothing under the bar, no overlaps except the corner tile, the own
  rectangle always present, the five-button bar ≤ width − 32.
- `tests/call-zoom.test.ts`: the place between the fingers goes with them, one stop at the edge, two fingers → one → two.
- `tests/call-window.test.ts`: snap, the dock / keyboard / board areas, height caps, portrait and landscape,
  remembered place after a rotation.
- `tests/lesson-call-button.test.ts`: the table of §3.10.1.
- `tests/shell-routes.test.ts`, `tests/nav-targets.test.ts`: the new screen and URL;
  `tests/app-config-camera.test.ts`: the plugin exists, microphone off, one camera text everywhere.

Screens (Playwright on the web export, Chromium with
`--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`; light and dark; 390 × 844, 360 × 640, 820 × 1180,
1180 × 820): the two rows with «Доска»; the check (camera on, off, denied); 1 on 1; group large / grid / 12 people;
pinned and zoomed; shared screen; every row of §3.9.4; the window over the lesson, the dock, the board and settings;
collapsed; the resume chip; the route states. On the owner's iPhone, by hand: the camera and its flip, the photo of a
solution during a call, minimise without a camera restart, the window over the board, the system glass on the
controls.

---

## 7. Added by the completeness pass

1. **After leaving, the counter does not count the viewer** [CODE `components/lesson-call/lesson-call-panel.tsx`,
   HEAD]. The room notices a departure with a delay, so the site drops the viewer from `people` at once and reads the
   state again **4 s** later. Without it the button shows «1» for a call nobody is in until the next 10-second poll.
   App: when the engine goes from `connected` / `reconnecting` to `ended` (or is disposed), the provider patches
   `["lessonCalls","getCall",lessonId]` — `people` without the user's id, `myDevice: null` — and invalidates the key
   after `CALL_LEFT_REFRESH_MS = 4_000`.
2. **The call page is an overlay for the realtime bridge**: `OVERLAY_SEGMENTS` + `"call"` (§3.8.1) must also keep the
   lesson page under it refreshing: `95-sync-shell.md` §7 item 1.
3. **Types other areas list without the call**: `ActiveLessonDto.call` and `LessonBoardModel.call` are declared here
   (§3.1) and are missing from `95-sync-student.md` §3.1 and `95-sync-lessons.md` §3.1. One author writes both files
   of types.

Tests: `tests/lesson-call-button.test.ts` — the counter right after leaving; `tests/mock-lesson-calls.test.ts` —
`getCall` after `disconnect()` has no viewer.
