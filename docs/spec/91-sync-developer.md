# 91 — Sync: developer and content (site changes 17.11 → 08.12.2026)

Addendum to the mobile specs `00`–`09` and addenda `90-*`. The site («ШБЗ Школа», repo `shbz-edu`) moved on
after the specs were extracted (≈ 17–24.11.2026). This file maps what changed for the **DEVELOPER role and
content**: the accounts screen, teacher deletion, the developer panel (budgets, queues, actions), statistics,
the journal, the parent-call reminders and lesson leaders set by the developer. It does not edit the files
it corrects.

Markers: **[CODE]** — a fact read from the site code (paths relative to the site repo root);
**[DECISION]** — a choice made here; **[MOBILE]** — exists only in the mobile app / mock.
A line starting with **CORRECTION to `<file>` §x** replaces that statement. For names, shapes, paths and error
codes this file wins over `00`, `04` S9, `06` §1.6/§4.7–4.8/§6.5, `07` §1.9–1.10/§6.6–6.8 and `90-addendum-3`.

**Depends on the sibling sync addenda** (`91-sync-*.md`) for the shared entity changes it only uses:
students are shared (`User.teacherId` gone), groups removed, `Lesson.teacherId` nullable + `Lesson.isOpen` +
`LessonCoTeacher`, `TeacherFavoriteStudent`, `HomeworkAssignment.issuedById`, the lesson open window
(`deriveLessonStatus` 5 min before / 20 min after) and `deriveScheduledLessonStatus`. Where a sibling defines
the same thing, the definitions are the same; nothing here redefines them.

Site sources read: `CLAUDE.md`; `git log --since=2026-11-17`; `app/(dashboard)/teacher/accounts/page.tsx`,
`components/account-list-toolbar.tsx`, `account-students-manager.tsx`, `account-teachers-manager.tsx`,
`account-create-form.tsx`, `actions/account.ts`, `actions/student.ts` (`deleteStudentAction`,
`resetStudentPasswordAction`), `lib/student-list.ts`, `lib/teacher-students.ts`, `lib/student-row-details.ts`,
`app/(dashboard)/teacher/panel/page.tsx`, `components/developer-panel.tsx`, `lib/developer-panel-tabs.ts`,
`actions/developer.ts`, `lib/developer-stats.ts`, `lib/developer-stats-data.ts`, `lib/plan-budget.ts`,
`lib/site-settings.ts`, `app/(dashboard)/teacher/panel/statistics/page.tsx`,
`app/(dashboard)/teacher/statistics/page.tsx`, `lib/teacher-statistics.ts`, `components/teacher-stats-section.tsx`,
`lib/platform-data.ts` (`getDeveloperStatistics`), `app/(dashboard)/teacher/panel/journal/page.tsx` + `export/route.ts`,
`lib/journal-query.ts`, `lib/journal-export.ts`, `components/journal-entry.tsx`, `lib/parent-calls.ts`,
`app/api/notifications/route.ts`, `app/(dashboard)/teacher/calls/page.tsx`, `components/dashboard-nav.tsx`,
`components/students-section-header.tsx`, `app/api/teacher/lessons/[lessonId]/teacher/route.ts`,
`lib/open-lessons-data.ts` (`setLessonLeaders`), `lib/lesson-leaders.ts`, `components/lesson-manage-section.tsx`,
`actions/topic.ts`, `lib/topic-import*.ts`, `lib/number-level.ts`, `scripts/create-developer.ts`, `prisma/seed.ts`,
`prisma/schema.prisma`, dictionaries `students.ts`, `planner.ts`, `records.ts`, `schedule.ts`.

---

## 0. Decisions

- **D1 [DECISION, owner]** The app keeps mock data. Every site behaviour below is imitated by `MockApiClient`.
- **D2 [DECISION, owner]** Dates are **shown** in the device time zone (journal day groups, «занятие 5 дек., 18:00»,
  «ДЗ до 7 дек.», budget reset time, last retention). Rules that the site keeps in Moscow time stay Moscow
  (week buckets of «По учителям», parent-call due days). Consequently the DTOs below carry instants, not
  pre-formatted labels.
- **D3 [DECISION, owner]** Statistics and the journal live **inside the developer panel**, not in the dock.
- **D4 [DECISION]** The mock keeps its developer persona (`dev@example.com`) although the site seed no longer
  creates one [CODE `prisma/seed.ts` creates 1 teacher + 2 students; developers are created by
  `npx tsx scripts/create-developer.ts <email> <password> [name]`]. Creating a developer is a server operation;
  the app never offers it (`createAccount` accepts only STUDENT / TEACHER, as on the site).
- **D5 [DECISION]** Lists that the site pages with `?show=` (accounts: 30 → 300; journal: 50 → 500) keep the
  same `show` contract on mobile («Показать ещё» = refetch with the next `show`), not cursors — counts and
  caps then match the site exactly.

---

## 1. Removed

| # | What | Site fact | Mobile consequence |
|---|---|---|---|
| R1 | Owner teacher of a student (bulk owner change) | [CODE] `account-students-manager.tsx`: «учителя-владельца у них нет»; no owner action left in `actions/account.ts` | `accounts.changeStudentOwners`, `OwnerChange`, `PUT /developer/students/owners`, `400 ownerInvalid`, owner-save bar and the owner picker of the student sheet are deleted |
| R2 | Transfer on teacher deletion | [CODE] `deleteTeacherAction`: lessons and drafts are released, nothing is transferred | `transferToTeacherId`, `409 teacherTransfer`, `transferredStudents` are deleted |
| R3 | One-shot directory | [CODE] the page reads one tab, filtered and capped by `show` | `GET /developer/accounts` → `AccountsDirectory`, `ManagedTeacher.studentCount`, `ManagedStudent.teacherId` are deleted (replaced by §3.2 A1) |
| R4 | `teacherId` in account creation | [CODE] `createAccountAction` reads `role,name,login,password` only | `AccountCreateInput.teacherId`, `CreatedAccount.teacherId` and `404 teacherNotFound` on create are deleted |
| R5 | Teacher deletes a student | [CODE] `deleteStudentAction` → `requireUser(UserRole.DEVELOPER)` | `teacherStudents.deleteStudent` is DEVELOPER-only |
| R6 | Dock items «звонки» and «статистика» of the developer; route `/developer/statistics` | [CODE] `dashboard-nav.tsx`: calls are a page of «Аккаунты», statistics a tab of the panel; `/teacher/statistics` only redirects to `/developer/panel/statistics` keeping `view`, `studentId` | see C10 |
| R7 | Panel figures `checksLastDay`, `lessonQueueLength`, `filesSizeLabel`, `lastRetentionLabel`; chip `chipAi`; tiles `runs24h`, `lessonQueue` | [CODE] `teacher/panel/page.tsx` no longer reads them | `DeveloperPanelStats` is replaced (§3.1) |
| R8 | «Reset budget clears the homework-check budget only» | [CODE] `resetAiDailyBudgetAction` → `resetAiBudgets()` clears all four | `90-addendum-3` §5 retired |
| R9 | Journal pager (`page`, 50 per page), actor `<select>`, `actors` list, free-text action input, table layout, intro card at the top | [CODE] `journal/page.tsx`, `lib/journal-query.ts` | `JournalQuery.page`, `JournalPage` are replaced (§3.1) |
| R10 | Stored lesson status and group name in «По учителям»; «ученики без учителя» | [CODE] `lib/teacher-statistics.ts` | `TeacherLessonEntry.groupName` deleted; `status` becomes derived |
| R11 | Parent-call reminders to teachers | [CODE] `lib/parent-calls.ts` «Получатель — только разработчик»; `/api/notifications` ensures them for DEVELOPER only | the TEACHER branch of `ensureParentCallReminders` is deleted |
| R12 | Header «Статистика / Статистика занятий» of the stats screen | [CODE] stats page renders the panel header (`devPanel.kicker` / `devPanel.title`) | stats screen title = panel title |

Import of topics: **nothing removed or changed** [CODE `git diff` of `lib/topic-import*.ts`,
`app/api/teacher/topic-import` since 17.11 is empty; the panel only gained button icons]. The mobile import
panel (`src/screens/content/shared/import-panel.tsx`, `use-import-panel.ts`) stays as is. Number difficulty is
already gone from the mobile app (no `difficulty` anywhere in `src/`).

---

## 2. Changed

### C1 Accounts screen — one list with tabs, search, filters, portions [CODE]

`/developer/accounts`, `requireUser(DEVELOPER)`. Order: list first, then «Новый аккаунт» (create form).

- **Tabs** «Ученики» / «Учителя» (`?role=teachers`; students = no param) with total counts (all users of the
  role, independent of search). Switching the tab **keeps the search**, drops the other tab's filters
  (`clears: ["activity","hw","lessons"]`), resets `show`.
- **Search** (`?q=`, ≤ 80 chars after `normalizeSingleLineText`) inside the current tab — `resolveUserSearchWhere`:
  every word of the query (`studentSearchWords`: lower case, split on spaces) must occur in the **name**
  (lower case, ё → е) **or the login** (lower case); a word typed in the wrong keyboard layout also matches
  (`studentSearchVariants`: «fyz» ↔ «аня»; digits `@ _ - .` are layout-neutral). Placeholder
  `directory.searchStudents` «Найти ученика» / `searchTeachers` «Найти учителя»; with a query the toolbar shows
  `toolbar.found` «Найдено: {n}».
- **Filters** (`parseAccountListFilters`; parameters of the other tab are ignored):
  - students — `activity=active` (a `ProgressStatusEvent` in the last **7** days) | `inactive` (none in the last
    **14** days); `hw=has` | `none` (a `HomeworkAssignment` with `deadlineAt ≥ now`);
  - teachers — `lessons=has` | `none` (`teacherLessonsFilterWhere`): the teacher leads or co-leads a
    `kind = LESSON`, `finishedAt = null` lesson with `startsAt ∈ [now − 240 min, now + 7 d]`
    (`upcomingLessonStartWindow`). Labels `directory.lessons` «Занятия»: `lessonsAny` «Любые»,
    `lessonsHas` «Ведёт занятия на неделе», `lessonsNone` «Нет занятий на неделе»;
  - both — `sort=name` (default; name asc, then id) | `new` (createdAt desc, then id).
- **Portion**: `show` = 30 by default, «Показать ещё» +30, cap **300** (`STUDENT_LIST_STEP`, `STUDENT_LIST_MAX`,
  `nextStudentListShow`). The toolbar count is `found` (matching rows).
- **Empty states**: no users of the role → `studentsManager.empty` / `teachersManager.empty`; with a query →
  `notFound` «Никого не нашли.» + `notFoundHint`; with filters → `toolbar.emptyTitle` + `directory.filteredEmptyHint`.
- **Student row**: name, login (copyable), muted details «ДЗ до {date} · занимался {when}»
  (`lib/student-row-details.ts`: nearest `deadlineAt ≥ now` as day + short month; last `ProgressStatusEvent`
  as «сегодня» / «вчера» / «{n} дней назад» by calendar days of the viewer). Actions: reset password, delete
  (confirm `studentsManager.deleteTitle` «Удалить ученика?» + `list.deleteBefore`«{name}»`list.deleteAfter`).
  The name links to the student's page (`/developer/students/{id}`).
- **Teacher row**: name (not a link), login, details `plural(lessonCount, teachersManager.lessonForms)` or
  `noResources` «Без занятий», then ` · ` + `directory.nextLesson` «занятие {date}» (nearest `kind = LESSON`,
  `finishedAt = null` lesson led or co-led with `startsAt ∈ [now, now + 60 d]`, format day + short month +
  HH:mm). `lessonCount` = `_count.lessonsTaught` = **all** `Lesson` rows with `teacherId` = the teacher (lessons
  **and** homework drafts; co-led lessons not counted). Actions: reset password, delete (C2).
- Header: title `students.accounts.title`, and next to it the muted title `planner.calls.title` that opens
  `/developer/calls` (`StudentsSectionHeader`, «Аккаунты» and «Звонки» are one section).

**CORRECTION to `04-teacher-students.md` S9** — read S9 as C1 + C2 + C3; the owner column, the owner bulk
editor, the «unattributed» filter and the transfer picker do not exist.

### C2 Teacher deletion — lessons stay, nobody inherits students [CODE `actions/account.ts` `deleteTeacherAction`]

One transaction: (1) every lesson where the teacher is primary **and** has other co-teachers → the earliest
other co-teacher (`LessonCoTeacher.createdAt` asc, then `teacherId` asc) becomes primary and their co-teacher
row is removed; (2) remaining lessons/drafts with `teacherId` = teacher → `teacherId = null`
(`releasedLessons` = that count); (3) `StoredFile.uploadedById` of the teacher → the acting developer;
(4) user deleted (cascade: sessions, favorites, co-teacher rows; `SetNull`: `ParentCallLog.teacherId`,
`HomeworkAssignment.issuedById`). Audit `teacher.delete` with text `teacher.deleted_lessons_kept`
`{ name, count: releasedLessons }`, `meta.releasedLessons`. Realtime `students-changed` + `schedule-changed`.
Dialog: `teachersManager.heading` «Удалить учителя «{name}»?», `description`; when `lessonCount > 0` the line
`lessonsStay` with `{lessons}` = `plural(lessonCount, lessonForms)`; when `testCount > 0` the red cascade
warning `cascadeBefore` + `plural(testCount, testForms)` + `cascadeAfter`. No type-to-confirm.

**CORRECTION to `00` §2.9** — `DELETE /developer/teachers/{teacherId}` takes no query and returns
`{ ok: true; releasedLessons: number }`; errors `404 teacherNotFound`, `500 deleteFailed`.

### C3 Student account actions [CODE `actions/student.ts`]

**CORRECTION to `00` §2.8** — `DELETE /teacher/students/{studentId}`: **D only** (T → `403 developerRightsRequired`).
`POST /teacher/students/{studentId}/password`: **T any · D any** (students are shared), 20 / 10 min.

### C4 Panel «Статус» and the chips [CODE `teacher/panel/page.tsx`, `components/developer-panel.tsx`]

Three sections (`dict.planner.devPanel.status.*`):

1. **`budgetsTitle` «Дневные бюджеты ИИ»** + right-aligned `budgetsReset` «Счётчики обнулятся сами: {time}»
   (`time` = `resetAt` of the first budget; all four share one window). Four blocks, in `AI_BUDGET_KEYS`
   order, label/hint `status.budgets[key]`: `homeworkChecks` «Проверки ДЗ», `lessonChecks` «Сдачи на уроке»,
   `plans` «Подбор уроков и ДЗ», `portraits` «Резюме об учениках»; value `{used} / {limit}`; bar width
   `aiBudgetPercent(used, limit)` = `min(100, round(used/limit·100))` (0 when limit ≤ 0 or used ≤ 0), red at ≥ 80 %.
2. **`nowTitle` «Сейчас»**: `queue` «Очередь проверок» (homework checks + lesson submissions waiting),
   `aiQueue` «Очередь ИИ-задач» (plans, homework edits, portraits), `liveLessons` «Уроков идёт» (LESSON with
   `deriveLessonStatus = ACTIVE`, i.e. inside the open window), `staleChecks` «Зависших проверок»
   (PENDING/CHECKING homework checks with `createdAt` and lesson submissions with `submittedAt` older than
   **15 min**; hint `staleChecksHint` when > 0 else `staleChecksNone`), `aiCost` «Расход на ИИ за 24 часа» =
   Σ `AuditLog.costRub` of category AI over 24 h, hint `aiCostHint` «за 30 дней: {amount}» (same over 30 d).
   Amounts via `formatRubAmount`: < 100 ₽ with 2 decimals, otherwise integer with grouping, suffix « ₽».
3. **`platformTitle` «Платформа»**: students, teachers, topics (hint `topicsHint` «номеров в банке: {n}»),
   files (hint = size), last photo auto-delete (or `retentionNever`).

Chips next to the tabs: `chipQueue` «Очередь: {n}» (green); `chipBudget` «{name}: {used} / {limit}» of
`mostLoadedAiBudget` (highest percent; yellow at ≥ 80 %, else green); `chipStale` «Зависших проверок: {n}»
(yellow, only when > 0); `chipStorage` «Хранилище: {size}» (yellow when > 512 MiB).

**CORRECTION to `07` §1.9 «Tab Status» and chips** — replaced by C4. **CORRECTION to `90-addendum-3`** §1.4,
§3, §5, §8, §10.2 — there are **four** budgets (C5); `aiBudgets` is always present.

### C5 Four AI budgets, one reset [CODE `lib/developer-stats-data.ts` `aiBudgetSources`, `lib/plan-budget.ts`]

| key | scope | identifier | limit |
|---|---|---|---|
| `homeworkChecks` | `api:homework-checks:global` | `global` | `aiDailyLimit` |
| `lessonChecks` | `api:lesson-checks:global` | `global` | `lessonCheckDailyLimit` |
| `plans` | `api:ai-plans:global` | `global` | `aiPlanDailyLimit` (lesson plans, homework plans **and** AI edits of issued homework) |
| `portraits` | `api:ai-portraits:global` | `global` | `portraitDailyLimit(aiPlanDailyLimit)` = `max(10, floor(aiPlanDailyLimit / 2))` |

All windows 24 h, fixed, aligned to 00:00 UTC (as in A3 §2). `used` = the bucket's hits (0 after the window).
A new budget is added to `aiBudgetSources` only — then it shows in the panel and is reset by the action.

### C6 Panel actions [CODE `actions/developer.ts`]

Still five buttons, no confirmations; texts from the synced dictionary (`devPanel.actions.*`).

- `test-ai` — if `!aiEnabled` or no config → `ok:false`, `developer.ai_disabled` (no journal row). Pings the
  main model (`aiModel`); on failure `developer.ai_ping_failed {reason}` / `developer.ai_ping_timeout`. If
  `aiShortlistModel` is non-blank **and differs** from the main model, pings it too: success
  `developer.ai_ping_both {model, elapsedMs, shortlistModel, shortlistMs}`; its failure → `ok:false`,
  `developer.ai_ping_shortlist_failed {model, elapsedMs, shortlistModel, reason}`. Otherwise `developer.ai_ping`.
  Journal: `developer.ai_ping`, category AI, meta `{ main, shortlist }` when both ran.
- `reset-ai-budget` — resets **all four** buckets; message `developer.ai_budgets_reset`
  («Дневные бюджеты ИИ сброшены: …»); failure `developer.ai_budget_reset_failed`.
- `unfreeze-checks` (`failStaleChecks`) — marks FAILED (`activeSlot: null`, `error` = the Russian stored text,
  `checkedAt: now`) stale homework checks **and** stale lesson submissions (15 min rule of C4); message
  `developer.checks_unfrozen {count}` with `count = homework + lesson`, meta `{ count, homework, lesson }`.
- `run-retention`, `flush-caches` — unchanged.

### C7 Settings tab

Same 24 fields, ranges and groups as `07` §4.5 [CODE `lib/site-settings.ts` type unchanged since 17.11]. Changed
meaning only: `aiEnabled` (`settings.aiMaster` «ИИ на платформе») is the **global** switch for checks, plans
and student portraits; `aiShortlistModel` is also used to find homework topics from the teacher's comment;
`aiPlanDailyLimit` also counts homework edits and halves into the portraits budget; `photoRetentionDays` is the
single retention for homework and lesson photos; `maxPhotosPerAssignment` is per **batch** (photos attached now);
`completedChecksKept` never deletes a check that still holds photos. All texts come from the synced dictionary.

### C8 Journal — a feed with people search [CODE `journal/page.tsx`, `lib/journal-query.ts`, `components/journal-entry.tsx`]

- **Search** `?q=` (≤ 100 chars) — **people only** (owner decision 08.12.2026: no search by action or error
  text): `journalPeopleWhere` — every query word (with layout variants) occurs, case-insensitively, in
  `actorName`, `targetLabel` or `summary` **or** the row is about a matching account
  (`resolveUserSearchIds(query)` over all roles, ≤ 1000 ids): `actorId ∈ ids`, or `targetType = "User"` and
  `targetId ∈ ids`, or `meta.studentId ∈` the first **30** ids. Placeholder `journal.searchPlaceholder`
  «Имя или фамилия»; with a query `found` «Найдено: {n}».
- **Filters** (panel `journal.panelTitle`): period `days` ∈ {1, 7 (default), 30, 90, 0 = all time}; any
  finite `0..365` is accepted and floored, else 7; category `AI | DATA | AUTH` (else none); outcome «Только
  ошибки» (`outcome=failed`). The trigger label is the period (`journal.periodLabels`). Hidden filters kept
  for links: `actor` (chip `actorChip` «Кто: {name}», name from the account or the snapshot) and legacy
  `action` substring (chip `actionChip`). Each chip clears its filter.
- **Feed**: rows newest first, `show` = 50, «Показать ещё» +50, cap **500**; under the list
  `shownOf` «Показано {shown} из {total}»; at the cap with more rows — `refine`. Rows are grouped by day of
  the viewer (`groupJournalByDay`): `today` «Сегодня», `yesterday` «Вчера», else «weekday, day month»
  (same year) or «day month year».
- **Row** (collapsed): **actorName** (snapshot rendered by `auditActorNameFor`, null → `journal.system`
  «Система») + action label (`journal.actions[action]` or the raw code) + category tag + red tag `failed`
  «ошибка»; second line `progressTarget · summary` (summary = `auditSummaryFor` ?? `targetLabel`) and the error
  cut at **140** chars; right side: cost (2 decimals + « ₽») and time HH:mm.
- **Expanded** (tap): fields `journal.fields.*` — action, code, category, outcome (`outcomeOk` / `failed`),
  who (+ role, + link `onlyActor` «Только этот человек» → sets `actor`), target (`targetType · targetLabel`),
  model, tokens `{in} → {out}`, duration `durationSeconds` «{n} с», cost, IP; the full summary when > 90 chars;
  planner block for rows with `meta.planKind` (`teacherPrompt`: «…» or `noTeacherPrompt`; `picked`: result
  items; `pickedExtra`; AI summary); full error; progress history widget for `progress.status` rows with
  `meta.studentId` + `meta.homeworkNumberId`; disclosure `details` with `meta` as JSON.
- **Empty**: `journal.empty`, or with any narrowing (`q`, category, actor, action, failed) `emptyFiltered` +
  `emptyFilteredHint`. The retention line `intro` («…хранятся {days} дней…», default 90) is a hint under the feed.
- **Export** — menu `export.title` «Выгрузить» next to the tabs: `export.csv`, `export.json`, hint
  `export.hint` (max **20 000** rows, same filters and search). CSV: `;` separator, BOM, every cell quoted,
  leading `= + - @ \t \r` prefixed with `'`, ru costs with a decimal comma. Limit 10 / 60 s. DEVELOPER only.

**CORRECTION to `07` §1.10 and §3.14** — replaced by C8.

### C9 Statistics — a tab of the panel [CODE `teacher/panel/statistics/page.tsx`, `lib/teacher-statistics.ts`]

- Place: panel tab «Статистика» (`devPanel.pages.statistics`, after «Журнал»). Mode is a **menu on the right of
  the tab row** (label = current mode, aria `statistics.viewsAria`), not a second segmented row: `teacher`
  «Прогресс учеников» (default), `teachers` «По учителям», `developer` «Метрики платформы». Params `view`,
  `studentId` unchanged.
- **Прогресс учеников** gains, after the «Как решаются выданные ДЗ» card, the card `lessonsTitle` «Занятия за
  30 дней» (`getLessonActivity`, LESSON kind, `startsAt ∈ [now − 30 d, now]`): `lessonsHeld` = lessons whose
  **scheduled** status is FINISHED, note `lessonsHeldNote` «из них открытых: {n}»; `attendance` = percent
  `round(attended/(attended+absent)·100)` (attended = PRESENT + LATE; EXCUSED ignored; null → «—» +
  `attendanceNone`), note `attendanceNote`; `lessonSolved` = `{solved+partial} / {total}` where total counts
  SOLVED, PARTIAL, NOT_SOLVED, SKIPPED, note `lessonSolvedNote` (red when notSolved > 0); `submissions` =
  lesson submissions in 30 d, note `submissionsNote` «проверок ДЗ за то же время: {n}».
- **Метрики платформы** gains, after the metric cards, the card `aiUsageTitle` «ИИ за 30 дней»
  (`getAiUsage`): table kind / runs / failed / cost + total row; `aiNone` when empty; `aiExplainer` hint.
  Kinds by `AI_ACTIONS`: `solution.check` → homeworkChecks (run), `lesson_item.check` → lessonChecks (run),
  `lesson_plan.shortlist` → lessonPlans (cost only), `lesson_plan.generate` → lessonPlans (run),
  `homework_plan.shortlist` → homeworkPlans (cost only), `homework_plan.generate` → homeworkPlans (run),
  `homework_plan.edit` → homeworkEdits (run), `student_portrait.generate` → portraits (run), anything else →
  `other` (run). `failed` counts runs with `outcome = failed`; kinds without rows are omitted; order
  `AI_USAGE_KINDS`. Inside «Полнота контента», after the four rows, block `bankLevels` «Номера по уровням»:
  one row per level (`bankLevel` «Уровень {level}», count / totalNumbers) + `bankLevelOther` with
  `bankLevelOtherHint` for codes that are not six digits (`numberLevel`, §3.6).
- **По учителям** (CORRECTION to `06` §1.6.b and §4.8): `studentsCount` = distinct students who were
  participants of LESSON-kind lessons the teacher leads or co-leads (label `teacherStats.students` «Ученики на
  занятиях», note `favorites` «в избранном: {n}» = `favoritesCount`); homework by `issuedById`; calls by
  `ParentCallLog.teacherId`; lessons count for **every** leader (primary and co-teachers); `lessonsFinished` by
  `deriveScheduledLessonStatus` (not the stored status); note `finishedOpen` «проведено: {n} · открытых: {open}»
  when `lessonsOpen > 0`, else `finished`; recent lesson row = date (+ `created` when no `startsAt`) ·
  `topicTitle ?? title` · `plural(participantsCount, common.studentForms)` · `lessonStatus[status]` (derived).
  `unattributed.students` = students never in any lesson (`unattributedStudents` «учеников, не бывших на
  занятиях, — {n}»); `unattributed.homework` = homework without an issuer (only in `homeworkTotal`);
  `unattributed.calls` = calls without a teacher; `unattributed.lessons` = lessons with no TEACHER leader.
- **CORRECTION to `00` §0 «Lesson status»** — no response carries the stored `LessonStatus` any more.
- Photos in «Выдано ДЗ · фото решений» = attached now + photos of all checks (unchanged rule; it matters now
  because a finished check detaches its batch).

### C10 Navigation of the developer

[CODE `dashboard-nav.tsx`] Site header for DEVELOPER: «темы» · «аккаунты» (active also on `/developer/calls`) ·
«занятия» · «расписание» · «панель» · settings gear. Mobile dock (D3): **topics · accounts · panel**, plus
«занятия» and «расписание» **only if** the planner/schedule sync addendum registers those screens for DEVELOPER
(it owns that decision). `calls.list` and `stats.main` leave the dock: calls open from the accounts header
(C1), statistics and journal from the panel segments.

**CORRECTION to `00` §3.1 / `90-addendum-2` B.4–B.5** — `stats.main` URL becomes
`/developer/panel/statistics ?view ?studentId` (panel stack); `/developer/statistics` (old deep link) redirects
there keeping `view` and `studentId`; `calls.list` for DEVELOPER is pushed in the accounts stack
(`/developer/calls ?studentId`).

### C11 Parent calls for the developer [CODE `lib/parent-calls.ts`, `app/api/notifications/route.ts`, calls page]

- Reminders `parent_call_due` are generated **only for DEVELOPER recipients**, over **all** students, lazily on
  `GET /notifications` and on opening `/developer/calls` (throttle 1 min per recipient); same due/overdue
  rules (30 / 45 Moscow days, ≤ 2 per period). `href` = **`/developer/calls?studentId={id}`**.
- A REACHED call marks the unread reminders about that student read **for every recipient** (and old
  `/teacher/calls?studentId=` reminders too).
- `/developer/calls`: all students, no favorites/all tabs (`showScopes = false`), the same search and filters
  as the teacher's list, read-only (`canRecord: false`; POST stays T only → `403 unauthorized`); a
  `?studentId=` from a reminder switches the scope to «all» so the student is found.

### C12 Topic deletion keeps mixed homework [CODE `actions/topic.ts` `deleteTopicAction`]

Before deleting a topic, every `HomeworkAssignment` whose main `topicId` is that topic **and** that has numbers
of other topics gets `topicId = pickMainTopicId(remaining numbers' topicIds)` (topic of most numbers); then the
topic is deleted (its numbers leave those assignments by cascade). Assignments with only this topic's numbers
are deleted as before. **CORRECTION to `07` §4.4.**

---

## 3. Added

### 3.1 Types (replace in `src/api/types/developer.ts`, `developer-accounts.ts`, `groups-calls-stats.ts`)

```ts
// ── accounts (replaces AccountsDirectory / ManagedTeacher / ManagedStudent / OwnerChange) ──
export type AccountListRole = "students" | "teachers";
export type AccountListQuery = {
  role?: AccountListRole;                 // default "students"
  q?: string;                             // ≤ 80 after normalisation; searches inside the tab
  activity?: "active" | "inactive";       // students only
  hw?: "has" | "none";                    // students only
  lessons?: "has" | "none";               // teachers only
  sort?: "name" | "new";                  // default "name"
  show?: number;                          // clamped to 30..300, default 30
};
export type AccountListFilters = { activity: "active" | "inactive" | null; homework: "has" | "none" | null;
  lessons: "has" | "none" | null; sort: "name" | "new" };       // normalised echo (other tab → null)
export type AccountStudentRow = { id: string; name: string; email: string /* login */;
  homeworkDueAt: IsoDateTime | null;     // nearest deadline ≥ now
  lastActiveAt: IsoDateTime | null };    // last ProgressStatusEvent
export type AccountTeacherRow = { id: string; name: string; email: string;
  lessonCount: number;                   // Lesson rows with teacherId = id (lessons + drafts)
  testCount: number;                     // always 0 in the mock (Test* is schema-only on the site)
  nextLessonAt: IsoDateTime | null };    // nearest led/co-led LESSON in [now, now + 60 d]
export type AccountListPage = { role: AccountListRole; query: string; filters: AccountListFilters;
  counts: { students: number; teachers: number };   // totals of the role, not of the search
  found: number; show: number; nextShow: number | null;
  rows: AccountStudentRow[] | AccountTeacherRow[] };  // by role
export type AccountCreateInput = { role: "STUDENT" | "TEACHER"; name: string; login: string; password: string };
export type CreatedAccount = { id: string; name: string; email: string; role: "STUDENT" | "TEACHER" };

// ── panel (replaces DeveloperPanelStats / AiBudgetScope / AiBudgetUsage / DeveloperPanelData) ──
export type AiBudgetKey = "homeworkChecks" | "lessonChecks" | "plans" | "portraits";
export const AI_BUDGET_KEYS: readonly AiBudgetKey[] = ["homeworkChecks", "lessonChecks", "plans", "portraits"];
export type AiBudgetScope = "api:homework-checks:global" | "api:lesson-checks:global"
  | "api:ai-plans:global" | "api:ai-portraits:global";
export type AiBudgetUsage = { key: AiBudgetKey; scope: AiBudgetScope; limit: number; used: number; resetAt: IsoDateTime };
export type DeveloperPanelStats = {
  queueLength: number;          // homework checks + lesson submissions waiting
  aiQueueLength: number;        // plan / homework-edit / portrait jobs waiting or running
  liveLessons: number; staleChecks: number;
  aiCostDayRub: number; aiCostMonthRub: number;
  studentsCount: number; teachersCount: number; topicsCount: number; numbersCount: number;
  filesCount: number; filesSizeBytes: number; lastRetentionAt: IsoDateTime | null };
export type DeveloperPanelData = { stats: DeveloperPanelStats; settings: SiteSettings;
  students: { id: string; name: string }[]; aiBudgets: AiBudgetUsage[] /* always 4, AI_BUDGET_KEYS order */ };
export type DeveloperPanelPage = "journal" | "statistics";      // segments that open their own screen

// ── journal (replaces JournalQuery / JournalPage; JournalEntry extended) ──
export type JournalQuery = { q?: string; category?: AuditCategory; actor?: string; action?: string;
  outcome?: "failed"; days?: number /* 0..365, default 7 */; show?: number /* 50..500, default 50 */ };
export type PlannerJournalMeta = { teacherNote: string | null; resultItems: string[];
  resultExtraItems: string[]; resultSummary: string | null };
export type JournalEntry = { /* every field of 00 §1.4.9 */ actorId: string | null; targetType: string | null;
  targetLabel: string | null; model: string | null; durationMs: number | null; clientIp: string | null;
  planner: PlannerJournalMeta | null };  // summary already falls back to targetLabel
export type JournalFeed = { entries: JournalEntry[]; total: number; show: number; nextShow: number | null;
  filters: { query: string | null; category: AuditCategory | null; actorId: string | null;
    actionQuery: string | null; onlyFailed: boolean; days: number };
  actorName: string | null;     // for the «Кто: {name}» chip when actorId is set
  retentionDays: number };

// ── statistics (extends 00 §1.4.7) ──
export type LessonActivity = { held: number; heldOpen: number;
  attendance: { attended: number; late: number; absent: number; excused: number; percent: number | null };
  items: { total: number; solved: number; partial: number; notSolved: number; skipped: number; solvedPercent: number | null };
  lessonSubmissions: number; homeworkChecks: number };
export type AiUsageKind = "homeworkChecks" | "lessonChecks" | "lessonPlans" | "homeworkPlans" | "homeworkEdits" | "portraits" | "other";
export type AiUsageSummary = { entries: { kind: AiUsageKind; runs: number; failed: number; costRub: number }[];
  totalRuns: number; totalCostRub: number };
export type BankLevels = { levels: { level: number; count: number }[] /* level asc */; other: number };
// StatisticsProgressResponse += { lessons: LessonActivity }
// StatisticsPlatformResponse += { aiUsage: AiUsageSummary; bankLevels: BankLevels }
// TeacherLessonEntry: − groupName; status: DerivedLessonStatus
// TeacherStatsEntry: + favoritesCount: number; + lessonsOpen: number
export type StatisticsView = "teacher" | "teachers" | "developer";

// ── lesson leaders (developer only) ──
export type LessonLeaderControl = { leaderIds: string[] /* primary first */; teachers: { id: string; name: string }[] /* all TEACHERs, name asc */ };
// LessonBoardModel (planner, `getLessonBoard`) += { leaderControl?: LessonLeaderControl }   // only for DEVELOPER
```

### 3.2 ApiClient methods (contract style; base `/api/mobile/v1`)

| # | Method + path | Roles | Request | 2xx | Errors | Limit | Client method |
|---|---|---|---|---|---|---|---|
| A1 | `GET /developer/accounts?role=&q=&activity=&hw=&lessons=&sort=&show=` | D | `AccountListQuery` | `AccountListPage` | — | — | `accounts.listAccounts(query)` (replaces `getAccounts`) |
| A2 | `POST /developer/accounts` | D | `AccountCreateInput` | `201 { account: CreatedAccount }` | `400 invalidData` (`students.actions.createAccount.invalid`) · `409 exists` · `429 rateLimited` · `500 saveFailed` | 20 / 10 min | `accounts.createAccount(input)` |
| A3 | `POST /developer/teachers/{teacherId}/password` | D | `{ password }` | `{ ok: true }` | `404 teacherNotFound` · `400 invalidData` | 20 / 10 min | `accounts.resetTeacherPassword` (unchanged) |
| A4 | `DELETE /developer/teachers/{teacherId}` | D | — | `{ ok: true; releasedLessons: number }` | `404 teacherNotFound` · `500 deleteFailed` | — | `accounts.deleteTeacher(teacherId): Promise<{ releasedLessons: number }>` |
| — | ~~`PUT /developer/students/owners`~~ | | | | | | `accounts.changeStudentOwners` **deleted** |
| P1 | `GET /developer/panel` | D | — | `DeveloperPanelData` | — | — | `developer.getPanel()` (new shape) |
| P2 | `POST /developer/actions/{action}` | D | `PanelAction` | `PanelActionResult` | — | — | `developer.runAction` (C6 semantics) |
| J1 | `GET /developer/journal?q=&category=&actor=&action=&outcome=failed&days=&show=` | D | `JournalQuery` | `JournalFeed` | — | — | `developer.getJournal(query): Promise<JournalFeed>` |
| J2 | `GET /developer/journal/export?format=csv\|json&<J1 filters>` | D | `JournalQuery & { format: "csv" \| "json" }` | file (`text/csv` / `application/json`, name `journalExportFileName`) | `429 rateLimited` | 10 / 60 s | `developer.exportJournal(query, format): Promise<DownloadedFile>` (**new**) |
| S1 | `GET /developer/statistics/progress?studentId=` | D | — | `StatisticsProgressResponse` (+ `lessons`) | — | — | unchanged method |
| S2 | `GET /developer/statistics/platform` | D | — | `StatisticsPlatformResponse` (+ `aiUsage`, `bankLevels`) | — | — | unchanged method |
| S3 | `GET /developer/statistics/teachers` | D | — | `StatisticsTeachersResponse` (derived statuses) | — | — | unchanged method |
| L1 | `PUT /teacher/lessons/{lessonId}/teacher` | D (T → `403 developerRightsRequired`) | `{ teacherIds: string[] }` (first = primary, `[]` = no leader; duplicates/blank dropped) | `{ ok: true; teacherIds: string[]; teacherId: string \| null }` | `400 invalidData` · `400 tooManyLeaders` (> 10) · `400 teacherNotFound` (an id is not a TEACHER) · `404 lessonNotFound` · `500 leadFailed` | 60 / 60 s | `planner.setLessonLeaders(lessonId, teacherIds): Promise<{ teacherIds: string[] }>` (**new**) |

`teacherStudents.deleteStudent` → D only; `teacherStudents.resetStudentPassword` → T any · D any (C3).
Net method count of this addendum: −1 (`changeStudentOwners`) +1 (`exportJournal`) +1 (`setLessonLeaders`);
`getAccounts` is renamed `listAccounts`. Update `METHOD_NAMES` in `src/api/client.ts`.

### 3.3 Mock rules

1. **Search helpers** — port `studentSearchWords`, `studentSearchVariants`, `likeContainsPattern` semantics
   (substring, not LIKE) and `normalizeSingleLineText` into `src/domain/student-search.ts` (pure, tested;
   share with the teacher-students sync if it already ported them). Match: `name.toLowerCase().replace(/ё/g,"е")`
   or `email.toLowerCase()` contains a variant of **every** word.
2. **`listAccounts`** — D only; parse with ported `parseAccountListRole` / `parseAccountListFilters` /
   `parseStudentListParams` (`src/domain/account-list.ts`); filter by role → search → filters (C1, with
   `ctx.now()`); sort name (`localeCompare(…,"ru")`, then id) or new (createdAt desc, then id); `found` before
   slicing; `nextShow = nextStudentListShow(show, found)`. Student facts from `progressEvents` and
   `homeworkAssignments`; teacher facts from `lessons` (+ `lessonCoTeachers`).
3. **`createAccount`** — validation as before minus `teacherId`; in-memory limit `create-account`
   (`{devId}:{ip}`) and persistent 20 / 10 min; login taken → `409 exists`; the new user is **nobody's
   favorite**; audit `account.create` text `account.created {name, role}`, meta `{ accountLogin, accountRole }`.
4. **`deleteTeacher`** — C2 transaction in `store.transaction`; audit `teacher.delete` /
   `teacher.deleted_lessons_kept`; realtime `students-changed` + `schedule-changed` (if the mock bus has them).
5. **Panel** — `aiBudgets` from `ctx.limits` for the four scopes of C5 (`resetAt` = next 00:00 UTC);
   `aiQueueLength` = jobs of kinds plan generation / homework edit / portrait not finished; `liveLessons` with
   the open-window `deriveLessonStatus`; `staleChecks` per C4; costs = Σ `Number(costRub)` of AI audit rows.
6. **Actions** — `reset-ai-budget` resets the four scopes; `unfreeze-checks` also fails stale lesson
   submissions (`submittedAt < now − 15 min`, status PENDING/CHECKING), cancels their jobs, meta
   `{ count, homework, lesson }`; `test-ai` pings `aiModel`, then `aiShortlistModel` when set and different —
   a model unknown to the mock provider fails with `HTTP 404 …` (existing rule) and yields
   `ai_ping_shortlist_failed` with `ok: false`.
7. **Journal** — port `parseJournalFilters`, `parseJournalShow`, `nextJournalShow`, `journalWhere` as a
   predicate, `groupJournalByDay` (client side, device TZ) into `src/domain/journal-query.ts`; people search per
   C8 using `store.users` for ids and `meta.studentId`; entries sorted `createdAt` desc (ties: reverse write
   order); `planner` via ported `plannerMetaOf`; `actorName` for the chip = current user name ?? the first
   entry's snapshot ?? «…».
8. **Export** — port `lib/journal-export.ts` (pure: `csvCell`, `buildJournalCsv`, `buildJournalJson`,
   `journalExportFileName`, `JOURNAL_EXPORT_MAX_ROWS`) to `src/domain/journal-export.ts`; the mock builds the
   text with the same filters and hands it to `FileService` as a `DownloadedFile` (cache dir); rate bucket
   `journal-export` 10 / 60 s.
9. **Statistics** — `lessons` per `summarizeLessonActivity` (port `lib/developer-stats.ts` whole: it is pure);
   `aiUsage` per `summarizeAiUsage` over AI rows of the last 30 d grouped by `(action, outcome)`;
   `bankLevels` per `countNumbersByLevel`; «По учителям» per C9 (port the attribution of
   `lib/teacher-statistics.ts`, week buckets stay Moscow).
10. **Parent calls** — `ensureParentCallReminders(recipientId)` runs for DEVELOPER on `getNotifications` and on
    `getParentCallsOverview`, over all students; teachers never get one; `parentCallHref` →
    `/developer/calls?studentId=`; REACHED marks matching reminders read for all users.
11. **Lesson leaders** — `setLessonLeaders` as [CODE `lib/open-lessons-data.ts`]: dedupe, > 10 → `tooManyLeaders`;
    every id must be a TEACHER; primary = first, co-teachers = the rest with `createdAt = base + index`, others
    removed; audit `lesson.lead_assign` (text `lesson.lead_assigned {name: names.join(", ")}`) or
    `lesson.lead_clear` (`lesson.lead_cleared`) only when the list changed; announce `schedule-changed`.
12. **Topic deletion** — C12 before the cascade.
13. `teacherStudents.deleteStudent` → `auth.requireDeveloper()`.

### 3.4 Fixtures (`09` §2 owns rows; bump `FIXTURES_REVISION`)

- `parent_call_due` notifications move from `USER.anna` to `USER.dev`, hrefs `/developer/calls?studentId=…`
  (`src/mock/fixtures/notifications.ts`); coverage row: the teacher has none.
- Budget buckets: seed hits so the panel shows one budget ≥ 80 % (yellow chip, red bar) — e.g. `plans` at
  `aiPlanDailyLimit × 0.85` — and `portraits` with a few hits.
- One stale homework check (PENDING, created 30 min ago) and one stale lesson submission (CHECKING, 20 min) so
  `staleChecks = 2` and `unfreeze-checks` reports `count: 2` (homework 1, lesson 1).
- Journal AI rows with cost for `homework_plan.edit`, `student_portrait.generate`, one unknown AI action
  (→ «Прочее»), one failed `lesson_plan.generate`; one planner row with `meta.planKind` + `teacherNote` +
  `resultItems`; a `teacher.delete` row; ≥ 51 rows in the default 7 days so «Показать ещё» appears.
- A teacher with a co-led lesson and a lesson starting within 7 days (`lessons=has`), a teacher with no
  lessons (`noResources`); a lesson with `teacherId = null` (released) for «вне карточек» and the leader block.
- Bank: at least one number whose code is not six digits (→ `other` level).
- Students: one active in the last 7 days, one inactive ≥ 14 days, one with homework in work, one without.

### 3.5 Screens and navigation

- **`developer.accounts`** (`/developer/accounts ?role ?q ?activity ?hw ?lessons ?sort`): header title
  `students.accounts.title` with the secondary title `planner.calls.title` → `calls.list`. Search field + one
  «что показано» button opening a sheet with the groups of C1 (tab, filters, sort; chips for non-defaults,
  each removable). List of rows (FlashList): student row = name + one caption (row details, device TZ); teacher
  row = name + caption (lesson count · next lesson). Row press: student → the student's screen when
  `teacher.student.*` is registered for DEVELOPER by the teacher-students sync, else the actions sheet;
  teacher → actions sheet. Trailing «⋯» opens the actions sheet (reset password; delete). «Показать ещё» at the
  end while `nextShow`. «Новый аккаунт» — a button opening the existing create sheet without the teacher
  picker; after success the credentials dialog (login + password, once). Delete teacher → dialog of C2.
- **`calls.list` (developer)**: read-only list over all students, reached from the accounts header; deep link
  `?studentId` highlights the student.
- **`developer.panel`**: segments «Статус · Действия · Рассылка · Настройки · Журнал · Статистика»; the last two
  push `developer.journal` / `stats.main` in the panel stack (`DeveloperPanelPage`). Status tab per C4 (three
  sections; budgets first), chips as a compact strip.
- **`developer.journal`** (`/developer/panel/journal ?q ?category ?actor ?action ?outcome ?days`): header action
  «Выгрузить» (sheet: CSV / JSON + hint) → `exportJournal` → share sheet / file viewer. Search field (people) +
  filters button (period, category, outcome; actor/action chips). Day sections; a row is one line «actor
  action» + caption (target · summary or the error) + time on the right (cost in the accessibility label and
  in the detail); press → detail sheet with C8 fields, planner block, progress history, meta JSON, «Только этот
  человек». Retention line in `<Hint>`.
- **`stats.main`** (`/developer/panel/statistics ?view ?studentId`): pushed from the panel; title =
  `devPanel.title` (back «Панель»); header button with the current mode + chevron → action sheet of the three
  modes. New cards per C9 (lessons 30 d; AI 30 d table as rows kind / runs · failed / cost; levels block).
- **Lesson board (DEVELOPER only, when the planner sync registers it)**: block «Ведущие» in «Управление уроком»:
  chips of leaders (first marked `leaderPrimary` «основной» when > 1), remove ×, «Добавить ведущего» picker of
  `leaderControl.teachers` not yet leaders; each change calls L1 at once (optimistic, rollback +
  `leaderFailed` on error); `leaderSaving` / `leaderSaved` status line; `leaderNone` when empty;
  `leaderHint` in `<Hint>`.
- Dock (C10): DEVELOPER = topics · accounts · panel (+ lessons · schedule if registered). Old route
  `/developer/statistics` → redirect (C10).

### 3.6 Pure helpers to port (1:1, `// Ported 1:1 from the site` header)

`lib/student-list.ts` (account list parts + search words/variants), `lib/journal-query.ts` (without Prisma
types: `journalWhere` becomes a predicate `(row, filters, now, matchedUserIds) => boolean`),
`lib/journal-export.ts`, `lib/developer-stats.ts`, `lib/developer-panel-tabs.ts` (re-port: adds
`DeveloperPanelPage`, `DEVELOPER_PANEL_PAGES`, `developerPanelPages`), `lib/number-level.ts` (`numberLevel`,
`numberTopicCode`; the rest is planner-side), `lib/plan-budget.ts` (`portraitDailyLimit`), `lib/student-row-details.ts`
(`relativeDay` + formatter, with the device time zone). Dictionaries: `npm run sync:i18n -- <site repo>`
(the mobile copy lacks `devPanel.pages`, `status.budgets`, `chipBudget`, `journal.searchPlaceholder`,
`students.directory.lessons*`, records `teacher.deleted_lessons_kept`, `developer.ai_budgets_reset`,
`developer.ai_ping_both`, `developer.ai_ping_shortlist_failed`, `lesson.lead_assigned`, `lesson.lead_cleared`, …).

---

## 4. Checklist — mobile files to change

Types and client
- [ ] `src/api/types/developer-accounts.ts` — §3.1 accounts types; delete `AccountsDirectory`, `ManagedTeacher`, `ManagedStudent`, `OwnerChange`.
- [ ] `src/api/types/developer.ts` — panel, budgets, journal types (§3.1).
- [ ] `src/api/types/groups-calls-stats.ts` — `LessonActivity`, `AiUsageSummary`, `BankLevels`, response fields, `TeacherStatsEntry`/`TeacherLessonEntry`.
- [ ] `src/api/types/planner.ts` — `LessonLeaderControl`, `leaderControl?` on `LessonBoardModel`.
- [ ] `src/api/types/shared.ts` — `NavTarget` for `stats.main` / `developer.journal` params; `DeveloperPanelTab` unchanged.
- [ ] `src/api/client.ts` — `DeveloperAccountsApi` (listAccounts, createAccount, resetTeacherPassword, deleteTeacher), `DeveloperApi.getJournal` / `exportJournal`, `PlannerApi.setLessonLeaders`, doc comments of `deleteStudent` / `resetStudentPassword`, `METHOD_NAMES`.
- [ ] `src/api/errors.ts` / error-code list — add `tooManyLeaders`, `leadFailed`, `deleteFailed` if missing; drop `ownerInvalid`, `teacherTransfer`.

Domain (pure, with tests)
- [ ] `src/domain/student-search.ts`, `src/domain/account-list.ts`, `src/domain/journal-query.ts`, `src/domain/journal-export.ts`, `src/domain/developer-stats.ts`, `src/domain/number-level.ts`, `src/domain/student-row-details.ts` (new).
- [ ] `src/domain/developer-panel-tabs.ts` — re-port.
- [ ] `src/lib/i18n/**` — regenerate with `npm run sync:i18n`.

Mock
- [ ] `src/mock/members/developer-accounts.ts` — rules 2–4; delete owner change and transfer.
- [ ] `src/mock/members/developer.ts` — rules 5–8 (four budgets, new stats, actions, journal feed, export).
- [ ] `src/mock/members/groups-calls-stats.ts` — rule 9 (stats), rule 10 (calls overview ensures for D only).
- [ ] `src/mock/members/teacher-students.ts` — `deleteStudent` D only; `resetStudentPassword` any student.
- [ ] `src/mock/members/planner.ts` — `setLessonLeaders`, `leaderControl` for D (rule 11).
- [ ] `src/mock/members/content.ts` — topic deletion keeps mixed homework (rule 12).
- [ ] `src/mock/members/shell.ts` — notifications: ensure reminders for DEVELOPER, not TEACHER.
- [ ] `src/mock/rules/notifications.ts` — `parentCallHref` → `/developer/calls`, recipients = developer, all students; mark-read for all users.
- [ ] `src/mock/fixtures/notifications.ts`, `journal.ts`, `lessons.ts`, `people.ts`, `content.ts`, `homeworks.ts`, `coverage.ts`, `index.ts` (`FIXTURES_REVISION`) — §3.4.
- [ ] `src/domain/developer-alerts.ts` — keep (`checksLastDay` is still a fact of the developer alerts on the site); only its panel use goes away.

Navigation and routes
- [ ] `src/navigation/registry.ts` — DEVELOPER `NAV_SECTIONS`: drop `calls.list`, `stats.main`; `stats.main` siteRoutes `/teacher/panel/statistics`, `/teacher/statistics` (legacy).
- [ ] `src/navigation/tabs.ts` — DEVELOPER tab routes: topics, accounts, panel (+ planner/schedule per sibling addendum).
- [ ] `src/navigation/routes.ts` (+ table comment), `targets.ts` — `stats.main` → `/developer/panel/statistics`, developer `calls.list` → accounts stack, redirect of `/developer/statistics`.
- [ ] `src/app/(developer)/developer/(tabs)/` — move `statistics.tsx` to `panel/statistics.tsx`; move `calls.tsx` under the accounts stack (`accounts/_layout.tsx`, `accounts/index.tsx`, `accounts/calls.tsx` or a root developer stack route); add a redirect route for `/developer/statistics`.

Screens
- [ ] `src/screens/developer/DeveloperAccountsScreen.tsx` and `accounts/*` — C1/C2; delete `owner-save-bar.tsx`, owner part of `student-detail-sheet.tsx`, transfer part of `delete-teacher-dialog.tsx`, teacher picker in `create-account-fields.tsx` / `use-create-account-form.ts`; rewrite `accounts-logic.ts`, `directory-search.tsx` (server search + filter sheet).
- [ ] `src/screens/developer/DeveloperPanelScreen.tsx`, `panel/status-tab.tsx`, `panel/status-chips.tsx`, `panel/budgets-block.tsx`, `panel/logic.ts`, `panel/actions-tab.tsx` — C4–C6, six segments.
- [ ] `src/screens/developer/DeveloperJournalScreen.tsx`, `panel/journal-*.tsx`, `panel/journal-logic.ts` — C8 feed, detail, export.
- [ ] `src/screens/stats/StatsMainScreen.tsx`, `views/progress-view.tsx`, `views/platform-view.tsx`, `views/teachers-view.tsx`, `parts/teacher-card.tsx`, `logic.ts` — C9 (mode menu, new cards, derived statuses, no group).
- [ ] `src/screens/calls/*` — developer read-only, no scope tabs, `?studentId` highlight.
- [ ] Planner lesson board (DEVELOPER) — leaders block (§3.5), only if registered for DEVELOPER.
- [ ] `src/i18n/mobile/accounts.ts`, `developer.ts`, `stats.ts` — remove owner/transfer strings; add mobile-only labels (ru + en).

Tests
- [ ] `tests/accounts-logic.test.ts`, `tests/mock-accounts.test.ts` — list/search/filters/portion, delete without transfer, create without teacher.
- [ ] `tests/mock-developer.test.ts`, `tests/developer-panel-logic.test.ts`, `tests/developer-panel-journal.test.ts` — four budgets, actions, journal feed + people search + export.
- [ ] `tests/mock-groups-stats.test.ts`, `tests/stats-logic.test.ts`, `tests/stats-route-params.test.ts` — new cards, attribution, route.
- [ ] `tests/shell-routes.test.ts`, `tests/shell-services.test.ts` — routes and reminders recipient.
- [ ] new: `tests/domain-student-search.test.ts`, `tests/domain-journal-query.test.ts`, `tests/domain-journal-export.test.ts`, `tests/domain-developer-stats.test.ts`, `tests/domain-number-level.test.ts`.
- [ ] `native-tests/screens-developer.test.tsx`, `native-tests/crawl-developer.test.tsx` — new layout and navigation.
- [ ] Docs: `docs/foundation.md` (navigation of the developer), `CLAUDE.md` (spec list mentions `91-*`).
