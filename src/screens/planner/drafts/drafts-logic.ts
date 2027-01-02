// Pure rules of the homework-draft screens (docs/spec/97-sync-staff.md §2.6 – §2.8; 98 §3.5, R17 – R19): the rows of the
// list, the create form and its request body, the number picker's topics, set editing and what an issue answer means.
// No React, no RN imports — unit-tested in tests/planner-drafts.test.ts.
import type {
  ComposeBoardTopic,
  CreateHomeworkPlanInput,
  HomeworkNumberStatus,
  HomeworkPlanBoardModel,
  HomeworkPlanItem,
  HomeworkPlanListItem,
  HomeworkPlanNewModel,
  HomeworkPlanParticipant,
  HomeworkPlanStatus,
  IssueResult,
  LessonBankTopic,
  LessonBoardItem,
  LessonBoardParticipant,
  StudentHomeworkDraft,
} from '@/api/types';
import { LIMITS, META_LIMITS } from '@/api/types/limits';
import type { PickerTopic } from '@/components/lesson-number-picker';
import { pickerTimeMissing, pickerValueInPast } from '@/domain/datetime-picker-value';
import { formatDayMonth, issuedDeadline } from '@/domain/dates';
import { deadlineCaption, type DeadlineCaption, type DeadlineCaptionCopy } from '@/domain/deadline-caption';
import { FOLDED_LIST_STEP } from '@/domain/folded-list';
import { OFFERED_DAILY_MINUTES, daysUntil } from '@/domain/homework-plan';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { keepNames, keepTogether, keepWhen } from '@/domain/keep-together';
import { toEpochMs } from '@/domain/moscow-time';
import { planErrorCodeOf } from '@/domain/plan-error';
import { shortStudentNames } from '@/domain/teacher-attention';
import { formatDuration, type DurationTexts } from '@/domain/teacher-hours';
import { DEVICE_ZONE, parseLocalDateTimeInput, toLocalDateTimeInput, type DisplayZone } from '@/domain/time-zone';
import { topicOfSet, topicsMeantIn } from '@/domain/topic-of-set';
import { getDictionary } from '@/i18n/get-dictionary';
import { format, plural, type Locale } from '@/lib/i18n';
import { LOCALES } from '@/lib/i18n/locale';
import type { HomeworkDraftSeed, HomeworkWish } from '@/services/homework-memory';

import { standingPlanError } from '../shared/plan-state';

// ───────────────────────────── list ─────────────────────────────

/** Portions of the list on the screen; `issued: 0` — the issued drafts are folded and are not read. */
export type DraftPortions = { drafts: number; issued: number };

/**
 * How many issued drafts to show: what the teacher has chosen, else folded — but on a tablet without a single prepared
 * draft the fold opens by itself, or the second panel would stand empty (design §1 rule 7).
 */
export function issuedPortion(chosen: number | null, tablet: boolean, onlyIssued: boolean): number {
  if (chosen !== null) return chosen;
  return tablet && onlyIssued ? FOLDED_LIST_STEP : 0;
}

/** Everybody of the draft has the homework (the server's rule of the fold «Выданные»). */
export function issuedToAll(draft: Pick<HomeworkPlanListItem, 'issuedCount' | 'participantsCount'>): boolean {
  return draft.participantsCount > 0 && draft.issuedCount >= draft.participantsCount;
}

/** «ДЗ · Логарифмы», «ДЗ», “Homework · Logarithms”: the title the server gives a draft, in the language of whoever made its set. */
const AUTO_TITLES = LOCALES.map((locale) => getDictionary(locale).apiPlanner.homeworkPlans);

function isAutoTitle(title: string): boolean {
  return AUTO_TITLES.some(({ draftAutoTitle, draftAutoTitleNoTopic }) => title === draftAutoTitleNoTopic || title.startsWith(format(draftAutoTitle, { topic: '' })));
}

/** So many students are named in one line; of more the first ones, and how many others. */
const NAMED = 3;

/** Names that are short enough already: «Вера, Кирилл, Саша и ещё 2». A full one is not torn between two lines. */
function enumerated(names: readonly string[], andMore: string): string {
  const shown = names.slice(0, NAMED);
  const line = keepNames(shown.join(', '), shown);
  const more = names.length - NAMED;
  return more > 0 ? `${line} ${keepTogether(format(andMore, { n: more }))}` : line;
}

/**
 * Several students in one line, by their first names — the full name where two share it —, from the fourth on «… и ещё 2»: the answer to «Выдать всем», the
 * row of a draft, «Продолжить: …». `andMore` — `m.planner.lessonBoard.finish.andMore`.
 */
export function namesInLine(names: readonly string[], andMore: string): string {
  return enumerated(shortStudentNames(names), andMore);
}

/**
 * What a row of the list shows (98 §3.5). A draft is named by its students — «Вера, Кирилл, Саша»: two of them for «3 ученика» on one topic could not be
 * told apart (102 · 2.1) —, and what it is takes the first place of the caption: the title of its own it has («Добор по теме», as its page is called), else
 * its topic — «ДЗ · …» gives way to the names.
 */
export function draftRowName(
  // The names are not in an answer an older build has left on the disk, nor in the site's own yet: the title stands alone then.
  plan: Pick<HomeworkPlanListItem, 'title' | 'topicTitle' | 'soloStudentName'> & { studentNames?: readonly string[] },
  andMore: string,
): { title: string; fact: string | null } {
  const about = isAutoTitle(plan.title) ? (plan.topicTitle ?? plan.title) : plan.title;
  if (plan.soloStudentName !== null) return { title: plan.soloStudentName, fact: about };
  const names = plan.studentNames ?? [];
  return names.length > 0 ? { title: namesInLine(names, andMore), fact: about } : { title: plan.title, fact: null };
}

/** From so many days on a row says when its draft was made: of a fresh one it is no news. */
const OLD_DRAFT_MS = 14 * 24 * 60 * 60_000;

/**
 * «собран 27 ноября»: among twelve drafts nothing told the ones of last month from those of today (Игорь, round 9). `shown` — the eye has it
 * too, in the row, on the page and in the panel of a tablet; of a fresh one it is only spoken. Null — issued to everybody: it is no draft any more.
 */
export function draftMade(
  draft: { createdAt: string; issuedCount: number; participantsCount: number },
  now: number,
  template: string,
  locale: Locale,
  zone: DisplayZone = DEVICE_ZONE,
): { text: string; shown: boolean } | null {
  if (issuedToAll(draft)) return null;
  return { text: format(template, { date: formatDayMonth(draft.createdAt, locale, zone, now) }), shown: now - Date.parse(draft.createdAt) >= OLD_DRAFT_MS };
}

/** How many picks have left somebody without numbers, as far as the list knows: whose set is empty it says of one student only. */
export function failedPicks(plan: Pick<HomeworkPlanListItem, 'failedCount' | 'soloItemsCount'>): number {
  return plan.soloItemsCount ? 0 : plan.failedCount;
}

export type DraftRowMark = { kind: 'errors'; count: number } | { kind: 'selecting' } | { kind: 'partly'; issued: number; total: number } | { kind: 'numbers'; count: number } | null;

/**
 * The one element on the right of a row: the first that applies; the size of a set only for one student — sets differ. A failed
 * pick of the only student whose numbers are there is no error: an edit has changed nothing, and the draft says so quietly.
 */
export function draftRowMark(plan: Pick<HomeworkPlanListItem, 'failedCount' | 'pendingCount' | 'issuedCount' | 'participantsCount' | 'soloItemsCount'>): DraftRowMark {
  if (failedPicks(plan) > 0) return { kind: 'errors', count: plan.failedCount };
  if (plan.pendingCount > 0) return { kind: 'selecting' };
  if (plan.issuedCount > 0 && !issuedToAll(plan)) return { kind: 'partly', issued: plan.issuedCount, total: plan.participantsCount };
  return plan.soloItemsCount ? { kind: 'numbers', count: plan.soloItemsCount } : null;
}

/**
 * The one caption of a draft — its deadline, worded like the caption of a homework row («до пятницы»,
 * «завтра, 20:00», «просрочено 2 дня»). A passed deadline asks for attention only while somebody has not
 * got the homework (such a set cannot be issued any more); a draft issued to everyone just names the day.
 */
export function draftDeadlineCaption(
  draft: { deadlineAt: string | null; issuedCount: number; participantsCount: number },
  now: number,
  locale: Locale,
  copy: DeadlineCaptionCopy,
  zone: DisplayZone = DEVICE_ZONE,
): DeadlineCaption {
  const caption = deadlineCaption(draft.deadlineAt, false, now, locale, copy, zone);
  if (!caption.attention || !issuedToAll(draft)) return caption;
  return { text: format(copy.date, { date: formatDayMonth(draft.deadlineAt ?? '', locale, zone, now) }), attention: false, urgent: false };
}

// ───────────────────────────── new draft ─────────────────────────────

export type DraftSource = { lessonId: string; studentId?: string } | { studentId: string };

/**
 * Which route parameter decides the form: a lesson first (with `studentId` it narrows the homework to that
 * participant), then a single student. None of them → `null`: the page opens on the student chooser.
 */
export function draftSourceOf(params: { lessonId?: string; studentId?: string }): DraftSource | null {
  const lessonId = params.lessonId?.trim();
  const studentId = params.studentId?.trim();
  if (lessonId) return studentId ? { lessonId, studentId } : { lessonId };
  if (studentId) return { studentId };
  return null;
}

/** A stable key of the source: a different source is a different form. */
export function draftSourceKey(source: DraftSource): string {
  if ('lessonId' in source) return `lesson-${source.lessonId}-${source.studentId ?? 'all'}`;
  return `student-${source.studentId}`;
}

/** «Задания»: the AI selects them, or the teacher ticks them in the number grid. */
export type DraftMode = 'ai' | 'manual';

export type DraftFormState = {
  mode: DraftMode;
  /** Device wall clock `YYYY-MM-DDTHH:mm`, or "" when not picked. */
  deadlineAt: string;
  studentIds: readonly string[];
  /** AI: minutes a day the student has, and the topic and wishes in words (no topic picker, owner 01.12.2026). */
  dailyMinutes: number;
  teacherNote: string;
  /** By hand: the picked numbers. */
  numberIds: readonly string[];
};

/** A deadline is picked and still ahead (device clock). */
export function deadlineReady(value: string, now: Date = new Date()): boolean {
  const trimmed = value.trim();
  return trimmed !== '' && !pickerTimeMissing(trimmed) && !pickerValueInPast(trimmed, now);
}

/** The draft can be created: a deadline ahead, somebody to give it to and — by hand — at least one number. */
export function draftFormReady(state: Pick<DraftFormState, 'mode' | 'deadlineAt' | 'studentIds' | 'numberIds'>, now: Date = new Date()): boolean {
  return deadlineReady(state.deadlineAt, now) && state.studentIds.length > 0 && (state.mode === 'ai' || state.numberIds.length > 0);
}

const DAILY = META_LIMITS.homeworkDailyMinutes;

/** What the form opens with; `mode: null` — the form's own default. */
export type DraftFormStart = Pick<DraftFormState, 'deadlineAt' | 'dailyMinutes' | 'teacherNote' | 'numberIds'> & { mode: DraftMode | null };

/**
 * The beginning handed over by another screen («Такое же ещё ученику», «Подобрать с ИИ» at the student), as the fields of the
 * form. It is about the student it names, or about anybody. A deadline that has passed is not offered; of the numbers only those
 * this student can still be given are left, and with them the form opens on «Выбрать вручную». `lastMinutes` — of the homework before
 * (`useLastMinutes`), where the seed has none of its own; without either the app offers half an hour, not the hour of the server (102 · 10.6).
 */
export function draftFormStart(
  seed: HomeworkDraftSeed | null,
  form: Pick<HomeworkPlanNewModel, 'members' | 'topics'>,
  now: Date = new Date(),
  zone: DisplayZone = DEVICE_ZONE,
  lastMinutes: number | null = null,
): DraftFormStart {
  const solo = form.members.length === 1 ? form.members[0] : undefined;
  const start = seed && (seed.studentId === undefined || seed.studentId === solo?.id) ? seed : {};
  const deadlineAt = toLocalDateTimeInput(start.deadlineAt ?? null, zone);
  const free = new Set(form.topics.flatMap((topic) => topic.numbers.flatMap((number) => (solo && isCountedAsSolved(number.status) ? [] : [number.id]))));
  const numberIds = (start.numberIds ?? []).filter((id) => free.has(id)).slice(0, LIMITS.maxItemsPerPart);
  return {
    deadlineAt: deadlineReady(deadlineAt, now) ? deadlineAt : '',
    dailyMinutes: clampDailyMinutes(start.minutes ?? lastMinutes ?? OFFERED_DAILY_MINUTES),
    teacherNote: (start.note ?? '').slice(0, META_LIMITS.maxTeacherNoteLength),
    numberIds,
    mode: numberIds.length > 0 ? 'manual' : null,
  };
}

/**
 * «Такое же ещё ученику»: the same wish for the AI — it knows what the other student has solved — else, of a set nobody asked for
 * in words, its numbers. The deadline goes along.
 */
export function sameDraftSeed(plan: Pick<HomeworkPlanBoardModel, 'deadlineAt'>, items: readonly Pick<HomeworkPlanItem, 'homeworkNumberId'>[], wish: HomeworkWish | null): HomeworkDraftSeed {
  const asked = wish !== null && wish.note !== '';
  return {
    ...(plan.deadlineAt ? { deadlineAt: plan.deadlineAt } : {}),
    ...(asked ? { note: wish.note, minutes: wish.minutes } : items.length > 0 ? { numberIds: setNumberIds(items) } : {}),
  };
}

export function clampDailyMinutes(value: number): number {
  if (!Number.isFinite(value)) return OFFERED_DAILY_MINUTES;
  return Math.min(DAILY.max, Math.max(DAILY.min, Math.round(value)));
}

/**
 * Body of `POST /teacher/homework-plans`. No title and no topic: the server names the draft «ДЗ · Тема» by its numbers. The
 * wish belongs to the AI pick; a set picked by hand sends its numbers instead. The minutes go along with either (102 · 10.6): the draft keeps them, and the
 * AI may be asked to pick it anew later — with none it would count by the server's hour.
 */
export function buildDraftInput(state: DraftFormState, form: Pick<HomeworkPlanNewModel, 'sourceLessonId'>, zone: DisplayZone = DEVICE_ZONE): CreateHomeworkPlanInput {
  const instant = parseLocalDateTimeInput(state.deadlineAt, zone);
  return {
    // A malformed picker value still goes out as typed: the server answers `400 topicAndDeadlineRequired`.
    deadlineAt: instant ? instant.toISOString() : state.deadlineAt,
    ...(form.sourceLessonId ? { sourceLessonId: form.sourceLessonId } : {}),
    studentIds: [...state.studentIds],
    dailyMinutes: clampDailyMinutes(state.dailyMinutes),
    ...(state.mode === 'ai' ? { teacherNote: state.teacherNote.trim() } : { numberIds: [...state.numberIds] }),
  };
}

/**
 * «всего до срока ≈ 5 ч»: the volume the AI is given — minutes a day × calendar days until the deadline (1…60). `null`
 * while no deadline ahead is picked. A value, not a hint: it stays with the hints off.
 */
export function draftTotalTime(dailyMinutes: number, deadlineAt: string, now: number, texts: { totalTime: string; duration: DurationTexts }, zone: DisplayZone = DEVICE_ZONE): string | null {
  const instant = deadlineReady(deadlineAt, new Date(now)) ? parseLocalDateTimeInput(deadlineAt, zone) : null;
  if (!instant) return null;
  // Only the figure is held in one piece with its «≈»: in English the rest of the sentence stands after it.
  const time = keepTogether(formatDuration(clampDailyMinutes(dailyMinutes) * daysUntil(instant, new Date(now)), texts.duration));
  return format(texts.totalTime, { time }).replace('≈ ', '≈\u00a0');
}

// ───────────────────────────── the number picker ─────────────────────────────

/**
 * The topics of the form's picker for ONE student, from his own form: the grid with his marks, a counted number locked with its reason (a homework
 * takes no such number, 98 O4). Of several — `groupPickerTopics`.
 */
export function formPickerTopics(
  topics: readonly ComposeBoardTopic[],
  solvedBlocked: string,
  facts: {
    noteOf: (homeworkNumberId: string) => string | null;
    isOnLesson: (homeworkNumberId: string) => boolean;
    isOnLessonAhead?: (homeworkNumberId: string) => boolean;
    isGiven?: (homeworkNumberId: string) => boolean;
  } | null = null,
): PickerTopic[] {
  return topics.map((topic) => ({
    ...topic,
    numbers: topic.numbers.map((number) => {
      // «Уже был на занятии · на занятии сегодня, ещё без отметки» says one lesson twice, and so does «Есть в запланированном занятии · на
      // занятии завтра, 19:00». A note about a homework takes nothing away.
      const isNoted = number.lessonMark === 'past' ? facts?.isOnLesson(number.id) : facts?.isOnLessonAhead?.(number.id);
      return {
        ...number,
        note: facts?.noteOf(number.id) ?? null,
        ...(facts?.isGiven ? { given: facts.isGiven(number.id) } : {}),
        lessonMark: isNoted ? null : number.lessonMark,
        blockedReason: isCountedAsSolved(number.status) ? solvedBlocked : null,
      };
    }),
  }));
}

/** One of several students the same numbers are picked for. `topics` — of his own form; null — it has not been read, and nothing is said about him. */
export type MemberMarks = { name: string; topics: readonly ComposeBoardTopic[] | null };

/** `m.planner.draftNew` with `lessonBoard.finish.andMore`. */
export type GroupNoteTexts = { countedAll: string; skipsOne: string; skipsMany: string; inHomeworkOf: string; andMore: string };

/**
 * The picker for several students (102 · 2.1): the bank without marks — «не отмечено» would be said about nobody — where a card says by name whom its
 * number does not fit. The first that applies: counted for all — locked, in the fold «Уже засчитаны»; counted for some — it can be picked, and they do not get
 * it (`countedToLeave`): locked for all of them, three students at different places had nothing left to pick; in a homework ahead of some, of all — in the
 * fold «Уже заданы». Nobody ticked, or nothing read — the bare bank.
 */
export function groupPickerTopics(topics: readonly ComposeBoardTopic[], members: readonly MemberMarks[], texts: GroupNoteTexts): PickerTopic[] {
  // Short among all of them: «Вера не получит» of two with this name would leave the teacher guessing.
  const names = shortStudentNames(members.map((member) => member.name));
  const known = members.flatMap((member, index) =>
    member.topics === null ? [] : [{ name: names[index] ?? member.name, numbers: new Map(member.topics.flatMap((topic) => topic.numbers.map((number) => [number.id, number] as const))) }],
  );
  const ofWhom = (is: (number: ComposeBoardTopic['numbers'][number]) => boolean, id: string) =>
    known.flatMap((member) => {
      const number = member.numbers.get(id);
      return number !== undefined && is(number) ? [member.name] : [];
    });
  const isAll = (who: readonly string[]) => who.length === members.length;
  return topics.map((topic) => ({
    ...topic,
    numbers: topic.numbers.map((number) => {
      const bare = { ...number, status: undefined, lessonMark: null, inHomeworkUntil: null };
      const counted = ofWhom(({ status }) => isCountedAsSolved(status), number.id);
      if (counted.length > 0) {
        if (isAll(counted)) return { ...bare, blockedReason: texts.countedAll };
        const [name = ''] = counted;
        return { ...bare, note: counted.length === 1 ? format(texts.skipsOne, { name }) : format(texts.skipsMany, { names: enumerated(counted, texts.andMore) }) };
      }
      const inHomework = ofWhom(({ inHomeworkUntil }) => inHomeworkUntil !== null, number.id);
      return inHomework.length > 0 ? { ...bare, note: format(texts.inHomeworkOf, { names: enumerated(inHomework, texts.andMore) }), given: isAll(inHomework) } : bare;
    }),
  }));
}

/** What `saveLessonItems` is asked for one student: the numbers that stay, and all he has. */
export type SetWithoutCounted = { participantId: string; rest: string[]; known: string[] };

/**
 * A set made by hand for several is one for all of them, and «Выдать всем» refuses a student altogether for one number he has counted: whoever has such is to
 * lose it before the page of the draft opens (102 · 2.1). Nothing may be left of his set — the page then says so at his name.
 */
export function countedToLeave(participants: readonly Pick<HomeworkPlanParticipant, 'id' | 'items' | 'statuses'>[]): SetWithoutCounted[] {
  return participants.flatMap(({ id, items, statuses }) => {
    const known = setNumberIds(items);
    const rest = known.filter((numberId) => !isCountedAsSolved(statuses[numberId] ?? null));
    return rest.length < known.length ? [{ participantId: id, rest, known }] : [];
  });
}

/**
 * The topics of «+ Добавить номер» of a draft: the bank without the numbers of the set, the topics of the draft first,
 * with the student's marks and with where else a number is already; a counted number is locked with its reason. A topic with nothing
 * to add is dropped.
 */
export function draftPickerTopics(
  bank: readonly LessonBankTopic[],
  input: {
    topicIds: readonly string[];
    existingIds: readonly string[];
    statuses: Readonly<Record<string, HomeworkNumberStatus>>;
    inHomeworkUntil: Readonly<Record<string, string>>;
    /** Where else the number is already: on a lesson without a mark, in a homework that is overdue (`useStudentNumberFacts`). */
    noteOf?: (homeworkNumberId: string) => string | null;
    /** He has it to solve already: it is folded after the others (`PickerNumber.given`). */
    isGiven?: (homeworkNumberId: string) => boolean;
  },
  solvedBlocked: string,
): PickerTopic[] {
  const taken = new Set(input.existingIds);
  const place = (topicId: string) => {
    const index = input.topicIds.indexOf(topicId);
    return index < 0 ? input.topicIds.length : index;
  };
  return bank
    .flatMap((topic) => {
      const numbers = topic.numbers
        .filter((number) => !taken.has(number.id))
        .map((number) => {
          const status = input.statuses[number.id] ?? null;
          return {
            id: number.id,
            number: number.number,
            status,
            lessonMark: null,
            inHomeworkUntil: input.inHomeworkUntil[number.id] ?? null,
            note: input.noteOf?.(number.id) ?? null,
            ...(input.isGiven ? { given: input.isGiven(number.id) } : {}),
            blockedReason: isCountedAsSolved(status) ? solvedBlocked : null,
          };
        });
      return numbers.length > 0 ? [{ id: topic.topicId, title: topic.topicTitle, totalNumbers: numbers.length, conditionsLoaded: false, numbers }] : [];
    })
    // A stable sort: the other topics keep the order of the bank.
    .sort((left, right) => place(left.id) - place(right.id));
}

/**
 * The topic «+ Добавить номер» of a draft opens on: of the student's set; of an empty one — of what it was asked for
 * («логарифмы, 4 задачи»), which the AI has just found nothing for. Null — the first of the list, the draft's own topic.
 */
export function draftAddTopic(bank: readonly LessonBankTopic[], items: readonly Pick<HomeworkPlanItem, 'homeworkNumberId'>[], wish: string): string | null {
  if (items.length > 0) return topicOfSet(bank, setNumberIds(items));
  const topics = bank.map((topic) => ({ id: topic.topicId, title: topic.topicTitle }));
  return topicsMeantIn(wish, topics)[0]?.id ?? null;
}

/** How many more numbers fit into the set of a draft (40, owner 18.12.2026). */
export function draftRoom(itemsCount: number): number {
  return Math.max(0, LIMITS.maxItemsPerPart - itemsCount);
}

// ───────────────────────────── board ─────────────────────────────

export function isIssued(participant: Pick<HomeworkPlanParticipant, 'issuedAssignmentId'>): boolean {
  return Boolean(participant.issuedAssignmentId);
}

/**
 * The plan error the board speaks of. An issued participant is frozen: its old error is not shown any more. «Срок уже
 * прошёл — поменяйте его» is said by the board's own notice while it is true, and is false as soon as a new deadline is
 * saved: until the next pick such a set is simply not picked yet. A set that was full and has room again is full no more (`standingPlanError`).
 */
export function shownPlanError(participant: Pick<HomeworkPlanParticipant, 'issuedAssignmentId' | 'planError' | 'items'>, deadlineAt: string | null): string | null {
  const planError = standingPlanError(participant.planError, participant.items.length);
  if (isIssued(participant) || planError === null) return null;
  return deadlineAt !== null && planErrorCodeOf(planError) === 'homeworkParams' ? null : planError;
}

/** How many other drafts of the student are named under «Свободных номеров по этой просьбе нет». */
const OTHER_DRAFTS_SHOWN = 2;

/** The other drafts of the student that hold numbers: the ones an AI pick could not take. */
export function otherDraftsOf(drafts: readonly StudentHomeworkDraft[], planId: string): StudentHomeworkDraft[] {
  return drafts.filter((draft) => draft.id !== planId && draft.numbersCount > 0).slice(0, OTHER_DRAFTS_SHOWN);
}

/** Every homework of an issue still stands: none was cancelled since (on the student's card, on another device). */
export function stillIssued(assignmentIds: readonly string[], participants: readonly Pick<HomeworkPlanParticipant, 'issuedAssignmentId'>[]): boolean {
  return assignmentIds.every((id) => participants.some((participant) => participant.issuedAssignmentId === id));
}

/**
 * Participants «Выдать всем (n)» counts: not issued, not waiting for the AI, with at least one problem. A set with a
 * counted number is issuable too: the server refuses it, and the refusal is listed.
 */
export function countIssuable(participants: readonly Pick<HomeworkPlanParticipant, 'issuedAssignmentId' | 'planGeneratedAt' | 'planError' | 'items'>[]): number {
  return participants.filter((participant) => !isIssued(participant) && (participant.planGeneratedAt !== null || participant.planError !== null) && participant.items.length > 0).length;
}

export function countIssued(participants: readonly Pick<HomeworkPlanParticipant, 'issuedAssignmentId'>[]): number {
  return participants.filter(isIssued).length;
}

/** A draft has only the main part: the rows of a set-save answer as draft items. */
export function toDraftItems(items: readonly LessonBoardItem[]): HomeworkPlanItem[] {
  return items
    .filter((item) => !item.isExtra)
    .map((item) => ({
      id: item.id,
      homeworkNumberId: item.homeworkNumberId,
      number: item.number,
      conditionLatex: item.conditionLatex,
      reason: item.reason,
      studentStatus: item.studentStatus,
    }));
}

/** The numbers of a set as `saveLessonItems` takes them. */
export function setNumberIds(items: readonly Pick<HomeworkPlanItem, 'homeworkNumberId'>[]): string[] {
  return items.map((item) => item.homeworkNumberId);
}

/** The set with more numbers at the end, each once. */
export function withDraftNumbers(ids: readonly string[], added: readonly string[]): string[] {
  return [...new Set([...ids, ...added])];
}

/**
 * The number whose card the draft itself shows: the first counted one — it has to leave the set before the issue — else the
 * first. What the teacher has picked is `shownNumber` (`shared/number-pick`).
 */
export function draftChoice<T extends Pick<HomeworkPlanItem, 'studentStatus'>>(items: readonly T[]): T | null {
  return items.find((item) => isCountedAsSolved(item.studentStatus)) ?? items[0] ?? null;
}

/** «Черновик · ученик его не видит», «Черновик · выдано 1 из 2», «Выдано»: the state under the title. */
export function draftStateText(
  counts: { issued: number; total: number },
  texts: { draftSolo: string; draftMany: string; draftPartly: string; issued: string },
): string {
  if (counts.total > 0 && counts.issued >= counts.total) return texts.issued;
  if (counts.issued > 0) return format(texts.draftPartly, counts);
  return counts.total === 1 ? texts.draftSolo : texts.draftMany;
}

/** Replaces one participant's set in a cached board (the answer of a set save). */
export function replaceDraftItems(board: HomeworkPlanBoardModel, participantId: string, items: HomeworkPlanItem[]): HomeworkPlanBoardModel {
  return {
    ...board,
    participants: board.participants.map((participant) => (participant.id === participantId ? { ...participant, items } : participant)),
  };
}

/** The AI was asked: pending again from `planRequestedAt` on; the set and the summary stay until its answer arrives. */
export function markDraftParticipantPending(board: HomeworkPlanBoardModel, participantId: string, planRequestedAt: string): HomeworkPlanBoardModel {
  return {
    ...board,
    participants: board.participants.map((participant) =>
      participant.id === participantId ? { ...participant, planGeneratedAt: null, planError: null, planRequestedAt } : participant,
    ),
  };
}

/**
 * The answer of an issue on the board at once: whoever got the homework has his stamp, the others stay as they are. Until the
 * board is read again it would say both «ДЗ выдано» and «Черновик, ученик его не видит», with the button that has just issued it.
 */
export function markDraftIssued(board: HomeworkPlanBoardModel, issued: IssueResult['issued'], issuedAt: string): HomeworkPlanBoardModel {
  const assignments = new Map(issued.map((entry) => [entry.participantId, entry.assignmentId]));
  return {
    ...board,
    participants: board.participants.map((participant) => {
      const issuedAssignmentId = assignments.get(participant.id);
      return issuedAssignmentId === undefined ? participant : { ...participant, issuedAssignmentId, issuedAt };
    }),
  };
}

/**
 * «Отменить» on the board at once: the sets whose homework was cancelled are a draft again, and their numbers are in no homework
 * till its deadline — «уже в ДЗ до 30 дек.» under them read as if nothing had been taken back.
 */
export function markDraftUnissued(board: HomeworkPlanBoardModel, assignmentIds: readonly string[]): HomeworkPlanBoardModel {
  return {
    ...board,
    participants: board.participants.map((participant) =>
      participant.issuedAssignmentId !== null && assignmentIds.includes(participant.issuedAssignmentId)
        ? {
            ...participant,
            issuedAssignmentId: null,
            issuedAt: null,
            inHomeworkUntil: Object.fromEntries(
              Object.entries(participant.inHomeworkUntil).filter(([id, until]) => until !== board.deadlineAt || !participant.items.some((item) => item.homeworkNumberId === id)),
            ),
          }
        : participant,
    ),
  };
}

/**
 * The Moscow day in the answer sheet's file name is the day the draft was created. The board payload has
 * no `createdAt` of the draft itself; its participants are created together with it.
 */
export function draftCreatedAt(board: Pick<HomeworkPlanBoardModel, 'participants' | 'serverNow'>): string {
  let earliest: string | null = null;
  for (const participant of board.participants) {
    if (earliest === null || toEpochMs(participant.createdAt) < toEpochMs(earliest)) earliest = participant.createdAt;
  }
  return earliest ?? board.serverNow;
}

// ───────────────────────────── the homework of a lesson ─────────────────────────────

/** So many drafts of one lesson are remembered: more is not one evening's homework any more. */
const LESSON_HOMEWORK_KEPT = 10;

/** The drafts made from one lesson with one more, the newest first, each once. */
export function withLessonHomework(planIds: readonly string[], planId: string): readonly string[] {
  return [planId, ...planIds.filter((id) => id !== planId)].slice(0, LESSON_HOMEWORK_KEPT);
}

/** Who has the homework of one draft now — a cancelled one has left its student — and for whom it is still a draft. */
export function givenHomework(plan: Pick<HomeworkPlanBoardModel, 'participants'>): { issued: string[]; drafted: string[] } {
  const names = (given: boolean) => plan.participants.filter((participant) => isIssued(participant) === given).map((participant) => participant.studentName);
  return { issued: names(true), drafted: names(false) };
}

/** Until when a student has homework from this lesson already, by student id; `null` — a homework without a deadline. The newest wins. */
export function homeworkGivenTo(plans: readonly Pick<HomeworkPlanBoardModel, 'participants' | 'deadlineAt'>[]): Map<string, string | null> {
  const given = new Map<string, string | null>();
  for (const plan of plans) {
    for (const participant of plan.participants) {
      if (isIssued(participant) && !given.has(participant.studentId)) given.set(participant.studentId, plan.deadlineAt);
    }
  }
  return given;
}

/** What a name of «Новое ДЗ» after a lesson says of the student, the first that applies. */
export type MemberFact = { kind: 'given'; until: string | null } | { kind: 'away'; attendance: 'ABSENT' | 'EXCUSED' } | { kind: 'solved'; solved: number; total: number } | null;

export function memberFact(
  studentId: string,
  given: ReadonlyMap<string, string | null>,
  participants: readonly Pick<LessonBoardParticipant, 'studentId' | 'attendance' | 'items'>[],
): MemberFact {
  const until = given.get(studentId);
  if (until !== undefined) return { kind: 'given', until };
  const participant = participants.find((entry) => entry.studentId === studentId);
  if (!participant) return null;
  if (participant.attendance === 'ABSENT' || participant.attendance === 'EXCUSED') return { kind: 'away', attendance: participant.attendance };
  const total = participant.items.length;
  return total > 0 ? { kind: 'solved', solved: participant.items.filter((item) => item.result === 'SOLVED' || item.result === 'PARTIAL').length, total } : null;
}

// ───────────────────────────── generation poll ─────────────────────────────

type StatusRow = HomeworkPlanStatus['participants'][number];

/**
 * The issue stamps as the status endpoint reports them — the STORED values. The board hides the stamp of
 * a homework that was cancelled, so stamps are compared poll to poll, never with the board.
 */
export function issueStampSignature(rows: readonly Pick<StatusRow, 'participantId' | 'issuedAssignmentId'>[]): string {
  return [...rows]
    .sort((left, right) => left.participantId.localeCompare(right.participantId))
    .map((row) => `${row.participantId}:${row.issuedAssignmentId ?? ''}`)
    .join('|');
}

// ───────────────────────────── issue ─────────────────────────────

export type IssueOutcome = {
  /** How many students got the homework by this request. */
  issuedCount: number;
  /**
   * `issuedTo` — «ДЗ выдано: …» (`issuedText`); `alreadyIssued` — nobody new and nobody failed: every selected student
   * already had it; `null` — only failures, which the red block lists.
   */
  notice: 'issuedTo' | 'alreadyIssued' | null;
  failures: { participantId: string; name: string; message: string }[];
  /** What «Отменить» cancels: every homework this press has issued. */
  assignmentIds: string[];
};

export function issueOutcomeOf(result: Pick<IssueResult, 'issued' | 'failed'>): IssueOutcome {
  const issuedCount = result.issued.length;
  const failures = result.failed.map((entry) => ({ participantId: entry.participantId, name: entry.name, message: entry.message }));
  const notice = issuedCount > 0 ? 'issuedTo' : failures.length === 0 ? 'alreadyIssued' : null;
  return { issuedCount, notice, failures, assignmentIds: result.issued.map((entry) => entry.assignmentId) };
}

/** Whether the answer of the board belongs into the sheet of this student: it speaks of him, or of the whole draft. */
export function noticeIsAbout(notice: { participantIds?: readonly string[] }, participantId: string): boolean {
  return notice.participantIds === undefined || notice.participantIds.includes(participantId);
}

/** `m.planner.drafts.issuedOne` / `issuedMany`, and `lessonBoard.finish.andMore`. */
export type IssuedTexts = { one: readonly string[]; many: string; andMore: string };

/**
 * The answer to «Выдать»: who has got what, and until when — «ДЗ выдано: Саша Ким, 2 номера, до чт, 31 декабря, 20:00», of several
 * «ДЗ выдано: Артём, Кирилл, Полина, до …». «1 ученику» made the teacher go and look whether it was the right one. Only those of this
 * press: whom it could not be given to is told in the list of failures.
 */
export function issuedText(
  issued: readonly { participantId: string; name: string }[],
  board: { deadlineAt: string; participants: readonly { id: string; items: readonly unknown[] }[] },
  texts: IssuedTexts,
  now: number,
  locale: Locale,
  zone: DisplayZone = DEVICE_ZONE,
): string {
  const when = keepWhen(issuedDeadline(board.deadlineAt, now, locale, zone));
  const [first] = issued;
  if (issued.length === 1 && first) {
    const count = board.participants.find((participant) => participant.id === first.participantId)?.items.length ?? 0;
    return keepNames(format(plural(locale, count, texts.one.map((form) => form.replace('{n} ', '{n}\u00a0'))), { name: first.name, when }), [first.name]);
  }
  return format(texts.many, { names: namesInLine(issued.map((entry) => entry.name), texts.andMore), when });
}
