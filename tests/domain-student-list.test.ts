// Ported from the site (tests/student-list.test.ts): the same cases against the ported module, plus the
// [MOBILE] in-memory predicates (student-list.ts, teacher-focus.ts).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  accountListParams,
  hasActiveAccountListFilters,
  parseAccountListFilters,
  parseAccountListRole,
  STUDENT_LIST_MAX,
  STUDENT_LIST_STEP,
  hasActiveStudentListFilters,
  likeContainsPattern,
  namesakeIds,
  nextStudentListShow,
  parseStudentListFilters,
  studentListFilterParams,
  studentSearchMatcher,
  studentSearchVariants,
  parseStudentListParams,
  resolveStudentListScope,
  studentListHref,
  studentSearchWords,
  LONGEST_LESSON_MINUTES,
  UPCOMING_LESSON_DAYS,
  upcomingLessonStartWindow,
  matchesUserSearch,
  matchesStudentListFilters,
  compareStudentListRows
} from "@/domain/student-list";
import { isTeacherFocusLesson, matchesTeacherLessonsFilter, teacherFocusStudentIds } from "@/domain/teacher-focus";
import { MAX_DURATION_MINUTES } from "@/domain/lesson-plan";

test("parseStudentListParams: значения по умолчанию и мусор в адресе", () => {
  assert.deepEqual(parseStudentListParams({}), { scope: null, query: "", show: STUDENT_LIST_STEP });
  assert.deepEqual(parseStudentListParams({ scope: "all", q: "  Иван   Петров ", show: "90" }), {
    scope: "all",
    query: "Иван Петров",
    show: 90
  });
  // Неизвестная область — как незаданная; порция прижимается к границам.
  assert.equal(parseStudentListParams({ scope: "everyone" }).scope, null);
  // Вкладки «С кем работаю» больше нет: старые ссылки ?scope=mine открывают избранных.
  assert.equal(parseStudentListParams({ scope: "mine" }).scope, "favorites");
  // Имена унаследованных свойств объекта — не область: «?scope=constructor» раньше давал функцию.
  assert.equal(parseStudentListParams({ scope: "constructor" }).scope, null);
  assert.equal(parseStudentListParams({ scope: "__proto__" }).scope, null);
  assert.equal(parseStudentListParams({ scope: "favorites" }).scope, "favorites");
  assert.equal(parseStudentListParams({ show: "5" }).show, STUDENT_LIST_STEP);
  assert.equal(parseStudentListParams({ show: "100000" }).show, STUDENT_LIST_MAX);
  assert.equal(parseStudentListParams({ show: "много" }).show, STUDENT_LIST_STEP);
  // Повторённый параметр — берётся первое значение; слишком длинный запрос обрезается.
  assert.equal(parseStudentListParams({ q: ["аня", "боря"] }).query, "аня");
  assert.equal(parseStudentListParams({ q: "я".repeat(500) }).query.length, 80);
});

test("studentSearchWords: слова в нижнем регистре, лишние пробелы не считаются", () => {
  assert.deepEqual(studentSearchWords("  Иван  ПЕТРОВ "), ["иван", "петров"]);
  assert.deepEqual(studentSearchWords("   "), []);
});

test("resolveStudentListScope: по умолчанию избранные, без избранных — все, поиск всегда по всем", () => {
  const params = (scope: "favorites" | "all" | null, query = "") => ({ scope, query, show: STUDENT_LIST_STEP });

  assert.equal(resolveStudentListScope(params(null), 12), "favorites");
  // У учителя без избранных пустой список по умолчанию только запутал бы.
  assert.equal(resolveStudentListScope(params(null), 0), "all");
  // Явно выбранная вкладка уважается, даже если она пустая.
  assert.equal(resolveStudentListScope(params("favorites"), 0), "favorites");
  assert.equal(resolveStudentListScope(params("all"), 12), "all");
  // Поиск идёт по всем ученикам платформы независимо от вкладки.
  assert.equal(resolveStudentListScope(params("favorites", "иван"), 12), "all");
});

test("upcomingLessonStartWindow: идущее занятие и всё, что начнётся в ближайшие 7 дней", () => {
  const now = Date.parse("2026-11-30T12:00:00+03:00");
  const window = upcomingLessonStartWindow(now);

  assert.equal(UPCOMING_LESSON_DAYS, 7);
  // Начавшееся 4 часа назад (самое долгое занятие) ещё может идти.
  assert.equal(window.from.toISOString(), new Date(now - 4 * 60 * 60_000).toISOString());
  assert.equal(window.to.toISOString(), new Date(now + 7 * 24 * 60 * 60_000).toISOString());
});

test("LONGEST_LESSON_MINUTES совпадает с пределом длительности урока в планировщике", () => {
  assert.equal(LONGEST_LESSON_MINUTES, MAX_DURATION_MINUTES);
});

test("studentListHref: в адрес попадают только заданные и нестандартные параметры", () => {
  assert.equal(studentListHref("/teacher/students", {}), "/teacher/students");
  assert.equal(studentListHref("/teacher/students", { scope: "all" }), "/teacher/students?scope=all");
  assert.equal(
    studentListHref("/teacher/students", { scope: "favorites", show: STUDENT_LIST_STEP }),
    "/teacher/students?scope=favorites"
  );
  assert.equal(
    studentListHref("/teacher/calls", { query: "Иван Петров", show: 60 }),
    "/teacher/calls?q=%D0%98%D0%B2%D0%B0%D0%BD+%D0%9F%D0%B5%D1%82%D1%80%D0%BE%D0%B2&show=60"
  );
  // Параметры страницы переживают смену вкладки; пустые не добавляются.
  assert.equal(
    studentListHref("/teacher/lessons/new", { scope: "all" }, { from: "home", empty: undefined }),
    "/teacher/lessons/new?from=home&scope=all"
  );
});

test("nextStudentListShow: следующая порция, пока есть что показывать, и не выше потолка", () => {
  assert.equal(nextStudentListShow(STUDENT_LIST_STEP, 20), null);
  assert.equal(nextStudentListShow(STUDENT_LIST_STEP, STUDENT_LIST_STEP), null);
  assert.equal(nextStudentListShow(STUDENT_LIST_STEP, 100), STUDENT_LIST_STEP * 2);
  assert.equal(nextStudentListShow(STUDENT_LIST_MAX - 10, 1000), STUDENT_LIST_MAX);
  assert.equal(nextStudentListShow(STUDENT_LIST_MAX, 1000), null);
});

test("parseStudentListParams: вкладка «Избранные»", () => {
  assert.equal(parseStudentListParams({ scope: "favorites" }).scope, "favorites");
  // Поиск идёт по всем ученикам, даже из вкладки избранных.
  assert.equal(resolveStudentListScope({ scope: "favorites", query: "аня", show: STUDENT_LIST_STEP }, 3), "all");
  assert.equal(resolveStudentListScope({ scope: "favorites", query: "", show: STUDENT_LIST_STEP }, 3), "favorites");
});

test("parseStudentListFilters: значения по умолчанию, мусор и обратно в адрес", () => {
  assert.deepEqual(parseStudentListFilters({}), { activity: null, homework: null, sort: "name" });
  const filters = parseStudentListFilters({ activity: "inactive", hw: "has", sort: "new" });
  assert.deepEqual(filters, { activity: "inactive", homework: "has", sort: "new" });
  assert.deepEqual(parseStudentListFilters({ activity: "sleepy", hw: "maybe", sort: "random" }), {
    activity: null,
    homework: null,
    sort: "name"
  });
  assert.deepEqual(studentListFilterParams(filters), { activity: "inactive", hw: "has", sort: "new" });
  assert.deepEqual(studentListFilterParams(parseStudentListFilters({})), {
    activity: undefined,
    hw: undefined,
    sort: undefined
  });
  assert.equal(hasActiveStudentListFilters(filters), true);
  // Сортировка — не фильтр: пустой список при ней — это пустая вкладка, а не «никто не подходит».
  assert.equal(hasActiveStudentListFilters(parseStudentListFilters({ sort: "new" })), false);
});

test("studentSearchMatcher: имя или логин, в любой раскладке и транслитом — как поиск на сервере", () => {
  const anna = { name: "Анна Волк", login: "scale.student.12" };
  const alena = { name: "Алёна Петрова", login: "petrova.alena" };

  // Тёзок различает логин: по нему и находим.
  assert.equal(studentSearchMatcher("student.12")(anna), true);
  assert.equal(studentSearchMatcher("анна student")(anna), true);
  assert.equal(studentSearchMatcher("анна student")(alena), false);
  assert.equal(studentSearchMatcher("алена")(alena), true);
  assert.equal(studentSearchMatcher("fyyf")(anna), true);
  assert.equal(studentSearchMatcher("volk")(anna), true);
  assert.equal(studentSearchMatcher("волк")(alena), false);
});

test("studentSearchVariants: ё как е и набор в другой раскладке", () => {
  assert.deepEqual(studentSearchVariants("алёна"), ["алена", "fk`yf", "alena"]);
  // «fyz» — это «аня», набранная в английской раскладке.
  assert.ok(studentSearchVariants("fyz").includes("аня"));
  // «фттф» — логин «anna», набранный в русской раскладке.
  assert.ok(studentSearchVariants("фттф").includes("anna"));
  // Цифры и символы логина одинаковы в обеих раскладках.
  assert.ok(studentSearchVariants("ыегвуте1").includes("student1"));
  // Слово, которое не переводится целиком, остаётся как есть.
  assert.deepEqual(studentSearchVariants("!!"), ["!!"]);
});

test("studentSearchVariants: транслитерация латиница ↔ кириллица", () => {
  assert.ok(studentSearchVariants("smirnov").includes("смирнов"));
  assert.ok(studentSearchVariants("Smirnova").includes("смирнова"));
  // Кириллица → латиница: найдётся логин «petrov.ivan».
  assert.ok(studentSearchVariants("Петров").includes("petrov"));
  // Логин с точкой и цифрами — не слово, транслитерации нет.
  assert.deepEqual(studentSearchVariants("ilya.p2"), ["ilya.p2", "шднфюз2"]);
});

test("likeContainsPattern экранирует спецсимволы LIKE", () => {
  assert.equal(likeContainsPattern("anna"), "%anna%");
  assert.equal(likeContainsPattern("a_b%c\\d"), "%a\\_b\\%c\\\\d%");
});

test("«Аккаунты»: вкладка из ?role, по умолчанию — ученики", () => {
  assert.equal(parseAccountListRole({}), "students");
  assert.equal(parseAccountListRole({ role: "teachers" }), "teachers");
  assert.equal(parseAccountListRole({ role: "admins" }), "students");
});

test("«Аккаунты»: фильтры чужой вкладки игнорируются", () => {
  const params = { activity: "active", hw: "has", lessons: "has", sort: "new" };

  assert.deepEqual(parseAccountListFilters(params, "students"), {
    activity: "active",
    homework: "has",
    sort: "new",
    lessons: null
  });
  assert.deepEqual(parseAccountListFilters(params, "teachers"), {
    activity: null,
    homework: null,
    sort: "new",
    lessons: "has"
  });
  assert.equal(parseAccountListFilters({ lessons: "maybe" }, "teachers").lessons, null);
});

test("«Аккаунты»: параметры для «Показать ещё» без умолчаний", () => {
  const teachers = parseAccountListFilters({ lessons: "none" }, "teachers");

  assert.deepEqual(accountListParams("teachers", teachers), {
    role: "teachers",
    activity: undefined,
    hw: undefined,
    sort: undefined,
    lessons: "none"
  });
  assert.equal(hasActiveAccountListFilters(teachers), true);
  assert.equal(hasActiveAccountListFilters(parseAccountListFilters({ sort: "new" }, "students")), false);
  assert.equal(accountListParams("students", parseAccountListFilters({}, "students")).role, undefined);
});

// ───────────── [MOBILE] predicates that replace the Prisma conditions of lib/teacher-students.ts ─────────────

test("matchesUserSearch: каждое слово — в имени или логине, ё как е, любая раскладка", () => {
  const anna = { name: "Анна Алёнова", email: "anna.al" };

  assert.equal(matchesUserSearch(anna, ""), true);
  assert.equal(matchesUserSearch(anna, "анна аленова"), true);
  assert.equal(matchesUserSearch(anna, "fyyf"), true);
  assert.equal(matchesUserSearch(anna, "ANNA.AL"), true);
  assert.equal(matchesUserSearch(anna, "анна петрова"), false);
});

test("matchesUserSearch: транслит — «smirnov» находит «Смирнову», «петров» — логин petrov.ivan", () => {
  assert.equal(matchesUserSearch({ name: "Мария Смирнова", email: "maria.s" }, "smirnov"), true);
  assert.equal(matchesUserSearch({ name: "Ivan P.", email: "petrov.ivan" }, "петров"), true);
  assert.equal(matchesUserSearch({ name: "Ivan P.", email: "petrov.ivan" }, "сидоров"), false);
});

test("matchesStudentListFilters: активность за 7 / 14 дней и ДЗ в работе", () => {
  const now = Date.parse("2026-12-08T12:00:00Z");
  const day = 24 * 60 * 60 * 1000;
  const recent = { lastActiveAt: now - 2 * day, openHomeworkDueAt: new Date(now + day).toISOString() };
  const idle = { lastActiveAt: now - 20 * day, openHomeworkDueAt: null };
  const never = { lastActiveAt: null, openHomeworkDueAt: null };

  assert.equal(matchesStudentListFilters(recent, { activity: "active", homework: null }, now), true);
  assert.equal(matchesStudentListFilters(idle, { activity: "active", homework: null }, now), false);
  assert.equal(matchesStudentListFilters(idle, { activity: "inactive", homework: null }, now), true);
  assert.equal(matchesStudentListFilters(never, { activity: "inactive", homework: null }, now), true);
  // 10 дней назад — ни «активен», ни «давно не занимался».
  const middle = { lastActiveAt: now - 10 * day, openHomeworkDueAt: null };
  assert.equal(matchesStudentListFilters(middle, { activity: "active", homework: null }, now), false);
  assert.equal(matchesStudentListFilters(middle, { activity: "inactive", homework: null }, now), false);
  assert.equal(matchesStudentListFilters(recent, { activity: null, homework: "has" }, now), true);
  assert.equal(matchesStudentListFilters(idle, { activity: null, homework: "has" }, now), false);
  assert.equal(matchesStudentListFilters(idle, { activity: null, homework: "none" }, now), true);
  assert.equal(matchesStudentListFilters(idle, null, now), true);
  // A deadline already behind is not «в работе» (the facts are read at `now`).
  const late = { lastActiveAt: null, openHomeworkDueAt: now - 1 };
  assert.equal(matchesStudentListFilters(late, { activity: null, homework: "has" }, now), false);
});

test("compareStudentListRows: по имени (ru), затем id; «новые» — по дате создания", () => {
  const rows = [
    { id: "b", name: "Борис", createdAt: "2026-01-02T00:00:00.000Z" },
    { id: "a", name: "Анна", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "c", name: "Анна", createdAt: "2026-01-03T00:00:00.000Z" },
  ];

  assert.deepEqual([...rows].sort((x, y) => compareStudentListRows("name", x, y)).map((row) => row.id), ["a", "c", "b"]);
  assert.deepEqual([...rows].sort((x, y) => compareStudentListRows("new", x, y)).map((row) => row.id), ["c", "b", "a"]);
});

test("teacher-focus: занятия учителя (основной или соведущий) в окне ближайших 7 дней", () => {
  const now = Date.parse("2026-11-30T12:00:00+03:00");
  const hour = 60 * 60 * 1000;
  const lesson = (startsAt: number | null, extra: Partial<{ kind: string; teacherId: string | null; finishedAt: string | null }> = {}) => ({
    kind: "LESSON",
    teacherId: "anna",
    startsAt: startsAt === null ? null : new Date(startsAt).toISOString(),
    finishedAt: null,
    ...extra,
  });

  assert.equal(isTeacherFocusLesson(lesson(now + hour), [], "anna", now), true);
  assert.equal(isTeacherFocusLesson(lesson(now - 3 * hour), [], "anna", now), true);
  assert.equal(isTeacherFocusLesson(lesson(now - 5 * hour), [], "anna", now), false);
  assert.equal(isTeacherFocusLesson(lesson(now + 8 * 24 * hour), [], "anna", now), false);
  assert.equal(isTeacherFocusLesson(lesson(now + hour, { kind: "HOMEWORK" }), [], "anna", now), false);
  assert.equal(isTeacherFocusLesson(lesson(now + hour, { finishedAt: new Date(now).toISOString() }), [], "anna", now), false);
  assert.equal(isTeacherFocusLesson(lesson(null), [], "anna", now), false);
  assert.equal(isTeacherFocusLesson(lesson(now + hour, { teacherId: "igor" }), ["anna"], "anna", now), true);
  assert.equal(isTeacherFocusLesson(lesson(now + hour, { teacherId: null }), [], "anna", now), false);

  const ids = teacherFocusStudentIds(
    "anna",
    ["fav"],
    [
      { ...lesson(now + hour), coTeacherIds: [], studentIds: ["s1"] },
      { ...lesson(now + hour, { teacherId: "igor" }), coTeacherIds: [], studentIds: ["s2"] },
    ],
    now
  );
  assert.deepEqual([...ids].sort(), ["fav", "s1"]);

  const lessons = [{ ...lesson(now + hour, { teacherId: "igor" }), coTeacherIds: ["anna"] }];
  assert.equal(matchesTeacherLessonsFilter("has", "anna", lessons, now), true);
  assert.equal(matchesTeacherLessonsFilter("none", "anna", lessons, now), false);
  assert.equal(matchesTeacherLessonsFilter("has", "olga", lessons, now), false);
  assert.equal(matchesTeacherLessonsFilter(null, "olga", lessons, now), true);
});

test("namesakeIds: тёзки — все, чьё полное имя в списке не одно; регистр, пробелы и «ё» не различают", () => {
  const student = (id: string, name: string) => ({ id, name });

  assert.deepEqual(namesakeIds([student("a", "Ирина Лебедь"), student("b", "Илья Смирнов"), student("c", "Ирина Лебедь")]), [
    "a",
    "c"
  ]);
  assert.deepEqual(
    namesakeIds([student("a", "Тимур Орёл"), student("b", "тимур  орел"), student("c", "Тимур Орёл "), student("d", "Тимур Орлов")]),
    ["a", "b", "c"]
  );
  // Невидимый знак на конце и латинские буквы вместо русских: на экране это то же имя.
  assert.deepEqual(
    namesakeIds([student("a", "Ирина Лебедь"), student("b", "Ирина Лебедь\u200b"), student("c", "Иpинa Лебедь"), student("d", "Лебедь Ирина")]),
    ["a", "b", "c", "d"]
  );
  assert.deepEqual(namesakeIds([student("a", "Ирина Лебедь")]), []);
  assert.deepEqual(namesakeIds([]), []);
});
