// Settings tab of the developer panel as data (docs/spec/07-developer-content.md §4.5, 95-sync-developer C5,
// §3.6.3, 97-sync-developer §2.3): the eight named groups, the 29 fields with the site's ranges, and the draft ⇄ `SiteSettings` conversion.
// Pure — covered by tests/developer-panel-settings.test.ts.
//
// The site silently resets a blank number to the env default and clamps an out-of-range one; 07 §7 item 11
// asks the app to validate the ranges on the phone instead, so an invalid field blocks the save here.
import type { ReasoningEffort, SiteSettings } from '@/api/types';
import { REASONING_EFFORTS } from '@/api/types';
import { LESSON_CALLS_MODES, parseIdList } from '@/domain/lesson-call';
import type { Dictionary } from '@/lib/i18n/dictionary';

type SettingsTexts = Dictionary['planner']['devPanel']['settings'];
/** Keys whose value is a line of text: `callsModes` holds an object. */
type SettingsText = { [K in keyof SettingsTexts]: SettingsTexts[K] extends string ? K : never }[keyof SettingsTexts];

type KeysOfType<T> = { [K in keyof SiteSettings]: SiteSettings[K] extends T ? K : never }[keyof SiteSettings];
export type BoolSettingKey = KeysOfType<boolean>;
export type NumberSettingKey = KeysOfType<number>;
export type EffortSettingKey = 'aiReasoningEffort' | 'aiCheckReasoningEffort';
export type TextSettingKey = Exclude<KeysOfType<string>, EffortSettingKey | 'lessonCallsMode' | 'lessonCallTeacherIds'>;

export type SwitchFieldSpec = {
  kind: 'bool';
  key: BoolSettingKey;
  label: SettingsText;
  /** Sub-label that follows the value («включена — …» / «выключена — …»). */
  onText?: SettingsText;
  offText?: SettingsText;
  /** Fixed explanatory sub-label (a hint). */
  hint?: SettingsText;
};
export type NumberFieldSpec = {
  kind: 'int' | 'float';
  key: NumberSettingKey;
  label: SettingsText;
  /** Absent: the caption is the range alone. */
  hint?: SettingsText;
  /** The hint says what will be deleted: it is there with the hints off too (98 O10; the site's `important`, 26.12.2026). */
  isConsequence?: boolean;
  min: number;
  max: number;
  step: number;
};
export type TextFieldSpec = { kind: 'text'; key: TextSettingKey; label: SettingsText; hint: SettingsText; maxLength: number };
export type EffortFieldSpec = { kind: 'effort'; key: EffortSettingKey; label: SettingsText; hint: SettingsText };
/** Where the lesson calls are on: nowhere, at the picked teachers, everywhere. The only field of its group, so its name is the group's title. */
export type CallsModeFieldSpec = { kind: 'callsMode'; key: 'lessonCallsMode'; label: SettingsText; hint: SettingsText };
/** The picked teachers of the mode «selected»; drawn only in it, kept in every mode. */
export type CallTeachersFieldSpec = { kind: 'callTeachers'; key: 'lessonCallTeacherIds'; label: SettingsText; hint: SettingsText };
export type SettingFieldSpec = SwitchFieldSpec | NumberFieldSpec | TextFieldSpec | EffortFieldSpec | CallsModeFieldSpec | CallTeachersFieldSpec;

export type SettingsGroupKey =
  | 'general'
  | 'checks'
  | 'lessonPlan'
  | 'classwork'
  | 'homeworkPlan'
  | 'calls'
  | 'files'
  | 'login';
/** `title` — the group's name on the page: that of its master switch where it has one (97-sync-developer §2.3). */
export type SettingsGroup = { key: SettingsGroupKey; title: SettingsText; fields: readonly SettingFieldSpec[] };

const int = (key: NumberSettingKey, label: SettingsText, hint: SettingsText | null, min: number, max: number): NumberFieldSpec => ({
  kind: 'int',
  key,
  label,
  ...(hint ? { hint } : {}),
  min,
  max,
  step: 1,
});

/** Groups and fields exactly as on the site's form (07 §4.5 table, 95-sync-developer C5). */
export const SETTINGS_GROUPS: readonly SettingsGroup[] = [
  {
    key: 'general',
    title: 'aiMaster',
    fields: [
      { kind: 'bool', key: 'aiEnabled', label: 'aiMaster', onText: 'aiOn', offText: 'aiOff' },
      { kind: 'text', key: 'aiModel', label: 'model', hint: 'modelHint', maxLength: 100 },
      { kind: 'text', key: 'aiShortlistModel', label: 'shortlistModel', hint: 'shortlistModelHint', maxLength: 100 },
      { kind: 'effort', key: 'aiReasoningEffort', label: 'effort', hint: 'effortHint' },
    ],
  },
  {
    key: 'checks',
    title: 'checks',
    fields: [
      { kind: 'text', key: 'aiCheckModel', label: 'checkModel', hint: 'checkModelHint', maxLength: 100 },
      { kind: 'effort', key: 'aiCheckReasoningEffort', label: 'checkEffort', hint: 'effortHint' },
      { kind: 'float', key: 'aiMinConfidence', label: 'minConfidence', hint: 'minConfidenceHint', min: 0, max: 1, step: 0.05 },
      int('aiDailyLimit', 'dailyLimit', 'dailyLimitHint', 1, 100_000),
      int('aiPerStudentHourlyLimit', 'hourlyLimit', null, 1, 1000),
      int('aiCheckConcurrency', 'checkConcurrency', 'checkConcurrencyHint', 1, 16),
    ],
  },
  {
    key: 'lessonPlan',
    title: 'lessonPlanOn',
    fields: [
      { kind: 'bool', key: 'lessonPlanEnabled', label: 'lessonPlanOn' },
      int('lessonPlanShortlistSize', 'shortlist', 'shortlistHint', 20, 150),
      int('lessonPlanMaxItems', 'maxItems', null, 5, 60),
      int('lessonPlanConcurrency', 'concurrency', 'concurrencyHint', 1, 10),
      int('aiPlanDailyLimit', 'planDailyLimit', 'planDailyLimitHint', 1, 100_000),
    ],
  },
  {
    key: 'classwork',
    title: 'lessonCheckOn',
    fields: [
      { kind: 'bool', key: 'lessonCheckEnabled', label: 'lessonCheckOn', hint: 'lessonCheckHint' },
      int('lessonCheckDailyLimit', 'lessonDailyLimit', 'lessonDailyLimitHint', 1, 100_000),
      // [MOBILE] (102 · 10.3) Without the site's hint «лимит выше, чем у ДЗ»: the school has given the homework as many.
      int('lessonCheckPerStudentHourlyLimit', 'lessonHourlyLimit', null, 1, 1000),
      int('lessonIdleWarnMinutes', 'idleWarn', 'idleWarnHint', 1, 120),
      int('lessonIdleAlertMinutes', 'idleAlert', 'idleAlertHint', 1, 240),
    ],
  },
  {
    key: 'homeworkPlan',
    title: 'homeworkPlanOn',
    fields: [
      { kind: 'bool', key: 'homeworkPlanEnabled', label: 'homeworkPlanOn' },
      int('homeworkPlanMaxItems', 'homeworkMaxItems', 'homeworkMaxItemsHint', 3, 60),
      int('homeworkPlanShortlistSize', 'homeworkShortlist', 'homeworkShortlistHint', 20, 150),
    ],
  },
  {
    key: 'calls',
    title: 'callsMode',
    fields: [
      { kind: 'callsMode', key: 'lessonCallsMode', label: 'callsMode', hint: 'callsModeHint' },
      { kind: 'callTeachers', key: 'lessonCallTeacherIds', label: 'callsTeachers', hint: 'callsTeachersHint' },
    ],
  },
  {
    key: 'files',
    title: 'files',
    fields: [
      { ...int('photoRetentionDays', 'retention', 'retentionHint', 0, 3650), isConsequence: true },
      int('maxPhotosPerAssignment', 'maxPhotos', 'maxPhotosHint', 1, 30),
      { ...int('completedChecksKept', 'checksKept', 'checksKeptHint', 1, 500), isConsequence: true },
    ],
  },
  {
    key: 'login',
    title: 'login',
    fields: [{ kind: 'text', key: 'loginHelpContact', label: 'loginHelp', hint: 'loginHelpHint', maxLength: 200 }],
  },
];

const ALL_FIELDS: readonly SettingFieldSpec[] = SETTINGS_GROUPS.flatMap((group) => group.fields);
const NUMBER_FIELDS = ALL_FIELDS.filter((field): field is NumberFieldSpec => field.kind === 'int' || field.kind === 'float');

/** What the form holds: numbers as typed text (a field may be blank while it is edited). */
export type SettingsDraft = { [K in keyof SiteSettings]: SiteSettings[K] extends number ? string : SiteSettings[K] };

/**
 * The typed values of the form and the stored ones they were typed over (as text). A save sends all of them, so a form that waited
 * while somebody else has saved is not taken up again: it would put his settings back.
 */
export type KeptSettings = { draft: SettingsDraft; over: string } | { draft: null; over: '' };
export const NO_KEPT_SETTINGS: KeptSettings = { draft: null, over: '' };

export function isKeptSettings(value: unknown): value is KeptSettings {
  if (typeof value !== 'object' || value === null) return false;
  const { draft, over } = value as Record<string, unknown>;
  return typeof over === 'string' && typeof draft === 'object';
}

/** Whether a field is on screen now: the list of teachers belongs to the mode «selected» alone. */
export function isFieldShown(field: SettingFieldSpec, draft: SettingsDraft): boolean {
  return field.kind !== 'callTeachers' || draft.lessonCallsMode === 'selected';
}

// ───────────────────────────── teachers with calls ─────────────────────────────

type Teacher = { id: string; name: string };

/** The picked teachers that still exist, in the order of the list; an id of a deleted teacher is not counted. */
export function pickedCallTeachers<T extends Teacher>(value: string, teachers: readonly T[]): T[] {
  const picked = new Set(parseIdList(value));
  return teachers.filter((teacher) => picked.has(teacher.id));
}

/** The stored value («id1,id2») after one teacher was ticked or unticked. */
export function toggleCallTeacher(value: string, id: string): string {
  const ids = parseIdList(value);
  return (ids.includes(id) ? ids.filter((picked) => picked !== id) : [...ids, id]).join(',');
}

/** The same set of teachers, whatever the order they were ticked in. */
function sameTeachers(left: string, right: string): boolean {
  return parseIdList(left).sort().join(',') === parseIdList(right).sort().join(',');
}

export function toDraft(settings: SiteSettings): SettingsDraft {
  const draft: Record<string, unknown> = { ...settings };
  for (const field of NUMBER_FIELDS) draft[field.key] = String(settings[field.key]);
  return draft as SettingsDraft;
}

/**
 * The number a field holds, or null when it must not be saved: blank, not a number, or outside the range.
 * A decimal comma is accepted (Russian keyboards); an integer field floors like the server does.
 */
export function parseNumberInput(text: string, spec: Pick<NumberFieldSpec, 'kind' | 'min' | 'max'>): number | null {
  const raw = text.trim().replace(',', '.');
  if (!/^-?\d+(\.\d*)?$|^-?\.\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  const value = spec.kind === 'int' ? Math.floor(parsed) : parsed;
  return value >= spec.min && value <= spec.max ? value : null;
}

/** Keys of the numeric fields that cannot be saved as typed. */
export function invalidFields(draft: SettingsDraft): NumberSettingKey[] {
  return NUMBER_FIELDS.filter((field) => parseNumberInput(draft[field.key], field) === null).map((field) => field.key);
}

function normalizeEffort(value: string): ReasoningEffort | null {
  return (REASONING_EFFORTS as readonly string[]).includes(value) ? (value as ReasoningEffort) : null;
}

/** The full set of 29 values to send (the site's form always posts all of them), or null while a field is invalid. */
export function draftToSettings(draft: SettingsDraft): SiteSettings | null {
  const settings: Record<string, unknown> = { ...draft };
  for (const field of NUMBER_FIELDS) {
    const value = parseNumberInput(draft[field.key], field);
    if (value === null) return null;
    settings[field.key] = value;
  }
  if (normalizeEffort(draft.aiReasoningEffort) === null || normalizeEffort(draft.aiCheckReasoningEffort) === null) return null;
  if (!LESSON_CALLS_MODES.includes(draft.lessonCallsMode)) return null;
  return settings as unknown as SiteSettings;
}

/** Whether the form differs from what the server has. A number is compared by value ("0.60" equals 0.6). */
export function isDraftDirty(draft: SettingsDraft, settings: SiteSettings): boolean {
  return ALL_FIELDS.some((field) => {
    if (field.kind === 'int' || field.kind === 'float') {
      const value = parseNumberInput(draft[field.key], field);
      return value === null || value !== settings[field.key];
    }
    if (field.kind === 'callTeachers') return !sameTeachers(draft[field.key], settings[field.key]);
    return draft[field.key] !== settings[field.key];
  });
}

/**
 * Text of a number field after one press of its stepper. A field that holds nothing usable starts from the
 * nearest bound; the result never leaves the range and carries no float noise (0.6 + 0.05 → "0.65").
 */
export function stepNumberInput(text: string, spec: NumberFieldSpec, direction: 1 | -1): string {
  const raw = Number(text.trim().replace(',', '.'));
  const current = text.trim() !== '' && Number.isFinite(raw) ? raw : direction === 1 ? spec.min - spec.step : spec.max + spec.step;
  const next = Math.min(spec.max, Math.max(spec.min, current + direction * spec.step));
  return String(spec.kind === 'int' ? Math.floor(next) : Math.round(next * 100) / 100);
}

/** Whether a stepper button has somewhere to go. */
export function canStep(text: string, spec: NumberFieldSpec, direction: 1 | -1): boolean {
  const value = parseNumberInput(text, spec);
  if (value === null) return true;
  return direction === 1 ? value < spec.max : value > spec.min;
}
