// `accounts` member of the mock backend — the developer's accounts screen: one list per tab with search, filters
// and portions, account creation, teacher password reset, teacher deletion (lessons stay, nobody inherits students)
// (docs/spec/91-sync-developer.md C1 – C3, §3.3 rules 2 – 4; 04 S9; 00 §2.9).
//
// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { AnyApiErrorCode } from "../src/api/errors";
import type { AccountCreateInput, AccountStudentRow, AccountTeacherRow, RealtimeEvent } from "../src/api/types";
import { DAY_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { getDictionary } from "../src/i18n/get-dictionary";
import { MOCK_COVERAGE } from "../src/mock/fixtures/coverage";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);
const ru = getDictionary("ru");
const en = getDictionary("en");

const ANNA = "teacher@example.com";
const IGOR = "teacher2@example.com";
const OLGA = "teacher3@example.com";
const DEV = "dev@example.com";
const PASSWORD = "Novikova-beku4725";

/** Awaits a rejection and returns the `ApiError`, asserting its code and status. */
async function rejects(promise: Promise<unknown>, code: AnyApiErrorCode, status: number): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, `expected ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    return error;
  }
  throw new assert.AssertionError({ message: `expected a rejection with "${code}"` });
}

/** Lets queued microtasks (realtime delivery) run. */
async function settle(turns = 20): Promise<void> {
  for (let index = 0; index < turns; index += 1) await Promise.resolve();
}

/** Subscribes to the realtime stream of the signed-in user and collects the kinds delivered. */
async function listen(mock: TestMock): Promise<{ kinds: () => string[] }> {
  const events: RealtimeEvent[] = [];
  mock.api.shell.subscribeRealtime((event) => events.push(event));
  await settle();
  return { kinds: () => events.map((event) => event.kind) };
}

async function developer(options: Parameters<typeof createTestMock>[0] = {}): Promise<TestMock> {
  const mock = createTestMock(options);
  await mock.signIn(DEV);
  return mock;
}

/** One thunk per method with valid arguments. */
function everyMethod(mock: TestMock): Record<string, () => Promise<unknown>> {
  const api = mock.api.accounts;
  return {
    listAccounts: () => api.listAccounts(),
    createAccount: () => api.createAccount({ role: "TEACHER", name: "Новый Учитель", login: "new-teacher@example.com", password: PASSWORD }),
    resetTeacherPassword: () => api.resetTeacherPassword("usr_olga", PASSWORD),
    deleteTeacher: () => api.deleteTeacher("usr_olga"),
  };
}

/** Rows that must not move when a request is refused. */
const snapshot = (mock: TestMock) => ({
  users: mock.store.users.size,
  leaders: mock.store.lessons.all().map((lesson) => `${lesson.id}:${lesson.teacherId}`).sort().join(","),
  lessons: mock.store.lessons.size,
  participants: mock.store.participants.size,
  coTeachers: mock.store.coTeachers.size,
  audits: mock.store.auditLogs.size,
});

describe("accounts: sessions and roles", () => {
  it("answers 401 sessionExpired without a session", async () => {
    const mock = createTestMock();
    const methods = everyMethod(mock);
    assert.equal(Object.keys(methods).length, 4);
    for (const [name, call] of Object.entries(methods)) {
      assert.equal((await rejects(call(), "sessionExpired", 401)).message, ru.apiCommon.sessionExpired, name);
    }
  });

  it("answers 403 developerRightsRequired to a teacher and to a student, changing nothing", async () => {
    for (const login of [ANNA, OLGA, "ilya@example.com"]) {
      const mock = createTestMock();
      await mock.signIn(login);
      const before = snapshot(mock);
      for (const [name, call] of Object.entries(everyMethod(mock))) {
        assert.equal((await rejects(call(), "developerRightsRequired", 403)).message, ru.apiCommon.developerRightsRequired, `${login} ${name}`);
      }
      assert.deepEqual(snapshot(mock), before);
    }
    const mock = createTestMock({ locale: "en" });
    await mock.signIn(ANNA);
    assert.equal((await rejects(mock.api.accounts.listAccounts(), "developerRightsRequired", 403)).message, en.apiCommon.developerRightsRequired);
  });
});

describe("accounts: demo-screen switches", () => {
  it("honours a forced error before the method runs and maps notFound to teacherNotFound (the list: studentNotFound)", async () => {
    const mock = await developer();
    assert.equal(MOCK_COVERAGE.find((entry) => entry.key === "anyCall.forcedError")!.control, "forceNextError");
    const before = snapshot(mock);
    for (const [name, call] of Object.entries(everyMethod(mock))) {
      mock.api.controls.set("forceNextError", { method: `accounts.${name}`, error: "notFound", times: 1 });
      await rejects(call(), name === "listAccounts" ? "studentNotFound" : "teacherNotFound", 404);
    }
    mock.api.controls.set("forceNextError", { method: "accounts.deleteTeacher", error: "rateLimited", times: 2 });
    assert.equal((await rejects(mock.api.accounts.deleteTeacher("usr_olga"), "rateLimited", 429)).retryAfterSeconds, 30);
    // Armed for another method: this one is not affected.
    assert.equal((await mock.api.accounts.listAccounts({ role: "teachers" })).rows.length, 4);
    await rejects(mock.api.accounts.deleteTeacher("usr_olga"), "rateLimited", 429);
    assert.deepEqual(snapshot(mock), before);
    assert.deepEqual(await mock.api.accounts.deleteTeacher("usr_olga"), { releasedLessons: 0 });

    mock.setOnline(false);
    await rejects(mock.api.accounts.listAccounts(), "network", 0);
  });
});

const studentRows = (page: { rows: unknown[] }) => page.rows as AccountStudentRow[];
const teacherRows = (page: { rows: unknown[] }) => page.rows as AccountTeacherRow[];

describe("accounts.listAccounts", () => {
  it("lists the students tab by default: rows by name, totals of both roles, the row facts as instants", async () => {
    const mock = await developer();
    const landing = await mock.api.accounts.listAccounts();
    assert.equal(landing.role, "students");
    // The developer starred Кирилл and Никита (93-sync-developer §3.4): the page lands on «★ Избранные».
    assert.deepEqual([landing.query, landing.filters, landing.scope, landing.counts, landing.found, landing.show, landing.nextShow], [
      "",
      { activity: null, homework: null, sort: "name", lessons: null },
      "favorites",
      { students: 15, teachers: 4, favorites: 2 },
      2,
      30,
      null,
    ]);
    assert.deepEqual(landing.rows.map((row) => row.id), ["usr_kirill", "usr_nikita"]);
    const page = await mock.api.accounts.listAccounts({ scope: "all" });
    assert.deepEqual([page.scope, page.found], ["all", 15]);
    const rows = studentRows(page);
    assert.deepEqual(rows.map((row) => row.name), [...rows.map((row) => row.name)].sort((left, right) => left.localeCompare(right, "ru")));
    for (const row of rows) {
      // Never the password, the profile or an owner teacher.
      assert.deepEqual(Object.keys(row).sort(), ["email", "favorite", "homeworkDueAt", "id", "isNamesake", "lastActiveAt", "name", "nextLessonAt", "redCount"]);
      assert.equal(row.favorite, row.id === "usr_kirill" || row.id === "usr_nikita", row.id);
      // The nearest deadline that has not passed yet of an OPEN homework (not every number GREEN / YELLOW);
      // when he was active last — as in every list of students (99 §5.1, tests/mock-student-activity.test.ts).
      const solved = (homeworkId: string) => {
        const links = mock.store.homeworkNumbers.by("assignmentId", homeworkId);
        return links.length > 0 && links.every((link) => ["GREEN", "YELLOW"].includes(mock.ctx.q.status(row.id, link.homeworkNumberId)?.status ?? ""));
      };
      const deadlines = mock.store.homeworks
        .by("studentId", row.id)
        .filter((homework) => !solved(homework.id))
        .map((homework) => homework.deadlineAt)
        .filter((deadline): deadline is string => deadline !== null && Date.parse(deadline) >= T0)
        .sort();
      assert.equal(row.redCount, mock.store.statuses.by("studentId", row.id).filter((status) => status.status === "RED").length, row.id);
      assert.equal(row.homeworkDueAt, deadlines[0] ?? null, row.id);
      assert.equal(row.lastActiveAt, mock.ctx.q.lastActivityAt(row.id), row.id);
    }
    // The developer and the teachers are not students.
    assert.equal(rows.some((row) => row.id === "usr_dev" || row.id === "usr_anna"), false);
  });

  it("resolves the students' scope as the site: a search covers everyone, no favorites lands on everyone (93-sync-developer C4)", async () => {
    const mock = await developer();
    const api = mock.api.accounts;
    // A search ignores the scope, even an explicit «★ Избранные».
    const searched = await api.listAccounts({ q: "илья", scope: "favorites" });
    assert.deepEqual([searched.scope, searched.rows.map((row) => row.id)], ["all", ["usr_ilya"]]);
    // The teachers' tab has no scope.
    assert.equal((await api.listAccounts({ role: "teachers", scope: "favorites" })).scope, "all");
    // The star of the student card (teacherStudents.setStudentFavorite) is the developer's own: the page follows.
    await mock.api.teacherStudents.setStudentFavorite("usr_kirill", false);
    await mock.api.teacherStudents.setStudentFavorite("usr_nikita", false);
    const none = await api.listAccounts();
    assert.deepEqual([none.scope, none.counts.favorites, none.found], ["all", 0, 15]);
    // An explicit scope with nobody starred is an empty page, not everyone.
    const empty = await api.listAccounts({ scope: "favorites" });
    assert.deepEqual([empty.scope, empty.found, empty.rows.length], ["favorites", 0, 0]);
    await mock.api.teacherStudents.setStudentFavorite("usr_ilya", true);
    const one = await api.listAccounts();
    assert.deepEqual([one.scope, one.counts.favorites, studentRows(one).map((row) => [row.id, row.favorite])], ["favorites", 1, [["usr_ilya", true]]]);
    // Filters apply inside the scope.
    const inactive = await api.listAccounts({ activity: "inactive" });
    assert.equal(inactive.scope, "favorites");
    assert.ok(inactive.rows.every((row) => row.id === "usr_ilya"));
  });

  it("lists the teachers tab with lesson counts (lessons and drafts) and the nearest led or co-led lesson", async () => {
    const mock = await developer();
    const page = await mock.api.accounts.listAccounts({ role: "teachers" });
    assert.equal(page.role, "teachers");
    assert.deepEqual([page.scope, page.counts], ["all", { students: 15, teachers: 4, favorites: 2 }]);
    const rows = teacherRows(page);
    assert.deepEqual(rows.map((row) => row.id), ["usr_anna", "usr_igor", "usr_olga", "usr_svetlana"]);
    assert.equal(page.consents, null, "the parents of nobody are counted among the teachers");
    for (const row of rows) {
      assert.deepEqual(Object.keys(row).sort(), ["callsEnabled", "email", "id", "lessonCount", "name", "nextLessonAt", "testCount"]);
      // `_count.lessonsTaught`: every Lesson row whose primary teacher he is, homework drafts included.
      assert.equal(row.lessonCount, mock.store.lessons.by("teacherId", row.id).length, row.id);
      assert.equal(row.testCount, 0);
    }
    assert.ok(mock.store.lessons.by("teacherId", "usr_anna").some((lesson) => lesson.kind === "HOMEWORK"));
    assert.equal(rows[2]!.nextLessonAt, null);
    // Igor co-leads lessons of Anna: a co-led lesson counts for «занятие {date}», but not in `lessonCount`.
    const coLed = mock.store.coTeachers.by("teacherId", "usr_igor").map((row) => mock.store.lessons.get(row.lessonId)!);
    assert.ok(coLed.length > 0 && coLed.every((lesson) => lesson.teacherId === "usr_anna"));
    const igorNext = mock.store.lessons
      .all()
      .filter((lesson) => lesson.kind === "LESSON" && lesson.finishedAt === null && lesson.startsAt !== null)
      .filter((lesson) => lesson.teacherId === "usr_igor" || coLed.includes(lesson))
      .map((lesson) => lesson.startsAt!)
      .filter((startsAt) => Date.parse(startsAt) >= T0 && Date.parse(startsAt) <= T0 + 60 * DAY_MS)
      .sort()[0];
    assert.equal(rows[1]!.nextLessonAt, igorNext ?? null);
    assert.ok(rows[0]!.nextLessonAt !== null && Date.parse(rows[0]!.nextLessonAt) >= T0);
  });

  it("searches inside the tab by name (ё = е) or login, every word, in either keyboard layout", async () => {
    const mock = await developer();
    const api = mock.api.accounts;
    const ids = async (query: Parameters<typeof api.listAccounts>[0]) => (await api.listAccounts(query)).rows.map((row) => row.id);
    assert.deepEqual(await ids({ q: "илья" }), ["usr_ilya"]);
    assert.deepEqual(await ids({ q: "  ИЛЬЯ   смирнов " }), ["usr_ilya"]);
    assert.deepEqual(await ids({ q: "Артем" }), ["usr_artem"]);
    assert.deepEqual(await ids({ q: "maria@" }), ["usr_maria"]);
    // «bkmz» is «илья» typed in the English layout.
    assert.deepEqual(await ids({ q: "bkmz" }), ["usr_ilya"]);
    assert.deepEqual(await ids({ q: "илья петрова" }), []);
    // A teacher is not found on the students tab, and the other way round.
    assert.deepEqual(await ids({ q: "анна" }), []);
    assert.deepEqual(await ids({ role: "teachers", q: "анна" }), ["usr_anna"]);
    assert.deepEqual(await ids({ role: "teachers", q: "teacher2" }), ["usr_igor"]);

    const page = await api.listAccounts({ q: `  ${"и".repeat(100)} ` });
    assert.equal(page.query.length, 80);
    // Counts are totals of the roles, not of the search.
    const found = await api.listAccounts({ q: "илья" });
    assert.deepEqual([found.found, found.counts], [1, { students: 15, teachers: 4, favorites: 2 }]);
    assert.equal(found.query, "илья");
  });

  it("filters students by activity and homework in work, and teachers by lessons this week; the other tab's filters are ignored", async () => {
    const mock = await developer();
    const api = mock.api.accounts;
    // Every student, not the developer's favorites the page lands on.
    const ids = async (query: Parameters<typeof api.listAccounts>[0]) => (await api.listAccounts({ scope: "all", ...query })).rows.map((row) => row.id);
    const all = await ids({});
    // active — active within 7 days; inactive — not within 14 days (99 §5.1).
    const active = await ids({ activity: "active" });
    const inactive = await ids({ activity: "inactive" });
    const lastAt = (id: string) => Date.parse(mock.ctx.q.lastActivityAt(id) ?? "1970-01-01");
    for (const id of active) assert.ok(lastAt(id) >= T0 - 7 * DAY_MS, id);
    for (const id of inactive) assert.ok(lastAt(id) < T0 - 14 * DAY_MS, id);
    // Кирилл has no progress event of these days, but he was at a lesson on Thursday.
    assert.ok(active.includes("usr_ilya") && active.includes("usr_kirill"));
    assert.equal(active.length + inactive.length <= all.length, true);
    // hw=has — a homework whose deadline has not passed; hw=none — the rest.
    const has = await ids({ hw: "has" });
    const none = await ids({ hw: "none" });
    assert.deepEqual([...has, ...none].sort(), [...all].sort());
    for (const id of has) assert.ok(mock.store.homeworks.by("studentId", id).some((hw) => hw.deadlineAt !== null && Date.parse(hw.deadlineAt) >= T0), id);
    assert.ok(none.includes("usr_timur"));

    const lessons = await ids({ role: "teachers", lessons: "has" });
    assert.deepEqual(lessons, ["usr_anna", "usr_igor"]);
    assert.deepEqual(await ids({ role: "teachers", lessons: "none" }), ["usr_olga", "usr_svetlana"]);
    // Parameters of the other tab are dropped from the echo and do not narrow the list.
    const teachers = await api.listAccounts({ role: "teachers", activity: "active", hw: "has" });
    assert.deepEqual([teachers.found, teachers.filters], [4, { activity: null, homework: null, sort: "name", lessons: null }]);
    const students = await api.listAccounts({ scope: "all", lessons: "has" });
    assert.deepEqual([students.found, students.filters.lessons], [15, null]);
    // Unknown values are the defaults.
    const junk = await api.listAccounts({ role: "admins" as never, activity: "x" as never, sort: "old" as never });
    assert.deepEqual([junk.role, junk.filters], ["students", { activity: null, homework: null, sort: "name", lessons: null }]);
  });

  it("orders by name (ru, then id) or by creation date, newest first", async () => {
    const mock = await developer();
    const newest = await mock.api.accounts.listAccounts({ scope: "all", sort: "new" });
    const created = studentRows(newest).map((row) => mock.store.users.get(row.id)!.createdAt);
    assert.deepEqual(created, [...created].sort().reverse());
    assert.equal(newest.rows[0]!.id, "usr_timur");
    assert.equal(newest.filters.sort, "new");
    const teachers = await mock.api.accounts.listAccounts({ role: "teachers", sort: "new" });
    assert.deepEqual(teachers.rows.map((row) => row.id), ["usr_svetlana", "usr_olga", "usr_igor", "usr_anna"]);
  });

  it("serves portions of 30 up to 300 with the next portion, counting `found` before the cut", async () => {
    const mock = await developer();
    const now = mock.ctx.nowIso();
    for (let index = 0; index < 340; index += 1) {
      mock.store.users.insert({ id: `usr_bulk_${index}`, name: `Ученик ${String(index).padStart(3, "0")}`, email: `bulk-${index}@example.com`, role: "STUDENT", createdAt: now, updatedAt: now, password: PASSWORD });
    }
    const api = mock.api.accounts;
    const first = await api.listAccounts({ scope: "all" });
    assert.deepEqual([first.rows.length, first.found, first.show, first.nextShow, first.counts.students], [30, 355, 30, 60, 355]);
    const second = await api.listAccounts({ scope: "all", show: first.nextShow! });
    assert.deepEqual([second.rows.length, second.nextShow], [60, 90]);
    assert.deepEqual(second.rows.slice(0, 30), first.rows);
    const capped = await api.listAccounts({ scope: "all", show: 1000 });
    assert.deepEqual([capped.rows.length, capped.show, capped.nextShow], [300, 300, null]);
    const floor = await api.listAccounts({ scope: "all", show: 3 });
    assert.deepEqual([floor.rows.length, floor.show], [30, 30]);
    const search = await api.listAccounts({ q: "ученик 01", show: 60 });
    // «01» occurs in 001, 010 – 019, 101, 201 and 301.
    assert.deepEqual([search.found, search.rows.length, search.nextShow], [14, 14, null]);
  });
});

describe("accounts.createAccount", () => {
  const teacher: AccountCreateInput = { role: "TEACHER", name: "Пётр Иванов", login: "petr@example.com", password: PASSWORD };
  const student: AccountCreateInput = { role: "STUDENT", name: "Зоя Ким", login: "zoya@example.com", password: PASSWORD };

  it("creates a teacher: journal row, students-changed, immediate sign-in", async () => {
    const mock = await developer();
    const realtime = await listen(mock);
    const audits = mock.store.auditLogs.size;

    // A stray `teacherId` (the old contract) is ignored.
    const { account } = await mock.api.accounts.createAccount({ ...teacher, teacherId: "usr_anna", name: "  Пётр   Иванов ", login: " Petr@Example.com " } as AccountCreateInput);
    assert.deepEqual(Object.keys(account).sort(), ["email", "id", "name", "parentLink", "role"]);
    assert.equal(account.parentLink, null, "a teacher has no parent to write to");
    assert.deepEqual([account.name, account.email, account.role], ["Пётр Иванов", "petr@example.com", "TEACHER"]);
    const row = mock.store.users.get(account.id)!;
    assert.deepEqual([row.role, row.password, row.createdAt], ["TEACHER", PASSWORD, TEST_T0]);

    assert.equal(mock.store.auditLogs.size, audits + 1);
    const audit = mock.store.auditLogs.all().at(-1)!;
    assert.deepEqual([audit.category, audit.action, audit.actorId, audit.actorRole, audit.targetType, audit.targetLabel], ["DATA", "account.create", "usr_dev", "DEVELOPER", "User", "Пётр Иванов"]);
    assert.equal(audit.summary, `Создан аккаунт Пётр Иванов (${ru.roles.TEACHER})`);
    assert.deepEqual((audit.meta as { accountLogin: string; accountRole: string }).accountRole, "TEACHER");
    assert.equal(JSON.stringify(audit).includes(PASSWORD), false);
    await settle();
    assert.deepEqual(realtime.kinds(), ["students-changed"]);

    const teachers = teacherRows(await mock.api.accounts.listAccounts({ role: "teachers" }));
    assert.deepEqual(teachers.find((entry) => entry.id === account.id), { id: account.id, name: "Пётр Иванов", email: "petr@example.com", lessonCount: 0, testCount: 0, nextLessonAt: null, callsEnabled: true });

    const signedIn = await mock.signIn("petr@example.com", PASSWORD);
    assert.deepEqual([signedIn.id, signedIn.role], [account.id, "TEACHER"]);
    // The new teacher has no favorites yet.
    assert.equal(mock.store.favorites.by("teacherId", account.id).length, 0);
  });

  it("creates a student in the developer's favorites who can sign in at once", async () => {
    const mock = await developer();
    const favorites = mock.store.favorites.size;
    const { account } = await mock.api.accounts.createAccount(student);
    assert.deepEqual([account.role, account.email], ["STUDENT", "zoya@example.com"]);
    assert.equal(mock.store.auditLogs.all().at(-1)!.summary, `Создан аккаунт Зоя Ким (${ru.roles.STUDENT})`);
    // 93-sync-developer §3.3.4: the developer's own star; no teacher gets it.
    assert.equal(mock.store.favorites.size, favorites + 1);
    assert.deepEqual(mock.store.favorites.by("studentId", account.id).map((row) => row.teacherId), ["usr_dev"]);

    // The page opens on the favorites: the new student next to the two starred in the fixtures.
    const page = await mock.api.accounts.listAccounts();
    assert.deepEqual([page.scope, page.counts.favorites, page.rows.map((row) => row.id)], ["favorites", 3, [account.id, "usr_kirill", "usr_nikita"]]);
    const students = studentRows(await mock.api.accounts.listAccounts({ q: "зоя" }));
    assert.deepEqual(students, [{ id: account.id, name: "Зоя Ким", email: "zoya@example.com", favorite: true, homeworkDueAt: null, nextLessonAt: null, redCount: 0, lastActiveAt: null, isNamesake: false }]);
    assert.equal((await mock.signIn("zoya@example.com", PASSWORD)).role, "STUDENT");
  });

  it("validates role, name, login and password at the site's limits", async () => {
    const mock = await developer();
    const users = mock.store.users.size;
    const invalid = async (input: Partial<AccountCreateInput> | Record<string, unknown>, label: string) => {
      const error = await rejects(mock.api.accounts.createAccount({ ...student, ...input } as AccountCreateInput), "invalidData", 400);
      assert.equal(error.message, ru.students.actions.createAccount.invalid, label);
    };
    await invalid({ role: "DEVELOPER" }, "developer role");
    await invalid({ role: "student" }, "lower-case role");
    await invalid({ role: undefined }, "no role");
    await invalid({ name: " " }, "blank name");
    await invalid({ name: "я".repeat(121) }, "name 121");
    await invalid({ login: "" }, "blank login");
    await invalid({ login: `${"a".repeat(243)}@example.com` }, "login 255");
    await invalid({ password: "Abc1234" }, "password 7");
    await invalid({ password: `a1${"x".repeat(255)}` }, "password 257");
    await invalid({ password: "abcdefgh" }, "no digit");
    await invalid({ password: "iloveyou" }, "common, no digit");
    await invalid({ password: "password123" }, "common");
    // Made from the name or the login of the account itself, or a common word with digits (95d8a4b).
    await invalid({ name: "Мария Смирнова", login: "masha@example.com", password: "Smirnova-472" }, "from the surname");
    await invalid({ name: "Мария Смирнова", login: "masha.s2009@example.com", password: "masha.s2009@example.com1" }, "from the login");
    await invalid({ password: "Parol2026" }, "a common word");
    assert.equal(mock.store.users.size, users);
    assert.equal(mock.api.controls.listLimiters().some((bucket) => bucket.scope === "create-account"), false);

    const longest = await mock.api.accounts.createAccount({ ...teacher, name: "я".repeat(120), login: `${"a".repeat(242)}@example.com`, password: `a1${"x".repeat(254)}` });
    assert.deepEqual([longest.account.name.length, longest.account.email.length], [120, 254]);
    mock.setLocale("en");
    assert.equal((await rejects(mock.api.accounts.createAccount({ ...student, name: "" }), "invalidData", 400)).message, en.students.actions.createAccount.invalid);
  });

  it("answers 409 exists for a login taken by any role", async () => {
    const mock = await developer();
    const users = mock.store.users.size;
    for (const input of [{ ...student, login: "ILYA@example.com" }, { ...student, login: "teacher@example.com" }, { ...teacher, login: " dev@example.com" }, { ...teacher, login: "lev@example.com" }]) {
      const error = await rejects(mock.api.accounts.createAccount(input), "exists", 409);
      assert.equal(error.message, ru.students.actions.createAccount.exists);
    }
    assert.equal(mock.store.users.size, users);
    mock.setLocale("en");
    assert.equal((await rejects(mock.api.accounts.createAccount({ ...student, login: "ilya@example.com" }), "exists", 409)).message, en.students.actions.createAccount.exists);
  });

  it("allows 20 valid requests per 10 minutes, the refused ones included", async () => {
    const mock = await developer();
    const api = mock.api.accounts;
    for (let index = 0; index < 18; index += 1) {
      await api.createAccount({ ...student, name: `Ученик ${index}`, login: `bulk-${index}@example.com` });
    }
    await rejects(api.createAccount({ ...student, login: "ilya@example.com" }), "exists", 409);
    await rejects(api.createAccount({ ...student, login: "maria@example.com" }), "exists", 409);

    const error = await rejects(api.createAccount(teacher), "rateLimited", 429);
    assert.equal(error.message, ru.students.actions.createAccount.rateLimited);
    assert.equal(error.retryAfterSeconds, 600);
    assert.equal(mock.store.users.findUnique("email", teacher.login), undefined);

    mock.clock.advance(10 * MINUTE_MS - 1000);
    assert.equal((await rejects(api.createAccount(teacher), "rateLimited", 429)).retryAfterSeconds, 1);
    mock.clock.advance(1000);
    assert.equal((await api.createAccount(teacher)).account.role, "TEACHER");
  });
});

describe("accounts.resetTeacherPassword", () => {
  it("sets the new password and ends every session of the teacher only", async () => {
    const mock = await developer();
    const realtime = await listen(mock);
    mock.ctx.auth.createSession("usr_igor");
    mock.ctx.auth.createSession("usr_igor");
    mock.ctx.auth.createSession("usr_sofia");
    const audits = mock.store.auditLogs.size;

    assert.equal(await mock.api.accounts.resetTeacherPassword("usr_igor", PASSWORD), undefined);

    assert.equal(mock.store.sessions.by("userId", "usr_igor").length, 0);
    // Students of the teacher and the developer stay signed in.
    assert.equal(mock.store.sessions.by("userId", "usr_sofia").length, 1);
    assert.equal((await mock.api.shell.getMe()).user.id, "usr_dev");

    assert.equal(mock.store.auditLogs.size, audits + 1);
    const audit = mock.store.auditLogs.all().at(-1)!;
    assert.deepEqual([audit.action, audit.actorId, audit.targetId, audit.summary], ["teacher.password_reset", "usr_dev", "usr_igor", "Сброшен пароль учителя"]);
    assert.equal(JSON.stringify(audit).includes(PASSWORD), false);
    await settle();
    assert.deepEqual(realtime.kinds(), []);

    await rejects(mock.api.shell.login({ login: IGOR, password: "teacher123" }), "invalidCredentials", 401);
    assert.equal((await mock.signIn(IGOR, PASSWORD)).id, "usr_igor");
  });

  it("checks the password before the teacher and answers 404 teacherNotFound for anything that is not a teacher", async () => {
    const mock = await developer();
    const api = mock.api.accounts;
    for (const password of ["Abc1234", `a1${"x".repeat(255)}`, "abcdefgh", "12345678", "1q2w3e4r", ""]) {
      for (const id of ["usr_igor", "nope"]) {
        const error = await rejects(api.resetTeacherPassword(id, password), "invalidData", 400);
        assert.equal(error.message, ru.students.accounts.notices.teacherPasswordInvalid);
      }
    }
    assert.equal(mock.api.controls.listLimiters().some((bucket) => bucket.scope === "reset-teacher-password"), false);

    for (const id of ["nope", "usr_ilya", "usr_dev", "", "  "]) {
      const error = await rejects(api.resetTeacherPassword(id, PASSWORD), "teacherNotFound", 404);
      assert.equal(error.message, ru.students.accounts.notices.teacherPasswordMissing, id);
    }
    assert.equal(mock.store.users.get("usr_ilya")!.password, "student123");
    assert.equal(mock.store.users.get("usr_igor")!.password, "teacher123");

    await api.resetTeacherPassword("usr_igor", `a1${"x".repeat(254)}`);
    assert.equal(mock.store.users.get("usr_igor")!.password.length, 256);
  });

  it("refuses a password made from the teacher's own name or login, once it is known whose it is (95d8a4b)", async () => {
    const mock = await developer();
    const api = mock.api.accounts;
    const before = mock.store.users.get("usr_igor")!.password;
    // «Игорь Соколов», teacher2@example.com.
    for (const password of ["Sokolov-472", "соколов2026", "teacher2@example.com1"]) {
      const error = await rejects(api.resetTeacherPassword("usr_igor", password), "invalidData", 400);
      assert.equal(error.message, ru.students.accounts.notices.teacherPasswordInvalid, password);
    }
    assert.equal(mock.store.users.get("usr_igor")!.password, before);
    // For another teacher the same password is not his name.
    await api.resetTeacherPassword("usr_olga", "Sokolov-472");
    assert.equal(mock.store.users.get("usr_olga")!.password, "Sokolov-472");
  });

  it("allows 20 valid requests per 10 minutes", async () => {
    const mock = await developer();
    const api = mock.api.accounts;
    // An empty id is refused before the limiter; an unknown one after it.
    await rejects(api.resetTeacherPassword("", PASSWORD), "teacherNotFound", 404);
    for (let index = 0; index < 20; index += 1) await rejects(api.resetTeacherPassword("nope", PASSWORD), "teacherNotFound", 404);

    const error = await rejects(api.resetTeacherPassword("usr_igor", PASSWORD), "rateLimited", 429);
    assert.deepEqual([error.message, error.retryAfterSeconds], [ru.students.accounts.notices.teacherPasswordRateLimited, 600]);
    assert.equal(mock.store.users.get("usr_igor")!.password, "teacher123");
    // The student-reset bucket is a separate one.
    await mock.api.teacherStudents.resetStudentPassword("usr_ilya", PASSWORD);

    mock.clock.advance(10 * MINUTE_MS);
    await api.resetTeacherPassword("usr_igor", PASSWORD);
    assert.equal(mock.store.users.get("usr_igor")!.password, PASSWORD);
  });
});

describe("accounts.deleteTeacher", () => {
  it("deletes a teacher without lessons straight away", async () => {
    const mock = await developer();
    const realtime = await listen(mock);
    mock.ctx.auth.createSession("usr_olga");
    const audits = mock.store.auditLogs.size;

    assert.deepEqual(await mock.api.accounts.deleteTeacher("usr_olga"), { releasedLessons: 0 });
    assert.equal(mock.store.users.has("usr_olga"), false);
    assert.equal(mock.store.sessions.by("userId", "usr_olga").length, 0);

    assert.equal(mock.store.auditLogs.size, audits + 1);
    const audit = mock.store.auditLogs.all().at(-1)!;
    assert.deepEqual([audit.action, audit.actorId, audit.targetId, audit.targetLabel], ["teacher.delete", "usr_dev", "usr_olga", "Ольга Новикова"]);
    assert.deepEqual((audit.meta as { releasedLessons: number }).releasedLessons, 0);
    assert.deepEqual((audit.meta as { i18n: { key: string } }).i18n.key, "teacher.deleted_lessons_kept");
    await settle();
    assert.deepEqual(realtime.kinds().filter((kind) => kind === "students-changed" || kind === "schedule-changed").sort(), ["schedule-changed", "students-changed"]);

    assert.deepEqual((await mock.api.accounts.listAccounts({ role: "teachers" })).rows.map((teacher) => teacher.id), ["usr_anna", "usr_igor", "usr_svetlana"]);
    await rejects(mock.api.shell.login({ login: OLGA, password: "teacher123" }), "invalidCredentials", 401);
    // Deleting it again: the teacher is gone.
    assert.equal((await rejects(mock.api.accounts.deleteTeacher("usr_olga"), "teacherNotFound", 404)).message, ru.students.accounts.notices.teacherMissing);
  });

  it("answers 404 teacherNotFound for anything that is not a teacher", async () => {
    const mock = await developer();
    const before = snapshot(mock);
    for (const id of ["nope", "usr_ilya", "usr_dev", "", "  "]) {
      const error = await rejects(mock.api.accounts.deleteTeacher(id), "teacherNotFound", 404);
      assert.equal(error.message, ru.students.accounts.notices.teacherMissing, id);
    }
    assert.deepEqual(snapshot(mock), before);
  });

  it("passes co-led lessons to the earliest co-leader, releases the rest and keeps every student and their history", async () => {
    const mock = await developer();
    const { store } = mock;
    mock.ctx.auth.createSession("usr_anna");
    const own = store.lessons.by("teacherId", "usr_anna").map((lesson) => lesson.id);
    const coLed = own.filter((id) => store.coTeachers.by("lessonId", id).some((row) => row.teacherId !== "usr_anna"));
    const calls = store.parentCalls.by("teacherId", "usr_anna").map((call) => call.id);
    const issued = store.homeworks.by("issuedById", "usr_anna").map((homework) => homework.id);
    const students = store.users.by("role", "STUDENT").length;
    const participants = store.participants.size;
    const submissions = store.submissions.size;
    assert.ok(own.length > 20 && coLed.length > 0 && calls.length > 0 && issued.length > 0);
    store.files.update("file_linear_theory", { uploadedById: "usr_anna" });

    const result = await mock.api.accounts.deleteTeacher("usr_anna");
    assert.deepEqual(result, { releasedLessons: own.length - coLed.length });

    assert.equal(store.users.has("usr_anna"), false);
    assert.equal(store.sessions.by("userId", "usr_anna").length, 0);
    // Nobody inherits students: they stay, as do their lessons, attendance and hand-ins.
    assert.equal(store.users.by("role", "STUDENT").length, students);
    assert.equal(store.participants.size, participants);
    assert.equal(store.submissions.size, submissions);
    for (const id of own) {
      const lesson = store.lessons.get(id)!;
      if (coLed.includes(id)) assert.equal(lesson.teacherId, "usr_igor", id);
      else assert.equal(lesson.teacherId, null, id);
    }
    // The heir is primary now, not a co-leader of the same lesson.
    assert.ok(coLed.every((id) => !store.coTeachers.by("lessonId", id).some((row) => row.teacherId === "usr_igor")));
    assert.equal(store.favorites.by("teacherId", "usr_anna").length, 0);
    // Calls and issued homework keep their rows without the teacher; files pass to the developer.
    assert.ok(calls.every((id) => store.parentCalls.get(id)!.teacherId === null));
    assert.ok(issued.every((id) => store.homeworks.get(id)!.issuedById === null));
    assert.equal(store.files.get("file_linear_theory")!.uploadedById, "usr_dev");

    const audit = store.auditLogs.all().at(-1)!;
    assert.equal(audit.action, "teacher.delete");
    assert.deepEqual((audit.meta as { releasedLessons: number }).releasedLessons, result.releasedLessons);
    assert.ok(audit.summary!.includes("Анна Петрова"));

    const teachers = teacherRows(await mock.api.accounts.listAccounts({ role: "teachers" }));
    assert.deepEqual(teachers.map((teacher) => [teacher.id, teacher.lessonCount]), [["usr_igor", store.lessons.by("teacherId", "usr_igor").length], ["usr_olga", 0], ["usr_svetlana", 0]]);
    assert.equal(store.lessons.by("teacherId", "usr_igor").length, 15 + coLed.length);
  });
});
