// Pure rules of the developer's accounts screen (91-sync-developer.md C1–C3, §3.1; 93-sync-developer C4; the
// site's `AccountListToolbar` and `/developer/accounts`): the list state ⇄ `listAccounts` query, the groups of
// the «что показано» sheet (the tab, the students' scope — his favorites or everyone —, the tab's filters, the
// order), the removable chips, the trigger's label, the empty texts, the caption of a teacher row, and when
// the create form may be sent. The server resolves the scope, filters, sorts and slices; these only decide
// what the screen asks for and shows. No React, no React Native — unit-tested in tests/accounts-logic.test.ts.
import type { AccountListQuery, AccountListRole, AccountTeacherRow, Locale, StudentListScope } from '@/api/types';
import { STUDENT_LIST_MAX, STUDENT_LIST_STEP } from '@/domain/student-list';
import { describeNextLesson } from '@/domain/student-row-details';
import type { DisplayZone } from '@/domain/time-zone';
import { plural, type Dictionary } from '@/lib/i18n';
import { canSubmitStudentForm } from '@/screens/teacher/students/account-form';
import { withFoundCount } from '@/screens/teacher/students/list-state';

import { chipsOf, type ToolbarChip, type ToolbarGroup } from '@/components/list-toolbar/logic';

type StudentsDict = Dictionary['students'];

export type AccountPresence = 'has' | 'none';

/** What the list shows: the site's `?role=&scope=&q=&activity=&hw=&lessons=&sort=&show=`, kept by the screen. */
export type AccountListState = {
  role: AccountListRole;
  /** Students only; null — the server's default (his favorites while he has any, else everyone). */
  scope: StudentListScope | null;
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
  scope: null,
  q: '',
  activity: null,
  hw: null,
  lessons: null,
  sort: 'name',
  show: STUDENT_LIST_STEP,
};

/**
 * The state the screen opens with: `?activity=inactive` (the «ушедшие» link of the statistics) starts the
 * students' tab with that filter. Like the site's link it names no scope: the server's default applies.
 */
export function initialAccountList(params: { activity?: 'inactive' } = {}): AccountListState {
  return params.activity === 'inactive' ? { ...INITIAL_ACCOUNT_LIST, activity: 'inactive' } : INITIAL_ACCOUNT_LIST;
}

/** The request of the list; defaults are left out, the other tab's filters are never sent. */
export function toAccountListQuery(state: AccountListState): AccountListQuery {
  const query: AccountListQuery = { role: state.role };
  const q = state.q.trim();
  if (q) query.q = q;
  if (state.role === 'students') {
    if (state.scope) query.scope = state.scope;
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
  return { ...state, role, scope: null, activity: null, hw: null, lessons: null, show: STUDENT_LIST_STEP };
}

/** A new query starts from the first portion; the tab and the filters stay. */
export function withQuery(state: AccountListState, q: string): AccountListState {
  return q === state.q ? state : { ...state, q, show: STUDENT_LIST_STEP };
}

/** Keys of the sheet's groups (= the site's address parameters); `q` is cleared by the scope group. */
export type AccountGroupKey = 'role' | 'scope' | 'q' | 'activity' | 'hw' | 'lessons' | 'sort';

function presence(value: string): AccountPresence | null {
  return value === 'has' || value === 'none' ? value : null;
}

/** One choice of the sheet; "" is a filter's default. Every change starts from the first portion. */
export function withChoice(state: AccountListState, key: string, value: string): AccountListState {
  switch (key as AccountGroupKey) {
    case 'role':
      return withRole(state, value === 'teachers' ? 'teachers' : 'students');
    case 'scope':
      return { ...state, scope: value === 'all' || value === 'favorites' ? value : null, show: STUDENT_LIST_STEP };
    case 'q':
      return withQuery(state, value);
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

/**
 * A star is about to be put (99 O11, §7.5; the site's `keepAll`). While he has no favorites the server's default is everyone, and
 * the first one would turn it into «★ Избранные» with the other students gone from the screen: the list is told to stay on
 * everyone. With favorites already there, or a scope he picked himself, nothing changes.
 */
export function withFirstStar(state: AccountListState, favorites: number): AccountListState {
  return state.role === 'students' && state.scope === null && favorites === 0 ? { ...state, scope: 'all' } : state;
}

/** Every filter back to its default; the tab and the search stay. */
export function withoutFilters(state: AccountListState): AccountListState {
  return { ...state, activity: null, hw: null, lessons: null, sort: 'name', show: STUDENT_LIST_STEP };
}

export type AccountCounts = { students: number; teachers: number; favorites: number };

/**
 * Groups of the «Какие аккаунты показаны» sheet, in the site's order: the tab (it also drops the scope), the
 * students' scope («★ Избранные · N» / «Все ученики»; it drops the search, and no option is lit while a search
 * covers everyone), the tab's filters, the order. `resolvedScope` is the page's answer (the server's default
 * when nothing was picked).
 */
export function accountGroups(
  state: AccountListState,
  counts: AccountCounts | null,
  t: StudentsDict,
  resolvedScope: StudentListScope | null = null,
): ToolbarGroup[] {
  const bar = t.toolbar;
  const d = t.directory;
  const groups: ToolbarGroup[] = [
    {
      key: 'role',
      legend: bar.show,
      value: state.role,
      defaultValue: 'students',
      chip: false,
      clears: ['scope'],
      options: [
        { value: 'students', label: d.students, count: counts?.students },
        { value: 'teachers', label: d.teachers, count: counts?.teachers },
      ],
    },
  ];
  if (state.role === 'students') {
    groups.push({
      key: 'scope',
      legend: d.studentsScope,
      value: state.scope ?? resolvedScope ?? 'favorites',
      chip: false,
      noneActive: Boolean(state.q.trim()),
      clears: ['q'],
      options: [
        { value: 'favorites', label: `★ ${t.scope.favorites}`, count: counts?.favorites },
        { value: 'all', label: t.scope.all, count: counts?.students },
      ],
    });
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

/** Removable chips under the toolbar: every filter of the tab that differs from its default, the last one with how many it has `found`. */
export function accountChips(state: AccountListState, t: StudentsDict, found: number | null = null): ToolbarChip[] {
  return withFoundCount(chipsOf(accountGroups(state, null, t)), found);
}

/** The number on the trigger: the size of what it names, as the sheet has it; a search has none. */
export function accountTriggerCount(state: AccountListState, resolvedScope: StudentListScope | null, counts: AccountCounts | null): number | null {
  if (counts === null || state.q.trim() !== '') return null;
  if (state.role === 'teachers') return counts.teachers;
  return (state.scope ?? resolvedScope) === 'favorites' ? counts.favorites : counts.students;
}

/** The label of the sheet's trigger: «★ Избранные» on the favorites without a search, else the tab's name. */
export function accountTriggerLabel(state: AccountListState, resolvedScope: StudentListScope | null, t: StudentsDict): string {
  if (state.role === 'teachers') return t.directory.teachers;
  const scope = state.scope ?? resolvedScope;
  return !state.q.trim() && scope === 'favorites' ? `★ ${t.scope.favorites}` : t.directory.students;
}

/**
 * A filter of the tab is on — the site's `hasActiveAccountListFilters`: activity and homework (students),
 * lessons (teachers). The order is not a filter: it cannot empty a list.
 */
export function hasAccountFilters(state: AccountListState): boolean {
  return state.role === 'students' ? Boolean(state.activity || state.hw) : Boolean(state.lessons);
}

export type AccountEmptyKind = 'empty' | 'notFound' | 'favorites' | 'filtered';

/**
 * What an empty list says, in the site's order (`/developer/accounts`): no accounts of the tab at all; a
 * search that found no one (it wins over the filters); the empty favorites without a filter; else the
 * toolbar's «nothing matches», with the filters' hint only while a filter is on.
 */
export function accountListEmpty(
  state: AccountListState,
  resolvedScope: StudentListScope | null,
  roleTotal: number,
  t: StudentsDict,
): { kind: AccountEmptyKind; title: string; hint: string | null } {
  const manager = state.role === 'teachers' ? t.teachersManager : t.studentsManager;
  if (roleTotal === 0) return { kind: 'empty', title: manager.empty, hint: null };
  if (state.q.trim()) return { kind: 'notFound', title: manager.notFound, hint: manager.notFoundHint };
  const filtered = hasAccountFilters(state);
  if (!filtered && state.role === 'students' && (state.scope ?? resolvedScope) === 'favorites') {
    return { kind: 'favorites', title: t.scope.favoritesEmptyTitle, hint: t.scope.favoritesEmptyHint };
  }
  return { kind: 'filtered', title: t.toolbar.emptyTitle, hint: filtered ? t.directory.filteredEmptyHint : null };
}

/** The chip's × resets its one filter. */
export function withoutChip(state: AccountListState, key: string): AccountListState {
  return withChoice(state, key, key === 'sort' ? 'name' : '');
}

/**
 * The one caption of a teacher row (docs/design/glass-over-paper.md §1a: one fact, no counters): the next
 * lesson in the words of the students' rows, «занятие сегодня в 16:40», or that there is none ahead — of a teacher without any lesson
 * and of one whose lessons are all behind alike: an empty caption of the second read as a fault (разработчик). The count is in
 * `teacherLessonsLine`.
 */
export function teacherRowCaption(teacher: Pick<AccountTeacherRow, 'nextLessonAt'>, now: number, locale: Locale, t: StudentsDict, noneAhead: string, zone: DisplayZone): string {
  return teacher.nextLessonAt ? describeNextLesson(teacher.nextLessonAt, now, locale, zone, t.row) : noneAhead;
}

/**
 * The site's whole `meta` of a teacher: «12 занятий · занятие завтра в 18:00», «12 занятий · занятий впереди нет» — the line of the
 * teacher's sheet and of the row's accessibility label.
 */
export function teacherLessonsLine(
  teacher: Pick<AccountTeacherRow, 'lessonCount' | 'nextLessonAt'>,
  now: number,
  locale: Locale,
  t: StudentsDict,
  noneAhead: string,
  zone: DisplayZone,
): string {
  return [teacher.lessonCount > 0 ? plural(locale, teacher.lessonCount, t.teachersManager.lessonForms) : null, teacherRowCaption(teacher, now, locale, t, noneAhead, zone)]
    .filter(Boolean)
    .join(' · ');
}

export type AccountRole = 'STUDENT' | 'TEACHER';

export type AccountFormValues = { role: AccountRole; name: string; login: string; password: string };

/**
 * The student form's rules hold for both roles: students are shared, a new account needs no owner teacher. A password
 * made from the name of the account («Smirnova-472») does not pass (95-sync-developer C9).
 */
export function canSubmitAccountForm(values: AccountFormValues): boolean {
  return canSubmitStudentForm(values);
}
