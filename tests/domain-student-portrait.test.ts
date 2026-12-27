// Ported from the site (tests/student-portrait.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { buildStudentOverview } from "@/domain/student-overview";
import {
  PORTRAIT_REFRESH_INTERVAL_MS,
  PORTRAIT_RULES_SINCE,
  buildPortraitFacts,
  isPortraitOutdated,
  parsePortraitResponse,
  portraitNeedsRefresh
} from "@/domain/student-portrait";

// «Сейчас» — через неделю после последней смены правил резюме: тесты свежести от её даты не зависят.
const now = PORTRAIT_RULES_SINCE.getTime() + 7 * 86_400_000;
const hoursAgo = (hours: number) => new Date(now - hours * 3_600_000);

test("резюме: ученику без данных не пишется", () => {
  assert.equal(
    portraitNeedsRefresh({ portrait: null, portraitUpdatedAt: null, lastChangeAt: null, hasWorkFacts: false, now }),
    false
  );
});

test("резюме: первое пишется, как только об ученике есть данные", () => {
  assert.equal(
    portraitNeedsRefresh({ portrait: null, portraitUpdatedAt: null, lastChangeAt: hoursAgo(1), hasWorkFacts: true, now }),
    true
  );
});

test("резюме: свежее не переписывается, даже если появились новые отметки", () => {
  assert.equal(
    portraitNeedsRefresh({
      portrait: "Текст",
      portraitUpdatedAt: hoursAgo(5),
      lastChangeAt: hoursAgo(1),
      hasWorkFacts: true,
      now
    }),
    false
  );
});

test("резюме: старше суток переписывается только при новых данных", () => {
  const updatedAt = new Date(now - PORTRAIT_REFRESH_INTERVAL_MS - 60_000);

  assert.equal(
    portraitNeedsRefresh({ portrait: "Текст", portraitUpdatedAt: updatedAt, lastChangeAt: hoursAgo(2), hasWorkFacts: true, now }),
    true
  );
  assert.equal(
    portraitNeedsRefresh({ portrait: "Текст", portraitUpdatedAt: updatedAt, lastChangeAt: hoursAgo(72), hasWorkFacts: true, now }),
    false
  );
  assert.equal(
    portraitNeedsRefresh({ portrait: "Текст", portraitUpdatedAt: updatedAt, lastChangeAt: null, hasWorkFacts: true, now }),
    false
  );
});

test("ответ модели: абзацы сохраняются, пустые строки и пробелы убираются", () => {
  const content = 'Вот ответ:\n{"portrait":"  Решает проценты.  \\n\\n\\r\\nТемп средний.\\nНачните с № 051004. "}';

  assert.equal(parsePortraitResponse(content), "Решает проценты.\nТемп средний.\nНачните с № 051004.");
});

test("ответ модели: не JSON, нет поля или не строка — пусто", () => {
  assert.equal(parsePortraitResponse("Ученик решает проценты."), "");
  assert.equal(parsePortraitResponse('{"summary":"текст"}'), "");
  assert.equal(parsePortraitResponse('{"portrait":["текст"]}'), "");
});

test("резюме: обрезка посреди эмодзи и нулевой символ не мешают записать его в базу", () => {
  const long = parsePortraitResponse(JSON.stringify({ portrait: `${"а".repeat(1399)}🙂 дальше` }));

  assert.equal(long, "а".repeat(1399));
  assert.equal(parsePortraitResponse(JSON.stringify({ portrait: "Решает\u0000 проценты.\n\u0000\nТемп средний." })), "Решает проценты.\nТемп средний.");
});

test("ответ модели: слишком длинный текст обрезается", () => {
  const long = "а".repeat(5000);

  assert.equal(parsePortraitResponse(JSON.stringify({ portrait: long })).length, 1400);
});

test("резюме по прежним правилам считается устаревшим и переписывается сразу", () => {
  const before = new Date(PORTRAIT_RULES_SINCE.getTime() - 60_000);
  const after = new Date(PORTRAIT_RULES_SINCE.getTime() + 60_000);

  assert.equal(isPortraitOutdated(before), true);
  assert.equal(isPortraitOutdated(after), false);
  assert.equal(isPortraitOutdated(null), false);
  // Свежее по времени и без новых данных — но написано до смены правил: переписываем.
  assert.equal(
    portraitNeedsRefresh({
      portrait: "Текст",
      portraitUpdatedAt: before,
      lastChangeAt: null,
      hasWorkFacts: true,
      now: PORTRAIT_RULES_SINCE.getTime() + 5 * 60_000
    }),
    true
  );
});

test("факты для модели: ошибки простыми словами, без кодов номеров, без полей «данных нет»", () => {
  const at = new Date("2026-12-01T09:00:00Z");
  // В досье у ошибки есть код номера — до резюме он доходить не должен.
  const recentMistakes = [{ topic: "Дроби", number: "053002", note: "Не сменил знак перед скобкой." }];
  const overview = buildStudentOverview({
    now: at,
    speed: null,
    topics: [
      {
        id: "f",
        title: "Дроби",
        numbers: [
          { number: "053001", status: "GREEN", statusChangedAt: new Date(at.getTime() - 86_400_000) },
          { number: "053002", status: "RED", statusChangedAt: new Date(at.getTime() - 86_400_000) },
          { number: "051001", status: null, statusChangedAt: null }
        ]
      }
    ],
    errorProfile: [{ topic: "Дроби", conceptual: 0, technical: 3, incomplete: 0, checks: 2 }],
    errorKinds: [
      { kind: "SIGN", count: 2 },
      { kind: "BRACKETS", count: 1 }
    ],
    recentMistakes,
    lessonHistory: [],
    homeworkHistory: [],
    attendance: [],
    activityTimes: [],
    lastActivityAt: null
  });
  const facts = buildPortraitFacts({ speed: null, teacherNote: "  ", overview });
  const json = JSON.stringify(facts);

  assert.deepEqual(facts.weak.mistakes, [
    { what: "путает или теряет знак", times: 2 },
    { what: "ошибается, когда раскрывает скобки", times: 1 }
  ]);
  assert.equal(facts.current.topics[0]?.workingLevel, 3);
  // Того, чего об ученике нет, нет и в запросе: модели не о чем писать «данных нет».
  for (const absent of ["speed", "teacherNote", "lessons", "homeworks", "lessonAverage", "attendance", "null"]) {
    assert.equal(json.includes(absent), false, absent);
  }
  // Ни кодов номеров, ни групп ошибок, ни «следующих номеров» модель не получает.
  for (const banned of ["053001", "053002", "051001", "technical", "conceptual", "nextNumber", "maxSolvedLevel"]) {
    assert.equal(json.includes(banned), false, banned);
  }
});

test("buildPortraitFacts: род ученика — полем studentGender, без имени (QA 10.12.2026)", () => {
  const overview = buildStudentOverview({
    now: new Date("2026-12-01T09:00:00Z"),
    speed: null,
    topics: [],
    errorProfile: [],
    errorKinds: [],
    recentMistakes: [],
    lessonHistory: [],
    homeworkHistory: [],
    attendance: [],
    activityTimes: [],
    lastActivityAt: null
  });

  assert.equal(buildPortraitFacts({ speed: null, teacherNote: null, overview, gender: "female" }).studentGender, "female");
  assert.equal(buildPortraitFacts({ speed: null, teacherNote: null, overview, gender: null }).studentGender, undefined);
  assert.equal(JSON.stringify(buildPortraitFacts({ speed: null, teacherNote: null, overview })).includes("studentGender"), false);
});

test("PORTRAIT_RULES_SINCE не в будущем: иначе свежие резюме прятались и ИИ писал их заново на каждом открытии", () => {
  // [MOBILE] The site's own date (HEAD af41b25, 21.12.2026) instead of the device clock: the test must not
  // depend on the date of the machine it runs on.
  const siteNow = new Date("2026-12-21T12:00:00Z");
  assert.ok(PORTRAIT_RULES_SINCE.getTime() <= siteNow.getTime());
  assert.equal(isPortraitOutdated(siteNow), false);
});
