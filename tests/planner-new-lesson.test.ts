// «Новое занятие»: pure rules (93-sync-lessons §2.5, the site's `lesson-form-fields.tsx`,
// `solo-lesson-compose-form.tsx`, `open-lesson-create-form.tsx`). Run with TZ=Europe/Moscow: the picker value
// is the device wall clock.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { isNumberLocked, type PickerNumber, type PickerTopic } from "@/components/lesson-number-picker/logic";
import { MAX_PLAN_ITEMS } from "@/domain/lesson-plan";
import { fixedOffsetZone, toLocalDateTimeInput } from "@/domain/time-zone";
import {
  CAPACITY_DEFAULT,
  EMPTY_LESSON_WHEN,
  buildAiLessonInput,
  buildManualLessonInput,
  buildOpenLessonInput,
  clampDuration,
  composeModeOf,
  currentSpeed,
  defaultComposeMode,
  lessonKindOf,
  lessonEndsAt,
  lessonSlot,
  lessonWhenPayload,
  lessonWhenProblem,
  nextFreeStart,
  overlappingLessons,
  studentBusyAt,
  stepDuration,
  targetQuery,
  toggleId,
  type LessonWhen,
} from "@/screens/planner/lessons/new-lesson-logic";
import { composePickerTopics } from "@/screens/planner/shared/lesson-picker-topics";

const MSK = fixedOffsetZone(180);
const UTC = fixedOffsetZone(0);
// The device clock of the picker (TZ=Europe/Moscow): 16 Nov 2026, 12:00.
const NOW = new Date(2026, 10, 16, 12, 0);
const when = (patch: Partial<LessonWhen>): LessonWhen => ({ ...EMPTY_LESSON_WHEN, ...patch });

test("lessonKindOf: only «open» is the open kind; any other route value is solo", () => {
  assert.equal(lessonKindOf("open"), "open");
  for (const value of [undefined, null, "", "solo", "OPEN", "group", ["open"], 1]) assert.equal(lessonKindOf(value), "solo");
});

test("EMPTY_LESSON_WHEN: no start, 60 minutes, no title", () => {
  assert.deepEqual(EMPTY_LESSON_WHEN, { startsAt: "", durationMinutes: 60, title: "" });
});

test("lessonWhenProblem: empty, a day without a time and a passed time are not ready", () => {
  assert.equal(lessonWhenProblem(when({}), NOW), "empty");
  assert.equal(lessonWhenProblem(when({ startsAt: "   " }), NOW), "empty");
  assert.equal(lessonWhenProblem(when({ startsAt: "2026-11-17" }), NOW), "timeMissing");
  assert.equal(lessonWhenProblem(when({ startsAt: "2026-11-16T11:55" }), NOW), "past");
  // The very minute of now is over as well (the site: `<=`).
  assert.equal(lessonWhenProblem(when({ startsAt: "2026-11-16T12:00" }), NOW), "past");
  assert.equal(lessonWhenProblem(when({ startsAt: "2026-11-16T12:05" }), NOW), null);
  assert.equal(lessonWhenProblem(when({ startsAt: "2026-11-18T18:00" }), NOW), null);
});

test("lessonWhenPayload: device wall clock → ISO, the title trimmed or left out, the duration clamped with 60 by default", () => {
  assert.deepEqual(lessonWhenPayload(when({ startsAt: "2026-11-18T17:00", durationMinutes: 90, title: "  Логарифмы  " }), MSK), {
    title: "Логарифмы",
    startsAt: "2026-11-18T14:00:00.000Z",
    durationMinutes: 90,
  });
  // The same wall clock on a device in UTC is another instant.
  assert.equal(lessonWhenPayload(when({ startsAt: "2026-11-18T17:00" }), UTC).startsAt, "2026-11-18T17:00:00.000Z");
  assert.deepEqual(lessonWhenPayload(when({ startsAt: "2026-11-18T17:00", title: "   ", durationMinutes: Number.NaN }), MSK), {
    startsAt: "2026-11-18T14:00:00.000Z",
    durationMinutes: 60,
  });
  assert.equal(lessonWhenPayload(when({ startsAt: "2026-11-18T17:00", durationMinutes: 500 }), MSK).durationMinutes, 240);
  assert.equal(lessonWhenPayload(when({ startsAt: "2026-11-18T17:00", durationMinutes: 5 }), MSK).durationMinutes, 15);
  // What the form never lets out goes as typed: the server answers 400 (94 R11).
  assert.equal(lessonWhenPayload(when({}), MSK).startsAt, "");
});

test("duration: clamp to 15..240 and step by 5 on the 5-minute grid", () => {
  assert.equal(clampDuration(5), 15);
  assert.equal(clampDuration(999), 240);
  assert.equal(clampDuration(Number.NaN), 60);
  assert.equal(stepDuration(60, 1), 65);
  assert.equal(stepDuration(60, -1), 55);
  assert.equal(stepDuration(15, -1), 15);
  assert.equal(stepDuration(240, 1), 240);
  assert.equal(stepDuration(62, 1), 65);
  assert.equal(stepDuration(62, -1), 60);
});

test("compose mode: AI by default unless it is off and there are topics; a choice that became impossible falls back", () => {
  assert.equal(defaultComposeMode(true, 5), "ai");
  assert.equal(defaultComposeMode(false, 5), "manual");
  assert.equal(defaultComposeMode(false, 0), "ai");
  assert.equal(defaultComposeMode(true, 0), "ai");
  assert.equal(composeModeOf(null, true, 5), "ai");
  assert.equal(composeModeOf("manual", true, 5), "manual");
  // AI switched off while the form was open: the teacher's AI choice turns into the manual grid.
  assert.equal(composeModeOf("ai", false, 5), "manual");
  // The bank emptied: nothing to pick by hand.
  assert.equal(composeModeOf("manual", true, 0), "ai");
  assert.equal(composeModeOf(null, false, 0), "ai");
});

test("buildAiLessonInput: one student, his speed, the note in words, the shared «Когда»", () => {
  const shared = when({ startsAt: "2026-11-18T17:00", durationMinutes: 90, title: " Логарифмы " });
  assert.deepEqual(buildAiLessonInput({ studentId: "s1", teacherNote: " логарифмы, без стереометрии ", speed: 7 }, shared, MSK), {
    studentIds: ["s1"],
    title: "Логарифмы",
    startsAt: "2026-11-18T14:00:00.000Z",
    durationMinutes: 90,
    teacherNote: "логарифмы, без стереометрии",
    speeds: { s1: 7 },
  });
  // «Не указана» goes out as null; an empty title is left out.
  assert.deepEqual(buildAiLessonInput({ studentId: "s1", teacherNote: "", speed: null }, when({ startsAt: "2026-11-18T17:00" }), MSK), {
    studentIds: ["s1"],
    startsAt: "2026-11-18T14:00:00.000Z",
    durationMinutes: 60,
    teacherNote: "",
    speeds: { s1: null },
  });
});

test("buildManualLessonInput: skipPlan with the numbers in the order they were picked, and the title too", () => {
  const shared = when({ startsAt: "2026-11-18T17:00", durationMinutes: 45, title: "Разбор" });
  assert.deepEqual(buildManualLessonInput({ studentId: "s1", numberIds: ["n3", "n1"] }, shared, MSK), {
    studentIds: ["s1"],
    title: "Разбор",
    startsAt: "2026-11-18T14:00:00.000Z",
    durationMinutes: 45,
    topicIds: [],
    teacherNote: "",
    skipPlan: true,
    numberIds: ["n3", "n1"],
  });
});

test("buildOpenLessonInput: the places in 1..30 (10 by default), the leader only from a developer", () => {
  const shared = when({ startsAt: "2026-12-12T18:00", durationMinutes: 500, title: "  " });
  assert.deepEqual(buildOpenLessonInput({ capacity: 99, teacherId: "usr_t2" }, shared, "TEACHER", MSK), {
    startsAt: "2026-12-12T15:00:00.000Z",
    durationMinutes: 240,
    capacity: 30,
  });
  assert.deepEqual(buildOpenLessonInput({ capacity: 0, teacherId: "usr_t2" }, { ...shared, title: " Разбор ЕГЭ " }, "DEVELOPER", UTC), {
    title: "Разбор ЕГЭ",
    startsAt: "2026-12-12T18:00:00.000Z",
    durationMinutes: 240,
    capacity: 1,
    teacherId: "usr_t2",
  });
  // «Без ведущего»: no teacherId on the wire.
  assert.equal("teacherId" in buildOpenLessonInput({ capacity: CAPACITY_DEFAULT, teacherId: null }, shared, "DEVELOPER", UTC), false);
  assert.equal(buildOpenLessonInput({ capacity: Number.NaN, teacherId: null }, shared, "TEACHER", UTC).capacity, 10);
});

test("currentSpeed: the profile speed until the teacher picks one, an explicit «Не указана» included", () => {
  assert.equal(currentSpeed({ speed: 4 }, undefined), 4);
  assert.equal(currentSpeed({ speed: null }, undefined), null);
  assert.equal(currentSpeed({ speed: 4 }, 7), 7);
  assert.equal(currentSpeed({ speed: 4 }, null), null);
});

test("targetQuery: defaults left out; a search looks through everyone", () => {
  assert.deepEqual(targetQuery({ scope: null, q: "", show: null }), {});
  assert.deepEqual(targetQuery({ scope: "all", q: "", show: 60 }), { scope: "all", show: 60 });
  assert.deepEqual(targetQuery({ scope: "favorites", q: "  иль ", show: null }), { q: "иль" });
});

test("toggleId keeps the order of selection", () => {
  assert.deepEqual(toggleId(toggleId(toggleId([], "b"), "a"), "b"), ["a"]);
  assert.deepEqual(toggleId(["a"], "c"), ["a", "c"]);
});

test("the 41st number cannot be picked, a picked one can always be taken out (owner 18.12.2026)", () => {
  let picked: string[] = [];
  // What the form does on a tap: the card is locked, or its number is toggled.
  const tap = (id: string) => {
    const locked = isNumberLocked({ selected: picked.includes(id), disabled: false, remaining: MAX_PLAN_ITEMS - picked.length });
    if (!locked) picked = toggleId(picked, id);
  };
  for (let index = 1; index <= 41; index += 1) tap(`n${index}`);
  assert.equal(picked.length, 40);
  assert.equal(picked.includes("n41"), false);
  tap("n1");
  tap("n41");
  assert.equal(picked.length, 40);
  assert.deepEqual([picked.includes("n1"), picked.at(-1)], [false, "n41"]);
});

test("overlappingLessons: the teacher's own lessons at the picked time", () => {
  const msk = fixedOffsetZone(180);
  const lesson = (id: string, startsAt: string, patch: Partial<{ durationMinutes: number; status: "PLANNED" | "ACTIVE" | "FINISHED"; canOpenBoard: boolean }> = {}) => ({
    id,
    startsAt,
    durationMinutes: 60,
    status: "PLANNED" as const,
    canOpenBoard: true,
    ...patch,
  });
  const at = (startsAt: string, durationMinutes = 60) => lessonSlot({ startsAt, durationMinutes }, msk);
  // 17:00 – 18:00 at UTC+3.
  const open = lesson("open", "2026-12-27T14:00:00.000Z");
  const ids = (slot: ReturnType<typeof at>, lessons = [open], except?: string) => overlappingLessons(slot, lessons, except).map((entry) => entry.id);

  assert.deepEqual(ids(at("2026-12-27T17:00")), ["open"]);
  assert.deepEqual(ids(at("2026-12-27T16:15")), ["open"]);
  assert.deepEqual(ids(at("2026-12-27T17:20", 15)), ["open"], "inside it");
  // One begins the minute the other ends.
  assert.deepEqual(ids(at("2026-12-27T16:00")), []);
  assert.deepEqual(ids(at("2026-12-27T18:00")), []);
  assert.deepEqual(ids(at("2026-12-27T19:00")), []);
  // Over midnight.
  assert.deepEqual(ids(at("2026-12-28T00:10"), [lesson("late", "2026-12-27T20:30:00.000Z")]), ["late"]);
  // Not the one being moved, a finished one, or somebody else's.
  assert.deepEqual(ids(at("2026-12-27T17:30"), [open], "open"), []);
  assert.deepEqual(ids(at("2026-12-27T17:00"), [{ ...open, status: "FINISHED" as never }, { ...open, canOpenBoard: false }]), []);
  // The nearest first.
  assert.deepEqual(ids(at("2026-12-27T16:30", 180), [lesson("second", "2026-12-27T15:30:00.000Z"), open]), ["open", "second"]);
  // Not chosen whole yet: nothing to say.
  assert.equal(at(""), null);
  assert.equal(at("2026-12-27"), null);
  assert.deepEqual(ids(null), []);
});

test("nextFreeStart: «Свободно с 21:45» — the whole lesson fits between the others, on the same day", () => {
  const msk = fixedOffsetZone(180);
  const lesson = (id: string, startsAt: string, durationMinutes: number, patch: Partial<{ status: "PLANNED" | "FINISHED"; canOpenBoard: boolean }> = {}) => ({
    id,
    startsAt,
    durationMinutes,
    status: "PLANNED" as const,
    canOpenBoard: true,
    isOpen: false,
    studentNames: [] as string[],
    ...patch,
  });
  // At UTC+3: 19:20 – 20:05, 20:10 – 20:55 and 21:05 – 21:43.
  const evening = [lesson("lev", "2026-12-27T16:20:00.000Z", 45), lesson("egor", "2026-12-27T17:10:00.000Z", 45), lesson("last", "2026-12-27T18:05:00.000Z", 38)];
  const free = (startsAt: string, durationMinutes: number, lessons = evening) => {
    const from = nextFreeStart(lessonSlot({ startsAt, durationMinutes }, msk), lessons, msk);
    return from === null ? null : toLocalDateTimeInput(new Date(from).toISOString(), msk);
  };
  // The ten minutes between two lessons do not hold an hour; the end is rounded up to the picker's five minutes.
  assert.equal(free("2026-12-27T20:00", 60), "2026-12-27T21:45");
  // The present place of the lesson that is being moved is not offered: Egor's 20:10 stands among the others.
  assert.equal(free("2026-12-27T19:30", 45), "2026-12-27T21:45");
  // The picked time is free itself, or nothing is chosen yet.
  assert.equal(free("2026-12-27T18:00", 60), null);
  assert.equal(free("", 60), null);
  // Nothing is left of the day.
  assert.equal(free("2026-12-27T22:30", 60, [lesson("night", "2026-12-27T19:00:00.000Z", 130)]), null);
});

test("nextFreeStart: a time at which the student is busy is not offered", () => {
  const msk = fixedOffsetZone(180);
  // The teacher's own 16:40 – 17:35 at UTC+3; Софья is with another teacher from 17:40.
  const dasha = { id: "dasha", startsAt: "2026-12-26T13:40:00.000Z", durationMinutes: 55, status: "PLANNED" as const, canOpenBoard: true, isOpen: false, studentNames: ["Даша Белова"] };
  const sofia = { name: "Софья Орлова", nextLessonAt: "2026-12-26T14:40:00.000Z" };
  const free = (startsAt: string, durationMinutes: number, student: typeof sofia | null) => {
    const from = nextFreeStart(lessonSlot({ startsAt, durationMinutes }, msk), [dasha], msk, student);
    return from === null ? null : toLocalDateTimeInput(new Date(from).toISOString(), msk);
  };
  assert.equal(free("2026-12-26T17:00", 60, null), "2026-12-26T17:35");
  assert.equal(free("2026-12-26T17:00", 60, sofia), null, "17:35 – 18:35 holds her 17:40");
  // Her lesson is late in the evening, or is this very lesson of the teacher's own: nothing stands in the way.
  assert.equal(free("2026-12-26T17:00", 60, { ...sofia, nextLessonAt: "2026-12-26T16:00:00.000Z" }), "2026-12-26T17:35");
  assert.equal(free("2026-12-26T17:00", 60, { name: "Даша Белова", nextLessonAt: dasha.startsAt }), "2026-12-26T17:35");
});

test("a lesson is counted to the minute: the seconds nobody sees do not make «Свободно с 21:50» of 21:45", () => {
  const msk = fixedOffsetZone(180);
  // 21:00:30 – 21:45:30 at UTC+3.
  const lev = { id: "lev", startsAt: "2026-12-26T18:00:30.000Z", durationMinutes: 45, status: "PLANNED" as const, canOpenBoard: true, isOpen: false, studentNames: [] };
  const slot = lessonSlot({ startsAt: "2026-12-26T20:30", durationMinutes: 60 }, msk);
  assert.equal(toLocalDateTimeInput(new Date(lessonEndsAt(lev)).toISOString(), msk), "2026-12-26T21:45");
  assert.equal(new Date(nextFreeStart(slot, [lev], msk) ?? 0).toISOString(), "2026-12-26T18:45:00.000Z");
  // One that begins the minute the other ends is no clash, whatever its seconds are.
  assert.deepEqual(overlappingLessons(lessonSlot({ startsAt: "2026-12-26T21:45", durationMinutes: 30 }, msk), [lev]), []);
  assert.deepEqual(overlappingLessons(lessonSlot({ startsAt: "2026-12-26T20:00", durationMinutes: 60 }, msk), [lev]), []);
});

test("studentBusyAt: his nearest lesson with another teacher, once and never the lesson itself", () => {
  const msk = fixedOffsetZone(180);
  const slot = lessonSlot({ startsAt: "2026-12-28T18:00", durationMinutes: 60 }, msk);
  const at = (nextLessonAt: string | null) => ({ name: "Вера Гришина", nextLessonAt });
  const six = "2026-12-28T15:00:00.000Z";
  assert.deepEqual(studentBusyAt(slot, at(six), []), { at: six, running: false });
  assert.deepEqual(studentBusyAt(slot, at("2026-12-28T15:59:59.000Z"), []), { at: "2026-12-28T15:59:59.000Z", running: false }, "it begins inside the picked time");
  assert.equal(studentBusyAt(slot, at("2026-12-28T16:00:00.000Z"), []), null, "it begins when this one ends");
  // How long that one is nobody knows: begun less than an hour before, it may not be over (Софья at 17:40, asked for at 17:50).
  assert.deepEqual(studentBusyAt(slot, at("2026-12-28T14:30:00.000Z"), []), { at: "2026-12-28T14:30:00.000Z", running: true });
  assert.equal(studentBusyAt(slot, at("2026-12-28T14:00:00.000Z"), []), null, "an hour before");
  assert.equal(studentBusyAt(slot, at(null), []), null);
  assert.equal(studentBusyAt(null, at(six), []), null);
  // The teacher's own lesson with this student is named already; an open one has no names, and at that very minute it is taken for it.
  assert.equal(studentBusyAt(slot, at(six), [{ startsAt: six, isOpen: false, studentNames: ["Вера Гришина"] }]), null);
  assert.equal(studentBusyAt(slot, at(six), [{ startsAt: six, isOpen: true, studentNames: [] }]), null);
  assert.equal(studentBusyAt(slot, at(six), [{ startsAt: six, isOpen: false, studentNames: ["Кирилл Зайцев"] }])?.at, six);
  // Moved by half an hour, the lesson does not warn about itself.
  assert.equal(studentBusyAt(slot, { ...at("2026-12-28T15:30:20.000Z"), movedFrom: "2026-12-28T15:30:00.000Z" }, []), null);
});

test("composePickerTopics: a new lesson knows of a number what «Выдать» does — a solved one is folded, not locked (Игорь, round 9)", () => {
  const number = (id: string, patch: Partial<PickerNumber> = {}): PickerNumber => ({ id, number: id, status: null, lessonMark: null, inHomeworkUntil: null, ...patch });
  const until = "2026-12-31T17:00:00.000Z";
  const topics: PickerTopic[] = [
    {
      id: "top",
      title: "Тема",
      totalNumbers: 6,
      conditionsLoaded: true,
      numbers: [
        number("free"),
        number("solved", { status: "GREEN", inHomeworkUntil: until }),
        number("mistakes", { status: "YELLOW", lessonMark: "past" }),
        number("tomorrow", { lessonMark: "planned" }),
        number("yesterday", { status: "RED", lessonMark: "past" }),
        number("home", { inHomeworkUntil: until, lessonMark: "past" }),
      ],
    },
  ];
  const facts = {
    statusOf: () => null,
    noteOf: (id: string) => ({ tomorrow: "На занятии завтра, 19:00", yesterday: "На занятии вчера, ещё без отметки", home: "Уже в ДЗ, срок прошёл", solved: "На занятии вчера" })[id] ?? null,
    isOnLesson: (id: string) => id === "yesterday",
    isOnLessonAhead: (id: string) => id === "tomorrow",
    isGiven: (id: string) => id === "tomorrow" || id === "home",
  };
  const shown = (known?: typeof facts) =>
    composePickerTopics(topics, known)[0]?.numbers.map(({ id, counted, blockedReason, given, lessonMark, note, inHomeworkUntil }) => [id, counted, blockedReason ?? null, given ?? null, lessonMark, note, inHomeworkUntil]);
  assert.deepEqual(shown(facts), [
    ["free", false, null, false, null, null, null],
    // Done: until when it was given, and where it stands, is no news.
    ["solved", true, null, false, null, null, null],
    ["mistakes", true, null, false, "past", null, null],
    // The note says the lesson better than the mark does; it is said once.
    ["tomorrow", false, null, true, null, "На занятии завтра, 19:00", null],
    ["yesterday", false, null, false, null, "На занятии вчера, ещё без отметки", null],
    // A note about a homework takes the lesson nothing away.
    ["home", false, null, true, "past", "Уже в ДЗ, срок прошёл", until],
  ]);
  // Nothing known but the form itself: his marks are there.
  assert.deepEqual(shown()?.map(([id, counted]) => [id, counted]), [["free", false], ["solved", true], ["mistakes", true], ["tomorrow", false], ["yesterday", false], ["home", false]]);
});
