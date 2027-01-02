/**
 * The ONE mock dataset (docs/spec/09-data-i18n-math.md §2 as extended by 90-addendum-6 §6 – §8):
 * `buildFixtures(t0)` returns a complete store snapshot whose every timestamp is an offset from `t0`.
 *
 * Order matters: lessons first (their results are mirrored onto the statuses chronologically) and their boards,
 * then the pinned progress rows, then the homeworks (whose deadlines are mirrored onto the status rows at the end).
 */
import { aiMode, isEraseDue } from "@/domain/consent";

import { defaultMockControls } from "../controls";
import { answersOf, eraseAiTraces } from "../rules/consent";
import { MOCK_STORE_VERSION, type MockSnapshot } from "../store/schema";
import { MockStore } from "../store/store";
import { addBoards } from "./boards";
import { FixtureBuilder } from "./builder";
import { addCalls } from "./calls";
import { addConsents, type ConsentFixtures } from "./consents";
import { addContent } from "./content";
import { addDrafts } from "./drafts";
import { addHomeworks } from "./homeworks";
import { addJournal, defaultSiteSettings } from "./journal";
import { addLessons } from "./lessons";
import { buildMockMonitor } from "./monitor";
import { addNotifications } from "./notifications";
import { addPeople } from "./people";
import { addProgress } from "./progress";

/**
 * Bump whenever the fixture rows change: a dataset stored on a device by an older build is then replaced
 * at the next start instead of living on until the 24-hour re-seed.
 */
export const FIXTURES_REVISION = 13;

export type BuildFixturesOptions = {
  /** `store.meta.generation` of the new dataset (the previous one + 1 on a reset). */
  generation?: number;
  /** Default latency of a fresh dataset (tests pass `{ minMs: 0, maxMs: 0 }`). */
  latency?: { minMs: number; maxMs: number };
  /** Whether the automatic 24-hour re-seed stays enabled. */
  autoReseed?: boolean;
  /** The answers about the AI: every state (default), or `"all"` — a parent has allowed it for everybody (consents.ts). */
  consents?: ConsentFixtures;
};

/** Builds the freshly seeded dataset anchored at `t0` (epoch ms). Pure and deterministic. */
export function buildFixtures(t0: number, options: BuildFixturesOptions = {}): MockSnapshot {
  const b = new FixtureBuilder(t0);

  addPeople(b);
  addContent(b);
  addLessons(b);
  addBoards(b);
  addProgress(b);
  addHomeworks(b);
  addDrafts(b);
  addCalls(b);
  addNotifications(b);
  addJournal(b);
  addConsents(b, options.consents);
  b.finishStatuses();

  const snapshot: MockSnapshot = {
    meta: {
      version: MOCK_STORE_VERSION,
      t0,
      fixtures: FIXTURES_REVISION,
      generation: options.generation ?? 1,
      idCounter: 0,
      autoReseed: options.autoReseed ?? true,
    },
    // The site's default is «off» (`defaultSiteSettings`, the fallback of an unknown value); the demo shows the calls (96 R8).
    // Thirty checks of homework an hour are the setting of this school, not a new default (102 · 10.3): with the site's ten a pupil who photographed his
    // homework number by number was stopped for an hour. More would also raise his share of the day (`studentHomeworkDailyLimit`).
    settings: { ...defaultSiteSettings(), lessonCallsMode: "all", aiPerStudentHourlyLimit: 30 },
    controls: defaultMockControls(options.latency),
    monitor: buildMockMonitor(b),
    tables: b.tables,
  };
  if (options.consents === "all") return snapshot;

  // What a «no» has erased on the server is not in the rows either (100 §9): the rule itself does it, so they cannot disagree.
  const store = new MockStore(snapshot);
  for (const student of store.users.by("role", "STUDENT")) {
    const rows = answersOf(store, student.id);
    if (isEraseDue(rows, new Date(t0)) || aiMode(rows) === "ask") eraseAiTraces(store, student.id, rows);
  }
  return store.snapshot();
}

export { FixtureBuilder, PHOTO_ASSETS } from "./builder";
export type { ConsentFixtures } from "./consents";
export { DEMO_PASSWORDS, TOPIC, USER, WEAK_DEMO_PASSWORD, numberId, userKey } from "./ids";
export { defaultSiteSettings } from "./journal";
export { PLAN_ERROR_LEGACY_EMPTY } from "./lessons";
export { DEMO_PERSONAS } from "./personas";
export type { DemoPersona } from "./personas";
export { MOCK_COVERAGE } from "./coverage";
export type { MockCoverageRow, MockStateKind } from "./coverage";
