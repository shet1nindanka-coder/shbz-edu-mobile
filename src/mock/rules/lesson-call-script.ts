/**
 * The scripted people of a demo video call [MOBILE] (docs/spec/95-sync-lesson-call.md §3.5.7; 96 R10).
 *
 * The other participants are simulated until LiveKit arrives together with the server (owner 23.12.2026), so that one
 * phone shows everything a call has: people come and leave, take turns to speak, turn a camera on and off, show the
 * screen, lose the connection for a while. They obey the leader: a muted one stays muted for a while, a removed one is
 * gone until he is let back.
 *
 * - **Who** is decided by the caller (`rules/lesson-call.ts`): a `CallActor` per person with the moment he comes.
 *   Before somebody real joins, the room is `expectedInCall(actors, now)` — a pure function of the lesson and the
 *   clock, so the number on the button, the page and the room agree.
 * - **What they show** is never a person: a blackboard, a plot, the notebooks of the fixtures.
 * - **When**: every delay is a timer of the mock clock and every choice comes from one PRNG seeded by the lesson, so the
 *   same lesson joined at the same moment replays the same call.
 */
import type { LessonCallRole } from "@/domain/lesson-call";
import type { DemoCallPerson, DemoCallVideo } from "@/domain/lesson-call-demo";

import type { MockClock, MockTimer } from "../clock";

/** One person of the demo room, leaders first, then the students of the lesson by name, then the crowd. */
export type CallActor = {
  id: string;
  name: string;
  role: LessonCallRole;
  camera: DemoCallVideo;
  /** The moment he is in the room; null — he comes last, shortly after the viewer. */
  arrivesAt: number | null;
  /** Joins with the camera off and turns it on a little later. */
  shy: boolean;
  /** From another lesson: «Демо-данные» → the grid of twelve. */
  crowd: boolean;
  /** A leader removed him and has not let him back. */
  removed: boolean;
};

/** Timings of the script (mock clock), ms after the viewer joined where nothing else is said. */
export const CALL_SCRIPT_TIMINGS = {
  lateArrival: 3_000,
  firstTurn: 1_000,
  turnMin: 3_000,
  turnMax: 7_000,
  pauseMin: 1_000,
  pauseMax: 2_000,
  /** A student turns the microphone on this long before the first word. */
  micLead: 500,
  /** The share of the leader's turns. */
  leaderShare: 0.6,
  shyCameraOn: 12_000,
  screenAt: 30_000,
  screenFor: 25_000,
  cameraOffAt: 40_000,
  cameraOffFor: 15_000,
  leaveAt: 60_000,
  leaveFor: 15_000,
  weakMin: 50_000,
  weakMax: 70_000,
  weakFor: 12_000,
  /** A student muted by the leader does not take the word again for this long. */
  mutedFor: 20_000,
  /** Let back by the leader, he is in the room again after this. */
  returnAfter: 4_000,
  /** The states of «Демо-данные»: a weak link, a picture that has stopped. */
  emulatedFor: 20_000,
} as const;

const T = CALL_SCRIPT_TIMINGS;

/** What «Демо-данные» can do to the others. */
export type CallScriptEvent = "weakRemote" | "freeze" | "screenShare";

export interface MockCallScript {
  /** Everyone of the script who is in the room now. */
  people(): DemoCallPerson[];
  /** Another list of the lesson: who left it leaves the room, who came into it joins. */
  update(actors: readonly CallActor[]): void;
  /** False when he is not in the room. */
  mute(id: string): boolean;
  stopScreen(id: string): boolean;
  /** Out of the room until `allow`. */
  remove(id: string): void;
  allow(id: string): void;
  emulate(event: CallScriptEvent): void;
  stop(): void;
}

/** Everybody who is in the room before anyone real joins (and all the time while nobody real is in it). */
export function expectedInCall(actors: readonly CallActor[], now: number): CallActor[] {
  return actors.filter((actor) => !actor.removed && actor.arrivesAt !== null && actor.arrivesAt <= now);
}

/** FNV-1a of a string. */
export function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: a small deterministic PRNG in [0, 1). */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

type Live = CallActor & {
  present: boolean;
  micOn: boolean;
  speaking: boolean;
  cameraOn: boolean;
  screenOn: boolean;
  weak: boolean;
  frozen: boolean;
  mutedUntil: number;
};

export function createCallScript(input: {
  clock: MockClock;
  /** The lesson id: the same lesson plays the same call. */
  seed: string;
  actors: readonly CallActor[];
  /** The start of the lesson: the last one does not come before it. */
  startsAt: number;
  viewerRole: LessonCallRole;
  onChange(): void;
}): MockCallScript {
  const { clock, startsAt, onChange } = input;
  const rng = createRng(hashText(input.seed));
  const joinedAt = clock.now();
  const live = new Map<string, Live>();
  const timers = new Set<MockTimer>();
  /** Bumped by every turn and by everything that cuts one short: the timers of an older turn do nothing. */
  let turn = 0;
  let speaker: Live | null = null;
  /** In a pause the last one who spoke is still the large picture. */
  let lastSpeaker: Live | null = null;
  let stopped = false;

  const between = (min: number, max: number) => min + rng() * (max - min);
  const pick = <V>(values: readonly V[]): V | undefined => values[Math.floor(rng() * values.length)];
  const present = (filter: (actor: Live) => boolean = () => true) => [...live.values()].filter((actor) => actor.present && filter(actor));

  const after = (delayMs: number, work: () => void): void => {
    const timer = clock.setTimeout(() => {
      timers.delete(timer);
      if (!stopped) work();
    }, delayMs);
    timers.add(timer);
  };
  const at = (moment: number, work: () => void) => after(Math.max(0, moment - clock.now()), work);

  // ── coming and leaving

  function enter(actor: Live): void {
    if (actor.removed || actor.present) return;
    actor.present = true;
    actor.micOn = actor.role === "leader";
    onChange();
  }

  function exit(actor: Live): void {
    if (!actor.present) return;
    actor.present = false;
    actor.screenOn = false;
    if (speaker === actor) cutTurn();
    onChange();
  }

  function add(actor: CallActor): void {
    const next: Live = {
      ...actor,
      present: false,
      micOn: actor.role === "leader",
      speaking: false,
      cameraOn: !actor.shy,
      screenOn: false,
      weak: false,
      frozen: false,
      mutedUntil: 0,
    };
    live.set(actor.id, next);
    // The last one of the lesson never comes before the lesson itself.
    const moment = actor.arrivesAt ?? Math.max(joinedAt, startsAt) + T.lateArrival;
    if (moment <= clock.now()) next.present = !next.removed;
    else at(moment, () => enter(next));
  }

  // ── who speaks

  function cutTurn(): void {
    turn += 1;
    if (speaker) {
      speaker.speaking = false;
      if (speaker.role === "student") speaker.micOn = false;
    }
    speaker = null;
    const mine = turn;
    after(between(T.pauseMin, T.pauseMax), () => {
      if (mine === turn) nextTurn();
    });
  }

  function speak(actor: Live, forMs: number): void {
    if (speaker && speaker !== actor) {
      speaker.speaking = false;
      if (speaker.role === "student") speaker.micOn = false;
    }
    turn += 1;
    const mine = turn;
    speaker = lastSpeaker = actor;
    actor.micOn = true;
    onChange();
    after(actor.role === "leader" || actor.speaking ? 0 : T.micLead, () => {
      if (mine !== turn) return;
      actor.speaking = true;
      onChange();
    });
    after(forMs, () => {
      if (mine !== turn) return;
      cutTurn();
      onChange();
    });
  }

  function nextTurn(): void {
    const now = clock.now();
    const leaders = present((actor) => actor.role === "leader");
    const students = present((actor) => actor.role === "student" && actor.mutedUntil <= now);
    const wantsLeader = rng() < T.leaderShare;
    const group = (wantsLeader ? [leaders, students] : [students, leaders]).find((people) => people.length > 0);
    const next = group && pick(group);
    if (next) speak(next, between(T.turnMin, T.turnMax));
    else {
      const mine = turn;
      after(T.pauseMax, () => {
        if (mine === turn) nextTurn();
      });
    }
  }

  // ── the scenes

  /** A weak link or a stopped picture is noticed only on the large tile, so the person keeps the word for that time. */
  function trouble(actor: Live | undefined, kind: "weak" | "frozen", forMs: number): void {
    if (!actor) return;
    actor[kind] = true;
    if (actor.role === "leader" || actor.mutedUntil <= clock.now()) speak(actor, forMs);
    else onChange();
    after(forMs, () => {
      actor[kind] = false;
      onChange();
    });
  }

  function planWeakLinks(): void {
    after(between(T.weakMin, T.weakMax), () => {
      trouble(pick(present()), "weak", T.weakFor);
      planWeakLinks();
    });
  }

  function setScreen(actor: Live, on: boolean): void {
    actor.screenOn = on && actor.present;
    onChange();
  }

  function remove(id: string): void {
    const actor = live.get(id);
    if (!actor) return;
    actor.removed = true;
    exit(actor);
  }

  function allow(id: string): void {
    const actor = live.get(id);
    if (!actor?.removed) return;
    actor.removed = false;
    after(T.returnAfter, () => enter(actor));
  }

  for (const actor of input.actors) add(actor);
  after(T.firstTurn, nextTurn);
  after(T.shyCameraOn, () => {
    for (const actor of live.values()) if (actor.shy) actor.cameraOn = true;
    onChange();
  });
  if (input.viewerRole === "student") {
    after(T.screenAt, () => {
      const leader = present((actor) => actor.role === "leader")[0];
      if (!leader || leader.screenOn) return;
      setScreen(leader, true);
      after(T.screenFor, () => setScreen(leader, false));
    });
  }
  after(T.cameraOffAt, () => {
    const actor = pick(present((person) => person.role === "student" && person.cameraOn));
    if (!actor) return;
    actor.cameraOn = false;
    onChange();
    after(T.cameraOffFor, () => {
      actor.cameraOn = true;
      onChange();
    });
  });
  after(T.leaveAt, () => {
    const actor = pick(present((person) => person.role === "student"));
    if (!actor) return;
    exit(actor);
    after(T.leaveFor, () => enter(actor));
  });
  planWeakLinks();

  return {
    people: () =>
      present().map((actor) => ({
        id: actor.id,
        name: actor.name,
        role: actor.role,
        micOn: actor.micOn,
        speaking: actor.speaking,
        link: actor.weak ? "poor" : "good",
        camera: actor.cameraOn ? actor.camera : null,
        screen: actor.screenOn ? { key: "screen" } : null,
        frozen: actor.frozen,
      })),
    update(actors) {
      const next = new Map(actors.map((actor) => [actor.id, actor]));
      for (const actor of live.values()) {
        if (next.has(actor.id)) continue;
        exit(actor);
        live.delete(actor.id);
      }
      for (const actor of next.values()) {
        const known = live.get(actor.id);
        if (!known) {
          add(actor);
          onChange();
        } else if (actor.removed !== known.removed) {
          if (actor.removed) remove(actor.id);
          else allow(actor.id);
        }
      }
    },
    mute(id) {
      const actor = live.get(id);
      if (!actor?.present) return false;
      actor.mutedUntil = clock.now() + T.mutedFor;
      if (speaker === actor) cutTurn();
      actor.speaking = false;
      actor.micOn = false;
      onChange();
      return true;
    },
    stopScreen(id) {
      const actor = live.get(id);
      if (!actor?.present) return false;
      setScreen(actor, false);
      return true;
    },
    remove,
    allow,
    emulate(event) {
      if (event === "screenShare") {
        const actor = present()[0];
        if (actor) setScreen(actor, !actor.screenOn);
        return;
      }
      // The large one is the person who speaks, or has spoken last; before the first word — the leader.
      trouble(lastSpeaker?.present ? lastSpeaker : present()[0], event === "freeze" ? "frozen" : "weak", T.emulatedFor);
    },
    stop() {
      stopped = true;
      for (const timer of timers) timer.cancel();
      timers.clear();
    },
  };
}
