// Pure rules of the teacher's student lists — «Ученики» and «Звонки» (the site's `StudentListToolbar` on
// `/teacher/students` and `/teacher/calls`, `lib/student-list.ts`): the list state ⇄ the request, the groups of
// the «что показано» sheet, the removable chips. The server resolves the scope, searches, filters and slices;
// these only decide what the screen asks for and shows. No React — unit-tested in tests/teacher-list-state.test.ts.
import type { StudentListQuery, StudentListScope } from '@/api/types';
import { STUDENT_LIST_MAX, STUDENT_LIST_STEP } from '@/domain/student-list';
import { format, type Dictionary } from '@/lib/i18n';
import type { ToolbarChip, ToolbarGroup } from '@/components/list-toolbar/logic';

type StudentsDict = Dictionary['students'];

/** What the list shows: the site's `?scope=&q=&activity=&hw=&sort=&show=`, kept by the screen. */
export type StudentListState = {
  /** null — the server's default (the favorites when he has any, else everyone). */
  scope: StudentListScope | null;
  /** As typed; the server trims and normalises it. A non-empty query searches everyone. */
  q: string;
  activity: 'active' | 'inactive' | null;
  hw: 'has' | 'none' | null;
  /** «Согласия родителей» alone: who works without the AI. */
  ai?: 'off' | null;
  sort: 'name' | 'new';
  show: number;
};

export const INITIAL_STUDENT_LIST: StudentListState = { scope: null, q: '', activity: null, hw: null, sort: 'name', show: STUDENT_LIST_STEP };

/** The request; defaults are left out. */
export function toStudentListQuery(state: StudentListState): StudentListQuery {
  const query: StudentListQuery = {};
  if (state.scope) query.scope = state.scope;
  const q = state.q.trim();
  if (q) query.q = q;
  if (state.activity) query.activity = state.activity;
  if (state.hw) query.hw = state.hw;
  if (state.sort !== 'name') query.sort = state.sort;
  if (state.show !== STUDENT_LIST_STEP) query.show = state.show;
  return query;
}

/** Keys of the sheet's groups (= the site's address parameters). */
export type StudentGroupKey = 'scope' | 'activity' | 'hw' | 'ai' | 'sort';

/** One choice of the sheet; "" is a filter's default. Every change starts from the first portion. */
export function withStudentChoice(state: StudentListState, key: string, value: string): StudentListState {
  const base = { ...state, show: STUDENT_LIST_STEP };
  switch (key as StudentGroupKey) {
    case 'scope':
      // A tab is a place in the list: it drops the search, as the site's tab links do.
      return { ...base, scope: value === 'all' ? 'all' : 'favorites', q: '' };
    case 'activity':
      return { ...base, activity: value === 'active' || value === 'inactive' ? value : null };
    case 'hw':
      return { ...base, hw: value === 'has' || value === 'none' ? value : null };
    case 'ai':
      return { ...base, ai: value === 'off' ? value : null };
    case 'sort':
      return { ...base, sort: value === 'new' ? 'new' : 'name' };
    default:
      return state;
  }
}

/** A new query starts from the first portion. */
export function withStudentQuery(state: StudentListState, q: string): StudentListState {
  return q === state.q ? state : { ...state, q, show: STUDENT_LIST_STEP };
}

/**
 * A star is pressed; `favorites` — how many the last answer counted. While there are none the list shows everyone by itself, and
 * with the first one it would go over to the favorites and hide the rest (testers, 23.12.2026): the tab is named «все» at the
 * press, before the answer. The next visit opens on the favorites. A star that failed does not take it back.
 */
export function withFirstStar(state: StudentListState, favorites: number | undefined): StudentListState {
  return state.scope === null && favorites === 0 ? { ...state, scope: 'all' } : state;
}

/** The next portion («Показать ещё»), never above the site's cap. */
export function withMoreStudents(state: StudentListState, nextShow: number | null): StudentListState {
  if (nextShow === null) return state;
  return { ...state, show: Math.min(STUDENT_LIST_MAX, Math.max(state.show, nextShow)) };
}

/** Every filter back to its default; the tab and the search stay. */
export function withoutStudentFilters(state: StudentListState): StudentListState {
  return { ...state, activity: null, hw: null, ...(state.ai ? { ai: null } : null), sort: 'name', show: STUDENT_LIST_STEP };
}

/** The chip's × resets its one filter. */
export function withoutStudentChip(state: StudentListState, key: string): StudentListState {
  return withStudentChoice(state, key, key === 'sort' ? 'name' : '');
}

export type StudentGroupsOptions = {
  /** The tabs are shown (a teacher; the developer's calls have none). */
  scopes: boolean;
  /** The label of the favorites tab («★ Избранные» / «★ Избранные и занятия на неделе»). */
  favoritesLabel: string;
  /** The order group («Звонки» keep their own order by urgency). */
  sort: boolean;
};

/** Groups of the «Какие ученики показаны» sheet, in the site's order: the tab, the filters, the order. */
export function studentGroups(
  state: StudentListState,
  resolvedScope: StudentListScope | null,
  counts: { favorites: number; all: number } | null,
  t: StudentsDict,
  options: StudentGroupsOptions,
): ToolbarGroup[] {
  const bar = t.toolbar;
  const groups: ToolbarGroup[] = [];
  if (options.scopes) {
    groups.push({
      key: 'scope',
      legend: bar.show,
      value: resolvedScope ?? state.scope ?? 'favorites',
      chip: false,
      options: [
        { value: 'favorites', label: `★ ${options.favoritesLabel}`, count: counts?.favorites },
        { value: 'all', label: t.scope.all, count: counts?.all },
      ],
    });
  }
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
  if (options.sort) {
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
  }
  return groups;
}

/** The groups of «Согласия родителей»: whom, and who of them works without the AI, with their number. The order is by whose move it is. */
export function consentGroups(
  state: StudentListState,
  resolvedScope: StudentListScope | null,
  counts: { favorites: number; all: number; aiOff: number } | null,
  t: StudentsDict,
  own: { legend: string; any: string; off: string },
  options: Omit<StudentGroupsOptions, 'sort'>,
): ToolbarGroup[] {
  return [
    ...studentGroups(state, resolvedScope, counts, t, { ...options, sort: false }).filter((group) => group.key === 'scope'),
    {
      key: 'ai',
      legend: own.legend,
      value: state.ai ?? '',
      options: [
        { value: '', label: own.any },
        { value: 'off', label: own.off, count: counts?.aiOff },
      ],
    },
  ];
}

/**
 * How many rows were found stands on the chip of the filter that has found them — of two on the last one, it is of both. On the button it
 * read «Все ученики 9», while the sheet under it said «Все ученики 15» (Игорь). The order filters nothing.
 */
export function withFoundCount(chips: readonly ToolbarChip[], found: number | null): ToolbarChip[] {
  const last = chips.findLastIndex((chip) => chip.key !== 'sort');
  return chips.map((chip, index) => (index === last && found !== null ? { ...chip, count: found } : chip));
}

/** The number on the button: the size of the tab it names; a search looks at everybody and has none. */
export function studentTriggerCount(state: Pick<StudentListState, 'q'>, scope: StudentListScope | null, counts: { favorites: number; all: number } | null): number | null {
  return state.q.trim() !== '' || scope === null || counts === null ? null : counts[scope];
}

/**
 * Chips of the groups: a chosen option that is not the group's default (groups with `chip: false` never). `found` — how many rows
 * there are now (`withFoundCount`).
 */
export function studentChips(groups: readonly ToolbarGroup[], found: number | null = null): ToolbarChip[] {
  const chips: ToolbarChip[] = [];
  for (const group of groups) {
    if (group.chip === false || group.value === (group.defaultValue ?? '')) continue;
    const option = group.options.find((candidate) => candidate.value === group.value);
    if (option) chips.push({ key: group.key, label: option.label });
  }
  return withFoundCount(chips, found);
}

/** The label of the «что показано» button: the tab when tabs are shown, else the section. */
export function studentTriggerLabel(resolvedScope: StudentListScope | null, t: StudentsDict, options: Pick<StudentGroupsOptions, 'scopes' | 'favoritesLabel'>, section: string): string {
  if (!options.scopes || resolvedScope === null) return section;
  return resolvedScope === 'all' ? t.scope.all : `★ ${options.favoritesLabel}`;
}

export type EmptyText = { title: string; hint: string | null };

/**
 * What an empty list says (the site's order): a search that found no one, filters that leave no one, an
 * empty favorites tab; null — there are no students at all (the screen's own empty state).
 */
export function studentListEmpty(state: StudentListState, resolvedScope: StudentListScope | null, t: StudentsDict): EmptyText | null {
  if (state.q.trim()) return { title: t.scope.notFoundTitle, hint: t.scope.notFoundHint };
  if (state.activity || state.hw || state.ai) return { title: t.toolbar.emptyTitle, hint: t.toolbar.emptyHint };
  if (resolvedScope === 'favorites') return { title: t.scope.favoritesEmptyTitle, hint: t.scope.favoritesEmptyHint };
  return null;
}

/** «Найдено: N» under the toolbar while a search or a filter is on. */
export function studentFoundLabel(state: StudentListState, total: number | null, t: StudentsDict): string | null {
  if (total === null) return null;
  if (!state.q.trim() && !state.activity && !state.hw && !state.ai) return null;
  return format(t.toolbar.found, { n: total });
}
