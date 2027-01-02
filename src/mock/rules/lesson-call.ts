/**
 * The lesson video calls on the mock store — `ctx.lessonCalls` (docs/spec/95-sync-lesson-call.md §3.5; 96 R6, R9, R10).
 * Not `calls` — those are the parent calls.
 *
 * The port of the site's server side of a call, `lib/lesson-call-server.ts` (access, passes, moderation, the sweep), over a
 * room that lives in memory: the real person of this device plus the scripted people of `lesson-call-script.ts`. As on
 * the site nothing of a call is stored but `LessonParticipant.callRemovedAt`; nobody creates a call and nobody deletes it —
 * it follows from the lesson.
 */
import type {
  Lesson,
  LessonCallFailureReport,
  LessonCallModeration,
  LessonCallPage,
  LessonCallParticipant,
  LessonCallPass,
  LessonCallPhase,
  LessonCallRole,
  LessonCallView,
  LessonParticipant,
} from "@/api/types";
import {
  LESSON_CALL_MAX_PARTICIPANTS,
  LESSON_CALL_MAX_STUDENTS,
  callIntruders,
  callUserId,
  hasCallSeat,
  isCallRemovalActive,
  lessonCallPhase,
  lessonCallRoomName,
  lessonCallWindow,
  lessonCallsEnabled,
  parseCallFailure,
} from "@/domain/lesson-call";
import type { DemoCallBackend, DemoCallConnection, DemoCallEvent, DemoCallPerson, DemoCallVideoKey } from "@/domain/lesson-call-demo";
import { deriveLessonStatus } from "@/domain/lesson-status";
import { MINUTE_MS } from "@/domain/moscow-time";

import type { MockTimer } from "../clock";
import type { MockCallEvent } from "../controls";
import type { MockUser } from "../store/schema";
import type { MockAudit } from "./audit";
import type { MockCore } from "./core";
import { CALL_SWEEP_REF, MOCK_TIMINGS, type MockJobs } from "./jobs";
import { createCallScript, expectedInCall, hashText, type CallActor, type MockCallScript } from "./lesson-call-script";
import { compareByName, type MockQueries } from "./queries";

/** Mock clock, ms. */
export const CALL_ROOM_TIMINGS = {
  /** A pass is for entering only; its seat is kept as long (the site's `TOKEN_TTL_SEC`). */
  passMs: 90_000,
  /** From the pass to the first picture. */
  mediaConnectMs: 700,
  /** How soon a connection notices that the device went offline. */
  linkCheckMs: 1_000,
  /** «Связь прервалась»: entering works again after this. */
  dropMs: 5_000,
  /** The others stay in the room while the viewer is getting his connection back (the engine tries for about two minutes). */
  awayMs: 130_000,
  /** «Звонок открыт на другом устройстве»: that other device leaves by itself after this. */
  elsewhereMs: 60_000,
  /** A weak own link of «Демо-данные». */
  weakOwnMs: 20_000,
  /** The primary leader and the first student are in the room this long before the start. */
  leaderEarlyMs: 10 * MINUTE_MS,
  studentEarlyMs: 5 * MINUTE_MS,
} as const;

/** One reason of one person on one lesson: a journal row in 5 minutes at most (the site's `REPORT_COOLDOWN_MS`). */
const REPORT_COOLDOWN_MS = 5 * MINUTE_MS;

const ID = /^[A-Za-z0-9_-]{1,64}$/;
/** The site's `parseClientId`. */
const DEVICE = /^[A-Za-z0-9_-]{4,40}$/;
const MODERATIONS: readonly LessonCallModeration[] = ["mute", "stopScreen", "remove", "allow"];
const NOTEBOOKS = 8;

/** The caller's place in the call of a lesson (the site's `LessonCallAccess`). */
export type MockCallAccess = {
  lesson: Lesson;
  role: LessonCallRole;
  phase: LessonCallPhase;
  /** The switch of the panel, the lesson's leaders and the video server (`controls.videoServer !== "off"`). */
  enabled: boolean;
};

export interface MockLessonCalls extends DemoCallBackend {
  /** Access + switch + phase; null = 404. */
  access(user: MockUser, lessonId: string): MockCallAccess | null;
  /** Calls are on for a lesson these people lead: `callsEnabled` of the forms and `callSeatsShort` of the schedule (100 R30). */
  isOnFor(leaderIds: readonly string[]): boolean;
  /** `call` of the lesson DTOs: null when calls are not enabled for the lesson. */
  view(user: MockUser, lesson: Lesson): LessonCallView | null;
  page(user: MockUser, lessonId: string): LessonCallPage;
  issuePass(user: MockUser, lessonId: string, input: { device: string; takeover: boolean }): LessonCallPass;
  moderate(user: MockUser, lessonId: string, input: { userId: string; action: LessonCallModeration }): void;
  report(user: MockUser, lessonId: string, input: LessonCallFailureReport): void;
  /** The lesson is over or gone: everybody is disconnected, the seats are forgotten (`finishLesson`, a deleted lesson). */
  close(lessonId: string): void;
  /**
   * Checks the room of one lesson (all of them without an id): the lesson has another time, people left it or lost
   * their sign-in, the switch was turned. After `scheduleLesson`, at `closesAt` and by the `callSweep` job.
   */
  sync(lessonId?: string): void;
  /** Somebody of the lesson has come into the class or was marked: he is in the call from now on, or out of it. */
  refresh(lessonId: string): void;
  /** Ends the person's place in any call: a password change or reset, a deleted account. */
  removeUser(userId: string): void;
  /** For the tile of the developer's panel. */
  running(): { calls: number; people: number };
  /**
   * [MOBILE addition to 95 §3.5] An event of the Demo data screen (`MockControlActions.callEvent`) for the call of the
   * signed-in user; false when he is not in one.
   */
  emulate(event: MockCallEvent): boolean;
  /** Ends every room and timer (client disposal, dataset replaced). */
  dispose(): void;
}

export type MockLessonCallDeps = {
  q: MockQueries;
  audit: MockAudit;
  jobs: MockJobs;
  /** False while the device is offline: `connect` rejects, an open connection drops within a second. */
  isOnline: () => boolean;
  /** The display title of a lesson (`ctx.titles.lesson`, 94 R1). */
  title: (lesson: Lesson) => string;
  /** The signed-in user of the device — whose call the Demo data screen drives. */
  currentUser: () => MockUser | null;
  /** A pass marks a student present at the lesson (`ctx.lessons.notePresence`, 96 R12); never the scripted people. */
  notePresence: (userId: string, lessonId: string) => void;
};

/** A real person in a room: the user of this device (a test may bring several). */
type Connection = {
  user: Pick<MockUser, "id" | "name">;
  role: LessonCallRole;
  device: string;
  micOn: boolean;
  cameraOn: boolean;
  listeners: Set<(event: DemoCallEvent) => void>;
};

type Room = {
  lessonId: string;
  /** Seats promised to passes that have not been used yet. */
  seats: Map<string, { role: LessonCallRole; until: number }>;
  connections: Map<string, Connection>;
  /** «Звонок открыт на другом устройстве» of «Демо-данные»: the call the person has there. */
  elsewhere: Map<string, { role: LessonCallRole; name: string; until: number }>;
  /** Crowd people a leader has removed: they have no row of the lesson to keep it in. */
  crowdRemoved: Map<string, number>;
  script: MockCallScript | null;
  /** The switches of «Демо-данные» the script was cast with: turning one shows at once. */
  cast: string;
  /** The students who were in the room when the lesson began: nobody drops out of a running call because of the bell. */
  stayed: ReadonlySet<string>;
  /** The last real person: he is never among the scripted ones, also while his link is broken. */
  viewerId: string | null;
  /** End of the call by the schedule, the check of the link, the end of the wait for a broken link. */
  closing: MockTimer | null;
  /** The start of the lesson. */
  opening: MockTimer | null;
  watching: MockTimer | null;
  waiting: MockTimer | null;
};

export function createLessonCallRooms(core: MockCore, deps: MockLessonCallDeps): MockLessonCalls {
  const { store, clock, errors } = core;
  const { q, audit, jobs } = deps;
  const T = CALL_ROOM_TIMINGS;
  const rooms = new Map<string, Room>();
  const passes = new Map<string, { userId: string; lessonId: string; device: string; role: LessonCallRole; until: number }>();
  /** Passes whose media will not connect: «network» of «Демо-данные». */
  const blocked = new Set<string>();
  let passNo = 0;
  /** Nobody can enter before this moment: the link of the device is broken («Демо-данные»). */
  let brokenUntil = 0;

  // ───────────────────────────── the lesson: access, window, people ─────────────────────────────

  const isRemoved = (participant: LessonParticipant) =>
    isCallRemovalActive(participant.callRemovedAt ? new Date(participant.callRemovedAt) : null, core.now());

  const isOnFor = (leaderIds: readonly string[]) => store.controls.videoServer !== "off" && lessonCallsEnabled(store.settings, leaderIds);
  const isEnabled = (lesson: Lesson) => isOnFor(q.leaderIds(lesson));

  function access(user: MockUser, lessonId: string): MockCallAccess | null {
    const lesson = ID.test(lessonId) ? store.lessons.get(lessonId) : undefined;
    if (!lesson || lesson.kind !== "LESSON") return null;
    if (user.role === "TEACHER" && !q.isLessonLedBy(lesson, user.id)) return null;
    // A pending request to join is not a place in the lesson; an approved one is, at once.
    if (user.role === "STUDENT" && !participantOf(lessonId, user.id)) return null;
    const role: LessonCallRole = user.role === "STUDENT" ? "student" : "leader";
    return { lesson, role, phase: lessonCallPhase(lesson, role, core.now()), enabled: isEnabled(lesson) };
  }

  function participantOf(lessonId: string, studentId: string): LessonParticipant | undefined {
    return store.participants.by("lessonId", lessonId).find((row) => row.studentId === studentId);
  }

  const windowOf = (lesson: Lesson, role: LessonCallRole) => {
    const window = lessonCallWindow(lesson, role);
    return { opensAt: window?.opensAt.toISOString() ?? null, closesAt: window?.closesAt.toISOString() ?? null };
  };

  /** The site's `resolveLessonCallRequest`: 404 → switch → leader → window. The session and the limit come before. */
  function resolve(user: MockUser, lessonId: string, options: { open?: boolean; leader?: boolean } = {}): MockCallAccess {
    const found = access(user, lessonId);
    if (!found) throw errors.notFound("lessonNotFound");
    if (!found.enabled) errors.fail({ status: 409, code: "lessonCallDisabled", message: (d) => d.apiCommon.lessonCall.disabled });
    if (options.leader && found.role !== "leader") {
      errors.fail({ status: 403, code: "lessonCallLeaderOnly", message: (d) => d.apiCommon.lessonCall.leaderOnly });
    }
    if (options.open && found.phase === "closed") throw closedError();
    if (options.open && found.phase === "upcoming") {
      errors.fail({ status: 409, code: "lessonCallNotOpenYet", message: (d) => d.apiCommon.lessonCall.notOpenYet });
    }
    if (options.open && found.phase === "unscheduled") {
      errors.fail({ status: 409, code: "lessonCallUnscheduled", message: (d) => d.apiCommon.lessonCall.unscheduled });
    }
    return found;
  }

  const closedError = () => errors.make({ status: 410, code: "lessonCallClosed", message: (d) => d.apiCommon.lessonCall.closed });
  const removedError = () => errors.make({ status: 409, code: "lessonCallRemoved", message: (d) => d.apiCommon.lessonCall.removed });
  const elsewhereError = () => errors.make({ status: 409, code: "lessonCallElsewhere", message: (d) => d.apiCommon.lessonCall.elsewhere });
  const fullError = () => errors.make({ status: 409, code: "lessonCallFull", message: (d) => d.apiCommon.lessonCall.full });
  const serverDownError = () => errors.make({ status: 503, code: "lessonCallServerDown", message: (d) => d.apiCommon.lessonCall.serverDown });

  /**
   * The scripted people of a lesson, `without` the real ones (95 §3.5.7): its leaders — but not a co-leader whose own
   * lesson runs right now (96 R10) —, its students by name, and with `callCrowd` as many others as the room takes. The
   * first student holds the notebook sideways, the second one comes without the camera, the last one comes late.
   *
   * Once the lesson has begun only those who are in the class are in its call. On the real server a pass marks a student
   * present, so the two never disagree; the scripted people never enter the lesson (96 R12), and one talked in the call while the
   * class said «не в классе 28 минут».
   */
  function actorsOf(lesson: Lesson, without: ReadonlySet<string>): CallActor[] {
    if (!store.controls.callScript || !lesson.startsAt) return [];
    const start = Date.parse(lesson.startsAt);
    const started = core.now() >= start;
    const stayed = rooms.get(lesson.id)?.stayed;
    const leaders = q
      .leaderIds(lesson)
      .filter((id) => !without.has(id) && (id === lesson.teacherId || !leadsAnotherLessonNow(id, lesson.id)))
      .flatMap((id) => q.user(id) ?? []);
    // The same notebook for everyone who looks: the whole list is numbered, the viewer included.
    const members = store.participants
      .by("lessonId", lesson.id)
      // SPEC-GAP: the teacher has marked him absent or excused, so he is not in the call either.
      .filter((row) => row.attendance !== "ABSENT" && row.attendance !== "EXCUSED")
      .flatMap((row) => {
        const user = q.student(row.studentId);
        const inClass = row.joinedAt !== null || row.attendance === "PRESENT" || row.attendance === "LATE";
        return user ? [{ user, removed: isRemoved(row), comes: !started || inClass || Boolean(stayed?.has(user.id)) }] : [];
      })
      .sort((left, right) => compareByName(left.user, right.user));
    const notebooks = notebooksOf(members.map(({ user }) => user.id));
    const students = members.filter(({ user, comes }) => comes && !without.has(user.id));
    // A moment after the bell: by then it is known who comes at all (`watchStart`).
    const onTime = started ? start : start + 1;

    const actors: CallActor[] = leaders.map((user, index) => ({
      id: user.id,
      name: user.name,
      role: "leader",
      camera: { key: "room" },
      arrivesAt: index === 0 ? start - T.leaderEarlyMs : start,
      shy: false,
      crowd: false,
      removed: false,
    }));
    students.forEach(({ user, removed }, index) => {
      const last = students.length > 1 && index === students.length - 1;
      actors.push({
        id: user.id,
        name: user.name,
        role: "student",
        camera: { key: notebooks.get(user.id) ?? "photo1", ...(index === 0 ? { sideways: true } : {}) },
        arrivesAt: last ? null : index === 0 ? start - T.studentEarlyMs : onTime,
        shy: index === 1,
        crowd: false,
        removed,
      });
    });
    if (store.controls.callCrowd) {
      const inLesson = new Set(members.map(({ user }) => user.id));
      const crowdRemoved = rooms.get(lesson.id)?.crowdRemoved;
      for (const user of q.allStudents()) {
        if (inLesson.has(user.id) || without.has(user.id) || participantOf(lesson.id, user.id)) continue;
        const removedAt = crowdRemoved?.get(user.id);
        actors.push({
          id: user.id,
          name: user.name,
          role: "student",
          camera: { key: notebookOf(user.id) },
          arrivesAt: start,
          shy: false,
          crowd: true,
          removed: isCallRemovalActive(removedAt === undefined ? null : new Date(removedAt), core.now()),
        });
      }
    }

    // Twelve with the real ones, and a seat for a student is always left.
    let seats = LESSON_CALL_MAX_PARTICIPANTS - Math.max(1, without.size);
    let studentSeats = LESSON_CALL_MAX_STUDENTS - [...without].filter((id) => q.student(id)).length;
    return actors.filter((actor) => {
      if (seats <= 0 || (actor.role === "student" && studentSeats <= 0)) return false;
      seats -= 1;
      if (actor.role === "student") studentSeats -= 1;
      return true;
    });
  }

  function leadsAnotherLessonNow(teacherId: string, lessonId: string): boolean {
    return store.lessons
      .by("teacherId", teacherId)
      .some((row) => row.id !== lessonId && row.kind === "LESSON" && deriveLessonStatus(row, core.now()) === "ACTIVE");
  }

  /**
   * The name of a person of the call as the viewer reads it (102, call-names): a PUPIL reads the other pupils as on the whiteboard of this lesson,
   * «Артём К.», and the leaders whole, as every page of his calls his teacher; the staff read whole names. Made at every read: who is let in or removed
   * in between changes what «Анна К.» has to say.
   */
  const nameFor = (lessonId: string, viewerId: string | null, person: Pick<LessonCallParticipant, "id" | "name" | "role">): string =>
    person.role === "student" && q.student(viewerId) ? q.shortNameIn(lessonId, person) : person.name;

  /** Who is in the call now, leaders first, then by the whole name; `viewer` is never shown as a scripted person. */
  function peopleIn(lesson: Lesson, viewerId: string | null): LessonCallParticipant[] {
    const room = rooms.get(lesson.id);
    const people = new Map<string, LessonCallParticipant>();
    for (const [id, { user, role }] of room?.connections ?? []) people.set(id, { id, name: user.name, role });
    for (const [id, place] of room?.elsewhere ?? []) {
      if (place.until > core.now() && !people.has(id)) people.set(id, { id, name: place.name, role: place.role });
    }
    const scripted = room?.script
      ? room.script.people()
      : expectedInCall(actorsOf(lesson, new Set([...people.keys(), ...(viewerId ? [viewerId] : [])])), core.now());
    for (const { id, name, role } of scripted) if (id !== viewerId && !people.has(id)) people.set(id, { id, name, role });
    return [...people.values()]
      .sort((left, right) => Number(right.role === "leader") - Number(left.role === "leader") || compareByName(left, right))
      .map((person) => ({ ...person, name: nameFor(lesson.id, viewerId, person) }));
  }

  // ───────────────────────────── the room ─────────────────────────────

  function roomOf(lessonId: string): Room {
    let room = rooms.get(lessonId);
    if (!room) {
      room = {
        lessonId,
        seats: new Map(),
        connections: new Map(),
        elsewhere: new Map(),
        crowdRemoved: new Map(),
        script: null,
        cast: "",
        stayed: new Set(),
        viewerId: null,
        closing: null,
        opening: null,
        watching: null,
        waiting: null,
      };
      rooms.set(lessonId, room);
    }
    return room;
  }

  const emitTo = (connection: Connection, event: DemoCallEvent) => [...connection.listeners].forEach((listener) => listener(event));

  function announcePeople(room: Room): void {
    for (const connection of room.connections.values()) emitTo(connection, { type: "people" });
  }

  function stopScript(room: Room): void {
    room.script?.stop();
    room.script = null;
    room.opening?.cancel();
    room.opening = null;
    room.waiting?.cancel();
    room.waiting = null;
  }

  /** Nobody real is in the room: its timers stop, and the script does, unless the viewer's link is only broken. */
  function leaveEmpty(room: Room, comingBack: boolean): void {
    if (room.connections.size > 0) return;
    room.closing?.cancel();
    room.watching?.cancel();
    room.closing = room.watching = null;
    if (!comingBack) stopScript(room);
    else {
      room.waiting?.cancel();
      room.waiting = clock.setTimeout(() => stopScript(room), T.awayMs);
    }
  }

  /** The connection is over; the engine hears why. */
  function end(room: Room, userId: string, reason: Extract<DemoCallEvent, { type: "disconnected" }>["reason"]): void {
    const connection = room.connections.get(userId);
    if (!connection) return;
    room.connections.delete(userId);
    leaveEmpty(room, reason === "network");
    emitTo(connection, { type: "disconnected", reason });
    connection.listeners.clear();
    announcePeople(room);
  }

  const realIds = (room: Room) => new Set([...room.connections.keys(), ...(room.viewerId ? [room.viewerId] : [])]);
  const castNow = () => `${store.controls.callScript} ${store.controls.callCrowd}`;

  /** The people of the lesson as they are now, for a script that is already playing. */
  function refreshScript(room: Room, lesson: Lesson): void {
    if (!room.script) return;
    room.cast = castNow();
    room.script.update(actorsOf(lesson, realIds(room)));
  }

  /** Every second: is the device still online, are the scripted people still the ones «Демо-данные» asks for. */
  function watchLink(room: Room): void {
    room.watching?.cancel();
    room.watching = clock.setTimeout(() => {
      if (!deps.isOnline()) {
        for (const id of [...room.connections.keys()]) end(room, id, "network");
        return;
      }
      const lesson = store.lessons.get(room.lessonId);
      if (lesson && room.cast !== castNow()) refreshScript(room, lesson);
      watchLink(room);
    }, T.linkCheckMs);
  }

  /** The lesson begins: who is in the room stays, of the others only those come who are in the class. */
  function watchStart(room: Room, lesson: Lesson): void {
    room.opening?.cancel();
    room.opening = null;
    const start = Date.parse(lesson.startsAt ?? "");
    if (!(start > core.now())) return;
    room.opening = clock.setTimeout(() => {
      const row = store.lessons.get(room.lessonId);
      room.stayed = new Set(room.script?.people().map((person) => person.id));
      if (row) refreshScript(room, row);
    }, start - core.now());
  }

  function watchEnd(room: Room, lesson: Lesson): void {
    room.closing?.cancel();
    const closesAt = lessonCallWindow(lesson, "leader")?.closesAt.getTime() ?? core.now();
    room.closing = clock.setTimeout(() => sync(room.lessonId), Math.max(0, closesAt - core.now()));
  }

  function planSweep(): void {
    if (jobs.pending(CALL_SWEEP_REF, "callSweep").length === 0) jobs.schedule("callSweep", CALL_SWEEP_REF, MOCK_TIMINGS.callSweepMs);
  }

  function peopleFor(room: Room, viewerId: string): DemoCallPerson[] {
    const others = [...room.connections.values()]
      .filter((connection) => connection.user.id !== viewerId)
      .map(
        ({ user, role, micOn, cameraOn }): DemoCallPerson => ({
          id: user.id,
          name: user.name,
          role,
          micOn,
          speaking: false,
          link: "good",
          camera: cameraOn ? { key: role === "leader" ? "room" : notebookOf(user.id) } : null,
          screen: null,
          frozen: false,
        }),
      );
    const real = new Set([viewerId, ...others.map((person) => person.id)]);
    return [...others, ...(room.script?.people() ?? []).filter((person) => !real.has(person.id))].map((person) => ({
      ...person,
      name: nameFor(room.lessonId, viewerId, person),
    }));
  }

  async function connect(lessonId: string, pass: LessonCallPass): Promise<DemoCallConnection> {
    await clock.sleep(T.mediaConnectMs);
    if (!deps.isOnline() || core.now() < brokenUntil || blocked.delete(pass.token)) throw errors.network();
    // Used, expired, taken back by a closed call or a removal: the media server lets nobody in and does not say why.
    const grant = passes.get(pass.token);
    passes.delete(pass.token);
    const lesson = store.lessons.get(lessonId);
    const user = grant && q.user(grant.userId);
    if (!grant || !lesson || !user || grant.lessonId !== lessonId || grant.until <= core.now()) throw errors.network();

    const room = roomOf(lessonId);
    // The same person again: the older connection gives way, whatever device it is on.
    end(room, user.id, "moved");
    room.elsewhere.delete(user.id);
    room.seats.delete(user.id);
    const connection: Connection = {
      user: { id: user.id, name: user.name },
      role: grant.role,
      device: grant.device,
      micOn: false,
      cameraOn: false,
      listeners: new Set(),
    };
    room.connections.set(user.id, connection);
    if (room.viewerId !== user.id && room.connections.size === 1) stopScript(room);
    room.viewerId = user.id;
    room.waiting?.cancel();
    room.waiting = null;
    watchStart(room, lesson);
    if (room.script) refreshScript(room, lesson);
    else {
      room.cast = castNow();
      room.script = createCallScript({
        clock,
        seed: lessonId,
        actors: actorsOf(lesson, realIds(room)),
        startsAt: lesson.startsAt ? Date.parse(lesson.startsAt) : core.now(),
        viewerRole: grant.role,
        onChange: () => announcePeople(room),
      });
    }
    watchLink(room);
    watchEnd(room, lesson);
    planSweep();
    announcePeople(room);

    return {
      me: { id: user.id, name: user.name },
      people: () => peopleFor(room, user.id),
      update(me) {
        connection.micOn = me.micOn;
        connection.cameraOn = me.cameraOn;
      },
      subscribe(listener) {
        connection.listeners.add(listener);
        return () => {
          connection.listeners.delete(listener);
        };
      },
      disconnect() {
        connection.listeners.clear();
        if (room.connections.get(user.id) !== connection) {
          // Left while the link was broken: nobody is coming back.
          if (room.viewerId === user.id && room.connections.size === 0) stopScript(room);
          return;
        }
        room.connections.delete(user.id);
        leaveEmpty(room, false);
        announcePeople(room);
      },
    };
  }

  // ───────────────────────────── the end ─────────────────────────────

  function close(lessonId: string): void {
    for (const [token, pass] of passes) if (pass.lessonId === lessonId) passes.delete(token);
    const room = rooms.get(lessonId);
    if (!room) return;
    for (const id of [...room.connections.keys()]) end(room, id, "finished");
    stopScript(room);
    leaveEmpty(room, false);
    rooms.delete(lessonId);
  }

  /** The site's `syncLessonCalls`: closes the calls whose time is over, removes the people who are not in the lesson. */
  function sync(onlyLessonId?: string): void {
    const now = core.now();
    for (const [token, pass] of passes) if (pass.until <= now) passes.delete(token);
    for (const lessonId of onlyLessonId === undefined ? [...rooms.keys()] : [onlyLessonId]) {
      const room = rooms.get(lessonId);
      if (!room) continue;
      const lesson = store.lessons.get(lessonId);
      if (!lesson || lesson.kind !== "LESSON" || lessonCallPhase(lesson, "leader", now) !== "open" || !isEnabled(lesson)) {
        close(lessonId);
        continue;
      }
      const participants = store.participants.by("lessonId", lessonId);
      const people = [...room.connections.keys()].map((id) => ({ id, identity: id }));
      const intruders = callIntruders(people, {
        leaderIds: q.leaderIds(lesson),
        studentIds: lessonCallPhase(lesson, "student", now) === "open" ? participants.map((row) => row.studentId) : [],
        removedIds: participants.filter(isRemoved).map((row) => row.studentId),
        developerIds: people.filter(({ id }) => q.user(id)?.role === "DEVELOPER").map(({ id }) => id),
        signedInIds: people.filter(({ id }) => store.sessions.by("userId", id).some((row) => Date.parse(row.expiresAt) > now)).map(({ id }) => id),
      });
      for (const { id } of intruders) end(room, id, "removed");
      if (room.connections.size > 0) watchEnd(room, lesson);
      if (room.script) watchStart(room, lesson);
      refreshScript(room, lesson);
    }
  }

  jobs.handle("callSweep", () => {
    sync();
    if ([...rooms.values()].some((room) => room.connections.size > 0)) planSweep();
  });

  function takeSeat(room: Room, user: MockUser, role: LessonCallRole, lesson: Lesson): void {
    const now = core.now();
    for (const [id, seat] of room.seats) if (seat.until <= now) room.seats.delete(id);
    const others = new Map<string, { role: LessonCallRole }>();
    for (const person of peopleIn(lesson, user.id)) others.set(person.id, person);
    for (const [id, seat] of room.seats) others.set(id, seat);
    others.delete(user.id);
    if (!hasCallSeat(role, [...others.values()])) throw fullError();
    room.seats.set(user.id, { role, until: now + T.passMs });
  }

  const removedOf = (lesson: Lesson): { id: string; name: string }[] =>
    [
      ...store.participants
        .by("lessonId", lesson.id)
        .filter(isRemoved)
        .map((row) => ({ id: row.studentId, at: Date.parse(row.callRemovedAt ?? "") })),
      ...[...(rooms.get(lesson.id)?.crowdRemoved ?? [])].map(([id, at]) => ({ id, at })),
    ]
      .sort((left, right) => left.at - right.at)
      .flatMap(({ id }) => {
        const user = q.user(id);
        return user ? [{ id, name: user.name }] : [];
      });

  return {
    access,
    isOnFor,
    view(user, lesson) {
      const found = access(user, lesson.id);
      return found?.enabled ? { role: found.role, phase: found.phase, ...windowOf(lesson, found.role) } : null;
    },
    page(user, lessonId) {
      const found = access(user, lessonId);
      if (!found) throw errors.notFound("lessonNotFound");
      const { lesson, role, phase, enabled } = found;
      const open = enabled && phase === "open";
      const room = rooms.get(lessonId);
      const mine = participantOf(lessonId, user.id);
      const away = room?.elsewhere.get(user.id);
      return {
        role,
        phase,
        ...windowOf(lesson, role),
        serverNow: core.nowIso(),
        lessonId,
        title: deps.title(lesson),
        enabled,
        people: open && store.controls.videoServer === "ok" ? peopleIn(lesson, user.id) : [],
        myDevice: open ? (room?.connections.get(user.id)?.device ?? (away && away.until > core.now() ? "elsewhere" : null)) : null,
        removed: enabled && role === "leader" ? removedOf(lesson) : [],
        blocked: enabled && role === "student" && mine !== undefined && isRemoved(mine),
      };
    },
    issuePass(user, lessonId, { device, takeover }) {
      const { lesson, role } = resolve(user, lessonId, { open: true });
      if (!DEVICE.test(device)) throw errors.invalidData();
      const armed = store.controls.callNextJoin;
      if (armed) store.patchControls({ callNextJoin: null });
      if (armed === "closed") throw closedError();
      if (store.controls.videoServer === "down") throw serverDownError();
      const mine = participantOf(lessonId, user.id);
      if (armed === "removed" || (role === "student" && mine && isRemoved(mine))) throw removedError();
      const room = roomOf(lessonId);
      const other = room.connections.get(user.id);
      const away = room.elsewhere.get(user.id);
      const isElsewhere = armed === "elsewhere" || (other && other.device !== device) || (away && away.until > core.now());
      if (isElsewhere && !takeover) throw elsewhereError();
      if (armed === "full") throw fullError();
      takeSeat(room, user, role, lesson);
      deps.notePresence(user.id, lessonId);
      passNo += 1;
      const token = `mock-pass-${passNo}`;
      passes.set(token, { userId: user.id, lessonId, device, role, until: core.now() + T.passMs });
      // «Сеть не пускает в звонок»: the server answers and the media does not connect. A server that is silent is another thing.
      if (armed === "network") blocked.add(token);
      return { url: `mock-call://${lessonCallRoomName("mock", lessonId)}`, token };
    },
    moderate(user, lessonId, input) {
      const { lesson } = resolve(user, lessonId, { open: true, leader: true });
      const targetId = typeof input.userId === "string" ? callUserId(input.userId) : "";
      const { action } = input;
      if (!MODERATIONS.includes(action) || !ID.test(targetId)) throw errors.invalidData();
      if (store.controls.videoServer === "down") throw serverDownError();
      const notInCall = () => errors.make({ status: 409, code: "lessonCallNotInCall", message: (d) => d.apiCommon.lessonCall.notInCall });

      const room = roomOf(lessonId);
      const participant = participantOf(lessonId, targetId);
      const crowd = !participant && store.controls.callCrowd && actorsOf(lesson, realIds(room)).some((actor) => actor.crowd && actor.id === targetId);
      const target = q.user(targetId);
      if (!target || (!participant && !crowd && !room.crowdRemoved.has(targetId))) throw notInCall();

      if (action === "remove" || action === "allow") {
        const wasRemoved = participant ? isRemoved(participant) : room.crowdRemoved.has(targetId);
        if (action === "allow" && !wasRemoved) throw notInCall();
        // `updatedAt` of the participant is the time of the AI selection request: a call does not move it.
        if (participant) store.participants.update(participant.id, { callRemovedAt: action === "remove" ? core.nowIso() : null });
        else if (action === "remove") room.crowdRemoved.set(targetId, core.now());
        else room.crowdRemoved.delete(targetId);
        if (action === "remove") {
          room.seats.delete(targetId);
          for (const [token, pass] of passes) if (pass.userId === targetId && pass.lessonId === lessonId) passes.delete(token);
          end(room, targetId, "removed");
          room.script?.remove(targetId);
        } else room.script?.allow(targetId);
        audit.write({
          category: "DATA",
          action: action === "remove" ? "lesson.call_remove" : "lesson.call_allow",
          actor: user,
          targetType: "Lesson",
          targetId: lessonId,
          targetLabel: lesson.title,
          text: { key: action === "remove" ? "lesson.call_removed" : "lesson.call_allowed", params: { name: target.name } },
          meta: { studentId: targetId },
        });
        return;
      }

      const connection = room.connections.get(targetId);
      if (connection) {
        if (action === "mute" && connection.micOn) {
          connection.micOn = false;
          emitTo(connection, { type: "mutedByLeader" });
        }
        return;
      }
      if (!(action === "mute" ? room.script?.mute(targetId) : room.script?.stopScreen(targetId))) throw notInCall();
    },
    report(user, lessonId, input) {
      const { lesson } = resolve(user, lessonId);
      const reason = parseCallFailure(input.reason);
      const clean = (value: unknown, kept: RegExp) => (typeof value === "string" ? value.replace(kept, "").trim().slice(0, 80) : "");
      const detail = clean(input.detail, /[^\w .:-]/g);
      // The name of the app and of the system: letters of any alphabet, digits and the separators of «ШБЗ Школа 1.0.0 · iOS 26.1».
      const browser = clean(input.client, /[^\p{L}\p{N} .:·()_-]/gu) || "?";
      audit.throttled(`lesson.call_failed:${user.id}:${lessonId}:${reason}`, REPORT_COOLDOWN_MS, (suppressed) => {
        audit.write({
          category: "DATA",
          action: "lesson.call_failed",
          outcome: "failed",
          actor: user,
          targetType: "Lesson",
          targetId: lessonId,
          targetLabel: lesson.title,
          text: { key: `lesson.call_failed.${reason}`, params: { browser } },
          meta: { reason, detail, browser, suppressed },
        });
      });
    },
    close,
    sync,
    refresh(lessonId) {
      const room = rooms.get(lessonId);
      const lesson = store.lessons.get(lessonId);
      if (room && lesson) refreshScript(room, lesson);
    },
    removeUser(userId) {
      for (const [token, pass] of passes) if (pass.userId === userId) passes.delete(token);
      for (const room of rooms.values()) {
        room.seats.delete(userId);
        room.elsewhere.delete(userId);
        end(room, userId, "removed");
        // A scripted person signs in again and is back after the next sweep.
        room.script?.remove(userId);
      }
    },
    running() {
      let calls = 0;
      let people = 0;
      for (const lesson of store.lessons.all()) {
        if (lesson.kind !== "LESSON" || lessonCallPhase(lesson, "leader", core.now()) !== "open" || !isEnabled(lesson)) continue;
        const inside = peopleIn(lesson, null).length;
        people += inside;
        if (inside > 0) calls += 1;
      }
      return { calls, people };
    },
    emulate(event) {
      const user = deps.currentUser();
      const room = user && [...rooms.values()].find((candidate) => candidate.connections.has(user.id));
      const connection = user && room?.connections.get(user.id);
      if (!user || !room || !connection) return false;
      switch (event) {
        case "drop":
          brokenUntil = core.now() + T.dropMs;
          end(room, user.id, "network");
          break;
        case "lose":
          end(room, user.id, "lost");
          break;
        case "moved":
          room.elsewhere.set(user.id, { role: connection.role, name: user.name, until: core.now() + T.elsewhereMs });
          end(room, user.id, "moved");
          break;
        case "removed": {
          const participant = participantOf(room.lessonId, user.id);
          if (participant) store.participants.update(participant.id, { callRemovedAt: core.nowIso() });
          end(room, user.id, "removed");
          break;
        }
        case "finished":
          end(room, user.id, "finished");
          break;
        case "mutedByLeader":
          connection.micOn = false;
          emitTo(connection, { type: "mutedByLeader" });
          break;
        case "flipFails":
          emitTo(connection, { type: "flipFails" });
          break;
        case "weakOwn":
          emitTo(connection, { type: "own", link: "poor" });
          clock.setTimeout(() => emitTo(connection, { type: "own", link: "good" }), T.weakOwnMs);
          break;
        default:
          room.script?.emulate(event);
      }
      return true;
    },
    dispose() {
      for (const lessonId of [...rooms.keys()]) close(lessonId);
      passes.clear();
      brokenUntil = 0;
    },
    connect,
    deviceOverride: () => ({ ...store.controls.callDevices }),
  };
}

const notebook = (index: number) => `photo${(index % NOTEBOOKS) + 1}` as DemoCallVideoKey;
const notebookOf = (userId: string) => notebook(hashText(userId));

/** A notebook per student by the hash of his id; two of one lesson do not hold the same one while there are enough. */
function notebooksOf(ids: readonly string[]): Map<string, DemoCallVideoKey> {
  const taken = new Set<DemoCallVideoKey>();
  const result = new Map<string, DemoCallVideoKey>();
  for (const id of ids) {
    let index = hashText(id);
    for (let step = 0; step < NOTEBOOKS && taken.has(notebook(index)); step += 1) index += 1;
    taken.add(notebook(index));
    result.set(id, notebook(index));
  }
  return result;
}
