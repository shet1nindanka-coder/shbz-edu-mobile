// Pure rules of the topic edit screen (docs/spec/07-developer-content.md §1.3, §1.3.1, §1.3.2, §4.9).
// No React, no React Native: covered by tests/content-edit.test.ts.
import type { NumbersChangePreview, TopicNumber, UpdateTopicRequest } from '@/api/types';
import { normalizeHomeworkNumber } from '@/domain/numbers';
import { isUnsavedText } from '@/domain/topic-number-drafts';
import type { Dictionary } from '@/lib/i18n';

import { hasLatex } from '../shared/number-fill-status';

/** The site's `ANSWERS_PAGE_SIZE`: the statements-and-answers block shows ten numbers per page. */
export const ANSWERS_PAGE_SIZE = 10;

/** Prefill of the numbers field: every number of the topic in display order, joined by ", " (the site's edit page). */
export function numbersFieldText(numbers: readonly Pick<TopicNumber, 'number'>[]): string {
  return numbers.map((entry) => entry.number).join(', ');
}

const LAST_SEPARATORS = /[\s,]+$/;

/** The list as it is before the next number is typed: «401-404, ». «Добавить номер» of «Задачи» puts the cursor there. */
export function withRoomForNumber(text: string): string {
  const list = text.replace(LAST_SEPARATORS, '');
  return list === '' ? '' : `${list}, `;
}

/** The comma of `withRoomForNumber` alone is no change of the list. */
export function isSameNumbersText(left: string, right: string): boolean {
  return left.replace(LAST_SEPARATORS, '') === right.replace(LAST_SEPARATORS, '');
}

/** The first of the numbers a save has added; null — it has added none, or has taken some away: then there is more to look at than that. */
export function firstAddedNumber(before: readonly Pick<TopicNumber, 'number'>[], after: readonly Pick<TopicNumber, 'number'>[]): string | null {
  const known = new Set(before.map((entry) => entry.number));
  const kept = new Set(after.map((entry) => entry.number));
  if (before.some((entry) => !kept.has(entry.number))) return null;
  return after.find((entry) => !known.has(entry.number))?.number ?? null;
}

export type TopicFormValues = { title: string; description: string; numbers: string };

/** The site's `required` fields: the title and the numbers text (the description is optional). */
export function missingRequiredField(values: TopicFormValues): 'title' | 'numbers' | null {
  if (values.title.trim().length === 0) return 'title';
  if (values.numbers.trim().length === 0) return 'numbers';
  return null;
}

// ───────────────────────────── destructive change of the number set ─────────────────────────────

type RemovedNumber = NumbersChangePreview['removed'][number];

/** Rows of the confirmation dialog: removed numbers that carry student work. */
export function dangerousNumbers(plan: NumbersChangePreview): RemovedNumber[] {
  return plan.removed.filter((entry) => entry.hasStudentWork);
}

/** Removed numbers that sit in an issued homework — named in the acknowledgement checkbox. */
export function assignedNumbers(plan: NumbersChangePreview): RemovedNumber[] {
  return plan.removed.filter((entry) => entry.isAssigned);
}

/** The destructive button stays disabled until the acknowledgement is ticked (when one is asked for). */
export function canConfirmRemoval(plan: NumbersChangePreview, allowAssigned: boolean): boolean {
  return !plan.requiresAssignedConfirmation || allowAssigned;
}

/** The confirmation part of `PATCH /topics/{topicId}` for a plan the user accepted. */
export function removalConfirmation(
  plan: NumbersChangePreview,
  allowAssigned: boolean,
): Pick<UpdateTopicRequest, 'confirmNumbersRemoval' | 'allowAssignedRemoval'> {
  return {
    confirmNumbersRemoval: dangerousNumbers(plan).map((entry) => entry.number),
    allowAssignedRemoval: plan.requiresAssignedConfirmation && allowAssigned,
  };
}

/** `details` of `409 numbersConfirm` / `409 numbersAssigned` is a fresh preview — checked before it is trusted. */
export function isNumbersChangePreview(value: unknown): value is NumbersChangePreview {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<Record<keyof NumbersChangePreview, unknown>>;
  return (
    typeof candidate.keptCount === 'number' &&
    Array.isArray(candidate.added) &&
    Array.isArray(candidate.removed) &&
    typeof candidate.requiresConfirmation === 'boolean' &&
    typeof candidate.requiresAssignedConfirmation === 'boolean'
  );
}

/**
 * What a failed preview means for the save (§1.3.1 step 3: "show the error and submit anyway — the server
 * re-checks"). Refusals the save would repeat word for word end the attempt with the preview's own,
 * more specific text; everything else (network, rate limit, 5xx) saves as is.
 */
export function previewFailureAction(code: string | undefined): 'stop' | 'saveAnyway' {
  return code === 'emptyNumbers' || code === 'numbersTwin' || code === 'topicNotFound' ? 'stop' : 'saveAnyway';
}

// ───────────────────────────── statements and answers: pages ─────────────────────────────

export function pageCountOf(total: number, pageSize = ANSWERS_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** Keeps the page inside `1..pageCount` (the list shrinks when numbers are removed). */
export function clampPage(page: number, pageCount: number): number {
  if (!Number.isFinite(page)) return 1;
  return Math.min(Math.max(1, Math.floor(page)), Math.max(1, pageCount));
}

export function pageSlice<T>(items: readonly T[], page: number, pageSize = ANSWERS_PAGE_SIZE): T[] {
  const start = (clampPage(page, pageCountOf(items.length, pageSize)) - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

/** «Показаны номера {start}-{end} из {total}»: 1-based positions, `0-0` for an empty topic. */
export function pageRange(total: number, page: number, pageSize = ANSWERS_PAGE_SIZE): { start: number; end: number } {
  if (total <= 0) return { start: 0, end: 0 };
  const current = clampPage(page, pageCountOf(total, pageSize));
  return { start: (current - 1) * pageSize + 1, end: Math.min(current * pageSize, total) };
}

/**
 * The entry a number label points at: compared by the normalised form, as the site's `?number=N` is
 * («007» finds «7»). `null` when the topic has no such number.
 */
export function findNumberEntry<T extends Pick<TopicNumber, 'number'>>(numbers: readonly T[], label: string | null): T | null {
  if (label === null || !/^\d+$/.test(label)) return null;
  const wanted = normalizeHomeworkNumber(label);
  return numbers.find((entry) => normalizeHomeworkNumber(entry.number) === wanted) ?? null;
}

/** 1-based page of the statements-and-answers list that holds `label`; `null` when the topic has no such number. */
export function pageOfNumber(numbers: readonly Pick<TopicNumber, 'number'>[], label: string | null, pageSize = ANSWERS_PAGE_SIZE): number | null {
  const entry = findNumberEntry(numbers, label);
  return entry === null ? null : Math.floor(numbers.indexOf(entry) / pageSize) + 1;
}

/** A text of a number: saved, not there yet, or typed and waiting for its «Сохранить». */
export type NumberTextState = 'saved' | 'missing' | 'unsaved';

export type NumberRowView = {
  condition: NumberTextState;
  answer: NumberTextState;
  /** What the number still needs («Условие не сохранено», «Без ответа»); [] — both texts are saved. */
  parts: string[];
  /** A typed text is not saved: the caption is in the colour of a warning (98 R11). */
  warning: boolean;
};

/** A row of the statements-and-answers list: only what is missing or not saved (97-sync-developer §2.7). */
export function numberRowView(
  entry: Pick<TopicNumber, 'conditionLatex' | 'answerLatex'>,
  draft: { condition: string | null; answer: string | null } | null,
  t: Dictionary['topics']['answerManager'],
): NumberRowView {
  // A draft is compared with what is saved NOW: the same text saved elsewhere meanwhile is not «не сохранено».
  const stateOf = (typed: string | null, saved: string | null): NumberTextState =>
    typed !== null && isUnsavedText(typed, saved) ? 'unsaved' : hasLatex(saved) ? 'saved' : 'missing';
  const condition = stateOf(draft?.condition ?? null, entry.conditionLatex);
  const answer = stateOf(draft?.answer ?? null, entry.answerLatex);
  const parts = [
    condition === 'unsaved' ? t.unsavedCondition : condition === 'missing' ? t.noCondition : null,
    answer === 'unsaved' ? t.unsavedAnswer : answer === 'missing' ? t.noAnswer : null,
  ].filter((part) => part !== null);
  return { condition, answer, parts, warning: condition === 'unsaved' || answer === 'unsaved' };
}

// ───────────────────────────── what is typed and not saved ─────────────────────────────

type Field = keyof TopicFormValues;

/**
 * What is typed over the saved topic, by field; null — as it is saved. `over` — the saved value it was typed over: kept until another
 * day (`useKeptForm`), a list of numbers must not wipe out what another developer has saved since.
 */
export type TopicDrafts = Readonly<Record<Field, { text: string; over: string } | null>>;
export const NO_TOPIC_DRAFTS: TopicDrafts = { title: null, description: null, numbers: null };
const FIELDS: readonly Field[] = ['title', 'description', 'numbers'];

export function isTopicDrafts(value: unknown): value is TopicDrafts {
  if (typeof value !== 'object' || value === null) return false;
  const drafts = value as Record<string, unknown>;
  return FIELDS.every((field) => {
    const draft = drafts[field];
    if (draft === null) return true;
    if (typeof draft !== 'object' || draft === undefined) return false;
    const { text, over } = draft as Record<string, unknown>;
    return typeof text === 'string' && typeof over === 'string';
  });
}

export function hasTopicDrafts(drafts: TopicDrafts): boolean {
  return FIELDS.some((field) => drafts[field] !== null);
}

/** The text of a field: what was typed — in this visit (`here`), or earlier over the very value that is still saved — else the saved one. */
export function draftedValue(drafts: TopicDrafts, field: Field, saved: string, here: boolean): string {
  const draft = drafts[field];
  return draft && (here || draft.over === saved) ? draft.text : saved;
}

/** The draft after a keystroke; the saved text typed back is no draft. */
export function typedOver(text: string, saved: string): TopicDrafts[Field] {
  return text === saved ? null : { text, over: saved };
}

/** What is typed about a topic that is not created yet. */
export type NewTopicForm = TopicFormValues;
export const EMPTY_NEW_TOPIC: NewTopicForm = { title: '', description: '', numbers: '' };

export function isNewTopicForm(value: unknown): value is NewTopicForm {
  return typeof value === 'object' && value !== null && FIELDS.every((field) => typeof (value as Record<string, unknown>)[field] === 'string');
}

export function isNewTopicEmpty(form: NewTopicForm): boolean {
  return FIELDS.every((field) => form[field].trim() === '');
}
