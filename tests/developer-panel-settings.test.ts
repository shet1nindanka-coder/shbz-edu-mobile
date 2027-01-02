// The Settings tab as data (src/screens/developer/panel/settings-form.ts): the 29 fields with the site's
// ranges, the draft ⇄ settings conversion and the stepper.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import type { SiteSettings } from "@/api/types";
import { getDictionary } from "@/i18n/get-dictionary";
import { createTestMock } from "@/mock/testing";
import {
  SETTINGS_GROUPS,
  canStep,
  draftToSettings,
  invalidFields,
  isDraftDirty,
  isFieldShown,
  parseNumberInput,
  pickedCallTeachers,
  stepNumberInput,
  toDraft,
  toggleCallTeacher,
  type NumberFieldSpec,
} from "@/screens/developer/panel/settings-form";

const settings: SiteSettings = {
  aiEnabled: true,
  aiModel: "gpt-6.1-sol",
  aiShortlistModel: "gpt-6-luna",
  aiReasoningEffort: "high",
  aiMinConfidence: 0.6,
  aiDailyLimit: 300,
  aiPerStudentHourlyLimit: 10,
  aiCheckConcurrency: 3,
  photoRetentionDays: 365,
  maxPhotosPerAssignment: 10,
  completedChecksKept: 50,
  lessonPlanEnabled: true,
  lessonPlanShortlistSize: 30,
  lessonPlanMaxItems: 40,
  lessonPlanConcurrency: 3,
  aiPlanDailyLimit: 300,
  homeworkPlanEnabled: true,
  homeworkPlanMaxItems: 40,
  homeworkPlanShortlistSize: 60,
  lessonCheckEnabled: true,
  lessonCheckDailyLimit: 300,
  lessonCheckPerStudentHourlyLimit: 30,
  lessonIdleWarnMinutes: 8,
  lessonIdleAlertMinutes: 15,
  loginHelpContact: "",
  aiCheckModel: "gpt-6.2-sol",
  aiCheckReasoningEffort: "medium",
  lessonCallsMode: "off",
  lessonCallTeacherIds: "",
};

const fields = SETTINGS_GROUPS.flatMap((group) => group.fields);
const numberFields = fields.filter((field): field is NumberFieldSpec => field.kind === "int" || field.kind === "float");
const fieldOf = (key: string): NumberFieldSpec => {
  const field = numberFields.find((candidate) => candidate.key === key);
  assert.ok(field, key);
  return field;
};

test("SETTINGS_GROUPS: the eight groups of the site's form in its order, every key exactly once", () => {
  assert.deepEqual(
    SETTINGS_GROUPS.map((group) => group.key),
    ["general", "checks", "lessonPlan", "classwork", "homeworkPlan", "calls", "files", "login"],
  );
  assert.deepEqual(fields.map((field) => field.key).sort(), Object.keys(settings).sort());
  assert.equal(fields.length, 29);
});

test("SETTINGS_GROUPS: every label, hint and group title exists in both dictionaries", () => {
  for (const locale of ["ru", "en"] as const) {
    const t = getDictionary(locale).planner.devPanel.settings;
    for (const group of SETTINGS_GROUPS) {
      assert.equal(typeof t[group.title], "string");
      for (const field of group.fields) {
        assert.equal(typeof t[field.label], "string", `${field.key} label`);
        if ("hint" in field && field.hint) assert.equal(typeof t[field.hint], "string", `${field.key} hint`);
        if (field.kind === "bool" && field.onText && field.offText) {
          assert.equal(typeof t[field.onText], "string");
          assert.equal(typeof t[field.offText], "string");
        }
      }
    }
  }
});

test("a group with a master switch is called by the switch; three numbers have a range and no hint (97-sync-developer §2.3; 102 · 10.3)", () => {
  const ru = getDictionary("ru").planner.devPanel.settings;
  assert.deepEqual(
    SETTINGS_GROUPS.map((group) => ru[group.title]),
    [
      "ИИ на платформе",
      "Проверка решений",
      "Подбор заданий на занятие",
      "Проверка сдач на занятии",
      "Подбор домашних заданий",
      "Видеозвонки на занятиях",
      "Фото и хранение",
      "Страница входа",
    ],
  );
  for (const group of SETTINGS_GROUPS) {
    const first = group.fields[0];
    if (first?.kind === "bool" || first?.kind === "callsMode") assert.equal(first.label, group.title, group.key);
  }
  assert.deepEqual(numberFields.filter((field) => field.hint === undefined).map((field) => field.key), ["aiPerStudentHourlyLimit", "lessonPlanMaxItems", "lessonCheckPerStudentHourlyLimit"]);
});

test("ranges are the server's: the mock keeps a bound and clamps one step beyond it", async () => {
  const mock = createTestMock();
  await mock.signIn("dev@example.com");
  // A shorter term of the solution photos is asked about first: here the question is answered at once.
  const save = (key: string, value: number, stored = value) =>
    mock.api.developer.saveSettings({ [key]: value }, { confirmedRetentionDays: stored });
  for (const field of numberFields) {
    assert.equal((await save(field.key, field.min)).settings[field.key], field.min, `${field.key} min`);
    assert.equal((await save(field.key, field.max)).settings[field.key], field.max, `${field.key} max`);
    assert.equal((await save(field.key, field.min - 1, field.min)).settings[field.key], field.min, `${field.key} below min`);
    assert.equal((await save(field.key, field.max + 1, field.max)).settings[field.key], field.max, `${field.key} above max`);
  }
});

test("toDraft → draftToSettings is the identity for stored settings", () => {
  const draft = toDraft(settings);
  assert.equal(draft.aiMinConfidence, "0.6");
  assert.equal(draft.aiDailyLimit, "300");
  assert.equal(draft.aiEnabled, true);
  assert.deepEqual(draftToSettings(draft), settings);
  assert.deepEqual(invalidFields(draft), []);
  assert.equal(isDraftDirty(draft, settings), false);
});

test("parseNumberInput: blank, text and out-of-range values are refused; a decimal comma is accepted; integers floor", () => {
  const concurrency = fieldOf("aiCheckConcurrency");
  assert.equal(parseNumberInput("3", concurrency), 3);
  assert.equal(parseNumberInput(" 8 ", concurrency), 8);
  assert.equal(parseNumberInput("3.9", concurrency), 3);
  assert.equal(parseNumberInput("", concurrency), null);
  assert.equal(parseNumberInput("abc", concurrency), null);
  assert.equal(parseNumberInput("0", concurrency), null);
  assert.equal(parseNumberInput("16", concurrency), 16);
  assert.equal(parseNumberInput("17", concurrency), null);
  assert.equal(parseNumberInput("1e2", concurrency), null);

  const confidence = fieldOf("aiMinConfidence");
  assert.equal(parseNumberInput("0,65", confidence), 0.65);
  assert.equal(parseNumberInput("0.", confidence), 0);
  assert.equal(parseNumberInput(".5", confidence), 0.5);
  assert.equal(parseNumberInput("1", confidence), 1);
  assert.equal(parseNumberInput("1.01", confidence), null);
  assert.equal(parseNumberInput("-0.1", confidence), null);

  // 0 is a meaningful value of the retention field («0 — не удалять автоматически»).
  assert.equal(parseNumberInput("0", fieldOf("photoRetentionDays")), 0);
});

test("an invalid field blocks the save and is reported by key", () => {
  const draft = { ...toDraft(settings), aiDailyLimit: "", lessonIdleWarnMinutes: "500" };
  assert.deepEqual(invalidFields(draft), ["aiDailyLimit", "lessonIdleWarnMinutes"]);
  assert.equal(draftToSettings(draft), null);
  assert.equal(isDraftDirty(draft, settings), true);
});

test("isDraftDirty: numbers compare by value, texts and switches exactly", () => {
  const base = toDraft(settings);
  assert.equal(isDraftDirty({ ...base, aiMinConfidence: "0,60" }, settings), false);
  assert.equal(isDraftDirty({ ...base, aiMinConfidence: "0.65" }, settings), true);
  assert.equal(isDraftDirty({ ...base, aiModel: "gpt-6.1-sol " }, settings), true);
  assert.equal(isDraftDirty({ ...base, aiEnabled: false }, settings), true);
  assert.equal(isDraftDirty({ ...base, aiReasoningEffort: "low" }, settings), true);
  assert.equal(isDraftDirty({ ...base, aiCheckReasoningEffort: "low" }, settings), true);
  assert.equal(isDraftDirty({ ...base, lessonCallsMode: "all" }, settings), true);
});

test("teachers of the video calls: shown only in the mode «selected», the picks survive another mode", () => {
  const picked = { ...toDraft(settings), lessonCallsMode: "selected" as const, lessonCallTeacherIds: "usr_igor,usr_anna" };
  const list = fields.find((field) => field.kind === "callTeachers");
  assert.ok(list);
  assert.equal(isFieldShown(list, picked), true);
  for (const lessonCallsMode of ["off", "all"] as const) {
    const other = { ...picked, lessonCallsMode };
    assert.equal(isFieldShown(list, other), false);
    // Hidden, not cleared: what is saved still names them.
    assert.equal(draftToSettings(other)?.lessonCallTeacherIds, "usr_igor,usr_anna");
  }
  // Every other field is always there.
  assert.ok(fields.filter((field) => field !== list).every((field) => isFieldShown(field, toDraft(settings))));

  const teachers = [
    { id: "usr_anna", name: "Анна" },
    { id: "usr_igor", name: "Игорь" },
    { id: "usr_olga", name: "Ольга" },
  ];
  // In the order of the list; an id of a deleted teacher is not counted.
  assert.deepEqual(pickedCallTeachers("usr_igor,usr_gone,usr_anna", teachers).map((teacher) => teacher.id), ["usr_anna", "usr_igor"]);
  assert.equal(toggleCallTeacher("", "usr_olga"), "usr_olga");
  assert.equal(toggleCallTeacher("usr_igor,usr_anna", "usr_olga"), "usr_igor,usr_anna,usr_olga");
  assert.equal(toggleCallTeacher("usr_igor,usr_anna", "usr_igor"), "usr_anna");

  // The same set ticked in another order is no change.
  const stored: SiteSettings = { ...settings, lessonCallsMode: "selected", lessonCallTeacherIds: "usr_anna,usr_igor" };
  assert.equal(isDraftDirty(picked, stored), false);
  assert.equal(isDraftDirty({ ...picked, lessonCallTeacherIds: "usr_igor" }, stored), true);
});

test("draftToSettings sends real types for all 29 keys", () => {
  const draft = { ...toDraft(settings), aiMinConfidence: "0,75", aiCheckConcurrency: "8", aiEnabled: false, loginHelpContact: "@help" };
  const values = draftToSettings(draft);
  assert.ok(values);
  assert.equal(Object.keys(values).length, 29);
  assert.equal(values.aiMinConfidence, 0.75);
  assert.equal(values.aiCheckConcurrency, 8);
  assert.equal(values.aiEnabled, false);
  assert.equal(values.loginHelpContact, "@help");
  assert.deepEqual([values.aiCheckModel, values.aiCheckReasoningEffort, values.lessonCallsMode, values.lessonCallTeacherIds], ["gpt-6.2-sol", "medium", "off", ""]);
});

test("stepNumberInput: one step inside the range, no float noise, a blank field starts at the bound", () => {
  const confidence = fieldOf("aiMinConfidence");
  assert.equal(stepNumberInput("0.6", confidence, 1), "0.65");
  assert.equal(stepNumberInput("0.65", confidence, 1), "0.7");
  assert.equal(stepNumberInput("0,6", confidence, -1), "0.55");
  assert.equal(stepNumberInput("1", confidence, 1), "1");
  assert.equal(stepNumberInput("0", confidence, -1), "0");

  const concurrency = fieldOf("aiCheckConcurrency");
  assert.equal(stepNumberInput("3", concurrency, 1), "4");
  assert.equal(stepNumberInput("16", concurrency, 1), "16");
  assert.equal(stepNumberInput("", concurrency, 1), "1");
  assert.equal(stepNumberInput("", concurrency, -1), "16");
  assert.equal(stepNumberInput("abc", concurrency, 1), "1");
  // An out-of-range value comes back into the range.
  assert.equal(stepNumberInput("50", concurrency, 1), "16");
  assert.equal(stepNumberInput("50", concurrency, -1), "16");
});

test("canStep: disabled at the bound, enabled for a value that needs fixing", () => {
  const concurrency = fieldOf("aiCheckConcurrency");
  assert.equal(canStep("16", concurrency, 1), false);
  assert.equal(canStep("16", concurrency, -1), true);
  assert.equal(canStep("1", concurrency, -1), false);
  assert.equal(canStep("", concurrency, 1), true);
  assert.equal(canStep("99", concurrency, -1), true);
});
