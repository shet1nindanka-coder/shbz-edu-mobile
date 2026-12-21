# 93 — Sync with the site: developer (site changes 2026-12-08 … 2026-12-21)

> CORRECTION (94 R1): `StatsLiveLesson = { id: string; title: string; startsAt: IsoDateTime | null }` (`title` rendered by the mock; no `autoTitle` / `subject`).
>
> CORRECTION (94 R15): the multi-value helpers live in `src/components/list-toolbar/logic.ts`; there is no `values.ts`.

Addendum on top of `92-sync-contract.md` and `91-sync-developer.md`. The site («ШБЗ Школа», read-only clone at
`/home/user/web_shetya`) moved from **dbab757** (the baseline the mobile app was synced to) to **af41b25**
(21.12.2026). This file maps what changed for the **DEVELOPER role**: statistics (replaced entirely), the
server monitor and two new panel actions, the panel header, journal sections and the new journal events,
accounts (developer favorites, row → student card), and content (topic deletion, topic audit rows). Every
delta is stated against the **current mobile code** (`src/api/client.ts`, `src/api/types/*`, `src/domain/*`,
`src/screens/{developer,stats,content}`, `src/mock/members/{developer,developer-accounts,stats,content}.ts`).

Markers: **[CODE]** — read from the site code (path, commit); **[DECISION]** — a choice: «owner DD.MM» = the
site owner's decision quoted in a commit/comment, «here» = made in this file for the phone, the site being
silent; **[MOBILE]** — exists only in the app / mock. A line «CORRECTION to `<file>` §x» replaces that
statement. Precedence: this file wins over `92` / `91-sync-developer` / `00` for everything it names.

Site commits read (area): be4613c (10.12 statistics replaced), d126460 · 63d4e00 · fdca04a · a116596 (QA night
10.12: risk newcomers, no contradictions, phone layout, «об ученице» in the journal), 2b73931 (topic delete
from the list), cca1640 (09.12 accounts favorites, row → card), 89e6e26 · 2cc1c08 (journal: more events,
sections, multi-select), 42b0cec (no panel chips), 031a431 · 209c22f (panel header), 907bed5 · 0c54667 ·
e91a93d (14.12 server monitor), 1472c68 (09.12 owner decisions part 4: row details), d5ea7a2 · 8449c47 ·
f07588f · af41b25 (infra only, §4).

Dependencies on sibling `93-sync-*` files (they own the definition; this file only uses it):
`93-sync-teacher-students` — student row details (`lib/student-row-details.ts`), `lib/translit.ts`,
`lib/person-name.ts`, favorites for D, the student card opened by D; `93-sync-lessons` — `lessonDisplayTitle`
(`lib/auto-title.ts`); `93-sync-shell` — find-number «not found» = 200, `DateTimeField` texts
`topics.widgets.datetime.{timeRequired,timeInPast}`. If a sibling names a shared field differently, the
sibling wins and this file follows.

---

## 0. Decisions

- **D1 [DECISION, owner 10.12]** The old statistics («непонятная, неудобная») is **replaced**, not extended:
  three blocks — «Пульс платформы», «Учителя», «Ученики в риске» — plus a footer «ИИ и банк номеров», one
  period switch «Эта неделя | 30 дней» [CODE `lib/platform-statistics.ts` header, be4613c]. No view
  switch, no per-student timeline, no drill-down, no rankings. Everything of the old page is deleted on mobile.
- **D2 [DECISION, owner 09.12]** The panel's three pages switch through the header title «Панель · Журнал ·
  Статистика» [CODE `components/developer-panel-header.tsx`]. Mobile already does this with
  `SectionTitleSwitch`; the first label stays **«Дев-панель»** (`m.shell.tabs.panel`, owner-approved
  `docs/design/glass-over-paper.md` §5), the site's `dict.planner.devPanel.pages.panel` («Панель») is not used.
- **D3 [DECISION, owner 09.12]** The journal filters by **sections** (several at once), not by category
  [CODE 89e6e26, 2cc1c08]. `?category=` of old links still works as a removable chip.
- **D4 [DECISION, owner 09.12 per cca1640]** The developer has **his own favorites**: the accounts student tab,
  «Звонки» and the lesson student chooser open on them while there are any; a student the developer creates
  becomes his favorite. The accounts row opens the **student card** (the developer opens it like a teacher).
- **D5 [DECISION, here]** The server monitor is ported read-only and fed by the mock (§3.3.3): samples,
  availability checks and the Telegram state are synthetic, on the mock clock. The app never talks to
  check-host or Telegram.
- **D6 [DECISION, here]** Dates: instants are ISO strings in DTOs and are shown in the device zone
  (`formatInZone`, `zonedDayNumber` from `useI18n().zone`); period **rules** (Monday of the week, 30-day
  windows, risk windows) stay Moscow, as on the site (TZ=Europe/Moscow) — `src/domain/moscow-time.ts`.
  Exception for compactness: the monitor's chart series are value arrays without per-point instants (§3.1.3).
- **D7 [DECISION, here]** Colours. Statistics and the monitor use `theme.status` red / yellow only for
  attention (risk level, availability DEGRADED/DOWN, a failing Telegram, trend «down»); trend «up» is green
  text (no chip), «same» is muted — the site's semantics [CODE statistics page `TrendLine`], kept as a
  sanctioned exception to «green / yellow / red for number statuses only». No other colours are added.

---

## 1. Removed

| # | What | Site fact | Mobile consequence |
|---|---|---|---|
| R1 | Old statistics: views «Прогресс · Учителя · Разработчик», `?view=`, `?studentId=`, student timeline chart + filter, drill-down per topic, rankings, «По учителям» (12 weeks, recent lessons), lesson activity / attendance, bank by levels, content gaps | [CODE be4613c] `lib/teacher-statistics.ts`, `components/teacher-stats-section.tsx`, `getDeveloperStatistics` in `lib/platform-data.ts`, `getLessonActivity` / `getBankLevels` in `lib/developer-stats-data.ts` deleted; legacy `/developer/statistics` redirects to `/developer/panel/statistics` **without** params | ✗ `stats.getStatisticsProgress`, `getStatisticsDrilldown`, `getStatisticsTeachers`, `getStatisticsPlatform`; ✗ types of `src/api/types/stats.ts` (all); ✗ `src/screens/stats/{charts,parts,views}/**` and most of `logic.ts`; ✗ `stats.main` params `view` / `studentId` and `StatsViewParam` |
| R2 | `mostLoadedAiBudget`, `StatsLesson`, `LeaderLessonCounts`, `countLessonsByLeader`, `LessonActivity`, `summarizeLessonActivity`, `countNumbersByLevel` | [CODE `lib/developer-stats.ts` @af41b25] | ✗ same exports of `src/domain/developer-stats.ts`; `countLiveLessons` takes `LiveLessonInput[]` |
| R3 | Progress-timeline chart helpers (periods 7d/4w/8w, chart view, geometry) | [CODE `lib/progress-timeline.ts` @af41b25 keeps `TimelineEntry` + `statusMarkedAt` only] | ✗ `TimelinePeriod`, `TimelineChartPoint`, `ProgressTimelineView`, `buildTeacherProgressTimeline`, `buildProgressTimelineView`, `TimelineLabelFrom`, `TimelineChartGeometry`, `buildTimelineChartGeometry`, `TimelineCopy` (it types `dict.students.timeline`, which is gone) from `src/domain/progress-timeline.ts`; ✗ `TIMELINE_PERIODS` / `TimelinePeriod` in `src/api/types/primitives.ts`. **Kept [MOBILE]:** `MAX_TIMELINE_DAYS`, `TimelineStatusRow`, `buildProgressTimelineEntries` (the streak and the mock use them) |
| R4 | Panel status chips «Очередь · бюджет · хранилище» next to the tabs | [CODE 42b0cec] «Те же цифры есть на вкладке «Статус»»; `STORAGE_WARN_BYTES` gone | ✗ `src/screens/developer/panel/status-chips.tsx`; ✗ `panelChips`, `busiestBudget`, `PanelChip`, `STORAGE_WARN_BYTES` in `panel/logic.ts`; the mobile budget `Notice`s ([MOBILE], `m.developer.status.budgetSpent`) stay |
| R5 | Journal category filter group | [CODE `journal/page.tsx`] group `section` (multiple) replaces it | ✗ the category group of `panel/journal-logic.ts` (`catAi/catData/catAuth`); category survives only as a chip |
| R6 | `JournalEntry.summary` falling back to `targetLabel` | [CODE `lib/audit-target.ts` `journalSubline`] | the subline is built on the client by `journalSubline` |
| R7 | Broadcast: mode reset to «Всем» after a send; mobile-only confirm texts | [CODE d126460] «после отправки «Выбранным» режим остаётся, отправка всем — только через подтверждение с числом учеников» | ✗ `m.developer.broadcast.{confirmTitle,confirmBody,confirmSend}`; site texts are used (§2 C4) |
| R8 | `topics.deleteTopic.after` | [CODE 2b73931] dialog reworded | the mobile dialog drops that leaf |
| R9 | `apiContent.statistics.{paramsRequired,loadFailed}` | [CODE] no drill-down endpoint | ✗ in `src/mock/members/stats.ts` |

**CORRECTION to `92-sync-contract.md` §1 R10** — `teacher.student.*` are **T | D** (site: `requireUser([TEACHER,
DEVELOPER])` on the card layout and every tab, cca1640); a developer reaches the card at
`/developer/students/{id}` (back → «Аккаунты»). **CORRECTION to `92` R6** — `setStudentFavorite` is T | D.
**CORRECTION to `92` R18** — the developer's «Звонки» honour `scope` like a teacher's (favorites while he has
any). These three belong to `93-sync-teacher-students` / calls; they are listed here because accounts and
statistics link into them.

---

## 2. Changed

### C1 Statistics — one page, one request [CODE `app/(dashboard)/teacher/panel/statistics/page.tsx`, `lib/platform-statistics.ts`, `lib/platform-statistics-data.ts`]

URL `/developer/panel/statistics?period=30d&sort=homework` (`period` default `week`, `sort` default `lessons`).

1. **Header**: the switch «Дев-панель · Журнал · **Статистика**»; the site's period ActionMenu (calendar icon,
   `periodAria`, label `periods.{p}.label`). Under it one line `periods.{p}.range` with `{from}`, `{prevFrom}`,
   `{prevTo}` (week `prevTo` includes the time).
2. **Пульс платформы** (`pulse.title`) — four cards, 2×2 on a phone:
   - active: figure `pulse.active.current`, label `format(pulse.active.label, {span})`, `pulse.active.of {total}`,
     note `pulse.active.note` (+ `pulse.active.month {n: active30}` when the period is week), link
     `pulse.newcomers {n: risk.newcomersTotal}` to the newcomers group (when > 0);
   - sent: `homeworkSent`, note `pulse.sent.note {issued: homeworkIssued.current}`;
   - checked: `homeworkChecked`, note `pulse.checked.note`;
   - lessons: `lessonsHeld`, note `pulse.lessons.note {open: lessonsHeldOpen}`; when `lessonsLive > 0` a green
     line `plural(pulse.lessons.liveForms, n)` and one link per live lesson → `/developer/lessons/{id}`,
     titled by `lessonDisplayTitle`.
   Each card has a trend line: `trend.up|down {n: |delta|, comparison: periods.{p}.comparison, previous}` or
   `periods.{p}.same`; arrows ↑ ↓ →. On a phone the notes are folded behind `pulse.noteToggle` [CODE fdca04a].
3. **Учителя** (`teachers.title`, hint `teachers.hint {span}`): columns name · lessons · homework · checked ·
   calls · students · active (`relativeDay` of `lastActiveAt`, or `teachers.never`), sortable (`?sort=`,
   `teachers.sortedBy {column}`); a name links to the journal of that actor and period
   (`statsJournalHref(period, {actor})`, title `teachers.journalLink`); chips `teachers.liveNow` (green,
   `liveLeaderIds`) or `teachers.idle` (yellow, `isIdleTeacher`); `plural(teachers.withoutTeacherForms,
   lessonsWithoutTeacher)`; `teachers.empty`. Cards instead of the table on a phone.
4. **Ученики в риске** (`risk.title · total`, hint `risk.hint {overdueDays, redDays, inactiveDays}`): rows →
   `/developer/students/{id}`, a bar (danger red / warn yellow) and one chip per reason
   (`describeRiskReason`; overdue / notSolved red, inactive / neverStarted yellow); `risk.shownOf` when
   `total > rows.length`; `plural(risk.goneForms, gone, {days: 60})` + link `risk.goneLink` →
   `/developer/accounts?activity=inactive`; `risk.empty`. Below: **newcomers** (`risk.newcomersTitle ·
   newcomersTotal`, hint `risk.newcomersHint {days: 14}`), names → card + `describeNewcomer`,
   `plural(risk.newcomersMoreForms, newcomersTotal − newcomers.length)`.
5. **ИИ и банк номеров** (`more.title`): `more.ai {span, runs: plural(more.aiRunsForms), cost:
   formatRubAmount}` + `plural(more.aiFailedForms)` (when > 0) + `more.aiPerStudent {cost: total /
   active.current}` (when both > 0), or `more.aiNone`; link `more.aiJournal` →
   `statsJournalHref(period, {section: "ai"})` and the plain note `more.aiJournalRows`; bank `more.bank
   {numbers: plural(more.bankNumbersForms), withCondition, conditionPercent, withAnswer, answerPercent}`
   (`completionPercent`).

Counting rules (all [CODE `lib/platform-statistics-data.ts`]; the mock reproduces them, §3.3.1):
- **Ranges** `statsRanges(period, now)`: 30d = [now−30 d, now) vs [now−60 d, now−30 d); week = [Moscow Monday
  00:00, now) vs [previous Monday, the same moment 7 calendar days ago).
- **Student activity** in a range = any of: a progress event with `source ≠ "lesson_end"`, a homework check, a
  homework photo, a lesson submission, attendance PRESENT / LATE (by the lesson's `startsAt`). `active30` =
  the same over [now−30 d, now).
- **homeworkSent** = distinct assignments with a check or a photo in the range. **homeworkIssued** =
  assignments issued (`createdAt`) in the range. **homeworkChecked** = distinct assignments with a check DONE
  (`checkedAt` in range) or a teacher-source progress event on one of its numbers after the issue; per teacher
  «checked» counts the event's `actorId`.
- **Lessons**: kind LESSON with `startsAt` in [previous.from, current.to) or `startsAt = null` and
  `finishedAt` in range; `summarizeHeldLessons` (held = participants > 0 ∧ moment in range ∧ scheduled status
  FINISHED; live = participants > 0 ∧ scheduled status ACTIVE; a co-led lesson counts for every leader;
  `withoutTeacher` = held without a leader who is a current TEACHER).
- **Students per teacher** = his favorites ∪ participants of LESSON lessons he leads / co-leads with `startsAt`
  in [current.from, now + 7 d). **Calls** = parent calls in the range by `teacherId`. **lastActiveAt** = max of
  his audit rows (actor), sessions `createdAt`, issued homework, parent calls.
- **Risk input** per student: `overdueDeadlines` = deadlines in [now−30 d, now) of assignments with
  `total > 0 ∧ solved (GREEN|YELLOW) < total`; `recentMarked` / `recentRed` = statuses with `statusChangedAt ≥
  now − 14 d` (all / RED); `lastActiveAt` = newest activity in the last 60 days; `createdAt`.
  `buildRiskList(students, now, 15)`.
- **AI footer** = `getAiUsage(current.from, now)` (AI audit rows **excluding** actions that start with
  `AI_NON_RUN_ACTION_PREFIX = "ai."`); **bank** = numbers total / with a non-blank condition / with a
  non-blank answer.

### C2 Panel «Статус», «Действия», «Рассылка», «Настройки» [CODE `teacher/panel/page.tsx`, `components/developer-panel.tsx`, `actions/developer.ts`]

- Status tab: chips gone (R4); a section **«Сервер»** (`DeveloperServerMonitor`) is the first block of the tab,
  above the budgets and the «Сейчас» / «Платформа» figures (unchanged: `DeveloperPanelStats` is the same).
- Actions: two new rows after «Сбросить кэши» — `check-availability` (icon `activity`,
  `actions.checkAvailability` / `checkAvailabilityHint`) and `test-telegram` (icon `send`, `actions.testTelegram`
  / `testTelegramHint`). Results (`ok`, rendered audit template):
  - test-telegram: not configured → `ok:false` `developer.telegram_not_configured`, **no** journal row; sent →
    journal `developer.telegram_test` ok, text `developer.telegram_test_direct` | `_relay`, meta `{route}`;
    failure → journal failed, text `developer.telegram_test_failed {reason}`.
  - check-availability: no URL configured → `ok:false` `developer.availability_disabled`; a check already
    running → `ok:false` `developer.availability_busy` (both without a row); verdict UNKNOWN / no summary →
    journal `developer.availability_check` failed, `developer.availability_check_failed {reason}`; else
    journal `developer.availability_check` (ok = status UP), text `developer.availability_check {ok, total,
    ruOk, ruTotal, abroadOk, abroadTotal}`, meta `{status, reportUrl}`.
- Settings save: the response stays `developer.settings_saved`; the **journal row** (action
  `developer.settings_saved`) now carries the text `developer.settings_changed {changes}` (when something
  changed; `formatSettingChanges`), `developer.settings_unchanged` (nothing changed) and `meta.changes:
  SettingChange[]` (`diffSiteSettings`, values clipped to 60, empty → «—»).
- Broadcast: the mode is **kept** after a send; sending to «Всем» asks first — confirm title
  `format(broadcast.confirmAllTitle, {n})`, text `broadcast.confirmAllText`, button `broadcast.confirmAll`
  (tone neutral). Journal text when sent to picked students: `developer.broadcast_sent_titled {count, title}`
  with `targetLabel = auditNamesLabel(names)` («Аня, Борис +3»).

### C3 Journal — sections, more events, subline [CODE `journal/page.tsx`, `lib/journal-query.ts`, `lib/audit-target.ts`, `components/journal-entry.tsx`]

- Filters sheet: period (unchanged) · **section** (`filters.section`, multiple; options «Все» `filters.all` +
  `JOURNAL_SECTIONS` labelled `sections.*`; picking «Все» clears; order of `JOURNAL_SECTIONS`) · outcome
  (unchanged). Search (people) unchanged. Extra chips: actor (`actorChip`), legacy category
  (`categoryChip {category}`, clears `category`), legacy action (`actionChip`). `hasNarrowing` includes
  sections.
- Wire / URL: `section=homework,lessons` (`parseJournalSections`: unknown and duplicates dropped, order of
  `JOURNAL_SECTIONS`). `journalWhere` ANDs (OR of the picked sections) with the people search and the old
  filters. Export takes the same `section`.
- Row: tag = `sections[journalSectionOf(entry)]` ?? category label; the subline = `journalSubline({progressTarget,
  targetLabel, summary})` (target hidden when the summary or the progress target already contains it,
  case-insensitive); the progress target is prefixed with `dict.common.numberSign`. Detail: new field
  `fields.section`. Role label «учитель» (`journal.roles.TEACHER`).
- New journal events written by the server (each with an audit template `audit.templates.<key>` and an action
  label `planner.journal.actions.<action>`), by section:
  - homework: `homework.assign` (`homework.assigned`, `homework.assigned_from_plan`), `homework.cancel`
    (`homework.cancelled`), `homework.ai_edit_request` (`homework.ai_edit_requested`), `homework.ai_edit`
    (`homework.ai_edit_applied` | `homework.ai_edit_failed` with the reason via `planErrors`);
  - lessons: `lesson.create` (`lesson.created`), `open_lesson.signup` / `signup_cancel` (`open_lesson.signed_up`,
    `open_lesson.signup_cancelled`), `open_lesson.join_request` / `join_withdraw` / `join_decide`
    (`open_lesson.join_requested`, `join_withdrawn`, `join_approved` | `join_declined`), `lesson.attendance`
    (`lesson.attendance`, the mark in the student's gender; a series of clicks on one chip is **merged** into
    one row — `writeOrMergeAuditLog`);
  - students: `student_profile.update` (`student_profile.updated` with `profileChanges`; note text never
    logged; autosaves merged), `parent_call.record` (`parent_call.reached` | `parent_call.no_answer`; student
    and outcome only — **never the comment**);
  - accounts: `auth.login_blocked` (`auth.login.blocked`), `profile.password_change`
    (`profile.password_changed` | `profile.password_change_rejected`); `teacher.password_reset` and
    `student.password_reset` now carry `targetLabel`;
  - bank: `topic.create` (also from import, meta `source: "import"`), `topic.update` (`topic.updated {title,
    added, removed}`, meta `addedNumbers`, `removedNumbers`, `removedWithWork`), `topic.file_delete`
    (`topic.file_deleted {title, kind}` via `audit.fileKinds`), `topic.import` (`topic.imported {title,
    created, filled, overwritten}`); `topic.delete` gets `targetLabel = title`;
  - ai (category AI, not counted as runs): `ai.refused` (`ai.refused {kind, reason}` via `audit.aiKinds`,
    `audit.aiRefusals.{budgetExhausted,queueFull}`; at most one row per kind+reason per 10 min, meta
    `suppressed`), `ai.plan_failed` (reason via `planErrors`; code `"failed"` is not logged);
  - panel: `developer.availability_check`, `developer.telegram_test`, settings diff (C2), `system.retention`
    (automatic photo cleanup), `system.digest` (`system.digest_failed`);
  - errors: `server.error` (`server.error {title, event}`, target type «Event», sanitized error / context, one
    row per event per 5 min).

### C4 Accounts [CODE cca1640, 1472c68, d126460; `app/(dashboard)/teacher/accounts/page.tsx`, `components/account-students-manager.tsx`]

- Students tab gets a **scope**: `?scope=favorites|all`, resolved by `resolveStudentListScope(params,
  favoriteCount)` — favorites while the developer has any, unless he picked «все»; a search ignores the scope
  (searches all). Counts gain `favorites`. Toolbar: a scope group (legend `students.directory.studentsScope`,
  options «★ {scope.favorites} · N» and `scope.all`; `noneActive` while searching; picking it clears `q`); the
  role group also clears `scope`; trigger label «★ Избранные» on favorites without a query; empty states
  `students.scope.favoritesEmptyTitle` / `favoritesEmptyHint` on favorites.
- Student row: a favorite star; the whole row opens the **student card** `/developer/students/{id}` (no longer
  the actions); the details line is the shared formatter of `93-sync-teacher-students`
  («занятие сегодня в 17:00 · ДЗ до 7 дек. · не решено: 2 · занималась вчера»; nearest **open** homework;
  gendered «занимался / занималась», else «активность: …»).
- Filter `hw=has` now means «an **open** homework with a deadline ≥ now» (`resolveStudentFiltersWhere` →
  `loadOpenHomeworkDue`).
- Search: transliteration both ways (`lib/translit.ts`), owned by `93-sync-teacher-students`.
- Create form: `CharCounter` on the name; focus returns to the first field after the credentials dialog; a
  student created by the developer becomes **his favorite** (`CreatedAccount` comment changes).
- The student card for D: back → «Аккаунты» (`students.detail.backToAll`), password reset in «⋯», D may cancel
  any homework and set manual number marks (owned by `93-sync-teacher-students`).

### C5 Content [CODE 2b73931, 89e6e26]

- `TopicDeleteButton` on the list, the topic page and the edit page always loads the impact and sends
  `acknowledgedNumbersWithWork`. **Mobile already does this** (`src/screens/content/shared/delete-topic-dialog.tsx`
  reads `getTopicImpact` at every entry point, handles `409 deleteChanged`) — only the R8 leaf goes.
- Mock audit rows of C3 «bank» (`topic.create` incl. import, `topic.update`, `topic.file_delete`,
  `topic.import`, `topic.delete` with `targetLabel`).

---

## 3. Added

### 3.1 Types

#### 3.1.1 `src/api/types/stats.ts` — replaced wholesale

```ts
/** week = the Moscow calendar week from Monday; 30d = the last 30 days. */
export type StatsPeriod = "week" | "30d";
export const STATS_PERIODS = ["week", "30d"] as const;
export type TeacherSort = "lessons" | "homework" | "checked" | "calls" | "students" | "active";
export const TEACHER_SORTS = ["lessons", "homework", "checked", "calls", "students", "active"] as const;

export type PlatformStatisticsQuery = { period?: StatsPeriod; sort?: TeacherSort };

/** Half-open [from, to). */
export type StatsRange = { from: IsoDateTime; to: IsoDateTime };
export type StatsTrend = { current: number; previous: number; delta: number; direction: "up" | "down" | "same" };
/** Input of `lessonDisplayTitle`. */
export type StatsLiveLesson = { id: string; title: string; autoTitle: boolean; subject: string | null; startsAt: IsoDateTime | null };

export type TeacherStatsRow = {
  id: string; name: string;
  lessonsHeld: number; homeworkIssued: number; homeworkChecked: number; calls: number; students: number;
  lastActiveAt: IsoDateTime | null;
};

export type RiskReason =
  | { kind: "overdue"; count: number; oldestDeadline: IsoDateTime }
  | { kind: "notSolved"; red: number; marked: number }
  | { kind: "inactive"; since: IsoDateTime | null }
  | { kind: "neverStarted"; createdAt: IsoDateTime };
export type RiskLevel = "danger" | "warn";
export type RiskRow = { id: string; name: string; reasons: RiskReason[]; urgency: number; level: RiskLevel };
export type RiskNewcomer = { id: string; name: string; createdAt: IsoDateTime };
export type RiskList = { rows: RiskRow[]; total: number; gone: number; newcomers: RiskNewcomer[]; newcomersTotal: number };

export type AiUsageKind = "homeworkChecks" | "lessonChecks" | "lessonPlans" | "homeworkPlans" | "homeworkEdits" | "portraits" | "other";
export type AiUsageSummary = {
  entries: { kind: AiUsageKind; runs: number; failed: number; costRub: number }[];
  totalRuns: number;
  totalCostRub: number;
};

/** `GET /developer/statistics?period=&sort=`. Rows are already sorted by `sort`. */
export type PlatformStatisticsResponse = {
  period: StatsPeriod;
  sort: TeacherSort;
  ranges: { current: StatsRange; previous: StatsRange };
  pulse: {
    students: number;
    active: StatsTrend;
    active30: number;
    homeworkSent: StatsTrend;
    homeworkChecked: StatsTrend;
    homeworkIssued: StatsTrend;
    lessonsHeld: StatsTrend;
    lessonsHeldOpen: number;
    lessonsLive: number;
    liveLessons: StatsLiveLesson[];
  };
  teachers: { rows: TeacherStatsRow[]; lessonsWithoutTeacher: number; liveLeaderIds: string[] };
  risk: RiskList;
  footer: { ai: AiUsageSummary; bank: { total: number; withCondition: number; withAnswer: number } };
};
```

Deleted from this file: `StatsStudent`, `StatsTopic`, `TeacherTopicsOverview`, `DeveloperStatistics`,
`LessonActivity`, `BankLevels`, `StatisticsProgressResponse`, `StatisticsPlatformResponse`,
`DrilldownResponse`, `TeacherLessonEntry`, `TeacherStatsEntry`, `StatisticsTeachersResponse`.
`liveLeaderIds` is an array on the wire (the site's `Set`). [DECISION, here] DTO dates are ISO; the
domain port keeps the site's `Date` signatures and the screen converts (`new Date(iso)`).

#### 3.1.2 `src/api/types/developer.ts`

```ts
export const PANEL_ACTIONS = [
  "test-ai", "run-retention", "reset-ai-budget", "unfreeze-checks", "flush-caches",
  "check-availability", "test-telegram",            // ★ site order (after flush)
] as const;

export const JOURNAL_SECTIONS = ["homework", "lessons", "progress", "students", "accounts", "bank", "ai", "panel", "errors"] as const;
export type JournalSection = (typeof JOURNAL_SECTIONS)[number];

export type JournalQuery = {
  q?: string;
  /** ★ OR of sections; wire `section=a,b`; [] / absent = all. */
  section?: JournalSection[];
  /** Legacy (`?category=` of old links); still applied. */
  category?: AuditCategory;
  actor?: string; action?: string; outcome?: "failed"; days?: number; show?: number;
};

// JournalFeed.filters  ✎  + sections: JournalSection[]   (category stays: legacy)
// JournalEntry.summary ✎  the rendered summary only — no fallback to targetLabel (client: journalSubline)

/** ✎ + "panel". */
export type DeveloperPanelPage = "panel" | "journal" | "statistics";
```

`AiBudgetKey`, `DeveloperPanelStats`, `DeveloperPanelData`, `PanelActionResult`, `BroadcastRequest` are unchanged.
The section of an entry is **not** a DTO field: the client derives it with `journalSectionOf` [DECISION, here
— the site also derives it on render].

#### 3.1.3 ★ `src/api/types/server-monitor.ts` (new, re-exported from `src/api/types/index.ts`)

```ts
export type ServerMetricKey = "cpu" | "memory" | "swap" | "disk" | "rss" | "db" | "eventLoop";
export const SERVER_METRIC_ORDER = ["cpu", "memory", "disk", "db", "rss", "eventLoop", "swap"] as const; // UI order
export type AvailabilityStatus = "UP" | "DEGRADED" | "DOWN" | "UNKNOWN";
export type TelegramRoute = "direct" | "relay";

export type ServerHealthValues = {
  cpuCount: number; load1: number; load5: number;
  memTotalMb: number; memAvailableMb: number; swapTotalMb: number; swapUsedMb: number;
  diskTotalGb: number; diskUsedPct: number;
  processRssMb: number; heapUsedMb: number; eventLoopP99Ms: number; dbLatencyMs: number | null;
  processUptimeSec: number; systemUptimeSec: number;
};

/** One slot of the availability strip: the worst check in it; status null = no check. */
export type AvailabilitySlotDto = { status: AvailabilityStatus | null; okCount: number; totalCount: number };

/**
 * A chart window. Every series has `buckets` values (max per bucket, null = no sample — a gap, not zero);
 * bucket i covers [from + i·step, from + (i+1)·step), step = (to − from) / length. Day: 96 buckets (15 min),
 * 144 slots (10 min); week: 84 / 84 (2 h).
 */
export type ServerMonitorPeriodDto = {
  from: IsoDateTime; to: IsoDateTime;
  series: Record<ServerMetricKey, (number | null)[]>;
  availability: AvailabilitySlotDto[];
};

export type ServerIncidentDto = {
  kind: "unreachable" | "degraded" | "gap" | "restart" | "reboot";
  from: IsoDateTime; to: IsoDateTime | null;              // null = ongoing
  okCount?: number; totalCount?: number; ruOk?: number; ruTotal?: number; abroadOk?: number; abroadTotal?: number;
};

/** `GET /developer/server-monitor`. */
export type ServerMonitorView = {
  now: IsoDateTime;
  latest: (ServerHealthValues & { at: IsoDateTime; hostname: string }) | null;
  periods: { day: ServerMonitorPeriodDto; week: ServerMonitorPeriodDto };
  /** Newest first, ≤ 30, last 7 days. */
  incidents: ServerIncidentDto[];
  availability: {
    enabled: boolean;
    latest: {
      at: IsoDateTime; status: AvailabilityStatus;
      okCount: number; totalCount: number; ruOk: number; ruTotal: number; abroadOk: number; abroadTotal: number;
      avgMs: number | null; error: string | null; reportUrl: string | null;
      failures: { node: string; country: string; error: string }[];
    } | null;
  };
  telegram: {
    configured: boolean;
    routes: TelegramRoute[];
    lastSuccess: { at: IsoDateTime; route: TelegramRoute } | null;
    lastFailure: { at: IsoDateTime; error: string } | null;
  };
};
```

[DECISION, here] Series are value arrays (no per-point instants) — ≈ 1 900 numbers per answer instead of
objects; the site's `SeriesPoint.at` is recomputed from the index.

#### 3.1.4 `src/api/types/developer-accounts.ts`

```ts
export type AccountListQuery = {
  role?: AccountListRole;
  /** ★ Students only; default = favorites while the viewer has any (`resolveStudentListScope`); ignored with q. */
  scope?: StudentListScope;
  q?: string; activity?: "active" | "inactive"; hw?: "has" | "none"; lessons?: "has" | "none";
  sort?: "name" | "new"; show?: number;
};

export type AccountStudentRow = {
  id: string; name: string; email: string;
  favorite: boolean;                       // ★ starred by the developer
  homeworkDueAt: IsoDateTime | null;       // ✎ nearest OPEN homework with deadline ≥ now (nearestOpenHomeworkDue)
  nextLessonAt: IsoDateTime | null;        // ★ nearest LESSON (not finished) in (now, now + 14 d)
  redCount: number;                        // ★ current RED statuses («не решено: N»)
  lastActiveAt: IsoDateTime | null;
};

type AccountListPageBase = {
  query: string; filters: AccountListFilters;
  /** ★ the resolved scope (students tab; "all" on teachers). */
  scope: StudentListScope;
  counts: { students: number; teachers: number; favorites: number };   // ✎ + favorites
  found: number; show: number; nextShow: number | null;
};

/** ✎ A STUDENT created by the developer lands in his favorites; a TEACHER is nobody's favorite. */
export type CreatedAccount = { id: string; name: string; email: string; role: "STUDENT" | "TEACHER" };
```

`StudentListScope` is imported from `./teacher-students`. Field names `nextLessonAt` / `redCount` must equal
the teacher row's (`TeacherStudentRow`) as `93-sync-teacher-students` defines them.

#### 3.1.5 Navigation types (`src/navigation/routes.ts`, `src/api/types/shared.ts` NavTarget)

```ts
"stats.main":        { period?: "30d"; sort?: TeacherSort };                 // ✎ was { view?; studentId? }
"developer.journal": { outcome?: "failed"; days?: number; section?: string; actor?: string }; // ✎ + section ("a,b") + actor
"developer.accounts": { activity?: "inactive" } | undefined;                // ✎ was undefined (risk «gone» link)
NavTarget: { screen: "stats.main"; period?: "30d"; sort?: TeacherSort }
         | { screen: "developer.journal"; outcome?: "failed"; days?: number; section?: string; actor?: string }
```

`StatsViewParam`, `statsViewParam` are deleted; new parsers `statsPeriodParam` (only `"30d"` kept, default
week has no param, like the site) and `teacherSortParam` (unknown → undefined = lessons), `journalSectionParam`
(through `parseJournalSections`, re-joined; empty → undefined).

### 3.2 ApiClient deltas (relative to `src/api/client.ts`; base `/api/mobile/v1`)

```ts
// 8. stats — 1 method (was 4)
export interface StatisticsApi {
  /**
   * ★ `GET /developer/statistics?period=week|30d&sort=lessons|homework|checked|calls|students|active` · D ·
   * unknown values fall back to week / lessons (parseStatsPeriod / parseTeacherSort) · Errors: —
   */
  getPlatformStatistics(query?: PlatformStatisticsQuery): Promise<PlatformStatisticsResponse>;
}
// ✗ getStatisticsProgress(studentId?) · ✗ getStatisticsDrilldown(topicId, studentId) · ✗ getStatisticsTeachers() · ✗ getStatisticsPlatform()

// 10. developer — 7 methods (was 6)
export interface DeveloperApi {
  getPanel(): Promise<DeveloperPanelData>;                                   // unchanged
  /** ★ `GET /developer/server-monitor` · D · Errors: — */
  getServerMonitor(): Promise<ServerMonitorView>;
  saveSettings(values: Partial<SiteSettings>): Promise<SaveSettingsResult>;  // ✎ journal row text = diff (C2)
  /** ✎ `PanelAction` + "check-availability" | "test-telegram"; `ok:false` stays a 200 */
  runAction(action: PanelAction): Promise<PanelActionResult>;
  broadcast(input: BroadcastRequest): Promise<BroadcastResult>;              // ✎ journal text/target (C2)
  /** ✎ `GET /developer/journal?q=&section=a,b&category=&actor=&action=&outcome=failed&days=&show=` */
  getJournal(query: JournalQuery): Promise<JournalFeed>;
  /** ✎ export honours `section` */
  exportJournal(query: JournalQuery, format: JournalExportFormat): Promise<DownloadedFile>;
}

// 5. accounts — signatures unchanged; shapes ✎ (3.1.4)
listAccounts(query?: AccountListQuery): Promise<AccountListPage>;            // ✎ ?scope=, counts.favorites, row facts
createAccount(input: AccountCreateInput): Promise<{ account: CreatedAccount }>; // ✎ STUDENT → developer's favorite
```

`API_METHOD_TABLE`: `stats: { getPlatformStatistics: true }`, `developer: { …, getServerMonitor: true }`.
This area's count delta: −4 + 1 + 1 = **−2** (the composite total is set by the reconciler).
Cross-member (owned elsewhere, listed for completeness): `teacherStudents.setStudentFavorite` T | D;
`teacherStudents.getStudentCard` and the card tabs' methods T | D; `calls.getParentCallsOverview` honours
`scope` for D.

**Error codes** — no new codes in this area. Unchanged: `429 rateLimited` (export, create account),
`409 exists`, `404 teacherNotFound`, `500 saveFailed`, `403 developerRightsRequired` (a TEACHER calling
`stats.*` / `developer.*` / `accounts.*`). Panel action failures are data (`ok:false` + localised message from
`audit.templates.developer.*`), not errors. ✗ `400 paramsRequired` and `500 loadFailed` of the drill-down
(dict `apiContent.statistics.*` removed).

### 3.3 Mock rules

#### 3.3.1 `src/mock/members/stats.ts` — rewritten

- `getPlatformStatistics(query)`: `ctx.guard` D only; `period = parseStatsPeriod(query?.period)`, `sort =
  parseTeacherSort(query?.sort)`; `now = new Date(ctx.now())`; `ranges = statsRanges(period, now)`; compute
  exactly the rules of C1 from the store (`progressEvents`, `homeworkChecks`, `homeworkPhotos`,
  `submissions`, `participants`, `lessons`, `coTeachers`, `homeworks`, `homeworkNumbers`, `statuses`,
  `favorites`, `parentCalls`, `auditLogs`, `sessions`, `numbers`) through the domain port
  (`summarizeHeldLessons`, `buildTeacherRows`, `sortTeacherRows`, `buildRiskList`, `trendOf`,
  `summarizeAiUsage`). AI rows: `category === "AI" && !action.startsWith(AI_NON_RUN_ACTION_PREFIX) &&
  createdAt ≥ current.from`. Teachers = users with role TEACHER (D is not a row; lessons led only by D count
  in `lessonsWithoutTeacher`). Latency: the default read latency.
- Delete `TEACHER_STATS_WEEKS`, `TEACHER_STATS_RECENT_LESSONS`, drill-down, timeline and ranking code.
  `buildProgressTimelineEntries` use moves to wherever the streak needs it (it already lives in `rules/queries`).

#### 3.3.2 `src/mock/members/developer.ts`

- `runAction("test-telegram")`: reads `store.monitor.telegram` (§3.4). `configured: false` → `panelResult(false,
  {key: "developer.telegram_not_configured"})`, no row. Else after `MOCK_TELEGRAM_MS = 900` [DECISION, here]:
  the mock control `telegramOutcome` (`"direct"` default | `"relay"` | `"fail"`) decides — success writes
  `lastSuccess {at: now, route}` and `auditReturn(dev, "developer.telegram_test", true, {key:
  "developer.telegram_test_<route>"}, {meta: {route}})`; fail writes `lastFailure {at, error: "timeout"}` and
  the failed row `developer.telegram_test_failed {reason: "timeout"}`.
- `runAction("check-availability")`: `availability.enabled === false` → `developer.availability_disabled`; a
  check in flight (a pending `ctx.jobs` job of kind `availabilityCheck`) → `developer.availability_busy`.
  Else the promise resolves after `MOCK_AVAILABILITY_CHECK_MS = 2400` [DECISION, here — the site takes ~30 s;
  the mock shortens it on the mock clock]: build node outcomes from the control `availabilityOutcome`
  (`"up"` default: 20/20 · RU 10/10 · abroad 10/10; `"degraded"`: 15/20 with RU 4/10; `"down"`: 6/20;
  `"unknown"`: 3 nodes), classify with `summarizeOutcomes` + `classifyAvailability`, append to
  `store.monitor.checks` (`manual: true`), write the row per C2 (`reportUrl: null` [MOBILE]). The panel
  invalidates `["developer","getServerMonitor"]` and `["developer","getPanel"]` after any action.
- `getServerMonitor()`: built by `src/mock/rules/server-monitor.ts` (§3.3.3); D only.
- `saveSettings`: before applying, `before = current settings`; journal row text per C2 with
  `diffSiteSettings(before, after)` / `formatSettingChanges`; response unchanged.
- `broadcast`: text `developer.broadcast_sent_titled {count, title}`; with `studentIds`, `targetLabel =
  auditNamesLabel(names)`.
- `getJournal` / `exportJournal`: accept `section` (array) and keep `category`; filter with
  `journalSectionWhere` predicates (OR) AND people AND the rest; `summary` = rendered text only (no
  `targetLabel` fallback).

#### 3.3.3 ★ `src/mock/rules/server-monitor.ts` [MOBILE] — how the monitor is simulated

No timers. Everything is a pure function of the mock clock plus a few stored facts, so a read at any moment
(and after an app restart) gives a consistent picture:

- **Samples** every `HEALTH_SAMPLE_INTERVAL_MS` (5 min) on the grid `floor(t / 5 min)`, for the last 7 days:
  values from a seeded deterministic noise (`hash(slotIndex)`), e.g. cpuCount 2, load5 0.2–0.9 with a daily
  bump at 18:00–20:00 Moscow (lessons), memory 55–70 % of 4096 MB, swap 0 of 0 MB (so the swap tile is hidden,
  like a server without swap), disk 41 % of 40 GB slowly rising, rss 280–340 MB, db 2–9 ms, eventLoop 8–25 ms,
  uptimes derived from the last scripted restart / reboot.
- **Scripted incidents** relative to `now` (stored once at seed as absolute instants in `store.monitor.script`):
  a **gap** of 40 min ≈ 2 days ago (no samples), a **restart** ≈ 26 h ago (process uptime resets), an
  **unreachable** window of 20 min ≈ 4 days ago and a **degraded** window of 30 min ≈ 1 day ago in the checks.
- **Availability checks** every 10 min (same seeded approach): UP 20/20 except inside the scripted windows;
  plus the manual results of `store.monitor.checks` (they override the slot they fall into).
  `latest` = the newest check (manual or synthetic) with `avgMs` 180–420, `failures` for non-UP checks.
- Assembly = the site's `buildPeriod` / `cpuPercent` / `memoryPercent` (ported into this rule, they are
  server-side) over `bucketSeries` (max) and `bucketAvailability`, and `buildServerIncidents(samples,
  checks)` newest first, sliced to 30 within the week. `latest.hostname = "shbz-mock"` [MOBILE].
- **Telegram**: `store.monitor.telegram` `{configured: true, routes: ["direct","relay"], lastSuccess: {at:
  seed − 3 h, route: "direct"}, lastFailure: null}`; actions update it.
- `availability.enabled` and `telegram.configured` are mock controls (Demo data screen, §3.3.5), so the
  «Выключен» / «Не настроен» states can be shown.

#### 3.3.4 `src/mock/members/developer-accounts.ts`

- `listAccounts`: `scope` via `resolveStudentListScope({scope: query.scope, query: q}, favoriteCount)` where
  favorites = `store.favorites.by("teacherId", developer.id)` (the table is keyed by the viewer; a developer
  row is allowed [MOBILE store note]); counts `{students, teachers, favorites}`; row facts through the shared
  mock helper of `93-sync-teacher-students` (`studentRowFacts(ids, now)` → `homeworkDueAt` open-only,
  `nextLessonAt`, `redCount`, `lastActiveAt`) and `favorite`. Search: name / login with `ё → е`, keyboard
  layouts and transliteration (shared `student-list` search helper). Filter `hw` = open homework due ≥ now.
- `createAccount` STUDENT: also inserts `favorites` row `{teacherId: developer.id, studentId}`; audit unchanged.
- `resetTeacherPassword`: audit row gains `targetLabel = teacher.name`.
- Cascade on student / teacher deletion already removes favorites by both keys (`store/cascade.ts`).

#### 3.3.5 Audit writes in other members (shared need — each member's owner adds the row)

`ctx.audit.write` gains an optional `merge?: { windowMs: number; mergeParams?: (prev, next) => AuditTextParams }`
(the site's `writeOrMergeAuditLog`) and a throttle helper `ctx.audit.throttled(key, cooldownMs, write)` built on
`takeAuditSlot` (state in memory, reset with the store). Rows to add, by member:

| Action (text key) | Member / rule | Notes |
|---|---|---|
| `homework.assign` (`homework.assigned`, `homework.assigned_from_plan`) | `rules/homework-issue.ts` | from plan when issued via `planner.issueHomeworkPlan` |
| `homework.cancel` (`homework.cancelled`) | `members/teacher-students.ts` cancel | D allowed on any homework |
| `homework.ai_edit_request` / `homework.ai_edit` | teacher-students AI edit + its job | failed reason via `planErrors` |
| `lesson.create` (`lesson.created`) | `members/planner.ts` createLesson | |
| `open_lesson.signup` / `signup_cancel` / `join_request` / `join_withdraw` | `members/student-study.ts` signups | |
| `open_lesson.join_decide` (`join_approved` / `join_declined`) | planner.decideJoinRequest | |
| `lesson.attendance` | planner.setAttendance | `merge` window **2 min** (`ATTENDANCE_MERGE_WINDOW_MS`), same actor + action + target (participant); `targetLabel` = lesson title, meta `{lessonId, studentId, attendance}` |
| `auth.login_blocked` (`auth.login.blocked`) | `members/shell.ts` login on `429` | |
| `profile.password_change` (`profile.password_changed` / `_rejected`) | shell.changePassword | |
| `student_profile.update` (`student_profile.updated`) | teacher-students «Об ученике» save | `merge` window **10 min** (`AI_PROFILE_MERGE_WINDOW_MS`) + `mergeAiProfileParams`; never the note text |
| `parent_call.record` (`parent_call.reached` / `parent_call.no_answer`) | `members/calls.ts` | **no comment** in text or meta |
| `ai.refused` / `ai.plan_failed` | `rules/jobs.ts` / plan budget refusal | category AI; throttled 10 min per kind+reason; `meta.suppressed` |
| `topic.create` / `topic.update` / `topic.file_delete` / `topic.import` / `topic.delete` | `members/content.ts` (this area) | per C3 |
| `server.error` | `MockApiClient` method wrapper: a thrown non-`ApiError` | throttled 5 min per member.method; sanitized (no params) [DECISION, here] |
| `system.retention`, `system.digest` | fixtures only | the mock has no daily timers [DECISION, here] |

### 3.4 Fixtures (`FIXTURES_REVISION` bump — one bump for the whole sync; the reconciler sets the number, ≥ 7)

- `store.monitor` [MOBILE, new persisted slice]: `{ script: {gapAt, restartAt, unreachableAt, degradedAt},
  checks: [], telegram: {…}, controls: {availabilityEnabled: true, telegramConfigured: true,
  availabilityOutcome: "up", telegramOutcome: "direct"} }` — absolute instants derived from the seed clock.
- **Statistics data** (both periods must be non-empty, numbers must not contradict each other):
  - current week: 4 held LESSON lessons with participants (one co-led by two teachers, one open lesson), one
    **live** lesson at seed time, one lesson led by nobody (`teacherId = null`) held last week; 1 open lesson
    without participants (not held);
  - homework: issued in both periods; photos on some (sent), DONE checks and teacher-source progress events on
    others (checked), one assignment checked without photos (checked > sent, as the QA note explains);
  - a second teacher with no activity in the period (idle chip), parent calls by the first teacher;
  - risk: one student with 2 overdue homeworks (danger), one with ≥ 3 RED in 14 days (danger if also
    inactive, else warn — `level` per `buildRiskList`), one inactive 20 days (warn), one account 30 days old
    that never started (neverStarted), one inactive 75 days (**gone**, counted not listed), one created 3 days
    ago without activity (**newcomer**);
  - AI rows over the last 30 days with `costRub` (homework checks, a lesson plan with its shortlist, a portrait,
    one failed), plus `ai.refused` and `ai.plan_failed` rows (must not count as runs);
  - bank: numbers with and without conditions / answers (already in `content` fixtures).
- **Developer favorites**: 2 students starred by `dev@example.com` (so the accounts tab opens on «★
  Избранные»; one of them is the risk «overdue» student).
- **Journal rows** for every section (at least one each): `homework.assign`, `lesson.attendance`,
  `progress.status`, `parent_call.record`, `auth.login_blocked`, `topic.update`, `ai.refused`,
  `developer.settings_saved` with a `settings_changed` diff, `developer.availability_check`,
  `system.retention`, `server.error` (failed) — and one legacy row without `meta.i18n`.
- Delete fixture bits only the old statistics used (`coverage.ts` lines referring to
  `planner.statistics.unattributed` and the drill-down coverage).

### 3.5 Screens and navigation

| ScreenId | Roles | Route | Placement | Change |
|---|---|---|---|---|
| `developer.panel` | D | `/developer/panel ?tab` | dock «дев-панель», section root, segment 1 | ✎ status tab gets «Сервер»; no chips; 2 actions; broadcast confirm |
| `developer.journal` | D | `/developer/panel/journal ?outcome ?days ?section ?actor` | `tabSegment` of dev-panel, segment 2 | ✎ section filter (multiple), chips, subline |
| `stats.main` | D | `/developer/panel/statistics ?period ?sort` | `tabSegment` of dev-panel, segment 3 | ✎ rebuilt (C1) |
| `developer.accounts` | D | `/developer/accounts ?activity` | dock «аккаунты», section root | ✎ scope, star, row → card |
| `teacher.student.about` / `.review` / `.assign` / `.lessons` | T · **D** | `/teacher/students/{id}…` · **`/developer/students/{id}…`** | stack above the tab (D: above «аккаунты») | ✎ roles (owned by teacher-students) |
| `content.*` | T · D | unchanged | unchanged | ✎ mock audit only |

Deep links: `/developer/statistics` (legacy) → `stats.main` with **no** params; `/developer/panel/statistics?view=…`
→ `stats.main` (view ignored); `/developer/panel/journal?section=homework,ai&actor=<id>&days=30` →
`developer.journal` with those params; `/developer/accounts?activity=inactive` → accounts with the filter set;
`/developer/students/{id}` → `teacher.student.about` (D). `src/navigation/targets.ts` parses the same.

#### 3.5.1 Layout — `stats.main` (phone)

Per `docs/design/glass-over-paper.md` (glass only on header buttons, the segmented thumb, sheets and the dock;
cards and rows stay paper):

- Header: `<ShellAppBar titleNode={<SectionTitleSwitch active="stats.main" />} aside={<Segmented
  options={[week, 30d]} … />} />` — labels `periods.{p}.label`, `accessibilityLabel` `periodAria`
  [DECISION, here: a two-option `Segmented` instead of the site's menu; it is the page's one segmented row].
  Changing it navigates `stats.main {period}` (the URL is the state, like the site).
- One muted caption line `periods.{p}.range` [DECISION, here: kept — it is the only place that says what
  the figures compare]; `teachers.hint` / `risk.hint` / `risk.newcomersHint` go into `<Hint>`.
- **Пульс**: `SectionCaption pulse.title`, a 2×2 grid of four `Card`s: figure (34/24) + label (two words of the
  site label) + trend row (arrow icon `arrow-up|arrow-down|arrow-right` + `±n`, colours per D7). The card is
  pressed as a whole → `BottomSheet` with the site's note (`pulse.*.note`, `of`, `month`), the newcomers link
  and, for lessons, the live lessons as `ListRow`s → `planner.lessonBoard` [DECISION, here: the site's
  «Что считается» toggle becomes the sheet]. The full trend sentence is the card's `accessibilityLabel`.
- **Учителя**: `SectionCaption teachers.title` with a sort control on the right — an icon button
  (`sliders-horizontal`) opening a sheet of the six sort options (`teachers.columns.*`) [DECISION, here];
  a `ListCard` of `ListRow title=name`, caption = `teachers.liveNow` (green Chip) or `teachers.idle` (yellow
  Chip) or nothing, right = the figure of the current sort (for `active`: `relativeDay` / `teachers.never`).
  Row → sheet with the six figures (`teachers.columns.*` as labels) and a `TextButton teachers.journalLink` →
  `developer.journal {actor: id, days: period === "30d" ? 30 : undefined}`. Under the card one muted line
  `withoutTeacherForms` when > 0; `teachers.empty` as `EmptyState`.
- **Ученики в риске**: `SectionCaption "risk.title · total"`; `ListCard` of rows: a 4-pt left bar in
  `theme.status.red|yellow` by `level`, title = name, caption = the **first** reason
  (`describeRiskReason(reasons[0])`, `subtitleTone` red for overdue / notSolved, else default), right = `+N`
  when more reasons [DECISION, here: one caption per row; all reasons in the `accessibilityLabel` and on the
  card the row opens]; row → `teacher.student.about {studentId}`. `risk.shownOf`, `goneForms` as muted lines;
  `goneLink` a `TextButton` → `developer.accounts {activity: "inactive"}`; `risk.empty` as `EmptyState`.
  **Новички** below: `SectionCaption newcomersTitle · total`, `ListCard` rows (name, caption
  `describeNewcomer`), `newcomersMoreForms` muted line.
- **ИИ и банк**: `SectionCaption more.title`; one `Card` with two `StatBox`es (runs + cost; bank numbers)
  and two muted lines (`aiFailedForms` / `aiPerStudent` or `aiNone`; `bank` sentence) and a `TextButton
  more.aiJournal` → `developer.journal {section: "ai", days?}`; `aiJournalRows` in `<Hint>`.
- Tablet: `<Screen scroll={!theme.tablet} maxWidth="full"><Panels>` — left panel Пульс + Учителя, right panel
  Ученики в риске + Новички + ИИ и банк.
- Loading `LoadingState`, failure `LoadFailure` with retry; refetch on focus; the query key
  `["stats","getPlatformStatistics",{period,sort}]`.

#### 3.5.2 Layout — panel «Статус» → «Сервер» (`developer.panel`)

- First block of the status tab: `SectionCaption status.server.title` with, on the right, the muted
  `sampledAt {time, host}` (device zone, `formatInZone`). A `Segmented` «Сутки | Неделя» (`periodDay`,
  `periodWeek`, aria `periodAria`) **inside the card** [DECISION, here: the panel's tabs already are the
  page's segmented row in the header; this switch only changes the charts, so it lives in the card, not under
  the header].
- `ListCard` «Доступность снаружи» + «Telegram» — two rows: title, caption = the one fact
  (`availabilityNodes` or `availabilityAt`; `telegramLastOk` / `telegramLastFail`), right = a `Chip` only for
  attention (DEGRADED yellow, DOWN red, Telegram failing red), else the muted status word
  (`statuses.*`, `telegramStates.*`). Row → sheet with the rest (`availabilityAvg`, `availabilityError`,
  `failedNodes` first 5, `availabilityReport` hidden in the mock because `reportUrl` is null,
  `telegramSince`, hints `availabilityOffHint` / `availabilityNoneHint` in `<Hint>`).
- Metric tiles in `SERVER_METRIC_ORDER` (swap only when `swapTotalMb > 0`), a 2-column grid of soft panels
  inside the card: label (`metrics.*.label`), value (`metrics.*.value`; db null → `dbNoAnswer`), a sparkline
  (`react-native-svg`, already installed; 36 high, accent stroke, gaps for null, `sparkAria {label, min,
  max}`, `sparkEmpty`); the hint (`metrics.*.hint`, uptime through `durations.*`) is the tile's
  `accessibilityHint` and is shown in the tile's sheet on tap [DECISION, here: no tooltip on touch — the
  sheet lists min / max / last value and `sparkTip` of the last bucket]. `noSamples` → `EmptyState`.
- Availability strip (only when `enabled`): one row of 144 / 84 slots (2-pt bars, `theme.status`
  green / yellow / red, muted for null), `stripTitle` caption, `stripAria`; no hover tips — tap opens the
  slot list sheet [DECISION, here].
- «Инциденты за неделю» (`incidents.title`): `ListCard` rows, title `incidents.kinds.*`, caption `range` /
  `since + ongoing` / `at`, right = duration; `worst` and `hints.*` in the row's sheet; `incidents.none` as one
  muted line.
- Tablet: the server card spans the left panel; budgets and figures stay in the right panel.
- Query `["developer","getServerMonitor"]`, refetch on focus and after every action; no polling (the site
  does not poll either).

#### 3.5.3 Layout — actions, broadcast, journal, accounts

- Actions tab: two more `ListRow`s in `PANEL_ACTION_ROWS` (icons `activity`, `send`); the row shows the
  spinner while running (availability: up to 2.4 s on the mock), then the tick or the red Chip with the
  message, as the other actions. No confirm dialog for the two new actions (the site has none).
- Broadcast tab: after a successful send the mode stays; «Всем» → `Dialog` (`confirmAllTitle {n}`,
  `confirmAllText`, `confirmAll`, cancel `dict.common.cancel`); «Выбранным» sends without a confirm (site).
- Journal: the filters sheet of `ListToolbar` gets the section group with `multiple: true` (checkbox-like
  marks); chips show each picked section; the row tag is the section label; the row subline is
  `journalSubline`; the detail sheet adds `fields.section`.
- Accounts: `ListToolbar` gains the scope group (`clears: ["q"]`, `noneActive` while searching) and the role
  group `clears: ["scope"]`; student rows reuse the teacher students row pattern: title = name, caption = the
  details line, right = the star (overlay `IconButton star`, 44 pt, `accessibilityLabel` per favorite state);
  row press → `teacher.student.about {studentId}`. The old actions sheet of a student row (login copy, reset
  password, delete) moves to the student card's «⋯» sheet **for D** [DECISION, here: the site keeps delete as
  a row button; mobile rows carry no buttons — reset password is in «⋯» on the site already, delete and «copy
  login» join it for D only]. Teacher rows unchanged (sheet with reset password / delete).

### 3.6 Pure helpers to port (1:1, header `// Ported 1:1 from the site (lib/…) — only the imports differ.`)

| Site lib | Mobile file | Exports |
|---|---|---|
| `lib/platform-statistics.ts` | ★ `src/domain/platform-statistics.ts` | `StatsPeriod`, `STATS_PERIODS`, `parseStatsPeriod(value: unknown): StatsPeriod`, `TimeRange`, `StatsRanges`, `statsRanges(period, now: Date): StatsRanges`, `inRange(value: Date \| null \| undefined, range): boolean`, `Trend`, `trendOf(current, previous): Trend`, `StatsLessonInput`, `lessonMoment`, `isHeldLesson(lesson, range, now: number)`, `isLiveLesson(lesson, now)`, `statsJournalHref(period, {actor?, section?}): string`, `lessonLeaderIds`, `HeldLessonsSummary`, `summarizeHeldLessons(lessons, ranges, teacherIds: ReadonlySet<string>, now: number)`, `TeacherSort`, `TEACHER_SORTS`, `parseTeacherSort(value: unknown): TeacherSort`, `TeacherStatsRow`, `buildTeacherRows({teachers, lessonsHeld, homeworkIssued, homeworkChecked, calls, studentPairs, activity})`, `isIdleTeacher(row)`, `sortTeacherRows(rows, sort)`, `RISK_INACTIVE_DAYS`, `RISK_GONE_DAYS`, `RISK_OVERDUE_WINDOW_DAYS`, `RISK_RED_WINDOW_DAYS`, `RISK_RED_MIN`, `RISK_LIST_LIMIT`, `RiskStudentInput`, `RiskReason`, `RiskLevel`, `RiskRow`, `RiskNewcomer`, `RiskList`, `isIdleNewcomer`, `riskReasons`, `riskUrgency`, `buildRiskList(students, now: Date, limit = 15)`, `describeTrend(trend, period, texts)`, `describeRiskReason(reason, {now, locale, timeZone, texts})`, `describeNewcomer(newcomer, {…})`, `collapseFinalDot`. [MOBILE] `statsRanges` uses `mondayOf` (Moscow) and `mskAddDays(…, −7)` for both previous bounds; `statsJournalHref` is kept for parity, screens navigate with `{screen:"developer.journal", section, actor, days}` built by a sibling `statsJournalTarget` (same rule) |
| `lib/server-health.ts` (pure part) | ★ `src/domain/server-health.ts` | `ServerHealthValues` (re-export of the API type), `TimedHealthSample`, `TimedAvailabilityCheck`, `HEALTH_SAMPLE_INTERVAL_MS`, `HEALTH_GAP_MS`, `SERVER_MONITOR_RETENTION_MS`, `ServerIncident`, `availabilityIncidents(checks)`, `healthSampleIncidents(samples)`, `buildServerIncidents(samples, checks)`, `SeriesPoint`, `bucketSeries(points, from, to, buckets, mode = "max")`, `AvailabilitySlot`, `bucketAvailability(checks, from, to, slots)`. Not ported: `parseMeminfo`, `HEALTH_THRESHOLDS`, `healthProblems` (server / Telegram only) |
| `lib/availability-check.ts` (pure part) | ★ `src/domain/availability-check.ts` | `AvailabilityStatusValue`, `NodeOutcome`, `AvailabilitySummary`, `MIN_NODES_FOR_VERDICT` (5), `UP_RATIO` (0.85), `DOWN_RATIO` (0.5), `summarizeOutcomes(outcomes)`, `classifyAvailability(summary)` (used by the mock). Not ported: `nextIncidentState`, `BAD_CHECKS_TO_ALERT`, `formatAvailabilityAlert`, `parseCheckHost*`, `pickCheckNodes` |
| `lib/site-settings-diff.ts` | ★ `src/domain/site-settings-diff.ts` | `SettingChange`, `diffSiteSettings(before, after)`, `formatSettingChanges(changes)` |
| `lib/audit-target.ts` | ★ `src/domain/audit-target.ts` | `AUDIT_TARGET_NAMES_MAX`, `auditNamesLabel(names, max?)`, `journalSubline({progressTarget, targetLabel, summary})` |
| `lib/audit-throttle.ts` | ★ `src/domain/audit-throttle.ts` | `AuditThrottle`, `AuditThrottleDecision`, `createAuditThrottle()`, `takeAuditSlot(state, key, now, cooldownMs)` |
| `lib/list-toolbar-values.ts` | ★ `src/components/list-toolbar/values.ts` (pure, next to `logic.ts`) | `splitMultiValue`, `toggleMultiValue(current, value, order)`, `isMultiOptionActive(current, value)` |
| `lib/journal-query.ts` | ✎ `src/domain/journal-query.ts` | + `JOURNAL_SECTIONS`, `JournalSection`, `parseJournalSections(raw)`, `journalSectionOf({action, category})`, `journalSectionWhere(section): JournalRowPredicate` [MOBILE predicate form]; `JournalSearchParams` + `section`; `JournalFilters` + `sections`; `journalWhere` ANDs sections; `journalQueryString` writes `section` joined by «,» |
| `lib/audit-text.ts` | ✎ `src/domain/audit-text.ts` (re-port) | + `profileChangesText`, `mergeAiProfileParams`, `studentNounInGender`; `renderAuditText` special cases (`homework.ai_edit_failed`, `ai.plan_failed`, `ai.refused`, `lesson.attendance`, `topic.file_deleted`, `student_profile.updated`). Needs `guessNameGender` (`src/domain/person-name.ts`, ported by teacher-students) and `attendanceLabelFor` |
| `lib/developer-stats.ts` | ✎ `src/domain/developer-stats.ts` | R2 removals; + `AI_NON_RUN_ACTION_PREFIX`; `AiUsageRow`, `AiUsageEntry`; `countLiveLessons(lessons: readonly LiveLessonInput[], now)` |
| `lib/developer-panel-tabs.ts` | ✎ `src/domain/developer-panel-tabs.ts` | `DeveloperPanelPage` + `"panel"`; `DEVELOPER_PANEL_PAGES` starts with `{key:"panel", href:"/developer/panel"}`; `developerPanelPages(labels)` |
| `lib/progress-timeline.ts` | ✎ `src/domain/progress-timeline.ts` | R3 removals; `TimelineEntry` + `yellowCount?: number`; + `statusMarkedAt(row)` (owned jointly with the student area for `yellowCount`) |
| `lib/student-row-details.ts`, `lib/translit.ts`, `lib/person-name.ts`, `lib/student-list.ts` (`resolveStudentListScope`) | owned by `93-sync-teacher-students` | used by accounts rows, search and the audit gender |

Screen-side logic [MOBILE, pure, tested]: `src/screens/stats/logic.ts` (rewritten: DTO → domain adapters,
`pulseCards`, `trendView(trend) → {icon, tone, text}`, `teacherFigure(row, sort)`, `riskRowView`,
`statsJournalTarget(period, {actor?, section?})`); `src/screens/developer/panel/server-monitor-logic.ts`
(`telegramState(view) → off|ok|failing|unknown` — failing when `lastFailure` is newer than `lastSuccess`;
`availabilityTone(status)`; `visibleMetrics(latest)`; `metricValueText(key, latest, texts)`;
`sparkRange(values)`; `formatUptime(sec, durations)`; `incidentLine(incident, texts, zone)`).

---

## 4. Not ported (infra / web-only)

- Telegram alerts, relay fallback, the bot commands of af41b25 (`lib/telegram-*`, `tests/telegram-*`) — server.
- Health sampler (`instrumentation`, `parseMeminfo`, `HEALTH_THRESHOLDS`, `healthProblems`) — server.
- check-host client (`parseCheckHost*`, `pickCheckNodes`, alert state machine) — server.
- `recordServerError` / `onRequestError` / sanitizer — server (the mock writes a simplified `server.error`).
- Evening digest job (`system.digest`) and the daily retention timer — server (fixture rows only).
- Prisma singleton, `%00` request guard, cert env, staging, security headers (8449c47, d5ea7a2, f07588f).
- `DeveloperPanelHeader` / `TitleWithDot` markup, `.shbz-h1-switch` CSS — web (mobile has `SectionTitleSwitch`).
- Hover tooltips of sparklines and the strip — web (tap sheets instead, §3.5.2).
- Export route plumbing — the mobile `exportJournal` already downloads; only `section` is added.

---

## 5. Checklist — mobile files

API
- [ ] `src/api/types/stats.ts` — replace (3.1.1).
- [ ] `src/api/types/developer.ts` — `PANEL_ACTIONS` +2, `JOURNAL_SECTIONS`, `JournalSection`,
      `JournalQuery.section`, `JournalFeed.filters.sections`, summary doc, `DeveloperPanelPage` + "panel".
- [ ] ★ `src/api/types/server-monitor.ts` + export from `src/api/types/index.ts`.
- [ ] `src/api/types/developer-accounts.ts` — scope, counts.favorites, row facts, `CreatedAccount` doc.
- [ ] `src/api/types/primitives.ts` — ✗ `TIMELINE_PERIODS`, `TimelinePeriod`.
- [ ] `src/api/types/shared.ts` — NavTarget `stats.main`, `developer.journal`.
- [ ] `src/api/client.ts` — `StatisticsApi`, `DeveloperApi.getServerMonitor`, `API_METHOD_TABLE`, docs.

Domain
- [ ] ★ `src/domain/platform-statistics.ts`, `server-health.ts`, `availability-check.ts`,
      `site-settings-diff.ts`, `audit-target.ts`, `audit-throttle.ts`; ★ `src/components/list-toolbar/values.ts`.
- [ ] ✎ `src/domain/journal-query.ts`, `audit-text.ts`, `developer-stats.ts`, `developer-panel-tabs.ts`,
      `progress-timeline.ts`; `src/domain/index.ts` exports.

Mock
- [ ] `src/mock/members/stats.ts` (rewrite), `developer.ts`, `developer-accounts.ts`, `content.ts` (audit rows).
- [ ] ★ `src/mock/rules/server-monitor.ts`; `src/mock/rules/audit.ts` (`merge`, `throttled`);
      `src/mock/store/schema.ts` + `store.ts` (`monitor` slice, persisted); `src/mock/controls.ts`
      (availability / Telegram controls); `src/mock/rules/jobs.ts` (`availabilityCheck` job kind).
- [ ] Fixtures: `src/mock/fixtures/{lessons,homeworks,progress,people,journal,calls,coverage}.ts`,
      ★ `src/mock/fixtures/monitor.ts`; `FIXTURES_REVISION` bump in `src/mock/fixtures/index.ts`.

Navigation
- [ ] `src/navigation/routes.ts` — `stats.main` / `developer.journal` / `developer.accounts` params, parsers,
      deep links, the route table comment; `src/navigation/targets.ts` — statistics without params, journal
      `section` / `actor`, accounts `activity`, `/developer/students/{id}…`.
- [ ] `src/navigation/registry.ts` — `teacher.student.*` roles T | D and the developer paths (owned by
      teacher-students; this area depends on it).
- [ ] `src/app/(developer)/developer/students/[studentId]/…` route files (thin, render the teacher screens).

Screens — developer / stats / content
- [ ] `src/screens/stats/StatsMainScreen.tsx` — rebuilt (3.5.1); ✗ `charts/**`, `parts/**`, `views/**`;
      ★ `src/screens/stats/parts/{pulse-card,pulse-sheet,teacher-row,teacher-sheet,risk-row,newcomers-card,
      footer-card,sort-sheet}.tsx`; `logic.ts` rewritten.
- [ ] `src/screens/developer/DeveloperPanelScreen.tsx` — no chips; status tab gets the server block.
- [ ] ★ `src/screens/developer/panel/{server-monitor-card,metric-tile,sparkline,availability-strip,
      incident-list,monitor-detail-sheet}.tsx`, `server-monitor-logic.ts`; ✗ `status-chips.tsx`.
- [ ] `src/screens/developer/panel/logic.ts` — ✗ chips; `PANEL_ACTION_ROWS` +2.
- [ ] `src/screens/developer/panel/actions-tab.tsx` — invalidate the monitor too.
- [ ] `src/screens/developer/panel/broadcast-tab.tsx` — keep the mode; site confirm texts for «Всем».
- [ ] `src/screens/developer/panel/journal-logic.ts`, `DeveloperJournalScreen.tsx`,
      `journal-entry-card.tsx`, `journal-detail-body.tsx` — sections, chips, subline, field «Раздел».
- [ ] `src/screens/developer/DeveloperAccountsScreen.tsx`, `accounts/accounts-logic.ts`,
      `accounts/student-row.tsx`, `accounts/student-detail-sheet.tsx` (moves to the card's «⋯» for D),
      `accounts/create-account-*` (char counter, focus return).
- [ ] `src/screens/content/shared/delete-topic-dialog.tsx` — drop `topics.deleteTopic.after`.
- [ ] `src/components/list-toolbar/{logic.ts,list-toolbar.tsx}` — `multiple`, `noneActive`, `clears`
      (shared component; coordinate).

i18n (mobile-only strings)
- [ ] `src/i18n/mobile/stats.ts` — ✗ `short`, `chart`, `picker`, `ranking`, `bank`, `gaps`; ★ `pulse.openAria`
      («{label}: подробнее» / «{label}: details»), `teachers.sortAria`, `risk.moreReasons` («+{n}»),
      `strip.slotsTitle`.
- [ ] `src/i18n/mobile/developer.ts` — ✗ `broadcast.confirmTitle/confirmBody/confirmSend`; ★
      `server.detailTitle`, `server.min`, `server.max`, `server.last` (sheet labels, ru + en).
- [ ] `src/i18n/mobile/accounts.ts` — ✗ `row.studentActions` hint (row now opens the card) → ★
      `row.openCard`, `row.favoriteOn` / `row.favoriteOff` if the teacher area does not already provide them.
- [ ] `src/i18n/mobile/content.ts` — none.
- [ ] `docs/design/glass-over-paper.md` §8 — drop «the header period switch of statistics» and the
      statistics mockup cards line (the site now has a period switch and a pulse); owner-doc change goes
      through the reconciler.

**Dict keys removed on the site that break the mobile compile** (after `npm run sync:i18n`):
`planner.devPanel.{title, chipBudget, chipQueue, chipStale, chipStorage}`; all old `planner.statistics.*`
leaves (views, viewsAria, aiCost*, bank*, lessons*, attendance*, segments, drilldownTitle, unattributed, …);
all `planner.teacherStats.*`; all `planner.drilldown.*`; `students.timeline.*`, `students.timelineChart.*`,
`students.timelineFilter.*`; `students.row.lastActive` (string → object `{female, male, unknown}`);
`topics.deleteTopic.after`; `apiContent.statistics.{paramsRequired, loadFailed}`; `planner.calls.daysAgo`.
Mobile users: `src/screens/stats/**`, `src/domain/progress-timeline.ts` (`TimelineCopy`),
`src/mock/members/stats.ts`, `src/mock/fixtures/coverage.ts`, `src/screens/developer/panel/logic.ts`
(`chip*`), `src/screens/content/shared/delete-topic-dialog.tsx`, `src/screens/teacher/home/overview-model.ts`
and `src/domain/student-row-details.ts` (`row.lastActive` — teacher-students), calls screens
(`planner.calls.daysAgo` — calls area).

Dict keys added and used here: `planner.statistics.{periodAria, periods.*, trend.*, pulse.*, teachers.*,
risk.*, more.*}`; `planner.devPanel.{pages.panel, status.server.*, actions.checkAvailability(Hint),
actions.testTelegram(Hint), broadcast.confirmAll, confirmAllText, confirmAllTitle}`;
`planner.journal.{categoryChip, fields.section, filters.section, sections.*, actions.<23 new>}`;
`audit.templates.<new keys of C3>`, `audit.aiKinds.*`, `audit.aiRefusals.*`, `audit.fileKinds.*`,
`audit.profileChanges.*`; `students.directory.studentsScope`, `students.row.{lastActive.*, lessonOn,
lessonToday, lessonTomorrow, notSolved}`.

---

## 6. Tests (pure, `tests/*.test.ts`, no RN imports)

Port from the site (rename to the mobile convention, keep the cases):
- `tests/platform-statistics.test.ts` → **`tests/domain-platform-statistics.test.ts`** (ranges incl. Monday
  morning and DST-free Moscow, trend, held / live lessons incl. co-led and no-participant, teacher rows /
  sort / idle, risk reasons, urgency, gone, newcomers, describe* texts incl. «нояб.» without a double dot).
- `tests/server-health.test.ts` → `tests/domain-server-health.test.ts` (only the ported functions: incidents,
  gaps, restart / reboot tolerance, bucketSeries max + gaps, bucketAvailability severity).
- `tests/availability-check.test.ts` → `tests/domain-availability-check.test.ts` (summarize + classify only).
- `tests/journal-events.test.ts` → `tests/domain-journal-events.test.ts` (throttle, sections parse / of /
  where, settings diff + format, profile changes text, multi-value toggle, gender noun; skip the server-error
  sanitizer).
- `tests/audit-target.test.ts` → `tests/domain-audit-target.test.ts`.
- `tests/developer-stats.test.ts` → update `tests/domain-developer-stats.test.ts` (drop removed functions; add
  the `ai.` exclusion in usage built by the mock helper).
- `tests/progress-timeline.test.ts` → trim `tests/domain-progress-timeline.test.ts` (keep entries +
  `statusMarkedAt`; drop chart / view / geometry cases).
- `tests/record-text.test.ts` (new audit special cases) → extend `tests/domain-journal.test.ts`.
- `tests/journal-export.test.ts` (+1 case: section in the export query) → extend the existing journal export test.
- Owned by teacher-students, consumed here: `student-row-details`, `student-list`, `translit`,
  `person-name`, `teacher-students-favorites`.

Mobile tests to change / add:
- ✗ `tests/stats-logic.test.ts`, `tests/stats-route-params.test.ts` → rewrite for the new `logic.ts`
  (`trendView`, `teacherFigure`, `riskRowView`, `statsJournalTarget`) and the `period` / `sort` params
  (round trip, legacy `view` / `studentId` ignored).
- `tests/mock-stats.test.ts` — rewrite: fixtures give non-empty both periods; `active ≤ students`;
  `homeworkSent ≤ homeworkIssued` is **not** asserted (site QA: sent counts older assignments too); risk
  contains the overdue student first; gone not listed; newcomer listed; `ai.*` rows not in runs; a TEACHER
  gets `403 developerRightsRequired`.
- `tests/mock-developer.test.ts` — the two actions (disabled / busy / up / degraded / unknown;
  telegram not configured / direct / relay / fail) and their journal rows; settings diff row; broadcast
  titled text + names label; journal `section` filter (OR, AND with q), legacy `category`; summary without
  target fallback; `getServerMonitor` shape (96 / 144 / 84 / 84 lengths, incidents newest first ≤ 30, scripted
  gap / restart present).
- `tests/developer-panel-logic.test.ts` — drop chip cases; `PANEL_ACTION_ROWS` order.
- `tests/developer-panel-journal.test.ts` — section group (multiple), category chip, `toJournalQuery` with
  sections, deep-link params `section` / `actor`.
- ★ `tests/developer-server-monitor-logic.test.ts` — `telegramState`, `visibleMetrics` (swap hidden at 0),
  `metricValueText` (db null), `formatUptime`, `incidentLine` (ongoing / range / at).
- `tests/mock-accounts.test.ts` — scope resolution (favorites while any; search ignores scope; `all`
  explicit), counts.favorites, row facts (open homework only, next lesson ≤ 14 d, red count), created
  student is the developer's favorite.
- `tests/accounts-logic.test.ts` — scope group / clears / noneActive, trigger label.
- `tests/mock-content.test.ts` — topic audit rows (update meta, file delete kind, import counts,
  delete `targetLabel`).
- `tests/contract-drift.test.ts` — method table counts follow the new `API_METHODS`.

---

## 7. Added by the completeness pass

Items found by walking every site commit `dbab757..af41b25` against the six 93 files. Same markers.

### 7.1 System actor «Автозавершение занятия» **[CODE]** `lib/progress-write.ts`, `lib/i18n/dictionaries/records.ts` `audit.actors.lessonAutoFinish` (`91b9ce3`)

- The site's `progress.status` journal row of source `lesson_end` is written with the Russian snapshot
  actor name «Автозавершение занятия» (was «Автозавершение урока»), and `dict.audit.actors.lessonAutoFinish`
  changed the same way (en unchanged). `auditActorNameFor` (`src/domain/audit-text.ts`) translates a system
  actor by matching the stored name against the **ru** labels of `dict.audit.actors`.
- **[MOBILE]** `src/mock/rules/progress.ts:126` still writes the literal `"Автозавершение урока"`: after the
  resync it no longer matches any ru label, so the journal shows the Russian literal in en. Change the literal
  to «Автозавершение занятия» (better: read `getDictionary("ru").audit.actors.lessonAutoFinish`, which is the
  site's value), and fix the comment in `src/mock/fixtures/journal.ts:25`. Fixture rows are built through the
  rule, so the `FIXTURES_REVISION` bump of the sync covers persisted stores.
- [CODE] the site does not rewrite old rows: a row stored with «Автозавершение урока» stays untranslated in
  en on the site too; the mock has none after the bump.
- Tests: `tests/domain-record-text.test.ts:22` expectation «→ Решил» becomes «→ Решено» (wording of
  `dict.progress.statuses`, see `93-sync-shell.md` §7.3); `tests/mock-developer.test.ts` (extend) — a
  `lesson_end` progress row renders its actor as "Lesson auto-finish" in en (the `actors` en value).
