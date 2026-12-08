# 92 — Reconciled contract of the site sync (shared layer)

The five `91-sync-*.md` addenda (shell, student, teacher-students, lessons, developer) were written
independently. This file settles every point where they disagree and is the **single source of truth for
names, shapes, member keys, error codes, ScreenIds and routes** of the sync. Precedence: `92` > `91-*` >
`90-*` > `00`–`09`. Behaviour, texts and business rules stay in the `91-*` files; where this file is silent,
the `91-*` file of the area rules. The code (`src/api/client.ts`, `src/api/types/**`) is the executable form of
this file.

Owner decisions (binding): data stays mock (`MockApiClient`, no `HttpApiClient`); dates are **shown and
entered in the device time zone**, rules (streaks, progress timeline, week buckets, parent-call day counts,
handout date) stay Moscow; the dock equals the site's sections; groups are removed entirely; developer gets
the lesson/draft screens and the schedule; «Звонки» is a second page switched from the «Ученики» header
(developer: «Аккаунты»); statistics and journal live inside the developer panel.

---

## 1. Decisions (R = reconciliation)

| # | Conflict | Decision |
|---|---|---|
| R1 | Member key `groups` kept (91-teacher) vs groups removed | `groups` member **deleted**. Its survivors move: `setStudentAiProfile` → `teacherStudents`; `setAttendance` → `planner`; parent calls → new member **`calls`**; statistics → new member **`stats`**. Query keys follow (`["calls", …]`, `["stats", …]`). |
| R2 | Schedule ScreenId `schedule.main` (91-shell) vs `planner.schedule` (91-lessons) | **`planner.schedule`** — the ScreenId prefix is the owning area's folder (`src/screens/planner`). |
| R3 | 91-lessons «no planner screens for DEVELOPER» | Withdrawn (owner). `planner.*` incl. `planner.schedule` are registered for T · D. |
| R4 | Teacher dock order (91-lessons: обзор · ученики · расписание · занятия · ещё) | Owner/91-shell: **обзор · темы · ученики · занятия · расписание**, no «ещё». |
| R5 | New solution-photo upload codes (`unsupportedSolutionFile`, `convertFailed`, `photoTooManyPixels`) vs envelope classes | Envelope classes (A1 A.5 R4): `400 uploadUnsupportedType` (text `apiStudent.upload.unsupportedSolutionFile`), `400 uploadRejected` (text `…convertFailed` / `…photoTooManyPixels`); `params.name` = file name. No new codes. |
| R6 | `deleteStudent` by a TEACHER: `403 unauthorized` vs `developerRightsRequired` | `403 developerRightsRequired` (developer-only endpoint). Same for `planner.setLessonLeaders`, `accounts.*`, `developer.*`, `stats.*` called by a TEACHER. A DEVELOPER calling a TEACHER-only method (`takeLessonLead`, `releaseLessonLead`, `setStudentFavorite`, `recordParentCall`, `setNumberStatus`) → `403 unauthorized`. |
| R7 | `setLessonLeaders` result `{teacherIds}` vs `{teacherIds, teacherId}` | `Res<SetLeadersResponse>` = `{ teacherIds: string[]; teacherId: string \| null }`. |
| R8 | Board leaders `leaders: {id,name}[] \| null` vs `leaderControl?: {leaderIds, teachers}` | `LessonBoardModel.leaderControl: LessonLeaderControl \| null` (DEVELOPER only) = `{ leaders: {id,name}[] /* primary first */; teachers: {id,name}[] /* every TEACHER, name asc */ }`. |
| R9 | Two schedule row shapes (student `ScheduleLessonDto` with `hasTeacher`; staff `ScheduleLesson` with `teacherId`/`teacherName`) | One wire type **`ScheduleLessonDto`** for both `studentStudy.getSchedule` and `planner.getSchedule`: student fields + `lead` + `canOpenBoard`; **no** `teacherId` / `teacherName` (`teacherNames[0]` is the primary; `hasTeacher` says whether one exists). Students get `lead: null`, `canOpenBoard: false`; staff get `signup: null`. One response `ScheduleResponse`. |
| R10 | `teacher.student.*` for DEVELOPER (91-developer links `/developer/students/{id}`) | Site pages are `requireUser(TEACHER)` (a developer is bounced home). `teacher.student.*` stay **T only**; the developer's accounts row opens the actions sheet. |
| R11 | Default tab of the student card | New ScreenId **`teacher.student.about`** at `/teacher/students/[studentId]`; `teacher.student.review` moves to `/teacher/students/[studentId]/review ?assignmentId`. |
| R12 | Paging | Lists the site pages with `?show=` keep `show` (accounts 30→300, students 30→300, lesson targets 30→300, journal 50→500). `nextShow: number \| null`. |
| R13 | Search/scope helpers ported twice (91-teacher `student-list.ts`, 91-developer `student-search.ts` / `account-list.ts`) | One module `src/domain/student-list.ts` (+ `teacher-focus.ts`). |
| R14 | Plan error codes | 12 codes: + `setFull`, `editNoChanges`, `editWhileChecking`. |
| R15 | `ErrorKind` | + `CROPPED` (photo group with `UNREADABLE`, `NOT_FOUND`; never a mistake). |
| R16 | Date-time pickers | `DateTimeInputValue` = **device** wall clock; `parseLocalDateTimeInput` / `toLocalDateTimeInput` (`src/domain/time-zone.ts`). The MSK picker helpers are deprecated (still exported until the areas switch). |
| R17 | Homework PDFs on two members | `studentWork.downloadHomeworkPdf(assignmentId, opts?: { format?: "pdf" \| "html" })` (tasks only) and `teacherStudents.downloadHomeworkPdf(assignmentId, part: "tasks" \| "answers")`. |
| R18 | Calls overview query | `ParentCallsQuery = { scope?, q?, activity?, hw? }` (no `show`, no `sort`); DEVELOPER ignores `scope`. |
| R19 | Unimplemented area methods in the mock | The member file exists and compiles; a not-yet-implemented method throws `ctx.errors.notImplemented("member.method")` (`501 notImplemented`) and carries `// SYNC-TODO(<area>)`. |
| R20 | Time zone in the mock | Texts rendered by the mock (notifications, lesson auto-titles, journal summaries) use `DEVICE_ZONE` and the session locale. `MetaResponse.timeZone` stays `"Europe/Moscow"` = the school's rule zone. |

---

## 2. `ApiClient` — 10 members, 119 methods

Signatures are in `src/api/client.ts` (authoritative). New = ★, changed = ✎. Roles: S / T / D.

| Member | Methods |
|---|---|
| `shell` (11) | getMeta · login · logout · getMe · updateProfile · changePassword · listNotifications ✎ · markNotificationsRead · getStreak · findNumber · subscribeRealtime ✎ |
| `studentStudy` (9) | getHomeworkDeadlines ✎ · getTheoryLibrary · getNumberDetail · saveNumberNote · ★getSchedule · ★signUpForLesson · ★cancelLessonSignup · ★requestToJoinLesson · ★withdrawJoinRequest |
| `studentWork` (11) | listHomeworks ✎ · getHomework ✎ · uploadHomeworkPhotos ✎ · deleteHomeworkPhoto · startHomeworkCheck ✎ · getLatestHomeworkCheck · getLiveLesson ✎ · joinLesson · submitLessonItem ✎ · getLiveLessonState · ★downloadHomeworkPdf |
| `teacherStudents` (23) | getTeacherHome ✎ · listStudents ✎ · ★setStudentFavorite · createStudent ✎ · deleteStudent ✎(D) · resetStudentPassword ✎ · getStudentCard · ★getStudentOverview · ★getStudentPortrait · ★requestStudentPortrait · setStudentAiProfile (moved) · getStudentHomeworks ✎ · getAssignBoard · issueHomework ✎ · cancelHomework ✎ · ★requestHomeworkAiEdit · ★getHomeworkAiEdit · ★downloadHomeworkPdf · setNumberStatus · setNumberDeadlines · getProgressHistory ✎ · listStudentLessons ✎ · downloadStudentReport. Removed: `setNumberStatuses`. |
| `accounts` (4) | ★listAccounts (replaces getAccounts) · createAccount ✎ · resetTeacherPassword · deleteTeacher ✎. Removed: `changeStudentOwners`. |
| `planner` (29) | listLessons ✎ · getLessonTargets ✎ · getLessonNewForm ✎ · getNumberBank · createLesson ✎ · getLessonBoard ✎ · getLessonStatus · getLessonLive ✎ · scheduleLesson ✎ · finishLesson ✎ · deleteLesson ✎ · saveLessonItems ✎ · regenerateParticipant ✎ · setItemResult ✎ · getHandoutUrl · listHomeworkPlans ✎ · getHomeworkPlanNewForm ✎ · createHomeworkPlan ✎ · getHomeworkPlanBoard ✎ · getHomeworkPlanStatus · issueHomeworkPlan ✎ · deleteHomeworkPlan · ★getSchedule · ★createOpenLesson · ★takeLessonLead · ★releaseLessonLead · ★setLessonLeaders · ★decideJoinRequest · setAttendance (moved) |
| `calls` (3) ★ | getParentCallsOverview ✎ · getParentCallHistory · recordParentCall ✎. Removed: `getParentCallCounts`. |
| `stats` (4) ★ | getStatisticsProgress ✎ · getStatisticsDrilldown · getStatisticsTeachers ✎ · getStatisticsPlatform ✎ |
| `content` (19) | unchanged signatures; `deleteTopic` keeps mixed homework (91-developer C12) |
| `developer` (6) | getPanel ✎ · saveSettings · runAction ✎ · broadcast · getJournal ✎ · ★exportJournal |

Removed with groups: listGroups, createGroup, getGroup, renameGroup, deleteGroup, addGroupMember,
removeGroupMember, getGroupStatistics, getGroupAttendance, downloadGroupAttendancePdf.

### 2.1 New / changed signatures

```ts
// studentStudy
getSchedule(opts?: Abortable): Promise<ScheduleResponse>;
signUpForLesson(lessonId: string): Promise<void>;          // 404 lessonNotFound · 409 lessonFull · 409 signupClosed
cancelLessonSignup(lessonId: string): Promise<void>;       // 404 lessonNotFound · 409 cancelClosed
requestToJoinLesson(lessonId: string): Promise<void>;      // 404 lessonNotFound · 409 lessonFull · 409 joinDeclined · 409 joinClosed
withdrawJoinRequest(lessonId: string): Promise<void>;      // 409 withdrawNotFound
// studentWork
downloadHomeworkPdf(assignmentId: string, opts?: { format?: "pdf" | "html" }): Promise<DownloadedFile>; // 404 homeworkNotFound · 503 pdfRendererUnavailable
startHomeworkCheck(...)                                    // + 409 editInProgress
// teacherStudents
listStudents(query?: StudentListQuery): Promise<TeacherStudentsPage>;                       // T
setStudentFavorite(studentId: string, favorite: boolean): Promise<{ favorite: boolean }>;   // T
getStudentOverview(studentId: string): Promise<StudentOverviewResponse>;                    // T
getStudentPortrait(studentId: string): Promise<StudentPortraitStatus>;                      // T · D
requestStudentPortrait(studentId: string, force?: boolean): Promise<{ pending: boolean }>; // T · D
setStudentAiProfile(studentId: string, input: AiProfileRequest): Promise<AiProfileResponse>; // T · D
requestHomeworkAiEdit(assignmentId: string, instruction: string): Promise<{ edit: HomeworkAiEditView; alreadyRunning: boolean }>;
getHomeworkAiEdit(assignmentId: string): Promise<{ edit: HomeworkAiEditView | null }>;
downloadHomeworkPdf(assignmentId: string, part: "tasks" | "answers"): Promise<DownloadedFile>;
// accounts
listAccounts(query?: AccountListQuery): Promise<AccountListPage>;
deleteTeacher(teacherId: string): Promise<{ releasedLessons: number }>;
// planner
getLessonTargets(query?: LessonTargetQuery): Promise<LessonTargetChooser>;
getLessonNewForm(target: { studentId: string }): Promise<LessonNewFormModel>;
regenerateParticipant(lessonOrPlanId: string, participantId: string, params?: ParticipantPlanRequest): Promise<Res<RegenerateResponse>>;
getHomeworkPlanNewForm(src: { lessonId: string; studentId?: string } | { studentId: string }): Promise<HomeworkPlanNewModel>;
getSchedule(opts?: Abortable): Promise<ScheduleResponse>;
createOpenLesson(input: CreateOpenLessonInput): Promise<CreateOpenLessonResponse>;
takeLessonLead(lessonId: string): Promise<void>;           // T only
releaseLessonLead(lessonId: string): Promise<void>;        // T only
setLessonLeaders(lessonId: string, teacherIds: string[]): Promise<Res<SetLeadersResponse>>; // D only
decideJoinRequest(lessonId: string, requestId: string, decision: JoinDecision): Promise<void>;
setAttendance(lessonId: string, participantId: string, attendance: AttendanceStatus): Promise<Res<SetAttendanceResponse>>;
// calls
getParentCallsOverview(query?: ParentCallsQuery): Promise<ParentCallsOverviewResponse>;
// developer
getJournal(query: JournalQuery): Promise<JournalFeed>;
exportJournal(query: JournalQuery, format: "csv" | "json"): Promise<DownloadedFile>;
```

### 2.2 Types (where they live)

`src/api/types/`: `primitives` · `entities` · `shared` · `shell` · `student-study` (+ `ScheduleLessonDto`,
`ScheduleResponse`, `SignupState`, `LeadState`, `JoinRequestStatus`, `LessonPhase`) ·
`student-homework-lesson` · `teacher-students` (+ list, favorites, overview, portrait, AI edit, photo
gallery, `AiProfile*`) · `developer-accounts` (list/query/page) · `planner` (+ open lessons, leaders, join
requests, attendance types) · **`calls`** · **`stats`** · `content` · `developer` (panel, budgets, journal feed)
· `limits`. `groups-calls-stats.ts` is deleted. Shapes are those of the `91-*` files except where §1 says
otherwise.

Entities (`entities.ts`): `User` − `teacherId`; `StudentProfile` − `groupId`; `StudentGroup` deleted;
`Lesson` − `groupId`, `teacherId: string | null`, + `isOpen`, `capacity`, `autoTitle`; `LessonParticipant` +
`planParams: ParticipantPlanParams | null`; `HomeworkAssignment` + `issuedById`, `aiEdit`;
`HomeworkPlanParams.topicId: string | null` + `topicIds`; new `TeacherFavoriteStudent`, `LessonCoTeacher`,
`LessonJoinRequest`.

---

## 3. Error codes

Removed: `groupNotFound`, `ownerInvalid`, `teacherTransfer`.

| Code | HTTP | Method(s) | Text |
|---|---|---|---|
| `lessonFull` | 409 | signUpForLesson, requestToJoinLesson | `apiStudent.lessonSignup.full` / `lessonJoinRequest.full` |
| `signupClosed` | 409 | signUpForLesson | `apiStudent.lessonSignup.closed` |
| `cancelClosed` | 409 | cancelLessonSignup | `apiStudent.lessonSignup.cancelClosed` |
| `joinClosed` · `joinDeclined` | 409 | requestToJoinLesson | `apiStudent.lessonJoinRequest.closed` / `.declined` |
| `withdrawNotFound` | 409 | withdrawJoinRequest | `apiStudent.lessonJoinRequest.withdrawNotFound` |
| `editInProgress` | 409 | startHomeworkCheck | `apiStudent.homeworkChecks.editInProgress` |
| `cancelNotIssuer` | 403 | cancelHomework | `apiPlanner.homeworks.cancelNotIssuer` |
| `editNotIssuer` | 403 | requestHomeworkAiEdit | `apiPlanner.homeworks.editNotIssuer` |
| `editWhileChecking` | 409 | requestHomeworkAiEdit | `apiPlanner.homeworks.editWhileChecking` |
| `editInstructionRequired` | 400 | requestHomeworkAiEdit, regenerateParticipant | `apiPlanner.lessonItems.editInstructionRequired` |
| `startsAtRequired` · `startsAtInPast` | 400 | createOpenLesson | `apiPlanner.openLessons.*` |
| `openLessonCreateFailed` | 500 | createOpenLesson | `apiPlanner.openLessons.*` |
| `leadClosed` · `leadersFull` · `releaseClosed` | 409 | take/releaseLessonLead | `apiPlanner.openLessons.*` |
| `leadFailed` | 500 | take/release/setLessonLeaders | `apiPlanner.openLessons.*` |
| `tooManyLeaders` | 400 | setLessonLeaders | `apiPlanner.openLessons.*` |
| `joinRequestNotFound` | 404 | decideJoinRequest | `apiPlanner.joinRequest.*` |
| `joinRequestDecided` · `lessonEnded` · `noSeatsLeft` | 409 | decideJoinRequest | `apiPlanner.joinRequest.*` |
| `joinDecisionFailed` | 500 | decideJoinRequest | `apiPlanner.joinRequest.*` |
| `editNotForDraft` · `editNeedsItems` | 400 | regenerateParticipant | `apiPlanner.lessonItems.*` |
| `setFull` | 409 | regenerateParticipant | `planner.planErrors.setFull` |
| `notImplemented` | 501 | mock only, R19 | `m.common.errors.notImplemented` |

Exact dictionary leaves are picked by the implementing member from the synced `src/lib/i18n`.

---

## 4. Screens, routes, dock

ScreenIds: − `groups.list`, `groups.detail`; + `planner.schedule`, `teacher.student.about`.

| ScreenId | Roles | URL | Placement |
|---|---|---|---|
| `student.deadlines` | S | `/student/deadlines` | tab «расписание» (label only renamed) |
| `teacher.students` | T | `/teacher/students ?scope ?q ?activity ?hw ?sort` | tab «ученики», segment 1 |
| `calls.list` | T | `/teacher/calls ?studentId ?scope ?q ?activity ?hw` | tab «ученики», segment 2 (`tabSegment`) |
| `developer.accounts` | D | `/developer/accounts ?role ?q ?activity ?hw ?lessons ?sort` | tab «аккаунты», segment 1 |
| `calls.list` | D | `/developer/calls ?studentId ?q ?activity ?hw` | tab «аккаунты», segment 2 (`tabSegment`) |
| `teacher.student.about` | T | `/teacher/students/[studentId]` | teacher stack |
| `teacher.student.review` | T | `/teacher/students/[studentId]/review ?assignmentId` | teacher stack |
| `planner.lessons`, `planner.drafts` | T · D | `/{teacher,developer}/lessons`, `/…/homework-plans` | tab «занятия» (segments) |
| `planner.lessonNew`, `.lessonBoard`, `.draftNew`, `.draftBoard` | T · D | `/{teacher,developer}/lessons/new ?studentId`, `/lessons/[lessonId]`, `/homework-plans/new ?lessonId ?studentId`, `/homework-plans/[planId]` | role stack |
| `planner.schedule` | T · D | `/{teacher,developer}/schedule` | tab «расписание» |
| `developer.panel` | D | `/developer/panel ?tab` | tab «дев-панель», segment 1 |
| `developer.journal` | D | `/developer/panel/journal ?q ?category ?actor ?action ?outcome ?days` | tab «дев-панель», segment 2 |
| `stats.main` | D | `/developer/panel/statistics ?view ?studentId` | tab «дев-панель», segment 3 |

Section segments (`SECTION_SEGMENTS`): `planner.lessons` → [lessons, drafts]; `teacher.students` →
[students, calls.list]; `developer.accounts` → [accounts, calls.list]; `developer.panel` → [panel, journal,
stats.main].

Dock: student обзор · урок · дз · расписание · теория (+ инфа on tablet); teacher обзор · темы · ученики ·
занятия · расписание; developer темы · аккаунты · занятия · расписание · дев-панель. No «ещё».

`NavTarget` additions: `{ screen: "student.deadlines" }`, `{ screen: "planner.schedule" }`,
`{ screen: "teacher.student.about"; studentId }`; `teacher.student.review` keeps `{ studentId, assignmentId? }`.
`resolveHrefTarget`: `/student/deadlines`; `/{teacher,developer}/schedule`; `/teacher/students/{id}` →
about; `/teacher/students/{id}/review[#homework-{a}]` → review; `/developer/panel/statistics`; `/developer/calls?studentId=`;
`/developer/lessons/{id}` → lesson board.

---

## 5. Realtime, notifications (shell-owned, see 91-shell §2.3–2.5)

`DashboardRealtimeEvent`: `lesson-activity.teacherId: string | null`; + `{ kind: "schedule-changed";
occurredAt; lessonId? }` (every role). Teacher delivery: `lesson-activity` for primary **or co-leader**;
`student-*` only for the focus set (favorites ∪ participants of led/co-led LESSON lessons with `startsAt ∈
[now − 240 min, now + 7 d]`, `finishedAt = null`). `NotificationType` + `lesson-cancelled`; `homework-assigned`
params gain `topicCount` and the `edited` variant. Parent-call reminders go to DEVELOPER readers only.

---

## 6. Area ownership (implementation map)

| Area | Screens | Mock members | Tests |
|---|---|---|---|
| shell (done in the shared layer) | `src/screens/shell/**` | `members/shell.ts` | `shell-*`, `mock-shell`, `nav-*`, `realtime-*` |
| student | `src/screens/student/**` | `members/student-study.ts`, `members/student-homework-lesson.ts` | `student-*`, `mock-student-*` |
| teacher-students + calls | `src/screens/teacher/**`, `src/screens/calls/**` | `members/teacher-students.ts`, `members/calls.ts` | `teacher-*`, `calls-*`, `mock-teacher-*`, `mock-calls*` |
| planner / lessons / schedule | `src/screens/planner/**` | `members/planner.ts` | `planner-*`, `mock-planner-*` |
| developer + stats + content | `src/screens/developer/**`, `src/screens/stats/**`, `src/screens/content/**` | `members/developer.ts`, `members/developer-accounts.ts`, `members/stats.ts`, `members/content.ts` | `accounts-*`, `developer-*`, `stats-*`, `content-*`, `mock-accounts`, `mock-developer`, `mock-stats`, `mock-content*` |

Shared (do not fork per area; change together): `src/api/**`, `src/domain/**`, `src/mock/{store,rules,fixtures,context.ts,MockApiClient.ts}`,
`src/navigation/**`, `src/app/**`, `src/i18n/mobile/{common,shell}.ts`, `src/ui/**`, `src/components/**`, `src/services/**`.
