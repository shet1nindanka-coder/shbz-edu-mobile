# 95 — Sync with the site: developer (site changes 2026-12-21 … 2026-12-23)

> CORRECTION (96 R8): `defaultSiteSettings()` keeps the site's `lessonCallsMode: "off"`; `"all"` is only seeded by `buildFixtures` (§3.4).
>
> CORRECTION (96 R9): the control `videoServer` is agreed; `callNextJoin` has no `"server"` value (§3.3.2).
>
> CORRECTION (96 R18): `findBrokenFormulas` stays in `src/components/math/latex-formulas.ts`; the mock gets it through `MockApiClientOptions.findBrokenFormulas` as `ctx.brokenFormulas` (§3.7, §3.8).
>
> CORRECTION (96 R33): `stats.students` has `root: "/developer/panel"` + `segment: "/developer/panel/statistics"` and is opened from `stats.main` with `nav.push` (§3.6).
>
> CORRECTION (96 R46): the regular expressions of `normalizePersonName` compile with the repo's `hermesc` (§3.8).

Addendum on top of `94-sync-contract.md` and `93-sync-developer.md`. The site («ШБЗ Школа», read-only clone at
`/home/user/web_shetya`) moved from **af41b25** (21.12.2026, the baseline the app is synced to) to **437cbe8**
(23.12.2026), 192 commits. This file covers the **DEVELOPER role**: statistics (rebuilt once more: teacher hours
with an Excel export, progress by topic), the panel (settings, actions, broadcast, server monitor), the journal,
accounts, and content (topics, numbers, import). Every delta is stated against the **current mobile code**
(`src/api/client.ts` — 11 members, 125 methods; `src/api/types/**`; `src/domain/**`; `src/mock/**`,
`FIXTURES_REVISION` 7; `src/screens/{developer,stats,content}`).

Markers: **[CODE]** — read from the site code (path, commit); **[DECISION]** — a choice: «owner DD.MM» = the site
owner's decision with the date the site's `CLAUDE.md` gives, «here» = made in this file for the phone, the site
being silent; **[MOBILE]** — exists only in the app / the mock. ★ new · ✎ changed · ✗ removed. This file wins over
`93-sync-developer` and over 94 R23 / R24 for everything it names; the reconciled contract of this sync wins over
this file.

Site commits read (area): 92828b9 · fe9975c · 1442c35 · 5fecaac (21.12, statistics v3) · bb4c0a7 (report queries,
infra) · 0e2d18b (monitor: longest freeze) · 875fb96 (check queue) · 29c89d5 (photo retention question) · 2a43538
(broadcast recipients) · 6b51c2e (settings during a DB outage) · 0f4c57d (own model for solution checks) · c18df66
(video calls: settings, tile) · a05dccf (broken formulas) · 6299ab2 · 6b45c46 (panel and topics, small things) ·
fbf6659 (deleted topic) · 2f11427 · b86205a (student deletion keeps the hours) · a2f04f3 · ebba25d («⋯») · 95d8a4b ·
16446ad (passwords, CSV formulas, personal AI shares) · 1ea9830 (a lesson led by the developer).

Dependencies on sibling `95-sync-*` files (they own the definition, this file uses it): the **lesson-call** area —
`src/domain/lesson-call.ts` (`LessonCallsMode`, `LESSON_CALLS_MODES`, `parseIdList`, `lessonCallsEnabled`) and the
state of running calls in the mock; **student** — the AI-check rules (personal daily shares, «без проверки ИИ»,
`reference-answer-leak`); **teacher-students** — the student card and its «⋯», the deletion of a student (facts,
mock rule, `Lesson.goneAttendance`), `namesakeIds`, `studentSearchMatcher`; **shell** — `password-policy`, `text.ts`
(`normalizePersonName`), `profile.name_change`, `ActionSheet` / `MoreButton`, the rendering of a broken formula and
`findBrokenFormulas`, the refresh rules of realtime events.

---

## 0. Decisions

- **D1 [DECISION, owner 21.12]** Statistics, third version («прежняя снова не нравится»). Order by importance:
  «Часы занятий» (with an Excel download), «Прогресс учеников» (by topic), «Работа учителей», one line of AI and
  the bank. **Gone and not to be brought back:** the pulse of the platform, the separate list «Ученики в риске» with
  the newcomers, charts, rankings, the «topic × student» table.
- **D2 [DECISION, owner 21.12]** A lesson is **credited** when its scheduled time has passed (or the teacher
  finished it earlier) and at least one student is PRESENT or LATE. Nobody came → not credited. Duration = the
  schedule's `durationMinutes`. Several leaders → **each gets the full hours**, the platform total counts the
  lesson once. Group = an open lesson or several students.
- **D3 [DECISION, owner 21.12]** The whole list of students is **never** shown. Default: the most urgent of
  «Требуют внимания»; the rest by the name search or through a topic.
- **D4 [DECISION, owner 21.12]** As little text as possible: what the period is compared with is said **once** under
  the title; a figure says only «+3 · было 9»; definitions sit in a folded «Как считаем». New explanations go there
  and nowhere else.
- **D5 [DECISION, owner 21.12]** One period for the page: this / last week, this (default) / last month, own dates
  (≤ 366 days, the future is cut off). A running period is compared with the same stretch before it (1–21 December
  with 1–21 November).
- **D6 [DECISION, owner 22.12]** Solution checks (homework and classwork) run on their **own model and effort**:
  `gpt-6.2-sol`, medium. Lesson and homework selection, homework edits and portraits stay on `aiModel`.
- **D7 [DECISION, owner 21–22.12]** Video calls are switched in the panel's settings: off / picked teachers / all,
  off by default. The rule itself belongs to the lesson-call area.
- **D8 [DECISION, owner 22–23.12]** Rare actions live under «⋯», deletion last; there is no red delete button in a
  row anywhere on the platform. In this area the app already works this way except on two screens (§2 C10) and in the
  sheet of a topic's file (§7 item 1); outside it, the tablet panel of «Занятия» has one (`95-sync-lessons.md` §2.1 item 5).
- **D9 [DECISION, here]** The statistics page is split into two reads on the wire: the page itself and the list of
  students. The site renders both in one request; on a phone the list is its own screen with a search that must not
  recompute the hours on every keystroke.
- **D10 [DECISION, here]** The Excel file is built for real by the mock from the same domain code the site uses. The
  mock has no DEFLATE, so the ZIP entries are **stored** (method 0), which the format allows.

---

## 1. Removed

| # | What | Site fact | Mobile consequence |
|---|---|---|---|
| R1 | Periods `week \| 30d` | [CODE 92828b9] `lib/stats-period.ts` replaces `STATS_PERIODS` / `parseStatsPeriod` / `statsRanges(period, now)`; `?period=30d` falls back to the month | ✗ `StatsPeriod`, `STATS_PERIODS`; ✗ the same exports of `src/domain/platform-statistics.ts`; ✗ the header `Segmented` of `stats.main` |
| R2 | «Пульс платформы» | [CODE 1442c35] | ✗ `PlatformStatisticsResponse.pulse`, `StatsLiveLesson`; ✗ `parts/pulse-card.tsx`, `parts/pulse-sheet.tsx`; ✗ `pulseCards`, `PULSE_KEYS`, `PulseKey`, `PulseCardView` in `logic.ts`; ✗ `m.stats.pulse` |
| R3 | «Ученики в риске» and «Новички» as blocks | [CODE 1442c35] `buildRiskList`, `RiskRow`, `RiskLevel`, `RiskList`, `RiskNewcomer`, `RISK_LIST_LIMIT`, `describeNewcomer` deleted; the **reasons** stay (`riskReasons`) as chips of the progress rows | ✗ `PlatformStatisticsResponse.risk`, types `RiskLevel` / `RiskRow` / `RiskNewcomer` / `RiskList`; ✗ `parts/risk-row.tsx`, `parts/newcomers-card.tsx`; ✗ `riskRowView`, `riskFootnotes`, `riskHint`, `newcomerFromDto`; ✗ the «gone» link into `developer.accounts` (the `activity=inactive` param itself stays) |
| R4 | Lesson counts in the teachers' table; «ведёт занятие сейчас» | [CODE] `lessonsHeld`, `liveLeaderIds`, `lessonsWithoutTeacher`, `summarizeHeldLessons`, `isHeldLesson`, `StatsLessonInput` deleted — hours have their own block | ✗ the same names; ✗ `TeacherSort` value `"lessons"` |
| R5 | `more.title`, «≈ N ₽ на ученика», the note about journal rows | [CODE 1442c35] | ✗ the section title of `FooterCard`, `FooterView.aiJournalNote` |
| R6 | `developer.ai_ping_both` as a result of the AI test | [CODE 0f4c57d] replaced by `developer.ai_ping_all` / `ai_ping_check_failed`; the template stays for old journal rows | the mock writes the new keys |
| R7 | «Удалить» next to «Сохранить» in the condition / answer editors | [CODE a2f04f3] moved under «⋯» | ✗ the trash `IconButton` of `browse/latex-editor-block.tsx`; ✗ the visible «Удалить тему» of `ContentTopicEditScreen` (C10) |

**Dictionary keys that break the compile.** Measured by running `sync:i18n` and `tsc` on a scratch copy of the app;
only this area's files are listed:

| Key | Users in the app | Becomes |
|---|---|---|
| `planner.statistics.periods["30d"]`, `periods.*.{range, comparison, same}` | `src/domain/platform-statistics.ts`, `src/screens/stats/{StatsMainScreen.tsx, logic.ts}` | `periods.{week, prev-week, month, prev-month, custom}.{label, span}`, `range`, `trend.same` |
| `planner.statistics.pulse.*` | `StatsMainScreen.tsx`, `logic.ts`, `tests/stats-logic.test.ts` | — |
| `planner.statistics.teachers.*` | `StatsMainScreen.tsx`, `parts/{sort-sheet, teacher-row, teacher-sheet}.tsx`, `tests/stats-logic.test.ts` | `planner.statistics.work.*` |
| `planner.statistics.risk.{title, hint, shownOf, goneForms, goneLink, empty, newcomersTitle, newcomersHint, newcomersMoreForms}` | `StatsMainScreen.tsx`, `logic.ts`, `parts/newcomers-card.tsx` | — (`risk.reasons` stays) |
| `planner.statistics.more.{title, aiPerStudent, aiJournalRows}` | `logic.ts`, `parts/footer-card.tsx` | — |
| `planner.devPanel.settings` now contains an **object** (`callsModes`) | `src/screens/developer/panel/settings-form.ts` (`SettingsText`), `settings-tab.tsx` (10 errors) | `SettingsText` = only the keys whose value is a string |
| `topics.list.activeMeta` | `src/screens/content/browse/topic-row.tsx` | `topics.list.studentsForms` (plural forms) |
| `students.list.{deleteBefore, deleteAfter}` | `src/screens/teacher/students/delete-student-dialog.tsx` | `students.studentsManager.{deleteBefore, deleteLogin, deleteAfter, deleteHomeworks, deletePhotos, deleteUpcoming, deleteHeld}` |

Changed placeholders that compile but print wrong: `planner.statistics.trend.{up, down}` lost `{comparison}`;
`planner.statistics.more.bank` lost `{withCondition}` and `{withAnswer}`.

---

## 2. Changed

### C1 Statistics — the page [CODE `app/(dashboard)/teacher/panel/statistics/page.tsx`, 92828b9 · fe9975c · 1442c35]

URL `/developer/panel/statistics?period=prev-month&sort=checked` (`period` default `month`, `sort` default
`homework`; `period=custom&from=2026-12-01&to=2026-12-10`). Top to bottom:

1. **Header**: «Дев-панель · Журнал · **Статистика**» and a menu with the calendar icon and the period's label
   (`periods.{preset}.label`, aria `periodAria`). Under it one line `range` = «1–21 дек. · сравнение с 1–21 нояб.».
   The days are those that **define the bounds** (Moscow), not the reader's; the year is written only when one of the
   two ends is outside the current year. For `custom` a row with two date pickers and «Показать» follows.
2. **«Часы занятий»** — C2. 3. **«Прогресс учеников»** — C3. 4. **«Работа учителей»** — C4.
5. **AI and the bank**, two lines: `more.ai {span, runs, cost}` + `, more.aiFailedForms` when there are failures, or
   `more.aiNone {span}`, or `more.aiExpired {days}` when the period starts earlier than the journal is kept (saying
   «не вызывался» would be untrue); link `more.aiJournal` → the journal, section `ai`, days `journalDaysFor(ranges,
   now)`; `more.bank {numbers, conditionPercent, answerPercent}`.

`footer.ai` now covers `[current.from, current.to)` (it used to run to «now»; a closed period needs its end).

### C2 «Часы занятий» [CODE `lib/teacher-hours.ts`, `lib/teacher-hours-data.ts`, `components/stats-hours-section.tsx`]

- Lessons read: kind LESSON with `startsAt` in `[min(previous.from, current.from), current.to)`, or `startsAt =
  null` and `finishedAt` there. `attendance` = the participants' marks **plus `Lesson.goneAttendance`** (students
  deleted later, C9).
- «Past» = `deriveScheduledLessonStatus(lesson, now) === "FINISHED"`; the lesson belongs to the range by
  `lessonMoment` (`startsAt ?? finishedAt`). Credit: no marks → `empty` («никто не записался»); any PRESENT / LATE →
  `credited`; else any UNKNOWN → `unmarked`; else `absent`.
- Three figures — всего / групповые / индивидуальные — each with the number of lessons and the trend against the
  previous range in the same format («+2 ч 30 мин · было 6 ч»). Time is exact, hours and minutes (`formatDuration`):
  decimals would not add up.
- Rows: leaders with credited lessons, more minutes first, then by name (ru). A lesson led by a **developer** is his
  own row with the mark `hours.developer`. Teachers without credited lessons — one line `hours.idle {names}`.
  Credited lessons without a leader — `withoutLeaderForms` (they are inside «Всего»). `liveForms` only while the
  period runs and something is live. Empty table — `hours.empty`.
- «Не засчитано» — a yellow panel with up to three lines (`absentForms`, `unmarkedForms`, `emptyForms`, each with the
  hours) and `notCreditedHint`: a wrong mark is fixed with the attendance chip on the lesson board.
- Folded «Как считаем» = `hours.rules`.
- **«Скачать Excel»** — `GET …/statistics/hours` with the same period: §3.5.

### C3 «Прогресс учеников» [CODE `lib/topic-progress.ts`, `lib/topic-progress-data.ts`, `components/stats-progress-section.tsx`]

- Three figures: «Занимались» N of M (`active`, the rule of 93 C1 unchanged), «Начали новую тему», «Поднялись на
  уровень», each with its trend.
- **Topic facts** per (student, topic): green / yellow / red = current marks; `level` = the highest level among the
  numbers solved now (GREEN or YELLOW), the **third digit** of a six-digit code and only 1–3; `firstAt` / `lastAt` =
  the earliest / latest of the marks' `statusChangedAt ?? updatedAt` and the progress events with `decision ≠
  "no_status"`.
- **Level at a moment** `at` (for «Поднялись»): a number whose status has not changed since `at` counts as it is
  now; one changed later counts with the `previousStatus` of its **first** event at or after `at`. A rise = a level
  ≥ 1 before and a higher one after; the first solved number of a topic is a start, not a rise.
- **Table «Темы»** — a row per topic somebody worked on, in the bank's order: `worked`, `current` (it is the
  student's latest topic, worked on within 30 days), `mastered` (level 3), `stuck` (red ≥ 3 and red ≥ green + yellow,
  only students active within 60 days).
- **Students under it** — three modes, in this precedence: a search (`?q=`, by name, without case and «ё», freshest
  first); a topic (`?topic=`: now on it → stuck → by level → freshest); else «Требуют внимания» — 8 rows, «Все (N)»
  = `?filter=attention`. Portions of 20 (`?show=`, ≤ 1000).
- **«Требует внимания»** = any reason of `riskReasons` (thresholds unchanged: overdue homework of 30 days; ≥ 3 red
  and at least half of the marks in 14 days; no activity for 14 days; never started for 14 days), except a lone
  «inactive for more than 60 days». Order — `riskUrgency`: overdue 300+, not solved 200+, inactive / never started
  100+; several reasons add up.
- **A student's row**: name (→ student card), short reason chips (`riskChipLabel`: overdue / not solved red, the
  rest yellow; the full sentence `describeRiskReason` is a tooltip), and the path: topic chips in the order of the
  first work, with the level as dots ●●○, a frame on the current one, «трудно» on a stuck one. Pressing the path
  opens the table «По темам»: when, solved, with mistakes, not solved, level, the traffic bar.
- A topic whose numbers are not six-digit codes has no level: with solved numbers it shows **no dots** (empty dots
  would read as «nothing solved»).
- Folded «Как считаем» = `progress.rules {numbers: plural(3, progress.numberForms)}`.

### C4 «Работа учителей» [CODE `components/stats-teacher-work-section.tsx`]

Columns homework · checked · calls · students · active (no lessons); default sort `homework`; ties — by the sum of
homework + checked + calls, then by name. `isIdleTeacher` = that sum is 0 (hours are not looked at). The name →
the journal of that actor for `journalDaysFor` days. Everything else as in 93 C1. «Как считаем» = `work.rules`.

### C5 Panel «Настройки» [CODE `components/developer-panel.tsx`, `lib/site-settings.ts`]

- **25 → 29 keys.** ★ `aiCheckModel` (text ≤ 100, default `gpt-6.2-sol`, blank = `aiModel`) and
  `aiCheckReasoningEffort` (default `medium`) — group **«Проверка решений»** (`settings.checks`) after «Общие»;
  ★ `lessonCallsMode` (`off | selected | all`, default `off`) and `lessonCallTeacherIds` (ids joined with «,»,
  cleaned by `parseIdList`: `[A-Za-z0-9_-]{1,64}`, no repeats, ≤ 200) — group **«Видеозвонки»** (`settings.calls`)
  before «Файлы».
- ✎ `aiCheckConcurrency` 1…**16** (was 8; `MAX_AI_CHECK_CONCURRENCY`).
- The list of teachers is shown only for `selected`, but the picked ones survive a change of the mode. No video
  server on the backend → the line `settings.callsNotConfigured`; no teachers → `settings.callsNoTeachers`.
- **A shorter photo retention asks first** (29c89d5): when `isShorterPhotoRetention(stored, new)` (0 = «не удалять»
  is the longest term) and the request does not carry the confirmed term, nothing is saved and the answer is a
  question `{ photos, days, previousDays }`. The dialog: title `retentionConfirm.shorterTitle {days}`, text =
  `currentForms` or `currentNone` + `shorterTextForms` or `shorterTextNone`, button `shorten` / `shortening`. The
  confirmed term goes back with the same form; if it does not match the submitted one, the question comes again.
- A form without its fields (a broken request) is refused with `developer.settings_failed` instead of resetting
  everything to the defaults.
- Typed but unsaved settings survive a look at another tab — **already so** in the app.

### C6 Panel «Действия» [CODE `actions/developer.ts`]

- **run-retention** asks when there is something to delete: `photos > 0` and no matching confirmed term → the
  question `{ photos, days, previousDays: null }` (`runTitleForms {n: photos}`, `runText {days}`, button `run` /
  `running`), no journal row. With nothing to delete it runs at once. The message counts lesson photos too:
  `photos = submissionPhotos + checkPhotos + lessonPhotos`.
- `photos` of both questions = the number of **files** whose newest use (homework photo, check snapshot, lesson
  submission) is older than the term.
- **test-ai** asks the main model, then in parallel the check model and the shortlist model (blank, repeated and
  equal to the main one are skipped). None left → `developer.ai_ping`. All answer → `developer.ai_ping_all {models:
  "gpt-6.1-sol — 640, gpt-6.2-sol — 520, …"}`. A failure → `ai_ping_check_failed {model, elapsedMs, checkModel,
  reason}` (it wins: checks do not work) or `ai_ping_shortlist_failed`. `meta = { main, others: [...] }`.
- **unfreeze-checks** and the figure «зависшие проверки» no longer touch checks that wait in the queue: a check is
  stuck only when it is older than 15 minutes **and** the process does not hold it (875fb96). The developer's bell
  alert `dev_stale_checks` counts the same way.
- **reset-ai-budget** also clears the personal daily shares of every user (16446ad): scopes
  `api:homework-checks:student-day`, `api:lesson-checks:student-day`, `api:ai-plans:teacher-day`. The hourly
  per-student buckets stay.

### C7 Panel «Рассылка» [CODE 2a43538]

Recipients are found by **name or login**, in any keyboard layout and in transliteration (`studentSearchMatcher`,
the accounts' rules); a login typed in full comes first. The login is shown under the name in the suggestions and
next to a picked student: namesakes differ only by it. Texts `broadcast.{searchPlaceholder, nonePicked}` changed.

### C8 Panel «Статус» → «Сервер» [CODE 0e2d18b, c18df66]

- Metric `eventLoop` = the **longest freeze** of the last 5 minutes (`eventLoopMaxMs`, falling back to
  `eventLoopP99Ms` for old samples), in the tile and in the series; the dictionary renamed it «Заморозки сайта».
- ★ «Видеозвонки»: `null` → «Не настроены» + `videoOffHint`; `ok` → «Работают» + `videoNow {calls, people, ms}`;
  else «Видеосервер не отвечает».

### C9 Accounts and deletion of a student

- **What a deletion does** (2f11427, b86205a; `lib/student-delete.ts`). Started and past lessons stay and the
  student's attendance mark moves to `Lesson.goneAttendance` — the teacher's hours do not change. **Upcoming one-to-one
  lessons** (kind LESSON, not open, not finished, `startsAt > now`, no other participant) are deleted with him; their
  whiteboard and call close, their leaders get the schedule event. Journal: `student.deleted_with_lessons {name,
  count}` when any were deleted, else `student.deleted`; `meta {studentLogin, lessonsDeleted}`.
- **The dialog names it** : «Аккаунт «…», логин …, будет удалён…» and up to four lines — homework, solution photos,
  upcoming one-to-one lessons (will vanish), past lessons (will stay, hours unchanged). Zero lines are not shown.
- **Passwords from a name are refused** (95d8a4b): `validatePasswordStrength(password, owner)` answers `common` for a
  dictionary word with up to four digits («qwerty12», «Parol2026») and for the owner's name, surname or login with up
  to four digits («Smirnova-472»). Applies to the create form and to both resets.
- Names go through `normalizePersonName` (NFKC, invisible characters cut out).
- Row actions under «⋯» (a2f04f3) — **already so**: a teacher's row opens the sheet with its actions, a student's
  actions are in the card's «⋯». The details line of a row is no longer cut (6299ab2) — the app shows its first part
  only, nothing to change.

### C10 Content

- **Broken formulas** (a05dccf). Under a **saved** condition or answer whose LaTeX KaTeX cannot read, the developer
  sees `answerManager.brokenFormulas {n}` and the sources of those formulas; not while the draft differs from the
  saved text (an unfinished formula is always «broken»). The import preview lists every broken formula of the file
  with the number and the field, 30 at most, then `importPanel.brokenMore {n}`. The student sees the formula's source
  instead of the word «ParseError» (rendering — shared, §3.8).
- «Удалить условие» / «Удалить ответ» are items of «⋯» of the number, not buttons of the row (D8). **[MOBILE]** The same
  «⋯» leads to «Редактирование темы» (the site's «← К теме» of a developer), except over that very editor; the header's
  link is «‹ Назад» there and in the editor, because the screen below may be the topic, its editor or the number search.
  A teacher has «← К теме» only when he came from the search or by a link. «Удалить тему» is an
  item of «⋯» on every page of the topic (`components/topic-delete-button.tsx`); in the app the list and the topic page
  already do so, the **editor** still shows a red button (a trash mark on a tablet) → «⋯».
- A topic row speaks «N учеников решали» (`topics.list.studentsForms`) instead of «N активных».
- A deleted topic opens the ordinary «not found» page (fbf6659) — **already so** (`NotFoundScreen` on
  `content.topic`, `content.topicEdit`, `content.number`).
- Import texts say that every file becomes a separate topic. The app's own import into an existing topic (section
  «Импорт» of the editor, 07 §7 Q4) **stays** [MOBILE]: the site's API supports it (`topicId`), its page does not mount
  it.

### C11 Journal

- New actions with labels in `planner.journal.actions`: `lesson.call_failed`, `lesson.call_remove`,
  `lesson.call_allow` (section «Занятия»), `profile.name_change` (section «Аккаунты»). Templates
  `lesson.call_failed.<reason>`, `lesson.call_removed`, `lesson.call_allowed`, `profile.name_changed {from, to}`,
  `student.deleted_with_lessons`. `SECTION_ACTION_PREFIXES` already sorts them; no change in `journal-query.ts`.
- CSV: a formula is defused not only at the start of a cell but also after «,», «;», a tab and a line break inside it
  (16446ad): Excel with another list separator splits the cell there.
- AI rows carry the provider's exact cost when there is one; the estimate stays the fallback. New prices
  `gpt-6.2-sol` 420 / 2100 and `gpt-6.1-terra` 260 / 1300 ₽ per million tokens.

---

## 3. Added

### 3.1 Types

#### 3.1.1 `src/api/types/stats.ts` — replaced wholesale

```ts
export const STATS_PRESETS = ["week", "prev-week", "month", "prev-month", "custom"] as const;
export type StatsPreset = (typeof STATS_PRESETS)[number];
/** The period of the page; `from` / `to` — Moscow days «2026-12-01», inclusive, only with "custom". */
export type StatsPeriodQuery = { period?: StatsPreset; from?: string; to?: string };
/** The normalised period (`parseStatsSelection`). */
export type StatsSelection =
  | { preset: Exclude<StatsPreset, "custom"> }
  | { preset: "custom"; from: string; to: string };

export const TEACHER_SORTS = ["homework", "checked", "calls", "students", "active"] as const;
export type TeacherSort = (typeof TEACHER_SORTS)[number];

export type PlatformStatisticsQuery = StatsPeriodQuery & { sort?: TeacherSort };

/** Half-open [from, to). */
export type StatsRange = { from: IsoDateTime; to: IsoDateTime };
export type StatsTrend = { current: number; previous: number; delta: number; direction: "up" | "down" | "same" };

export type HoursBucket = { minutes: number; lessons: number };
export type HoursTotals = { group: HoursBucket; individual: HoursBucket; all: HoursBucket };
export type TeacherHoursRow = {
  id: string; name: string;
  /** Led by a developer, not a teacher: the row is marked. */
  isDeveloper: boolean;
  group: HoursBucket; individual: HoursBucket; total: HoursBucket;
};
export type TeacherHoursSummary = {
  /** Leaders with credited lessons, more minutes first. */
  rows: TeacherHoursRow[];
  idleTeachers: { id: string; name: string }[];
  /** Every lesson once, however many leaders it has. */
  total: HoursTotals;
  previous: HoursTotals;
  withoutLeader: HoursBucket;
  notCredited: { absent: HoursBucket; unmarked: HoursBucket; empty: HoursBucket };
  /** Running now with students: credited after the end. */
  live: number;
};

export type StatsTopicRow = {
  topicId: string; title: string; order: number;
  worked: number; current: number; mastered: number; stuck: number;
};
export type RiskReason = /* unchanged: overdue | notSolved | inactive | neverStarted, ISO instants */;
export type StatsTopicStep = {
  topicId: string; title: string; numberCount: number;
  green: number; yellow: number; red: number;
  /** 1–3; null — nothing solved, or the numbers carry no level. */
  level: number | null;
  firstAt: IsoDateTime | null; lastAt: IsoDateTime | null;
  trouble: boolean; isCurrent: boolean;
};
/** A student's path through the topics, in the order of the first work. */
export type StatsStudentRow = {
  id: string; name: string; lastActiveAt: IsoDateTime | null;
  /** In the order of importance; [] — no reason. */
  attention: RiskReason[];
  steps: StatsTopicStep[];
};

export type TeacherStatsRow = {
  id: string; name: string;
  homeworkIssued: number; homeworkChecked: number; calls: number; students: number;
  lastActiveAt: IsoDateTime | null;
};

/** `GET /developer/statistics?period=&from=&to=&sort=`. */
export type PlatformStatisticsResponse = {
  now: IsoDateTime;
  selection: StatsSelection;
  sort: TeacherSort;
  ranges: { current: StatsRange; previous: StatsRange; running: boolean };
  hours: TeacherHoursSummary;
  progress: {
    studentsTotal: number;
    active: StatsTrend; startedTopic: StatsTrend; leveledUp: StatsTrend;
    /** Topics somebody worked on, in the bank's order. */
    topics: StatsTopicRow[];
    /** The first `ATTENTION_PREVIEW` (8) of «Требуют внимания» and how many there are. */
    attention: { rows: StatsStudentRow[]; total: number };
  };
  work: { rows: TeacherStatsRow[] };
  footer: {
    ai: AiUsageSummary;                       // unchanged type
    /** Days the journal is kept, when the period starts earlier than that (the AI spend is unknown); else null. */
    aiExpiredDays: number | null;
    bank: { total: number; withCondition: number; withAnswer: number };
  };
};

/** `q` wins over `topic`, `topic` over the attention list; an unknown topic id = the attention list. */
export type StatisticsStudentsQuery = { q?: string; topic?: string; show?: number };
export type StatisticsStudentsPage = {
  mode: "search" | "topic" | "attention";
  query: string;
  /** The topic's row in the topic mode. */
  topic: StatsTopicRow | null;
  rows: StatsStudentRow[];
  total: number; show: number; nextShow: number | null;
};
```

✗ `StatsPeriod`, `STATS_PERIODS`, `StatsLiveLesson`, `RiskLevel`, `RiskRow`, `RiskNewcomer`, `RiskList`.
`now` is needed because a closed period no longer ends at «now» (`statsNow` of `logic.ts` read `ranges.current.to`).
The site also computes `startedInPeriod`, `levelUp`, `start` and three homework trends and shows none of them: they
are not on the wire [DECISION, here].

#### 3.1.2 `src/api/types/entities.ts`

```ts
export interface SiteSettings {
  // …25 keys unchanged, plus
  aiCheckModel: string;                       // ★ blank = aiModel
  aiCheckReasoningEffort: ReasoningEffort;    // ★
  lessonCallsMode: LessonCallsMode;           // ★ "off" | "selected" | "all"
  lessonCallTeacherIds: string;               // ★ ids joined with «,» (as the site stores them)
}
export interface Lesson {
  // …
  /** ★ Attendance marks of students deleted later: the lesson stays credited (declared by teacher-students, read by the hours). */
  goneAttendance: AttendanceStatus[];
}
```

`LessonCallsMode` is declared once by the lesson-call area and imported here.

#### 3.1.3 `src/api/types/developer.ts`

```ts
/** ★ The question before solution photos are deleted; `previousDays` null — the clean-up is started now. */
export type PhotoRetentionQuestion = { photos: number; days: number; previousDays: number | null };

/** ✎ With `retention` nothing has been done (`ok: false`, `message: ""`): ask, then call again with the term. */
export type PanelActionResult = { ok: boolean; message: string; retention?: PhotoRetentionQuestion };
/** ✎ With `retention`, `settings` = the stored values, unchanged. */
export type SaveSettingsResult = PanelActionResult & { settings: SiteSettings };
/** ★ The term the person has just confirmed. */
export type RetentionConfirmation = { confirmedRetentionDays?: number };

export type DeveloperPanelData = {
  stats: DeveloperPanelStats;
  settings: SiteSettings;
  students: { id: string; name: string; login: string }[];   // ✎ + login
  teachers: { id: string; name: string }[];                  // ★ by name — «У выбранных учителей»
  callsConfigured: boolean;                                  // ★ the backend has a video server
  aiBudgets: AiBudgetUsage[];
};
```

#### 3.1.4 `src/api/types/server-monitor.ts`

```ts
export type ServerHealthValues = { /* … */ eventLoopMaxMs: number | null };   // ★ longest freeze of 5 min; null — old sample
/** ★ */
export type VideoServerStatus = { ok: boolean; latencyMs: number | null; calls: number; people: number };
export type ServerMonitorView = { /* … */ video: VideoServerStatus | null };  // ★ null — not configured
```

#### 3.1.5 Content, navigation

```ts
// src/api/types/content.ts
export type ImportBrokenFormula = { number: string; field: "condition" | "answer"; formula: string };   // ★
export type ImportPreview = { /* … */ brokenFormulas: ImportBrokenFormula[] };                          // ✎

// src/navigation/routes.ts ScreenParams, src/api/types/shared.ts NavTarget (same fields)
"stats.main":     { period?: "week" | "prev-week" | "prev-month" | "custom"; from?: string; to?: string;
                    sort?: "checked" | "calls" | "students" | "active" };       // ✎ the defaults have no param
"stats.students": { topic?: string; q?: string };                              // ★
```

Parsers: `statsPeriodParams({period, from, to})` keeps a known non-default preset, and `from` / `to` only with
`custom` and only as valid day keys; anything else (`30d` included) → no params = this month. `teacherSortParam`:
unknown, `lessons` and `homework` → undefined.

### 3.2 `ApiClient` deltas (relative to `src/api/client.ts`)

```ts
// 8. stats — 1 → 3 methods. Role D on every method (else `403 developerRightsRequired`).
export interface StatisticsApi {
  /**
   * ✎ `GET /developer/statistics?period=week|prev-week|month|prev-month|custom&from=&to=&sort=homework|checked|calls|students|active`
   * · unknown values fall back to month / homework; dates are clamped (`parseStatsSelection`) · Errors: —
   */
  getPlatformStatistics(query?: PlatformStatisticsQuery): Promise<PlatformStatisticsResponse>;
  /** ★ `GET /developer/statistics/students?q=&topic=&show=` · portions of 20, ≤ 1000 · Errors: — */
  listStatisticsStudents(query?: StatisticsStudentsQuery): Promise<StatisticsStudentsPage>;
  /**
   * ★ `GET /developer/statistics/hours?period=&from=&to=` → .xlsx · the page's period · downloads into the app cache.
   * Errors: `429 rateLimited` (10 / 60 s).
   */
  exportTeacherHours(query?: StatsPeriodQuery): Promise<DownloadedFile>;
}

// 10. developer — 7 methods, signatures of two change (an optional second argument)
saveSettings(values: Partial<SiteSettings>, confirmation?: RetentionConfirmation): Promise<SaveSettingsResult>;   // ✎
runAction(action: PanelAction, confirmation?: RetentionConfirmation): Promise<PanelActionResult>;                 // ✎
getPanel(): Promise<DeveloperPanelData>;            // ✎ shape
getServerMonitor(): Promise<ServerMonitorView>;     // ✎ shape

// 9. content — signatures unchanged
previewImport(input: { text: string; target: ImportTarget }): Promise<ImportPreview>;   // ✎ + brokenFormulas

```

Method count of this area: **+2** (`stats` 1 → 3). The facts of a student's deletion need no method: they ride on the
card for D (`StudentCardResponse.deletion`, `95-sync-teacher-students` §3.1).

**Error codes** — none new. Unchanged: `429 rateLimited`, `403 developerRightsRequired`, `404 studentNotFound`,
`500 saveFailed`. The retention question is **data** (`ok: false` + `retention`), not an error. A password refused by
the new policy is the existing `400 invalidData` with the form's text.

**Rate limits** (`src/api/types/limits.ts`): ★ `"statistics-hours-export": { limit: 10, windowSeconds: 60, window:
"fixed", per: "user", methods: ["stats.exportTeacherHours"] }`.

### 3.3 Mock rules

#### 3.3.1 `src/mock/members/stats.ts` (rewritten) + ★ `src/mock/rules/statistics.ts`

`rules/statistics.ts` [MOBILE, owned by the developer area like `server-monitor.ts`] holds the reads over the store,
so the three methods share them: `studentActivity`, `studentsWithAttention(now)`, `topicFacts()`, `levelsAt(at)`,
`hoursReport(ranges, now)`.

- `getPlatformStatistics`: D only; `selection = parseStatsSelection(query, now)`, `ranges = statsRanges(selection,
  now)`. Activity, homework issued / checked, calls, teachers' students and last action: as today, over the new
  ranges, `[current.from, current.to)` instead of `[…, now)`. The activity window starts at `min(previous.from, now −
  60 d)`; a last activity older than 60 days counts as none for `riskReasons` but is kept in `lastActiveAt`.
  Teachers' students: lessons from `current.from` to `max(current.to, now) + 7 d`.
- `topicFacts()`: the rules of C3. `level` = `numberLevel(number)` only when ≤ `MAX_NUMBER_LEVEL` (the app's
  `numberLevel` returns up to 9; the site's SQL takes 1–3).
- `levelsAt(at)`: for every status row GREEN / YELLOW with `statusChangedAt ?? updatedAt < at` and **no** event of the
  pair at or after `at` — the row; for every pair with such events — the `previousStatus` of the earliest (by
  `createdAt`, then order of writing). A bound that is «now» needs no snapshot (`null`).
- `listStatisticsStudents`: `q` trimmed; `show` through `parseJourneyShow`; mode and order per C3; `nextShow = show +
  20` while rows remain.
- `exportTeacherHours`: `limits.enforce("statistics-hours-export")`; §3.5.
- `footer.aiExpiredDays = current.from < now − AUDIT_RETENTION_DAYS (90) d ? 90 : null`.
- Every source stays bounded by «now», as now: a fixture row dated ahead of the mock clock is not counted.

#### 3.3.2 `src/mock/members/developer.ts`

- `SETTING_RULES` +4: `aiCheckModel` text 100, `aiCheckReasoningEffort` effort, `lessonCallsMode` one of
  `LESSON_CALLS_MODES` (unknown → the default), `lessonCallTeacherIds` → `parseIdList(value).join(",")`;
  `aiCheckConcurrency` `int(1, 16)`.
- `saveSettings(values, confirmation)`: a body without a single known key → `panelResult(false,
  developer.settings_failed)`, no row. Then the retention question of C5 (only when `photoRetentionDays` is in the
  body). `settings` of the answer = the stored ones.
- `countExpiredPhotos(days)`: group `homeworkPhotos` (`createdAt`), `homeworkCheckPhotos` (the check's `createdAt`) and
  `submissionPhotos` (`submittedAt`) by `fileId`; count the files whose newest moment is older than `now − days`.
  `days ≤ 0` → 0.
- `runAction("run-retention", confirmation)` and the message count — C6. `runAction("test-ai")` — C6, with
  ★ `MOCK_CHECK_PING_MS = 520`.
- Stuck checks (`panelStats.staleChecks`, `unfreeze-checks`, and `dev_stale_checks` in `rules/notifications.ts`): skip a
  row with a pending job (`ctx.jobs.pending(row.id).length > 0`) — the mock's «held by the process».
- `reset-ai-budget`: also delete the buckets of the three personal scopes, whoever they belong to.
- `getPanel`: students + `login`; `teachers` by name; `callsConfigured = store.controls.videoServer !== "off"`.
- `getServerMonitor`: passes `video` — `null` when the control is `"off"`; `{ok: false, latencyMs: null, calls: 0,
  people: 0}` when `"down"`; else `ok: true`, `latencyMs` 30–60 from the seeded noise, `calls` / `people` from the
  calls the mock runs now (lesson-call area; 0 / 0 without them).
- ★ mock control `videoServer: "ok" | "down" | "off"` (persisted, default `"ok"`) in `src/mock/controls.ts` and on the Demo data
  screen, next to the availability and Telegram ones: the only way to see all three states of the tile and
  `callsNotConfigured`. `95-sync-lesson-call` §3.12 derives `ok: false` from its one-shot `callNextJoin: "server"` and keeps
  `callsConfigured` true; a one-shot value is gone after the next join, so `videoServer` is preferred, and a join while it is
  not `"ok"` answers like `callNextJoin: "server"`. The reconciler decides.

#### 3.3.3 `src/mock/rules/server-monitor.ts`

Samples gain `eventLoopMaxMs = round(40 + 140 · noise(slot, 8))`; one sample inside the degraded window is 2 600 ms so
that a freeze can be seen on the chart. The `eventLoop` series and tile use `eventLoopMaxMs ?? eventLoopP99Ms`.

#### 3.3.4 Deleting a student — owned by teacher-students

The rule, the facts and the journal row are `95-sync-teacher-students` §2.11 and §3.5 item 11 (★
`src/mock/rules/student-delete.ts`). This area only **reads** `Lesson.goneAttendance`: the hours, the credit and the
group / one-to-one format count those marks like the participants' ones. A deleted **teacher** changes nothing here: his
lessons become «без ведущего».

#### 3.3.5 `src/mock/members/content.ts`, `developer-accounts.ts`

- `previewImport`: both branches return `brokenFormulas: findImportBrokenFormulas(parsed.numbers, findBrokenFormulas)`. `applyImport`,
  `saveCondition`, `saveAnswer` accept broken formulas as before: it is a warning, never a refusal.
- `createAccount`: the name through `normalizePersonName`, the password with `{ name, login }`.
  `resetTeacherPassword`: first the plain policy, then — once the teacher is found — with `{ name: teacher.name,
  login: teacher.email }`; both refusals are `400 invalidData` with `teacherPasswordInvalid`.
- `createLesson` by a developer already stores him as the leader, so his hours row appears by itself.

### 3.4 Fixtures — `FIXTURES_REVISION` 7 → 8 (once for the whole sync)

Computed on the current fixtures (seed 16.11.2026 12:00 MSK, this month): Анна 11 lessons, 10 ч 15 мин (6 ч group, 4 ч
15 мин one-to-one); Игорь 2, 1 ч 45 мин; Ольга idle; 1 lesson without a leader; not credited 1 absent + 1 empty; 1 live;
six students in «Требуют внимания»; three stuck on «Квадратные функции». **Three gaps:** the previous period is empty
under every preset but «неделя», so every hours trend would read «было 0 мин»; nobody is `unmarked` and no lesson is led
by a developer; **no fixture number has a level** (three-digit labels, and `0102xx` has the third digit 0), so the
dots, «До 3 уровня» and «Поднялись на уровень» would all be empty. Add:

- **Lessons** (`addStatisticsLessons`; offsets from the seed, `items: []`, `planGeneratedAt` set, status FINISHED):
  - ★ `les_prev_open` −31 d − 2 h, open, 90 min, Анна, Софья + Егор PRESENT;
  - ★ `les_prev_igor` −34 d, one-to-one, 60 min, Игорь, Егор LATE; ★ `les_prev_anna` −38 d, 60 min, Анна, Софья PRESENT;
  - ★ `les_unmarked` −5 d, one-to-one, 45 min, Игорь, Егор **UNKNOWN**. It must be stored FINISHED: the lazy closing turns
    UNKNOWN into ABSENT within 48 h;
  - ★ `les_dev_held` −2 d, one-to-one, 60 min, leader `usr_dev`, Саша PRESENT.
  They must not change Егор's last activity (18 days ago → `inactive`) nor Софья's streak. `95-sync-lessons` F
  `les_live_igor` makes the running lessons two, `les_dev_lead` (in two days) counts nowhere yet; `95-sync-teacher-students`
  F1 (a second Егор Лебедев, 12 days old) adds one to «Занимались N из M» and to nothing else.
- **A topic with levels**: ★ `TOPIC.exp = "top_exp"` «Показательные уравнения», last in the order, eight numbers with
  conditions and answers: `021001 021002 021003` (level 1), `022001 022002 022003` (2), `023001 023002` (3). Marks:
  Артём 021001 and 021002 GREEN (−45, −44 d), 022001 GREEN −6 d → rises 1 → 2 this month; Полина 021001 GREEN −52,
  022001 GREEN −50, 023001 YELLOW −3 → 2 → 3, «До 3 уровня»; Саша 021001 GREEN −50, 022001 YELLOW −34 → a rise in the
  previous period (021001 must be solved **before** the previous period starts, else it is a start, not a rise): «Поднялись на
  уровень» = 2, «+1 · было 1». Do not touch
  Илья, Мария, Кирилл, Даша, Софья, Егор (other areas pin their streaks and lists).
  Consequence for other areas: topics 7 → 8, numbers 79 → 87 (`tests/mock-fixtures`, `mock-content`,
  `mock-teacher-students`, `coverage.ts:543`).
- **Settings** (`defaultSiteSettings`): `aiCheckModel: "gpt-6.2-sol"`, `aiCheckReasoningEffort: "medium"`,
  `lessonCallTeacherIds: ""`, `lessonCallsMode: "all"` ([MOBILE], as in `95-sync-lesson-call` §3.11; the site's default is
  `"off"`). The fallback of an unknown value in `saveSettings` must stay `"off"`: do not take it from the seeded settings.
- `goneAttendance: []` on every lesson (`FixtureBuilder.lesson`).
- **Journal**: one row `solution.check` on `gpt-6.2-sol`. The `lesson.call_*` rows are the lesson-call file's, the row
  `profile.name_change` is shell's.
- **Coverage** (`coverage.ts`): keep `statistics.*`, re-key `risk.reasonsGoneNewcomers` → `statistics.attention.reasons`;
  ★ `statistics.hours.creditedUnmarkedDeveloper`, `statistics.topics.levels`, `content.brokenFormula` (number 220 is
  already one: `$\frac{1}{x$`).

### 3.5 The Excel export [CODE `lib/teacher-hours-export.ts`, `lib/xlsx.ts`, `statistics/hours/route.ts`; the mapping — DECISION, here]

**What is in the file.** Two sheets. «По учителям»: title, rules, header (row 3), a row per leader (`developerName` for a
developer), a zero row per teacher without lessons, «Без ведущего», the bold platform total, an empty row, the not
credited kinds that are > 0; no auto-filter (sorting would carry the total away). «Занятия»: a row per lesson **per
leader** (date as an Excel date, start, teacher, format, minutes, hours — 0 when not credited, credited, reason, signed
up, present, other leaders, title, link), sorted by teacher and time, lessons without a leader last. Hours are exact
numbers shown with two decimals. Texts — `planner.statistics.hours.export`, in the session's language.

**Mock.** `exportTeacherHours` builds the sheets with `buildHoursSummarySheet` / `buildHoursLessonsSheet` from the same
report as the page. Titles through `ctx.titles.lesson(row)`; date and time in `DEVICE_ZONE`; `rangeLabel` =
«1–21 декабря 2026 г.» (§3.7 `formatDayRange`, long); link = `https://<SITE_HOST>/developer/lessons/<id>`. Answer:

```ts
{ uri: "data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,…",
  fileName: `${format(t.fileName, { from: "2026-12-01", to: "2026-12-21" })}.xlsx` }   // «Часы занятий 2026-12-01 — 2026-12-21.xlsx»
```

An `HttpApiClient` later saves the server's bytes into the cache and returns a `file://` URI; the screen does not see
the difference.

**On the device.** The button «Скачать Excel» → `useMutation` → ★ `downloadedFileUri(file)` → `shareFile({ uri, mimeType:
XLSX_CONTENT_TYPE, name })` (the system share sheet: Files, Excel, Telegram, print). On web the same call is a download.
The file is not opened in the app's viewer: it has no spreadsheet view.

- ★ `src/services/files/downloaded-file.ts` + `.web.ts`: `downloadedFileUri(file: DownloadedFile): Promise<string>`. Native: a
  `data:` URI is written into `Paths.cache/shbz-exports/<fileName>` — text through `decodeURIComponent`, `;base64` with
  `write(content, { encoding: "base64" })`; any other URI is returned as is. Web: returns `file.uri`. The
  folder goes away with the session (`clearFileCache`: the journal holds names, logins and addresses). It **replaces**
  `src/screens/developer/panel/journal-export-file{,.web}.ts` (the SHARED-NEED written there), and the journal uses it.
- `src/services/files/file-names.ts`: `EXTENSION_BY_MIME` + `.xlsx`, `utiForMime` + `org.openxmlformats.spreadsheetml.sheet`.
- The site's ASCII name (`lesson-hours-….xlsx`) and `attachmentDisposition` are HTTP headers — not ported.
- Failure → a `Notice` with the error's text, `m.stats.hours.exportFailed` as the fallback; 429 → `RetryWaitLine`. A closed
  share sheet and `covered` (the app lock) are not failures — as in the journal.

### 3.6 Screens and navigation

| ScreenId | Roles | Route | Placement | Change |
|---|---|---|---|---|
| `stats.main` | D | `/developer/panel/statistics ?period ?from ?to ?sort` | `tabSegment` of dev-panel, segment 3 | ✎ rebuilt (3.6.1) |
| ★ `stats.students` | D | `/developer/panel/statistics/students ?topic ?q` | `tabDetail` (root `/developer/panel/statistics`, dock stays) | ★ 3.6.2 |
| `developer.panel` | D | unchanged | unchanged | ✎ settings, actions, broadcast, monitor (3.6.3) |
| `developer.journal` | D | unchanged | unchanged | ✎ export helper only |
| `developer.accounts` | D | unchanged | unchanged | ✎ password rule in the form |
| `content.number` | T · D | unchanged | unchanged | ✎ «⋯», broken formulas (D) |
| `content.topics`, `content.topicEdit` | T · D / D | unchanged | unchanged | ✎ import preview, spoken facts |

Registry 37 → 38 screens (this area +1). `resolveHrefTarget`: `/{teacher|developer}/panel/statistics` with `topic`, `q`
or `filter=attention` → `stats.students`; otherwise `stats.main` with the parsed period and sort.
`/developer/statistics` → `stats.main` without params, as now. The screen is pushed over `stats.main` in the same stack, so
«back» is the statistics with its period; the panel's stack layout (`panel/_layout.tsx`, `animation: 'none'` for the segments)
gives this one screen the default push animation.

#### 3.6.1 `stats.main`

Glass only on the header buttons, the sheets and the dock; cards and rows are paper. All below is [DECISION, here] —
the site's layout translated by `docs/design/glass-over-paper.md` §1, §1a.

- **Header**: `ShellAppBar` with `SectionTitleSwitch`; `aside` = one `Button variant="outline"` (icon `calendar`, label
  `periods.{preset}.label`, accessibility label `periodAria: label`) → **period sheet**: five rows, a check on the
  current one; a preset closes the sheet and navigates (`stats.main {period}`; the URL is the state). «Свои даты» opens
  two `DateTimeField mode="date"` in the same sheet (`custom.{from, to}`, `today={mskToday}`, `maxDay` = the Moscow today,
  `minDay` = the first of this month two years ago) and the button `custom.apply`. Five options do not fit a
  `Segmented`. The days are Moscow days: they are the bounds of a rule, not a shown instant.
- One muted line `range` under the header.
- **Часы занятий**: caption row `hours.title` with two marks — `info` («Как считаем») and `download` («Скачать Excel», a
  spinner while it runs). Then `Card` «Всего» on the full width and two half cards «Групповые» / «Индивидуальные»: figure
  (`formatDuration`), muted lessons count, the trend row (arrow + «+2 ч 30 мин», colours of 94 R25; «без изменений» is the
  arrow alone). Not pressable — there is nothing behind them. Three equal columns would cut «10 ч 15 мин» on a phone.
- Teachers: `ListCard`; a row = name, a thin `ProgressBar` relative to the longest row instead of a caption, the total on
  the right; a developer's row has the caption `hours.developer`. Row → sheet: групповые / индивидуальные / всего, each
  with its lessons (`StatBox`). Last row `hours.notCreditedTitle` «Не засчитано» with a yellow `Chip` = the number of lessons → sheet with the
  lines of C2 and `notCreditedHint` in `<Hint>`; no such lessons — no row. Below the card, muted, only when present:
  `withoutLeaderForms`, `idle`, `liveForms`. No rows — `EmptyState hours.empty`.
- **Прогресс учеников**: caption row `progress.title` with `search` (→ `stats.students`) and `info`. Three `StatBox`es in a
  row: «Занимались» with the suffix `of {total}`, «Начали новую тему», «Поднялись на уровень», each with its trend.
- Topics: caption `progress.topics.columns.topic`, on the right of the caption row the muted word `columns.current` that
  names the figures. `ListCard` rows: title; caption «Застряли: N» in red **only** when N > 0; right = `current`, «—» for 0.
  All four figures are in the accessibility label. Eight rows, then `progress.showMore` reveals the rest in place (a real
  bank has about thirty topics). Row → `stats.students {topic}`. Nothing — `progress.topics.empty`.
- «Требуют внимания · N»: `ListCard` of ≤ 8 student rows (3.6.2), `TextButton attention.all {n}` → `stats.students` when
  there are more; `attention.empty` as one muted line.
- **Работа учителей**: as the present «Учителя» block (sort control, rows, the sheet with **five** figures and
  `work.journalLink`), texts from `statistics.work`, plus `info`.
- **ИИ и банк**: the present `FooterCard` without a caption: two `StatBox`es (the runs and the size of the bank, one
  figure each: «25 100 ₽» in one box read as one amount), the line of the cost and the failures «100 ₽ · 3 сбоя», the bank line,
  `more.aiJournal`. With `aiExpiredDays` — `more.aiExpired` instead of the AI figure.
- «Как считаем» is one sheet for the three blocks (title `howTo`, text = the block's `rules`; for progress also
  `progress.legend` — what the dots mean), reachable with hints off:
  the owner keeps it one tap away, so it is not a `<Hint>`.
- **Tablet**: `Panels` — left «Часы занятий» + «Работа учителей», right «Прогресс учеников» + AI and bank.
- Queries: `["stats","getPlatformStatistics",{period,from,to,sort}]`; the figures of another period are never shown under
  this period's label; `sort` is applied on the client at once. Refetch on focus.

#### 3.6.2 ★ `stats.students`

- `DetailAppBar`: title = the topic's title, else `progress.title`; `backTitle` = `planner.devPanel.pages.statistics`.
  `SearchField` (`search.{placeholder, aria, clear}`, 350 ms debounce, writes `q` into the route).
- One caption above the list: `search.foundForms`, or `topicList.countForms`, or «`attention.title` · N». In the topic mode
  four `StatBox`es (учеников · сейчас · до 3 уровня · застряли) and `TextButton topicList.reset` (→ the attention list).
- **Row** (`StudentJourneyRow`, also on `stats.main`): title = name; one caption and one shape on the right by mode:
  | Mode | Caption | Right |
  |---|---|---|
  | attention | `riskChipLabel` of the first reason — red for overdue / not solved, else muted; «+N» is spoken | dots of the current topic |
  | topic | `row.trouble` in red, else `row.currentBadge` muted, else none | dots of **this** topic |
  | search | the title of the current topic, or `row.noTopics` | dots of the current topic |
- Row → **journey sheet** (on a tablet — the right panel): name; every reason in full (`describeRiskReason`); then the path
  «По темам», a row per step in order: title, caption `stepWhen` («с 1 дек.», «3 нояб. — 12 дек.», one date), a `StatusBar`
  green / yellow / red under it, dots on the right; the current step is marked with the muted word `row.currentBadge`, a
  stuck one with a 4-pt red bar on the left. The three counts are in the accessibility label. Footer: `TextButton` «Карточка
  ученика» → `teacher.student.about`.
- ★ `LevelDots` (`src/screens/stats/parts/level-dots.tsx`): three 6-pt dots, filled `textStrong`, empty outlined in
  `textMuted` — not a status colour. `accessibilityLabel` = `row.levelAria` or `row.noLevel`. Drawn when a level is known or
  nothing is solved; otherwise nothing (C3).
- FlashList with «Показать ещё» (`show + 20`). Empty: `search.nothing` / `attention.empty`. Query
  `["stats","listStatisticsStudents",{q,topic,show}]`; the period does not matter here.

#### 3.6.3 `developer.panel`, `content.*`

- **Settings**: group «Проверка решений» (text + effort) after «Общие»; group «Видеозвонки» before «Файлы» — a `Select` of the
  mode, and for `selected` a row `settings.callsTeachers` with the count on the right → sheet with a `CheckRow` per teacher.
  `callsNotConfigured` as a muted line. `EffortSetting` takes the key as a prop (two efforts now). Tablet columns: `checks`
  joins the left panel, `calls` the right one.
- **Retention question**: one `PhotoRetentionDialog` (`src/screens/developer/panel/photo-retention-dialog.tsx`, the kit's
  `Dialog`, danger tone) for the settings and the action. Confirm → the same call with `confirmedRetentionDays`; cancel →
  nothing was done, the form keeps the typed value, no result line. An answer with `retention` is **not** a failure: no red
  chip on the action row.
- **Broadcast sheet**: placeholder `broadcast.searchPlaceholder`; `filterRecipients` = `studentSearchMatcher`, an exact login
  first. The login is the row's description for namesakes (`namesakeIds`) and for every row while a query is typed; a picked
  chip shows it for namesakes only [DECISION, here: §1a — a login is not a caption by default; the site shows it always].
  It is always in the accessibility labels.
- **Monitor**: a third row «Видеозвонки» in the states card. Working → the muted word `videoStates.ok`, sheet with `videoNow`;
  failing → a red caption `videoStates.failing` and a red `Chip` with `planner.common.error`; off → `videoStates.off`, sheet
  with `videoOffHint` in `<Hint>`.
- **`content.number` (D)**: `DetailAppBar right` = `<MoreButton name="№ …">` (shell §2.11), shown while something is saved →
  `ActionSheet` with «Удалить условие» and «Удалить ответ» (only the saved ones, danger tint) → the existing
  confirm dialogs. ★ `BrokenFormulasNotice` (`src/screens/content/shared/broken-formulas-notice.tsx`): a soft red panel under the
  preview — the count and the sources in the mono font; shown when `saved !== null && draft === saved`.
- **Import preview**: after `issues`, a `MessageList` titled `importPanel.brokenFormulas {n}`, lines `brokenCondition` /
  `brokenAnswer {number}` + the source, 30 at most + `brokenMore`; `brokenFormulasHint` in `<Hint>`.
- **`content.topicEdit` (D)**: «Удалить тему» leaves the form and the tablet header for the «⋯» of the `DetailAppBar`, last in
  the sheet; the dialog and its impact are unchanged. The save button is then the only button of the form.
- **Delete student**: the dialog and its facts are teacher-students'. The accounts list gets no deletion of its own: the action
  stays in «⋯» of the student card (94 R5) [DECISION, here].

### 3.7 Pure helpers to port (1:1, header `// Ported 1:1 from the site (lib/…) — only the imports differ.`)

`stats-period`, `teacher-hours`, `teacher-hours-export`, `topic-progress`, `xlsx` are area-only: imported by path, not
exported from `src/domain/index.ts` (names such as `parseDayKey`, `lessonLeaderIds`, `formatDuration` exist elsewhere).

| Site lib | Mobile file | Exports |
|---|---|---|
| `lib/stats-period.ts` | ★ `src/domain/stats-period.ts` | `StatsPreset`, `STATS_PRESETS`, `DEFAULT_STATS_PRESET`, `MAX_CUSTOM_DAYS` (366), `StatsSelection`, `TimeRange`, `StatsRanges`, `parseDayKey(value: unknown): Date \| null`, `dayKeyOf(date): string`, `defaultCustomDays(now)`, `parseStatsSelection(params, now): StatsSelection`, `statsSelectionQuery(selection): Record<string, string>`, `statsRanges(selection, now): StatsRanges`, `Trend`, `trendOf`, `inRange`, `boundaryDayUtc`, `rangeLastMoment`, `journalDaysFor(ranges, now): number`. [MOBILE] The site computes in the process zone (Moscow); here every `getFullYear` / `setDate` goes through `mskParts` / `mskDate` / `mskAddDays` / `mskMonday`, so the result does not depend on the device. ★ [MOBILE] `formatDayRange(range: TimeRange, style: "short" \| "shortYear" \| "longYear", locale): string` replaces `Intl … formatRange` (not in every Hermes): the exact strings of Node 22 for ru-RU / en-GB — «1–21 дек.», «30 нояб. – 6 дек.», «10 дек.», «28 дек. 2025 г. – 3 янв. 2026 г.», «1–21 декабря 2026 г.», «1 – 21 Dec» — pinned by a test, like `dates.ts` |
| `lib/teacher-hours.ts` | ★ `src/domain/teacher-hours.ts` | `AttendanceValue`, `HoursLessonInput`, `LessonFormat`, `LessonCredit`, `HoursBucket`, `HoursTotals`, `TeacherHoursRow`, `HoursSummary`, `lessonMoment`, `lessonLeaderIds`, `lessonFormat`, `lessonCredit`, `presentCount`, `isPastLessonIn(lesson, range, now: number)`, `isLiveLesson(lesson, now)`, `lessonMinutes`, `ClassifiedLesson`, `classifyLessons(lessons, range, now)`, `summarizeTeacherHours({lessons, ranges, teachers, otherLeaders, now}): HoursSummary`, `minutesToHours`, `DurationTexts`, `formatDuration(minutes, texts)` |
| `lib/teacher-hours-export.ts` | ★ `src/domain/teacher-hours-export.ts` | `HoursExportTexts`, `HoursExportLesson`, `exportHours`, `buildHoursSummarySheet({summary, rangeLabel, texts}): XlsxSheet`, `buildHoursLessonsSheet({lessons, rangeLabel, texts}): XlsxSheet` |
| `lib/xlsx.ts` | ★ `src/domain/xlsx.ts` | `XlsxDate`, `XlsxDecimal`, `XlsxCell`, `XlsxSheet`, `excelDaySerial`, `escapeXml`, `columnName`, `sheetNames`, `crc32`, `zipFiles`, `buildXlsx(sheets): Uint8Array`, `XLSX_CONTENT_TYPE`. [MOBILE] entries are stored (method 0, sizes equal) instead of `deflateRawSync`; UTF-8 bytes by a local encoder (`TextEncoder` is not assumed, as in `members/content.ts`); ★ `encodeBase64(bytes): string`. ✗ `attachmentDisposition` |
| `lib/topic-progress.ts` | ★ `src/domain/topic-progress.ts` | `TROUBLE_MIN_RED` (3), `CURRENT_TOPIC_DAYS` (30), `TROUBLE_ACTIVE_DAYS` (60), `MAX_NUMBER_LEVEL` (3), `ProgressTopic`, `StudentTopicFacts`, `LevelSnapshot`, `LevelSnapshots`, `ProgressStudentInput`, `TopicStep`, `StudentJourney`, `TopicOverviewRow`, `ProgressSummary`, `snapshotKey`, `isTroubleTopic`, `levelUpBetween`, `buildStudentJourney`, `summarizeTopicProgress`, `topicOverview`, `ATTENTION_PREVIEW` (8), `JOURNEY_PAGE` (20), `parseJourneyShow`, `matchesStudentQuery`, `attentionJourneys(journeys, now)`, `topicJourneys(journeys, topicId)`, `searchJourneys(journeys, query)`, `solvedCount` |
| `lib/platform-statistics.ts` | ✎ `src/domain/platform-statistics.ts` (re-port) | `TeacherSort`, `TEACHER_SORTS`, `parseTeacherSort`, `TeacherStatsRow`, `buildTeacherRows` (without `lessonsHeld`), `isIdleTeacher`, `sortTeacherRows`, the `RISK_*` constants (✗ `RISK_LIST_LIMIT`), `RiskStudentInput`, `RiskReason`, `isIdleNewcomer`, `riskReasons`, `StatisticsTexts`, `describeTrend(trend, texts, value?)`, `riskUrgency`, `RiskChipTexts`, ★ `riskChipLabel(reason, {now, locale, zone, texts})`, `describeRiskReason`, ★ `describeAccountAge`, `statsJournalHref(days, filters)`, `collapseFinalDot`. `DisplayZone` instead of `timeZone`, as now |
| `lib/latex-formulas.ts` | ★ — **not in `src/domain`** (it needs KaTeX): shell ports it to `src/components/math/latex-formulas.ts` | used here: `findBrokenFormulas(value: string): string[]`. The **mock** needs it too (`previewImport`), and `src/mock` may not import `src/components` → §3.8 |
| `lib/topic-import.ts` | ✎ `src/domain/topic-import.ts` | + `ImportBrokenFormula`, `findImportBrokenFormulas(numbers, findBroken: (value: string) => string[])` — [MOBILE] the finder is an argument, so the domain stays free of KaTeX |
| `lib/homework-photo-retention.ts` (pure part) | ★ `src/domain/photo-retention.ts` | `PhotoRetentionQuestion`, `isShorterPhotoRetention(previousDays, nextDays): boolean` |
| `lib/journal-export.ts` | ✎ `src/domain/journal-export.ts` | `csvCell` / `buildJournalCsv` with `defuseFormulas` (C11) |
| `lib/ai-pricing.ts` | ✎ `src/domain/ai-pricing.ts` | two prices |
| `lib/server-health.ts` | ✎ `src/domain/server-health.ts` | `ServerHealthValues` + `eventLoopMaxMs` |
| `lib/student-list.ts` | ✎ `src/domain/student-list.ts` (teacher-students) | used here: `studentSearchMatcher(query)`, `namesakeIds(students)` |

Screen logic [MOBILE, pure, tested]: `src/screens/stats/logic.ts` rewritten — DTO → domain adapters, `hoursCards`, `hoursRowView`,
`notCreditedLines`, `topicRowView`, `journeyRowView(row, mode, topicId)`, `stepWhen(step, …)`, `trendView`, `teacherFigure`,
`footerView`, `statsLink(selection, sort)`, `statsJournalTarget(ranges, now, filters)` (days from `journalDaysFor`; 7 is the
journal's default and gets no param).

### 3.8 What this area needs from the shared layer

- `findBrokenFormulas` where both a screen and the **mock** can import it. Shell puts it into
  `src/components/math/latex-formulas.ts`; the purity test (`tests/mock-purity.test.ts`) allows `src/mock` only `@/domain/*`,
  `@/api/*`, `@/i18n/*`. Either the file is `src/domain/latex-formulas.ts`, imported by path and left out of the domain index
  (recommended: it is pure, KaTeX has no DOM or RN dependency), or the purity test gets one named exception. Whichever it is,
  `katex` is imported with the same specifier as `math-html.ts`, or it is bundled twice. The rendering of such a formula and
  the re-port of `latex-line-items.ts` are shell §2.13.
- `src/domain/password-policy.ts` (`validatePasswordStrength(password, owner?)`, `isPasswordFromName`),
  `account-validation.ts` (passes `{ name, login }`), `text.ts` (`normalizePersonName`, `personNameKey`). The site's pattern
  uses `\p{Default_Ignorable_Code_Point}`: check it on Hermes, else spell the ranges out.
- `AI_QUEUES.checkQueueMax` 60 → 200 (student area).
- `SITE_HOST` moves from `src/screens/teacher/students/site-host.ts` to `src/domain/site-host.ts`: the mock may not import
  a screen, and the export needs the address.
- `Lesson.goneAttendance` (§3.3.4) — from teacher-students.
- Realtime: «Статистика», «Темы», «Журнал» and the panel no longer refresh on students' actions (shell §2.8 `planRefresh`);
  their queries are only marked stale and refetch on focus. Nothing to do in this area's screens.

---

## 4. Not ported

- `lib/report-prisma.ts`, `prisma-pool`, query waves, caches, `lesson-counts` (bb4c0a7, de697ea, 3f6489c) — the site's database.
- Settings during a database outage (6b51c2e: `getKnownSiteSettings`, the page refuses to open) — the mock store cannot fail that
  way; a failed read is already `LoadFailure`, and the form is not shown without data.
- `healthProblems`, thresholds for freezes and video, Telegram alerts, the order «message, then sample» (0e2d18b, 075c286) — server.
- The nightly database copy, clean-up of sessions and read notifications, S3 timeouts, interrupted checks after a restart — server.
- Prompt cache and `usage.cost_rub` plumbing in `lib/ai-chat.ts` (0f4c57d) — no model is called; the mock keeps writing `costRub`.
- Scanner probes kept out of the journal (7ada48a) — server.
- `documentAwareRefusal` pages for the exports (6b45c46) — a browser tab; the app shows a `Notice`.
- `apiFetch` / `callAction` timeouts, `useBackgroundRefresh`, `ShowMoreLink`, `navigateInPlace`, `ServerActionForm` — web transport; the
  app has its own query and offline layer.
- `ActionMenu` positioning, card grids at 320 px, the Safari date text (8a5076d) — web layout; dates come from `src/domain/dates.ts`.
- `lib/reference-answer-leak.ts` — a filter of what the **student** reads; it belongs to the student area with
  `solution-check-student-view.ts`. The developer and the teacher keep the full text.
- `scripts/demo-statistics-data.ts` (5fecaac) — a script for the site's database; §3.4 is its counterpart.

---

## 5. Checklist — mobile files

API
- [ ] `src/api/types/{stats,developer,server-monitor,content,entities,shared,limits}.ts` (§3.1, §3.2).
- [ ] `src/api/client.ts` — `StatisticsApi` (3 methods), `DeveloperApi` signatures, `API_METHOD_TABLE`, counts.

Domain
- [ ] ★ `stats-period.ts`, `teacher-hours.ts`, `teacher-hours-export.ts`, `topic-progress.ts`, `xlsx.ts`, `photo-retention.ts`,
      `site-host.ts`.
- [ ] ✎ `platform-statistics.ts`, `topic-import.ts`, `journal-export.ts`, `ai-pricing.ts`, `server-health.ts`.

Mock
- [ ] `src/mock/members/stats.ts` (rewrite) + ★ `src/mock/rules/statistics.ts`.
- [ ] `src/mock/members/{developer,developer-accounts,content}.ts`; `src/mock/rules/{server-monitor,notifications}.ts`.
- [ ] `src/mock/controls.ts` (`videoServer`), `src/screens/shell/DemoDataScreen.tsx` + `m.shell` label (shell).
- [ ] Fixtures: `lessons.ts`, `content.ts`, `ids.ts`, `progress.ts`, `journal.ts`, `builder.ts`, `coverage.ts`, `index.ts` (revision 8).

Navigation
- [ ] `src/navigation/routes.ts` (params, parsers, table comment), `registry.ts` (`stats.students`), `targets.ts`.
- [ ] `src/app/(developer)/developer/(tabs)/panel/statistics.tsx` ✎, `panel/_layout.tsx` ✎; ★ `…/panel/statistics/students.tsx`.

Screens
- [ ] `src/screens/stats/StatsMainScreen.tsx`, `logic.ts` — rewritten; ★ `StatsStudentsScreen.tsx`;
      ★ `parts/{period-sheet, hours-cards, hours-row, hours-sheet, not-credited-sheet, topic-row, journey-row, journey-sheet, level-dots,
      how-to-sheet}.tsx`; ✎ `parts/{teacher-row, teacher-sheet, sort-sheet, footer-card}.tsx`;
      ✗ `parts/{pulse-card, pulse-sheet, risk-row, newcomers-card}.tsx`.
- [ ] `src/screens/developer/panel/{settings-form.ts, settings-tab.tsx, use-settings-form.ts, actions-tab.tsx, broadcast-tab.tsx,
      recipients-sheet.tsx, logic.ts, server-monitor-block.tsx, server-monitor-logic.ts, server-monitor-sheet.tsx}`;
      ★ `photo-retention-dialog.tsx`, `call-teachers-sheet.tsx`; ✗ `journal-export-file.ts`, `journal-export-file.web.ts`.
- [ ] `src/screens/developer/DeveloperJournalScreen.tsx` (export helper), `DeveloperPanelScreen.tsx` (teachers, `callsConfigured`).
- [ ] `src/screens/developer/accounts/{use-create-account-form.ts, accounts-logic.ts}`, `src/screens/teacher/students/account-form.ts` —
      the password with its owner.
- [ ] `src/screens/content/{ContentNumberScreen.tsx, ContentTopicEditScreen.tsx, browse/latex-editor-block.tsx, browse/topic-row.tsx, shared/import-panel.tsx}`;
      ★ `shared/broken-formulas-notice.tsx`, `browse/number-actions-sheet.tsx`.
- [ ] ★ `src/services/files/downloaded-file.ts` + `.web.ts`; ✎ `file-names.ts`, `index.ts`.

i18n (mobile-only, ru + en)
- [ ] `src/i18n/mobile/stats.ts` — ✗ `pulse`, `risk`; ✎ `teachers` → `work`; ★ `hours.{exportFailed, sheetAria}`, `progress.topicStuck`
      («Застряли: {n}»), `journey.openCard` («Карточка ученика» / «Student card»). The rest is `dict.planner.statistics.*`.
- [ ] `src/i18n/mobile/developer.ts`, `accounts.ts`, `content.ts` — nothing new: the texts are the site's.
- [ ] Dictionary paths used: `planner.statistics.{periodAria, periods, range, custom, trend, howTo, hours.*, progress.*, work.*, risk.reasons,
      more.*}`, `planner.devPanel.{retentionConfirm.*, settings.{checks, checkModel, checkModelHint, checkEffort, calls, callsMode,
      callsModeHint, callsModes, callsTeachers, callsTeachersHint, callsNoTeachers, callsNotConfigured}, broadcast.searchPlaceholder,
      status.server.{video, videoStates, videoOffHint, videoNow}}`, `topics.list.studentsForms`,
      `topics.answerManager.brokenFormulas`, `topics.importPanel.broken*`, `common.moreActionsFor`.

Documents
- [ ] `docs/design/glass-over-paper.md` §7 «Statistics» (period button and sheet, hours, topics, journeys; no pulse, no risk list) and §2 —
      the sanctioned colours of statistics become: trends, reason captions, «Застряли», the «Не засчитано» chip.
- [ ] `docs/foundation.md`, `CLAUDE.md` — method count, `stats.students`, `rules/statistics.ts`, `downloadedFileUri`.

---

## 6. Tests (pure, `tests/*.test.ts`)

Port from the site (`/home/user/web_shetya/tests`), same cases:
- `stats-period.test.ts` → ★ `domain-stats-period.test.ts`; plus [MOBILE]: the same results with the device in Berlin and Vladivostok,
  31 March against February, `formatDayRange` strings in both languages.
- `teacher-hours.test.ts` → ★ `domain-teacher-hours.test.ts`; `teacher-hours-reference.test.ts` → ★ `domain-teacher-hours-reference.test.ts`
  (600 random lessons × 5 seeds × 4 presets against an independent recount: the owner asked for this check, keep it).
- `teacher-hours-export.test.ts` → ★ `domain-teacher-hours-export.test.ts`; `xlsx.test.ts` → ★ `domain-xlsx.test.ts` (the reader accepts
  method 0; without `attachmentDisposition`; plus `encodeBase64` against `Buffer`, and UTF-8 bytes of Cyrillic and of a pair of surrogates).
- `topic-progress.test.ts` → ★ `domain-topic-progress.test.ts`; `platform-statistics.test.ts` → rewrite `domain-platform-statistics.test.ts`.
- `latex-formulas.test.ts` and the parity with the renderer — shell; here only `findImportBrokenFormulas`.
- `homework-photo-retention.test.ts` (the two `isShorterPhotoRetention` cases) → ★ `domain-photo-retention.test.ts`.
- Extend: `domain-journal.test.ts` (four CSV cases), `domain-ai-pricing.test.ts`, `domain-topic-import.test.ts`,
  `developer-panel-settings.test.ts` (29 keys, clamps, `parseIdList`; site `site-settings.test.ts`), `domain-student-list.test.ts`
  (`studentSearchMatcher`, `namesakeIds`), `domain-password-policy.test.ts`.

Mobile tests to write or change:
- `mock-stats.test.ts` — rewrite: three methods, D only; the default is this month; hours of the seed (rows, idle, `unmarked`, the developer's
  row, the lesson without a leader once in the total); **the previous period is not empty**; the co-led lesson is in both rows and once in the total;
  levels, «Поднялись», `stuck`; attention order and preview ≤ 8; search beats topic; portions; `aiExpiredDays` for a period older than 90 days; a
  legacy `30d` → month.
- ★ `mock-stats-export.test.ts` — the answer unzips; the sum of «Часов» of a teacher equals his row; the platform total equals the page; both
  languages; the 11th call in a minute → 429.
- `mock-developer.test.ts` — the retention question (shorter term, mismatching confirmation, `0`, nothing to delete), a file used twice counts once,
  lesson photos in the message, the three-model ping with every failure, `{}` refused, a queued check is neither stuck nor unfrozen, the reset clears
  the personal shares, `teachers` / `login` / `callsConfigured`, `video` in the three states.
- `developer-panel-logic.test.ts`, `developer-server-monitor-logic.test.ts` — recipients by login / layout / translit, exact login first; the freeze
  value and its fallback; the video row.
- `mock-stats.test.ts` also: deleting Софья leaves every figure of «Часы занятий» as it was. `mock-accounts.test.ts`: passwords made from a name are
  refused at creation and at reset. The deletion itself is tested by teacher-students.
- `mock-content.test.ts` / `mock-content-import.test.ts` — `brokenFormulas` for both targets; saving a broken formula succeeds.
- `stats-logic.test.ts`, `stats-route-params.test.ts`, `nav-targets.test.ts` (developer 7 + 21 screens), `shell-routes.test.ts` — the new params,
  `stats.students`, the old `period=30d` / `sort=lessons` links.
- `mock-fixtures.test.ts`, `contract-drift.test.ts`, `interface-snapshot.test.ts` — revision 8, 8 topics / 87 numbers, the new method counts.
- ★ `services-downloaded-file.test.ts` — text and `base64` `data:` URIs, a `file://` URI untouched (pure part).

---

## 7. Added by the completeness pass

1. **The files of a topic** [CODE `a2f04f3`, `ebba25d`; `components/file-resource-card.tsx` (`dangerAction`),
   `app/(dashboard)/teacher/topics/[topicId]/edit/page.tsx`]. On the site a file card of the editor keeps «Открыть»;
   «Скачать» and, under the line, «Удалить файл теории» / «Удалить файл заданий» are in its «⋯». The app: the box of
   `src/screens/content/edit/topic-file-field.tsx` opens a sheet with the file row, the upload field and a red
   `Button` «Удалить». [DECISION, here] The sheet already is the «⋯» of that box and the deletion is last in it, so
   nothing moves into a second menu; the button becomes the last row of the sheet under a hairline, in the danger
   tint, with the full label `dict.topics.edit.{deleteTheory, deleteHomework}.label`, so that the screen has no red
   button. Downloading stays in the viewer.
2. **`content.getTopicConditions`** [CODE `4063434`, `d436654`; `app/api/teacher/topics/conditions/route.ts`]. This
   area owns the method; its new contract is written in `95-sync-shell.md` §2.9 and §3.2: a failed read **rejects**
   with `503 serviceUnavailable` instead of `{}`. To do here: the doc line of `src/api/client.ts` and the comment
   «Never fails: an empty or unknown topic id yields an empty map» in `src/mock/members/content.ts:294` (an unknown or
   empty id still answers `{}`: the rule is about a failure of the server; the mock produces one only through a forced
   error). **CORRECTION to `90-addendum-2` A.2.9.** Test in `mock-content.test.ts`: a forced `serviceUnavailable`
   rejects.
3. **Two import texts are untrue for an existing topic.** `topics.lib.import.tooMany` («…или импортируйте вторым
   файлом: он станет отдельной темой») is an issue of the shared parser (`src/domain/topic-import.ts:244`), and
   `apiContent.topicImport.fileTooBig` says «каждый станет отдельной темой». The app also imports into an existing
   topic (C10, [MOBILE]), where a second file adds to the same topic. [DECISION, here] The texts stay the site's: the
   parser does not know the target, and the advice «разбейте файл» is right in both cases. Open for the reconciler, no
   code depends on it.
