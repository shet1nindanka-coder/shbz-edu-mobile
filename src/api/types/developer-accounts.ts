/**
 * Developer accounts screen (owner spec 04 S9 as changed by 91-sync-developer.md C1–C3, §3.1; 92-sync-contract.md).
 * One list per tab (students / teachers) with search, filters and portions (`show`), like the site's
 * `/developer/accounts`. Students are shared: there is no owner teacher and nothing is transferred on delete.
 *
 * Student deletion and student password reset call `teacherStudents.deleteStudent` (D only) /
 * `teacherStudents.resetStudentPassword` (T · D).
 */
import type { IsoDateTime } from "./primitives";

export type AccountListRole = "students" | "teachers";

/** Query of `GET /developer/accounts`; omitted = default. Parameters of the other tab are ignored. */
export type AccountListQuery = {
  /** Default "students". */
  role?: AccountListRole;
  /** ≤ 80 after normalisation; searches inside the tab (name with ё → е, or login; keyboard layouts too). */
  q?: string;
  /** Students only. */
  activity?: "active" | "inactive";
  /** Students only. */
  hw?: "has" | "none";
  /** Teachers only: leads / co-leads a LESSON now … +7 days. */
  lessons?: "has" | "none";
  /** Default "name". */
  sort?: "name" | "new";
  /** Clamped to 30..300, default 30. */
  show?: number;
};

/** Normalised echo of the filters (the other tab's are null). */
export type AccountListFilters = {
  activity: "active" | "inactive" | null;
  homework: "has" | "none" | null;
  lessons: "has" | "none" | null;
  sort: "name" | "new";
};

export type AccountStudentRow = {
  id: string;
  name: string;
  /** The login. */
  email: string;
  /** Nearest homework deadline ≥ now. */
  homeworkDueAt: IsoDateTime | null;
  /** Last `ProgressStatusEvent`. */
  lastActiveAt: IsoDateTime | null;
};

export type AccountTeacherRow = {
  id: string;
  name: string;
  email: string;
  /** `Lesson` rows with `teacherId` = this teacher (lessons and homework drafts; co-led not counted). */
  lessonCount: number;
  /** Always 0 in the mock (`Test*` tables are schema-only on the site). */
  testCount: number;
  /** Nearest led / co-led LESSON (not finished) with `startsAt` in [now, now + 60 days]. */
  nextLessonAt: IsoDateTime | null;
};

/** `GET /developer/accounts?role&q&activity&hw&lessons&sort&show`. */
export type AccountListPage =
  | AccountListPageBase & { role: "students"; rows: AccountStudentRow[] }
  | AccountListPageBase & { role: "teachers"; rows: AccountTeacherRow[] };

type AccountListPageBase = {
  /** Normalised query ("" = none). */
  query: string;
  filters: AccountListFilters;
  /** Totals of each role, independent of the search. */
  counts: { students: number; teachers: number };
  /** Rows matching search + filters (before slicing). */
  found: number;
  show: number;
  nextShow: number | null;
};

/** `POST /developer/accounts`. A developer account is never created from the app. */
export type AccountCreateInput = { role: "STUDENT" | "TEACHER"; name: string; login: string; password: string };

/** The new account is nobody's favorite. */
export type CreatedAccount = { id: string; name: string; email: string; role: "STUDENT" | "TEACHER" };
