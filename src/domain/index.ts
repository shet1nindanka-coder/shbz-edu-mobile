// Pure domain helpers ported 1:1 from the site (docs/spec/09-data-i18n-math.md §1.6): no React, no React
// Native, no I/O. Import from "@/domain" or from the topical module ("@/domain/numbers").
//
// By topic:
//   enums                         Prisma enums as value objects + string unions
//   time-zone, moscow-time, dates display zone (device) vs rule zone (Moscow), date formatters
//   numbers, text, files          problem numbers, text normalisers, MIME / extensions / upload lists
//   statuses, progress-policy,    traffic-light status meta, the single rule for status writes,
//   solution-check-*              AI verdict → status, student-facing view, check errors
//   homework-*, student-deadline-groups, auto-title   attention order, labels, topics, photos, deadlines, PDF name
//   lesson-status, lesson-live, lesson-live-panel, lesson-class-overview, lesson-leaders, lesson-plan,
//   lesson-board-notes, lesson-schedule-notice, homework-plan, plan-error  lessons and AI planning
//   open-lesson, schedule-view    open lessons and the schedule screen
//   solution-photo-format, name-initials                                 solution photos, avatars
//   attendance, report-period, week-buckets                              attendance and reports
//   parent-call-state             parent-call reminders
//   student-streak, student-streak-colors, progress-timeline, progress-history  streak and progress history
//   account-validation, password-policy, password-generate, upload-validation, upload-file-name, file-access
//   topic-import, topic-import-prompt, topic-numbers-change, teacher-topic-selection      content
//   latex-line-items, latex-inline, math-line-breaks                     math rendering, AI texts with formulas
//   storable, repeat-guard, homework-repeat                              text and dates a database keeps, repeated actions
//   notification-text, audit-text, audit-target, audit-throttle, site-settings-diff, developer-alerts,
//   developer-panel-tabs, ai-pricing, ai-output-language, check-queue-state, exam-scores
//   person-name, translit, stable-list, char-counter, datetime-picker-value   names, search, lists, fields
//   student-list, login-suggest, student-row-details, teacher-focus, number-level, student-overview,
//   student-portrait, teacher-attention, teacher-pulse, homework-edit, journal-query, journal-export, developer-stats,
//   plan-budget                                                          teacher and developer screens
//   whiteboard, whiteboard-select                                        lesson whiteboard (ops, tools)
// Not re-exported here, import them by path (96 R41): lesson-call, lesson-call-view, lesson-call-link, lesson-call-demo,
//   lesson-list, lesson-starts-at, lesson-pending-marks, lesson-pdf-name, schedule-address, plan-items-limit,
//   number-suggest, teacher-home (`schedule-view` has another `pickNextLesson`), teacher-marks (99 §4),
//   ai-personal-limits, reference-answer-leak, topic-conditions, dashboard-refresh, retry-until-done, session-lifetime,
//   site-host, stats-period, consent, consent-text, legal-acceptance, homework-wait, homework-photo-limit, availability-errors (100 §11),
//   first-hand-in, short-password (102).
export * from "./account-validation";
export * from "./ai-output-language";
export * from "./ai-pricing";
export * from "./attendance";
export * from "./audit-target";
export * from "./audit-text";
export * from "./audit-throttle";
export * from "./auto-title";
export * from "./char-counter";
export * from "./check-queue-state";
export * from "./dates";
export * from "./datetime-picker-value";
export * from "./developer-alerts";
export * from "./developer-panel-tabs";
export * from "./enums";
export * from "./exam-scores";
export * from "./file-access";
export * from "./files";
export * from "./homework-attention";
export * from "./homework-deadline";
export * from "./homework-deadline-mirror";
// homework-label re-exports `homeworkLabelTopics` from auto-title (as on the site); export the rest by name.
export { homeworkAssignmentLabel, homeworkAssignmentLabelWithTopics } from "./homework-label";
export * from "./homework-pdf-name";
export * from "./homework-photos";
export * from "./homework-plan";
export * from "./homework-repeat";
export * from "./homework-topics";
export * from "./latex-inline";
export * from "./latex-line-items";
export * from "./lesson-board-notes";
export * from "./lesson-class-overview";
export * from "./lesson-leaders";
export * from "./lesson-live";
export * from "./lesson-live-panel";
export * from "./lesson-plan";
export * from "./lesson-schedule-notice";
export * from "./lesson-status";
export * from "./math-line-breaks";
export * from "./moscow-time";
export * from "./name-initials";
export * from "./notification-text";
export * from "./numbers";
export * from "./open-lesson";
export * from "./parent-call-state";
export * from "./password-generate";
export * from "./password-policy";
export * from "./person-name";
export * from "./plan-error";
export * from "./progress-history";
export * from "./progress-policy";
export * from "./progress-timeline";
export * from "./repeat-guard";
export * from "./report-period";
export * from "./schedule-view";
export * from "./site-settings-diff";
export * from "./solution-check-error-text";
export * from "./solution-check-history";
export * from "./solution-check-parse";
export * from "./solution-check-status";
export * from "./solution-check-student-view";
export * from "./solution-photo-format";
export * from "./stable-list";
export * from "./statuses";
export * from "./storable";
export * from "./student-deadline-groups";
export * from "./student-streak";
export * from "./student-streak-colors";
export * from "./teacher-topic-selection";
export * from "./text";
export * from "./time-zone";
export * from "./topic-import";
export * from "./topic-import-prompt";
export * from "./topic-numbers-change";
export * from "./translit";
export * from "./upload-file-name";
export * from "./upload-validation";
export * from "./week-buckets";
export * from "./whiteboard";
export * from "./whiteboard-select";

// Teacher-screen modules.
export * from "./developer-stats";
export * from "./homework-edit";
export * from "./journal-export";
export * from "./journal-query";
export * from "./login-suggest";
export * from "./number-level";
export * from "./plan-budget";
export * from "./student-list";
export * from "./student-overview";
export * from "./student-portrait";
export * from "./student-row-details";
export * from "./teacher-attention";
export * from "./teacher-focus";
export * from "./teacher-pulse";
