// Definitions that exist twice on purpose must not drift apart: enum unions and shapes (compile time),
// enum value lists, numeric limits and the keys of the bundled mock files (run time). The shape of the
// `ApiClient` contract itself (members, method count, the rate-limit table's method names) is pinned here too.
//
// `src/domain` is ported 1:1 from the site and must not import `src/api` (and the theme must not import
// either), so the Prisma enums and a few shapes exist in two places. The compiler checks here that every
// pair is the SAME type — `npm run typecheck` fails the moment one side gains, loses or renames a member —
// and the runtime half checks the value lists the two layers iterate over.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { API_MEMBERS, API_METHOD_COUNT, API_METHODS } from "../src/api/client";
import type * as Api from "../src/api/types";
import {
  ASSIGNMENT_REASONS,
  ATTENDANCE_STATUSES,
  AUDIT_CATEGORIES,
  HOMEWORK_NUMBER_STATUSES,
  LESSON_ITEM_RESULTS,
  LESSON_KINDS,
  LESSON_STATUSES,
  PARENT_CALL_OUTCOMES,
  SOLUTION_CHECK_STATUSES,
  SOLUTION_VERDICTS,
  ERROR_KINDS,
  JOURNAL_SECTIONS,
  LIMITS,
  META_LIMITS,
  NOT_FOUND_ERROR_CODES,
  NOTIFICATION_TYPES,
  RATE_LIMITS,
  SERVER_TIME_ZONE,
  STATS_PRESETS,
  SUBJECTS,
  TEACHER_SORTS,
  USER_ROLES,
} from "../src/api/types";
import { MIN_PASSWORD_LENGTH } from "../src/domain/account-validation";
import { allowedUploadExtensions, allowedUploadMimeTypes } from "../src/domain/files";
import {
  DEFAULT_DAILY_MINUTES,
  MAX_DAILY_MINUTES,
  MAX_HOMEWORK_DAYS,
  MIN_DAILY_MINUTES,
  MIN_HOMEWORK_DAYS,
} from "../src/domain/homework-plan";
import { MAX_HOMEWORK_NUMBERS } from "../src/domain/homework-repeat";
import { LESSON_SUBMISSION_MAX_PHOTOS } from "../src/domain/lesson-live";
import {
  MAX_DURATION_MINUTES,
  MAX_GROUP_SIZE,
  MAX_PLAN_ITEMS,
  MAX_SPEED,
  MAX_TEACHER_NOTE_LENGTH,
  MAX_TITLE_LENGTH,
  MIN_DURATION_MINUTES,
  MIN_SPEED,
} from "../src/domain/lesson-plan";
import { SCHOOL_TIME_ZONE } from "../src/domain/moscow-time";
import { NUMBER_SUGGEST_LIMIT, parseNumberQuery } from "../src/domain/number-suggest";
import { MAX_NUMBERS_PER_INPUT } from "../src/domain/numbers";
import { PARENT_CALL_DUE_DAYS, PARENT_CALL_HISTORY_LIMIT, PARENT_CALL_OVERDUE_DAYS } from "../src/domain/parent-call-state";
import { MAX_PASSWORD_LENGTH } from "../src/domain/password-policy";
import { STALE_PLAN_MS } from "../src/domain/plan-state";
import { STREAK_WINDOW_DAYS } from "../src/domain/student-streak";
import { WHITEBOARD_MAX_PAGES_PER_STUDENT } from "../src/domain/whiteboard";
import { JOURNAL_SECTIONS as DOMAIN_JOURNAL_SECTIONS } from "../src/domain/journal-query";
import { TEACHER_SORTS as DOMAIN_TEACHER_SORTS } from "../src/domain/platform-statistics";
import { STATS_PRESETS as DOMAIN_STATS_PRESETS } from "../src/domain/stats-period";
import { NOTIFICATION_TYPES as DOMAIN_NOTIFICATION_TYPES } from "../src/domain/notification-text";
import { MAX_COMPLETED_CHECKS_PER_STUDENT } from "../src/domain/solution-check-history";
import { SESSION_TTL_DAYS } from "../src/domain/session-lifetime";
import { ERROR_KINDS as DOMAIN_ERROR_KINDS } from "../src/domain/solution-check-parse";
import { PULSE_EXPANDED_LIMIT } from "../src/domain/teacher-pulse";
import { MAX_LOGIN_LENGTH, MAX_USER_NAME_LENGTH } from "../src/domain/text";
import { MAX_ORIGINAL_FILE_NAME_LENGTH, MAX_UPLOAD_SIZE_BYTES } from "../src/domain/upload-validation";
import type * as DomainAttendance from "../src/domain/attendance";
import type * as DomainAvailabilitySources from "../src/domain/availability-sources";
import type * as DomainRefresh from "../src/domain/dashboard-refresh";
import type * as DomainPanelTabs from "../src/domain/developer-panel-tabs";
import * as DomainEnums from "../src/domain/enums";
import type * as DomainJournalQuery from "../src/domain/journal-query";
import type * as DomainLessonBoardNotes from "../src/domain/lesson-board-notes";
import type * as DomainLessonStatus from "../src/domain/lesson-status";
import type * as DomainNotificationText from "../src/domain/notification-text";
import type * as DomainNumberSuggest from "../src/domain/number-suggest";
import type * as DomainParentCalls from "../src/domain/parent-call-state";
import type * as DomainPasswordPolicy from "../src/domain/password-policy";
import type * as DomainPlanError from "../src/domain/plan-error";
import type * as DomainPlatformStatistics from "../src/domain/platform-statistics";
import type * as DomainProgressPolicy from "../src/domain/progress-policy";
import type * as DomainTimeline from "../src/domain/progress-timeline";
import type * as DomainReportPeriod from "../src/domain/report-period";
import type * as DomainServerHealth from "../src/domain/server-health";
import type * as DomainCheckParse from "../src/domain/solution-check-parse";
import type * as DomainStatsPeriod from "../src/domain/stats-period";
import type * as DomainStatuses from "../src/domain/statuses";
import type * as DomainStreak from "../src/domain/student-streak";
import type * as DomainStreakColors from "../src/domain/student-streak-colors";
import type * as DomainTopicConditions from "../src/domain/topic-conditions";
import type * as DomainTopicImport from "../src/domain/topic-import";
import type * as DomainTopicNumbers from "../src/domain/topic-numbers-change";
import { MOCK_DOCUMENT_SAMPLES, MOCK_FILE_SAMPLES, MOCK_SAMPLE_SCHEME, mockSampleUrl, parseMockSampleUrl } from "../src/mock/assets";
import type * as MockRateLimit from "../src/mock/rules/rate-limit";
import { MOCK_SAMPLE_MIME } from "../src/services/files/mock-samples";
import type * as ThemeStatus from "../src/theme/status";
import type * as ThemeTheme from "../src/theme/theme";

/** `true` only when A and B are the same type (not merely assignable one way). */
type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
/** Compiles only for `true`: `Assert<Same<A, B>>`. */
type Assert<T extends true> = T;

// ── Prisma enums: `src/api/types/primitives.ts` ↔ `src/domain/enums.ts` ──
export type EnumPairs = [
  Assert<Same<Api.UserRole, DomainEnums.UserRole>>,
  Assert<Same<Api.HomeworkNumberStatus, DomainEnums.HomeworkNumberStatus>>,
  Assert<Same<Api.Subject, DomainEnums.Subject>>,
  Assert<Same<Api.LessonStatus, DomainEnums.LessonStatus>>,
  Assert<Same<Api.AttendanceStatus, DomainEnums.AttendanceStatus>>,
  Assert<Same<Api.LessonKind, DomainEnums.LessonKind>>,
  Assert<Same<Api.AssignmentReason, DomainEnums.AssignmentReason>>,
  Assert<Same<Api.LessonItemResult, DomainEnums.LessonItemResult>>,
  Assert<Same<Api.ParentCallOutcome, DomainEnums.ParentCallOutcome>>,
  Assert<Same<Api.SolutionCheckStatus, DomainEnums.SolutionCheckStatus>>,
  Assert<Same<Api.SolutionVerdict, DomainEnums.SolutionVerdict>>,
  Assert<Same<Api.AuditCategory, DomainEnums.AuditCategory>>,
];

// ── other literal unions the ported helpers declare next to their logic ──
export type UnionPairs = [
  Assert<Same<Api.DerivedLessonStatus, DomainLessonStatus.DerivedLessonStatus>>,
  Assert<Same<Api.DeveloperPanelTab, DomainPanelTabs.DeveloperPanelTab>>,
  Assert<Same<Api.DeveloperPanelPage, DomainPanelTabs.DeveloperPanelPage>>,
  Assert<Same<Api.ErrorKind, DomainCheckParse.ErrorKind>>,
  Assert<Same<Api.ParentCallReminderState, DomainParentCalls.ParentCallReminderState>>,
  Assert<Same<Api.PasswordProblem, DomainPasswordPolicy.PasswordProblem>>,
  Assert<Same<Api.PlanErrorCode, DomainPlanError.PlanErrorCode>>,
  Assert<Same<Api.ProgressDecisionReason, DomainProgressPolicy.ProgressDecisionReason>>,
  Assert<Same<Api.ProgressSource, DomainProgressPolicy.ProgressSource>>,
  Assert<Same<Api.ReportPeriod, DomainReportPeriod.ReportPeriod>>,
  Assert<Same<Api.StudentStreakColorTier, DomainStreakColors.StudentStreakColorTier>>,
  Assert<Same<Api.JournalSection, DomainJournalQuery.JournalSection>>,
  Assert<Same<Api.JournalOutcome, DomainJournalQuery.JournalOutcome>>,
  Assert<Same<Api.LessonNumberMark, DomainLessonBoardNotes.LessonNumberMark>>,
  Assert<Same<Api.StatsPreset, DomainStatsPeriod.StatsPreset>>,
  Assert<Same<Api.TeacherSort, DomainPlatformStatistics.TeacherSort>>,
  // The theme and the mock keep structural copies so they do not depend on the API layer / each other.
  Assert<Same<Api.HomeworkNumberStatus, ThemeStatus.HomeworkNumberStatus>>,
  Assert<Same<Api.LessonItemResult, ThemeStatus.LessonResultValue>>,
  Assert<Same<Api.ThemeMode, ThemeTheme.ThemeMode>>,
  Assert<Same<Api.AiBudgetScope, MockRateLimit.AiBudgetScope>>,
];

// ── the status meta of the domain names a tone; every such tone is a key of the theme's status palette
//    (`statusPalette(colors)[homeworkStatusMeta[status].tone]`). The theme has one more, UI-only key. ──
export type TonePairs = [
  Assert<DomainStatuses.StatusTone extends ThemeStatus.StatusTone ? true : false>,
  Assert<Same<Exclude<ThemeStatus.StatusTone, DomainStatuses.StatusTone>, "idle">>,
];

// ── the names of a lesson (98 R13): one shape in every DTO of a lesson that a screen shows beside a day or in a list. ──
export type LessonNamingPairs = [
  Assert<Api.LessonListItem extends Api.LessonNaming ? true : false>,
  Assert<Api.LessonBoardModel extends Api.LessonNaming ? true : false>,
  Assert<Api.ScheduleLessonDto extends Api.LessonNaming ? true : false>,
  Assert<Api.TeacherStudentLesson extends Api.LessonNaming ? true : false>,
  Assert<Api.ActiveLessonDto extends Api.LessonNaming ? true : false>,
  Assert<Api.UpcomingLessonDto extends Api.LessonNaming ? true : false>,
];

// ── shapes: what a domain helper returns is what the API type promises, and the reverse ──
// Two same-named pairs are different on purpose and are NOT asserted: `GroupMemberRow` and
// `HomeworkPlanParams` of the domain are the server-side forms (`Date` instants, attention flags as text),
// the API ones are their wire forms (`IsoDateTime`, structured `AttentionFlag`); the mock converts.
export type ShapePairs = [
  Assert<Same<Api.AttendanceSummary, DomainAttendance.AttendanceSummary>>,
  Assert<Same<Api.ImportNumber, DomainTopicImport.ImportNumber>>,
  Assert<Same<Api.NotificationParams, DomainNotificationText.NotificationParams>>,
  Assert<Same<Api.NumberSuggestion, DomainNumberSuggest.NumberSuggestion>>,
  Assert<Same<Api.ParentCallReminder, DomainParentCalls.ParentCallReminder>>,
  Assert<Same<Api.RealtimeEvent, DomainRefresh.RealtimeEvent>>,
  Assert<Same<Api.AvailabilitySourceDto, DomainAvailabilitySources.StoredSource>>,
  Assert<Same<Api.ServerHealthValues, DomainServerHealth.ServerHealthValues>>,
  Assert<Same<Api.StatsSelection, DomainStatsPeriod.StatsSelection>>,
  Assert<Same<Api.StatsTrend, DomainStatsPeriod.Trend>>,
  Assert<Same<Api.StudentStreak, DomainStreak.StudentStreak>>,
  Assert<Same<Api.TimelineEntry, DomainTimeline.TimelineEntry>>,
  Assert<Same<Api.TopicConditions["conditions"], DomainTopicConditions.TopicConditions>>,
  Assert<Same<Api.TopicImpactSummary, DomainTopicNumbers.TopicImpactSummary>>,
];

describe("duplicated definitions stay identical", () => {
  // The API layer lists enum values as arrays, the domain as `@prisma/client`-style objects.
  const pairs: [name: string, api: readonly string[], domain: Record<string, string>][] = [
    ["UserRole", USER_ROLES, DomainEnums.UserRole],
    ["HomeworkNumberStatus", HOMEWORK_NUMBER_STATUSES, DomainEnums.HomeworkNumberStatus],
    ["Subject", SUBJECTS, DomainEnums.Subject],
    ["LessonStatus", LESSON_STATUSES, DomainEnums.LessonStatus],
    ["AttendanceStatus", ATTENDANCE_STATUSES, DomainEnums.AttendanceStatus],
    ["LessonKind", LESSON_KINDS, DomainEnums.LessonKind],
    ["AssignmentReason", ASSIGNMENT_REASONS, DomainEnums.AssignmentReason],
    ["LessonItemResult", LESSON_ITEM_RESULTS, DomainEnums.LessonItemResult],
    ["ParentCallOutcome", PARENT_CALL_OUTCOMES, DomainEnums.ParentCallOutcome],
    ["SolutionCheckStatus", SOLUTION_CHECK_STATUSES, DomainEnums.SolutionCheckStatus],
    ["SolutionVerdict", SOLUTION_VERDICTS, DomainEnums.SolutionVerdict],
    ["AuditCategory", AUDIT_CATEGORIES, DomainEnums.AuditCategory],
  ];

  for (const [name, api, domain] of pairs) {
    it(`${name}: the API value list equals the domain enum object, in schema order`, () => {
      assert.deepEqual(Object.values(domain), [...api]);
      // A Prisma-style enum object maps every key to itself.
      for (const [key, value] of Object.entries(domain)) assert.equal(key, value);
    });
  }

  it("covers every enum the domain declares", () => {
    const declared = Object.keys(DomainEnums).sort();
    assert.deepEqual(declared, pairs.map(([name]) => name).sort());
  });
});

// The API layer's limit table (client-side validation, `GET /meta`) and the constants the ported site code
// validates with are two spellings of the same numbers.
describe("limits: the API table equals the constants of the ported rules", () => {
  it("accounts", () => {
    assert.equal(LIMITS.userNameMaxLength, MAX_USER_NAME_LENGTH);
    assert.equal(LIMITS.loginMaxLength, MAX_LOGIN_LENGTH);
    assert.deepEqual(LIMITS.password, { minLength: MIN_PASSWORD_LENGTH, maxLength: MAX_PASSWORD_LENGTH });
    assert.equal(LIMITS.sessionTtlDays, SESSION_TTL_DAYS);
  });

  it("uploads", () => {
    assert.equal(LIMITS.uploadMaxBytes, MAX_UPLOAD_SIZE_BYTES);
    assert.equal(LIMITS.uploadFileNameMaxLength, MAX_ORIGINAL_FILE_NAME_LENGTH);
    assert.deepEqual([...LIMITS.allowedUploadExtensions], [...allowedUploadExtensions]);
    assert.deepEqual([...LIMITS.allowedUploadMimeTypes].sort(), [...allowedUploadMimeTypes].sort());
    assert.equal(LIMITS.lessonSubmissionMaxPhotos, LESSON_SUBMISSION_MAX_PHOTOS);
  });

  it("lessons and homework drafts", () => {
    assert.deepEqual(
      { min: LIMITS.lessonDurationMinutes.min, max: LIMITS.lessonDurationMinutes.max },
      { min: MIN_DURATION_MINUTES, max: MAX_DURATION_MINUTES },
    );
    assert.deepEqual(LIMITS.homeworkDailyMinutes, { min: MIN_DAILY_MINUTES, max: MAX_DAILY_MINUTES, default: DEFAULT_DAILY_MINUTES });
    assert.deepEqual(LIMITS.homeworkDaysToDeadline, { min: MIN_HOMEWORK_DAYS, max: MAX_HOMEWORK_DAYS });
    assert.deepEqual(LIMITS.speed, { min: MIN_SPEED, max: MAX_SPEED });
    assert.equal(LIMITS.maxStudentsPerLesson, MAX_GROUP_SIZE);
    assert.equal(LIMITS.maxItemsPerPart, MAX_PLAN_ITEMS);
    assert.equal(LIMITS.homeworkMaxNumbers, MAX_HOMEWORK_NUMBERS);
    assert.equal(LIMITS.maxTitleLength, MAX_TITLE_LENGTH);
    assert.equal(LIMITS.maxTeacherNoteLength, MAX_TEACHER_NOTE_LENGTH);
    assert.equal(LIMITS.maxNumbersPerInput, MAX_NUMBERS_PER_INPUT);
  });

  it("parent calls, streak, retention, time zone", () => {
    assert.equal(LIMITS.parentCallDueDays, PARENT_CALL_DUE_DAYS);
    assert.equal(LIMITS.parentCallOverdueDays, PARENT_CALL_OVERDUE_DAYS);
    assert.equal(LIMITS.parentCallHistoryShown, PARENT_CALL_HISTORY_LIMIT);
    assert.equal(LIMITS.streakWindowDays, STREAK_WINDOW_DAYS);
    assert.equal(LIMITS.stalePlanMs, STALE_PLAN_MS);
    assert.equal(LIMITS.completedChecksKeptDefault, MAX_COMPLETED_CHECKS_PER_STUDENT);
    assert.equal(SERVER_TIME_ZONE, SCHOOL_TIME_ZONE);
  });

  it("the number search and the students of the overview", () => {
    assert.equal(LIMITS.numberSuggestions, NUMBER_SUGGEST_LIMIT);
    assert.equal(parseNumberQuery("1".repeat(LIMITS.numberSearchMaxDigits)), "1".repeat(LIMITS.numberSearchMaxDigits));
    assert.equal(parseNumberQuery("1".repeat(LIMITS.numberSearchMaxDigits + 1)), null);
    assert.equal(LIMITS.pulseRowsExpanded, PULSE_EXPANDED_LIMIT);
  });

  it("`GET /meta` limits repeat the table", () => {
    assert.equal(META_LIMITS.uploadMaxBytes, LIMITS.uploadMaxBytes);
    assert.deepEqual([...META_LIMITS.allowedUploadExtensions], [...LIMITS.allowedUploadExtensions]);
    assert.deepEqual([...META_LIMITS.photoExtensions], [...LIMITS.photoExtensions]);
    assert.equal(META_LIMITS.lessonSubmissionMaxPhotos, LIMITS.lessonSubmissionMaxPhotos);
    assert.equal(META_LIMITS.parentCallDueDays, LIMITS.parentCallDueDays);
    assert.equal(META_LIMITS.parentCallOverdueDays, LIMITS.parentCallOverdueDays);
    assert.deepEqual(META_LIMITS.lessonDurationMinutes, LIMITS.lessonDurationMinutes);
    assert.deepEqual(META_LIMITS.homeworkDailyMinutes, LIMITS.homeworkDailyMinutes);
    assert.deepEqual(META_LIMITS.speed, LIMITS.speed);
    assert.equal(META_LIMITS.maxStudentsPerLesson, LIMITS.maxStudentsPerLesson);
    assert.equal(META_LIMITS.maxItemsPerPart, LIMITS.maxItemsPerPart);
    assert.equal(META_LIMITS.maxTitleLength, LIMITS.maxTitleLength);
    assert.equal(META_LIMITS.maxTeacherNoteLength, LIMITS.maxTeacherNoteLength);
  });

  it("error kinds of the AI check are listed in the same order", () => {
    assert.deepEqual([...ERROR_KINDS], [...DOMAIN_ERROR_KINDS]);
  });
});

// Two string lists the API layer and a ported helper both iterate over.
describe("string lists: the API values equal the ported helpers' values", () => {
  it("journal sections are listed in the same (site) order", () => {
    assert.deepEqual([...JOURNAL_SECTIONS], [...DOMAIN_JOURNAL_SECTIONS]);
  });

  it("the periods and the sorts of the statistics are listed in the same order", () => {
    assert.deepEqual([...STATS_PRESETS], [...DOMAIN_STATS_PRESETS]);
    assert.deepEqual([...TEACHER_SORTS], [...DOMAIN_TEACHER_SORTS]);
  });

  it("every notification type the texts know is a known type; only «broadcast» has no text template", () => {
    const domain: string[] = Object.values(DOMAIN_NOTIFICATION_TYPES);
    for (const type of domain) assert.ok((NOTIFICATION_TYPES as readonly string[]).includes(type), type);
    assert.deepEqual(NOTIFICATION_TYPES.filter((type) => !domain.includes(type)), ["broadcast"]);
  });
});

// ── the one lesson menu (99 R8): the three DTOs of a lesson carry the same answer. ──
export type LessonManagePairs = [
  Assert<Same<Api.LessonListItem["manage"], Api.LessonManageAccess>>,
  Assert<Same<Api.LessonBoardModel["manage"], Api.LessonManageAccess>>,
  // null — a student, or a teacher who does not lead the lesson.
  Assert<Same<Api.ScheduleLessonDto["manage"], Api.LessonManageAccess | null>>,
];

// The `ApiClient` contract (101 §8.1): thirteen members, 147 methods. The compiler checks the method table against the
// interfaces; this pins the totals so a member cannot gain or lose a method without the spec changing.
describe("ApiClient contract: members and methods (101 §8.1)", () => {
  it("has thirteen members, in composition order", () => {
    assert.deepEqual(
      [...API_MEMBERS],
      ["shell", "studentStudy", "studentWork", "teacherStudents", "accounts", "planner", "calls", "stats", "content", "developer", "board", "lessonCalls", "consent"],
    );
  });

  it("has 147 methods: 13 + 10 + 11 + 24 + 4 + 31 + 3 + 3 + 19 + 7 + 11 + 4 + 7", () => {
    const counts = Object.fromEntries(API_MEMBERS.map((member) => [member, API_METHODS[member].length]));
    assert.deepEqual(counts, {
      shell: 13, studentStudy: 10, studentWork: 11, teacherStudents: 24, accounts: 4, planner: 31, calls: 3, stats: 3,
      content: 19, developer: 7, board: 11, lessonCalls: 4, consent: 7,
    });
    const total = API_MEMBERS.reduce((sum, member) => sum + API_METHODS[member].length, 0);
    assert.equal(total, 147);
    assert.equal(API_METHOD_COUNT, total);
  });

  it("carries the methods this sync added and none it removed", () => {
    assert.ok(API_METHODS.shell.includes("suggestNumbers"));
    assert.ok(!(API_METHODS.shell as readonly string[]).includes("findNumber"));
    assert.ok(API_METHODS.planner.includes("setHomeworkPlanDeadline"));
    assert.ok(API_METHODS.teacherStudents.includes("getStudentHomeworkDrafts"));
    assert.ok(API_METHODS.studentStudy.includes("getProgressTopics"));
    assert.deepEqual([...API_METHODS.stats], ["getPlatformStatistics", "listStatisticsStudents", "exportTeacherHours"]);
    assert.ok(API_METHODS.planner.includes("getPlatformSchedule"));
    assert.deepEqual([...API_METHODS.lessonCalls], ["getCall", "issueCallToken", "moderateCall", "reportCallFailure"]);
    assert.ok(API_METHODS.developer.includes("getServerMonitor"));
    assert.deepEqual(
      [...API_METHODS.board].sort(),
      ["addPage", "applyOps", "callStudents", "downloadPdf", "getBoard", "readImage", "sendLive", "sendPresence", "submitRegion", "subscribe", "uploadImage"],
    );
  });

  it("every method a rate limit names exists (\"files\" = FileService)", () => {
    const known = new Set<string>(API_MEMBERS.flatMap((member) => API_METHODS[member].map((method) => `${member}.${method}`)));
    for (const [scope, rule] of Object.entries(RATE_LIMITS)) {
      for (const method of rule.methods) assert.ok(method === "files" || known.has(method), `${scope}: ${method}`);
    }
  });

  it("the buckets this sync changed carry the site's numbers (96 §2.2)", () => {
    const numbers = (scope: keyof typeof RATE_LIMITS) => {
      const rule = RATE_LIMITS[scope];
      return [rule.limit, rule.windowSeconds, rule.window, rule.per];
    };
    assert.deepEqual(numbers("login:ip"), [60, 600, "sliding", "address"]);
    assert.deepEqual(numbers("login:address-day"), [40, 86_400, "fixed", "address+login"]);
    assert.deepEqual(numbers("login:login-day"), [400, 86_400, "fixed", "login"]);
    assert.deepEqual(numbers("login:success"), [20, 600, "sliding", "user"]);
    assert.deepEqual(numbers("profile:name-update"), [10, 600, "sliding", "user"]);
    const fixedPerUser: [keyof typeof RATE_LIMITS, number, number][] = [
      ["create-student", 60, 600], ["api:pdf-export", 40, 300], ["api:student-portrait", 20, 60], ["api:homework-ai-edit", 20, 60],
      ["homework-pdf", 30, 60], ["homework-pdf#student", 20, 60], ["api:lesson-plan", 10, 60], ["api:lesson-plan-participant", 40, 60],
      ["api:open-lesson-create", 20, 60], ["api:open-lesson-lead", 30, 60], ["api:lesson-teacher", 60, 60], ["whiteboard-pdf", 30, 60],
      ["statistics-hours-export", 10, 60], ["api:lesson-call-state", 60, 60], ["api:lesson-call-token", 30, 60],
      ["api:lesson-call-moderate", 60, 60], ["api:lesson-call-report", 20, 60], ["api:number-suggest", 240, 60],
    ];
    for (const [scope, limit, seconds] of fixedPerUser) assert.deepEqual(numbers(scope), [limit, seconds, "fixed", "user"], scope);
    // 101 §8.3: a new sheet, a call of the students, and the sheets one pupil may add to one board.
    assert.deepEqual(numbers("api:whiteboard-page"), [40, 600, "fixed", "user"]);
    assert.deepEqual(numbers("api:whiteboard-call"), [60, 60, "fixed", "user"]);
    assert.deepEqual(numbers("whiteboard:student-pages"), [WHITEBOARD_MAX_PAGES_PER_STUDENT, 12 * 60 * 60, "sliding", "user"]);
    // Handing a solution in from the board and by photos is one bucket.
    assert.deepEqual([...RATE_LIMITS["api:lesson-checks"].methods], ["studentWork.submitLessonItem", "board.submitRegion"]);
  });

  it("a missing board image is a 404 of its own", () => {
    assert.ok((NOT_FOUND_ERROR_CODES as readonly string[]).includes("boardImageNotFound"));
  });
});

// The mock backend names bundled sample files by key and must not import the device layer that owns the
// bytes, so the key list exists on both sides.
describe("mock sample files: the backend's keys are the device layer's keys", () => {
  it("every sample the backend can name has a bundled file", () => {
    for (const sample of MOCK_FILE_SAMPLES) assert.ok(sample in MOCK_SAMPLE_MIME, `no bundled file for "${sample}"`);
  });

  it("a generated document declares the type of the sample that stands in for it", () => {
    for (const [kind, document] of Object.entries(MOCK_DOCUMENT_SAMPLES)) {
      assert.equal(document.mimeType, MOCK_SAMPLE_MIME[document.sample], kind);
    }
  });

  it("the handout URL of the mock round-trips through the scheme the file viewer resolves", () => {
    const url = mockSampleUrl(MOCK_DOCUMENT_SAMPLES.lessonHandout.sample, { kind: "lessonHandout", lessonId: "les_live", answers: "1" });
    assert.ok(url.startsWith(MOCK_SAMPLE_SCHEME));
    assert.deepEqual(parseMockSampleUrl(url), {
      sample: MOCK_DOCUMENT_SAMPLES.lessonHandout.sample,
      query: { kind: "lessonHandout", lessonId: "les_live", answers: "1" },
    });
    assert.equal(parseMockSampleUrl("https://example.com/handout.pdf"), null);
    assert.equal(parseMockSampleUrl(`${MOCK_SAMPLE_SCHEME}nope`), null);
  });
});
