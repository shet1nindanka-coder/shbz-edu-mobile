# 94 — Reconciled contract of the December sync (site changes 2026-12-08 … 2026-12-21)

The six `93-sync-*.md` files (shell, student, teacher-students, lessons, whiteboard, developer) were written
separately, against site commits `dbab757..af41b25`. This file settles every point where they disagree. It is
the **single source of truth for names, shapes, member keys, error codes, ScreenIds, routes and the dock** of
this sync.

Precedence: `94` > `93-*` > `92` > `91-*` > `90-*` > `00`–`09`. Behaviour, texts, layouts, fixtures and tests
stay in the `93-*` file of the area. Where this file is silent, that file rules. `92` stays binding except where
an R-item below supersedes one of its R-items (R4 supersedes 92 R10 and R18 and narrows 92 R6). The code
(`src/api/client.ts`, `src/api/types/**`, `src/navigation/**`) is the executable form of this file. Where a `93`
file was wrong on a name or a shape, it carries a one-line `CORRECTION (94 Rn)` note at its top (list in §8).

Markers: ★ new · ✎ changed · ✗ removed · = unchanged.

## Owner decisions (binding; site `CLAUDE.md`, dates as written there)

Carried over from 92, still binding: data stays mock (`MockApiClient`, no `HttpApiClient`). Dates are **shown and
entered in the device time zone**; the rules stay Moscow (01.12.2026). There are no groups (27.11.2026). The dock
equals the site's sections. «Звонки» is the second page of «Ученики» (developer: «Аккаунты»). Statistics and the
journal live inside the developer panel.

New in this sync:

| Date | Decision | Where it lands |
|---|---|---|
| 08.12.2026 | Auto-titles «Математика, суббота 18:00» (subject, day, time; no topic) | R1 |
| 09.12.2026 | The auto-title is assembled **when shown**, in the viewer's language and zone (`lessonDisplayTitle`, `dict.lessonTitle`). `Lesson.title` is a snapshot for the journal, PDF, handout and Telegram | R1 |
| 09.12.2026 | Words: «занятие», not «урок»; «срок», not «дедлайн»; «Учитель»; texts to the student use «ты» | shell §2.5, student §2.2 / §2.15 |
| 09.12.2026 | A number's status in text is a **word**: «решено / с ошибками / не решено» (`dict.status`). The student home shows «решено N, с ошибками M» (`mistakesThisWeek`) | R3 |
| 09.12.2026 | A lesson always has a start time. The picker disables past days and hours; minutes go in steps of 5; `mode="date"` exists for «Другая дата» | R21, shell §2.11 |
| 09.12.2026 | Every field with `maxLength` shows a counter «287 / 300» once less than 20 % is left | R14 |
| 09.12.2026 | Teacher lists do not jump while looked at (`lib/stable-list.ts`) | shell §3.5.4 |
| 09.12.2026 | The developer has his own favorites. A student he creates becomes his favorite. He opens the student card `/developer/students/[id]` | R4, R5 |
| 09.12.2026 | Transliteration in student search («smirnov» finds «Смирнова») | shell §2.16 |
| 09.12.2026 | API denial: no session → `401`; wrong role → `403` (the site now matches the mobile contract) | no change |
| 09.12.2026 | Homework notifications lead to the homework card | §5 |
| 09.12.2026 | Only the primary leader or a developer deletes a lesson. A co-leader can only «Отказаться» | R11 |
| 09.12.2026 | Results (the traffic light) are hidden before the lesson starts; the server refuses a result before the start | R11 |
| 09.12.2026 | No separate «прогресс» tab; «Мой прогресс» is a block on the student home | R22 |
| 09.12.2026 | Journal: filter by **sections**, several at once; more events are written; the panel's pages switch through the header title | R23, developer C3 |
| 09.12.2026 | Parent-call form: day choice (today / yesterday / another date, ≤ 60 days back); the form stays open until fresh data arrive | teacher-students §2.12 |
| 09.12.2026 | Interface preferences belong to a user (prefs owner) | shell §3.8 |
| 09.12.2026 | Homework PDF name «ДЗ 1 · Тема — до 12 декабря.pdf» (CORRECTION (102 · 1.10): the first of a topic without a number) | student §2.10 |
| 09.12.2026 | Brand from the dictionary (`dict.brand`) | shell §2.7 |
| 10.12.2026 | Statistics is **replaced** wholesale: pulse, teachers, students at risk, footer; period «Эта неделя / 30 дней» | R23 |
| 14.12.2026 | Server state and an external availability monitor on the panel's «Статус» tab | R24 |
| 15.12.2026 | Lesson whiteboard: a shared sheet for stylus and finger. The student enters it from the «Занятие» tab while it is open | R6–R9 |
| 16.12.2026 | Board: synchrony is the main thing; the interface follows Unidraw; no «Формула» tool; no stickers | whiteboard §3.8 |
| 17.12.2026 | One entry for creating a lesson: «Новое занятие» with the switch «Одному ученику / Открытое, с записью». The schedule has no create form of its own | R21 |
| 17.12.2026 | Numbers are picked everywhere with one grid of cards that show conditions | R18 |
| 17.12.2026 | The speed hint is a hint (`<Hint>`); the field is called «Скорость решения» | lessons §2.5.3 |
| 21.12.2026 | Telegram bot commands (server state from a phone) | not ported (server) |
| 22.12.2026 | Board tool buttons on a phone may be 36 pt wide when the tool row does not fit (accepted as applied). «Страница из PDF» stays out of the app; a photo, «Условие на доску», image files and «Открыть PDF» replace it | R26, R29, §9 |

---

## 1. Decisions (R = reconciliation)

| # | Topic | Decision | Supersedes / corrects |
|---|---|---|---|
| R1 | Lesson titles | **The mock renders the display title.** Every mock read that returns the title of a `Lesson` row of kind `LESSON` returns `ctx.titles.lesson(row)` = `lessonDisplayTitle(row, getDictionary(locale).lessonTitle, locale, DEVICE_ZONE)`, `locale` = the session locale. This covers `ScheduleLessonDto.title`, `ActiveLessonDto` / `UpcomingLessonDto.title`, `pendingJoinRequest.title`, `LessonListItem.title`, `LessonBoardModel.title`, `HomeworkPlanBoardModel.sourceLesson.title`, `HomeworkPlanNewModel.kicker`, `TeacherStudentLesson.title`, `StudentOverviewDto.current.lessons[].title`, `StatsLiveLesson.title` and `BoardView.title`. **No DTO carries `autoTitle` or `subject`.** Notifications keep the Russian snapshot plus `LessonTitleParams` and the app renders them (`notificationTextFor`, shell §2.1). Screens and local reminders show `title` as received. A locale switch invalidates all queries (exists). When `zoneEpoch` changes and the device offset changed, the app also invalidates all queries (shell §2.3). Writes store the snapshot as today | Continues 92 R20. Corrects student §2.1 / §3.1, teacher-students §3.1 (`TeacherStudentLesson.autoTitle/subject`, `LessonHistoryTitleSource` on the wire), developer §3.1.1 (`StatsLiveLesson`) |
| R2 | `ScheduleLessonDto` | One declaration for both roles (92 R9). It gains three **required** arrays: `otherTeacherNames`, `studentNames`, `topicTitles`. Each is `[]` where it does not apply (§2.2). No `autoTitle` / `subject` (R1) | Corrects lessons §3.1 (`topicTitles?` optional) and student §3.1 (title fields) |
| R3 | Status words | The app takes the site's words (owner 09.12 is newer than the app's 23.11 wording, same owner). `m.common.statuses` `label`: «решено / с ошибками / не решено / не отмечено»; `group`: «Решено / С ошибками / Не решено / Не отмечено»; en «solved / with mistakes / not solved / not marked». The design doc §2, §6 and §7 change the words only; the glyphs `check` / `rotate-ccw` / `x` stay. Applied once, in the shared layer (WP-8) | Corrects shell §2.6 |
| R4 | The developer on the student card | `teacher.student.about / .review / .assign / .lessons` become **T · D** (`STAFF`), with developer routes `/developer/students/[studentId]{,/review,/assign,/lessons}` (stack). These methods become **T · D**: `teacherStudents.setStudentFavorite`, `setNumberStatus`, `getStudentCard`, `getStudentOverview`, `getStudentHomeworks` (D: `canCancel` always true), `getAssignBoard`, `listStudentLessons` (D: every `LESSON` lesson of the student). `calls.getParentCallsOverview`: D **honours `scope`** (his favorites ∪ students of lessons he leads this week); `canRecord` stays T only. Still T only, D → `403 unauthorized`: `takeLessonLead`, `releaseLessonLead`, `recordParentCall` | Supersedes 92 R10 and R18. Narrows 92 R6 |
| R5 | Developer actions on a student | The «Аккаунты» student row is title = name, one caption = the details line, the star on the right. The row press opens `teacher.student.about`. «Скопировать логин», «Сбросить пароль» and «Удалить ученика» move into the card's «⋯» sheet, **for D only**. The teacher-students area adds them; they call the existing `teacherStudents.resetStudentPassword` / `deleteStudent`. The developer area deletes `accounts/student-detail-sheet.tsx`. `DetailAppBar backTitle` for D = `m.shell.tabs.accounts` | Settles developer §3.5.3 vs teacher-students §3.6 |
| R6 | Whiteboard member | 11th member **`board: BoardApi`**, 7 methods, exactly as §2.1 (= whiteboard §3.2). Its types live in ★ `src/api/types/board.ts` and re-export the domain's whiteboard types. Board writes (`applyOps`, `sendLive`, `sendPresence`, `uploadImage`) go through the board's own outbox. It retries an idempotent op queue after 2 s on `rateLimited` / `serviceUnavailable` / `network`. This is not a TanStack mutation retry, so CLAUDE.md «never auto-retry a mutation» does not apply to it | Adopts whiteboard §3.2 / §3.3 |
| R7 | Board error codes | Prefixed `board*` (10 codes, §3). `boardImageNotFound` joins `NOT_FOUND_ERROR_CODES`. `boardLocked` / `boardLeaderOnly` are endpoint 403s: they never sign out and never re-fetch `/me` | Adopts whiteboard §3.3 |
| R8 | «Доска» on the student «Занятие» tab | Whiteboard C3: one `Button` (icon `pen`, `dict.whiteboard.open`) in the `ShellAppBar` **`aside`**, in every state of the screen. `boardLessonId = active ? (whiteboardPhase(active, now) === "open" ? active.lessonId : null) : data.openBoardLessonId`, with `now` = `correctedNow(serverNow, receivedAt, Date.now())`, re-evaluated every 30 s while focused. Variant `primary` when there is no active lesson; `outline` next to an active lesson (one accent per screen) | Corrects student S1 item 5 / S2 (round glass icon button, shown on `openBoardLessonId !== null` only) |
| R9 | «Доска» on the lesson board | Whiteboard C2 = lessons §2.7.1: a `Button` in the `DetailAppBar` `aside`, shown when `startsAt && whiteboardPhase(lesson, serverNow) === "open"`. Variant `primary` while the lesson is not FINISHED, `outline` after. The «⋯» keeps move / leave / delete / handout | Agreed by both files |
| R10 | `openBoardLessonId` | `GetLessonResponse.openBoardLessonId: string \| null` is computed on every `getLiveLesson`, active lesson or not. It is the site's `getStudentOpenBoardLessonId`: among the student's `LESSON` lessons whose board phase is `open`, the one whose start is nearest to now. The student member computes it with `whiteboardPhase` (`src/domain/whiteboard.ts`) | Settles student §3.2 «board field» |
| R11 | Planner rules and codes | `deleteLesson`: T primary leader · D any; a co-leader gets ★ `403 deleteOnlyPrimary`. `setItemResult` with a non-null result while `PLANNED` → ★ `409 lessonNotStarted` (clearing is always allowed). `createLesson.startsAt` is **required** (`400 startsAtRequired`, an existing code) | Adopts lessons §2.1 / §3.3 |
| R12 | Parent-call codes | ★ `callDateInvalid`, `callDateFuture`, `callDateTooOld` (all 400) on `calls.recordParentCall` (`calledAt?`). `issueHomework` adds the existing `400 invalidData` (no or unparsable deadline) and `400 deadlinePassed`, with the texts `apiPlanner.homeworkIssue.*` | Adopts teacher-students §3.2 |
| R13 | `AssignBoardTopic` | `Omit<ComposeBoardTopic, "numbers"> & { numbers: Omit<ComposeBoardTopic["numbers"][number], "lessonMark">[] }`. `inHomeworkUntil` comes from the compose number; `deadlineAt` and `inLesson` are gone | Corrects teacher-students §3.1 (`Omit<…, "inLesson">` + own `inHomeworkUntil`) |
| R14 | Character counters | `TextField` and `TextArea` render `CharCounter` **automatically** when `maxLength` is set and `isCharCounterVisible(length, max)`, in the label row's right slot. An explicit `labelAside` wins. Screens only pass `maxLength` | Supersedes teacher-students §3.7.2 (counter rendered per screen) |
| R15 | List toolbar | One component, `src/components/list-toolbar/`. The group props `multiple`, `clears`, `noneActive` are added there. The multi-value helpers `splitMultiValue`, `toggleMultiValue`, `isMultiOptionActive` go into `src/components/list-toolbar/logic.ts`; there is no `values.ts` | Corrects developer §3.6 / §5 (`values.ts`) |
| R16 | Icons | One table (§7 WP-6). App names: `select` (glyph `mouse-pointer-2`, never `pointer`) and `unlock` (glyph `lock-open`, never `lockOpen`), plus `shapes`, `gridBoard` (`grid-3x3`), `crop`, `rotateCw`, `trendingDown` | Corrects whiteboard §3.8.3 / §5 (`pointer`, `lockOpen`) |
| R17 | Audit helpers | `ctx.audit.write(input)` takes an optional `merge?: AuditMerge` (the site's `writeOrMergeAuditLog`); new `ctx.audit.throttled(key, cooldownMs, write)` built on `takeAuditSlot` (§7 WP-4). Attendance merges within 2 min; the AI profile merges within 10 min. No member writes its own merge | Corrects lessons §3.5 rule 13 (`ctx.audit.writeOrMerge`) and teacher-students §3.4.11 (member-local merge) |
| R18 | Number picker | One shared component, ★ `src/components/lesson-number-picker/` (`logic.ts`: `countSelectedTopics`, `numberFootnote`, `topicOptionLabel`), plus `NumberSelectCard` gaining `status?` and `conditionLatex?`. It is built in the shared layer (WP-6), because the planner and the teacher card's «Занятия» tab both use it | Settles lessons §3.9.4 |
| R19 | Photo crop | ★ `src/components/photo-crop/` and ★ `src/domain/photo-crop.ts` are owned by the **student** area (homework and lesson photos are the only users). The board's «Страница из PDF», which reuses the crop on the site, is not ported (R29) | Settles student §3.5 «shared with the board» |
| R20 | Photo picking for the board | `PickOptions` (`src/services/photos/pick-result.ts`) gains `maxSide?: number`, `jpegQuality?: number`, `flattenOnWhite?: boolean`. Defaults are unchanged (2560, 0.88, false). The board passes 1600 / 0.85 / true | Adopts whiteboard C7 |
| R21 | «Новое занятие» | `planner.lessonNew` params `{ studentId?: string; kind?: "open" }` (`?kind=open`); the kind `Segmented` sits in the `DetailAppBar` `aside`. The open-lesson form of «Расписание» is deleted. The schedule's header action «Новое занятие» opens `planner.lessonNew`. The site alias `/teacher/students/{id}/lessons/new` gets no route file: the card navigates to `planner.lessonNew { studentId }` | Adopts lessons §2.5 / §3.7 |
| R22 | Student home data | ★ `studentStudy.getProgressTopics()` (a mobile method; the site reads it in the page). Next-up lessons and the open-lesson count come from the shared cached `studentStudy.getSchedule` (no new member). `getLiveLesson` is no longer read on home | Adopts student §3.2 |
| R23 | Statistics and journal | `stats` goes from 4 methods to 1: ★ `getPlatformStatistics(query?)`. The four old methods and their types are deleted. `StatsLiveLesson` = `{ id; title; startsAt }` (R1). Journal: `JournalQuery.section?: JournalSection[]` (wire `section=a,b`), `JournalFeed.filters.sections`. The section is derived on the client (`journalSectionOf`), not sent per entry | Adopts developer §3.1 / §3.2; R1 correction |
| R24 | Server monitor | ★ `developer.getServerMonitor()`, read-only, fed by a mock simulation (`src/mock/rules/server-monitor.ts`). `PANEL_ACTIONS` += `check-availability`, `test-telegram`. The app never talks to check-host or Telegram | Adopts developer D5 |
| R25 | Colour exceptions | Sanctioned, and recorded in the design doc §2 (WP-8): (a) the student's urgent deadline caption (≤ 1 day) in `theme.status.YELLOW.text` (owner: «цвет предупреждения»); (b) statistics trend «up» as green text, «down» red, «same» muted, risk levels and monitor states in red / yellow (developer D7). No other colours | Settles student §2.4, developer D7 |
| R26 | Board tool buttons on a phone | The tool island keeps 44-pt height. Buttons shrink to **36 pt width** only when the row would not fit. It deviates from the 44 × 44 rule, as the site does (32 px); accepted by the owner on 22.12.2026 (§9) | Whiteboard §3.8.3 |
| R27 | Domain ports | A helper used by two or more areas, or by the mock, is ported **once** in the shared layer (WP-3), with the site's signature (`Date` where the site takes `Date`; screens convert ISO strings). `statusMarkedAt(row: { status; statusChangedAt: Date \| null; updatedAt: Date }): Date \| null` follows the site. An area-only helper is a **new** file the area creates; it does not edit shared ones | Corrects student §3.5 (`statusMarkedAt` with strings) |
| R28 | Fixtures | One bump: `FIXTURES_REVISION` **6 → 7** for the whole sync. The fixture sets of all six files are built in WP-4. New ids never reuse an existing id | All six files |
| R29 | Not ported | Board «Страница из PDF» (no PDF renderer in the app; replaced by «Открыть PDF» in the file viewer and image files inserted directly, whiteboard §4; confirmed by the owner on 22.12.2026, §9). Telegram alerts and bot commands; the health sampler; the check-host client; the evening digest and retention timers; the `server.error` sanitizer (the mock writes a simplified row); web-only markup and hover tooltips | Lists of the `93-*` §4 |
| R30 | Number search | `shell.findNumber` keeps `404 numberNotFound` for a number not in the bank (the site's 200 `{found:false}` exists only to keep the browser console clean) | Confirms shell §7.2 |
| R31 | File names | The member that owns `getLiveLesson` is `src/mock/members/student-homework-lesson.ts`; there is no `student-work.ts`. Board files: `src/mock/members/board.ts`, `src/mock/rules/board.ts`, `src/mock/rules/board-script.ts` | Corrects whiteboard §5 |

---

## 2. `ApiClient` — 11 members, 125 methods (was 10 members, 119)

| Member key | Interface | Methods before → after | Delta |
|---|---|---|---|
| `shell` | `ShellApi` | 11 → 11 | ✎ notification types, streak field, login audit |
| `studentStudy` | `StudentStudyApi` | 9 → **10** | ★ `getProgressTopics` |
| `studentWork` | `StudentHomeworkLessonApi` | 11 → 11 | ✎ shapes |
| `teacherStudents` | `TeacherStudentsApi` | 23 → 23 | ✎ roles (R4), shapes, errors |
| `accounts` | `DeveloperAccountsApi` | 4 → 4 | ✎ `scope`, row facts, created student = favorite |
| `planner` | `TeacherPlannerApi` | 29 → 29 | ✎ shapes, `startsAt` required, delete rule, result rule |
| `calls` | `ParentCallsApi` | 3 → 3 | ✎ D scope, `calledAt?`, codes |
| `stats` | `StatisticsApi` | 4 → **1** | ★ `getPlatformStatistics`; ✗ `getStatisticsProgress`, `getStatisticsDrilldown`, `getStatisticsTeachers`, `getStatisticsPlatform` |
| `content` | `ContentApi` | 19 → 19 | ✎ audit rows only |
| `developer` | `DeveloperApi` | 6 → **7** | ★ `getServerMonitor`; ✎ actions, journal |
| `board` ★ | `BoardApi` | — → **7** | ★ `getBoard`, `applyOps`, `sendLive`, `sendPresence`, `uploadImage`, `readImage`, `subscribe` |
| | | **119 → 125** | −4 + 1 + 1 + 1 + 7 |

`API_METHOD_TABLE`: `studentStudy.getProgressTopics: true`; `stats: { getPlatformStatistics: true }`;
`developer.getServerMonitor: true`; `board: { getBoard: true, applyOps: true, sendLive: true, sendPresence: true,
uploadImage: true, readImage: true, subscribe: true }`. `API_METHOD_COUNT = 125`. `ApiMember` gains `"board"`.
Query keys: `["studentStudy", "getProgressTopics"]`, `["stats", "getPlatformStatistics", query]`,
`["developer", "getServerMonitor"]`, `["board", "getBoard", lessonId]`, `["board", "readImage", lessonId, itemId]`.
`MOCK_COVERAGE` follows the table. The `ApiClient` doc lines change to: `02 — … (10)`, `stats — platform statistics
(1)`, `developer — panel, monitor, journal (7)`, `93 — lesson whiteboard (7)`.

### 2.1 New and changed signatures

```ts
// ── 2. studentStudy (10) ──
/**
 * ★ `GET /student/progress-topics` · S · «Мой прогресс»: the bank topics (bank order) in which the student has at
 * least one marked number. Each topic has every one of its numbers and the counts; [] when the student has no marks.
 * Site: `getStudentProgressTopics` (read by the page). Errors: —
 */
getProgressTopics(opts?: Abortable): Promise<StudentProgressTopicsResponse>;

// ── 8. stats (1) ──
export interface StatisticsApi {
  /**
   * ★ `GET /developer/statistics?period=week|30d&sort=lessons|homework|checked|calls|students|active` · D ·
   * unknown values fall back to week / lessons (`parseStatsPeriod` / `parseTeacherSort`). Rows come sorted by `sort`.
   * Errors: `403 developerRightsRequired`.
   */
  getPlatformStatistics(query?: PlatformStatisticsQuery): Promise<PlatformStatisticsResponse>;
}

// ── 10. developer (7) ──
export interface DeveloperApi {
  getPanel(): Promise<DeveloperPanelData>;                                      // =
  /** ★ `GET /developer/server-monitor` · D · Errors: `403 developerRightsRequired`. */
  getServerMonitor(): Promise<ServerMonitorView>;
  /** ✎ the journal row text is the settings diff (`formatSettingChanges`). */
  saveSettings(values: Partial<SiteSettings>): Promise<SaveSettingsResult>;
  /** ✎ `PanelAction` + "check-availability" | "test-telegram"; `ok: false` stays a 200. */
  runAction(action: PanelAction): Promise<PanelActionResult>;
  /** ✎ journal text and target label (developer C2). */
  broadcast(input: BroadcastRequest): Promise<BroadcastResult>;
  /** ✎ `GET /developer/journal?q=&section=a,b&category=&actor=&action=&outcome=failed&days=&show=`. */
  getJournal(query: JournalQuery): Promise<JournalFeed>;
  /** ✎ the export honours `section`. */
  exportJournal(query: JournalQuery, format: JournalExportFormat): Promise<DownloadedFile>;
}

// ── 11. board (7) ★ — src/api/client.ts ──
/** The lesson whiteboard (site `app/api/lesson-boards/**`, `app/board/[lessonId]`). */
export interface BoardApi {
  /**
   * ★ `GET /board/{lessonId}` · S T D · the board page: phase, window, role; `snapshot` (and `conditions` for a
   * leader) only when open. Also the resync read. Scope `api:whiteboard-read`.
   * Errors: `404 lessonNotFound` (no such lesson, kind ≠ LESSON, or the caller neither leads it, nor takes part,
   * nor is a DEVELOPER) · `429 rateLimited`.
   */
  getBoard(lessonId: string, opts?: Abortable): Promise<BoardView>;
  /**
   * ★ `POST /board/{lessonId}` · S T D · a batch of 1 … 200 ops, ≤ 30 000 points, validated all-or-nothing by
   * `parseWhiteboardOps(ops, WHITEBOARD_MAX_PAGES)`. Scope `api:whiteboard-ops`. Publishes `items` / `state`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 invalidData` · `403 boardLocked` · `403 boardLeaderOnly` · `413 boardTooMany` · `429 rateLimited`.
   */
  applyOps(lessonId: string, input: { clientId: string; ops: WhiteboardOp[] }): Promise<ApplyBoardOpsResult>;
  /**
   * ★ `POST /board/{lessonId}/live` · S T D · a chunk of the line being drawn; broadcast as `live`, stored nowhere.
   * A `cancel` chunk is accepted while locked. Scope `api:whiteboard-live`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 invalidData` · `403 boardLocked` · `400 boardBadPage` · `429 rateLimited`.
   */
  sendLive(lessonId: string, input: { clientId: string } & WhiteboardLiveChunk): Promise<void>;
  /**
   * ★ `POST /board/{lessonId}/presence` · S T D · pointer, laser trail, visible box; broadcast as `cursor`. The
   * `clientId` must be joined by this user's open `subscribe`. Scope `api:whiteboard-presence`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 invalidData` · `429 rateLimited`.
   */
  sendPresence(lessonId: string, input: { clientId: string } & WhiteboardPresenceUpdate): Promise<void>;
  /**
   * ★ `POST /board/{lessonId}/images` (multipart) · S T D · idempotent for a retry of the same id by the same author.
   * ≤ 4 MiB, sniffed; `w` / `h` 8 … 20 000; page < pageCount. Scope `api:whiteboard-image`. Publishes `items`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 boardBadImage` · `400 boardBadPage` · `403 boardLocked` · `413 boardTooMany` · `409 boardIdTaken` ·
   * `429 rateLimited`.
   */
  uploadImage(lessonId: string, input: BoardImageUpload, opts?: UploadCallOptions): Promise<{ item: WhiteboardItem }>;
  /**
   * ★ `GET /board/{lessonId}/images/{itemId}` · S T D · the image as a local file, cached per item for the session.
   * A removed item is still served (undo). Scope `api:whiteboard-image-read`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `404 boardImageNotFound` · `429 rateLimited` · `network`.
   */
  readImage(lessonId: string, itemId: string, opts?: Abortable): Promise<BoardImageFile>;
  /**
   * ★ `GET /board/{lessonId}/events?clientId=` (SSE) · S T D · returns the unsubscribe function; synchronous, never
   * throws. First frame `{ type: "connected" }` (the screen resyncs on each), then `WhiteboardEvent`s. A refused
   * handshake (`429 tooManyConnections` — more than 4 board streams of one user; `429 rateLimited`, scope
   * `api:whiteboard-connect`; `503 serviceUnavailable`) goes to `onState` and is retried after 5 s. A phase
   * denial, lost access, or `closesAt` passing delivers `{ type: "closed" }` and ends the stream (no retry).
   * `401 sessionExpired` follows the sign-out rule. Unsubscribing leaves the presence list.
   */
  subscribe(lessonId: string, clientId: string, listener: (event: BoardStreamEvent) => void, options?: BoardSubscribeOptions): () => void;
}
// ApiClient:  /** 93 — lesson whiteboard (7). */  board: BoardApi;
```

`clientId` matches `^[A-Za-z0-9_-]{4,40}$`; the screen makes one per mount: `"c" + newWhiteboardItemId()`. An event
is the caller's own echo only when **both** `event.clientId === myClientId` and the actor id
(`actorId ?? authorId ?? userId`) is the viewer's id.

Changed contracts of existing methods (signatures unchanged; replace the doc comments in `src/api/client.ts`):

```ts
// shell
/** ✎ `GET /notifications` · S T D · types may be "lesson-scheduled" / "lesson-join-decided"; homework items link to
 *  the card; lesson titles in the text are rendered in the session locale and the device zone (R1). */
listNotifications(): Promise<NotificationList>;
// login: a `429 rateLimited` answer writes the journal row `auth.login_blocked`, at most 1 per 10 mock min per login.

// studentWork
/** ✎ + `active.teacherNames`, `upcoming.teacherNames` / `topicTitles`, `pendingJoinRequest.startsAt`,
 *  `openBoardLessonId` (R10). Titles are display titles (R1). */
getLiveLesson(opts?: Abortable): Promise<GetLessonResponse>;
// getHomework: `404 homeworkNotFound` → the screen replaces itself with `student.homeworks { gone: true }`.
// downloadHomeworkPdf: `DownloadedFile.name` = `homeworkPdfFileName(...)` (student §2.10).
// listHomeworks / getHomework: items + `mistakesCount`, numbers + `topicTasksFile`, `topicTheoryFile`.
// studentStudy.getHomeworkDeadlines: + `mistakesCount`; getNumberDetail: + `topic.tasksFile`; getSchedule: R2;
// the four sign-up methods write journal rows.

// teacherStudents (R4)
/** ✎ `PUT|DELETE /teacher/favorite-students/{studentId}` · T · D · idempotent · Errors: `404 studentNotFound`. */
setStudentFavorite(studentId: string, favorite: boolean): Promise<{ favorite: boolean }>;
/** ✎ `GET /teacher/students/{studentId}` · T · D · Errors: `404 studentNotFound`. */
getStudentCard(studentId: string): Promise<StudentCardResponse>;
/** ✎ `GET …/overview` · T · D · + `hasWorkFacts`; lesson dates by `lessonHistoryDate` · Errors: `404 studentNotFound`. */
getStudentOverview(studentId: string): Promise<StudentOverviewResponse>;
/** ✎ `GET …/homeworks` · T · D (D: `canCancel` true) · + `issuedByName`, `issuedByViewer` · Errors: `404 studentNotFound`. */
getStudentHomeworks(studentId: string): Promise<TeacherStudentHomeworks>;
/** ✎ `GET …/assign-board` · T · D · numbers carry `inHomeworkUntil` (R13) · Errors: `404 studentNotFound`. */
getAssignBoard(studentId: string): Promise<AssignBoardResponse>;
/**
 * ✎ `POST /teacher/homeworks` → 201 · T · D · Errors: `400 invalidData` (no / unparsable deadline) ·
 * `400 deadlinePassed` (deadline ≤ now) · `404 studentOrNumberNotFound` · `409 solvedConflict` · `503 migrationMissing`.
 */
issueHomework(input: IssueHomeworkRequest): Promise<IssueHomeworkResponse>;
/** ✎ `PUT …/numbers/{homeworkNumberId}/status` · T · D · Errors: `404 studentOrNumberNotFound`. */
setNumberStatus(studentId: string, homeworkNumberId: string, status: HomeworkNumberStatus | null): Promise<Res<SetNumberStatusResponse>>;
/** ✎ + `notRecordedBefore` · roles and errors unchanged. */
getProgressHistory(studentId: string, homeworkNumberId: string, cursor?: string): Promise<ProgressHistoryPage>;
/** ✎ `GET …/lessons` · T (led / co-led) · D (every LESSON lesson of the student) · `createdAt` desc · Errors: `404 studentNotFound`. */
listStudentLessons(studentId: string): Promise<{ lessons: TeacherStudentLesson[] }>;
// listStudents: rows + `nextLessonAt`, `redCount`; `homeworkDueAt` = open homework; `hw` = open homework with a
// deadline ahead; search transliterated. getTeacherHome: pulse rows + `nextLessonAt`, `homeworkDueAt`.

// calls (R4, R12)
/** ✎ `GET /teacher/parent-calls?scope=&q=&activity=&hw=` · T · D, both resolve `scope` · `canRecord` = T · Errors: —. */
getParentCallsOverview(query?: ParentCallsQuery): Promise<ParentCallsOverviewResponse>;
/**
 * ✎ `POST /teacher/parent-calls` → 201 · T only (D → `403 unauthorized`) · body + `calledAt?` ·
 * Errors: `400 studentRequired` · `400 outcomeRequired` · `400 callDateInvalid` · `400 callDateFuture` ·
 * `400 callDateTooOld` · `404 studentNotFound`.
 */
recordParentCall(input: RecordCallRequest): Promise<RecordCallResponse>;

// accounts
// listAccounts: `?scope=` (students; default favorites while the developer has any; ignored with `q`),
//   `counts.favorites`, rows + `favorite`, `nextLessonAt`, `redCount`; `homeworkDueAt` = open homework.
// createAccount: a STUDENT becomes the developer's favorite.

// planner (R11, R21)
/**
 * ✎ `POST /teacher/lessons` → 201 for every `plan` outcome · T · D. `startsAt` is required; a past instant is not
 * rejected by the server (the form blocks it). Empty title → auto-title snapshot (`autoTitle: true`); `numberIds`
 * deduplicated, first 40 kept. Notifies each student (`lesson-scheduled`); journal `lesson.create`.
 * Errors: `400 selectAtLeastOneStudent` · `400 tooManyStudents` (`params.max = 30`) · `400 startsAtRequired` ·
 * `400 invalidStartsAt` · `500 createFailed` · `429 rateLimited`.
 */
createLesson(input: CreateLessonInput): Promise<CreateLessonResponse>;
/**
 * ✎ `DELETE /teacher/lessons/{lessonId}` · T primary leader · D any. A co-leader → `403 deleteOnlyPrimary`.
 * An open lesson deleted before its start notifies the signed-up students (`lesson-cancelled`); the lesson's
 * whiteboard is closed (`ctx.cascade.deleteLesson` → `ctx.board.forget`).
 * Errors: `403 deleteOnlyPrimary` · `404 lessonNotFound`.
 */
deleteLesson(lessonId: string): Promise<void>;
/**
 * ✎ `PATCH …/items/{itemId}/result` · T own · D any · `null` clears (any time); a result before the start by
 * schedule → `409 lessonNotStarted`. The result mirrors onto the number status.
 * Errors: `400 invalidResult` · `404 itemNotFound` · `409 lessonNotStarted`.
 */
setItemResult(lessonId: string, participantId: string, itemId: string, result: LessonItemResult | null): Promise<Res<SetItemResultResponse>>;
// listLessons: rows + `pendingCount`, `canDelete`. getLessonNewForm: numbers `lessonMark` + `inHomeworkUntil`.
// getLessonBoard: + `leaders`, `manage`; participants + `editedAfterPlan`, `inHomeworkUntil`; items + `inHomeworkUntil`.
// scheduleLesson: + `lesson-scheduled` (`scheduled` / `moved`). finishLesson and lazy finalisation: + `lesson-activity`
// to each student. decideJoinRequest: + `lesson-join-decided`, journal `open_lesson.join_decide`.
// setAttendance: journal `lesson.attendance`, merged within 2 min (R17). saveLessonItems: a manual change of a LESSON
// set records `manualEdits`; a non-empty set clears `planError` and sets `planGeneratedAt ??= now`.
// getSchedule: R2. releaseLessonLead: also called from the board («Отказаться»).
```

### 2.2 Types (where they live)

Inline shapes below are reconciled and binding. «verbatim» means the shape of the named `93` section is adopted
unchanged.

| File | Change |
|---|---|
| `primitives.ts` | `NOTIFICATION_TYPES` += `"lesson-scheduled"`, `"lesson-join-decided"` (after `"lesson-cancelled"`). ✗ `TIMELINE_PERIODS`, `TimelinePeriod` |
| `shared.ts` | `StudentStreak.mistakesThisWeek: number`. ★ `LessonTitleParams` (exported). `NotificationParamsByType` (below). `NavTarget` (§4.4). `EndpointErrorCode` += 15 codes (§3). `NOT_FOUND_ERROR_CODES` += `"boardImageNotFound"` |
| `entities.ts` | `LessonPlanParams.manualEdits?: Record<string, IsoDateTime>` (mock-internal) |
| `student-study.ts` | `HomeworkDeadlineSummary.mistakesCount: number`; `StudentNumberDetailResponse.topic.tasksFile: StoredFileRef \| null`; `ScheduleLessonDto` (below); ★ `StudentProgressCountsDto`, `StudentProgressNumberDto`, `StudentProgressTopicDto`, `StudentProgressTopicsResponse` (verbatim student §3.1) |
| `student-homework-lesson.ts` | `StudentHomeworkNumberDto.topicTasksFile`, `topicTheoryFile: StoredFileRef \| null`; `ActiveLessonDto` / `UpcomingLessonDto` / `GetLessonResponse` (below) |
| `teacher-students.ts` | `StudentPulseRow` + `nextLessonAt`, `homeworkDueAt`; `TeacherStudentRow` + `nextLessonAt`, `redCount` (`homeworkDueAt` = open homework); `StudentOverviewDto` + `hasWorkFacts: boolean` (lessons: **no** `titleSource`; `title` = display title; `date` = `lessonHistoryDate`); `TeacherHomeworkAssignment` + `issuedByName: string \| null`, `issuedByViewer: boolean`; `AssignBoardTopic` (R13); `ProgressHistoryPage.notRecordedBefore: boolean`; `TeacherStudentLesson` shape **unchanged** (R1). Verbatim teacher-students §3.1 otherwise |
| `calls.ts` | `RecordCallRequest.calledAt?: IsoDateTime`; doc changes of `ParentCallEntry.teacherName`, `ParentCallsQuery`, the overview response (verbatim teacher-students §3.1) |
| `planner.ts` | ★ `LessonNumberMark`, `LessonLeader`, `LessonManageAccess`; `LessonListItem` + `pendingCount`, `canDelete`; `ComposeBoardTopic.numbers[]` ✗ `inLesson`, + `lessonMark`, `inHomeworkUntil`; `CreateLessonInput.startsAt: IsoDateTime` (required); `LessonBoardItem.inHomeworkUntil`; `LessonBoardParticipant` + `editedAfterPlan`, `inHomeworkUntil: Record<string, IsoDateTime>`; `LessonBoardModel` + `leaders`, `manage` (verbatim lessons §3.1) |
| `stats.ts` | Replaced wholesale (verbatim developer §3.1.1) except `StatsLiveLesson` (below). Deleted: `StatsStudent`, `StatsTopic`, `TeacherTopicsOverview`, `DeveloperStatistics`, `LessonActivity`, `BankLevels`, `StatisticsProgressResponse`, `StatisticsPlatformResponse`, `DrilldownResponse`, `TeacherLessonEntry`, `TeacherStatsEntry`, `StatisticsTeachersResponse` |
| `developer.ts` | `PANEL_ACTIONS` += `"check-availability"`, `"test-telegram"`; ★ `JOURNAL_SECTIONS`, `JournalSection`; `JournalQuery.section?`; `JournalFeed.filters.sections`; `DeveloperPanelPage = "panel" \| "journal" \| "statistics"` (verbatim developer §3.1.2) |
| ★ `server-monitor.ts` | New (verbatim developer §3.1.3) |
| `developer-accounts.ts` | `AccountListQuery.scope`; `AccountStudentRow` + `favorite`, `nextLessonAt`, `redCount`; `counts.favorites`; page `scope`; `CreatedAccount` doc (verbatim developer §3.1.4) |
| ★ `board.ts` | New (verbatim whiteboard §3.1): re-exports the domain types of `@/domain/whiteboard` and `@/domain/whiteboard-select`; declares `WhiteboardMember`, `WhiteboardEvent`, `BoardStreamEvent`, `WhiteboardConditionItem`, `WhiteboardConditionGroup`, `BoardView` (`title` = display title, R1), `ApplyBoardOpsResult`, `BoardImageUpload`, `BoardImageFile`, `BoardSubscribeOptions` |
| `limits.ts` | `RATE_LIMITS` += `"api:whiteboard-read"` 120 / 60 s, `"api:whiteboard-ops"` 900 / 60 s, `"api:whiteboard-live"` 4000 / 60 s, `"api:whiteboard-presence"` 3000 / 60 s, `"api:whiteboard-image"` 40 / 10 min, `"api:whiteboard-image-read"` 600 / 60 s, `"api:whiteboard-connect"` 40 / 60 s (per user) |
| `index.ts` | `export * from "./board"; export * from "./server-monitor";` and the file list in the header comment |

Reconciled shapes:

```ts
// shared.ts
/** Auto-titled lessons carry subject + flag so the app rebuilds the title in the reader's locale and zone. */
export type LessonTitleParams = { title: string; autoTitle?: true; subject?: Subject };
// NotificationParamsByType:
"homework-assigned":
  | { variant: "assigned"; /* unchanged */ }
  | { variant: "edited"; topic: string | null; topicCount: number; added: number; removed: number;
      /** ★ codes of the added / removed numbers («204, 205», `homeworkNumbersLabel`); absent on old rows. */
      addedNumbers?: string | null; removedNumbers?: string | null;
      deadlineAt: IsoDateTime | null }
  | { variant: "deadline"; /* unchanged */ };
"lesson-cancelled": LessonTitleParams & { startsAt: IsoDateTime };                                  // ✎
"lesson-scheduled": LessonTitleParams & { startsAt: IsoDateTime; variant?: "moved" };               // ★
"lesson-join-decided": LessonTitleParams & { decision: JoinDecision; startsAt?: IsoDateTime };     // ★

// student-study.ts — one row for every role (92 R9, R2)
export type ScheduleLessonDto = {
  /* …existing fields unchanged; `title` = display title (R1)… */
  /** ★ TEACHER viewer: leaders except himself (`leaderNamesExceptViewer`); STUDENT / DEVELOPER viewer: = `teacherNames`. */
  otherTeacherNames: string[];
  /** ★ Staff viewer, not an open lesson: its students (`findLessonStudentNames`); [] for a STUDENT viewer and for open lessons. */
  studentNames: string[];
  /** ★ STUDENT viewer, enrolled lesson: `lessonTopicTitles(lesson topic, own item topics)`; [] otherwise. */
  topicTitles: string[];
};

// student-homework-lesson.ts
export type ActiveLessonDto = {
  /* …existing fields unchanged… */
  /** ★ Primary leader if role TEACHER, then co-leaders by join order (site `lessonLeaderNames`). */
  teacherNames: string[];
};
export type UpcomingLessonDto = {
  /* …existing fields unchanged… */
  /** ★ */
  teacherNames: string[];
  /** ★ Topic titles only; numbers are never sent before the start. */
  topicTitles: string[];
};
export type GetLessonResponse = {
  /* …existing fields unchanged… */
  /** ✎ + `startsAt`. */
  pendingJoinRequest: { lessonId: string; title: string; startsAt: IsoDateTime } | null;
  /** ★ R10. */
  openBoardLessonId: string | null;
};

// teacher-students.ts (R13)
export type AssignBoardTopic = Omit<ComposeBoardTopic, "numbers"> & {
  numbers: Omit<ComposeBoardTopic["numbers"][number], "lessonMark">[];
};

// stats.ts (R1)
/** A lesson running now; `title` = display title. */
export type StatsLiveLesson = { id: string; title: string; startsAt: IsoDateTime | null };
```

Domain types the mock and the screens need (not on the wire): `src/domain/student-overview.ts` keeps the site's
optional `titleSource?` (1:1 port). The mock leaves it unset and fills `title` with `ctx.titles.lesson(row)`.

---

## 3. Error codes

Added to `EndpointErrorCode` (`src/api/types/shared.ts`), 15 codes. Lower camelCase. `message` comes from the
named dictionary leaf.

| Code | HTTP | Method(s) | Dictionary leaf | Note |
|---|---|---|---|---|
| `deleteOnlyPrimary` ★ | 403 | `planner.deleteLesson` | `apiPlanner.lesson.deleteOnlyPrimary` | an endpoint 403: no sign-out, no `/me` refetch |
| `lessonNotStarted` ★ | 409 | `planner.setItemResult` | `apiPlanner.lessonResult.notStarted` | |
| `callDateInvalid` ★ | 400 | `calls.recordParentCall` | `apiPlanner.parentCalls.dateInvalid` | |
| `callDateFuture` ★ | 400 | `calls.recordParentCall` | `apiPlanner.parentCalls.dateFuture` | |
| `callDateTooOld` ★ | 400 | `calls.recordParentCall` | `apiPlanner.parentCalls.dateTooOld` | > 60 days back |
| `boardNotOpenYet` ★ | 409 | `board.applyOps`, `sendLive`, `sendPresence`, `uploadImage`, `readImage` | `apiCommon.whiteboard.notOpenYet` | |
| `boardUnscheduled` ★ | 409 | same | `apiCommon.whiteboard.unscheduled` | |
| `boardClosed` ★ | 410 | same | `apiCommon.whiteboard.closed` | the screen shows the closed state |
| `boardLocked` ★ | 403 | `applyOps` (student create / update / remove), `sendLive`, `uploadImage` | `apiCommon.whiteboard.locked` | endpoint 403 |
| `boardLeaderOnly` ★ | 403 | `applyOps` (a `state` op from a student) | `apiCommon.whiteboard.forbidden` | endpoint 403 |
| `boardTooMany` ★ | 413 | `applyOps`, `uploadImage` | `apiCommon.whiteboard.tooMany` | item caps |
| `boardBadImage` ★ | 400 | `uploadImage` | `apiCommon.whiteboard.badImage` | |
| `boardBadPage` ★ | 400 | `sendLive`, `uploadImage` | `apiCommon.whiteboard.badPage` | |
| `boardIdTaken` ★ | 409 | `uploadImage` | `apiCommon.invalidData` | |
| `boardImageNotFound` ★ | 404 | `readImage` | `apiCommon.apiNotFound` | in `NOT_FOUND_ERROR_CODES` |

Existing codes in new places: `startsAtRequired` 400 (`planner.createLesson`, `apiPlanner.lessons.startsAtRequired`);
`invalidData` 400 and `deadlinePassed` 400 (`teacherStudents.issueHomework`, `apiPlanner.homeworkIssue.invalidData` /
`.deadlinePassed`; the draft issue keeps `apiPlanner.homeworkPlanIssue.deadlinePassed`); `lessonNotFound` 404,
`rateLimited` 429 (all board methods); `tooManyConnections` 429 and `serviceUnavailable` 503 (board handshake, through
`onState` only); `unauthorized` 403 (D on `takeLessonLead`, `releaseLessonLead`, `recordParentCall`).

No code leaves the union. `paramsRequired` stays (progress history). `loadFailed` stays in the union but no method
produces it any more (the statistics drill-down is gone, and so is its dictionary leaf
`apiContent.statistics.loadFailed`). `src/api/errors.ts` needs no change. A board code from a newer server that this
app does not know still arrives as `ApiError` with its `message`.

---

## 4. Screens, routes, dock

### 4.1 Registry (`src/navigation/registry.ts`) — 36 → 37 screens

| ScreenId | Roles | Area | Placement | Change |
|---|---|---|---|---|
| `board.main` ★ | S · T · D (`ALL_ROLES`) | `shared` | `overlay` (root stack, full screen, no dock) | new |
| `teacher.student.about` | **T · D** (`STAFF`) | `staff` | `stack` | roles (R4) |
| `teacher.student.review` | **T · D** | `staff` | `stack` | roles |
| `teacher.student.assign` | **T · D** | `staff` | `stack` | roles |
| `teacher.student.lessons` | **T · D** | `staff` | `stack` | roles |
| everything else | = | = | = | params only (§4.3) |

`SECTIONS`, `HOME` (D → `content.topics`), `NAV_SECTIONS` and `SECTION_SEGMENTS` are unchanged.

### 4.2 Routes (`src/navigation/routes.ts` table comment + tables; files under `src/app`)

| ScreenId | URL | Lives in | Route file |
|---|---|---|---|
| `board.main` ★ | `/board/[lessonId]` | root stack, `presentation: "fullScreenModal"`, `animation: "fade"`, `gestureEnabled: false`, inside the `signedIn` guard | ★ `src/app/board/[lessonId].tsx` + `<Stack.Screen name="board/[lessonId]" …/>` in `src/app/_layout.tsx` |
| `teacher.student.about` | `/developer/students/[studentId]` ★ (teacher URL unchanged) | developer stack, over tabs | ★ `src/app/(developer)/developer/students/[studentId]/index.tsx` |
| `teacher.student.review` | `/developer/students/[studentId]/review ?assignmentId` ★ | developer stack | ★ `…/students/[studentId]/review.tsx` |
| `teacher.student.assign` | `/developer/students/[studentId]/assign` ★ | developer stack | ★ `…/students/[studentId]/assign.tsx` |
| `teacher.student.lessons` | `/developer/students/[studentId]/lessons` ★ | developer stack | ★ `…/students/[studentId]/lessons.tsx` |
| `student.homeworks` | `/student/homeworks ?gone=1` | = | reads `gone` |
| `student.theory` | `/student/theory ?topic` | = | reads `topic` → `topicId` |
| `planner.lessonNew` | `/teacher/lessons/new ?studentId ?kind=open`, `/developer/lessons/new …` | = | both files read `kind` |
| `stats.main` | `/developer/panel/statistics ?period=30d ?sort` | = | reads `period`, `sort`; ✗ `view`, `studentId` |
| `developer.journal` | `/developer/panel/journal ?outcome ?days ?section ?actor` | = | reads `section`, `actor` |
| `developer.accounts` | `/developer/accounts ?activity=inactive` | = | reads `activity` |

- `SHARED_ROUTES["board.main"] = { pattern: "/board/[lessonId]", placement: "overlay" }`. `OVERLAY_SEGMENTS` +=
  `"board"`. The dock hides itself on `board` (it is not in `DOCK_SEGMENTS`).
- `DEVELOPER_ROUTES` += the four student patterns, `placement: "stack"`. Their route files render the same screens
  as the teacher files. The developer group's stack `_layout.tsx` registers them if it lists screens.
- Back from the board: student → `student.lesson`; T / D → `planner.lessonBoard { lessonId }`. Use `nav.back()`
  when there is history, else navigate there. Android back closes an open sheet first.

### 4.3 `ScreenParams` changes

```ts
"board.main": { lessonId: string };                                                   // ★ any non-empty id; the API 404s
"student.homeworks": { gone?: true } | undefined;                                     // ✎ ?gone=1
"student.theory": { topicId?: string } | undefined;                                   // ✎ ?topic=
"planner.lessonNew": { studentId?: string; kind?: "open" };                           // ✎ ?kind=open
"stats.main": { period?: "30d"; sort?: TeacherSort };                                 // ✎ was { view?; studentId? }
"developer.journal": { outcome?: "failed"; days?: number; section?: string; actor?: string }; // ✎ section = "a,b"
"developer.accounts": { activity?: "inactive" } | undefined;                          // ✎ was undefined
```

Parsers in `routes.ts`: ✗ `StatsViewParam`, `statsViewParam`. ★ `statsPeriodParam` (only `"30d"` is kept; the
week default has no param), `teacherSortParam` (unknown → undefined = lessons), `journalSectionParam` (through
`parseJournalSections`, re-joined with «,»; empty → undefined), `lessonKindParam` (`"open"` or undefined),
`goneParam` (`"1"` → true). `parseAppLink` accepts the new params, for example
`{ screen: "student.homeworks", gone: true }`.

### 4.4 `NavTarget` (`src/api/types/shared.ts`)

```ts
export type NavTarget =
  | { screen: "student.homeworks" }
  | { screen: "student.deadlines" }
  | { screen: "student.lesson" }                                                       // ★ lesson-join-decided approve
  | { screen: "planner.schedule" }
  | { screen: "teacher.student.about"; studentId: string }                            // now T · D
  | { screen: "student.homework"; assignmentId: string }
  | { screen: "student.number"; number: string }
  | { screen: "content.number"; topicId: string; number: string }
  | { screen: "calls.list"; studentId: string }
  | { screen: "developer.panel"; tab: DeveloperPanelTab }
  | { screen: "developer.journal"; outcome?: "failed"; days?: number; section?: string; actor?: string } // ✎
  | { screen: "developer.accounts"; activity?: "inactive" }                          // ★
  | { screen: "stats.main"; period?: "30d"; sort?: TeacherSort }                     // ✎
  | { screen: "planner.lessonBoard"; lessonId: string }
  | { screen: "teacher.student.review"; studentId: string; assignmentId?: string };
```

### 4.5 `resolveHrefTarget` additions (`src/navigation/targets.ts`)

| Site path | Target |
|---|---|
| `/student/lesson` | `student.lesson` (new branch in `studentTarget`) |
| `/student/homeworks/{assignmentId}` | `student.homework` (exists; now the link of every homework notification) |
| `/{teacher\|developer}/students/{id}`, `…/review` | `teacher.student.about` / `.review`, now also for D (the role check passes) |
| `/{teacher\|developer}/panel/statistics?period=&sort=` | `stats.main { period?, sort? }` (`view`, `studentId` ignored) |
| `/developer/statistics` (legacy) | `stats.main` with no params |
| `/{teacher\|developer}/panel/journal?…&section=a,b&actor=` | `developer.journal { outcome?, days, section?, actor? }` |
| `/{teacher\|developer}/accounts?activity=inactive` | `developer.accounts { activity? }` (only `"inactive"` is kept) |

`historyReferenceTarget`: a `homework` reference now resolves for D too (R4). `/board/{id}` has no `NavTarget`:
nothing links to it from stored text.

### 4.6 Dock

Unchanged per role (92 §4, owner): student обзор · **занятие** · дз · расписание · теория (+ инфа on a tablet);
teacher обзор · темы · ученики · занятия · расписание; developer темы · аккаунты · занятия · расписание ·
дев-панель. Only the student's second label changes «урок» → «занятие» (`dict.nav.student.lesson`,
`m.shell.tabs.lesson`). There is no dock on `/board/[lessonId]`.

---

## 5. Realtime, notifications

- **Shell stream** (`shell.subscribeRealtime`): no new `DashboardRealtimeEvent` kind. New emissions on the mock clock
  after the write commits (lessons §2.10, shell §3.6.5): `createLesson` → per-student `lesson-activity` +
  `schedule-changed` (always: every lesson is timed). `scheduleLesson` → `lesson-activity`, `schedule-changed`, then
  per-student `lesson-activity`. `finishLesson` and lazy finalisation → `lesson-activity` with `studentId` to **each
  student**, as well as the teacher.
- **Board stream** (`board.subscribe`): separate, per lesson, run by `ctx.board` (`MockBoards`, whiteboard §3.6.5).
  It is not multiplexed on the shell stream. `deleteLesson` publishes `{ type: "closed" }` on the lesson's board
  stream (`ctx.cascade.deleteLesson` → `ctx.board.forget`). A stream ends at `closesAt`.
- **Notifications**: `lesson-scheduled` (params `LessonTitleParams & { startsAt; variant?: "moved" }`, href
  `/student/deadlines`) when `lessonScheduleNotice(...)` gives a notice. `lesson-join-decided` (params
  `LessonTitleParams & { decision; startsAt? }`, href approve `/student/lesson`, decline `/student/deadlines`).
  `lesson-cancelled` params gain `autoTitle` / `subject` for auto-titled lessons. Homework links
  `/student/homeworks/{assignmentId}`. The edited variant carries `addedNumbers` / `removedNumbers`. A failure to
  notify never fails the write. Texts: `src/domain/notification-text.ts`, re-ported (shell §2.1).
- **Client refresh**: `useScheduleChangeRefresh` (student §2.8, lessons §2.8; a shared hook, WP-6) re-arms
  a timer at `nextScheduleChangeAt(lessons, correctedNow)` while the screen is focused, in addition to the
  `schedule-changed` invalidation. When `zoneEpoch` changes and the offset changed, all queries are invalidated (R1).
- **Journal** (developer §3.3.5): every member writes its own rows with the site's action keys and params.
  `ctx.audit.write` takes `merge`; throttled rows go through `ctx.audit.throttled` (R17). Parent-call comments and
  AI-profile notes never enter a row. The progress rule's system actor is «Автозавершение занятия», read from
  `getDictionary("ru").audit.actors.lessonAutoFinish` (developer §7.1).

---

## 6. Area ownership (implementation map)

| Area | Screens | Mock members | i18n (`m.*`) | Tests |
|---|---|---|---|---|
| shell (done in the shared layer) | `src/screens/shell/**` | `members/shell.ts` | `common.ts`, `shell.ts` | `shell-*`, `mock-shell`, `nav-*`, `realtime-*` |
| student | `src/screens/student/**`, ★ `src/components/photo-crop/**` | `members/student-study.ts`, `members/student-homework-lesson.ts` | `student.ts`, `student-work.ts` | `student-*`, `mock-student-*`, `photo-crop-*` |
| teacher-students + calls | `src/screens/teacher/**`, `src/screens/calls/**` | `members/teacher-students.ts`, `members/calls.ts` | `teacher.ts`, `calls.ts` | `teacher-*`, `calls-*`, `mock-teacher-*`, `mock-calls*` |
| planner / lessons / schedule | `src/screens/planner/**` | `members/planner.ts` | `planner.ts` | `planner-*`, `mock-planner-*` |
| **board** ★ | ★ `src/screens/board/**` | ★ `members/board.ts`, ★ `rules/board.ts`, ★ `rules/board-script.ts` | ★ `board.ts` | ★ `board-*`, `whiteboard-*`, `mock-board*` |
| developer + stats + content | `src/screens/developer/**`, `src/screens/stats/**`, `src/screens/content/**` | `members/developer.ts`, `members/developer-accounts.ts`, `members/stats.ts`, `members/content.ts`, ★ `rules/server-monitor.ts` | `developer.ts`, `accounts.ts`, `stats.ts`, `content.ts` | `accounts-*`, `developer-*`, `stats-*`, `content-*`, `mock-accounts`, `mock-developer`, `mock-stats`, `mock-content*` |

The board rules files are area-owned exceptions to «`src/mock/rules` is shared»: only the board member uses them.
`ctx.board` is created in `src/mock/context.ts` (shared) from `createBoards(core)` exported by `rules/board.ts`.

Shared (do not fork per area; change together, in §7): `src/api/**`, `src/domain/**` (except new area-only files,
R27), `src/mock/{store,rules,fixtures,context.ts,MockApiClient.ts,controls.ts}`, `src/navigation/**`, `src/app/**`,
`src/i18n/mobile/{common,shell,index}.ts`, `src/ui/**`, `src/components/**` (except `photo-crop`),
`src/services/**`, `scripts/**`, `docs/**`, `CLAUDE.md`.

---

## 7. Shared-layer work packages (dependency order)

Each package ends with `npm run typecheck`, `npm run lint` and `npm run test` clean. Areas start after WP-8.
Placeholders: a screen that cannot compile against the new contract and belongs to an area that will rebuild it
becomes `<SyncPlaceholderScreen screen=… />` with `// SYNC-TODO(<area>)`. A mock method not written yet throws
`notImplemented` 501 (92 R19).

### WP-1 — Dictionaries resync and compile breaks

- Run `npm run sync:i18n -- /home/user/web_shetya` (generates `src/lib/i18n/**`; never hand-edit). New site
  sections: `lessonTitle`, `whiteboard`, `apiCommon.whiteboard`, `apiCommon.apiNotFound`.
- Fix every compile break with the smallest change, by the lists in shell §1.2, lessons §1.10, student §3.6.1,
  teacher-students §1 (R3–R6) and developer §5 «Dict keys removed». A renamed key → the new key. A plural template →
  `plural(locale, n, forms)`. `students.row.lastActive` object → pick by `guessNameGender` (lands in WP-3; until
  then use `.unknown`). For screens being rebuilt (`src/screens/stats/**`, the panel chips in
  `src/screens/developer/panel/logic.ts`, `src/screens/planner/schedule/open-lesson-form.tsx`) use the placeholder
  rule, or delete the dead part.
- `src/domain/auto-title.ts`, `src/mock/fixtures/builder.ts:242`, `src/mock/members/planner.ts`: read
  `dict.lessonTitle` instead of `dict.apiPlanner.lessons.{autoTitle, subjects}`.
- `src/mock/rules/progress.ts:126`: the actor «Автозавершение занятия» from
  `getDictionary("ru").audit.actors.lessonAutoFinish`; fix the comment in `src/mock/fixtures/journal.ts:25`.
- Text-only test expectations: shell §7.3 table (`tests/shell-routes.test.ts:518`,
  `tests/domain-mobile-additions.test.ts:184`, `tests/domain-record-text.test.ts:22`,
  `tests/domain-teacher-attention.test.ts:261`, `tests/teacher-card.test.ts:630`).

### WP-2 — API contract (`src/api/**`) and the whiteboard domain types

- ★ `src/domain/whiteboard.ts`, ★ `src/domain/whiteboard-select.ts`, ★ `src/domain/whiteboard-text.ts`: 1:1 ports
  (whiteboard §3.4), exported from `src/domain/index.ts`. They come first because `board.ts` re-exports their types.
  `whiteboardPhase` is also used by the student and planner screens. Tests: ★ `tests/whiteboard.test.ts`,
  `tests/whiteboard-select.test.ts`, `tests/whiteboard-text.test.ts` (whiteboard §6; `tests/whiteboard-pdf.test.ts`
  is not written, R29).
- `src/api/types/{primitives,shared,entities,student-study,student-homework-lesson,teacher-students,calls,planner,
  stats,developer,developer-accounts,limits,index}.ts`, ★ `board.ts`, ★ `server-monitor.ts`: everything in §2.2 and §3.
- `src/api/client.ts`: `StudentStudyApi.getProgressTopics`; `StatisticsApi` (1 method); `DeveloperApi.getServerMonitor`;
  ★ `BoardApi`; `ApiClient.board`; the doc comments of §2.1; `API_METHOD_TABLE`, `API_MEMBERS`, `API_METHOD_COUNT = 125`.
- `tests/contract-drift.test.ts`: counts 11 members / 125 methods.

### WP-3 — Shared domain ports (`src/domain/**`, pure, 1:1, with the site tests)

New files:

| File | Exports (signatures in the named section) | Test |
|---|---|---|
| ★ `person-name.ts` | `NameGender`, `guessNameGender` (shell §3.4) | `domain-person-name` |
| ★ `translit.ts` | `latinToCyrillicVariants`, `cyrillicToLatin` | `domain-translit` |
| ★ `stable-list.ts` | `keepFirstSeenOrder`, `rememberOrder`, `keepFirstSeenGroup`, `rememberGroups` | `domain-stable-list` |
| ★ `char-counter.ts` | `CHAR_COUNTER_REMAINING_SHARE`, `isCharCounterVisible`, `charCounterText` | `domain-char-counter` |
| ★ `datetime-picker-value.ts` | shell §3.4 list (device wall clock) | `domain-datetime-picker-value` |
| ★ `lesson-schedule-notice.ts` | `LessonScheduleNotice`, `LessonScheduleNoticeInput`, `lessonScheduleNotice` | `domain-lesson-schedule-notice` |
| ★ `lesson-board-notes.ts` | `withManualEdit`, `editedAfterPlan`, `activeHomeworkUntil`, `LessonNumberMark`, `lessonNumberMarks` (lessons §3.4) | `domain-lesson-board-notes` |
| ★ `progress-history.ts` | `PROGRESS_HISTORY_FALLBACK_SINCE`, `historyMayMissEarlier` (teacher-students §3.3) | `domain-progress-history` |
| ★ `audit-throttle.ts` | `AuditThrottle`, `AuditThrottleDecision`, `createAuditThrottle`, `takeAuditSlot` (developer §3.6) | `domain-journal-events` (throttle part) |
| ★ `audit-target.ts` | `AUDIT_TARGET_NAMES_MAX`, `auditNamesLabel`, `journalSubline` | `domain-audit-target` |
| ★ `site-settings-diff.ts` | `SettingChange`, `diffSiteSettings`, `formatSettingChanges` | `domain-journal-events` (diff part) |
| ★ `homework-pdf-name.ts` | student §3.5 (shared with the teacher's PDF) | `domain-homework-pdf-name` |

Re-ports and additions of existing files:

| File | Change (section) |
|---|---|
| `auto-title.ts` | `LessonTitleTexts` = `dict.lessonTitle`; ★ `lessonDisplayTitle` (shell §2.3) |
| `notification-text.ts` | `NOTIFICATION_TYPES` +2, `homeworkNumbersLabel`, edited body, join-decided, parent-call plural, non-string templates skipped (shell §2.1) |
| `dates.ts` | `formatDate` numeric day, ★ `formatDateWithTime`, ★ style `weekdayDayMonthTime` (shell §2.4) |
| `time-zone.ts` | ★ `zoneOffsetLabel(zone, at?)` |
| `file-access.ts` | ★ `isPlausibleFileId` (shell §7.1) |
| `student-list.ts` | `studentSearchVariants` + translit (`resolveStudentListScope` exists; used by the accounts scope) |
| `student-row-details.ts` | rewrite (teacher-students §3.3; `lastActive` by gender) |
| `schedule-view.ts` | `withoutSelectedDay`, `nextScheduleChangeAt`, `calendarKeyTarget`, `FOLLOWING_LESSON_WINDOW_MS`, `pickFollowingLesson`, `lessonTopicTitles` (student §3.5 + lessons §3.4, one port) |
| `open-lesson.ts` | `leaderNamesExceptViewer`; `ScheduleLesson` fields of R2 |
| `lesson-status.ts` | `lessonHistoryDate` |
| `attendance.ts` | `PendingAttendance`, `ATTENDANCE_SYNC_GRACE_MS`, `acceptServerAttendance`, `attendanceLabelFor` |
| `plan-error.ts` | `planErrorCodeOf`, `planSelectionCounts` |
| `progress-timeline.ts` | developer R3 removals (chart / filter / view / geometry); `TimelineEntry.yellowCount?`; ★ `statusMarkedAt` (Date, R27) |
| `student-streak.ts` | `mistakesThisWeek` |
| `student-deadline-groups.ts` | `mistakesCount?` in, `mistakesNumbers` out |
| `homework-deadline.ts` | `HOMEWORK_DAYS_LEFT_URGENT`, `HomeworkDaysLeft`, `homeworkDaysLeft` |
| `homework-topics.ts` | `groupNumbersByTopic` |
| `homework-photos.ts` | `isSentLate` |
| `parent-call-state.ts` | `PARENT_CALL_MAX_BACKDATE_DAYS`, `ParentCallDayChoice`, `parentCallDayBounds`, `parentCallMomentFor`, … (teacher-students §3.3) |
| `password-generate.ts` | `PasswordSeed`, `createPasswordSeed`, `passwordFromSeed` |
| `journal-query.ts` | `JOURNAL_SECTIONS`, `parseJournalSections`, `journalSectionOf`, `journalSectionWhere`, sections in filters and the query string (developer §3.6) |
| `audit-text.ts` | `profileChangesText`, `mergeAiProfileParams`, `studentNounInGender`, the new special cases (developer §3.6; uses `guessNameGender`, `attendanceLabelFor`) |
| `developer-panel-tabs.ts` | `DeveloperPanelPage` + `"panel"` |
| `developer-stats.ts` | developer R2 removals; `AI_NON_RUN_ACTION_PREFIX`, `AiUsageRow`, `AiUsageEntry`, `countLiveLessons` |
| `exam-scores.ts` | `GradeRow.max` |
| `index.ts` | exports |

Area-only domain files (created by the area, R27): student — `student-starter.ts`, `student-progress.ts`,
`photo-crop.ts`; teacher-students — `teacher-pulse.ts`, `student-overview.ts`, `student-portrait.ts` re-ports;
developer — `platform-statistics.ts`, `server-health.ts`, `availability-check.ts`. The mock uses
`platform-statistics.ts` and `availability-check.ts`, but only through the developer area's members and
`rules/server-monitor.ts`.

### WP-4 — Mock shared layer (`src/mock/**` except area members)

- `src/mock/store/schema.ts` + `store.ts`: ★ tables `boards`, `boardItems` (whiteboard §3.6.7); ★ `monitor` slice,
  persisted (developer §3.3.3); `LessonPlanParams.manualEdits`. `src/mock/store/cascade.ts`: `deleteLesson` also
  deletes the lesson's board rows; author deletion sets `boardItems.authorId = null`.
- `src/mock/context.ts`:
  - ★ `titles: { lesson(row: Pick<Lesson, "title" | "autoTitle" | "subject" | "startsAt" | "kind">): string }` (R1);
  - ★ `board: MockBoards` (interface from whiteboard §3.6.5; WP-4 wires a stub; the board area fills
    `rules/board.ts`);
  - `cascade.deleteLesson` → `board.forget(lessonId)`.
- `src/mock/rules/audit.ts`: `export type AuditMerge = { windowMs: number; mergeParams?: (prev: AuditTextParams, next:
  AuditTextParams) => AuditTextParams }`. `write(input: AuditInput & { merge?: AuditMerge }): AuditLog` merges into
  the newest row with the same actor, action and target inside the window. ★ `throttled(key: string, cooldownMs:
  number, write: () => void): boolean` uses `takeAuditSlot`; its state lives in memory and resets with the store.
- `src/mock/rules/notifications.ts`: the two new types; the lesson href rules (§5). `rules/homework-issue.ts`
  (and the teacher-students call sites listed in shell §3.6.4): the homework card href, edited numbers labels.
- `src/mock/rules/queries.ts`: `q.filterFacts` (`lastActiveAt`, `openHomeworkDueAt`), `q.nextLessonAt`,
  `q.callsFocusIds` (teacher-students §3.4), `q.lessonLeaders` if missing.
- `src/mock/rules/files.ts`: an implausible file id → missing (shell §7.1).
- `src/mock/rules/jobs.ts`: job kinds `availabilityCheck` (developer) and `boardSweep` (every 10 mock min, whiteboard
  §3.6.4); `ai.plan_failed` / `ai.refused` rows through `audit.throttled`.
- `src/mock/MockApiClient.ts`: wire the `board` member; the method wrapper writes a throttled `server.error` row
  for a thrown non-`ApiError` (developer §3.3.5); prune boards on start.
- `src/mock/controls.ts` (+ the Demo data switches in `src/screens/shell/DemoDataScreen.tsx`): `boardScript: boolean`
  (default true), the availability and Telegram controls (developer §3.3.3).
- Members (mechanical, so the areas start from a compiling tree): every member that returns a lesson title wraps
  it in `ctx.titles.lesson` (`student-study.ts`, `student-homework-lesson.ts`, `teacher-students.ts`, `planner.ts`,
  `stats.ts`). New required DTO fields get their real value when it is a one-line query, otherwise a neutral value
  (`[]`, `null`, `false`, `0`) with `// SYNC-TODO(<area>)`. New methods (`getProgressTopics`, `getPlatformStatistics`,
  `getServerMonitor`, the 7 board methods in a ★ `members/board.ts` stub) reject `notImplemented`. The four old
  statistics methods are deleted.
- Fixtures (`src/mock/fixtures/**`, R28): `FIXTURES_REVISION = 7`; the sets of shell §3.7, student §3.7 (F1–F11),
  teacher-students §3.5, lessons §3.6, developer §3.4 (★ `monitor.ts`), whiteboard §3.7 (★ `boards.ts`, built after
  lessons); `builder.ts` uses `dict.lessonTitle`; `coverage.ts` entries for every new case.
- Tests: `tests/mock-*.test.ts` that compare rendered site texts get new expectations (wording only).
  ★ `tests/mock-audit-merge.test.ts` (merge window, throttle).

### WP-5 — Navigation and routes (`src/navigation/**`, `src/app/**`)

- `registry.ts`: `board.main`, `teacher.student.*` → `STAFF`, the screen count comment (§4.1).
- `routes.ts`: the table comment rows, `ScreenParams` (§4.3), `SHARED_ROUTES["board.main"]`, `DEVELOPER_ROUTES` (4
  student patterns), `OVERLAY_SEGMENTS += "board"`, `paramsOf` cases, the parsers of §4.3, `parseAppLink`, and the
  `fileViewerFilesParam` id check (`isPlausibleFileId`).
- `targets.ts`: `studentTarget` `lesson`, the statistics / journal / accounts branches, legacy `/developer/statistics`
  (§4.5).
- `src/app/_layout.tsx`: `board/[lessonId]` screen options (§4.2). ★ `src/app/board/[lessonId].tsx` renders
  `<BoardScreen lessonId=… />` from `src/screens/board` (a `SyncPlaceholderScreen` until the board area lands).
  ★ `src/app/(developer)/developer/students/[studentId]/{index,review,assign,lessons}.tsx` render the four teacher
  screens. `src/app/(student)/…/homeworks` and `theory`, both `lessons/new`, `panel/statistics`, `panel/journal` and
  `(accounts)/accounts.tsx` read their new params.
- Tests: `tests/shell-routes.test.ts` (every pattern has a file; round trips of the new params; legacy statistics
  params ignored), `tests/nav-targets.test.ts` (§4.5).

### WP-6 — Shared UI, components, services (`src/ui/**`, `src/components/**`, `src/services/**`, `scripts/**`)

- Icons: in `scripts/build-lucide-icons.mjs` `ICONS`, add `rotateCw: 'rotate-cw'`, `crop: 'crop'`, `pen: 'pen'`,
  `highlighter: 'highlighter'`, `eraser: 'eraser'`, `hand: 'hand'`, `select: 'mouse-pointer-2'`, `laser: 'wand'`,
  `type: 'type'`, `undo: 'undo-2'`, `redo: 'redo-2'`, `unlock: 'lock-open'`, `maximize: 'maximize'`, `square: 'square'`,
  `circle: 'circle'`, `diamond: 'diamond'`, `triangle: 'triangle'`, `line: 'slash'`, `arrowUpRight: 'arrow-up-right'`,
  `shapes: 'shapes'`, `gridBoard: 'grid-3x3'`, `trendingDown: 'trending-down'`. Then regenerate
  `src/ui/internal/generated/**` (R16). CORRECTION (test people, round 8): `laser: 'laser'` — Lucide has the glyph, and the wand read as magic.
- ★ `src/ui/char-counter.tsx` (`CharCounter({ length, max })`); `TextField` / `TextArea` render it automatically
  (R14).
- `DateTimeField`: props `requireTime`, `disablePastDays`, `mode: "datetime" | "date"`, `minDay`, `maxDay` (shell
  §2.11), over `datetime-picker-value.ts`.
- `src/components/list-toolbar/`: group props `multiple`, `clears`, `noneActive`; `logic.ts` multi-value helpers
  (R15). Tests: `tests/list-toolbar-logic.test.ts`.
- ★ `src/components/stable-list/use-stable-order.ts`: `useStableOrder`, `useStableGroups` (shell §3.5.4).
- ★ `src/components/lesson-number-picker/` (R18): the grid, multi-select, footnotes, the `logic.ts` helpers;
  `NumberSelectCard` + `status?`, `conditionLatex?`. Test: `tests/lesson-number-picker-logic.test.ts`.
- ★ `src/components/schedule-refresh/use-schedule-change-refresh.ts`:
  `useScheduleChangeRefresh(lessons: readonly Pick<ScheduleLessonDto, "startsAt" | "durationMinutes" | "status">[] |
  undefined, serverNow: IsoDateTime | undefined, refetch: () => unknown): void` (§5).
- `src/components/math`: the board text mode (line breaks kept, `$$…$$` block before `$…$` inline, one KaTeX
  document; whiteboard §3.4 / §3.8.8).
- `src/services/photos/{pick-result,photo-picker,photo-rules}.ts`: `maxSide`, `jpegQuality`, `flattenOnWhite`
  (R20).
- `src/services/preferences/prefs-owner.ts` (pure) and its call in the preferences provider (shell §3.8).
- `src/services/realtime/invalidation.ts` / the preferences provider: invalidate all queries on a device offset
  change (R1).
- `Screen` auto-cascade with `enter={false}` opt-out (shell §2.15); `Logo` from `dict.brand` (shell §2.7).

### WP-7 — Shell screens (`src/screens/shell/**`, `members/shell.ts`, `src/i18n/mobile/{common,shell}.ts`)

- The rest of 93-sync-shell: bell label plural, settings zone line (`zoneOffsetLabel`), login `auth.login_blocked`
  audit, number search for a student, `m.shell` wording («Занятие», reminders), `m.common.statuses` (R3).
- `src/services/notifications/reminders.ts`: lesson reminder texts («Занятие через 10 минут», «Занятие началось»).
  They use the DTO title (R1).

### WP-8 — Documents

- `docs/design/glass-over-paper.md`: status words §2 / §6 / §7 (R3); the colour exceptions of R25 in §2; the R26
  tool-width note in the board part; §8 drops «no period switch on statistics» and the old statistics cards.
- `CLAUDE.md`: precedence line (94 > 93-* > 92 > …); 11 members / 125 methods; the area list and the ownership note
  += `board` (`src/screens/board`, `src/i18n/mobile/board.ts`); student dock «занятие»; the `/board/[lessonId]` root
  route; the developer's student card routes.
- `docs/foundation.md`: the `board` member and its stream, `ctx.titles`, `ctx.board`, `ctx.audit` merge / throttle,
  the new shared components (char counter, stable list, number picker, schedule refresh).
- `src/i18n/mobile/index.ts`: register ★ `board.ts` (an empty ru / en skeleton the board area fills).

### Areas (parallel, after WP-8; each by its `93` file, inside its folders of §6)

1. **student** (93-sync-student) — screens S1–S8, `getProgressTopics`, `openBoardLessonId` (R10), the R8 button,
   `photo-crop`, the area-only domain files, mock rules §3.4, `m.student` / `m.studentWork`.
2. **teacher-students + calls** (93-sync-teacher-students) — the card for D (R4, R5), the rows, pulse, overview,
   review issuer, assign `inHomeworkUntil`, the calls day choice and codes (R12), stable order, the lessons tab
   with the shared number picker; members `teacher-students.ts`, `calls.ts`.
3. **planner** (93-sync-lessons) — lessons list, «Новое занятие» with kinds (R21), the board header (R9), move /
   leave / delete (R11), results gate, attendance sync, schedule without the form; member `planner.ts`.
4. **board** (93-sync-whiteboard) — `src/screens/board/**`, `members/board.ts`, `rules/board.ts`,
   `rules/board-script.ts`, `m.board`; tests `board-*` / `whiteboard-*` / `mock-board*`.
5. **developer + stats + content** (93-sync-developer) — statistics (R23), server monitor (R24), journal sections,
   accounts scope and rows (R5), content audit rows; members `stats.ts`, `developer.ts`, `developer-accounts.ts`,
   `content.ts`, `rules/server-monitor.ts`.

---

## 8. Corrections written into the 93 files

| File | Note |
|---|---|
| `93-sync-shell.md` | R3: the status words are the site's; §2.6 is superseded |
| `93-sync-student.md` | R1: no `autoTitle` / `subject` on any DTO; titles arrive rendered. R2: `ScheduleLessonDto` without title fields. R8: the board button is the whiteboard C3 `Button`. R27: `statusMarkedAt` takes `Date` |
| `93-sync-teacher-students.md` | R1: `TeacherStudentLesson` and the overview lessons keep `title` only (no `autoTitle` / `subject` / `titleSource`). R13: `AssignBoardTopic` omits `lessonMark`. R14: counters are automatic. R17: the audit merge is shared |
| `93-sync-lessons.md` | R2: `topicTitles` is required (`[]` default). R17: `ctx.audit.write({ …, merge })`, not `writeOrMerge` |
| `93-sync-whiteboard.md` | R16: icon names `select` / `unlock` (not `pointer` / `lockOpen`). R31: the `getLiveLesson` member is `student-homework-lesson.ts` |
| `93-sync-developer.md` | R1: `StatsLiveLesson = { id; title; startsAt }`. R15: the multi-value helpers live in `list-toolbar/logic.ts` |

---

## 9. Owner questions

Both questions were answered by the owner on 22.12.2026: **keep both as applied.**

1. **Board tool buttons on a phone (R26) — accepted.** Ten 44-pt tools do not fit a 375-pt phone. The tool
   island keeps the 44-pt height and narrows a tool to 36 pt only when the row would not fit (the site makes them
   32 px). This is the one sanctioned exception to the 44 × 44 touch rule; the island does not scroll sideways.
2. **«Страница из PDF» on the board (R29) — stays out of the app.** The app has no PDF renderer (no pdfjs, no new
   dependency, and the Android WebView cannot render PDF). It offers instead: a photo, «Условие на доску» (the
   condition as text), a topic's PNG / JPEG file inserted directly, and «Открыть PDF» in the file viewer.
