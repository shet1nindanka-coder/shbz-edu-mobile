# 91 — Sync: teacher — students, «Об ученике», homework card, parent calls (site changes 17.11 → 08.12.2026)

Addendum to `00-unified-contract.md`, `04-teacher-students.md`, `06-teacher-groups-calls-stats.md`,
`09-data-i18n-math.md` and addenda `90-*`. The specs were extracted from the site around 17–24.11.2026; since
then the site changed the student model at the root. This file maps those changes for ONE area — the teacher's
students, the student card, the homework card, parent calls — and lists everything groups-related that must
leave the app. It does not edit the older files: a line starting with **CORRECTION to `<file>` §x** replaces
that statement.

Markers: **[CODE]** — read from the site code (paths relative to the site repo root, `shbz-edu`);
**[DECISION]** — a choice made here (owner decisions for mobile are quoted as such); **[MOBILE]** — exists only
in the app / mock; **[PROPOSAL]** — shape of the future `/api/mobile/v1` (the site has no mobile API).

Owner decisions already taken for the app (apply throughout): keep mock data; **dates are shown in the device
time zone, rules stay in Moscow time**; **calls are a switch in the «Ученики» header, not a dock item**.

Out of scope here (other sync addenda own them; listed only where they touch this area): open lessons and
co-leaders (`LessonCoTeacher`, `lessonLedBy`), schedule, auto-titles of lessons, the AI planner prompts,
developer accounts search/filters, developer statistics.

Site sources read: `CLAUDE.md`; commits since `b771237` (17.11), chiefly `92064de` and `1f31f9b` (27.11, shared
students, groups removed), `fb91f69` (01.12, AI edit, multi-topic homework), `8a1faac`, `1ad4a52`, `5f09851` (02.12),
`8abd2a1` (08.12, labels); `prisma/schema.prisma`; the `lib/`, `actions/`, `app/api/teacher/**` and
`app/(dashboard)/teacher/**` files cited per section; dictionaries diffed against `b771237`.

---

## 1. Removed

### 1.1 The ownership model (students belonged to a teacher) **[CODE]** `92064de`, `1f31f9b`

- `User.teacherId` is gone from the database. A student is **shared by the platform**: any TEACHER sees any
  student, his progress, homework, solution photos and parent-call journal, and can issue homework, compose a
  lesson and reset the password (`actions/student.ts`, `lib/platform-data.ts` — no `student: { teacherId }`
  filter anywhere).
- There are no "orphan" students, no "owner teacher", no owner change, no transfer of students when a teacher is
  deleted (`actions/account.ts` `deleteTeacherAction`: lessons of the deleted teacher pass to the earliest
  co-leader or get `teacherId = null`; students are untouched).
- **CORRECTION to `04` §0.1, §0.2, §4.6 and `00` §2.8 "Roles" column:** every "T own" for a *student* becomes
  "T any". "Own" survives only for teacher **resources** — lessons and homework drafts (owned via
  `lessonLedBy`, see the planner sync addendum). A foreign *student* no longer yields `404`; only a missing one
  does.
- **CORRECTION to `00` §1.2:** delete `User.teacherId`.

### 1.2 Groups — removed entirely **[CODE]** `1f31f9b`

The site deleted `StudentGroup`, `StudentProfile.groupId`, `Lesson.groupId`, the pages `/teacher/groups`,
`/teacher/groups/[groupId]`, the group attendance table and its PDF, group statistics (`lib/group-statistics.ts`
is deleted), `planner.groups.*`, `planner.groupStatistics.*`, `apiCommon.groupNotFound`, nav labels
`nav.teacher.groups`, `nav.teacher.calls`, `nav.developer.calls`, `nav.developer.statistics`. A lesson is
either individual or an open lesson; "groups will come back later as a kind of calendar event" (site CLAUDE.md).

Everything below must leave the app (types, members, screens, routes, fixtures, tests — file list in §4):

| Layer | Remove |
|---|---|
| Entities (`00` §1.2) | `StudentGroup`; `StudentProfile.groupId`; `Lesson.groupId` |
| Contract path params (`00` §0) | `{groupId}`; 404 code `groupNotFound` |
| DTOs (`00` §1.4.7) | `GroupListMember`, `GroupListItem`, `GroupMember`, `GroupCandidate`, `GroupDetail`, `GroupsListResponse`, `CreateGroupRequest/Response`, `GroupDetailResponse`, `RenameGroupRequest/Response`, `AddMemberRequest/Response`, `AttentionFlag`, `GroupMemberRow`, `GroupStatisticsResponse`, `GroupAttendanceParticipant`, `GroupAttendanceLesson`, `GroupAttendanceResponse` |
| `groupName` / `group` fields | `TeacherStudentLesson.groupName`, `LessonListItem.groupName`, `UpcomingLessonDto.groupName`, `LessonTargetChooser.groups`, `LessonNewFormModel.mode "group"` + `groupId`, `LessonBoardModel.group`, `HomeworkPlanListItem.groupName`, `HomeworkPlanNewModel.groupId`, `CreateLessonInput.groupId`, `CreateHomeworkPlanInput.groupId`, `TeacherLessonEntry.groupName`, student live-lesson DTO `groupName` (`03`; see the student sync addendum) |
| Methods (`00` §2.11, member `groups`) | `listGroups`, `createGroup`, `getGroup`, `renameGroup`, `deleteGroup`, `addGroupMember`, `removeGroupMember`, `getGroupStatistics`, `getGroupAttendance`, `downloadGroupAttendancePdf`; planner `getLessonNewForm({groupId})` and `getHomeworkPlanNewForm({groupId})` variants |
| Screens / nav | `groups.list`, `groups.detail` (ScreenId, registry, routes, the «группы» dock item) |
| Domain | `src/domain/group-statistics.ts` |
| Rate-limit sharing | "5 / 5 min (shared with the group PDF)" → shared with nothing (student report only) |

- **CORRECTION to `06` §1.1–§1.3, §2 (group types), §3.1–§3.5, §3.8, §4.1, §4.2, §6.1–§6.3:** void.
- `06` §3.6 (`setStudentAiProfile`) survives — the editor moved to «Об ученике» (§3.5).
- `06` §3.7 / §4.3 (attendance) survive without the group table: marks are edited only by the chip on the
  lesson board (§2.9); the student PDF report keeps its attendance block (open lessons and lessons with several
  participants).

### 1.3 Removed from the teacher's student UI **[CODE]**

- **Delete student** is DEVELOPER-only (`deleteStudentAction`: `requireUser(UserRole.DEVELOPER)`, redirects to
  `/developer/accounts`). The teacher's list row and the student card have no delete action.
  **CORRECTION to `04` S2, S3, D3:** drop «Удалить» / «Удалить ученика» for TEACHER; D3 lives only on
  `developer.accounts`. `teacherStudents.deleteStudent`: role **D only** (TEACHER → `403 unauthorized`).
- **«Принять вердикты ИИ» + undo** (`1ad4a52`). Removed dictionary keys: `students.review.acceptVerdicts`,
  `acceptVerdictsHint`, `verdictsAccepted`, `undo`, `errors.applyVerdicts`, `errors.undoVerdicts`. The site
  never had a batch status route (`app/api/teacher/number-status/route.ts` takes one number).
  **[DECISION]** remove `teacherStudents.setNumberStatuses` and `SetNumberStatuses*` from the contract and the
  limits table (its only consumer was this button).
- **Progress counters in the student list** (`greenCount…solvedCount`) — the row now shows login + a details
  line (§2.2). `TeacherStudentListItem` is replaced by `TeacherStudentRow`.
- **Teacher home "three nav cards"** (`04` S1, `06` §1.5) and its counters `teacherHome.topics/students/calls.*`.
  `getParentCallCounts` has no consumer → **[DECISION]** remove the method and `GET /teacher/parent-calls/counts`.
- **"Teacher: {name}" line in calls** (`planner.calls.teacher`, `calls.kicker`) and `ParentCallStudentOverview.teacherId/teacherName`.
- **Site `GET /api/teacher/parent-calls?studentId=`** was deleted (`5f09851`). The app keeps
  `getParentCallHistory` as **[MOBILE]** paging (the overview still carries ≤ 20 entries).
- Removed dictionary keys used by the app today (they disappear on `npm run sync:i18n`): `students.list.currentStudents`,
  `students.createForm.name`, `students.detail.report7d/30d/Year` (old texts — keys kept, texts changed),
  `students.review.solved`, `red`, `unmarked`, `photosTitle`, `students.assign.steps`, `students.accountForm.ownerTeacher`,
  `students.directory.tabsAria/tabWithCount/search*`, `studentsManager.*` owner keys, `teachersManager` transfer keys,
  `students.accounts.notices.owner*/teacherDeleted/teacherTransfer`, all of `planner.groups`, `planner.groupStatistics`,
  `planner.calls.kicker`, `planner.calls.teacher`, `apiCommon.groupNotFound`, `apiPlanner.studentDeadlines`.

---

## 2. Changed

### 2.1 Access matrix after the change **[CODE]**

| Operation | TEACHER | DEVELOPER | Gate |
|---|---|---|---|
| Students list, student card (all tabs), «Об ученике» | any student | **no** (pages `requireUser(TEACHER)`) | layout + pages |
| Favorite star | own favorites | `403 unauthorized` (site 401) | `favorite/route.ts` |
| Create student | yes (lands in his favorites) | via accounts | `createStudentAction` |
| Reset student password | any student | any | `resetStudentPasswordAction` |
| Delete student | **no** | yes | `deleteStudentAction` |
| Issue homework | any student | any | `homeworks/route.ts` POST |
| Cancel homework / AI edit of issued homework | issuer, or `issuedById === null` | any | `issuedById` check → `403 cancelNotIssuer` / `editNotIssuer` |
| View / review homework, photos, set number status | any student | status: `403 unauthorized` | `number-status` TEACHER only |
| Speed + note (`setStudentAiProfile`) | any | any | `actions/student-profile.ts` |
| Portrait GET/POST | any | any (no UI) | `portrait/route.ts` |
| Progress history | any student | any | `progress-history.ts` |
| Student lessons tab | lessons he leads or co-leads | — | `ownResourceWhere` = `lessonLedBy` |
| Student PDF report, homework PDF | any | any | export routes |
| Parent calls list | any student (scoped view) | all, read-only | `calls/page.tsx` |
| Record a call | any student | `403 unauthorized` (site 401) | `parent-calls/route.ts` |
| Parent-call reminders (bell) | **never** | only recipient | `ensureParentCallDueNotifications` |
| Attendance chip | lessons he leads | any | `attendance/route.ts` |

**CORRECTION to `00` §2.8:** roles column: `getStudentCard`, `getStudentHomeworks`, `getAssignBoard`,
`setNumberStatus`, `listStudentLessons` → "T"; `issueHomework`, `resetStudentPassword`, `downloadStudentReport`,
`getProgressHistory` → "T · D"; `deleteStudent` → "D"; `cancelHomework` → "T issuer · D" with
`403 cancelNotIssuer` (dict `apiPlanner.homeworks.cancelNotIssuer`).

### 2.2 Students list (`04` S2) **[CODE]** `lib/student-list.ts`, `lib/teacher-students.ts`, `app/(dashboard)/teacher/students/page.tsx`

**Scope.** `StudentListScope = "favorites" | "all"` (legacy `?scope=mine` → `favorites`). Rule
`resolveStudentListScope(params, favoritesCount)`: a non-empty query → `"all"` (search always covers the whole
platform); else the explicit scope; else `"favorites"` if the teacher has ≥ 1 favorite, otherwise `"all"`.
DEVELOPER is always `"all"` and has `counts.favorites = 0` (no scope switch shown).

**Search** (`resolveUserSearchIds`): words = `normalizeSingleLineText(q).toLowerCase().split(" ")`, max 80 chars;
**every** word must occur in `lower(name)` with `ё→е` **or** in `lower(email)`; each word also matches in the
other keyboard layout (`studentSearchVariants`: `EN_KEYS = "qwertyuiop[]asdfghjkl;'zxcvbnm,.\`"` ↔
`RU_KEYS = "йцукенгшщзхъфывапролджэячсмитьбюё"`; digits and `@ _ - .` are the same in both; a word with any other
unmapped char gets no layout variant). Substring match, LIKE-escaped.

**Filters** (`StudentListFilters`, URL `?activity=&hw=&sort=`):
- `activity: "active"` — a `ProgressStatusEvent` in the last **7** days (`STUDENT_ACTIVE_DAYS`); `"inactive"` —
  none in the last **14** days (`STUDENT_INACTIVE_DAYS`);
- `hw: "has" | "none"` — has / has no homework with `deadlineAt >= now`;
- `sort: "name"` (default; `name asc, id asc`) | `"new"` (`createdAt desc, id asc`).

**Paging:** `STUDENT_LIST_STEP = 30`, `STUDENT_LIST_MAX = 300`; `show` is clamped to `[30, 300]`;
`nextStudentListShow(show, total)` = `null` when `show >= total || show >= 300`, else `min(300, show + 30)`.
Footer texts `students.scope.shownOf` «Показано {shown} из {total}», `showMore`, `refineSearch` (at the cap).

**Row** (`page.tsx`): star (toggle, §3.2) · avatar initials · name (whole row opens the student) · login ·
muted details line · chevron. Details (`studentRowDetailsFormatter`): `[homeworkDue ? format(row.homeworkInWork,
{date: "7 дек."}) : null, lastActive ? format(row.lastActive, {when}) : null].join(" · ")`, where
`homeworkDue = min(deadlineAt >= now)` over the student's homework, `lastActive = max(ProgressStatusEvent.createdAt)`,
`when` = `row.today` / `row.yesterday` / `plural(row.daysAgo)` by **calendar days of the device zone** (owner
decision). No activity → nothing (`row.neverActive` exists but is unused on the site). Date format
`{ day: "numeric", month: "short" }` in the device zone.

**Empty states** (exact precedence): query → `scope.notFoundTitle` + `notFoundHint`; any filter →
`toolbar.emptyTitle` + `emptyHint`; scope favorites → `scope.favoritesEmptyTitle` + `favoritesEmptyHint`; else
`list.empty` (no hint).

**Toolbar** (`StudentListToolbar` on `ListToolbar`): search field `toolbar.searchPlaceholder` «Найти ученика»
(as-you-type); trigger button = current scope label (`★ ` + `scope.favorites`, or `scope.all`; during a search —
`scope.all`) with the found count; panel `toolbar.panelTitle` with groups: «Показывать» (`toolbar.show`; options
favorites/all with counts; picking one clears `q`), «Активность», «ДЗ», «Порядок»; non-default choices appear as
removable chips (`toolbar.removeFilter`), `toolbar.resetAll`, `toolbar.done`; `toolbar.found` «Найдено: {n}» when
searching. **[MOBILE]** On the phone this is a search field + a sheet with the same groups; one `ScopeSegment`
may replace the «Показывать» group (design doc rules).

**Order of the page:** the list first, the «Добавить ученика» form below (`list.addStudent`). Section header —
§2.8 (switch to calls). Notices: the 13 `students.list.notices.*` rows of `04` S2 stay; `studentDeleted` /
`studentDelete*` can no longer occur for a TEACHER.

**CORRECTION to `04` S2 "Mobile":** no "⋯ → delete"; row actions = the star only; reset password lives in the
card's "⋯" (§2.4).

### 2.3 Create student (`04` S2a, §3.1) **[CODE]** `components/student-create-form.tsx`, `lib/login-suggest.ts`, `actions/student.ts`

- Fields: `createForm.firstName` «Имя» (placeholder «Мария»), `createForm.lastName` «Фамилия» («Смирнова»), each
  `maxLength = floor(120 / 2) = 60`; `createForm.login` «Логин» (placeholder `autoPlaceholder` «подставится сам»,
  `maxLength 254`, no autocapitalise/autocorrect); `createForm.password` «Пароль» with the link
  `createForm.anotherPassword` «Другой»; hint `createForm.autoHint` (in `<Hint>`); submit `createForm.submit`
  «Добавить ученика» / `creating` «Создаём…». Submit disabled until first + last name + login are non-empty and
  the password passes the policy.
- `name = composeStudentName(first, last)` = both trimmed, inner whitespace collapsed, joined by one space
  («Имя Фамилия»).
- Login while the teacher has not edited it: `suggestStudentLogin(first, last)` = `[last, first]`
  → `transliterateRuToLatin` (already in `src/domain/password-generate.ts`) → each part sliced to 24 →
  non-empty parts joined with `.` («Смирнова Мария» → `smirnova.mariya`); no Latin letters at all →
  `uchenik` + 4 random chars from `"23456789"`. Clearing the field re-enables the suggestion.
- Password while not edited: `generatePasswordFromName(fullName)` once per name (blur of a name field, or on
  submit if still empty); «Другой» forces a new one.
- Request: `name`, `login` (normalised lower-case), `password`, **`loginAuto: true` when the login was not edited**.
- Server: validation as before (`invalid`); in-memory limiter 20 / 10 min per `teacher:ip` **and** persistent
  20 / 10 min per teacher (`rateLimited`); login taken and `loginAuto` → `nextFreeLogin(base, taken)` =
  `base`, `base2`, `base3`… (up to 200 tries, result ≤ 254 chars) else `409 exists`; login taken and not auto →
  `409 exists`. The created student **is added to the creator's favorites**
  (`favoritedBy: { create: { teacherId } }`). Audit `student.create`; realtime `students-changed`.
- Response carries the **final** login; the credentials dialog (D1) shows it.
- **CORRECTION to `00` §1.4.4:** `StudentCreateInput = { name: string; login: string; password: string; loginAuto?: boolean }`;
  `CreatedStudent.email` = the final (possibly numbered) login.

### 2.4 Student card shell (`04` S3) **[CODE]** `students/[studentId]/layout.tsx`, `components/teacher-student-tabs.tsx`

- Header: back `detail.backToAll`, title = name, subtitle = login. Actions in one row with the tabs:
  menu `detail.report` «Отчёт» (aria `reportAria`, icon download) with `report7d` «За 7 дней», `report30d`
  «За 30 дней», `reportYear` «За учебный год»; menu «⋯» (`detail.moreActions`) with only
  `passwordReset.button` «Сменить пароль». **No delete.**
- Tabs (4, in order):

| # | Site route | Label / short (≤ 429 px) | Mobile ScreenId |
|---|---|---|---|
| 1 (default) | `/teacher/students/{id}` | `detail.tabAbout` «Об ученике» / `tabAboutShort` «Сводка» | **`teacher.student.about`** (new) |
| 2 | `/teacher/students/{id}/review` | `tabReview` / `tabReviewWithCount` «Проверка ДЗ · {n}»; short `tabReviewShort(WithCount)` | `teacher.student.review` (moved) |
| 3 | `/teacher/students/{id}/assign` | `tabAssign` / `tabAssignShort` | `teacher.student.assign` |
| 4 | `/teacher/students/{id}/lessons` | `tabLessons` | `teacher.student.lessons` |

  `n` = active homework count (unchanged rule). **CORRECTION to `04` S3:** the review tab is no longer the default
  and no longer at the card's root URL.
- Links that mean "go check homework" («Требует внимания», progress-history homework reference, draft board)
  open `/review` (`#homework-{assignmentId}` on the site → `NavTarget { screen: "teacher.student.review",
  studentId, assignmentId }`); a student's **name** anywhere opens «Об ученике».

### 2.5 Homework review card (`04` S4) **[CODE]** `components/teacher-homework-review-list.tsx`, `review/page.tsx`, `lib/platform-data.ts`

- **Label:** `homeworkAssignmentLabel({ title, orderInTopic, mainTopicTitle })` = own title, else
  `common.homeworkNTopic` «ДЗ {n} · {topic}» (new key), else `common.homeworkN` (`lib/auto-title.ts` `homeworkLabel`).
  Second line: `homeworkLabelTopics` (all topics, only when the label does not already name them: own title, or
  several topics) + `review.issuedOn` «выдано {date}» (short date, device zone).
- **Multi-topic homework** (`fb91f69`): numbers may come from several topics. `topicId` / `mainTopicTitle` = main
  topic (`pickMainTopicId`: most numbers, ties → first seen); `topicTitle` = `assignmentTopicsTitle` = main
  topic first, then the others in number order, joined by `", "`. Each number carries **its own** `topicId` /
  `topicTitle`; its note and status are saved under its own topic. Do not validate numbers against `topicId`.
- **Head (2×2):** label ↔ deadline (`review.deadlineLabel` «Срок», date-time + countdown from
  `homeworkDeadlineState`: `deadlineToday`, `deadlineTomorrow`, `deadlineInForms`, `deadlineOverdueToday`,
  `deadlineOverdueForms`; computed in the device zone); stats ↔ actions. Stats: three dot+number boxes —
  `statusSolved` `{solved}/{total}`, `statusRed` `{red}`, `statusUnmarked` `{total − marked}` (`statusAria`).
  Actions: «PDF ▾» (`pdfMenu`, `pdfAria`) with `pdfTasks` «Задания» / `pdfAnswers` «Ответы» (§3.7); «Изменить с ИИ»
  (`aiEdit.open`, sparkles; shown iff `aiEditAvailable && canCancel`, disabled while an edit is running); «⋯»
  (`moreActions`) with `cancelLabel` «Отменить ДЗ» (shown iff `canCancel`). Below: progress bar of `solvedPercent`.
- **Cancel confirm** texts: `cancelTitle`, `cancelLine1`, then — iff `photoGallery.total > 0 || checks.length > 0` —
  `cancelFilesBefore` + **`cancelFilesStrong`** + «:» + `cancelFilesPhotos {n = photoGallery.total}` [«,»]
  `cancelFilesChecks {n = checks.length}` + `cancelFilesAfter`; then `cancelLine3`; buttons `cancelConfirm` /
  `cancelPending`. Error `errors.cancel`; server `403 cancelNotIssuer`.
- **Photos** (`8a1faac`): show `photoGallery`, never `photos` alone — after a DONE check the batch is detached
  from the homework and lives only in the check. `buildHomeworkPhotoGallery(attached, checkPhotos)`: `pending` =
  attached now (dedupe by `fileId`); `checked` = batches per check, newest check first, a photo appears once (in
  `pending` if attached, else in its newest check); `total` = all. Empty → `review.noPhotos` «Ученик пока не
  прикладывал фото решений к этому ДЗ.» (text changed). `lastAutoCheck` is now «Последняя автопроверка — {date}».
- Completed homework stays folded under `review.completedHomeworks` «Выполненные ДЗ ({n})». Attention sort unchanged.
- Injection banner, verdict chips, history of checks, diagnostics: unchanged (`04` S4).

### 2.6 Assign tab (`04` S5) **[CODE]** `components/teacher-homework-assign-board.tsx`, `lib/homework-issue.ts`

- The selection **survives switching topics**; topic picker option shows `assign.topicOptionSelected`
  «{label} · выбрано {n}»; counter `assign.selectedAcrossTopics` «Выбрано: {n} · тем: {topics}» when > 1 topic.
- The request **omits `topicId`**; the server picks the main topic. `issuedById` = caller.
- **CORRECTION to `00` §1.4.4:** `IssueHomeworkRequest = { studentId; homeworkNumberIds; deadlineAt; title?; topicId? /* legacy, ignored by the app */ }`.

### 2.7 Progress history (D4, `04` §3.8) **[CODE]** `lib/progress-history.ts`

Any TEACHER or DEVELOPER, any student (`403 forbidden` for other roles). `reference`: lesson — only if the
**viewer leads or co-leads** that lesson (DEVELOPER: any); homework — TEACHER only, opens
`teacher.student.review` with `assignmentId`. Page size 20, limit 90 / 60 s — unchanged.

### 2.8 Parent calls (`06` §1.4, §3.10, §4.4) **[CODE]** `app/(dashboard)/teacher/calls/page.tsx`, `lib/parent-calls.ts`, `parent-calls/route.ts`

- **Place:** second page of the «Ученики» section (DEVELOPER: of «Аккаунты»). `StudentsSectionHeader`: kicker =
  `students.list.kicker` (D: `students.accounts.kicker`); two titles side by side — `students.list.title`
  (D: `students.accounts.title`) and `planner.calls.title`; the open one is the heading with a dot, the other is
  muted and switches pages. **[DECISION] (owner)**: in the app this is a two-item switch in the screen header of
  the «ученики» tab (D: «аккаунты» tab), not a dock item. No segmented control under the header (site rule).
- **Scope:** TEACHER — the same toolbar as the list, but the favorites option is
  `★ ` + `scope.favoritesWithLessons` «Избранные и занятия на неделе» = `teacherFocusStudentsWhere` (§3.3);
  filter groups `activity`, `hw` only (no sort: rows are sorted by urgency); no paging (all matching rows).
  DEVELOPER — no scope option (always all), same two filters, read-only.
- **Deep link** `?studentId=X` with no explicit scope → scope `"all"` (the student may be outside the focus);
  the row is highlighted 1.5 s (unchanged).
- **Rows:** unchanged texts (`06` §1.4) minus the teacher line. History entries show «— {teacherName}» to
  DEVELOPER only (data is present for both). Summary line `calls.summary` counts the **shown** rows.
- **Empty:** query → `scope.notFound*`; filter → `toolbar.empty*`; favorites scope → `scope.favoritesEmpty*`;
  else the old `calls.empty*` card.
- **Record:** any TEACHER for any student; `404 studentNotFound` only for a missing student. Limit 60 / 60 s,
  comment ≤ 4000 (`normalizeMultilineText`). Site response `{ call }` (no `reminder`; the app's
  `RecordCallResponse.reminder` stays a **[MOBILE]** convenience computed by the mock). REACHED marks read the
  unread `parent_call_due` notifications with href `/developer/calls?studentId=X` **or** the legacy
  `/teacher/calls?studentId=X`, for every recipient.
- **Reminders:** recipient = **DEVELOPER only** (`ensureParentCallDueNotifications(developerId)` on opening
  `/developer/calls` and on the developer's `GET /api/notifications`), over **all** students, href
  `/developer/calls?studentId={id}`. TEACHER never receives them. Dedup / two-per-period / 60 s throttle unchanged.
- The journal is one per student, shared by all teachers.
- **CORRECTION to `06` §4.4 "Privacy rules":** comments are returned to any TEACHER and to DEVELOPER (still never
  to STUDENT, never in notifications, logs, push payloads or statistics). "A teacher must not learn whether a
  foreign student exists" — void.

### 2.9 Attendance chip (replaces the group table) **[CODE]** `components/lesson-attendance-toggle.tsx`, `attendance/route.ts`

On the lesson board, in each participant card header, **shown only when the lesson's derived status is not
`PLANNED`**. Tap cycles `nextAttendance`: PRESENT → LATE → ABSENT → EXCUSED → PRESENT (UNKNOWN → PRESENT).
Optimistic; on failure roll back and show `schedule.board.attendanceFailed` «не сохранилось». Label
`planner.attendance.labels[value].label`, aria `schedule.board.attendanceAria` «Посещаемость: {label}. Нажмите,
чтобы изменить», hint `attendanceHint`. Tones: PRESENT green, LATE yellow, ABSENT red, EXCUSED neutral, UNKNOWN
outline. `PATCH …/participants/{participantId}/attendance` — leaders of the lesson (`lessonLedBy`) or DEVELOPER,
kind `LESSON` only; `400 invalidMark`, `404 participantNotFound`; 240 / 60 s; publishes `lesson-activity`.
**CORRECTION to `00` §2.11:** `groups.setAttendance` screens = `planner.lessonBoard` (no longer `groups.detail`).

### 2.10 Teacher home (`04` S1) **[CODE]** `app/(dashboard)/teacher/page.tsx`, `lib/teacher-attention*.ts`, `lib/teacher-students-pulse.ts`

The site home (since 17.11) is: header (`teacherHome.kicker` · date, `title`) → left: next lesson card
(`teacherHome.next.*`, owned by the planner/schedule sync addendum) + «Требует внимания»; right: «Ученики» pulse +
«Материалы» reference. The app keeps its own layout (`glass-over-paper.md` §7) but takes the **data and rules**
below. **Focus set** (both blocks) = `defaultStudentsWhere(viewer)` = favorites ∪ students of the teacher's
lessons (lead or co-lead, kind LESSON, `finishedAt = null`) with `startsAt ∈ [now − 240 min, now + 7 days]`
(`upcomingLessonStartWindow`, `LONGEST_LESSON_MINUTES = 240`, `UPCOMING_LESSON_DAYS = 7`).

**«Требует внимания»** (`buildAttentionQueue`): per focus student one `StudentAttention` or nothing:
- `overdue` = homework with attention rank 0 (`homework-attention.ts`, already ported); `review` = UNCERTAIN
  verdicts of the latest DONE check of each not-completed homework whose number status was **not** changed after
  `checkedAt`, plus lesson submissions UNCERTAIN without a teacher result while the lesson is live or its results
  are closed (`isLessonDoubtAwaitingTeacher`); `red` = current RED numbers.
- `reason` = overdue ? "overdue" : review > 0 ? "review" : red > 0 ? "red" : (skip). `level` = danger / warn / none.
- one `CallsAttention` row over the focus students: overdue / due reminder counts, names longest-first (≤ 3 +
  `andMore`); absent when both are 0.
- order `compareAttention`: level; students before calls within a level; overdue days desc, red desc, review
  desc, overdue count desc, name (ru).
- row texts `describeAttentionItem` (chip: `overdueChipDays` / `overdueChip` / `reviewChipForms` /
  `redChipForms` / `callsOverdueChip` / `callsDueChip`; ≤ 3 details: `overdueOne` + `overdueCount` or
  `overdueManyForms`, `reviewForms` / `reviewLessonForms`, `redForms`, `inProgressForms`). Target: review from a
  lesson only → `planner.lessonBoard`; else `teacher.student.review`; calls row → `calls.list`.
- Filter «Всё / Срочное» (`filterAll` / `filterUrgent`) shown only when 0 < danger rows < all rows; 6 rows
  visible, then `showMore`; «Срочное» mode adds `waiting` line. Empty: `emptyTitle` «Всё проверено» + `emptyText`.

**«Ученики» pulse** (`getTeacherStudentsPulse`): all focus students sorted by `sortStudentsPulse` (red desc →
longest idle first, never-active = ∞ → name ru); first `PULSE_LIMIT = 8` shown; link `pulse.allCount` «Все мои
ученики ({n})» → `teacher.students`. Row: initial, name, red chip `pulse.redForms`, streak `pulse.streakForms`,
meta `describePulseMeta`: a not-yet-started lesson **today** → `pulse.lessonToday` «занятие сегодня в {time}»;
no activity → `noActivity`; else `pulse.meta` «{n} за 7 дней · {last}» (`today` / `yesterday` / `daysAgoForms` /
`longAgo` beyond 30 days). Empty: `pulse.empty` + button `pulse.addStudent` → `teacher.students`.

**«Материалы»:** `reference.materials` with `topicForms` / `numberForms` / `fileForms` of the global counts →
`content.topics`. Calls are **not** in the reference (they are the attention row).

**CORRECTION to `04` S1, §2.1 and `06` §1.5:** replaced by this section.

### 2.11 Realtime **[CODE]** `lib/dashboard-realtime.ts`, CLAUDE.md "Realtime"

A teacher receives progress / deadline events only for his **focus set** (re-read every 5 min); `students-changed`
(create / delete student) goes to every staff user. **[MOBILE]** mock realtime: filter `student-*` events for a
TEACHER by the focus set; invalidate `teacherStudents.listStudents`, `getTeacherHome`, `groups.getParentCallsOverview`
on `students-changed` and on a favorite toggle.

### 2.12 Error codes and limits (delta to `00` §0, §2.14, `src/api/types/limits.ts`)

| Code | HTTP | Where | Dict |
|---|---|---|---|
| `cancelNotIssuer` | 403 | `cancelHomework` | `apiPlanner.homeworks.cancelNotIssuer` |
| `editNotIssuer` | 403 | `requestHomeworkAiEdit` | `apiPlanner.homeworks.editNotIssuer` |
| `editWhileChecking` | 409 | `requestHomeworkAiEdit` | `apiPlanner.homeworks.editWhileChecking` |
| `editInstructionRequired` | 400 | `requestHomeworkAiEdit` | `apiPlanner.lessonItems.editInstructionRequired` |
| `plannerUnavailable` | 503 | AI edit, portrait | `apiPlanner.lessons.plannerUnavailable` |
| `budgetExhausted` / `queueFull` | 429 / 503 | AI edit, portrait | `planner.planErrors.*` |
| `editInProgress` | 409 | `studentWork.startHomeworkCheck` while an edit is < 3 min old | `apiStudent.homeworkChecks.editInProgress` |
| `groupNotFound` | — | removed | — |

New `PlanErrorCode` values used by the edit state: `editNoChanges`, `editWhileChecking` (`setFull` belongs to the
planner addendum). Limits: `api:teacher-student-favorite` 120 / 60 s; `api:student-portrait` 20 / 60 s (POST);
`api:student-portrait-status` 120 / 60 s (GET); `api:homework-ai-edit` 20 / 60 s; `api:homework-ai-edit-status`
120 / 60 s; `homework-pdf` 30 / 60 s; daily budget `api:ai-portraits:global` = `max(10, floor(aiPlanDailyLimit / 2))`
(fixed UTC-midnight window like the other AI budgets); AI edit consumes **one** slot of `aiPlanDailyLimit`.
Remove `api:teacher-number-status`'s second method and the group-PDF share of `report-pdf`.

---

## 3. Added

### 3.1 Entities (`00` §1.2) **[CODE]**

```ts
export interface TeacherFavoriteStudent { teacherId: string; studentId: string; createdAt: IsoDateTime }  // PK (teacherId, studentId); cascade on either user
export interface HomeworkAssignment { /* … existing … */ issuedById: string | null /* SetNull */; aiEdit: HomeworkAiEditState | null }
/** Stored JSON (never sent as is). lib/homework-edit.ts */
export type HomeworkAiEditState = { status: "pending" | "done" | "failed"; requestedAt: IsoDateTime; finishedAt?: IsoDateTime;
  instruction: string; topicIds: string[]; error?: PlanErrorCode; summary?: string | null; removed?: number; added?: number };
```

`StudentProfile.aiPortrait` / `portraitUpdatedAt` already exist; they are now written (§3.5).

### 3.2 Types (`00` §1.4.4) **[PROPOSAL]**

```ts
export type StudentListScope = "favorites" | "all";
export type StudentActivityFilter = "active" | "inactive";
export type StudentHomeworkFilter = "has" | "none";
export type StudentListSort = "name" | "new";
/** Same keys as the site URL. Omitted = default. */
export type StudentListQuery = { scope?: StudentListScope; q?: string; show?: number /* 30..300 */;
  activity?: StudentActivityFilter; hw?: StudentHomeworkFilter; sort?: StudentListSort };
export type StudentScopeCounts = { favorites: number; all: number };

export type TeacherStudentRow = { id: string; name: string; email: string; favorite: boolean;
  lastActiveAt: IsoDateTime | null;      // max ProgressStatusEvent.createdAt
  homeworkDueAt: IsoDateTime | null };   // nearest deadlineAt >= now
export type TeacherStudentsPage = { scope: StudentListScope /* resolved */; counts: StudentScopeCounts; query: string;
  total: number; students: TeacherStudentRow[] /* ≤ show */; nextShow: number | null };

export type StudentPulseRow = { id: string; name: string; redCount: number; lastActiveAt: IsoDateTime | null;
  solved7: number; streak: number; lessonAt: IsoDateTime | null /* not-started lesson today (device day) */ };
export type StudentAttentionItem = { kind: "student"; id: string; name: string; level: "danger" | "warn" | "none";
  reason: "overdue" | "review" | "red";
  overdue: { count: number; deadlineAt: IsoDateTime /* of the top one; days computed on the client */; topicTitle: string; solved: number; total: number } | null;
  review: number; reviewLessonId: string | null; red: number; inProgress: number };
export type CallsAttentionItem = { kind: "calls"; level: "danger" | "warn"; due: number; overdue: number; names: string[] };
export type TeacherHomeSummary = {                                     // replaces the old shape
  stats: { totalTopics: number; totalNumbers: number; totalFiles: number };
  pulse: { total: number; rows: StudentPulseRow[] /* ≤ 8, sorted */ };
  attention: Array<StudentAttentionItem | CallsAttentionItem>;           // sorted by compareAttention (Moscow days)
};

// «Об ученике»
export type OverviewHomeworkState = "done" | "partial" | "untouched";
export type StudentOverviewDto = {
  isEmpty: boolean;
  current: {
    topics: Array<{ id: string; title: string; total: number; green: number; yellow: number; red: number;
      solvedPercent: number; lastActivityAt: IsoDateTime | null; workingLevel: number | null; maxSolvedLevel: number | null }>; // ≤ 4
    lessons: Array<{ title: string | null; date: IsoDateTime; topics: string[]; total: number; solved: number;
      partial: number; notSolved: number; skipped: number; unmarked: number }>;                                              // ≤ 3
    homeworks: Array<{ topic: string | null; issuedAt: IsoDateTime; deadlineAt: IsoDateTime | null; total: number;
      green: number; yellow: number; red: number; untouched: number; state: OverviewHomeworkState; overdue: boolean }>; // ≤ 3
  };
  level: { speed: number | null; green: number; yellow: number; red: number; cleanPercent: number | null;
    solvedByWeek: number[] /* 4, old → current */; weekStarts: IsoDateTime[]; solvedLast7Days: number; solvedLast30Days: number;
    lessonAverage: { total: number; solved: number; lessons: number } | null };
  weak: { mistakes: Array<{ kind: ErrorKind; count: number }> /* ≤ 4 */; errorTopics: Array<{ topic: string; count: number }> /* ≤ 3 */;
    redTopics: Array<{ id: string; title: string; red: number }> /* ≤ 5 */; lessonNotSolved: number };   // `weak.notes` is NOT sent
  discipline: { attendance: { present: number; late: number; absent: number; excused: number; total: number };
    homework: { total: number; done: number; partial: number; untouched: number; overdue: number };
    activeDays30: number; lastActivityAt: IsoDateTime | null };
};
export type StudentPortraitStatus = { portrait: string | null; updatedAt: IsoDateTime | null; pending: boolean; failed: boolean };
export type StudentOverviewResponse = { student: { id: string; name: string }; overview: StudentOverviewDto;
  speed: number | null; aiNote: string | null;
  portrait: StudentPortraitStatus;            // outdated portraits arrive as { portrait: null, updatedAt: null }
  portraitNeedsRefresh: boolean;              // aiAvailable && portraitNeedsRefresh(...)
  aiAvailable: boolean };                     // settings.aiEnabled (resolvePlannerGate)

// Homework card
export type HomeworkPhotoRef = { fileId: string; originalName: string };
export type HomeworkPhotoGallery = { pending: HomeworkPhotoRef[];
  checked: Array<{ checkId: string; sentAt: IsoDateTime; status: SolutionCheckStatus; photos: HomeworkPhotoRef[] }>; total: number };
export type HomeworkAiEditView = { status: "pending" | "done" | "failed"; requestedAt: IsoDateTime; instruction: string;
  error: PlanErrorCode | null; summary: string | null; removed: number; added: number; canRetry: boolean };
```

**CORRECTION to `00` §1.4.4** `TeacherHomeworkAssignment`: add `mainTopicTitle: string`, `canCancel: boolean`
(D: true; T: `issuedById === null || issuedById === viewer.id`), `aiEdit: HomeworkAiEditView | null`,
`photoGallery: HomeworkPhotoGallery`; `topicTitle` = all topics joined; `numbers[]` add `topicId`, `topicTitle`.
`TeacherStudentHomeworks` add `aiEditAvailable: boolean` (`aiEnabled && homeworkPlanEnabled`). `issuedById` is
not sent.

**[DECISION]** Where the site sends "N days ago" computed in the reader's zone (`daysSinceActivity`), the DTO
sends the instant (`lastActivityAt`) and the client computes calendar days in the **device** zone (owner
decision). Counting rules stay Moscow: `activeDays30` (Moscow days), week buckets (`week-buckets.ts`).

**CORRECTION to `00` §1.4.7:** `ParentCallStudentOverview` drop `teacherId`, `teacherName`;
`ParentCallsOverviewResponse = { canRecord: boolean; scope: StudentListScope; scopeCounts: StudentScopeCounts;
students: ParentCallStudentOverview[]; counts: { overdue: number; due: number; total: number } }` (`counts` over
the returned rows). Delete `ParentCallCounts`.

### 3.3 Mock rules **[MOBILE]** (port the pure site functions into `src/domain/`)

| Port to | From | Exports used |
|---|---|---|
| `src/domain/student-list.ts` | `lib/student-list.ts` | `parseStudentListParams` (as a query normaliser), `resolveStudentListScope`, `studentSearchWords`, `studentSearchVariants`, `nextStudentListShow`, constants |
| `src/domain/login-suggest.ts` | `lib/login-suggest.ts` | `composeStudentName`, `suggestStudentLogin`, `nextFreeLogin` |
| `src/domain/student-overview.ts` | `lib/student-overview.ts` (+ `numberLevel` from `lib/number-level.ts`) | `buildStudentOverview`, `resolveWorkingLevel` |
| `src/domain/student-portrait.ts` | `lib/student-portrait.ts` (pure part) | `PORTRAIT_RULES_SINCE = 2026-12-01T11:48:00Z`, `PORTRAIT_REFRESH_INTERVAL_MS = 24 h`, `PORTRAIT_IN_FLIGHT_MS = 3 min`, `isPortraitOutdated`, `portraitNeedsRefresh`, `parsePortraitResponse` (max 1400 chars) |
| `src/domain/homework-photos.ts` | `lib/homework-photos.ts` | `buildHomeworkPhotoGallery`, `withoutPhotoHolders` |
| `src/domain/homework-edit.ts` | `lib/homework-edit.ts` (pure part) | `HOMEWORK_EDIT_IN_FLIGHT_MS = 3 min`, `HOMEWORK_EDIT_STALE_MS = 15 min`, `HOMEWORK_EDIT_RESULT_VISIBLE_MS = 60 min`, `parseHomeworkAiEditState`, `isHomeworkEditPending`, `canRequestHomeworkEdit`, `toHomeworkAiEditView`, `planHomeworkEdit` |
| `src/domain/teacher-attention.ts` | `lib/teacher-attention.ts` | `summarizeStudentAttention`, `isLessonDoubtAwaitingTeacher`, `summarizeCalls`, `compareAttention`, `buildAttentionQueue`, `describeAttentionItem`, `describeWaitingLine` |
| `src/domain/teacher-pulse.ts` | `lib/teacher-students-pulse.ts` (pure part) | `PULSE_LIMIT`, `calendarDaysAgo`, `sortStudentsPulse`, `describeLastActivity`, `describePulseMeta`, `pickLessonsToday` |
| `src/domain/homework-label.ts` | re-port `lib/homework-label.ts` + `lib/auto-title.ts` | `homeworkLabel` with `mainTopicTitle`, `homeworkLabelTopics`, `homeworkLabelWithTopics` |
| `src/domain/homework-topics.ts` | `lib/homework-topics.ts` | `pickMainTopicId`, `assignmentTopics`, `assignmentTopicsTitle` |

Rules the mock members implement:

1. **Guards** (`src/mock/rules/guards.ts`): `student(viewer, id)` → any STUDENT row for TEACHER/DEVELOPER, else
   `404 studentNotFound`; delete `group(...)`; `canActOnStudent` no longer reads `teacherId`. Lesson ownership
   unchanged here (co-leaders: planner addendum).
2. **Queries** (`rules/queries.ts`): delete `studentsOfTeacher`, `group*`; add `favoriteIds(teacherId)`,
   `focusStudents(teacherId, now)` (= favorites ∪ students of `lessonsLedBy(teacherId)` of kind LESSON,
   `finishedAt === null`, `startsAt ∈ [now − 240 min, now + 7 d]`), `searchStudents(q)` (port of
   `resolveUserSearchIds`, role STUDENT), `studentFilters(filters, now)`.
3. `listStudents(query)`: TEACHER only. counts = `{ favorites: |favorites|, all: |students| }`;
   scope = `resolveStudentListScope`; base = favorites | all; ∩ search ∩ filters; sort; slice `show`.
4. `setStudentFavorite(id, on)`: idempotent upsert / delete; `404 studentNotFound` only when adding a missing
   student; emits the local invalidation of lists, home and calls.
5. `createStudent`: §2.3 incl. `loginAuto` numbering; inserts a favorite row for the creator.
6. `deleteStudent`: DEVELOPER only; cascade as before + favorites rows.
7. `getTeacherHome`: focus set → attention (port, Moscow days for ordering), pulse (`solved7`, `streak` from the
   existing streak/timeline helpers, `lessonAt` by `pickLessonsToday` with the Moscow day in the mock),
   global `stats`.
8. `getStudentOverview(id)`: build `OverviewInput` from the store — topics with every bank number and the
   student's status/`statusChangedAt`; `errorKinds` / `errorProfile` from `HomeworkCheckResult.errorKind` of DONE
   checks of the last 30 days **excluding the photo group** (`UNREADABLE`, `NOT_FOUND`, `CROPPED` — `CROPPED` is
   added to `ErrorKind` by the student sync addendum); `lessonHistory` = last 8 LESSON lessons with items of this
   student (by `createdAt` desc; per item result counts); `homeworkHistory` = last 8 assignments; attendance =
   participants of LESSON lessons with `startsAt` in the last 70 days and ≤ now. `lastChangeAt` = max of status
   changes, lesson dates, homework `createdAt`.
9. **Portrait job:** `requestStudentPortrait(id, force)`: pending → `{ pending: true }` without a new job;
   missing student `404`; `!aiEnabled` → `503 plannerUnavailable`; `isEmpty || (!needsRefresh && !force)` →
   `{ pending: false }`; budget refused → `429 budgetExhausted` / `503 queueFull`; else mark pending, schedule a
   job on the mock clock (same timing as plan generation, `90-addendum-6` §5) that writes `aiPortrait` (3 short
   paragraphs scripted from the facts, in the caller's locale, no number codes) and `portraitUpdatedAt = now`, or
   sets `failed` (debug switch "AI fails"). `getStudentPortrait` → status; outdated → `null`s.
10. **AI edit job:** `requestHomeworkAiEdit(id, instruction)`: trim, slice 500; empty → `400
    editInstructionRequired`; missing `404 homeworkNotFound`; TEACHER not issuer (and `issuedById !== null`) →
    `403 editNotIssuer`; a PENDING/CHECKING check → `409 editWhileChecking`; `!canRequestHomeworkEdit` →
    `{ alreadyRunning: true, edit }`; `!aiEnabled || !homeworkPlanEnabled` → `503 plannerUnavailable`; reserve one
    plan-budget slot; store `{ status: "pending", requestedAt: now, instruction, topicIds: [] }`; job (mock clock):
    scripted interpretation — six-digit codes after «убери/убрать/remove» are removed, «добавь N» / "add N" adds the
    first N unsolved bank numbers of the main topic (or a topic named in the instruction) not in the set; then
    `planHomeworkEdit` with locked = numbers with a status or a check verdict, solved = GREEN/YELLOW,
    `maxItems = homeworkPlanMaxItems`; `null` → `failed / editNoChanges`; a check started meanwhile →
    `failed / editWhileChecking`; else apply in one store transaction (remove/add numbers, recompute the deadline
    mirror and the main topic), state `done` with `added`, `removed`, `summary`, `finishedAt`, and notify the
    student `homework-assigned` with `params { variant: "edited", topic, topicCount, added, removed, deadlineAt }`.
    `getHomeworkAiEdit(id)` → `toHomeworkAiEditView(state, now)`.
11. `studentWork.startHomeworkCheck` → `409 editInProgress` while `!canRequestHomeworkEdit(state, now)`.
12. `issueHomework`: `topicId` ignored; `issuedById = caller`; main topic by `pickMainTopicId`.
13. `cancelHomework`: §2.1 rule → `403 cancelNotIssuer`.
14. `getParentCallsOverview(query)`: TEACHER scope with `withUpcomingLessons` (favorites option = focus set,
    `scopeCounts.favorites = |focus|`), filters `activity`/`hw`, sort by urgency; `?studentId` handled by the
    screen (it passes `scope: "all"` when it has no explicit scope). DEVELOPER: all, `canRecord: false`.
15. Notifications: `parent_call_due` generated only for DEVELOPER users, href `/developer/calls?studentId=`.
16. Privacy (unchanged): never send `weak.notes`, `errorNote`, `injection*`, call comments to STUDENT.

### 3.4 Fixtures (bump `FIXTURES_REVISION`; rows live in `09` §2 per `90-addendum-6` D1)

- `people.ts`: drop `teacherId` and `profile.groupId`; drop `GROUP` and the three `groups` rows; the orphan Лев
  becomes an ordinary student nobody has starred.
- New `favorites`: Анна → Илья, Мария, Артём, Полина, Кирилл, Даша, Тимур (her former students, "created by
  her"); Игорь → Софья, Егор; Ольга → none (new teacher: list opens on «Все ученики», favorites empty state).
- One LESSON of Анна tomorrow with Софья (Игорь's favorite) → Софья is in Анна's home and calls focus, not in her
  favorites tab. One LESSON of Игорь in 3 days with Илья.
- Former group lessons (`lessons.ts`, `drafts.ts`): drop `groupId`, keep participants and titles.
- Homework `issuedById`: Анна for her students' homework; one homework of Илья issued by Игорь (Анна sees it
  without «Изменить с ИИ» and «Отменить»); one legacy homework with `issuedById: null`.
- `aiEdit`: one homework with `done` 20 min before `T0` (`added: 2, removed: 1`, summary text) → visible;
  one with `failed / editNoChanges` 2 h before `T0` → hidden.
- Portraits: Илья — written 2 days before `T0`, after `PORTRAIT_RULES_SINCE`, with newer progress → needs refresh
  on open; Мария — written 2 h before `T0` → fresh; Артём — `portraitUpdatedAt = PORTRAIT_RULES_SINCE − 1 day`
  → outdated (hidden, rewritten); Тимур — no data → empty overview, no card.
- One DONE check of Мария with a `CROPPED` result (must not show in mistakes) and `SIGN` ×2, `ARITHMETIC` ×1.
- Parent calls: at least one student with entries by both Анна and Игорь (shared journal).
- Coverage rows (`09` §2.13): favorites empty; search found / not found; filters empty; `nextShow` (≥ 31 students
  in "all" — add generated students `fx_student_01…24` without data if needed); `409 cancelNotIssuer`-style 403;
  AI edit pending / done / failed / editWhileChecking; portrait pending / failed / fresh / outdated; developer
  reminder notification.

### 3.5 Screens and navigation

**ScreenIds** (`00` §1.3): remove `groups.list`, `groups.detail`; add `teacher.student.about`.

| ScreenId | URL | Placement |
|---|---|---|
| `teacher.students` | `/teacher/students ?scope ?q ?activity ?hw ?sort` | tab «ученики», segment 1 (default) |
| `calls.list` (T) | `/teacher/calls ?studentId ?scope ?q ?activity ?hw` | tab «ученики», segment 2 (`tabSegment`, like `planner.drafts`) |
| `calls.list` (D) | `/developer/calls ?studentId ?q ?activity ?hw` | tab «аккаунты», segment 2 (`tabSegment`) |
| `teacher.student.about` | `/teacher/students/[studentId]` | teacher stack, over tabs |
| `teacher.student.review` | `/teacher/students/[studentId]/review ?assignmentId` | teacher stack, over tabs |

Docks: TEACHER loses «группы» and «звонки» (`placement: "more"` entry); DEVELOPER loses «звонки» (and
«статистика» — developer addendum). Remaining items and new ones («расписание», developer «занятия») — other
sync addenda. `NavTarget { screen: "calls.list"; studentId }` resolves to the segment with the row highlighted.

**S2 «Ученики»** (`teacher.students`): header switch «Аккаунты и прогресс | Звонки родителям» (§2.8), search
field, scope/filter sheet, list of `TeacherStudentRow` (star on the left is the row's one trailing element
**[MOBILE]**: place it on the right per design rules), «Показать ещё», «+» → create sheet (§2.3) → credentials
sheet. Pull-to-refresh. Star toggle optimistic; failure → `students.favorites.failed`; a11y labels
`favorites.add` / `favorites.remove` with `{name}`.

**S3a «Об ученике»** (`teacher.student.about`, default tab), top to bottom (site `page.tsx`):
1. Portrait card iff `!overview.isEmpty && (aiAvailable || portrait.portrait)`: title `about.portrait.title`
   «Коротко от ИИ», paragraphs (`\n`-split), `portrait.updated` «Обновлено {date}» (device zone), button
   `portrait.refresh` «Обновить» (sparkles) → `requestStudentPortrait(id, true)`; while pending
   `portrait.writing`; failure `portrait.failed`; no text yet `portrait.empty`; `<Hint>` `portrait.hint`.
   On open, if `portraitNeedsRefresh`, one automatic `requestStudentPortrait(id, false)` (errors silent); poll
   `getStudentPortrait` every 3 s, at most 70 polls (then `failed`); stop on 401/403/404.
2. `overview.isEmpty` → card `about.emptyTitle` + `emptyHint`; else four blocks with `about.*` keys:
   «Что решает сейчас» (`current.*`: topic rows with `progress`, lessons `lessonResult` / `lessonUnmarked`
   / `untitledLesson`, homeworks with state chip `current.state.*` — `overdue` wins — `homeworkResult`,
   `homeworkDeadline`); «Уровень и темп» (`level.*`: speed, clean %, counts, recent, 4 weekly bars,
   lesson average, «Уровни» = topics with `maxSolvedLevel` → `topicLevel`); «Ошибки и слабые места»
   (`weak.*`: mistakes by kind via `weak.kinds[kind]`, error topics, red topics, `lessonNotSolved`);
   «Дисциплина» (`discipline.*`). Relative days: `about.today` / `yesterday` / `daysAgoForms` (device zone).
   **Do not** show next numbers, «остановился на №», or the «Разборы последних ошибок» block (owner decisions
   01.12.2026).
3. Card `about.notes.title` «Заметка и скорость»: speed select (`aiProfile.speedNotSet`, `speedOf` 1..10,
   `speedAria`) and note (`aiProfile.aiNote`, placeholder `aiNotePlaceholder`, ≤ 300 chars, single line), autosave
   via `groups.setStudentAiProfile` (speed change immediately, note on blur), flash saved/error for 2.2 s;
   `<Hint>` `about.notes.hint`.

**S4 «Проверка ДЗ»** (`teacher.student.review`): §2.5; «Изменить с ИИ» opens a sheet: label
`aiEdit.instructionLabel`, multiline ≤ 500 (`MAX_TEACHER_NOTE_LENGTH`), placeholder `instructionPlaceholder`,
`<Hint>` `aiEdit.note`, buttons `submit` / `submitting`, `cancel`; empty → `instructionRequired`; request error →
server message or `requestFailed`. **No topic picker** (site rule 01.12.2026). Under the card head a status line:
pending `aiEdit.pending` «ИИ меняет набор по просьбе «{instruction}»…»; done `aiEdit.done` + summary; failed
`aiEdit.failedPrefix` + `planErrorText(error ?? "failed", dict.planner.planErrors)`. While pending poll
`getHomeworkAiEdit` every 2.5 s; on a terminal state invalidate `getStudentHomeworks`, `getStudentCard`,
the student's deadline reads. The button is disabled while `pending && !canRetry`. The PDF menu downloads through
`downloadHomeworkPdf` → `shared.fileViewer`.

**Calls** (`calls.list`): §2.8; the header switch is the same component as S2.

### 3.6 ApiClient (`00` §2.13) **[PROPOSAL]**

```ts
export interface TeacherStudentsApi {
  getTeacherHome(): Promise<TeacherHomeSummary>;                                                   // reshaped (§3.2)
  listStudents(query?: StudentListQuery): Promise<TeacherStudentsPage>;                            // reshaped
  setStudentFavorite(studentId: string, favorite: boolean): Promise<{ favorite: boolean }>;        // NEW · T only
  createStudent(input: StudentCreateInput): Promise<{ student: CreatedStudent }>;                  // + loginAuto
  deleteStudent(studentId: string): Promise<void>;                                                 // D only
  resetStudentPassword(studentId: string, password: string): Promise<void>;                        // T any · D any
  getStudentCard(studentId: string): Promise<StudentCardResponse>;
  getStudentOverview(studentId: string): Promise<StudentOverviewResponse>;                         // NEW · T
  getStudentPortrait(studentId: string): Promise<StudentPortraitStatus>;                           // NEW · T · D
  requestStudentPortrait(studentId: string, force?: boolean): Promise<{ pending: boolean }>;      // NEW · T · D
  getStudentHomeworks(studentId: string): Promise<TeacherStudentHomeworks>;                        // reshaped assignment
  getAssignBoard(studentId: string): Promise<AssignBoardResponse>;
  issueHomework(input: IssueHomeworkRequest): Promise<IssueHomeworkResponse>;                      // topicId optional
  cancelHomework(assignmentId: string): Promise<void>;                                             // 403 cancelNotIssuer
  requestHomeworkAiEdit(assignmentId: string, instruction: string): Promise<{ edit: HomeworkAiEditView; alreadyRunning: boolean }>; // NEW
  getHomeworkAiEdit(assignmentId: string): Promise<{ edit: HomeworkAiEditView | null }>;          // NEW
  downloadHomeworkPdf(assignmentId: string, part: "tasks" | "answers"): Promise<DownloadedFile>;  // NEW · T · D
  setNumberStatus(studentId: string, homeworkNumberId: string, status: HomeworkNumberStatus | null): Promise<Res<SetNumberStatusResponse>>;
  setNumberDeadlines(studentId: string, input: SetDeadlinesRequest): Promise<SetDeadlinesResponse>;
  getProgressHistory(studentId: string, homeworkNumberId: string, cursor?: string): Promise<ProgressHistoryPage>;
  listStudentLessons(studentId: string): Promise<{ lessons: TeacherStudentLesson[] }>;            // led / co-led only
  downloadStudentReport(studentId: string, period: ReportPeriod): Promise<DownloadedFile>;
}   // removed: setNumberStatuses

export interface GroupsCallsStatsApi {          // [DECISION] member key `groups` kept (renaming would churn every query key
  setStudentAiProfile(studentId: string, input: AiProfileRequest): Promise<AiProfileResponse>;    //   and collide with parallel sync addenda);
  setAttendance(lessonId: string, participantId: string, attendance: AttendanceStatus): Promise<Res<SetAttendanceResponse>>; // rename later
  getParentCallsOverview(query?: StudentListQuery): Promise<ParentCallsOverviewResponse>;          // + scope/filters
  getParentCallHistory(studentId: string, page?: { limit?: number; before?: string }): Promise<ParentCallHistoryResponse>; // [MOBILE]
  recordParentCall(input: RecordCallRequest): Promise<RecordCallResponse>;                         // T any student
  getStatisticsProgress(studentId?: string): Promise<StatisticsProgressResponse>;                  // statistics: developer addendum
  getStatisticsDrilldown(topicId: string, studentId: string): Promise<DrilldownResponse>;
  getStatisticsTeachers(): Promise<StatisticsTeachersResponse>;
  getStatisticsPlatform(): Promise<StatisticsPlatformResponse>;
}   // removed: 10 group methods + getParentCallCounts
```

Endpoints (relative to `/api/mobile/v1`):

| Method + path | Roles | Body / query | 2xx | Errors | Limit |
|---|---|---|---|---|---|
| `GET /teacher/students` | T | `StudentListQuery` | `TeacherStudentsPage` | — | — |
| `PUT\|DELETE /teacher/students/{studentId}/favorite` | T | — | `{ favorite }` | `404 studentNotFound` (PUT) | 120 / 60 s |
| `GET /teacher/students/{studentId}/overview` | T | — | `StudentOverviewResponse` | `404 studentNotFound` | — |
| `GET /teacher/students/{studentId}/portrait` | T · D | — | `StudentPortraitStatus` | — | 120 / 60 s |
| `POST /teacher/students/{studentId}/portrait` | T · D | `{ force?: true }` | `{ pending }` | `404 studentNotFound` · `503 plannerUnavailable` · `429 budgetExhausted` · `503 queueFull` | 20 / 60 s |
| `POST /teacher/homeworks/{assignmentId}/ai-edit` | T issuer · D | `{ instruction }` | `{ edit, alreadyRunning }` | `400 editInstructionRequired` · `403 editNotIssuer` · `404 homeworkNotFound` · `409 editWhileChecking` · `503 plannerUnavailable` · `429 budgetExhausted` · `503 queueFull` | 20 / 60 s |
| `GET /teacher/homeworks/{assignmentId}/ai-edit` | T · D | — | `{ edit }` | `404 homeworkNotFound` | 120 / 60 s |
| `GET /teacher/homeworks/{assignmentId}/pdf?answers=1` | T · D | `answers` optional | `application/pdf` | `404 homeworkNotFound` (also when it has no numbers) | 30 / 60 s |
| `GET /teacher/parent-calls` | T · D | `StudentListQuery` minus `show`/`sort` | `ParentCallsOverviewResponse` | — | — |

**CORRECTION to `00` §2.13 counts:** `teacherStudents` 16 → 22, `groups` 20 → 9 (this area's delta only; other
sync addenda adjust `planner` / `accounts`).

---

## 4. Checklist of mobile files

**Delete**
- `src/app/(teacher)/teacher/(tabs)/groups/` (`_layout.tsx`, `index.tsx`, `[groupId].tsx`)
- `src/screens/groups/` (whole folder: `GroupsListScreen.tsx`, `GroupDetailScreen.tsx`, `detail/*`, `list/*`, `shared/*`, `logic.ts`)
  — before deleting, move `detail/member-ai-editor.tsx` (speed + note) to the «Об ученике» tab if reused
- `src/domain/group-statistics.ts` (+ export in `src/domain/index.ts`)
- `src/i18n/mobile/groups.ts` (+ its entry in `src/i18n/mobile/index.ts`; area list in `CLAUDE.md`)
- `src/screens/teacher/students/delete-student-dialog.tsx` (teacher side; developer accounts keeps its own)
- tests: `tests/domain-group-statistics.test.ts`, `tests/groups-logic.test.ts`, `tests/mock-groups.test.ts`,
  `tests/mock-groups-stats.test.ts` (keep the statistics cases that are not group cases — move them), 
  `tests/mock-planner-group-ownership.test.ts`

**Change — contract and mock**
- `src/api/types/entities.ts` — drop `User.teacherId`, `StudentProfile.groupId`, `StudentGroup`, `Lesson.groupId`;
  add `TeacherFavoriteStudent`, `HomeworkAssignment.issuedById/aiEdit`, `HomeworkAiEditState`
- `src/api/types/teacher-students.ts` — §3.2 types; reshape `TeacherHomeSummary`, `TeacherHomeworkAssignment`,
  `TeacherStudentHomeworks`, `StudentCreateInput`, `IssueHomeworkRequest`; drop `TeacherStudentListItem` (stats keep
  their own `StatsStudent` shape), `SetNumberStatuses*`, `TeacherStudentLesson.groupName`
- `src/api/types/groups-calls-stats.ts` — drop group types and `ParentCallCounts`; reshape call overview types
- `src/api/types/planner.ts`, `student-homework-lesson.ts`, `shared.ts` (ScreenId, NavTarget), `developer-accounts.ts`
  (owner fields — developer addendum), `limits.ts` (§2.12), `primitives.ts`/`enums` (`PlanErrorCode` +2)
- `src/api/client.ts` — §3.6 signatures and the method-presence table
- `src/mock/store/schema.ts`, `store.ts`, `cascade.ts` — drop `groups` table/indexes and `teacherId` index; add
  `favorites` (index by `teacherId`, `studentId`); cascade favorites on user delete; assignment fields
- `src/mock/rules/guards.ts`, `queries.ts`, `notifications.ts` (developer-only reminders), `realtime.ts`
  (focus filter), `homework-issue.ts` (`issuedById`, main topic), `rate-limit.ts` / `limits` (new buckets),
  `jobs.ts` (portrait and AI-edit jobs)
- `src/mock/members/teacher-students.ts` — §3.3 rules 3–13
- `src/mock/members/groups-calls-stats.ts` — drop group methods and counts; calls scope; ai-profile for any student
- `src/mock/members/developer-accounts.ts` — no group/teacher ownership writes (lines using `q.group`)
- `src/mock/members/student-homework-lesson.ts` — `409 editInProgress`; drop `groupName`
- `src/mock/members/planner.ts` — drop group targets (planner addendum owns the rest)
- `src/mock/MockApiClient.ts` (404 codes map: drop `groups.*`, `setNumberStatuses`; add new methods),
  `src/mock/context.ts`, `src/mock/index.ts` (drop `GROUP` export)
- `src/mock/fixtures/people.ts`, `lessons.ts`, `drafts.ts`, `homeworks.ts`, `calls.ts`, `coverage.ts`,
  `builder.ts`, `ids.ts` — §3.4; bump `FIXTURES_REVISION`
- `src/domain/` — new ports of §3.3 table; re-port `homework-label.ts`

**Change — navigation and screens**
- `src/navigation/registry.ts`, `routes.ts`, `tabs.ts` — §3.5 (drop groups; calls as `tabSegment` of students /
  accounts; `teacher.student.about`; review URL `/review`); `src/screens/shell/screen-titles.ts`; `src/ui/icon.tsx`
  (`groups` icon entry)
- routes: move `src/app/(teacher)/teacher/(tabs)/students.tsx` + `calls.tsx` into a `(students)` group with a
  segment stack (pattern: `(planner)/_layout.tsx`); same for developer `(accounts)/accounts.tsx` + `calls.tsx`;
  new `src/app/(teacher)/teacher/students/[studentId]/review.tsx`; `[studentId]/index.tsx` renders «Об ученике»
- `src/screens/teacher/TeacherHomeScreen.tsx`, `home/overview-model.ts`, `home/home-cards.ts` — §2.10 data
  (attention, pulse, materials); stop reading `listStudents` / `getParentCallCounts`
- `src/screens/teacher/TeacherStudentsScreen.tsx`, `students/student-row.tsx`, `student-actions-sheet.tsx`,
  `student-summary.tsx`, `create-student-sheet.tsx`, `account-form.ts`, `invalidate-students.ts`, `list-notice.ts`,
  `index.ts` — §2.2, §2.3 (first/last name, auto login, `loginAuto`, star, toolbar, paging; no delete)
- `src/screens/teacher/TeacherStudentScreen.tsx`, `card/card-screen.tsx`, `card/student-menu-sheet.tsx` (report +
  password only), new `card/about-tab.tsx` (+ portrait card, overview blocks, notes editor), `card/review-*.tsx`,
  `card/use-review.ts` (drop accept/undo), `card/review-homework.tsx`, `card/cancel-homework-dialog.tsx`
  (files line, `canCancel`), new `card/homework-ai-edit-sheet.tsx`, `card/assign-tab.tsx` + `assign-logic.ts`
  (cross-topic selection, no `topicId`), `card/lessons-tab.tsx` (no `groupName`), `card/invalidate.ts`
- `src/screens/calls/CallsListScreen.tsx`, `list/call-row.tsx`, `sheets/call-history.tsx`, `logic.ts`,
  `panels/*` — header switch, toolbar, scope, no teacher line for T, developer highlight link
- `src/screens/planner/**` group references (target chooser, lesson/draft new, boards, lists) — planner addendum;
  attendance chip on `PlannerLessonBoardScreen.tsx` (§2.9)
- `src/screens/student/StudentLessonScreen.tsx`, `work/lesson-waiting.tsx`, `src/services/notifications/reminders.ts`
  — drop `groupName` (student addendum)
- `src/screens/stats/**` — `groupName` in drilldown / teacher entries (developer addendum)
- `src/providers/shell-effects.tsx`, `src/services/realtime/invalidation.ts` — query keys of removed methods
- `src/i18n/mobile/teacher.ts`, `calls.ts`, `shell.ts`, `planner.ts` — drop group / delete-student / accept-verdict
  strings; add mobile-only strings for the new sheets (ru + en)
- `src/lib/i18n/**` — regenerate with `npm run sync:i18n -- <site repo>` first; the typecheck then lists every
  removed key still in use
- tests to update: `teacher-home`, `teacher-students`, `teacher-card`, `mock-teacher-students(-homework|-jobs)`,
  `mock-groups-calls`, `calls-logic`, `mock-fixtures`, `mock-store`, `mock-accounts`, `mock-planner-*`, `planner-*`,
  `mock-student-work-lesson`, `student-work-logic`, `nav-targets`, `shell-routes`, `shell-services`, `stats-logic`,
  `i18n`, `interface-snapshot`, `contract-drift` (all `tests/*.test.ts`); new tests per §3.3 port, copied from the
  site's `tests/` where a test exists
- docs: `CLAUDE.md` (areas list without `groups`), `docs/foundation.md` (route table), `docs/design/glass-over-paper.md`
  dock lists (owner-approved doc — change only the item lists)
