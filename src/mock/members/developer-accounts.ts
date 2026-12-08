/**
 * `DeveloperAccountsApi` on the mock store — the developer's accounts screen: one list with the tabs «Ученики /
 * Учителя», account creation, teacher password reset, teacher deletion (lessons stay; nobody inherits students)
 * (docs/spec/04-teacher-students.md S9 as changed by 91-sync-developer C1 – C3; 00 §2.9).
 *
 * Every method is DEVELOPER-only (`403 developerRightsRequired` otherwise). Deleting a student and resetting
 * a student's password on that screen are `teacherStudents.deleteStudent` / `.resetStudentPassword`.
 */
import type { DeveloperAccountsApi } from "@/api/client";
import { validateDeveloperAccountInput } from "@/domain/account-validation";
import { MAX_PASSWORD_LENGTH, validatePasswordStrength } from "@/domain/password-policy";

import type { MockContext } from "../context";

export function createDeveloperAccounts(ctx: MockContext): DeveloperAccountsApi {
  const { store, errors, auth, q, limits } = ctx;

  return {
    async listAccounts() {
      auth.requireDeveloper();
      // SYNC-TODO(developer): tabs by role, search inside the tab, filters (activity / hw / lessons), sort,
      // `show` portions, counts (91-sync-developer C1; `parseAccountList*`, `matchesTeacherLessonsFilter`).
      throw errors.notImplemented("accounts.listAccounts");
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
      const account = store.users.insert({
        id: store.nextId("usr"),
        name: parsed.name,
        email: parsed.login,
        role: parsed.role,
        createdAt: now,
        updatedAt: now,
        password: parsed.password,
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

      return { account: { id: account.id, name: account.name, email: account.email, role: parsed.role } };
    },

    async resetTeacherPassword(teacherId, password) {
      const developer = auth.requireDeveloper();
      const missing = () => errors.notFound("teacherNotFound", (dict) => dict.students.accounts.notices.teacherPasswordMissing);

      const id = ctx.validate.id(teacherId);
      if (id === null) throw missing();

      const next = typeof password === "string" ? password : "";
      if (next.length > MAX_PASSWORD_LENGTH || validatePasswordStrength(next) !== null) {
        throw errors.invalidData((dict) => dict.students.accounts.notices.teacherPasswordInvalid);
      }

      // Consumed by every valid request, before the teacher is looked up.
      limits.enforce("reset-teacher-password", { message: (dict) => dict.students.accounts.notices.teacherPasswordRateLimited });

      const teacher = q.teacher(id);
      if (!teacher) throw missing();

      store.transaction(() => {
        store.users.update(teacher.id, { password: next, updatedAt: ctx.nowIso() });
        // Every session of the TEACHER ends; students and their work are untouched.
        ctx.cascade.deleteUserSessions(teacher.id);
      });

      ctx.audit.write({
        category: "DATA",
        action: "teacher.password_reset",
        actor: developer,
        targetType: "User",
        targetId: teacher.id,
        text: { key: "teacher.password_reset" },
      });
    },

    async deleteTeacher(teacherId) {
      const developer = auth.requireDeveloper();

      const teacher = q.teacher(ctx.validate.id(teacherId));
      if (!teacher) throw errors.notFound("teacherNotFound", (dict) => dict.students.accounts.notices.teacherMissing);

      // Lessons pass to the earliest co-leader or stay without a leader; uploads pass to the developer.
      const releasedLessons = store.transaction(() => ctx.cascade.deleteTeacher(teacher.id, developer.id));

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
