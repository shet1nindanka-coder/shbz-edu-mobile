# 97 — Sync with the site: student and shell (site changes of 2026-12-23, `437cbe8..47513190`)

This file adds to `96-sync-contract.md`, `95-sync-student.md` and `95-sync-shell.md`. It covers what changed on the site
between **`437cbe8`** and **`47513190`** (20 commits) for the STUDENT role and for what every role shares: page headers and
section cards, the bell, notification links, settings, sign-in, date helpers. A line that starts with
**CORRECTION to `<file>`** replaces a statement there. Layout stays ruled by `docs/design/glass-over-paper.md`.

Markers: **[CODE]** read from the site code (paths relative to the site repo) · **[DECISION]** a choice, with who made it
(*owner 23.12.2026* = the site's `CLAUDE.md` / `DESIGN.md` say so; *here* = this spec, open for review) · **[MOBILE]** exists
only in the app or the mock · **[PROPOSAL]** for the future HTTP server · ★ new · ✎ changed · ✗ removed.

> **The reconciled contract is `98-sync-contract.md`.** It wins on names, shapes, codes, routes and on the look of rows, titles and
> captions (98 §3). Where this file differs:
>
> - **CORRECTION (98 R9)** §2.2 item 1, §5 item 18, §7 Q9: the week card keeps its figures and gets the title ★ `m.student.home.weekTitle` «За 7 дней» with the flame chip at its right; the site's sentence stays the accessible name. Without marks there are no figures and the title is `weekly.weekEmpty`. `streak-week-figures`, `streak-solved-week`, `streak-mistakes-week` stay.
> - **CORRECTION (98 R5)** §2.2 item 2, §5 item 18: a fraction keeps its zero, «0/6» stays.
> - **CORRECTION (98 R2, §3.7)** §2.1 K3, §2.3: a caption inside has two looks. «Активные» and «Выполненные» of a tablet are titles (`ListCardTitle`), not small captions. `ListCardTitle` also has `first`, `inset`, `right`.
> - **CORRECTION (98 R4)** §1.3: the name of a section without a caption is the `accessibilityLabel` of its container View, never with `accessible`: rows are not swallowed.
> - **CORRECTION (98 R13)** §3.1: the names of a lesson are `LessonNaming` (`shared.ts`), the same three fields on all six DTOs; the mock spreads `ctx.titles.naming(row)`.
> - **CORRECTION (98 R22)** §3.3: the rule and its call sites are written in the shared package; the shell area has the bell.
> - **CORRECTION (98 R32)** §2.13, §7 Q4: the app's old `lessonWhen` does not stay beside the new functions. `shortDay` / `shortDateTime` join `dates.ts`.
> - **CORRECTION (98 R33)** §7 Q7: `groupByDay` and the three old formatters go in FINISH.

**Baseline.** A dry run of `npm run sync:i18n -- /home/user/web_shetya` on a scratch copy of the app: 20 files copied, 9
changed; in all dictionaries together **147 keys removed, 100 added, 66 values changed (ru)**; then **106 TypeScript errors**
and **19 failing tests** in all areas. The share of this file is §1.2 and §6.3.
`qa/reports/2026-12-23-*`, which the site's `CLAUDE.md` refers to, are not in the site checkout: the reasons below come from
`CLAUDE.md`, `DESIGN.md`, code comments and commit messages.

### Decisions that frame this file

| # | Decision | Who | Where |
|---|---|---|---|
| D1 | **«Плашка объясняет себя сама».** No heading ABOVE a card, a list of cards or a form. A caption stands INSIDE the card, as its first line, and only in four cases: bare figures and bars («Мой прогресс», the score tables); one list holds different things (own and other lessons); many like tiles or fields; a form that its first field does not explain | owner 23.12.2026 | §2.1 |
| D2 | What is unclear is fixed in the content: the day in the row, a word at the row, a figure that names what it counts. Zeros and obvious labels are not written. A year is written only for a far date | owner 23.12.2026 | §2.2 – §2.8 |
| D3 | The teacher learns from the bell that a student has sent a homework solution. **One homework — one row** | owner 23.12.2026 | §2.12, §3.3 |
| D4 | The bell shows the 20 latest rows **and every unread one** | the site 23.12.2026 | §2.12, §3.3 |
| D5 | «ЕГЭ · ОГЭ» is the page title and the switch; there is no segmented control | owner 23.12.2026 | §2.9 |
| D6 | The student's «Расписание» is one list: «Мои занятия», «Можно записаться», each by time | owner 23.12.2026 | §2.6 |
| D7 | The card «Статус профиля» (role, date of joining) is gone from the settings | owner 23.12.2026 | §2.10 |

---

## 1. Removed

### 1.1 Behaviour

| # | Gone on the site | Evidence [CODE] | In the app |
|---|---|---|---|
| R1 | Headings above cards, over-titles above page names | `components/section-card.tsx`, `shbz-page-header.tsx`, every `student/**` page | §2.1. The app has no over-titles on pages; it has captions above cards |
| R2 | «Что дальше» as a block of its own; «Просроченные ДЗ» as a heading | `components/upcoming-deadlines-card.tsx` | already so: one list, `selectUpcoming` |
| R3 | The badge «Выполнено», the texts «ДЗ выполнено полностью», «ДЗ ещё не начато», «Прогресс ДЗ: 40%» | `components/deadline-list.tsx` | the badge is not drawn; the word «выполнено» stays in two places → §2.3, §2.4 |
| R4 | «Мои занятия» and «Открытые занятия» as two lists; day headings over lessons; the counts «· 2»; the lines `belowHidden`, `belowAllInDay` | `student/deadlines/page.tsx`, `deadlines-calendar.tsx`, `schedule-lesson-list.tsx`, `groupByDay` | §2.6 |
| R5 | The over-titles «Следующее занятие», «Ближайший дедлайн» and the note «Идёт до {time}» on the cards on top of «Расписание» | `components/schedule-next-up.tsx` | §2.6 |
| R6 | The tablist «ЕГЭ, профиль / ОГЭ» | `components/student-exam-info.tsx` | §2.9 |
| R7 | The card «Статус профиля»; the placeholders of the password and name fields | `components/account-settings-view.tsx`, `login-form.tsx` | never built; placeholders are not shown (a field has one name) |
| R8 | The over-title «Подтверждение» of a confirm dialog | `components/confirm-dialog.tsx` | §2.1 K4 |
| R9 | `formatDate`, `formatShortDate`, `formatDateWithTime` | `lib/utils.ts` | §2.13 |

### 1.2 Compile breaks of this scope after `sync:i18n`

| Where | Removed key → what replaces it |
|---|---|
| `src/screens/student/StudentDeadlinesScreen.tsx:181,192,193` | `schedule.empty.{studentMine, studentMineNoneAhead, studentOpen}`, `schedule.calendar.{belowHidden, belowAllInDay}` → §2.6 |
| `src/screens/student/StudentInfoScreen.tsx:38,44,45,49` | `student.info.examsExplained`, `student.examInfo.{ege, oge, tablistAria}` → `student.info.{ege, oge, egeMeta, ogeMeta}` |
| `src/screens/student/study/progress-card.tsx:68` | `studentHome.progress.solved` → dropped, `barAria` says it |
| `src/screens/student/study/schedule-next-up.tsx:102` | `schedule.nextUp.noteLive` → dropped |
| `src/screens/student/study/week-card.tsx:36,38` (`WeeklyCopy` in `streak-model.ts`) | `student.weekly.solvedForms` → `solvedTodayForms` |
| `src/screens/student/work/homework-detail.tsx:158` | `planner.homeworkPlans.new.kicker` → ★ `m.studentWork.homework.titleLoading` |
| `src/screens/student/work/homework-photos-block.tsx:214` | `topics.widgets.confirm.kicker` → dropped with `Dialog.kicker` |
| `src/screens/shell/PlannerSegments.tsx:28,29` | the file goes → §2.11 |
| `tests/student-streak-day.test.ts`, `tests/student-study-models.test.ts`, `tests/student-study-sync.test.ts` | follow `WeeklyCopy` |

They compile and draw something wrong if not followed: `examInfo.{egeTasks, ogeTasks}` lost the points
(`task-scoring-list.tsx`), `weekly.goalDays` already contains «Цель», `lessonView.summaryDone` is now «Все номера…» and is
wrong while extra numbers exist.

### 1.3 Web-only, not ported

| Site | In the app |
|---|---|
| `lib/page-scroll.ts`, `components/page-scroll-reset.tsx` (a new page opens at its top) | nothing to do: every screen has its own scroll and starts at the top; a tab keeps its place |
| `lib/same-page-anchor.ts`, the announcement in `components/app-link.tsx` | links are `NavTarget`s with params; the same case is §2.14 |
| The offline tap in the bell shows «нет сети» and does not navigate | not ported: the browser would show its own error page. The app opens the target, the screen shows its cache or `LoadFailure`. The read mark fails silently and the row is unread again after the reconnect |
| `fetchNotifications(…, afterEvent)`: two bells in the page header share one request | one query key; `refreshQueries` already follows a read in flight with one more read |
| `h1` / `h2` / `h3` order | React Native has no levels: titles have `accessibilityRole="header"` |
| `aria-label` of a section without a visible caption | a native container with a label would swallow its rows. The rows name themselves; nothing is added |
| Nightly sweep (`homework-photo-retention-job.ts`), row lock and `retryWriteConflicts` in the notice writer | the mock is one thread and has no sweep; pruning hangs on the deletes (§3.3) |
| `Notification` integration test on Postgres | its scenarios are rewritten on the mock (§6.2) |
| CSS, site snapshots | — |

---

## 2. Changed

### 2.1 Shared kit: no heading above a card **[DECISION — owner 23.12.2026]** [CODE] `components/section-card.tsx`, `DESIGN.md` «Правило плашки»

**CORRECTION to `docs/design/glass-over-paper.md`** §4 («A caption above a card», «`SectionCard` = caption + card») and §1a («A
section caption only where a screen has two or more lists»): a caption is never above a card.

| # | What | Target |
|---|---|---|
| K1 | `src/ui/section-card.tsx` `SectionCard` | ✎ the title is the first line inside the card, `Text variant="sectionTitle"` (17 / 20), `description` under it, `action` at its right. Users: `/dev-ui`, `/dev-math`, `DemoDataScreen` |
| K2 | ★ `ListCardTitle` in `src/ui/list-card.tsx` | a child of `ListCard`: `Text variant="sectionTitle"`, `accessibilityRole="header"`, padding `useRowInset()` or `space.card` at the sides, `space.md` above, `space.xxs` below. The row before it keeps its hairline. Props `{ children: string; testID? }` |
| K3 | `src/ui/section-caption.tsx` `SectionCaption` | stays only for a group INSIDE a tablet panel or a sheet; never on the page above a card. Each area removes its own uses (§7 Q3) |
| K4 | `src/ui/dialog.tsx` | ✗ prop `kicker` (one caller: `homework-photos-block.tsx`; plus `/dev-ui`) |
| K5 | ★ `HeadingSwitch` in `src/screens/shell/HeadingSwitch.tsx` | the row of titles taken out of `SectionTitleSwitch`: `{ pages: readonly { key: string; title: string }[]; active: string; onSelect: (key: string) => void; testID?: string }`. The open one is `accessibilityRole="header"`, the others `link`, muted, `scaleTo={1}`, `hitSlop={8}`. Two titles `pageTitle`, three `pageTitleRow`. `testID`s `{testID}-{key}`. `SectionTitleSwitch` is built on it and keeps its props and `testID`s |
| K6 | `src/screens/shell/DetailAppBar.tsx` | ★ prop `titleNode?: ReactNode` (instead of the title text, under the back link; `AppBar.left`) |

Spacing between cards stays `space.block`.

### 2.2 «Обзор» (`student.home`) [CODE] `app/(dashboard)/student/page.tsx`, `student-weekly-activity.tsx`, `student-progress-topics.tsx`, `student-starter-card.tsx`

The order (next lesson → homeworks → week → «Мой прогресс») is **already so**, and so is the starter card (its title is inside).

1. **Week card** (`study/week-card.tsx`, `study/streak-model.ts`). Today: the figures «12 решено · 3 с ошибками», which do not say
   for how long. **[DECISION — here]** The figures go; the card starts with the site's sentence `texts.weekSummary`, now
   short:
   - `weekly.weekSolved` «За 7 дней решено 12» · `weekSolvedWithMistakes` «За 7 дней решено 12, с ошибками 3» · `weekEmpty`
     «За 7 дней ни одного номера»;
   - `Text variant="sectionTitle"`, header role, up to 2 lines, `flex: 1`, the streak chip at its right as now;
     `testID="streak-week-summary"` instead of `streak-week-figures`, `streak-solved-week`, `streak-mistakes-week`;
   - `weekFigures` stays (the sentence reads it).
   - Bars, the always-on line of today, the hint `teacherMarksCount` — unchanged. The goal chip gets its new text by itself:
     «Цель — 10 дней подряд».
   - `StreakTexts.solvedToday` = `plural(solvedTodayForms)` «Сегодня сделано 3 номера» / `noSolvedToday` «Сегодня пока ни одного
     номера». It is not drawn (today's bar shows it); it becomes the accessible name of the goal line:
     `[texts.solvedToday, goalTitle, goalHint]`.
2. **«Мой прогресс»** (`study/progress-card.tsx`). The caption moves into the card: `<ListCard><ListCardTitle>` `progress.title`; the hint is
   the second line inside the card (`<Hint>`, `variant="hint"`, the padding of the rows), also for the empty state
   (`progress.empty`). The figure on the right is `{green}/{total}` and **nothing when `green` is 0** (D2). The accessible name of a row:
   `progressSheetA11y`, then `barAria`. In a tablet panel the title and the rows stand on the panel's padding.
3. **Next lesson**: §2.6 item 5 (`nameNearTime` instead of `title`).

### 2.3 «ДЗ» — the list [CODE] `student-homework-submissions.tsx`, `deadline-list.tsx`

- Rows, order, segments — **already so** (no «Выполнено» on a row under «Выполненные»). The site's «до 18 декабря» is `m.common.deadline`.
- `src/domain/deadline-caption.ts`: the last branch (≥ 7 days) uses `formatDayMonth` (§2.13): «до 15 октября 2027» for a far date.
- Tablet: «Активные» / «Выполненные» stay as captions inside the one panel (two kinds in one list).

### 2.4 «ДЗ» — one homework (`work/homework-detail.tsx`, `homework-number-card.tsx`, `homework-photos-block.tsx`) [CODE] `student/homeworks/[assignmentId]/page.tsx`

| Present | Target |
|---|---|
| title `homeworkLabel`, subtitle `homeworkLabelTopics` («ДЗ 2 · Логарифмы» over «Логарифмы, Дроби») | without an own title: title `homeworkLabelWithTopics` («ДЗ 2 · Логарифмы, Дроби»), **no subtitle**; with an own title: title = it, subtitle = the topics. The same words as in the list |
| until loaded: `planner.homeworkPlans.new.kicker` | ★ `m.studentWork.homework.titleLoading` «Домашнее задание» |
| `aside` of `NumbersOverview` says «выполнено» beside «Все номера решены» | no `aside` when the homework is completed |
| the topic at a number of a many-topic homework: small muted text | already so (the site now does the same: text, not a chip) |
| `Dialog kicker` of «Удалить фото» | ✗ |

The name of the downloaded PDF keeps `homeworkLabel`. Which marks count, the overdue hint, photos, the check: unchanged.

### 2.5 «Занятие» (`StudentLessonScreen.tsx`, `work/lesson-*.tsx`) [CODE] `student/lesson/page.tsx`, `student-lesson-view.tsx`

1. **Header while a lesson is on.** Today the subtitle is the full title («Математика, понедельник 11:20»), and the line under it says
   the time again. Target: `subtitle = lessonHeaderLine(active)` (★ pure, `work/sync-model.ts`):
   - `active.nameNearTime` (§3.1); when all **main** items are of one topic, `joinFacts([name, topic])` — «Математика · Логарифмы» —
     unless the name says the topic already (`topicsBeyondTitle`). Extra items do not count: the student does not see them yet.
   - The call keeps `active.title` (its window floats over other screens).
2. **Summary** (`lesson-summary-bar.tsx`): when every main item is closed the text is `lessonView.summaryDone` «Все номера закрыты: 3 из 3.»
   without extra items and `summaryDoneMain` «Основные номера закрыты: 3 из 3.» with them. ★ prop `hasExtra: boolean`.
3. **Card of a number** (`lesson-item-card.tsx`). Under the number one muted line, `joinFacts` of:
   - the topic, when the visible items have **more than one** topic (`severalTopics`: the extra items count only when unlocked);
   - `lessonView.extraChip` «дополнительный», when the item is an extra one.
   The outcome keeps its own line under it. ★ props `topicTitle: string | null`. The accessible name of the number says both, as now.
4. **Numbering**: the extra part goes on after the main one («6. № 118»): `index` = place in `visibleLessonItems`, not in its part.
5. **The lock** of the extra part (`lesson-live.tsx`): only the text of its accessible name changes, by itself (`extraLocked`).
6. **Waiting card** (`lesson-waiting.tsx`): the second line is `joinFacts([upcoming.nameNearTime, leaders])` «Математика · ведёт Анна Петрова»
   **[DECISION — here]**: without the weekday an auto-title is one word. Topics, the button: unchanged.
   The countdown of the last hour counts to the START of the lesson (CORRECTION; it counted to the opening of the entry, 5 minutes earlier): under «Следующее
   занятие — сегодня, 17:40» the figure is read as the time until 17:40, and «Обзор» and «Расписание» say the same one (98 O2).
   «Ждём ответа учителя» keeps the full `title` (it stands in a sentence without a time).

Phone and tablet differ only as today («План занятия» on a tablet names the topics itself: there the card omits its topic line and keeps
«дополнительный»).

### 2.6 «Расписание» (`student.deadlines`) **[DECISION — owner 23.12.2026]** [CODE] `student/deadlines/page.tsx`, `schedule-lesson-list.tsx`, `deadlines-calendar.tsx`, `schedule-next-up.tsx`, `lib/open-lesson.ts`

**1. The list.** `ahead = [...mine, ...open]` (each by time); `parts = scheduleListParts(ahead, "STUDENT", dict.schedule.sections)`, counted
on the whole `ahead`, not on what is left after the chosen day.

| Case | What stands where |
|---|---|
| own ahead, others ahead | under the month (phone) / in the right panel (tablet): ONE card, `ListCardTitle` «Мои занятия», its rows, `ListCardTitle` «Можно записаться», its rows |
| only own ahead | one card without titles |
| CORRECTION (102 · 1.9, 4.11), every row of this table | the list leaves nothing out, whatever day is chosen; his homeworks still to do stand among his lessons, «Мои занятия и ДЗ» / «Сроки ДЗ», on a phone with `openFirst` in a card of their own under the month |
| no own ahead, others are (`openFirst`) | phone: above the month, whole (the chosen day included), titled «Можно записаться»; nothing under the month. Tablet: the same list in the right panel |
| others ahead, but every one is full or declined | the second title is «Открытые занятия» (`sections.open`) |
| everything left is on the chosen day | no list at all (the day panel has it) |
| nothing ahead, a card on top is shown (`nextUpShown`) | no list: the top card says «Занятий впереди нет» |
| nothing ahead and no card on top | a card with one line `schedule.empty.student` «Впереди занятий нет. Открытые, на которые можно записаться самому, появятся здесь.» (never a hint, 96 R22) |

`nextUpShown = pickNextLesson(own, now) !== null || pickNextDeadline(items, now) !== null`. The titles have no counts.

`study/schedule-model.ts`: `studentScheduleLayout(sections, selectedKey, zone, { nextUpShown, texts })` →
`{ openFirst: boolean; parts: ScheduleListParts; list: ScheduleLessonDto[] | null; empty: boolean }` (`list: null` = draw no list). ✗
`ScheduleListEmpty`, `ScheduleListBelow`.

**2. A row** (`study/schedule-lessons.tsx` `ScheduleLessonRow`). The left column, top to bottom: **day**, time, duration. CORRECTION (102 · 6.1, 3.3): the day at its first row in the part alone, the end «до 18:25» in the place of the duration, also spoken.
   - Day: «Сегодня» / «Завтра» / «Пт, 18 дек.» — ★ `lessonRowDay(startsAt, now, locale, labels, zone)` (§2.13), first letter
     capital, `captionStrong`, `textStrong`, one line. ★ prop `day?: string`; the day panel does not pass it.
   - Width of the column: 88 with a day (`sizes.control.lg + space.xl + space.md`), 64 without, both through `widthForText`.
   - Title `keepTimes(lesson.nameNearTime)`; an auto-titled lesson is «Математика».
   - Caption and seats: `lessonRowFacts`, plus ★ option `ownSaid`. **[DECISION — here]** The student's own state («Ты в списке» green for an open lesson,
     «Назначено учителем») heads the caption **unless the row stands under «Мои занятия»**; beside a running lesson it
     follows the state: «Идёт сейчас · Ты в списке». The site's row always has this badge; the app had dropped it because
     the list title said so, and the day panel and the untitled list have no title. This is what testers stumbled over: «чужое
     принимали за своё».
   - Accessible name: day, time, duration, `nameNearTime`, meta, badge.
   - ✗ `useDayHeading`, `groupByDay`, the hint under the title.

**3. The day panel** (`study/schedule-day-panel.tsx`). ✗ the captions «Занятия» and «Дедлайны по ДЗ» (`calendar.{lessonsTitle, deadlinesTitle}`); the last lesson row keeps its hairline when
homeworks follow. `study/day-homeworks.tsx`: a done homework has no caption («3/3» says it); «выполнено» stays in the
accessible name.

**4. The lesson sheet** (`study/schedule-lesson-sheet.tsx`): title = `lesson.nameNearTime` (the line under it says when). The question about
cancelling keeps the full `title`.

**5. The cards on top** (`study/schedule-next-up.tsx`, also on «Обзор»):

| Card | Target |
|---|---|
| lesson ahead | title `lesson.nameNearTime`; the one after it `following.nameNearTime`; `topicsBeyondTitle(lesson.nameNearTime, …)`. No word above it. «Идёт сейчас» and the other words of an open lesson stay |
| lesson running | ✗ `noteLive` in the accessible name (the time range says it) |
| no lesson ahead | ✗ the line «Следующее занятие»; title «Занятий впереди нет»; hint: ★ prop `canSignUp` (= `sections.open.length > 0`) → `noLessonHint` «Запишись на открытое занятие ниже — оно появится здесь.», else `noLessonNoOpenHint` «Когда появятся открытые занятия, на них можно будет записаться на этой странице.» |
| nearest deadline | ✗ the line «Ближайший дедлайн» on both variants; «Дедлайн прошёл» (red) stays. The accessible name keeps both words |

**6. Tablet**: two equal panels as now; the right one holds the cards on top, then the one list, flat on the panel's padding. It is never empty:
when the list is not drawn, a card on top is.

### 2.7 A number and the note (`study/note-field.tsx`, `study/number-card.tsx`, `work/homework-number-card.tsx`) [CODE] `student-single-number-card.tsx`

On its own page the number is not said again: the header names it (the site's `showNumberHeading={false}`). The card begins with the mark
— «не решено», or a dot with its word — and, when nothing is marked, with the statement; «№ 118, …» stays the accessible name.

The site dropped the words «Условие» and «Заметка» over the parts of the card. The app has no «Условие». For the note, both
places, **[DECISION — here, after the site]** (that the teacher reads the note is a consequence, and the app says it nowhere today):

- ✗ the visible name «Заметка». An empty field shows its placeholder `numberCard.notePlaceholder` «Заметка — её увидит учитель: что не понял, что
  спросить…»; one name per field (design §1a) still holds.
- Under the field one line, always as high as a caption, so nothing jumps: on the left, only when there is text, `numberCard.noteOwner`
  «Заметка, её видит учитель» (muted, one line, cut); on the right the counter (from 80 %, 94 R14) and the save state («Сохраняем…»,
  «Сохранено», `m.student.note.*`).
- ★ one component `study/note-footer.tsx` for both places; `testID`s `number-note-status`, `number-note-status-{n}` stay. The accessible
  name of the field stays `noteAria`. The editor, the queue and the errors do not change.

### 2.8 «Теория»

Already so: the title is «Теория», a card is a title. Nothing to change.

### 2.9 Exam info (`student.info`) **[DECISION — owner 23.12.2026]** [CODE] `student/info/page.tsx`, `student-exam-info.tsx`, `lib/exam-kind.ts`, `lib/exam-scores.ts`

| | Phone (from the profile) | Tablet (dock «инфа») |
|---|---|---|
| Header | `<DetailAppBar titleNode={<HeadingSwitch …/>} subtitle={meta} backTitle="Профиль" />` | `<ShellAppBar titleNode={<HeadingSwitch …/>} subtitle={meta} />` |
| Titles | `student.info.ege` «ЕГЭ» · `student.info.oge` «ОГЭ», `testID="exam-switch"` | the same |
| `meta` | `egeMeta` «Профильный уровень» / `ogeMeta` (empty in ru → no text; `subtitleRoom` keeps the height of the line, so the titles do not move under the finger) | the same |
| ✗ | `Segmented` `exam-segments`, the local state | the same |

- The open exam is in the address, `?exam=oge` (default ЕГЭ, no param): `navigation.replace({ screen: 'student.info', exam: 'oge' })`; «back»
  never walks between the two. ★ `ScreenParams["student.info"]: { exam?: "oge" } | undefined` (§3.6).
- `TaskScoringList`: the row is the tasks («№ 18 и 19») on the left and `{points} {pointsForms}` («4 балла») on the right,
  `bodyStrong`; ✗ the split by « — »; accessible name «№ 18 и 19: 4 балла». `testID` `exam-task-{points}`. The title is the site's
  `examInfo.tasksTitle` «Первичные баллы за каждое задание» (testers read «4 балла · № 18 и 19» as four for both), so
  ✗ `m.student.info.tasksTitle`.
- `scaleTitle` «Первичный балл → тестовый», `gradesTitle` «Оценка по первичным баллам» come by themselves. Titles are inside the cards — already so.
- The profile row «Баллы» and the dock label «инфа» stay.

### 2.10 Settings and sign-in [CODE] `account-settings-view.tsx`, `interface-settings-panel.tsx`, `login-form.tsx`

- The profile status card was never in the app (**already so**). The comment in `SettingsScreen.tsx` «the login and the sign-up date are
  in the account sheet» is wrong about the date: correct it.
- `settings/ProfileSection.tsx`, `PasswordSection.tsx`: ✗ the captions «Личная информация» and «Сменить пароль»: the sheet is called «Имя и пароль», the fields and the
  buttons name the rest. A `Divider` stands between the two forms. **CORRECTION to `95-sync-shell` §2.3** («above the password
  form, whose title stays «Сменить пароль»»): the notice stands above the password form, which has no title.
- `settings/AppSection.tsx`: «Напоминания» moves into its card as the first line (`sectionTitle`): without it the switches «Домашние
  задания» and «Занятия» are not clear (D1, many like fields). ✗ `captionFlush`.
- `InterfaceSection`, `LoginScreen`: already so.

### 2.11 Section titles [CODE] `components/heading-switch.tsx`, `components/lessons-section-header.tsx`

- ✗ `src/screens/shell/PlannerSegments.tsx` and its export. «Занятия» and its drafts switch through the title, as the other sections:
  `<ShellAppBar titleNode={<SectionTitleSwitch active="planner.lessons" />} />` and `active="planner.drafts"`. The registry
  already has the pair (`SECTION_SEGMENTS`). The two planner screens are changed by the lessons area.
- `screen-titles.ts`: `"planner.drafts"` → ★ `m.shell.tabs.drafts` «Черновики ДЗ» / “Homework drafts” (= `dict.planner.lessonsSection.drafts`; a test
  compares them).

### 2.12 The bell of every role **[DECISION — owner 23.12.2026]** [CODE] `student-notifications-bell.tsx`, `dashboard-realtime-listener.tsx`, `lib/notifications.ts`

| # | Present | Target |
|---|---|---|
| B1 | `listNotifications` returns the newest 20 | the newest 20, then every older unread row, at most 100 more, newest first |
| B2 | The bell of staff is read on open, after a gap and on the return | + on `notifications-changed`, for any role, **1 s** after the first event of a burst (`POLLING.bellSettleMs = 1000`); the page is not refreshed |
| B3 | A student's bell: 1.5 s after every event | unchanged |
| B4 | `NotificationsScreen.tsx` marks a row fresh by its `id` | by `id` **and** `createdAt` (★ `newsKey(item)`): the one row of a homework is raised again and again. The fill goes to every row whose key is new; the row list stays keyed by `id` |
| B5 | A tap marks the row read and opens its target | unchanged; the target of a sent solution is `teacher.student.review { studentId, assignmentId }`, which unfolds the card also among «Выполненные», scrolls to it and flashes it (`review-tab.tsx` — already so) |

Texts of the new row (`homework-submitted`), never with a zero part:

| State | Title · body |
|---|---|
| photos are attached | «Егор Лебедев прислал решение» · «ДЗ 2 · Логарифмы · 3 фото ждут проверки» |
| gender unknown | «Новое решение: Саша Ким» |
| checked | «… · автопроверка: верно — 5, неверно — 1, вам на проверку — 2» |
| the last check found no number | «… · автопроверка не нашла на фото номеров из этого ДЗ» |
| the only doubt is settled by the teacher | «ДЗ 2 · Логарифмы» |

The sheet may now hold 120 rows; they stay plain rows of its scroll.

### 2.13 Dates [CODE] `lib/time-zone.ts`, `lib/lesson-when.ts`, `lib/homework-deadline.ts`, `lib/utils.ts`

| Site | App | Notes |
|---|---|---|
| `yearMatters(date, now)` | ★ `src/domain/time-zone.ts` | `YEAR_MATTERS_MS` = 300 days, both ways |
| `formatDayMonth(value, intlLocale, timeZone, now)` | ★ `src/domain/dates.ts` `formatDayMonth(value, locale, zone = DEVICE_ZONE, now = new Date())` | [MOBILE] signature: `Locale` and `DisplayZone`. «18 декабря», far: «15 октября 2025» without «г.» |
| `formatDayMonthTime(…)` | ★ `src/domain/dates.ts`, the same signature | «18 декабря, 19:00» |
| `formatLessonWhen`, `formatPastMoment`, `NearDayTexts` | ★ in `src/domain/lesson-when.ts` | the file exists: the app's own `lessonWhen` (teacher home) stays beside them, marked [MOBILE] (§7 Q4). Texts: `dict.planner.common.days` |
| — | ★ [MOBILE] `lessonRowDay(startsAt, now, locale, { today, tomorrow }, zone)` in `src/domain/lesson-when.ts` | the day of a schedule row, both schedules: `dict.schedule.calendar.{today, tomorrow}`, else the new style below with a capital first letter |
| `homeworkDeadlineText(state, texts, locale)` | ★ `src/domain/homework-deadline.ts`, 1:1 | used by staff (homework card, draft) |
| `formatDate`, `formatShortDate`, `formatDateWithTime` | ✗ from `src/domain/dates.ts` once `src/screens/teacher/card/review-logic.ts` has moved to `formatDayMonth*` | re-exports in `src/domain/utils.ts` go too |
| `groupByDay` | ✗ from `src/domain/schedule-view.ts` after both schedules have moved | |

★ styles in `renderParts` (`dates.ts`), checked against `Intl` (ru-RU / en-GB):

| Style | ru | en |
|---|---|---|
| `weekdayDayMonthShort` | пт, 18 дек. | Fri 18 Dec |
| `weekdayDayMonthYear` | сб, 15 ноября 2025 | Sat, 15 November 2025 (a comma only with the year) |
| `dayMonthShortYear` | 18 дек. 2025 | 18 Dec 2025 |

### 2.14 Links to a homework card [CODE] `lib/homework-anchor.ts`

- `src/navigation/targets.ts`: `HOMEWORK_HASH_PREFIX` → `homeworkIdFromHash` of the ported module. A broken anchor (`#homework-%`) gives the review
  list without a card (today: no target at all).
- **The same screen again.** The site stays on the open page and shows the card. In the app `navigateTo` **pushes** a second «Проверка ДЗ» when the
  bell is opened over the review of the same student, and «back» then leads to the same page. Target (`src/navigation/navigate.ts`, `case 'stack'`):
  after `closeOverlays()`, when the top route of the role's stack is the same screen with the same path params, its query params are set
  (`router.setParams`) instead of a push. So that the **same** homework can be asked for twice, the review tab drops
  `assignmentId` from its params when the flash is over, as «Теория» drops `?topic=` (`theory-link.ts`; §7 Q5).

---

## 3. Added

### 3.1 Types

| File | Change |
|---|---|
| `src/api/types/primitives.ts` | `NOTIFICATION_TYPES` += `"homework-submitted"` (staff: a student sent a homework solution; one row per homework and recipient) |
| `src/api/types/shared.ts` | `NotificationParamsByType["homework-submitted"] = { assignmentId: string; name: string; title: string \| null; order: number; topics: string; photos: number; correct?: number; incorrect?: number; uncertain?: number; nothingFound: boolean }` (the three counts are absent while no check has ended) |
| | `DashboardRealtimeEvent` += `{ kind: "notifications-changed"; occurredAt: IsoDateTime; userId: string }`; `RealtimeEvent` has seven kinds; the comments of `NotificationsResponse.notifications` and `subscribeRealtime` follow |
| `src/api/types/student-study.ts` | `ScheduleLessonDto` += `nameNearTime: string`, `autoTitle: boolean` (§7 Q1). `nameNearTime` = `lessonNameNearTime`: an auto-title without day and time («Математика»), the teacher's own title as it is. Drawn wherever the day or the time stands beside; `title` stays for sentences, dialogs, notifications and the call |
| `src/api/types/student-homework-lesson.ts` | `ActiveLessonDto` and `UpcomingLessonDto` += `nameNearTime: string` |
| `src/api/types/limits.ts` | `LIMITS.olderUnreadNotificationsReturned: 100`; `POLLING.bellSettleMs: 1000` |

No new method and no new error code. `src/api/client.ts`: the doc of `listNotifications` («newest 20 + every older unread, ≤ 100») and of
`subscribeRealtime` (delivery: `notifications-changed` only to `userId`, a DEVELOPER included). `PERSIST_BUSTER` →
`"shbz-query-v3"` (a cached schedule has no `nameNearTime`).

### 3.2 Domain modules, 1:1 with their tests

| Site | App | Remarks |
|---|---|---|
| `lib/homework-submission-notice.ts` | ★ `src/domain/homework-submission-notice.ts` | `SolutionVerdict` from `./enums` |
| `lib/homework-anchor.ts` | ★ `src/domain/homework-anchor.ts` | also used by staff links |
| `lib/exam-kind.ts` | ★ `src/domain/exam-kind.ts` | |
| `lib/exam-scores.ts` | ✎ `TaskScoringRow = { points: number; text: string }` | |
| `lib/auto-title.ts` | ✎ + `lessonNameNearTime`, `lessonRowName` | `DisplayZone` |
| `lib/open-lesson.ts` | ✎ + `ScheduleListParts`, `scheduleListParts` | |
| `lib/notification-text.ts` | ✎ + `homeworkSubmitted`, `homeworkSubmittedBody` | imports `homeworkLabelWithTopics`, `guessNameGender` |
| `lib/dashboard-refresh.ts` | ✎ the event union; `planRefresh` answers `null` by its `default` | |
| `lib/join-counts.ts` | ★ `src/domain/join-counts.ts` | not used by a screen of this file; staff |

### 3.3 Mock: the notice of a sent solution (`src/mock/rules/notifications.ts`)

`createNotifications(core, q, { emit })` gains:

```ts
/** Brings the row(s) of a homework in line with what is stored now. Never throws. */
homeworkSubmitted(assignmentId: string, news: SubmissionNews): void;
/** Removes the rows that have nothing to say any more: the homework is gone, or it has neither photos nor a DONE check. */
pruneHomeworkSubmitted(): void;
```

`homeworkSubmitted`:
1. No homework → nothing (a hand-in that comes with a cancellation does not bring the row back).
2. Recipients: the issuer, whoever he is (TEACHER or DEVELOPER); `issuedById === null` → everybody who has the student in favourites. None → nothing.
3. `waitingPhotos` = photos attached now. `checks` = the DONE checks, newest first (`createdAt`, then `id`). `lastCheck = summarizeChecks(checks.slice(0, 1))`,
   `overall = summarizeChecks(checks, markedAt)`, both `null` without checks; `markedAt` = `statusChangedAt` of the numbers with
   an UNCERTAIN verdict.
4. `params` = `{ assignmentId, name, title, order, topics, photos: waitingPhotos, ...overall, nothingFound: lastCheck !== null && foundNothing(lastCheck) }`
   (`order` = `q.homeworkOrderInTopic`, `topics` = `q.homeworkTopics(…).topicTitle`).
5. Per recipient, the row `id = "homework-submitted:{assignmentId}:{userId}"`, `submissionNoticeAction(news, { waitingPhotos, lastCheck, existing })`:
   `raise` → insert or update with the new text, `readAt: null`, `createdAt: now`; `update` → text and params only; `remove` → delete; `none`.
   `href` = `homeworkReviewHref("/teacher" | "/developer", studentId, assignmentId)` by the recipient's role.
6. `notifications-changed` to every recipient whose row changed.

| Called from | News |
|---|---|
| `uploadHomeworkPhotos`, only when at least one photo was attached, before `student-progress-changed` | `sent` |
| `deleteHomeworkPhoto`, before `student-progress-changed` | `removed` |
| `finishHomeworkCheck` (DONE only), after the student's `homework-checked` | `checked` |
| `teacherStudents.cancelHomework`, `teacherStudents.deleteStudent`, `content.deleteTopic`, after the transaction | `pruneHomeworkSubmitted()` |

A mark of the teacher does not rewrite the text: it is counted at the next news. A failed check is no news. No journal row, no limit.

- `list(userId, role)`: B1.
- `rules/realtime.ts` `shouldReceiveRealtimeEvent`: `notifications-changed` → `event.userId === viewer.id`, **before** the DEVELOPER branch. The
  teacher's focus set does not matter: the issuer hears about a student who is not his favourite.
- `src/services/realtime/`: `refresh-scheduler.ts` — this kind rings the bell after `bellSettleMs` and returns (no plan, no prefixes);
  `invalidation.ts` `STUDENT_KEYS` needs the kind with `[]`, and staff must not fall through to `STAFF_MEMBERS`.

### 3.4 Mock: names of lessons (`src/mock/context.ts`)

`ctx.titles.lessonNearTime(row)` = `lessonNameNearTime(row, dict.lessonTitle, locale, DEVICE_ZONE)`. Filled in: `members/student-study.ts` `scheduleRow`
(`nameNearTime`, `autoTitle`), `members/student-homework-lesson.ts` (active, upcoming), `members/planner.ts` (its schedule rows, by the lessons area).
`studentNames` stays `[]` for a STUDENT viewer (the site now tests it).

### 3.5 Fixtures (one bump of `FIXTURES_REVISION`, 8 → 9, for the whole sync)

Rows of `homework-submitted`, appended in `src/mock/fixtures/notifications.ts`, ids as in §3.3, params and texts computed by the rule's own pure
functions from the seeded photos and checks (so a row cannot disagree with its homework):

| Recipient · homework | `createdAt` | Read | State it shows |
|---|---|---|---|
| Анна · `hw_sasha_open` | end of its check | no | «Новое решение: Саша Ким», неверно — 2, вам на проверку — 1 |
| Анна · `hw_ilya_uncertain` | end of its check | no | own title, верно — 3, вам на проверку — 1 |
| Анна · `hw_artem_running` | last photo | no | 2 фото ждут проверки; its check ends soon after the start of the app and rewrites the row before the eyes |
| Анна · `hw_ilya_later` | end of its check | no | «автопроверка не нашла на фото номеров из этого ДЗ» |
| Анна · `hw_dasha_first` | end of its check | yes | «прислала», неверно — 1 |
| Анна · `hw_polina_limit` | last photo | yes | 10 фото ждут проверки |
| Анна · `hw_ilya_today` | last photo | yes | 1 фото ждёт проверки |
| Анна · `hw_ilya_done` | end of its last check | yes | a finished homework: the link opens the fold «Выполненные» |
| Игорь · `hw_ilya_open` | last photo | no | another teacher's homework |

Ольга gets none: the empty bell of a teacher. `coverage.ts` gets one entry `notifications.homeworkSubmitted` (at most one row per homework and recipient; the text equals the
rule's; Анна has 4 unread). `hw_maria_done3` gets no row: its own title repeats its topic.

States of the student's screens the demo already has: a lesson of two topics and an auto-title now (`les_live_igor`, Софья); extra numbers (`les_live`, Артём);
own + open lessons (Илья); only open ones (Тимур, Саша). Not reachable in the demo, tests only: «Открытые занятия» as a title,
`schedule.empty.student`, `noLessonNoOpenHint` (the dataset always has an open lesson to sign up for).

### 3.6 Navigation

- `src/navigation/routes.ts`: `ScreenParams["student.info"]: { exam?: "oge" } | undefined`; `paramsOf`, `parseAppLink`, ★ `examParam(raw)` (through
  `parseExamKind`, default → `undefined`); the route table line `/student/info ?exam=oge`; `src/app/(student)/student/(tabs)/info.tsx` reads it.
- §2.14 (`targets.ts`, `navigate.ts`). No new `NavTarget`, `ScreenId` or dock item.

---

## 4. Texts

### 4.1 Site keys of this scope (ru)

**Removed**: `login.passwordPlaceholder` · `settings.{kicker, namePlaceholder, currentPasswordPlaceholder, repeatPasswordPlaceholder, profileStatus, role,
onPlatform}` · `studentHome.{kicker, progress.solved}` · `student.{deadlines, homeworks, info, lesson, theory}.kicker` · `student.info.{title, examsExplained}` ·
`student.deadlineList.{doneBadge, progressDone, progressDoneWithMistakes, progressNotStarted, progress}` · `student.upcoming.{overdueTitle, whatsNext}` ·
`student.examInfo.{ege, oge, tablistAria}` · `student.weekly.{flame, daysShort, solvedForms, todayDone, nextGoal, week}` · `schedule.page.kicker` ·
`schedule.sections.create` · `schedule.empty.{studentMine, studentMineNoneAhead, studentOpen}` · `schedule.card.ownBadge` ·
`schedule.calendar.{belowHidden, belowAllInDay}` · `schedule.nextUp.noteLive`.

**Added**

| Key | ru |
|---|---|
| `student.info.ege` · `.oge` · `.egeMeta` · `.ogeMeta` | ЕГЭ · ОГЭ · Профильный уровень · «» |
| `student.numberCard.noteOwner` | Заметка, её видит учитель |
| `student.lessonView.summaryDoneMain` | Основные номера закрыты: {closed} из {total}. |
| `student.lessonView.extraChip` | дополнительный |
| `student.weekly.solvedTodayForms` | Сегодня сделан {n} номер / сделано {n} номера / сделано {n} номеров |
| `schedule.sections.canSignUp` · `.canLead` | Можно записаться · Можно вести |
| `schedule.empty.staffNoneAhead` · `.student` | Впереди занятий нет. · Впереди занятий нет. Открытые, на которые можно записаться самому, появятся здесь. |
| `schedule.card.releaseConfirm{Title, Text, Signups, Alone}` | staff, the lessons area |
| `schedule.nextUp.noLessonNoOpenHint` | Когда появятся открытые занятия, на них можно будет записаться на этой странице. |
| `notifications.homeworkSubmitted.{titleMale, titleFemale, titleUnknown}` | {name} прислал решение · {name} прислала решение · Новое решение: {name} |
| `notifications.homeworkSubmitted.waitingForms` | {n} фото ждёт проверки / ждут / ждут |
| `notifications.homeworkSubmitted.{checked, correct, incorrect, uncertain}` | автопроверка: {summary} · верно — {n} · неверно — {n} · вам на проверку — {n} |
| `notifications.homeworkSubmitted.nothingFound` | автопроверка не нашла на фото номеров из этого ДЗ |

**Changed**: `student.deadlines.title`, `schedule.page.title` → «Расписание» · `student.theory.title` → «Теория» · `deadlineList.metaDue`, `submissions.deadlineUntil` → «до {date}» ·
`examInfo.{scaleTitle, tasksTitle, gradesTitle, egeTasks, ogeTasks}` (§2.9) · `lessonView.summary` («Закрыто {closed} из {total}. Сдавай решение фото — …»), `summaryDone`, `extraLocked`
«Дополнительные номера откроются, когда закроешь основные» · `weekly.{dayForms (no-break spaces), noSolvedToday, goalDays, weekSolved, weekSolvedWithMistakes, weekEmpty}` (§2.2).

### 4.2 Mobile-only strings

| Key | Change |
|---|---|
| `m.shell.tabs.drafts` | ★ «Черновики ДЗ» / “Homework drafts” |
| `m.studentWork.homework.titleLoading` | ★ «Домашнее задание» / “Homework” |
| `m.student.info` | ✗ the group (its one string is the site's now) |

---

## 5. Checklist

**Shared, before the areas**
1. `sync:i18n`; no compile error is left from §1.2.
2. Domain modules of §3.2 and §2.13 with their tests; the three date styles equal `Intl` in ru and en.
3. Types of §3.1; `ScheduleLessonDto`, `ActiveLessonDto`, `UpcomingLessonDto` carry `nameNearTime` from the mock; `PERSIST_BUSTER` is v3.
4. `SectionCard` draws its title inside; `ListCardTitle` exists; `Dialog` has no `kicker`; `/dev-ui` shows both.
5. `HeadingSwitch` exists and `SectionTitleSwitch` is built on it: the four existing switches look as before.
6. `DetailAppBar` takes `titleNode` on a phone and on a tablet.

**The bell**
7. Sending photos of a homework raises one unread row at its issuer; a second photo raises the **same** row and makes it unread.
8. Another teacher gets nothing; without an issuer everybody who starred the student gets it; the developer's own homework links to `/developer/…`.
9. Deleting a photo corrects the number silently; deleting the last one removes the row unless a check is done.
10. A finished check rewrites the text; a read row becomes unread only when the teacher must decide.
11. A hand-in in parts keeps «вам на проверку» of the earlier part until that number is marked.
12. Cancelling the homework, deleting the topic or the student removes the row and rings the bell.
13. 27 unread rows: all are in the list, the counter equals their number, «Прочитать все» clears both.
14. A teacher on any screen sees the counter change within about a second, and the screen under it is not re-read; the developer gets no event of another person's bell.
15. A tap opens the card of that homework, unfolded and in view, also under «Выполненные», for the teacher and the developer.
16. The same row tapped twice in a row shows the card both times and leaves one review screen in the stack.
17. A raised row that is already in the open sheet is lit once more.

**Student**
18. «Обзор»: the week card starts with «За 7 дней …» and has no bare figure; the goal reads «Цель — N дней подряд»; «Мой прогресс» is titled inside its card; no «0/8».
19. A homework: «ДЗ 2 · Логарифмы, Дроби» in one title; one with an own title has its topics under it; a finished one says it once.
20. «Занятие»: the header has no weekday and no time; the topic is named once; an extra number says «дополнительный»; the closed main part reads «Основные номера…» with extra numbers and «Все номера…» without.
21. «Расписание»: no heading above a card, one list card with at most two titles, a day in every row, no day headings; the seven cases of §2.6.
22. In the day panel an own lesson says «Ты в списке» or «Назначено учителем»; under «Мои занятия» it does not.
23. With no own and no open lessons ahead the page says so exactly once.
24. The note field: a placeholder when empty, «Заметка, её видит учитель» when not; nothing moves when it is saved.
25. «ЕГЭ · ОГЭ» in the title on a phone and on a tablet; `/student/info?exam=oge` opens ОГЭ; «back» leads to the profile from both; «4 балла» at «№ 18 и 19».

**Settings and sections**
26. The sheet «Имя и пароль» has no captions; «Напоминания» is inside its card.
27. `PlannerSegments` is gone; «Занятия · Черновики ДЗ» is the title of both pages and fits 320 pt in at most two rows.
28. `npm run test:visual`: every screen of this file in 5 windows, no torn words (the left column of a schedule row with a large OS font).

---

## 6. Tests

### 6.1 Site tests to port 1:1

| Site | App |
|---|---|
| `homework-submission-notice.test.ts` | ★ `tests/domain-homework-submission-notice.test.ts` (without the `samePageAnchor` case) |
| `lesson-when.test.ts` | ★ `tests/domain-lesson-when.test.ts` + cases of `lessonRowDay` |
| `join-counts.test.ts` | ★ `tests/domain-join-counts.test.ts` |
| `auto-title.test.ts` (one case) | `tests/domain-auto-title.test.ts` |
| `open-lesson.test.ts` (one case) | `tests/domain-open-lesson.test.ts` |
| `time-zone.test.ts` (`formatDayMonth`) | `tests/domain-dates.test.ts` |
| `homework-deadline.test.ts` (`homeworkDeadlineText`; the comparison with `daysUntil` belongs to the lessons area) | `tests/domain-homework-deadline.test.ts` |
| `dashboard-realtime.test.ts` (one case) | `tests/mock-rules.test.ts` or `mock-shell.test.ts` (the filter) |
| `schedule-view.test.ts`, `utils.test.ts` | the cases of the removed helpers go |
| `page-scroll.test.ts` | not ported |

### 6.2 Mock and logic

- `tests/mock-shell.test.ts` (or ★ `mock-homework-notice.test.ts`): the scenarios of `homework-submission-notify.integration.ts` — recipient and link; one
  row raised; the check's summary and the read row; parts; removed photos; no issuer; a developer's homework; cancel, topic delete, student delete; 30 rows
  with 25 unread → 25 in order. Not the two-writes race.
- `tests/mock-student-work-homework.test.ts`: an upload where every photo was already attached is no news; a FAILED check is no news.
- `tests/mock-student-schedule.test.ts`: `nameNearTime` / `autoTitle` in ru and en; `studentNames` is `[]` for a student.
- `tests/shell-services.test.ts`: `notifications-changed` rings after 1 s, once for a burst, for a TEACHER; no refresh, nothing stale.
- `tests/contract-drift.test.ts`: the event union in both places. `tests/mock-fixtures.test.ts`: the new coverage entry.
- `tests/nav-targets.test.ts`: `homework-submitted` for T and D; a broken anchor. `tests/shell-routes.test.ts`: `?exam=oge`, an unknown value → ЕГЭ.
- `tests/student-study-sync.test.ts`, `student-schedule-model.test.ts`: the seven cases of §2.6; `lessonRowFacts` with and without `ownSaid`.
- `tests/student-work-sync.test.ts`: `lessonHeaderLine` (one topic, several, an own title that names the topic, extra items of another topic).
- `tests/domain-deadline-caption.test.ts`: a deadline more than 300 days away has a year. `tests/domain-exam-scores.test.ts`: `points`.
- `m.shell.tabs.drafts` equals `dict.planner.lessonsSection.drafts` in both languages.

### 6.3 Existing tests that change

After `sync:i18n` alone these fail in this scope: `streakForDay` (2 cases), `streak block (S1)` (2), `the week card (§2.7)` (2).
By behaviour: `native-tests/student-schedule.test.tsx` (`schedule-mine` / `schedule-open` → `schedule-list`, `schedule-part-own`, `schedule-part-other`),
`native-tests/student-fixes-round5.test.tsx:58` (`streak-solved-week`), `tests/mock-shell.test.ts:656` (still 20: all of Мария's rows are read).
`tests/visual/screens.mjs`: + `student-info-oge` `/student/info?exam=oge`, + `teacher-notifications` `/notifications`; the accepted layout is renewed once, after the last area (96 R44).

---

## 7. Questions for the contract author

| # | Question | Proposal |
|---|---|---|
| Q1 | How a client gets a lesson's name without its time (also «Занятия», the staff schedule, the student card, the teacher's home) | Every lesson DTO gets `nameNearTime: string` beside `title` (94 R1 stays: the server renders). Rows of staff also need `autoTitle: boolean`, and `lessonRowName` puts the student's name in place of «Математика» on the client from `{ autoTitle, nameNearTime }` and the student. One rule for all areas (the staff file proposes the same) |
| Q2 | Bumps | `FIXTURES_REVISION` 9 and `PERSIST_BUSTER` v3, once for the whole sync |
| Q3 | «No heading above a card» in other areas | Uses of `SectionCaption` on the page: `TeacherHomeScreen`, `planner/lessons/target-chooser`, `planner/drafts/draft-form`, `PlannerLessonsScreen`, `planner/schedule/schedule-lessons`, `stats/parts/block-head`, `developer/panel/{status-tab, server-monitor-block}`, `DeveloperJournalScreen` (days). Each area removes its own; K1 – K6 come first, in the shared package |
| Q4 | `src/domain/lesson-when.ts` already exists with the app's `lessonWhen` | Keep one file; `lessonWhen` goes if the teacher's home no longer uses it |
| Q5 | The same review screen opened twice (§2.14) | Navigation (shell) sets the params instead of pushing; the review tab (teacher-students) drops `assignmentId` after the flash through ★ `AppNavigation.setParams(params)`, a thin wrapper that acts only on the focused screen |
| Q6 | The left column of a schedule row (day · time · duration) is the same for students and staff | ★ `src/components/schedule-row-time/` `ScheduleRowTime { day?, time, duration }`, built in the shared package; both `ScheduleLessonRow`s use it |
| Q7 | Who removes `groupByDay`, `formatDate`, `formatShortDate`, `formatDateWithTime` | The last package, after planner and teacher-students have moved |
| Q8 | «ученик» under one's own name on the profile screen | Keep: it is one caption of the signed-in person, approved in the design doc, and the demo switches persons. The site has removed a card, not a caption |
| Q9 | The week card loses its large figure (§2.2) | Accept: the owner's rule names bare figures, and the sentence is now one short line. The alternative is to keep the figures and add «за 7 дней» to the first word |
| Q10 | A cancelled homework returns its draft (theme 2) touches `teacherStudents.cancelHomework` and the comment of `cascade.deleteHomeworkAssignment` («stale stamp») | The stamp is cleared in the same transaction by the lessons area; `ctx.notify.pruneHomeworkSubmitted()` follows after it (this file) |
| Q11 | `src/screens/teacher/students/student-summary.tsx:80` reads the removed `student.homeworks.kicker` | `m.shell.tabs.homeworks` «Домашние задания» (teacher-students) |
| Q12 | `docs/design/glass-over-paper.md` (§1a, §4, the recipe «Расписание» in §7), `docs/foundation.md`, `CLAUDE.md` still describe captions above cards, days as headings and `PlannerSegments` | The documents package of the contract changes them |
