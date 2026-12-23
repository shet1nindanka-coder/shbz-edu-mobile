// Ported 1:1 from the site (lib/student-list.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]. The predicates at the end replace the Prisma
// `where` builders of lib/teacher-students.ts (the mock filters rows in memory).
// Списки учеников для учителя — чистые правила (без БД): область, поиск, порция.
// Ученики общие для платформы, и их может быть много, поэтому по умолчанию учитель
// видит избранных (звёздочка; созданные им ученики попадают туда сами), а любого
// другого находит поиском по имени или логину. Это не привязка и не право доступа.

import { normalizeSingleLineText, personNameKey } from "./text";
import { cyrillicToLatin, latinToCyrillicVariants } from "./translit";

/** favorites — избранные учителя (звёздочка), all — все ученики платформы. */
export type StudentListScope = "favorites" | "all";

const SCOPES: readonly StudentListScope[] = ["favorites", "all"];

/**
 * Вкладки «С кем работаю» больше нет (решение владельца 30.11.2026): старые ссылки и закладки
 * с ?scope=mine открывают избранных.
 */
const LEGACY_SCOPES: Readonly<Record<string, StudentListScope>> = { mine: "favorites" };

/**
 * Самое долгое занятие — копия MAX_DURATION_MINUTES из lib/lesson-plan.ts: этот файл читают
 * клиентские компоненты, тянуть в бандл планировщик ради числа незачем (равенство — в тестах).
 */
export const LONGEST_LESSON_MINUTES = 240;

/** «Скоро занятие» для главной учителя, «Звонков» и живых обновлений: идёт сейчас или в ближайшие 7 дней. */
export const UPCOMING_LESSON_DAYS = 7;

/**
 * Окно начала занятий, ученики которых на главной учителя стоят рядом с избранными.
 * Нижняя граница — самое долгое занятие назад: идущий урок ещё «ближайший». Короткий урок
 * поэтому остаётся в окне до 4 часов после старта — для главной это не важно.
 */
export function upcomingLessonStartWindow(now: number = Date.now()): { from: Date; to: Date } {
  return {
    from: new Date(now - LONGEST_LESSON_MINUTES * 60_000),
    to: new Date(now + UPCOMING_LESSON_DAYS * 24 * 60 * 60_000)
  };
}

/** Сколько строк показывает список сразу и на сколько растёт по «Показать ещё». */
export const STUDENT_LIST_STEP = 30;
/** Потолок порции: длиннее список читать незачем — нужного ученика ищут поиском. */
export const STUDENT_LIST_MAX = 300;
const MAX_QUERY_LENGTH = 80;

export type StudentListParams = {
  /** null — область в адресе не задана: страница выберет сама (избранные, а если их нет — «все»). */
  scope: StudentListScope | null;
  /** Поисковый запрос, нормализованный; пустая строка — поиска нет. */
  query: string;
  /** Сколько строк показать. */
  show: number;
};

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return typeof value === "string" ? value : Array.isArray(value) ? (value[0] ?? "") : "";
}

/** Разбор ?scope=&q=&show= из адреса страницы: мусор приводится к значениям по умолчанию. */
export function parseStudentListParams(params: RawParams): StudentListParams {
  const rawScope = first(params.scope);
  // hasOwn: «?scope=constructor» иначе достал бы из объекта унаследованное свойство — функцию.
  // [MOBILE] Object.prototype.hasOwnProperty.call instead of Object.hasOwn (older Hermes builds).
  const legacyScope = Object.prototype.hasOwnProperty.call(LEGACY_SCOPES, rawScope) ? LEGACY_SCOPES[rawScope] : null;
  const scope: StudentListScope | null = (SCOPES as readonly string[]).includes(rawScope)
    ? (rawScope as StudentListScope)
    : legacyScope;
  const query = normalizeSingleLineText(first(params.q)).slice(0, MAX_QUERY_LENGTH);
  const rawShow = Number(first(params.show));
  const show = Number.isFinite(rawShow)
    ? Math.min(STUDENT_LIST_MAX, Math.max(STUDENT_LIST_STEP, Math.floor(rawShow)))
    : STUDENT_LIST_STEP;

  return { scope, query, show };
}

/** Слова запроса в нижнем регистре: каждое должно встретиться в имени или логине. */
export function studentSearchWords(query: string): string[] {
  return normalizeSingleLineText(query).toLowerCase().split(" ").filter(Boolean);
}

// Одна и та же клавиша в английской и русской раскладке: «fyz» — это «аня», набранная
// без переключения языка, а «фттф» — логин «anna».
const EN_KEYS = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const RU_KEYS = "йцукенгшщзхъфывапролджэячсмитьбюё";
const EN_TO_RU = new Map(Array.from(EN_KEYS).map((char, index) => [char, RU_KEYS[index]]));
const RU_TO_EN = new Map(Array.from(RU_KEYS).map((char, index) => [char, EN_KEYS[index]]));

function switchLayout(word: string, map: Map<string, string>): string | null {
  let result = "";

  for (const char of word) {
    const mapped = map.get(char);

    // Цифры, «@», «_», «-» и точка в логине одинаковы в обеих раскладках.
    if (mapped === undefined && !/[0-9@_\-.]/.test(char)) {
      return null;
    }

    result += mapped ?? char;
  }

  return result;
}

/**
 * Варианты одного слова поиска (в нижнем регистре, ё → е — так же нормализуется имя в базе):
 * само слово; если оно целиком набрано в одной раскладке — оно же в другой раскладке; и его
 * транслитерация (решение владельца 09.12.2026): «smirnov» найдёт «Смирнова», «петров» — логин
 * «petrov.ivan». Ученик находится, если в имени или логине встречается хотя бы один вариант.
 */
export function studentSearchVariants(word: string): string[] {
  const base = word.toLowerCase().replace(/ё/g, "е");
  const variants = new Set([base]);

  for (const map of [EN_TO_RU, RU_TO_EN]) {
    const switched = switchLayout(word.toLowerCase(), map);

    if (switched && switched !== word.toLowerCase()) {
      variants.add(switched.replace(/ё/g, "е"));
    }
  }

  for (const variant of latinToCyrillicVariants(base)) {
    variants.add(variant);
  }

  const latin = cyrillicToLatin(base);

  if (latin) {
    variants.add(latin);
  }

  return Array.from(variants);
}

/**
 * Тот же поиск без базы — по списку, который уже в браузере (получатели рассылки): каждое слово запроса
 * есть в имени или логине.
 */
export function studentSearchMatcher(query: string): (student: { name: string; login: string }) => boolean {
  const words = studentSearchWords(query).map(studentSearchVariants);

  return ({ name, login }) => {
    const text = `${name} ${login}`.toLowerCase().replace(/ё/g, "е");

    return words.every((variants) => variants.some((variant) => text.includes(variant)));
  };
}

/** Шаблон LIKE «содержит»: спецсимволы LIKE в слове экранируются обратной косой чертой. */
export function likeContainsPattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/**
 * Полные тёзки показанного списка — id всех, чьё имя встречается не один раз. Ученики общие для
 * платформы, и две «Ирины Лебедь» рядом не различить: занятие или запись о звонке попали бы не той.
 * Поэтому у таких имён стоит логин (loadNamesakeLogins). Имена, одинаковые на вид, — тоже тёзки (personNameKey).
 */
export function namesakeIds(students: readonly { id: string; name: string }[]): string[] {
  const idsByName = new Map<string, string[]>();

  for (const student of students) {
    const name = personNameKey(student.name);

    idsByName.set(name, [...(idsByName.get(name) ?? []), student.id]);
  }

  return Array.from(idsByName.values()).flatMap((ids) => (ids.length > 1 ? ids : []));
}

export type StudentActivityFilter = "active" | "inactive";
export type StudentHomeworkFilter = "has" | "none";
export type StudentListSort = "name" | "new";

/** Окно «активен»: были изменения прогресса за неделю. */
export const STUDENT_ACTIVE_DAYS = 7;
/** «Давно не занимался»: ни одного изменения прогресса за две недели. */
export const STUDENT_INACTIVE_DAYS = 14;

export type StudentListFilters = {
  activity: StudentActivityFilter | null;
  homework: StudentHomeworkFilter | null;
  sort: StudentListSort;
};

/** Фильтры страницы «Ученики»: ?activity=active|inactive&hw=has|none&sort=name|new. */
export function parseStudentListFilters(params: RawParams): StudentListFilters {
  const activity = first(params.activity);
  const homework = first(params.hw);
  const sort = first(params.sort);

  return {
    activity: activity === "active" || activity === "inactive" ? activity : null,
    homework: homework === "has" || homework === "none" ? homework : null,
    sort: sort === "new" ? "new" : "name"
  };
}

/** Фильтры в параметры адреса: значения по умолчанию не пишутся. */
export function studentListFilterParams(filters: StudentListFilters): Record<string, string | undefined> {
  return {
    activity: filters.activity ?? undefined,
    hw: filters.homework ?? undefined,
    sort: filters.sort === "name" ? undefined : filters.sort
  };
}

export function hasActiveStudentListFilters(filters: StudentListFilters): boolean {
  return Boolean(filters.activity || filters.homework);
}

/**
 * Какую область показывать. Поиск всегда идёт по всем ученикам платформы; без поиска —
 * выбранная вкладка, а если она не выбрана, то избранные, пока они есть (у нового учителя
 * избранных нет — пустой экран вместо списка только запутал бы).
 */
export function resolveStudentListScope(params: StudentListParams, favoritesCount: number): StudentListScope {
  if (params.query) {
    return "all";
  }

  return params.scope ?? (favoritesCount > 0 ? "favorites" : "all");
}

/** Адрес списка с теми же параметрами; пустые и значения по умолчанию в адрес не попадают. */
export function studentListHref(
  basePath: string,
  params: { scope?: StudentListScope | null; query?: string; show?: number },
  extra: Record<string, string | undefined> = {}
): string {
  // [MOBILE] built by hand: URLSearchParams#set is not implemented by React Native's URL polyfill.
  const pairs = new Map<string, string>();

  for (const [key, value] of Object.entries(extra)) {
    if (value) {
      pairs.set(key, value);
    }
  }

  if (params.scope) {
    pairs.set("scope", params.scope);
  }

  if (params.query) {
    pairs.set("q", params.query);
  }

  if (params.show && params.show > STUDENT_LIST_STEP) {
    pairs.set("show", String(params.show));
  }

  const query = Array.from(pairs, ([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&")
    .replace(/%20/g, "+");

  return query ? `${basePath}?${query}` : basePath;
}

/** Следующая порция для «Показать ещё»; null — показаны все или достигнут потолок. */
export function nextStudentListShow(show: number, total: number): number | null {
  if (show >= total || show >= STUDENT_LIST_MAX) {
    return null;
  }

  return Math.min(STUDENT_LIST_MAX, show + STUDENT_LIST_STEP);
}

/*
 * «Аккаунты» разработчика (/developer/accounts) — тот же список, что у учителя, только
 * вкладки другие: ученики и учителя. Поиск идёт внутри выбранной вкладки. Ученикам — те же
 * фильтры, что у учителя; учителям — «ведёт занятия на неделе» и порядок.
 */

/** Вкладка «Аккаунтов»: ?role=teachers, ученики — без параметра. */
export type AccountListRole = "students" | "teachers";

/** Учитель ведёт (или не ведёт) занятие, которое идёт сейчас или начнётся в ближайшие 7 дней. */
export type TeacherLessonsFilter = "has" | "none";

export type AccountListFilters = StudentListFilters & {
  /** Только у вкладки учителей; у учеников всегда null. */
  lessons: TeacherLessonsFilter | null;
};

export function parseAccountListRole(params: RawParams): AccountListRole {
  return first(params.role) === "teachers" ? "teachers" : "students";
}

/**
 * Фильтры вкладки: у учеников — активность, ДЗ и порядок, у учителей — занятия и порядок.
 * Параметры чужой вкладки игнорируются, даже если остались в адресе.
 */
export function parseAccountListFilters(params: RawParams, role: AccountListRole): AccountListFilters {
  const studentFilters = parseStudentListFilters(params);
  const lessons = first(params.lessons);

  if (role === "students") {
    return { ...studentFilters, lessons: null };
  }

  return {
    activity: null,
    homework: null,
    sort: studentFilters.sort,
    lessons: lessons === "has" || lessons === "none" ? lessons : null
  };
}

/** Вкладка и фильтры в параметры адреса — для «Показать ещё»; умолчания не пишутся. */
export function accountListParams(role: AccountListRole, filters: AccountListFilters): Record<string, string | undefined> {
  return {
    role: role === "teachers" ? "teachers" : undefined,
    ...studentListFilterParams(filters),
    lessons: filters.lessons ?? undefined
  };
}

export function hasActiveAccountListFilters(filters: AccountListFilters): boolean {
  return hasActiveStudentListFilters(filters) || Boolean(filters.lessons);
}

// ───────────────────────────── [MOBILE] in-memory predicates (lib/teacher-students.ts) ─────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;

function toEpoch(value: Date | string | number | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  const time = typeof value === "number" ? value : new Date(value).getTime();

  return Number.isFinite(time) ? time : null;
}

/**
 * `resolveUserSearchIds` as a predicate: every word of the query (one of its layout variants) occurs in the
 * name (lower case, ё → е) or in the login (lower case). No words → everything matches.
 */
export function matchesUserSearch(user: { name: string; email: string }, query: string): boolean {
  const words = studentSearchWords(query);

  if (words.length === 0) {
    return true;
  }

  const name = user.name.toLowerCase().replace(/ё/g, "е");
  const email = user.email.toLowerCase();

  return words.every((word) =>
    studentSearchVariants(word).some((variant) => name.includes(variant) || email.includes(variant))
  );
}

/**
 * Facts of one student the filters read: the latest progress event and the nearest deadline of an OPEN
 * homework that is still ahead (`nearestOpenHomeworkDue` over the deadlines ≥ now, the site's
 * `loadOpenHomeworkDue`). A done homework gives no date (QA 10.12.2026).
 */
export type StudentFilterFacts = {
  lastActiveAt: Date | string | number | null;
  openHomeworkDueAt: Date | string | number | null;
};

/** `studentFiltersWhere` as a predicate. */
export function matchesStudentListFilters(
  facts: StudentFilterFacts,
  filters: Pick<StudentListFilters, "activity" | "homework"> | null | undefined,
  now: number = Date.now()
): boolean {
  if (!filters) {
    return true;
  }

  const lastActive = toEpoch(facts.lastActiveAt);

  if (filters.activity === "active" && !(lastActive !== null && lastActive >= now - STUDENT_ACTIVE_DAYS * DAY_MS)) {
    return false;
  }

  if (filters.activity === "inactive" && lastActive !== null && lastActive >= now - STUDENT_INACTIVE_DAYS * DAY_MS) {
    return false;
  }

  // «ДЗ в работе» — невыполненное ДЗ, срок которого ещё не прошёл: то же, что «ДЗ до …» в строке ученика.
  if (filters.homework) {
    const due = toEpoch(facts.openHomeworkDueAt);
    const inWork = due !== null && due >= now;

    if (filters.homework === "has" ? !inWork : inWork) {
      return false;
    }
  }

  return true;
}

/** Order of the lists: "name" — name (ru) then id; "new" — createdAt desc then id. */
export function compareStudentListRows(
  sort: StudentListSort,
  a: { id: string; name: string; createdAt: Date | string },
  b: { id: string; name: string; createdAt: Date | string }
): number {
  if (sort === "new") {
    const diff = (toEpoch(b.createdAt) ?? 0) - (toEpoch(a.createdAt) ?? 0);

    if (diff !== 0) {
      return diff;
    }
  } else {
    const byName = a.name.localeCompare(b.name, "ru");

    if (byName !== 0) {
      return byName;
    }
  }

  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
