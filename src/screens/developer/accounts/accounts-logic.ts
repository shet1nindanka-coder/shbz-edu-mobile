// Pure rules of the developer's accounts screen (91-sync-developer.md C1–C3, §3.1; the site's
// `AccountListToolbar` and `/developer/accounts`): the list state ⇄ `listAccounts` query, the groups of the
// «что показано» sheet, the removable chips, the caption of a teacher row, and when the create form may be
// sent. The server filters, sorts and slices; these only decide what the screen asks for and shows.
// No React, no React Native — unit-tested in tests/accounts-logic.test.ts.
import type { AccountListQuery, AccountListRole, AccountTeacherRow, Locale } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { STUDENT_LIST_MAX, STUDENT_LIST_STEP } from '@/domain/student-list';
import type { DisplayZone } from '@/domain/time-zone';
import { format, plural, type Dictionary } from '@/lib/i18n';
import { canSubmitStudentForm } from '@/screens/teacher/students/account-form';

import { chipsOf, type ToolbarChip, type ToolbarGroup } from '@/components/list-toolbar/logic';

type StudentsDict = Dictionary['students'];

export type AccountPresence = 'has' | 'none';

/** What the list shows: the site's `?role=&q=&activity=&hw=&lessons=&sort=&show=`, kept by the screen. */
export type AccountListState = {
  role: AccountListRole;
  /** As typed; the server trims and normalises it. */
  q: string;
  /** Students only. */
  activity: 'active' | 'inactive' | null;
  /** Students only. */
  hw: AccountPresence | null;
  /** Teachers only: leads or co-leads a lesson now … +7 days. */
  lessons: AccountPresence | null;
  sort: 'name' | 'new';
  show: number;
};

export const INITIAL_ACCOUNT_LIST: AccountListState = {
  role: 'students',
  q: '',
  activity: null,
  hw: null,
  lessons: null,
  sort: 'name',
  show: STUDENT_LIST_STEP,
};

/** The request of the list; defaults are left out, the other tab's filters are never sent. */
export function toAccountListQuery(state: AccountListState): AccountListQuery {
  const query: AccountListQuery = { role: state.role };
  const q = state.q.trim();
  if (q) query.q = q;
  if (state.role === 'students') {
    if (state.activity) query.activity = state.activity;
    if (state.hw) query.hw = state.hw;
  } else if (state.lessons) {
    query.lessons = state.lessons;
  }
  if (state.sort !== 'name') query.sort = state.sort;
  if (state.show !== STUDENT_LIST_STEP) query.show = state.show;
  return query;
}

/**
 * Another tab: the search stays (it searches inside the new tab), the other tab's filters are dropped and
 * the list starts again from its first portion — the site's `clears` of the role group.
 */
export function withRole(state: AccountListState, role: AccountListRole): AccountListState {
  if (role === state.role) return state;
  return { ...state, role, activity: null, hw: null, lessons: null, show: STUDENT_LIST_STEP };
}

/** A new query starts from the first portion; the tab and the filters stay. */
export function withQuery(state: AccountListState, q: string): AccountListState {
  return q === state.q ? state : { ...state, q, show: STUDENT_LIST_STEP };
}

/** Keys of the sheet's groups (= the site's address parameters). */
export type AccountGroupKey = 'role' | 'activity' | 'hw' | 'lessons' | 'sort';

function presence(value: string): AccountPresence | null {
  return value === 'has' || value === 'none' ? value : null;
}

/** One choice of the sheet; "" is a filter's default. Every change starts from the first portion. */
export function withChoice(state: AccountListState, key: string, value: string): AccountListState {
  switch (key as AccountGroupKey) {
    case 'role':
      return withRole(state, value === 'teachers' ? 'teachers' : 'students');
    case 'activity':
      return { ...state, activity: value === 'active' || value === 'inactive' ? value : null, show: STUDENT_LIST_STEP };
    case 'hw':
      return { ...state, hw: presence(value), show: STUDENT_LIST_STEP };
    case 'lessons':
      return { ...state, lessons: presence(value), show: STUDENT_LIST_STEP };
    case 'sort':
      return { ...state, sort: value === 'new' ? 'new' : 'name', show: STUDENT_LIST_STEP };
    default:
      return state;
  }
}

/** The next portion («Показать ещё»), never above the site's cap. */
export function withMore(state: AccountListState, nextShow: number | null): AccountListState {
  if (nextShow === null) return state;
  return { ...state, show: Math.min(STUDENT_LIST_MAX, Math.max(state.show, nextShow)) };
}

/** Every filter back to its default; the tab and the search stay. */
export function withoutFilters(state: AccountListState): AccountListState {
  return { ...state, activity: null, hw: null, lessons: null, sort: 'name', show: STUDENT_LIST_STEP };
}

/** Groups of the «Какие аккаунты показаны» sheet, in the site's order: the tab, the tab's filters, the order. */
export function accountGroups(state: AccountListState, counts: Record<AccountListRole, number> | null, t: StudentsDict): ToolbarGroup[] {
  const bar = t.toolbar;
  const d = t.directory;
  const groups: ToolbarGroup[] = [
    {
      key: 'role',
      legend: bar.show,
      value: state.role,
      defaultValue: 'students',
      chip: false,
      options: [
        { value: 'students', label: d.students, count: counts?.students },
        { value: 'teachers', label: d.teachers, count: counts?.teachers },
      ],
    },
  ];
  if (state.role === 'students') {
    groups.push(
      {
        key: 'activity',
        legend: bar.activity,
        value: state.activity ?? '',
        options: [
          { value: '', label: bar.any },
          { value: 'active', label: bar.activityActive },
          { value: 'inactive', label: bar.activityInactive },
        ],
      },
      {
        key: 'hw',
        legend: bar.homework,
        value: state.hw ?? '',
        options: [
          { value: '', label: bar.anyHomework },
          { value: 'has', label: bar.homeworkHas },
          { value: 'none', label: bar.homeworkNone },
        ],
      },
    );
  } else {
    groups.push({
      key: 'lessons',
      legend: d.lessons,
      value: state.lessons ?? '',
      options: [
        { value: '', label: d.lessonsAny },
        { value: 'has', label: d.lessonsHas },
        { value: 'none', label: d.lessonsNone },
      ],
    });
  }
  groups.push({
    key: 'sort',
    legend: bar.sort,
    value: state.sort,
    defaultValue: 'name',
    options: [
      { value: 'name', label: bar.sortName },
      { value: 'new', label: bar.sortNew },
    ],
  });
  return groups;
}

/** Removable chips under the toolbar: every filter of the tab that differs from its default. */
export function accountChips(state: AccountListState, t: StudentsDict): ToolbarChip[] {
  return chipsOf(accountGroups(state, null, t));
}

/** The chip's × resets its one filter. */
export function withoutChip(state: AccountListState, key: string): AccountListState {
  return withChoice(state, key, key === 'sort' ? 'name' : '');
}

/**
 * The caption of a teacher row, as the site's `meta`: «12 занятий · занятие 5 дек., 18:00» or «Без
 * занятий»; the next lesson in the device zone.
 */
export function teacherRowCaption(
  teacher: Pick<AccountTeacherRow, 'lessonCount' | 'nextLessonAt'>,
  locale: Locale,
  t: StudentsDict,
  zone: DisplayZone,
): string {
  const manager = t.teachersManager;
  const day = teacher.nextLessonAt ? formatInZone(teacher.nextLessonAt, 'dayMonthShort', locale, zone) : null;
  const time = teacher.nextLessonAt ? formatInZone(teacher.nextLessonAt, 'time', locale, zone) : null;
  return [
    teacher.lessonCount > 0 ? plural(locale, teacher.lessonCount, manager.lessonForms) : manager.noResources,
    day && time ? format(t.directory.nextLesson, { date: `${day}, ${time}` }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export type AccountRole = 'STUDENT' | 'TEACHER';

export type AccountFormValues = { role: AccountRole; name: string; login: string; password: string };

/** The student form's rules hold for both roles: students are shared, a new account needs no owner. */
export function canSubmitAccountForm(values: AccountFormValues): boolean {
  return canSubmitStudentForm(values);
}
