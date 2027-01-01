/**
 * Mock member `consent` — consent to the AI (docs/spec/100-sync-contract.md §7.1): the pupil's own answer, and the teacher's side of all three.
 * Session, limit, shape and codes here; the answers, the parent's link, erasing and the events are `ctx.consent` (`rules/consent.ts`).
 *
 * No journal rows and no notifications: the record of an answer is its own journal. The parent's link never leaves `parentLink`.
 */
import type { ConsentApi } from "@/api/client";
import type { StudentConsentRow, StudentListScope } from "@/api/types";
import { sortConsentRows, type ConsentOrder } from "@/domain/consent";
import { matchesUserSearch, nextStudentListShow, parseStudentListParams } from "@/domain/student-list";

import type { MockContext } from "../context";
import { retryAfterSeconds } from "../rules/rate-limit";
import type { MockUser } from "../store/schema";

/** `CONSENT_VERSION` of some build of the app: a day. */
const VERSION = /^\d{4}-\d{2}-\d{2}$/;

const later = (left: string | null, right: string | null): Date | null => {
  const latest = [left, right].filter((iso) => iso !== null).sort().at(-1);
  return latest === undefined ? null : new Date(latest);
};

/** What the order of the list reads of a row. */
const orderOf = ({ name, parent, answers, link }: StudentConsentRow): ConsentOrder => ({
  name,
  parent,
  writtenAt: link && later(link.sentAt, link.remindedAt),
  answeredAt: later(answers.find((answer) => answer.givenBy === "parent")?.createdAt ?? null, null),
});

export function createConsentMember(ctx: MockContext): ConsentApi {
  const { auth, consent, errors, limits, q } = ctx;

  const studentOf = (user: MockUser, studentId: unknown): MockUser => ctx.guard.student(user, ctx.validate.id(studentId) ?? "");

  /** `500 saveFailed` with the text of the action («Не удалось сохранить…»): the student went meanwhile. */
  const notSaved = (text: "failed" | "markFailed") =>
    errors.make({ status: 500, code: "saveFailed", message: (dict) => dict.consent.teacher[text] });

  return {
    async getAiConsent() {
      return consent.ofStudent(auth.requireStudent().id);
    },

    async setAiConsent(input) {
      const user = auth.requireStudent();
      const allow = input?.allow;
      const version = input?.version;
      if (typeof allow !== "boolean" || typeof version !== "string" || !VERSION.test(version)) throw errors.invalidData();
      // Every answer counts, but only «Разрешаю» is refused: a refusal has to be taken always (152-ФЗ).
      const daily = limits.check("consent:answer-daily", user.id);
      if (!daily.allowed && allow) throw errors.rateLimited(retryAfterSeconds(daily), (dict) => dict.apiStudent.aiConsent.tooOften);

      const result = consent.record({ studentId: user.id, givenBy: "student", signerName: user.name, aiAllowed: allow, version });
      if (result === "blocked") throw errors.make({ status: 409, code: "aiConsentBlocked", message: (dict) => dict.apiStudent.aiConsent.blocked });
      if (result === "missing") throw errors.make({ status: 500, code: "saveFailed", message: (dict) => dict.apiStudent.aiConsent.failed });
      return consent.ofStudent(user.id);
    },

    async listStudentConsents(query) {
      const user = auth.requireStaff();
      const params = parseStudentListParams({
        q: typeof query?.q === "string" ? query.q : undefined,
        show: query?.show === undefined ? undefined : String(query.show),
      });
      const all = q.allStudents();
      // As in «Звонки»: the viewer's favourites and the pupils of his lessons of the week, for both staff roles; without any — everybody.
      const focus = q.callsFocusIds(user);
      const requested: StudentListScope | null = query?.scope === "favorites" || query?.scope === "all" ? query.scope : null;
      const scope: StudentListScope = params.query ? "all" : (requested ?? (focus.size > 0 ? "favorites" : "all"));
      const inScope = all
        .filter((student) => scope === "all" || focus.has(student.id))
        .map((student) => ({ student, row: consent.row(student) }));
      const selection = inScope
        .filter(({ row }) => query?.ai !== "off" || row.ai === "off")
        .filter(({ student }) => matchesUserSearch(student, params.query))
        .map(({ row }) => ({ ...orderOf(row), row }));
      return {
        scope,
        counts: { favorites: focus.size, all: all.length, aiOff: inScope.filter(({ row }) => row.ai === "off").length },
        query: params.query,
        total: selection.length,
        answered: selection.filter((entry) => entry.parent === "answered").length,
        students: sortConsentRows(selection)
          .slice(0, params.show)
          .map(({ row }) => row),
        nextShow: nextStudentListShow(params.show, selection.length),
      };
    },

    async getStudentConsent(studentId) {
      const user = auth.requireStaff();
      return consent.view(studentOf(user, studentId));
    },

    async markConsentLinkSent(studentId, kind) {
      const user = auth.requireStaff();
      const student = studentOf(user, studentId);
      if (!consent.markSent(student.id, kind === "reminder" ? "reminder" : "link", user.name)) throw notSaved("markFailed");
      return consent.view(student);
    },

    async turnStudentAiOff(studentId, reason) {
      const user = auth.requireStaff();
      const student = studentOf(user, studentId);
      if (reason !== "parent-asked" && reason !== "under-age") throw errors.invalidData();
      const result = consent.record({ studentId: student.id, givenBy: "school", signerName: user.name, aiAllowed: false, reason });
      if (result !== "saved") throw notSaved("failed");
      return consent.view(student);
    },

    async cancelConsentAnswer(studentId, answerId) {
      const user = auth.requireStaff();
      const student = studentOf(user, studentId);
      if (!consent.cancel(student.id, ctx.validate.id(answerId) ?? "", user.name)) {
        throw errors.make({ status: 409, code: "consentChanged", message: (dict) => dict.consent.teacher.changedMeanwhile });
      }
      return consent.view(student);
    },
  };
}
