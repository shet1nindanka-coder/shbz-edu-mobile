# 93 — Sync with the site: shell (site changes 2026-12-08 … 2026-12-21)

> CORRECTION (94 R3): the app takes the site's status words («решено / с ошибками / не решено / не отмечено»); §2.6 «keep the app's short names» is superseded.

Addendum to `00-unified-contract.md`, the owner specs `01`–`09`, `90-addendum-*`, the `91-sync-*` files and
`92-sync-contract.md`. It records what changed on the site **after** `92` (site commit `dbab757`, 2026-12-08)
for the shell and for the rules every area shares — auth and API denial, navigation, notifications, the shared
UI rules (char counter, date-time picker, list toolbar, page entrance, icons, stable lists), shared domain
helpers (lesson titles, dates, names, transliteration) and i18n — and tells the mobile implementers what to
remove, change and add. Other areas (student, teacher-students, lessons, board, developer) get their own
`93-sync-*.md`; where a rule here touches their screens it stops at the shared contract and names the owner.
Layout stays ruled by `docs/design/glass-over-paper.md`; this file rules behaviour, data, texts, limits and
error codes.

Markers: **[CODE]** — read from the site code (paths relative to the site repo root, read-only clone at
`/home/user/web_shetya`; the commit that introduced the change in parentheses); **[DECISION]** — a choice:
«owner DD.MM.2026» when the owner took it (quoted from the site's `CLAUDE.md`), «here» when this addendum
takes it; **[MOBILE]** — exists only in the app / mock layer; **[PROPOSAL]** — for the future HTTP server.
A line starting with **CORRECTION to `<file>` §x** replaces that statement.

**Baseline.** The app's `src/lib/i18n/**` is byte-identical to the site at `dbab757` (verified file by file).
Everything below is the delta `dbab757..af41b25` (73 commits, 2026-12-09 … 2026-12-21). The 13 changed
dictionary files: `api-common`, `api-content`, `api-planner`, `api-student`, `en`, `planner`, `records`, `ru`,
`schedule`, `student`, `students`, `topics`, and the new `whiteboard.ts`. Measured on the Russian tree:
**215 keys removed, 577 added, 214 values changed.** A dry run of `npm run sync:i18n -- /home/user/web_shetya`
on a scratch copy of the app gives `copied 17 files (13 changed, 0 removed)` and **177 TypeScript errors**
(§1.2 lists every one by owner).

Owner decisions applied throughout: mock data stays; dates are **shown and entered in the device time zone**,
rules stay Moscow (`CLAUDE.md` «Time»); there are no groups; liquid glass only on navigation and controls.

Not in this file (owned elsewhere): the lesson whiteboard (`/board`, `dict.whiteboard`, the board's icons'
use, its realtime stream) → `93-sync-board`; the one «Новое занятие» form (17.12) → `93-sync-lessons`;
the developer statistics rewrite (10.12), the journal sections and the «Сервер» monitor → `93-sync-developer`;
the student starter / home progress → `93-sync-student`; «об ученике» facts, favourites, risk lists →
`93-sync-teacher-students`.

---

## 1. Removed

### 1.1 Behaviour

| # | Gone on the site | Evidence [CODE] | Mobile consequence |
|---|---|---|---|
| R1 | Homework notifications that open the homework **list** | `lib/homework-issue.ts` and `lib/homework-plan-generate.ts` now pass `href: "/student/homeworks/${assignmentId}"` (`3c60088`) | mock creators switch to the card link (§2.2); the bell row of a student opens `student.homework` |
| R2 | «Урок» as the interface word; «дедлайн» in student copy; «Преподаватель» as the TEACHER role name | site `CLAUDE.md` «Слова: в интерфейсе везде «занятие» (не «урок»)… Ученику — на «ты»» (owner 09.12.2026, `29ce96d`); `dict.roles.TEACHER` «Учитель»; `dict.notifications.homeworkAssigned.titleDeadline` «Назначен срок…» | dictionaries arrive with the sync; mobile-only strings are rewritten (§2.5) |
| R3 | «{days} дн.» in a parent-call reminder | `dict.notifications.parentCall.bodyReached` `{days}` → `{ago}` + `daysAgoForms` (`1472c68`) | §2.1 |
| R4 | Per-section `loading.tsx` skeletons (student, teacher) | `40ab696`: deleted, replaced by a top progress bar | none: the app never had route skeletons; its loading states are per screen (§4) |
| R5 | Lesson titles stored in the creator's language and zone as the shown text | `2b73931` «название занятия на языке зрителя»; `lib/auto-title.ts` `lessonDisplayTitle` | §2.3: titles of auto-named lessons are assembled at display |
| R6 | «Назад к ДЗ» on the student number page | `dict.student.number.backToHomeworks` removed, `student.number.back` «← Назад» + `components/history-back-link.tsx` | none: `DetailAppBar` already goes back through history or home (§2.14) |

### 1.2 Dictionary keys that break the app after `npm run sync:i18n`

The shell owns the first block; the rest is listed so the reconciler can hand every break to its owner. Every
entry is `file:line — removed key → replacement`.

**Shell / shared (this file):**

| Where | Removed key | Replacement |
|---|---|---|
| `src/screens/shell/ShellActions.tsx:35` | `student.notifications.ariaUnread` | `student.notifications.ariaUnreadForms` with `plural(locale, unread, forms)` (§2.9) |
| `src/domain/notification-text.ts:109,113` | `notifications.homeworkAssigned.bodyEdited`, `.bodyEditedNoDeadline` | `editedAddedOne/Many`, `editedRemovedOne/Many`, `editedAddedCount`, `editedRemovedCount`, `editedDeadline` (§2.1) |
| `src/domain/notification-text.ts:190` | (cast) `notifications.parentCall.daysAgoForms` is a `string[]`, the legacy-title scan assumed strings | skip non-string templates, like the site (§2.1) |
| `src/mock/fixtures/builder.ts:242`, `src/mock/members/planner.ts:995,1166,1742`, `tests/domain-auto-title.test.ts`, `tests/mock-planner-lessons.test.ts` | `apiPlanner.lessons.autoTitle`, `apiPlanner.lessons.subjects.{MATH,INFORMATICS}` | top-level `dict.lessonTitle` (`LessonTitleTexts`, §2.3) |
| `src/domain/student-row-details.ts:58` | `students.row.lastActive` is now `{ male, female, unknown }` | pick by `guessNameGender(name)` (§3.4) — shared helper ported here, call site owned by teacher-students |

**Other owners (for the reconciler):**

| Owner | Where | Removed key |
|---|---|---|
| teacher-students | `src/domain/progress-timeline.ts:22`, `tests/domain-progress-timeline.test.ts` | `students.timeline.*`, `students.timelineFilter.*`, `students.timelineChart.*` |
| teacher-students | `src/screens/teacher/card/about-facts.tsx:181` | `students.about.level.lessonValue` |
| calls (teacher-students) | `src/screens/calls/logic.ts:29` | `planner.calls.daysAgo` → `daysAgoForms` |
| content (developer) | `src/screens/content/shared/delete-topic-dialog.tsx:106` | `topics.deleteTopic.after` |
| developer | `src/screens/developer/panel/logic.ts:75,80,84,87` | `planner.devPanel.{chipQueue,chipBudget,chipStale,chipStorage}` (and `planner.devPanel.title`) |
| developer (stats) | `src/mock/members/stats.ts:432`, `src/screens/stats/**` (98 errors), `tests/stats-logic.test.ts` (20) | `apiContent.statistics.{paramsRequired,loadFailed}`, `planner.statistics.*` (~95), `planner.teacherStats.*`, `planner.drilldown.*` |
| lessons | `src/screens/planner/PlannerScheduleScreen.tsx:198`, `planner/schedule/open-lesson-form.tsx:132–163` | `schedule.form.{created,hint,titleLabel,titlePlaceholder,dateTimeLabel,dateTimePlaceholder,durationLabel,cancel}` |
| lessons | `planner/lessons/ai-lesson-form.tsx:174,175,197,223` | `planner.lessonCreateForm.{speedAria,studentsLabel}` |
| lessons | `planner/lessons/manual-compose.tsx:144,154` | `planner.lessonCompose.{durationAria,dateTimePlaceholder}` (also `durationPlaceholder`, `aiPick`, `steps`) |
| student | `src/screens/student/study/grade-list.tsx:27` | `student.examInfo.points` |
| student | `src/screens/student/study/week-card.tsx:32,33`, `tests/student-streak-day.test.ts`, `tests/student-study-models.test.ts` | `student.weekly.{daysToGo,weekSummary}`; `student.weekly.goalHint` lost `{days}` |
| student | `src/screens/student/work/homework-number-card.tsx:83` | `student.numberCard.title` |
| student | `src/screens/student/work/lesson-waiting.tsx:86` | `student.lesson.upcoming` |

Other removed keys with no mobile use (no action): `student.deadlineList.meta`, `student.photos.inputAria`,
`student.number.backToHomeworks`, the developer-statistics keys not read by `src/screens/stats`. No
`apiCommon.*` key is removed (only `apiNotFound` and `whiteboard.*` are added).

Placeholder changes that compile but render wrong if not followed: `notifications.parentCall.bodyReached`
`{days}` → `{ago}`; `student.weekly.goalHint` loses `{days}`; `students.assign.alreadyAssigned` gains `{date}`
(teacher-students).

### 1.3 ApiClient

Nothing removed from the shell member (`getMeta · login · logout · getMe · updateProfile · changePassword ·
listNotifications · markNotificationsRead · getStreak · findNumber · subscribeRealtime`).

---

## 2. Changed

### 2.1 Notification texts — re-port `lib/notification-text.ts` **[CODE]** (`3c60088`, `b596212`, `63d4e00`, `2b73931`)

`src/domain/notification-text.ts` is re-ported 1:1 (keep the existing `[MOBILE]` differences: `DisplayZone`
instead of an IANA name, dates through the `dates.ts` tables, no `Intl`). What changed:

1. **Two new types.** `NOTIFICATION_TYPES.lessonJoinDecided = "lesson-join-decided"` and
   `NOTIFICATION_TYPES.lessonScheduled = "lesson-scheduled"`.
   - `lesson-join-decided` — title `titleApproved` / `titleDeclined` with `{title}`; body is the static
     `bodyApproved` / `bodyDeclined` (no params).
   - `lesson-scheduled` — `variant === "moved"` → `titleMoved` + `bodyMoved`, else `title` + `body`; `{title}` =
     the lesson display title, `{date}` = `formatLessonTime(startsAt)`.
2. **`formatLessonTime`** (new): weekday long, day numeric, month long, hour/minute 2-digit →
   «четверг, 10 декабря в 18:00» / "Thursday 10 December at 18:00" (Node ICU output of the site's options).
   [MOBILE] add the style `weekdayDayMonthTime` to `src/domain/dates.ts` (§2.4) and use it here.
3. **Lesson titles at display.** `lessonTitleParam(params, locale, zone)` =
   `lessonDisplayTitle({ title, autoTitle: params.autoTitle === true, subject, startsAt }, dict.lessonTitle, locale, zone)`
   for `lesson-cancelled`, `lesson-join-decided`, `lesson-scheduled`. Old rows without `autoTitle` show the stored
   title (owner 09.12.2026).
4. **Homework edited body** — `homeworkEditedBody(params, t.homeworkAssigned, locale, zone)`: parts in order
   - `addedNumbers` (string) → `editedAddedOne` if `added === 1`, else `editedAddedMany`, `{numbers}`;
     otherwise, if `added > 0` → `editedAddedCount` `{n}`;
   - the same for removed (`removedNumbers` / `removed` → `editedRemovedOne/Many/Count`);
   - `deadlineAt` (string) → `editedDeadline` `{deadline: formatDeadline(...)}`;
   - joined with `" · "`, first letter upper-cased; no parts → `null` body. Zero counts never render
     («Убрано номеров: 2», not «добавлено 0 · убрано 2»).
5. **`export function homeworkNumbersLabel(ids: readonly string[], numbers: ReadonlyArray<{ id: string; number: string }>): string | null`**
   — the codes of the given number ids, unknown ids skipped, sorted with `compareHomeworkNumbers`
   (`src/domain/numbers.ts`), joined `", "`; none → `null`. Used by the mock when it creates an edited
   notification (§3.6).
6. **Parent call** — `bodyReached` with `{ name, ago: plural(locale, days, t.parentCall.daysAgoForms) }`.
7. **`legacyNotificationTitle`** skips templates that are not strings (arrays such as `daysAgoForms`).
8. Copy changes arrive with the dictionary (`дедлайн` → `срок` in titles and bodies).

Site test to port: `tests/record-text.test.ts` (the notification half: edited body with codes, legacy counts
without zeros, `homeworkNumbersLabel`, parent call plural, join-decided in ru/en and with an auto-title in
`Europe/Moscow` → «You were let into the lesson “Maths, Thursday 04:35”»). With `DisplayZone` use
`SCHOOL_ZONE` for `Europe/Moscow`.

### 2.2 Notification links **[CODE]**

| Type | Site `href` now | `NavTarget` (via `resolveHrefTarget`) |
|---|---|---|
| `homework-assigned` (assigned / edited) | `/student/homeworks/{assignmentId}` (was `/student/homeworks`) | `student.homework { assignmentId }` |
| `homework-checked` | `/student/homeworks/{assignmentId}` (unchanged) | `student.homework { assignmentId }` |
| `lesson-cancelled` | `/student/deadlines` | `student.deadlines` |
| `lesson-scheduled` (new) | `/student/deadlines` | `student.deadlines` |
| `lesson-join-decided` approve (new) | `/student/lesson` | `student.lesson` — **new branch in `studentTarget`** |
| `lesson-join-decided` decline (new) | `/student/deadlines` | `student.deadlines` |

`src/navigation/targets.ts` `studentTarget`: add `if (section === "lesson" && rest.length === 1) return { screen: "student.lesson" }`.
Stored rows from older fixtures keep their `/student/homeworks` link (still resolves to the list).

### 2.3 Lesson titles: assembled at display in the viewer's language and zone **[CODE]** `lib/auto-title.ts` (`2b73931`)

Re-port `src/domain/auto-title.ts`:

```ts
export type LessonSubjectLabels = { MATH: string; INFORMATICS: string };
export type LessonTitleTexts = { autoTitle: string; subjects: LessonSubjectLabels };   // = dict.lessonTitle

export function lessonAutoTitle(
  input: { subject: keyof LessonSubjectLabels; startsAt: Date | null },
  texts: LessonTitleTexts, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string;

/** The title to SHOW: an auto-titled LESSON is rebuilt from subject + startsAt in the viewer's locale/zone;
 *  a teacher's own title, and any HOMEWORK draft, is returned as stored. Unknown subject → MATH;
 *  an invalid date counts as no time («Математика»). */
export function lessonDisplayTitle(
  lesson: { title: string; autoTitle?: boolean | null; subject?: string | null;
            startsAt: Date | string | null; kind?: string | null },
  texts: LessonTitleTexts, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string;
```

Texts moved: `dict.apiPlanner.lessons.{autoTitle, subjects}` → `dict.lessonTitle.{autoTitle, subjects}`
(a client section: `src/i18n/get-dictionary.ts` needs no change). Fixture builders keep storing the title in
`SCHOOL_ZONE` + `"ru"` (CLAUDE.md «Time»), now with `dict.lessonTitle`.

**[DECISION] here — where the mobile applies `lessonDisplayTitle`.** The site applies it on every page that
shows a lesson title (student lesson, schedule, lessons list and board, homework-plan pages, statistics, next
lesson cards, notifications). The app keeps every DTO shape and lets **the mock** do it, consistent with
92 R20 (the mock renders server texts in the session locale and `DEVICE_ZONE`): every mock read that returns a
lesson `title` (any DTO built from a `Lesson` row of kind `LESSON`) returns
`lessonDisplayTitle(row, dict(sessionLocale).lessonTitle, sessionLocale, DEVICE_ZONE)`. Writes are unchanged
(a teacher's own title clears `autoTitle`). Owners implement it in their members through one shared helper
`ctx.titles.lesson(row)` (new on `MockContext`, §3.6). A locale switch already invalidates all queries
(`preferences-provider.tsx`); **[DECISION] here:** when `zoneEpoch` changes *and* the device offset changed,
the app also invalidates all queries so server-rendered titles and times follow the new zone.
**[PROPOSAL]** the HTTP server does the same with the `Accept-Language` and a zone header.

Site test to port: `tests/auto-title.test.ts` (snapshot `en` stored → shown `ru` «Математика, суббота 18:00»;
`en` in Novosibirsk → "Maths, Saturday 22:00"; own title and HOMEWORK returned as is).

### 2.4 Dates: one date format, date with time, lesson time **[CODE]** `lib/utils.ts` (`3c60088`)

- `formatDate` now prints the day **without a leading zero**: «8 декабря 2026 г.» / "8 December 2026".
  In `src/domain/dates.ts` the style `"date"` becomes `${parts.day} …` (same as `"fullDate"`); update the
  table comment and `formatDate`'s doc comment.
- New `formatDateWithTime(value?, locale?, zone?)` → «14 декабря 2026 г., 23:59» / "14 December 2026, 23:59"
  (date style + `", "` + time; no value → `noDateLabel`). Port into `dates.ts`; the site uses it for deadlines
  read in text («до …»), owners pick it where the site does (student, teacher-students).
- New style `weekdayDayMonthTime` for `formatLessonTime` (§2.1): `${weekdayLong}, ${day} ${month} в ${time}` (ru) /
  `${weekdayLong} ${day} ${month} at ${time}` (en).
- Site test to port: `tests/utils.test.ts` (formatDate numeric day, `formatDateWithTime`).

### 2.5 Words: «занятие», «на ты», «Учитель», «срок» **[DECISION] owner 09.12.2026**

Site dictionaries arrive with the sync. Mobile-only strings are rewritten to the same rules (ru; en already
says *lesson*): 

| File (owner) | Key | Now → becomes |
|---|---|---|
| `src/i18n/mobile/shell.ts` | `tabs.lesson` | «Урок» → «Занятие» (the site's `nav.student.lesson` is «занятие») |
| `src/i18n/mobile/shell.ts` | `settings.reminderLessonHint` | «…до урока…» → «За 10 минут до занятия и в момент начала.» |
| `src/i18n/mobile/shell.ts` | `reminders.homeworkTitle` | «Скоро дедлайн» → «Скоро срок» |
| `src/i18n/mobile/shell.ts` | `reminders.lessonSoonTitle`, `lessonStartTitle` | «Урок через 10 минут» / «Урок начался» → «Занятие через 10 минут» / «Занятие началось» |
| other `src/i18n/mobile/*.ts` | every ru string with «урок» (planner 6, student 6, student-work 4, developer 2) | owners rewrite to «занятие» in their files |

Strings that both a student and a teacher see are written without address; strings only a student sees use
«ты». The tab label of the student dock stays short («Занятие»).

### 2.6 Status names **[DECISION] here — keep the app's short names, flag for the owner**

The site (owner 09.12.2026) writes a number status in words «решено / с ошибками / не решено» (`dict.status`,
`dict.progress.statuses`: «Решено / С ошибками / Не решено / Без отметки»). Those keys arrive with the sync and
keep serving as the long names / accessibility labels. The app's short names `m.common.statuses`
(«решил сам / исправил / нужна помощь / не отмечено») are an owner rule of the app's design
(`glass-over-paper.md` §4, §2 colour table) and stay. **Conflict recorded** for the owner: if the site wording
should win, only `src/i18n/mobile/common.ts` `statuses` changes (11 uses read it), plus the three rows of the
design doc's colour table.

### 2.7 Brand from the dictionary **[CODE]** `dict.brand` (`1472c68`)

`dict.brand = { name: «ШБЗ Школа», short: «ШБЗ», sub: «Школа» }` (en: "ShBZ School" / "ShBZ" / "School").
- `src/ui/logo.tsx`: drop the hard-coded `INK_PART` / `BRAND_PART` / `BRAND_NAME`; take `short` (ink) and
  `sub` (accent) and the accessibility label `name` from `useI18n().dict.brand`.
- `src/i18n/mobile/shell.ts` `biometrics.prompt`: «Подтвердите вход в ШБЗ Школу» → `format(…, { brand })` is
  not possible with a declined case; **[DECISION] here:** «Подтвердите вход» (ru) / "Confirm sign-in" (en) —
  no brand in the system prompt (the OS already shows the app name).
- `app.json` `name` stays «ШБЗ Школа» (**[DECISION] here:** the launcher name cannot follow the in-app
  language in Expo Go).
- `dict.common.numberSign` «№ {n}» / "No. {n}": every place the app writes «№ » before a number code goes
  through `format(dict.common.numberSign, { n })` (owners: student, teacher-students, lessons; shell's number
  search result line).

### 2.8 Number search for a student **[CODE]** `components/header-number-search.tsx`, `shbz-number-search.tsx` (`b596212`)

Validation is unchanged. For `role === "STUDENT"`:
- the invalid-input error is `dict.numberSearch.studentInvalid` («Номер — только цифры, например 283005.»)
  instead of `invalid` (`src/screens/shell/NumberSearchScreen.tsx:74`);
- the site always shows `dict.numberSearch.studentFormat` under the field («не ui-hint: формат номера — условие
  поиска»). **[DECISION] here:** on the phone it is the field's `accessibilityHint` and the one line inside
  `<Hint>` (replacing `m.shell.numberSearch.hint` for a student) — text diet §1a; the error line above still
  tells a student the format when they get it wrong.
- `dict.numberSearch.hint` changed («…откроется страница номера.»); `hintKey` («клавиша «/»») is keyboard-only
  on the site → not used (§4).

### 2.9 Bell: unread count in the accessibility label **[CODE]** `components/student-notifications-bell.tsx`

`ShellActions.tsx:35`: `format(t.ariaUnread, { count })` → `format(plural(locale, unread, t.ariaUnreadForms), { n: unread })`
(«Уведомления: 1 непрочитанное»). The site also refetches the student's bell on the student's own
`lesson-activity` / `student-deadlines-changed` and on any `schedule-changed`; the app already invalidates
`["shell","listNotifications"]` on every realtime event (`src/services/realtime/invalidation.ts`) — confirmed,
no change.

### 2.10 Login **[CODE]** `components/login-form.tsx`

- New `dict.login.loginPlaceholder` «Логин или почта». **[DECISION] here:** not shown — a field has one name
  (`glass-over-paper.md` §1a), the label stays `dict.login.loginLabel`; the placeholder becomes the login
  field's `accessibilityHint`, so «или почта» is not lost.
- `actions/auth.ts`: a blocked login (rate limit) now writes the audit record `auth.login_blocked`, once per
  10 min per IP/login (`dict.audit.templates["auth.login.blocked"]`). **[MOBILE]** the mock `login` writes the
  same journal row when it returns `429 rateLimited` (owner of the audit rows: developer; the shell member calls
  `ctx.audit`), at most once per 10 mock minutes per login.
- The logout button shows a spinner (`bb38e10`): the app already passes `loading={signingOut}` — confirmed.

### 2.11 Date-time picker: lesson start needs a time, no past, minutes by 5 **[CODE]** `lib/datetime-picker-value.ts`, `components/shbz-datetime-picker.tsx` (`b596212`, `87caef3`, `fdca04a`, QA 10.12)

Owner 09.12.2026: «время начала урока не подставляется… прошедшие дни и часы выключены, минуты шагом 5,
список часов открывается на 18:00, а сегодня — на текущем часе»; homework deadlines keep 23:59 and disable
past days. The site's picker props: `requireTime`, `disablePastDays`, `mode: "datetime" | "date"`, `minDay`,
`maxDay`; messages `dict.topics.widgets.datetime.timeRequired` / `timeInPast` (always visible, not hints).

Port `lib/datetime-picker-value.ts` 1:1 to **`src/domain/datetime-picker-value.ts`** (§3.4). The site works on
a device wall-clock string `"2026-12-01T18:00"` or a **date-only** `"2026-12-01"` (lesson start without a
chosen time). [MOBILE] the site's local `Date` methods are the device clock = `DEVICE_ZONE`; keep them in the
port (pure, TZ-agnostic tests like the site's).

`src/ui/date-time-field.tsx` gains (all optional, defaults = today's behaviour):

```ts
requireTime?: boolean;      // lesson start: picking a day keeps "YYYY-MM-DD"; no 23:59 substitution
disablePastDays?: boolean;  // deadlines and lesson start: native minimumDate = start of today (device)
mode?: 'datetime' | 'date'; // 'date': value "YYYY-MM-DD", no time picker (site: date of an AI plan, filters)
minDay?: string; maxDay?: string;   // "YYYY-MM-DD" bounds → minimumDate / maximumDate
```

Behaviour: with `requireTime` the field shows the day alone until a time is picked and reports
`timeRequired` as its `error` when the form is submitted with a date-only value (`pickerTimeMissing`); after a
time is picked in the past (`pickerValueInPast`) it shows `timeInPast` and the form does not submit. A picked
hour on today goes through `bumpPickerValueToFuture`. The native time picker opens on `pickerHourAnchor(day, now)`
(18:00, today: the current hour). Minutes: iOS `minuteInterval={5}` works only with `display="spinner"`, Android
ignores it — **[DECISION] here:** the field rounds a picked minute **up** to the next multiple of 5 (a value off
the step that came from the server is kept, `pickerMinuteOptions`). `src/ui/internal/date-time.ts`
`PATTERN` / `parseDateTimeValue` accept the date-only form; `withPickedDate` gets the `requireTime` branch
(`pickPickerDay`). Web variant (`date-time-picker-body.web.tsx`): `min` on the date input, `step=300` on the
time input. Callers: `today={() => zonedDayKey(Date.now(), zone)}` stays; owners turn the props on — lesson
start (lessons: `ai-lesson-form`, `manual-compose`, `open-lesson-form`, `schedule-banner`) with
`requireTime disablePastDays`; homework deadlines (`draft-form`, `assign-tab`) with `disablePastDays`.
A date-only value is never sent (`parseLocalDateTimeInput` returns null for it → the form's own
`startsAtRequired` path).

Site test to port: `tests/datetime-picker-value.test.ts`.

### 2.12 List toolbar: groups with several choices **[CODE]** `components/list-toolbar.tsx`, `lib/list-toolbar-values.ts` (`2cc1c08`)

`ListToolbarGroup.multiple?: boolean` — the value is a comma list (`"homework,lessons"`, empty = «Все»); the
«Все» option resets, other options toggle, the result keeps the group's option order; one chip per selected
value, each removable. Port the three helpers into `src/components/list-toolbar/logic.ts`:

```ts
export function splitMultiValue(value: string): string[];
export function toggleMultiValue(current: string, value: string, order: readonly string[]): string;
export function isMultiOptionActive(current: string, value: string): boolean;
```

`ToolbarGroup` gains `multiple?: boolean`; `chipsOf(groups)` returns one chip per selected value of a
multiple group (chip key `${group.key}:${value}`); the sheet's option rows of a multiple group are check rows,
not radio rows. First user: the developer journal's sections (developer area).

### 2.13 Settings: time zone line, prefs owner **[CODE]** `components/interface-settings-panel.tsx`, `lib/time-zone.ts`, `lib/interface-prefs.ts`

- **Time zone line** — the site shows under the interface block `format(dict.interface.timeZone, { zone })`,
  «Часовой пояс: Москва (GMT+3) — по часам устройства», not a hint; the name comes from
  `Intl` `timeZoneName: "longGeneric"`. **[DECISION] here:** the app avoids `Intl`; the zone is the offset
  label from `DEVICE_ZONE` — new `zoneOffsetLabel(zone, at): string` in `src/domain/time-zone.ts` → «GMT+3»,
  «GMT+5:30», «GMT» (the site's own fallback when a zone has no name). Rendered in `InterfaceSection` as a
  caption row under the card, inside `<Hint>` (text diet: an explanation of where times come from).
- `dict.interface.hints.hint` changed («Короткие пояснения под формами и кнопками на всех страницах.») —
  arrives with the sync.
- **Prefs owner** (owner 09.12.2026: «на общем компьютере ребёнок получал настройки родителя») — see §3.8.

### 2.14 Confirmed unchanged (the app already matches)

- **API denial.** The site now answers a missing/expired session with **401** and a signed-in user without the
  role with **403** (`lib/api-auth.ts` `apiAuthFailureStatus(user): 401 | 403`, owner 09.12.2026); a foreign
  resource stays 404. `src/mock/rules/auth.ts` already does exactly this (`401 sessionExpired`,
  `403 unauthorized` / `developerRightsRequired`, foreign → 404). Confirmed.
- **Back.** `components/history-back-link.tsx` goes back through history, else to a fallback; the app's
  `useAppNavigation().back` (`router.canGoBack() ? back() : goHome()`) already does. Confirmed.
- **Menu closes on item click / focus trap / logout spinner** — the dock and sheets already behave so.
- **Realtime kinds** — `lib/dashboard-realtime.ts` unchanged; new emitters only (§3.6).
- **Student access to `/teacher/students/[id]` by a DEVELOPER** (`d126460`) — already in 92 (developer opens
  the card from «Аккаунты»).

### 2.15 Page entrance: one animation per screen **[CODE]** `.ui-page` (`b565544`, `40ab696`)

The site replaced the hand-placed `.ui-stagger-*` / `.ui-enter` uses with one platform-wide page entrance:
`.ui-page` on the student and staff layout wrappers cascades the page's **top-level blocks** (header, search
panel, sections) with `ui-enter-item` — opacity 0 → 1, translateY 10 px → 0, 240 ms spring, delay
`index × 45 ms`, index capped at 6 — **only on mount** (changing filters does not replay it); rows of a list
under a filter get no cascade; `.ui-no-enter` opts a block out (loading skeletons, so the entrance does not
play twice); `.ui-page-static` keeps the shared section-title switch still (`app/globals.css` A01). Reduced
motion → none. **[DECISION] here — mapping:** `Screen` (`src/ui/screen.tsx`) wraps each direct child of its
content in the existing `Enter` primitive (it already implements exactly this cascade: 45 ms stagger, cap 6,
offset 10, reduced motion) on first mount only; a new prop `enter={false}` opts a screen out, and
`LoadingState` / `LoadFailure` children are not wrapped (the `.ui-no-enter` rule). The header
(`ShellAppBar` / `DetailAppBar`, incl. `SectionTitleSwitch`) is outside the content and never animates
(`.ui-page-static`). The manual `Enter` cascades in `TeacherHomeScreen`, `StudentHomeScreen`,
`StudentInfoScreen` and `credentials-sheet` are removed — the page cascade replaces them; rows never cascade.
Sheets keep their own slide.

### 2.16 Transliteration in search **[CODE]** `lib/translit.ts`, `lib/student-list.ts` (owner 09.12.2026)

«Поиск ученика понимает раскладку и транслит»: `studentSearchVariants(query)` now also returns the Cyrillic
readings of a Latin word and the Latin reading of a Cyrillic word. Re-port `studentSearchVariants` in
`src/domain/student-list.ts` and add `src/domain/translit.ts` (§3.4). Every search built on it (students list,
accounts, calls, journal) gets it for free. Site tests: `tests/translit.test.ts`,
`tests/student-list.test.ts` («алёна» → `["алена","fk\`yf","alena"]`; «ilya.p2» → `["ilya.p2","шднфюз2"]`).

---

## 3. Added

### 3.1 Types (`src/api/types`)

`primitives.ts`:

```ts
export const NOTIFICATION_TYPES = [
  "homework-assigned", "homework-checked", "lesson-cancelled",
  "lesson-scheduled",       // ★ a lesson was set for the student or moved
  "lesson-join-decided",    // ★ the leader let the student into a running open lesson, or declined
  "parent_call_due", "dev_errors", "dev_ai_budget_warn", "dev_ai_budget_out", "dev_stale_checks",
  "dev_storage", "broadcast",
] as const;
```

`shared.ts` `NotificationParamsByType`:

```ts
/** Auto-titled lessons carry subject + flag so the title is rebuilt in the reader's locale and zone. */
type LessonTitleParams = { title: string; autoTitle?: true; subject?: Subject };

"homework-assigned":
  | { variant: "assigned"; …unchanged }
  | { variant: "edited"; topic: string | null; topicCount: number; added: number; removed: number;
      /** ✎ codes of the added / removed numbers («204, 205»), by homeworkNumbersLabel; absent on old rows. */
      addedNumbers?: string | null; removedNumbers?: string | null;
      deadlineAt: IsoDateTime | null }
  | { variant: "deadline"; …unchanged };
"lesson-cancelled": LessonTitleParams & { startsAt: IsoDateTime };                                 // ✎
"lesson-scheduled": LessonTitleParams & { startsAt: IsoDateTime; variant?: "moved" };              // ★
"lesson-join-decided": LessonTitleParams & { decision: JoinDecision; startsAt?: IsoDateTime };    // ★
```

`JoinDecision` (`"approve" | "decline"`) already exists. No other type changes in the shell.

### 3.2 ApiClient deltas (relative to the current `src/api/client.ts`)

No new or removed shell methods. One behavioural change:

```ts
/** ✎ `GET /notifications` · S T D · items may now be of type "lesson-scheduled" / "lesson-join-decided";
 *  homework items link to the card; lesson titles in text are rendered in the session locale + device zone. */
listNotifications(): Promise<NotificationList>;
```

### 3.3 Error codes

None new for the mobile contract. **[PROPOSAL]** for the future `HttpApiClient`: an unknown `/api/**` path
answers JSON `404 { code: "apiNotFound" }` with `dict.apiCommon.apiNotFound` (`app/api/[...path]/route.ts`);
`HttpApiClient` maps an unknown code to `ApiError` as today, so nothing changes in screens. The eight
`apiCommon.whiteboard.*` codes belong to `93-sync-board`.

### 3.4 Pure rules to port 1:1 into `src/domain` (and shared logic files)

| Site file | Mobile file | Exported (signatures as on the site unless [MOBILE]) | Site test |
|---|---|---|---|
| `lib/notification-text.ts` | `src/domain/notification-text.ts` (re-port) | `NOTIFICATION_TYPES` (+2), `homeworkNumbersLabel(ids, numbers)`, `renderNotificationText(type, params, locale, zone)`, `notificationTextFor(row, locale, zone)`, `legacyNotificationTitle(title, locale)`, `sanitizeNotificationParams(params)` | `tests/record-text.test.ts` (notification part) |
| `lib/auto-title.ts` | `src/domain/auto-title.ts` (re-port) | `LessonTitleTexts`, `lessonAutoTitle(input, texts, locale, zone)`, ★ `lessonDisplayTitle(lesson, texts, locale, zone)` (+ the unchanged homework label helpers) | `tests/auto-title.test.ts` |
| `lib/lesson-schedule-notice.ts` | ★ `src/domain/lesson-schedule-notice.ts` | `type LessonScheduleNotice = "scheduled" \| "moved"`; `type LessonScheduleNoticeInput = { kind: "LESSON" \| "HOMEWORK"; isOpen: boolean; durationMinutes: number; previousStartsAt: Date \| null; startsAt: Date \| null }`; `lessonScheduleNotice(input, now = Date.now()): LessonScheduleNotice \| null` — null unless a LESSON with a valid `startsAt`; null when `deriveScheduledLessonStatus({ startsAt, durationMinutes, status: "PLANNED" }, now) === "FINISHED"`; no previous time → `isOpen ? null : "scheduled"`; same instant → null; else `"moved"` | `tests/lesson-schedule-notice.test.ts` |
| `lib/char-counter.ts` | ★ `src/domain/char-counter.ts` | `CHAR_COUNTER_REMAINING_SHARE = 0.2`; `isCharCounterVisible(length, max): boolean` (false for non-finite or ≤ 0 max; `max - length < max * 0.2`); `charCounterText(length, max): string` → `${min(length,max)} / ${max}` | `tests/char-counter.test.ts` |
| `lib/datetime-picker-value.ts` | ★ `src/domain/datetime-picker-value.ts` | `formatPickerValue(date, withTime = true)`, `parsePickerValue(value): { date; hasTime } \| null`, `pickerTimeMissing(value)`, `pickPickerDay(day, current, requireTime)`, `pickPickerTime(current, { hours?, minutes? }, requireTime, now)`, `pickPickerToday(current, requireTime, now)`, `isPickerDayBeforeToday(day, now)`, `PICKER_MINUTE_STEP = 5`, `PICKER_DEFAULT_HOUR = 18`, `pickerValueInPast(value, now)`, `pickerMinuteOptions(selectedMinute \| null)`, `pickerSlotInPast(day, hour, minute, now)`, `pickerHourDisabled(day \| null, hour, now)`, `pickerHourAnchor(day \| null, now)`, `bumpPickerValueToFuture(value, now)` | `tests/datetime-picker-value.test.ts` |
| `lib/person-name.ts` | ★ `src/domain/person-name.ts` | `type NameGender = "female" \| "male"`; `guessNameGender(fullName: string): NameGender \| null` (surname endings on words ≥ 4 letters, male names in -а, unisex list, then first-name ending) | `tests/person-name.test.ts` |
| `lib/translit.ts` | ★ `src/domain/translit.ts` | `latinToCyrillicVariants(word): string[]` (≤ 8, `[]` unless `/^[a-z]{2,}$/`), `cyrillicToLatin(word): string \| null` (uses `transliterateRuToLatin` from `src/domain/password-generate.ts`) | `tests/translit.test.ts` |
| `lib/student-list.ts` | `src/domain/student-list.ts` | ✎ `studentSearchVariants(query)` adds translit variants | `tests/student-list.test.ts` (changed cases) |
| `lib/stable-list.ts` | ★ `src/domain/stable-list.ts` | `keepFirstSeenOrder<T>(items, seenOrder, keyOf): T[]`, `rememberOrder<T>(seenOrder, items, keyOf): readonly string[]`, `keepFirstSeenGroup<T, G extends string>(items, seenGroups: ReadonlyMap<string, G>, keyOf, naturalGroup): Map<G, T[]>`, `rememberGroups(seenGroups, grouped, keyOf)` | `tests/stable-list.test.ts` |
| `lib/list-toolbar-values.ts` | `src/components/list-toolbar/logic.ts` | `splitMultiValue`, `toggleMultiValue`, `isMultiOptionActive` (§2.12) | (none on the site; write `tests/list-toolbar-logic.test.ts` cases) |
| `lib/interface-prefs.ts` | ★ `src/services/preferences/prefs-owner.ts` (pure, no RN import) | `PREFS_OWNER_STORAGE_KEY = "shbz-prefs-owner"`, `type PrefsOwnerAction = "keep" \| "claim" \| "reset"`, `resolvePrefsOwnerAction(storedOwner: string \| null, userId: string)`; [MOBILE] `applyPrefsOwner(storage: { getItem; setItem; removeItem } (async), userId): Promise<boolean>` resets `themeMode` + `hints` only (no legacy `tutorflow-*` keys in the app) | `tests/interface-prefs.test.ts` |
| `lib/utils.ts` | `src/domain/dates.ts` | ✎ `formatDate` (numeric day), ★ `formatDateWithTime(value?, locale?, zone?)`, ★ style `weekdayDayMonthTime` | `tests/utils.test.ts` (date part) |
| `lib/time-zone.ts` `timeZoneLabel` | `src/domain/time-zone.ts` | [MOBILE] ★ `zoneOffsetLabel(zone: DisplayZone, at?: number): string` (§2.13; `Intl` names not ported) | `tests/time-zone.test.ts` (offset part only) |

`compareHomeworkNumbers(left, right)` is already in `src/domain/numbers.ts`.

### 3.5 Shared UI (`src/ui`, `src/components`)

1. **Char counter** (owner 09.12.2026 №28: «поле с maxLength молча переставало принимать буквы»).
   ★ `src/ui/char-counter.tsx` `CharCounter({ length, max })` — `charCounterText` in the `caption` style
   (12, tabular figures), `theme.colors.textMuted`; at the limit the error text colour. `TextField` and
   `TextArea` render it **automatically** when `maxLength` is set and `isCharCounterVisible`, in the label row's
   right slot (`labelAside` / the TextArea label row); an explicit `labelAside` wins. This is the design doc's
   «counters appear when 80 % of the limit is used» — nothing else to do per screen. The site shows it on: the
   account and student create names, homework AI edit, AI pick, lesson title, solo compose, student AI profile
   (300), number note (240), homework title (200), plan create — the app's fields with `maxLength` get it in
   one place.
2. **DateTimeField** props `requireTime`, `disablePastDays`, `mode`, `minDay`, `maxDay` (§2.11).
3. **ListToolbar** `multiple` groups (§2.12).
4. **Stable lists** — ★ `src/components/stable-list/use-stable-order.ts`:
   `useStableOrder<T>(items, keyOf, resetKey: string): T[]` and
   `useStableGroups<T, G extends string>(items, keyOf, naturalGroup, resetKey): Map<G, T[]>` over the domain
   helpers (a ref holds the seen order; a new `resetKey` — scope, query, filters joined `"|"`, as the site's
   remount key — starts fresh). Owner rule 09.12.2026 «строка не прыгает, пока на неё смотрят»: users are the
   teacher's homework review list (groups) and the calls list (order) — owners teacher-students / calls.
5. **Icons** — add to `scripts/build-lucide-icons.mjs` `ICONS` (then regenerate `src/ui/internal/generated/**`).
   The site added these glyphs to `components/icon.tsx` (board tools and the photo crop):

   | App name | Lucide glyph | Site name |
   |---|---|---|
   | `rotateCw` | `rotate-cw` | `rotate-cw` (photo crop) |
   | `pen` | `pen` | `pen` |
   | `highlighter` | `highlighter` | `highlighter` |
   | `eraser` | `eraser` | `eraser` |
   | `hand` | `hand` | `hand` |
   | `select` | `mouse-pointer-2` | `pointer` (select arrow) |
   | `laser` | `wand` — **[DECISION] here:** Lucide has no laser pointer; `wand` (stick + rays) is the nearest shape. **CORRECTION (test people, round 8): `laser`** — the installed `lucide-static` has it (a point with rays and a beam), and seven of them took the wand for magic | `laser` |
   | `type` | `type` | `type` |
   | `undo` | `undo-2` | `undo` |
   | `redo` | `redo-2` | `redo` |
   | `unlock` | `lock-open` | `unlock` |
   | `maximize` | `maximize` | `maximize` |
   | `square` | `square` | `square` |
   | `circle` | `circle` | `circle` |
   | `diamond` | `diamond` | `diamond` |
   | `triangle` | `triangle` | `triangle` |
   | `line` | `slash` | `line` |
   | `arrowUpRight` | `arrow-up-right` | `arrow-up-right` |

   Already in the app: `lock`, `minus`, `file` (`file-text`), `grid`, `help`, `chevronRight`. Which of these the
   board uses, and where, is `93-sync-board`'s call; the set is shared so it is added once here.

### 3.6 Mock rules

All notification creation keeps going through `ctx.notify.create` (Russian snapshot title/body + params; the
item text is re-rendered for the reader on `listNotifications`).

1. **`lesson-scheduled`** — emitted with `lessonScheduleNotice` (§3.4), href `/student/deadlines`, params
   `{ title, startsAt, autoTitle?: true, subject?, variant?: "moved" }` (`autoTitle`/`subject` only when the
   lesson row is auto-titled), to every participant student; a failure never fails the write
   (`lib/lesson-schedule-notify.ts` swallows it). Where (owner lessons, `src/mock/members/planner.ts`):
   - creating an individual lesson **with** a time → `"scheduled"` (site `app/api/teacher/lessons/route.ts`);
   - changing `startsAt` of a lesson (reschedule, `PATCH /teacher/lessons/{id}`) → `lessonScheduleNotice` with
     `previousStartsAt` → `"scheduled"` / `"moved"` / nothing; an open lesson notifies its signed-up students
     only on a move;
   - a finished-by-schedule lesson never notifies.
2. **`lesson-join-decided`** — `decideJoinRequest(lessonId, requestId, decision)` notifies the student:
   params `{ title, decision, startsAt?, autoTitle?: true, subject? }`, href approve → `/student/lesson`,
   decline → `/student/deadlines` (site `app/api/teacher/lessons/[lessonId]/join-requests/[requestId]/route.ts`).
3. **`lesson-cancelled`** — params gain `autoTitle: true, subject` for auto-titled lessons
   (`src/mock/members/planner.ts:1254`).
4. **Homework links** — `src/mock/rules/homework-issue.ts:202–211`, `src/mock/members/teacher-students.ts:682–691`
   and `:1302–1310`: href `/student/homeworks/${assignmentId}`. The edited variant adds
   `addedNumbers` / `removedNumbers` = `homeworkNumbersLabel(ids, numbersOfTheTopics)`.
5. **Realtime simulation** — unchanged event kinds on the mock event bus, emitted on the mock clock after the
   write commits. New emissions (owner lessons, mirrored from the site): finishing a lesson publishes
   `lesson-activity` with `studentId` to each participant (`63d4e00`); creating a lesson with a time publishes
   a per-student `lesson-activity` and `schedule-changed`; a reschedule publishes `lesson-activity`,
   `schedule-changed` and per-student `lesson-activity`. The app's invalidation map already refreshes the bell
   on each (§2.9).
6. **Lesson titles on read** — ★ `ctx.titles.lesson(row: Pick<Lesson, "title" | "autoTitle" | "subject" | "startsAt" | "kind">): string`
   on `MockContext` (`src/mock/context.ts`) = `lessonDisplayTitle(row, dict(core.locale()).lessonTitle, core.locale(), DEVICE_ZONE)`;
   every member that puts a lesson `title` into a DTO calls it (§2.3).
7. **Login blocked** — `login` returning `429 rateLimited` writes the audit row `auth.login_blocked` (template
   `auth.login.blocked`), throttled to one per 10 mock minutes per login (§2.10).

### 3.7 Fixtures

`FIXTURES_REVISION` +1 (currently `6` in `src/mock/fixtures/index.ts`; bump once for the whole 93 sync if the
other areas bump too). `src/mock/fixtures/notifications.ts`:
- the demo student gets one `lesson-scheduled` (individual lesson tomorrow 18:00, auto-titled, `subject: "MATH"`),
  one `lesson-scheduled` with `variant: "moved"`, one `lesson-join-decided` approve (read);
- the edited homework row carries `addedNumbers` / `removedNumbers`; every homework row links to its card;
- the `lesson-cancelled` row carries `autoTitle: true, subject` (its stored title stays the `SCHOOL_ZONE` ru
  snapshot, so the en reader sees «Maths, …»);
- builders use `dict.lessonTitle` instead of `dict.apiPlanner.lessons` (`src/mock/fixtures/builder.ts:242`).

### 3.8 Interface preferences belong to a user **[DECISION] owner 09.12.2026**

On sign-in (and on app start with a session) the session provider calls
`applyPrefsOwner(preferencesStorage, user.id)` before the first authenticated screen renders: no stored owner →
claim; same user → keep; another user → reset `themeMode` to `system` and `hints` to the default, then claim.
The language is not reset (as on the site). **[DECISION] here:** the app-only device switches
(`shbz-app-device`: biometric lock, reminders) are not reset — they belong to the phone; the reminders
themselves are rebuilt from the signed-in user's data anyway. Key: `shbz-prefs-owner` in the same storage as
the other preferences (not secure storage: it is a user id, not a secret).

CORRECTION (102 · 1.4), owner 02.01.2027: a pupil who has done nothing yet gets the hints on by himself, once, while nobody has chosen on this phone (`<NewcomerHints />`). Who has put them away here is remembered by his id, in
`shbz-hints-refused`, which a change of owner does not clear.

### 3.9 Screens and navigation

No new `ScreenId`, route or dock item in the shell. Changes: `studentTarget` resolves `/student/lesson`
(§2.2); the student dock label «Занятие» (§2.5); the student bell row of `lesson-join-decided` opens
`student.lesson`. The board's route and its placement are `93-sync-board`'s.

---

## 4. Not ported (one-line reasons)

- **Navigation progress bar** (`components/navigation-progress.tsx`, `GIVE_UP_MS 12000`, `DONE_MS 400`) — a web
  page-load indicator; app transitions are native and data loading is per screen.
- **Focus trap** (`lib/focus-trap.ts`, `trapFocusTarget`) and **skip link** (`dict.common.skipToContent`) —
  keyboard-only web accessibility; native modals/sheets trap focus themselves.
- **Burger menu / compact student tabs at ≥ 1024 px** (`data-nav="compact"`) — the app has the dock.
- **Keyboard «/» hint** (`dict.numberSearch.hintKey`, `.shbz-keyboard-only`) — no keyboard shortcut on a phone.
- **`documentAwareDenial`, `isDocumentNavigation`, `deniedDocumentPath`** — PDF opened in a browser tab; the app
  opens files in the in-app viewer.
- **`nulGuardVerdict` / `%00` → 404/400, middleware for `/board`** — server request hygiene.
- **`InAppNavigationTracker`** — the app's back already knows its own history.
- **`lib/picker-popover-position.ts`** — web popover placement; native pickers place themselves.
- **`splitTitleTail` / `TitleWithDot`** — the app's screen titles have no trailing dot (design doc header).
- **Staging, Telegram bot and alerts, server monitor, Prisma fixes, Next/sharp upgrades** — infrastructure.
- **`dict.interface.timeZone` zone *name*** — needs `Intl` time-zone names; the app shows the offset (§2.13).
- **`dict.login.loginPlaceholder` as a visible placeholder** — one name per field (§2.10).

---

## 5. Checklist — mobile files

Shell / shared (this area):

- [ ] `npm run sync:i18n -- <site repo>` → `src/lib/i18n/**` (13 files changed, `whiteboard.ts` new).
- [ ] `src/api/types/primitives.ts` — `NOTIFICATION_TYPES` +2.
- [ ] `src/api/types/shared.ts` — `NotificationParamsByType` (§3.1).
- [ ] `src/api/client.ts` — doc comment of `listNotifications` (§3.2).
- [ ] `src/domain/notification-text.ts` — re-port (§2.1).
- [ ] `src/domain/auto-title.ts` — re-port with `LessonTitleTexts`, `lessonDisplayTitle` (§2.3).
- [ ] `src/domain/dates.ts` — `"date"` numeric day, `formatDateWithTime`, `weekdayDayMonthTime` (§2.4).
- [ ] `src/domain/time-zone.ts` — `zoneOffsetLabel` (§2.13).
- [ ] New: `src/domain/lesson-schedule-notice.ts`, `char-counter.ts`, `datetime-picker-value.ts`,
      `person-name.ts`, `translit.ts`, `stable-list.ts`; `src/domain/student-list.ts` `studentSearchVariants`.
- [ ] `src/services/preferences/prefs-owner.ts` + the call in `src/providers/session-provider.tsx` (§3.8).
- [ ] `src/navigation/targets.ts` — `studentTarget` `lesson` (§2.2).
- [ ] `src/ui/char-counter.tsx`; `src/ui/text-field.tsx` / `text-area.tsx` auto counter (§3.5).
- [ ] `src/ui/date-time-field.tsx`, `src/ui/internal/date-time.ts`, `date-time-picker-body(.web).tsx` (§2.11).
- [ ] `src/components/list-toolbar/logic.ts` + the toolbar sheet: `multiple` (§2.12).
- [ ] `src/components/stable-list/use-stable-order.ts` (§3.5).
- [ ] `src/ui/screen.tsx` one entrance; remove manual `Enter` cascades (§2.15).
- [ ] `src/ui/logo.tsx` brand from `dict.brand` (§2.7).
- [ ] `scripts/build-lucide-icons.mjs` + regenerate `src/ui/internal/generated/**`; `src/ui/icon.tsx` names (§3.5).
- [ ] `src/i18n/mobile/shell.ts` — «занятие», «срок», biometric prompt (§2.5, §2.7).
- [ ] `src/screens/shell/ShellActions.tsx` — `ariaUnreadForms` (§2.9).
- [ ] `src/screens/shell/NumberSearchScreen.tsx` — `studentInvalid`, `studentFormat` (§2.8).
- [ ] `src/screens/shell/LoginScreen.tsx` — `accessibilityHint` = `loginPlaceholder` (§2.10).
- [ ] `src/screens/shell/settings/InterfaceSection.tsx` — time zone line (§2.13).
- [ ] `src/i18n/i18n-provider.tsx` / `app-providers.tsx` — invalidate queries when the zone offset changed (§2.3).
- [ ] `src/mock/context.ts` — `ctx.titles.lesson` (§3.6.6); `src/mock/members/shell.ts` — login-blocked audit (§3.6.7).
- [ ] `src/mock/rules/homework-issue.ts`, `src/mock/members/teacher-students.ts` — homework hrefs and edited
      params (§3.6.4).
- [ ] `src/mock/fixtures/notifications.ts`, `builder.ts`, `index.ts` (`FIXTURES_REVISION`) (§3.7).

Handed to other owners (must land in the same sync or the app does not compile): every row of §1.2 «Other
owners»; `lesson-scheduled` / `lesson-join-decided` / `lesson-cancelled` emission and lesson realtime
emissions in `src/mock/members/planner.ts` (lessons, §3.6.1–3, §3.6.5); `ctx.titles.lesson` at every lesson
DTO (all owners); `DateTimeField` props at the lesson start and deadline fields (lessons, teacher-students);
`useStableOrder` / `useStableGroups` in the review list and calls list (teacher-students); `numberSign` uses;
«урок» → «занятие» in each area's `src/i18n/mobile/*.ts`; `guessNameGender` in `student-row-details.ts`
(teacher-students).

---

## 6. Tests (`tests/*.test.ts`, pure logic)

Port from the site (adapt imports; `DisplayZone` instead of IANA names — `SCHOOL_ZONE` for Moscow,
`fixedOffsetZone(420)` for Novosibirsk):

| Site test | Mobile test |
|---|---|
| `tests/record-text.test.ts` (notification cases) | ★ `tests/domain-notification-text.test.ts` |
| `tests/auto-title.test.ts` | `tests/domain-auto-title.test.ts` (update to `dict.lessonTitle`, add `lessonDisplayTitle`) |
| `tests/lesson-schedule-notice.test.ts` | ★ `tests/domain-lesson-schedule-notice.test.ts` |
| `tests/char-counter.test.ts` | ★ `tests/domain-char-counter.test.ts` |
| `tests/datetime-picker-value.test.ts` | ★ `tests/domain-datetime-picker-value.test.ts` |
| `tests/person-name.test.ts` | ★ `tests/domain-person-name.test.ts` |
| `tests/translit.test.ts` | ★ `tests/domain-translit.test.ts` |
| `tests/student-list.test.ts` (changed cases) | `tests/domain-student-list.test.ts` (extend) |
| `tests/stable-list.test.ts` | ★ `tests/domain-stable-list.test.ts` |
| `tests/interface-prefs.test.ts` | ★ `tests/prefs-owner.test.ts` |
| `tests/utils.test.ts` (dates) | `tests/domain-dates.test.ts` (extend: numeric day, `formatDateWithTime`, `weekdayDayMonthTime`) |
| `tests/time-zone.test.ts` (`timeZoneLabel`) | `tests/domain-time-zone.test.ts` (extend with `zoneOffsetLabel` only) |
| — | ★ `tests/list-toolbar-logic.test.ts` (`splitMultiValue`, `toggleMultiValue`, `isMultiOptionActive`, `chipsOf` with a multiple group) |
| — | `tests/nav-targets.test.ts` (extend: `/student/lesson`, `/student/homeworks/{id}` for STUDENT) |
| — | `tests/mock-shell.test.ts` (extend: edited body with codes, join-decided and scheduled rendered in en with an auto-title, href → target) |

Not ported: `tests/focus-trap.test.ts`, `tests/document-request.test.ts`, `tests/request-nul-guard.test.ts`,
`tests/picker-popover-position.test.ts`, `tests/title-tail.test.ts` (§4).

---

## 7. Added by the completeness pass

Items found by walking every site commit `dbab757..af41b25` against the six 93 files. Same markers.

### 7.1 File id from a route param — re-port `lib/file-access.ts` **[CODE]** `lib/file-access.ts`, `app/files/[fileId]/route.ts` (`856bb29`)

- New pure rule, add to `src/domain/file-access.ts` (header unchanged, «Ported from the site»):
  `const MAX_FILE_ID_LENGTH = 128;` and
  `export function isPlausibleFileId(fileId: string): boolean` =
  `fileId.length > 0 && fileId.length <= MAX_FILE_ID_LENGTH && !/[\u0000-\u001f\u007f]/.test(fileId)`.
  The site answers `/files/%00` with 404 before the database (it used to be a 500).
- **[MOBILE]** Every route is a deep link and the viewer reads file references from its URL:
  `fileViewerFilesParam` (`src/navigation/routes.ts`) drops an entry whose `id` fails `isPlausibleFileId`
  (as it already drops malformed entries). The mock files rule (`src/mock/rules/files.ts`, `canRead` /
  `readable` and the download path) answers an implausible id as a missing file (`404`, the existing not-found
  code of the caller) without a store lookup.
- Test: extend `tests/domain-file-access.test.ts` with the
  site's new case in `tests/file-access.test.ts` (cuid and `seed-theory-file_1` true; `"\u0000"`,
  `"abc\u0000def"`, `"abc\ndef"`, `"\u007f"`, `""` false; 128 × «a» true, 129 false); extend
  `tests/shell-routes.test.ts` — `fileViewerFilesParam` drops an id with a NUL.

### 7.2 Number search «not found» is no longer a 404 on the site **[CODE]** `app/api/student/homeworks/find-number/route.ts`, `app/api/teacher/topics/find-number/route.ts` (`29ce96d`, `1472c68`)

- The site now answers a number that is not in the bank with **200** `{ found: false, error }`
  (`dict.apiStudent.findNumber.notFound` / `dict.apiCommon.numberNotFound`) instead of `404` — «штатный ответ
  поиска, а не ошибка адреса» (only to keep the browser console clean).
- **[DECISION] completeness pass:** the mobile contract keeps `shell.findNumber` rejecting
  `404 numberNotFound` with the same localised message. `NumberSearchScreen` already shows the message as
  the inline line under the field (`numberSearchErrorText`), so nothing changes for the user and
  `NumberFindResult` keeps its shape. **[PROPOSAL]** the HTTP server may map `{ found: false }` to that 404.

### 7.3 Existing mobile tests that assert old site texts (break after `npm run sync:i18n`, no code change)

Found by running the current test suite against the new site dictionaries. Only the expectation changes;
the code change, where one is needed, is already specified in the section named.

| Test | Old expectation → new | Owner / spec |
|---|---|---|
| `tests/shell-routes.test.ts:518` («labels the dock with the site's lower-case section names») | `'урок'` → `'занятие'` (`dict.nav.student.lesson`) | shell §2.5 |
| `tests/domain-mobile-additions.test.ts:184` («takes labels from the dictionary in the interface language») | `'Решен с первого раза'` → `'решено'` (`dict.status.GREEN.label`; also `shortLabel` «Решено», YELLOW «с ошибками», RED «не решено») | shell §2.6 / student §2.3 |
| `tests/domain-record-text.test.ts:22` (`renderAuditText` verdict and progress codes) | `'… Без отметки → Решил. Статус изменён'` → `'… → Решено. …'` (`dict.progress.statuses`) | developer §7.1 |
| `tests/domain-record-text.test.ts` (`renderNotificationText` homework notifications) | the edited body is rebuilt from `addedNumbers` / `removedNumbers` / `deadlineAt` (`bodyEdited*` keys are gone) | shell §2.1 |
| `tests/domain-teacher-attention.test.ts:261` | `"1 номер с урока на\u00a0проверку"` → `"1 номер с занятия на\u00a0проверку"` (`teacherHome.attention.reviewLessonForms`; the site test changed the same way in `91b9ce3`) | teacher-students §7.1 |
| `tests/teacher-card.test.ts:630` (`overviewLessonResult(...).startsWith("решил 2")`) | the «Занятия» fact reads the new genderless `students.about.*` keys (`lessonValue` is gone) | teacher-students §2.7 |

All mock-backed tests fail at fixture build until `lessonAutoTitle` reads `dict.lessonTitle`
(shell §1.2 / lessons §1.8) and `renderNotificationText` is re-ported (§2.1); after those two changes the
mock tests that compare rendered site texts must be re-checked against the new wording («занятие», «ты»,
status words) — expectations only.

### 7.4 Wording-only dictionary namespaces (no code change; listed so every changed namespace is named)

They change with the resync and need no screen work: `dict.apiStudent.{findNumber, homeworkChecks,
homeworkSubmissions, lesson, lessonJoinRequest, lessonSignup, lessonSubmissions, topicStatus, upload}`
(«ты», «занятие»; `topicStatus.statusReadOnly` now equals the status hint «Отметки ставит автопроверка по фото,
учитель может их поправить.»), `dict.student.{check, checkErrors, solutionFiles, pdf}` («ты»),
`dict.progress.{sources, decisions}`, `dict.topics.lib.history.openLesson`, `dict.students.{lessons.status,
lessons.howSolved, lessonResult.aria, review.hideDiagnostics}`, `dict.teacherHome.{next.backToLesson,
next.emptyText, attention.reviewLessonForms}`, `dict.audit.actors.lessonAutoFinish` (see developer §7.1),
`dict.notifications.lessonCancelled.body`, `dict.planner.lessonBoard.mainPart` («Основные задания»),
`dict.numberSearch.aria`.
