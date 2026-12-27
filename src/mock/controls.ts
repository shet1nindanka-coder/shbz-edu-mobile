/**
 * Mock controls — the switches of the "Demo data" screen (docs/spec/90-addendum-6.md §9).
 *
 * The VALUES live in the shared store (`store.controls`) so they survive an app restart and are restored
 * to their defaults by "Reset demo data". The ACTIONS (`MockControlActions`) are methods of the object
 * `createMockApiClient` returns as `controls`; they are not part of `ApiClient` and have no HTTP counterpart.
 */
import type { CheckErrorCode, IsoDateTime, PlanErrorCode, SolutionVerdict } from "@/api/types";
import type { MediaErrorKind } from "@/domain/lesson-call-view";

/** Scope of a limiter bucket: the site's scope names (`RATE_LIMITS`, `AI_BUDGETS`) or any other string. */
export type MockLimiterScope = string;

/** A bucket that is exhausted again whenever it is evaluated — a limiter state that does not decay with T0. */
export type LimiterPin = {
  scope: MockLimiterScope;
  identifier: string;
  /** Sliding scopes: the wait reported on every evaluation. Fixed-window scopes: omit (rest of the real window). */
  retryAfterMs?: number;
};

/**
 * Errors `forceNextError` can produce (90-addendum-6 §9.2 rule 2). `"pdfBusy"` is meant for the PDF methods —
 * `studentWork.downloadHomeworkPdf`, `teacherStudents.downloadHomeworkPdf`, `planner.getHandoutUrl`: the server is
 * building too many files, and the in-process mock never gets there by itself (96 R47).
 */
export const FORCED_ERRORS = ["sessionExpired", "unauthorized", "legalRequired", "notFound", "rateLimited", "serviceUnavailable", "pdfBusy", "network"] as const;
export type ForcedError = (typeof FORCED_ERRORS)[number];

/** Generation-time plan errors that can be forced for the next generated participant. */
export type ForcedPlanOutcome = Exclude<PlanErrorCode, "budgetExhausted" | "queueFull">;

/**
 * Outcome of the next manual availability check, judged by two sources (97-sync-developer §3.4, 98 R30): `up` — both open the
 * site everywhere; `degraded` — home providers in Russia do not open it, data centres do; `down` — almost nobody; `unknown`
 * — neither source gave an answer; `oneSilent` — check-host is silent and Globalping opens the site (what happened on
 * 23.12.2026): the verdict is that of the one that answered. The figures are those of `rules/server-monitor.ts`.
 */
export const AVAILABILITY_OUTCOMES = ["up", "degraded", "down", "unknown", "oneSilent"] as const;
export type AvailabilityOutcome = (typeof AVAILABILITY_OUTCOMES)[number];

/** How the next Telegram test ends: delivered directly, through the relay, or a timeout. */
export const TELEGRAM_OUTCOMES = ["direct", "relay", "fail"] as const;
export type TelegramOutcome = (typeof TELEGRAM_OUTCOMES)[number];

/**
 * The video server of the lesson calls (96 R9): `"off"` — not configured, calls are enabled nowhere; `"down"` — a pass
 * and moderation answer `503 lessonCallServerDown`, nobody is seen inside.
 */
export const VIDEO_SERVER_STATES = ["ok", "down", "off"] as const;
export type VideoServerState = (typeof VIDEO_SERVER_STATES)[number];

/** How the next attempt to enter a call ends (one-shot); «Видеосервер не отвечает» is `videoServer: "down"`. */
export const CALL_JOIN_OUTCOMES = ["full", "elsewhere", "removed", "closed", "network"] as const;
export type CallJoinOutcome = (typeof CALL_JOIN_OUTCOMES)[number];

/** What the Demo data screen can do to the running call of the signed-in user (95-sync-lesson-call §3.5.8). */
export const MOCK_CALL_EVENTS = [
  /** The link breaks; entering works again after 5 s. */
  "drop",
  /** The link breaks for good: `lost` at once. */
  "lose",
  "moved",
  "removed",
  "finished",
  "mutedByLeader",
  /** The next flip of the camera fails. */
  "flipFails",
  /** The own link is poor for 20 s … */
  "weakOwn",
  /** … the link of the large participant … */
  "weakRemote",
  /** … his picture stops. */
  "freeze",
  /** The first other participant starts / stops showing the screen. */
  "screenShare",
] as const;
export type MockCallEvent = (typeof MOCK_CALL_EVENTS)[number];

/** What the parent answers 45 s after the link was sent to him (100 §4.4); "silent" — he never does. */
export const PARENT_ANSWERS = ["withAi", "withoutAi", "silent"] as const;
export type ParentAnswer = (typeof PARENT_ANSWERS)[number];

export type MockControls = {
  /** Simulated latency of every method: `minMs + (callCounter × 137) % (maxMs − minMs + 1)`. Default 200..600. */
  latency: { minMs: number; maxMs: number };
  /** Fail the next call(s) of one method ("member.method") or of any method ("*"). One-shot: resets when `times` reaches 0. */
  forceNextError: null | { method: string; error: ForcedError; times: number };
  /** One-shot outcome of the next started homework check / lesson submission (precedence 1 of rule V). */
  nextCheckOutcome:
    | null
    | { kind: "failed"; errorClass: CheckErrorCode }
    /** Homework only: DONE with empty `results`. */
    | { kind: "doneEmpty" }
    /** By index of `found` (homework) / the single value (lesson). */
    | { kind: "verdicts"; verdicts: SolutionVerdict[] };
  /** `503 queueFull` (`retryAfterSeconds: 120`) on the two student start endpoints. */
  checkQueueFull: boolean;
  /** One-shot generation-time error for the next generated participant. */
  nextPlanOutcome: null | ForcedPlanOutcome;
  /** `reservePlanGenerations` answers `queueFull` (create: stored on every participant; retry: 503). */
  planQueueFull: boolean;
  /** Buckets exhausted on every evaluation. Seeded with the two pins of 90-addendum-6 §7.4. */
  limiterPins: LimiterPin[];
  /** Realtime streams held by other clients of the same user (0..2). Seeded with `{ usr_igor: 2 }`. */
  externalRealtimeConnections: Record<string, 0 | 1 | 2>;
  /**
   * The scripted participant of the whiteboard (93-sync-whiteboard §3.6.6): another person of the lesson joins
   * the board, moves the cursor, draws and writes on the mock clock. Default on; member tests turn it off.
   */
  boardScript: boolean;
  /** The external availability monitor is configured (`ServerMonitorView.availability.enabled`). Default on. */
  availabilityEnabled: boolean;
  /** The Telegram alert channel is configured (`ServerMonitorView.telegram.configured`). Default on. */
  telegramConfigured: boolean;
  /** Outcome of every following manual availability check. Default `up`. */
  availabilityOutcome: AvailabilityOutcome;
  /** Outcome of every following Telegram test. Default `direct`. */
  telegramOutcome: TelegramOutcome;
  /** The video server of the lesson calls. Default `ok`. */
  videoServer: VideoServerState;
  /** The scripted people of a lesson call (95-sync-lesson-call §3.5.7); off — the room is empty. Default on. */
  callScript: boolean;
  /** Fills the room of a call to 12 people from the other fixture students — the grid of 12. Default off. */
  callCrowd: boolean;
  /** One-shot outcome of the next attempt to enter a call. */
  callNextJoin: null | CallJoinOutcome;
  /** Problems of the device in the check before a call; null = the real camera and microphone decide. */
  callDevices: { camera: MediaErrorKind | null; mic: MediaErrorKind | null };
  /** What the next parent says who gets the link. Default `withAi`. */
  parentAnswer: ParentAnswer;
};

/** One row of the limiter list shown on the demo screen. */
export type MockLimiterBucketInfo = {
  scope: MockLimiterScope;
  identifier: string;
  kind: "fixed" | "sliding";
  /** Hits counted in the current window (fixed) / accepted attempts still inside the window (sliding). */
  hits: number;
  /** When the bucket frees a slot or resets; null when unknown (a sliding bucket that is not full). */
  resetAt: IsoDateTime | null;
  pinned: boolean;
};

/** What the demo screen shows about the dataset. */
export type MockDatasetInfo = {
  /** Seed anchor of every fixture timestamp. */
  t0: IsoDateTime;
  /** `now − T0`, milliseconds. */
  ageMs: number;
  /** Bumps on every seed / reset (lets the UI drop cached queries). */
  generation: number;
  /** Whether the dataset is re-seeded automatically at start once it is older than 24 hours. */
  autoReseed: boolean;
  /**
   * The stored dataset could not be read at start (the storage rejected the reads): this run works on fresh
   * fixtures in memory and saves nothing, so the stored data is not overwritten. A demo reset ends it.
   */
  storageReadFailed: boolean;
};

/** Actions of the demo screen (methods of `MockApiClient.controls`). */
export interface MockControlActions {
  /** Current control values (a copy). */
  get(): MockControls;
  /** Changes one control; persisted with the store. */
  set<K extends keyof MockControls>(key: K, value: MockControls[K]): void;
  /** New T0, every fixture restored, limiter buckets cleared, pins and controls back to their defaults. */
  resetDemoData(): Promise<void>;
  /** Deletes every limiter bucket (pins keep refusing — they are controls, not buckets). */
  clearLimiters(): void;
  /**
   * Fills a bucket for the current window: a fixed-window scope gets `hits = limit`, a sliding scope gets
   * `limit` accepted attempts at "now". Limit and window come from `RATE_LIMITS` / the AI budget settings;
   * pass `rule` for a scope that is in neither. The state clears by itself when the window ends.
   */
  exhaust(scope: MockLimiterScope, identifier: string, rule?: { limit: number; windowMs: number; window?: "fixed" | "sliding" }): void;
  /**
   * `les_dasha_soon`: `startsAt = now + 10 min` (entry opens 5 min before), clears `joinedAt`, submissions, results,
   * `finishedAt` and a removal from the call; status PLANNED.
   */
  rearmSoonLesson(): void;
  /** Does something to the running call of the signed-in user; false when he is not in a call. */
  callEvent(event: MockCallEvent): boolean;
  /**
   * «Answer as the parent» of the section «Consent to the AI» (100 §4.4): writes his answer through the same rules as the server — by the link that
   * is in force, `studentDevice` — from the pupil's own browser. Returns what came of it; `missing` also for a withdrawal of an answer that was never
   * given, or is withdrawn already (`parentCanWithdraw`).
   */
  answerAsParent(studentId: string, answer: "withAi" | "withoutAi" | "withdraw", options?: { studentDevice?: boolean }): "saved" | "missing" | "blocked";
  parentCanWithdraw(studentId: string): boolean;
  /** The row of the table of 100 §4.1 the pupil is in, 1 … 12. */
  consentRow(studentId: string): number;
  /** «A week later»: runs the nightly sweep for this pupil with now + 7 days (his own «no» erases what the AI wrote). */
  consentWeekLater(studentId: string): void;
  /** «Forget the rules this teacher has accepted»: the signed-in teacher or developer meets `auth.terms` again. */
  forgetAcceptedTerms(): void;
  /** Buckets with their remaining time, for the "Limits" block. */
  listLimiters(): MockLimiterBucketInfo[];
  /** Age of the dataset and the re-seed setting. */
  datasetInfo(): MockDatasetInfo;
  /** Opt in / out of the automatic 24-hour re-seed (09 §2.2 item 1). */
  setAutoReseed(enabled: boolean): void;
}

/** Identifier that plays the role of the client IP in the login limiters (the device is one address). */
export const MOCK_CLIENT_IP = "mock-device";

export const DEFAULT_MOCK_LATENCY = { minMs: 200, maxMs: 600 } as const;

/** The pseudo-login that is always rate-limited and the user who can never change the password. */
export const PINNED_LOGIN = "locked@example.com";
export const PINNED_PASSWORD_USER_ID = "usr_egor";
/** The user whose realtime stream is always refused (two streams held by "other clients"). */
export const PINNED_REALTIME_USER_ID = "usr_igor";

/** Control values of a freshly seeded store. `latency` may be overridden by the client options. */
export function defaultMockControls(latency: { minMs: number; maxMs: number } = DEFAULT_MOCK_LATENCY): MockControls {
  return {
    latency: { minMs: latency.minMs, maxMs: latency.maxMs },
    forceNextError: null,
    nextCheckOutcome: null,
    checkQueueFull: false,
    nextPlanOutcome: null,
    planQueueFull: false,
    limiterPins: [
      { scope: "login:ip-login", identifier: `${MOCK_CLIENT_IP}:${PINNED_LOGIN}`, retryAfterMs: 420_000 },
      { scope: "profile:password-update", identifier: PINNED_PASSWORD_USER_ID },
    ],
    externalRealtimeConnections: { [PINNED_REALTIME_USER_ID]: 2 },
    boardScript: true,
    availabilityEnabled: true,
    telegramConfigured: true,
    availabilityOutcome: "up",
    telegramOutcome: "direct",
    videoServer: "ok",
    callScript: true,
    callCrowd: false,
    callNextJoin: null,
    callDevices: { camera: null, mic: null },
    parentAnswer: "withAi",
  };
}
