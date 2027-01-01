/**
 * `DeveloperAccountsApi` on the mock store — the developer's accounts screen: one list with the tabs «Ученики /
 * Учителя», account creation, teacher password reset, teacher deletion (lessons stay; nobody inherits students)
 * (docs/spec/04-teacher-students.md S9 as changed by 91-sync-developer C1 – C3; 00 §2.9).
 *
 * Every method is DEVELOPER-only (`403 developerRightsRequired` otherwise). Deleting a student and resetting
 * a student's password on that screen are `teacherStudents.deleteStudent` / `.resetStudentPassword`.
 */
import type { DeveloperAccountsApi } from "@/api/client";
import type { AccountListPage, AccountListQuery, AccountStudentRow, AccountTeacherRow } from "@/api/types";
import { validateDeveloperAccountInput } from "@/domain/account-validation";
import { DAY_MS } from "@/domain/moscow-time";
import { MAX_PASSWORD_LENGTH, validatePasswordStrength } from "@/domain/password-policy";
import {
  compareStudentListRows,
  matchesStudentListFilters,
  matchesUserSearch,
  nextStudentListShow,
  parseAccountListFilters,
  parseAccountListRole,
  parseStudentListParams,
  resolveStudentListScope,
} from "@/domain/student-list";
import { lessonLedByTeacher, matchesTeacherLessonsFilter } from "@/domain/teacher-focus";

import type { MockContext } from "../context";
import { forgetLoginAttempts } from "../rules/login-limits";
import type { MockUser } from "../store/schema";

/** «занятие {date}»: the nearest led / co-led lesson within the next 60 days (`directory.nextLesson`). */
export const NEXT_LESSON_DAYS = 60;

/** The query as the address would carry it: every value a string, an absent one undefined. */
function rawParams(query: AccountListQuery | undefined): Record<string, string | undefined> {
  const text = (value: unknown) => (value === undefined || value === null ? undefined : String(value));
  return {
    role: text(query?.role),
    scope: text(query?.scope),
    q: text(query?.q),
    activity: text(query?.activity),
    hw: text(query?.hw),
    lessons: text(query?.lessons),
    sort: text(query?.sort),
    show: text(query?.show),
  };
}

export function createDeveloperAccounts(ctx: MockContext): DeveloperAccountsApi {
  const { store, errors, auth, q, limits } = ctx;

  return {
    async listAccounts(query) {
      const developer = auth.requireDeveloper();
      const now = ctx.now();
      const params = rawParams(query);
      // The site's page: `parseAccountListRole` → `parseStudentListParams` (q ≤ 80, show 30..300) →
      // `parseAccountListFilters` (the other tab's parameters are ignored).
      const role = parseAccountListRole(params);
      const { query: text, show, scope: requestedScope } = parseStudentListParams(params);
      const filters = parseAccountListFilters(params, role);
      const students = store.users.by("role", "STUDENT");
      const teachers = store.users.by("role", "TEACHER");
      // The developer's own stars (the favorites table is keyed by the viewer; a developer row is allowed).
      const favorites = q.favoriteIds(developer.id);
      const favoritesCount = students.filter((student) => favorites.has(student.id)).length;
      const counts = { students: students.length, teachers: teachers.length, favorites: favoritesCount };
      const searched = (users: MockUser[]) => users.filter((user) => matchesUserSearch(user, text));
      const page = <Row,>(users: MockUser[], toRow: (user: MockUser) => Row) => {
        const ordered = users.sort((a, b) => compareStudentListRows(filters.sort, a, b));
        return { found: ordered.length, nextShow: nextStudentListShow(show, ordered.length), rows: ordered.slice(0, show).map(toRow) };
      };

      if (role === "students") {
        // A search covers every student; no explicit scope → the favorites while there are any.
        const scope = resolveStudentListScope({ scope: requestedScope, query: text, show }, favoritesCount);
        const inScope = scope === "favorites" ? students.filter((student) => favorites.has(student.id)) : students;
        // `loadStudentRowFacts`: the latest progress event and the nearest deadline ≥ now of an OPEN homework.
        const facts = new Map(inScope.map((student) => [student.id, q.filterFacts(student.id)]));
        const matching = searched(inScope).filter((student) => matchesStudentListFilters(facts.get(student.id)!, filters, now));
        const result = page(matching, (student): AccountStudentRow => {
          const fact = facts.get(student.id)!;
          return {
            id: student.id,
            name: student.name,
            email: student.email,
            favorite: favorites.has(student.id),
            homeworkDueAt: fact.openHomeworkDueAt,
            nextLessonAt: q.nextLessonAt(student.id, now),
            redCount: q.redCount(student.id),
            lastActiveAt: fact.lastActiveAt,
            isNamesake: q.namesakeLogin(student.id) !== null,
          };
        });
        const response: AccountListPage = { query: text, filters, scope, counts, show, role, consents: ctx.consent.countsFor(developer), ...result };
        return response;
      }

      // Teachers: lessons (kind LESSON, any leader) with their co-leaders, read once.
      const lessons = store.lessons.all().map((lesson) => ({ ...lesson, coTeacherIds: q.coTeacherIds(lesson.id) }));
      const horizon = now + NEXT_LESSON_DAYS * DAY_MS;
      const nextLessonAt = (teacherId: string): string | null => {
        let next: string | null = null;
        for (const lesson of lessons) {
          if (lesson.kind !== "LESSON" || lesson.finishedAt !== null || lesson.startsAt === null) continue;
          const start = new Date(lesson.startsAt).getTime();
          if (start < now || start > horizon || !lessonLedByTeacher(lesson, lesson.coTeacherIds, teacherId)) continue;
          if (next === null || lesson.startsAt < next) next = lesson.startsAt;
        }
        return next;
      };
      const matching = searched(teachers).filter((teacher) => matchesTeacherLessonsFilter(filters.lessons, teacher.id, lessons, now));
      const result = page(matching, (teacher): AccountTeacherRow => ({
        id: teacher.id,
        name: teacher.name,
        email: teacher.email,
        // `_count.lessonsTaught`: every Lesson row with this primary teacher — lessons and homework drafts.
        lessonCount: store.lessons.by("teacherId", teacher.id).length,
        // `Test*` tables exist only in the schema on the site.
        testCount: 0,
        nextLessonAt: nextLessonAt(teacher.id),
        callsEnabled: ctx.lessonCalls.isOnFor([teacher.id]),
      }));
      const response: AccountListPage = { query: text, filters, scope: "all", counts, show, role, consents: null, ...result };
      return response;
    },

    async createAccount(input) {
      const developer = auth.requireDeveloper();

      const parsed = validateDeveloperAccountInput({
        role: String(input?.role ?? ""),
        name: String(input?.name ?? ""),
        login: String(input?.login ?? ""),
        password: String(input?.password ?? ""),
      });
      if (!parsed.ok) throw errors.invalidData((dict) => dict.students.actions.createAccount.invalid);

      limits.enforce("create-account", { message: (dict) => dict.students.actions.createAccount.rateLimited });

      // The login is unique across every role.
      if (store.users.findUnique("email", parsed.login)) {
        return errors.fail({ status: 409, code: "exists", message: (dict) => dict.students.actions.createAccount.exists });
      }

      const now = ctx.nowIso();
      const account = store.transaction(() => {
        const created = store.users.insert({
          id: store.nextId("usr"),
          name: parsed.name,
          email: parsed.login,
          role: parsed.role,
          createdAt: now,
          updatedAt: now,
          password: parsed.password,
        });
        // A student created by the developer lands in his favorites (93-sync-developer §3.3.4).
        if (parsed.role === "STUDENT") {
          store.favorites.insert({ id: `${developer.id}|${created.id}`, teacherId: developer.id, studentId: created.id, createdAt: now });
          ctx.consent.newLink(created.id);
        }
        return created;
      });

      ctx.audit.write({
        category: "DATA",
        action: "account.create",
        actor: developer,
        targetType: "User",
        targetLabel: account.name,
        text: { key: "account.created", params: { name: account.name, role: parsed.role } },
        meta: { accountLogin: account.email, accountRole: parsed.role },
      });
      ctx.emit({ kind: "students-changed" });

      const parentLink = parsed.role === "STUDENT" ? ctx.consent.parentLink(account.id) : null;
      return { account: { id: account.id, name: account.name, email: account.email, role: parsed.role, parentLink } };
    },

    async resetTeacherPassword(teacherId, password) {
      const developer = auth.requireDeveloper();
      const missing = () => errors.notFound("teacherNotFound", (dict) => dict.students.accounts.notices.teacherPasswordMissing);

      const id = ctx.validate.id(teacherId);
      if (id === null) throw missing();

      const next = typeof password === "string" ? password : "";
      const invalid = () => errors.invalidData((dict) => dict.students.accounts.notices.teacherPasswordInvalid);
      if (next.length > MAX_PASSWORD_LENGTH || validatePasswordStrength(next) !== null) throw invalid();

      // Consumed by every valid request, before the teacher is looked up.
      limits.enforce("reset-teacher-password", { message: (dict) => dict.students.accounts.notices.teacherPasswordRateLimited });

      const teacher = q.teacher(id);
      if (!teacher) throw missing();
      // Whose password it is, is known only now: one made of the teacher's own name or login is the first to be guessed.
      if (validatePasswordStrength(next, { name: teacher.name, login: teacher.email }) !== null) throw invalid();

      store.transaction(() => {
        store.users.update(teacher.id, { password: next, updatedAt: ctx.nowIso() });
        // Every session of the TEACHER ends; students and their work are untouched.
        ctx.cascade.deleteUserSessions(teacher.id);
      });
      // Signed out everywhere — and out of a running call.
      ctx.lessonCalls.removeUser(teacher.id);
      forgetLoginAttempts(limits, teacher.email);

      ctx.audit.write({
        category: "DATA",
        action: "teacher.password_reset",
        actor: developer,
        targetType: "User",
        targetId: teacher.id,
        targetLabel: teacher.name,
        text: { key: "teacher.password_reset" },
      });
    },

    async deleteTeacher(teacherId) {
      const developer = auth.requireDeveloper();

      const teacher = q.teacher(ctx.validate.id(teacherId));
      if (!teacher) throw errors.notFound("teacherNotFound", (dict) => dict.students.accounts.notices.teacherMissing);

      // Lessons pass to the earliest co-leader or stay without a leader; uploads pass to the developer.
      const releasedLessons = store.transaction(() => ctx.cascade.deleteTeacher(teacher.id, developer.id));
      ctx.lessonCalls.removeUser(teacher.id);

      ctx.audit.write({
        category: "DATA",
        action: "teacher.delete",
        actor: developer,
        targetType: "User",
        targetId: teacher.id,
        targetLabel: teacher.name,
        text: { key: "teacher.deleted_lessons_kept", params: { name: teacher.name, count: releasedLessons } },
        meta: { releasedLessons },
      });
      ctx.emit({ kind: "students-changed" });
      ctx.announceScheduleChange();

      return { releasedLessons };
    },
  };
}
