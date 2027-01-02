# 93 — Sync with the site: student (site changes 2026-12-08 … 2026-12-21)

> CORRECTION (94 R1): no DTO carries `autoTitle` / `subject`; the mock renders every lesson `title` (`ctx.titles.lesson`) and screens show it as received, so `lessonDisplayTitle` is not called in student screens; `pendingJoinRequest` is `{ lessonId; title; startsAt }`.
>
> CORRECTION (94 R2): `ScheduleLessonDto` gains only `otherTeacherNames`, `studentNames`, `topicTitles` (all required, `[]` default).
>
> CORRECTION (94 R8): the «Доска» button is the whiteboard C3 `Button` (icon `pen`, primary without an active lesson, outline next to one) with C3's `boardLessonId` rule, not a round glass icon button.
>
> CORRECTION (94 R27): `statusMarkedAt` keeps the site's `Date` signature (`statusChangedAt: Date | null; updatedAt: Date`); callers convert ISO strings.

This file adds to `00`–`09`, `90-addendum-*`, `91-sync-student.md`, `91-sync-lessons.md` and `92-sync-contract.md`.
It covers what changed on the site for the STUDENT role between **`dbab757` (2026-12-08)** and **`af41b25`
(2026-12-21)**, and tells the implementers what to remove, change and add. It does **not** edit those files.
A line that starts with **CORRECTION to `<file>` §x** replaces a statement in that file. For the student area,
this file wins over `91-sync-student.md` and `92` wherever the two disagree.

The layout follows `docs/design/glass-over-paper.md`. This file rules behaviour, data, texts, limits and error
codes. Where the site's layout and the design doc disagree, the design doc wins. Each such case is marked
**[DECISION]**.

Markers:
- **[CODE]** — read from the site code. Paths are relative to the site repo root, which is read-only. A commit
  sha follows the path.
- **[DECISION]** — a choice made by someone. Each one names who made it: the owner (with the date the site's
  `CLAUDE.md` gives) or *this spec* (open for review).
- **[MOBILE]** — exists only in the app or the mock layer.

**Baseline.**
- The app's `src/lib/i18n/dictionaries/student.ts` is byte-identical to the site at `dbab757` (checked with
  `diff`).
- Pages in scope: `/student`, `/student/homeworks[/id[/pdf]]`, `/student/numbers/[number]`, `/student/lesson`,
  `/student/deadlines`, `/student/info`, `/student/theory`.
- API in scope: `app/api/student/**`.
- Libraries in scope: the libs those pages and routes use.
- Commits that matter here:
  - `3c60088`, `91b9ce3`, `29ce96d`, `1472c68`, `0c9b4e0` — the owner's decisions of 09.12, parts 1–4 and the
    fixes after them.
  - `b596212` — QA plus owner decisions: crop, home, schedule.
  - `0d0fa46` — PDF names and lesson dates.
  - `2b73931`, `d126460`, `63d4e00`, `fdca04a` — the QA night of 10.12.
  - `bb38e10`, `87caef3`, `fd5d1e9`, `c9df32d`, `b1d9010`, `856bb29`, `af8d8d5`, `8a6e596` — QA cycles.
  - `40ab696`, `b565544` — page transitions.
  - `89e6e26` — the audit journal.
  - `5eaade0` … `de481c9` — the whiteboard: only how the student gets into it is covered here.
- No change found in:
  - theory library data;
  - number search for the student (shell area);
  - the check queue and its state machine;
  - verdict → status mapping;
  - homework attention sort;
  - the solution file formats of `91` §2.4.

**Groups:** none. Nothing below brings them back. **Data:** mock only (§3.4 says how the mock stands in for
realtime).

### Owner decisions that apply throughout **[DECISION — owner, 09.12.2026]** (site `CLAUDE.md`)

| # | Decision | Where in this file |
|---|---|---|
| O1 | The student is addressed with «ты». The site's student texts were reworded. | §2.15 |
| O2 | It is «занятие», not «урок», everywhere the student sees it. The dock label is «занятие». | §2.2 |
| O3 | Status words everywhere: «решено / с ошибками / не решено» (`dict.status`). | §2.3 |
| O4 | The lesson auto-title is built **when shown**, in the viewer's language and time zone (`lessonDisplayTitle`, `dict.lessonTitle`). | §2.1 |
| O5 | A homework deadline shows «· осталось N дней», in a warning colour at ≤ 1 day. | §2.4 |
| O6 | Home: «решено N, с ошибками M» for the week (`mistakesThisWeek`). The streak counts teacher marks too, and the home says so. | §2.7 |
| O7 | A brand-new student (no homework, no marks) sees «С чего начать» instead of empty widgets. | §3.8 S1 |
| O8 | There is no separate progress tab: «Мой прогресс» lives on the home screen. | §3.8 S1 |
| O9 | A number without a condition points to the topic's tasks PDF (`Topic.homeworkFile`). With no file there is no phrase. This never appears on the lesson page. CORRECTION (102 · 1.7), owner 02.01.2027: with no file one line, «Условия пока нет, спроси учителя» / «Условия пока нет»; both on the lesson too | §2.5, §2.6 |
| O10 | The status hint is shown once: above the numbers on the homework card, under the number on its own page. CORRECTION (102 · 9.12): only until his first hand-in | §2.5, §2.6 |
| O11 | A homework's numbers are grouped by topic (`groupNumbersByTopic`). | §2.5 |
| O12 | The number page goes back through history. | §2.6 |
| O13 | Each solution photo is cropped before upload. | §2.12, §3.8 S8 |
| O14 | The «Расписание» lists under the calendar leave out the selected day. When the student has no lessons of their own but open lessons exist, the open lessons go above the calendar. | §2.8 |
| O15 | Cancelling a sign-up asks for confirmation. | §2.8 |
| O16 | The homework PDF is named «ДЗ 1 · Тема — до 12 декабря.pdf». CORRECTION (102 · 1.10): the first of a topic «ДЗ · Тема — …», then «ДЗ 2 · …» | §2.10 |
| O17 | API: 401 only when there is no session; the wrong role gets 403. | §3.3 (already true in the app) |
| O18 | *(15.12.2026)* The student enters the whiteboard from the «Занятие» tab while the board is open. The board reuses the photo-crop dialog for PDF pages. | §2.9, §3.8 S8 |

---

## 1. Removed

| # | What is gone on the site | Evidence [CODE] | Mobile consequence |
|---|---|---|---|
| R1 | Student dictionary keys that were removed or renamed (full table in §3.6.1) | `lib/i18n/dictionaries/student.ts` @ `3c60088`, `b596212`, `2b73931`, `bb38e10` | After `npm run sync:i18n` the app does not compile until every use moves (`lesson-waiting.tsx`, `streak-model.ts`, `grade-list.tsx`, `ShellActions.tsx`) |
| R2 | `dict.apiPlanner.lessons.autoTitle` / `.subjects` moved to the new `dict.lessonTitle.{autoTitle,subjects}` | `lib/i18n/dictionaries/api-planner.ts`, `ru.ts` @ `91b9ce3` | `src/mock/fixtures/builder.ts:242` breaks. Read `getDictionary("ru").lessonTitle` instead; the ru texts are the same, so stored titles do not change |
| R3 | «Урок» as the name of the student's lesson (tab, cards, buttons, notes) | `ru.ts` `nav.student.lesson: "занятие"`; `schedule.ts` `goToLesson` / `nextUp.enter` «Перейти к занятию» | §2.2 |
| R4 | Status words «Решен с первого раза / Исправлен после самопроверки / Нужна помощь преподавателя» and «Решил / Решил с ошибками / Не решил» | `ru.ts` `status.*`, `progress.statuses` @ `3c60088` | §2.3 |
| R5 | A lesson title snapshot shown as stored: a Russian student used to see «Maths, Wednesday 10:18» | `lib/auto-title.ts` @ `91b9ce3`, `2b73931` | §2.1 |
| R6 | The fixed link «← К моим ДЗ» on the number page | `app/(dashboard)/student/numbers/[number]/page.tsx` @ `3c60088` (`HistoryBackLink`) | §2.6 |
| R7 | A 404 for a cancelled or foreign homework | `app/(dashboard)/student/homeworks/[assignmentId]/page.tsx` @ `d126460` → `redirect("/student/homeworks?gone=1")` | §2.5 |
| R8 | «Закрыто 0 из 0 … Сдавай решение фото» on a lesson with no items | `components/student-lesson-view.tsx` @ `fdca04a` | §2.9 |
| R9 | The «Выбрать файл» button on the homework photo drop zone, and the camera button on mouse devices | `components/student-homework-photos.tsx` @ `c9df32d` | none: the app opens the camera / gallery sheet (`use-photo-source.tsx`) |
| R10 | `goalHint` with `{days}` and `daysToGo` («ещё N дней») in the week card | `student.ts` `weekly.*` @ `3c60088` | §2.7 |
| R11 | `loading.tsx` skeletons of `/student` and `/student/deadlines` | `40ab696` | none: the app keeps its own skeletons |
| R12 | Teacher chart helpers of `lib/progress-timeline.ts` (`buildTeacherProgressTimeline`, `buildProgressTimelineView`, `buildTimelineChartGeometry`) | `be4613c`, `3c60088` | not a student matter: the stats and teacher areas decide (§4) |
| R13 | «Решено {solved} из {total}» in the schedule's «Ближайший дедлайн» | `schedule.ts` `nextUp.deadlineProgress` @ `bb38e10` | it now reads «Выполнено …» (green and yellow), the same as the homework card |

**CORRECTION to `00-unified-contract.md` §1.4.3 / `91-sync-student.md` §3.1:** lesson titles reach the student
as `title` + `autoTitle` + `subject` (§3.1). The client renders them with `lessonDisplayTitle`. The client
never shows `title` of an `autoTitle` lesson as it is.

---

## 2. Changed

### 2.1 Lesson titles are built when shown **[CODE]** `lib/auto-title.ts` (`lessonDisplayTitle`) @ `91b9ce3`; `lib/platform-data.ts` `getStudentLiveLesson`; `lib/open-lessons-data.ts`

- `lessonDisplayTitle(lesson, texts, locale, zone)`:
  - returns `lesson.title` unless `lesson.autoTitle` is true and `kind !== "HOMEWORK"`;
  - otherwise returns `lessonAutoTitle({subject, startsAt}, dict.lessonTitle, locale, zone)`.
  - The subject falls back to `MATH`.
  - Without `startsAt` it returns the subject alone.
  - Port: §3.5.
- Every place where a student reads a lesson title uses it:
  - the home next-up card and its «Потом:» line;
  - «Расписание»: rows, sheet, next-up card, cancel-confirm text;
  - the «Занятие» tab: active header, waiting card, join-pending card;
  - local lesson reminders (`src/services/notifications/reminders.ts`, services layer);
  - notifications (shell area: `lessonTitleParam`).
- The display zone is `useI18n().zone`.
- **[MOBILE]** The mock still stores `Lesson.title` as a Russian snapshot made with `SCHOOL_ZONE`, for the
  journal and PDFs. That snapshot is never shown to a student when `autoTitle` is true.

### 2.2 «Занятие» instead of «урок» **[DECISION — owner, 09.12.2026]**

Site texts arrive through `sync:i18n`. The mobile-only strings to reword, ru and en, are below. In en the word
stays «lesson».

| File | Keys | New ru |
|---|---|---|
| `src/i18n/mobile/student.ts` | `home.lessonNow`, `lessonToday`, `lessonTomorrow`, `lessonOn`, `lessonA11y` | **removed** with the lesson line (§3.8 S1). The next-up card uses `dict.schedule.nextUp.*` |
| `src/i18n/mobile/student-work.ts` | `lesson.startsSoon`, `lesson.plan`, `lesson.refreshFailed` | «Занятие начинается…», «План занятия», «Не удалось обновить занятие. Показываем сохранённые данные.» |
| `src/i18n/mobile/shell.ts` (shell area) | `tabs.lesson`, `reminderLessonHint`, `lessonSoonTitle`, `lessonStartTitle` | «Занятие», «За 10 минут до занятия и в момент начала.», «Занятие через 10 минут», «Занятие началось» |

Comments that call the tab «Урок» are renamed with the strings. The tab keeps the icon `presentation`.

### 2.3 Status words **[DECISION — owner, 09.12.2026]** `ru.ts` `status`, `studentHome.progress.statuses`, `progress.statuses`

| Status | Site `dict.status[s].label` | Site short | Today in `m.common.statuses` |
|---|---|---|---|
| GREEN | решено | Решено | решил сам |
| YELLOW | с ошибками | С ошибками | исправил |
| RED | не решено | Не решено | нужна помощь |
| none | не отмечено | Без отметки | не отмечено |

**[DECISION — this spec, shared]** `m.common.statuses` takes the site words:
- `label`: «решено / с ошибками / не решено / не отмечено»;
- `group`: «Решено / С ошибками / Не решено / Не отмечено»;
- en: «solved / with mistakes / not solved / not marked».

Reason: the owner's site decision (09.12) is newer than the mobile wording (23.11), and the same person
decided both.

The design doc's words «решил сам / исправил / нужна помощь» in §2, §6 and §7 follow:
- `NumberStatusMark` spells out RED as «не решено».
- The icon names `check` / `rotate-ccw` / `x` stay. CORRECTION (102 · 2.11): yellow is `check-line`; `rotate-ccw` is «Сбросить» alone.

This is a shared change (common + design doc). The reconciler applies it once for all areas.

### 2.4 Deadlines: days left, urgent colour, mistakes **[CODE]** `lib/homework-deadline.ts` `homeworkDaysLeft` @ `3c60088`; `components/homework-days-left.tsx`; `components/deadline-list.tsx`; `lib/student-deadline-groups.ts` @ `d126460`

1. `homeworkDaysLeft(deadlineAt, now, zone, isCompleted)` gives:
   - `{days, urgent: days <= 1}`;
   - `null` for a completed or overdue homework.

   The site writes «срок сегодня» / «осталось N дней» (`dict.student.daysLeft.today` / `.forms`). When urgent,
   that text is yellow and semibold.
2. **[DECISION — this spec]** Row captions keep `deadlineCaption`:
   - Its wording is already relative: «сегодня до 23:59», «завтра до 23:59», «до пятницы», «до 20 декабря» (CORRECTION
     26.12.2026: «до» in every form; «новое · сегодня, 20:00» read as the time it was set). It
     carries the same fact as «осталось N дней» in fewer words (design §1a).
   - `deadlineCaption` gains `urgent: boolean`, equal to `homeworkDaysLeft(...)?.urgent === true`. An urgent
     caption is drawn in `theme.status.YELLOW.text`, which follows the owner's «цвет предупреждения».
   - Overdue stays red (`attention`).
   - The literal `daysLeft` text goes into the row's `accessibilityLabel`.
   - Yellow is used here outside a number status on purpose, as an attention label (design §1 rule 3). Flagged
     in `conflicts`.
3. `HomeworkDeadlineSummary` and `HomeworkSummaryDto` gain `mistakesCount` (YELLOW numbers, part of
   `solvedCount`). In the site's lists:
   - «Выполнено 2 из 3 · с ошибками: 1» (`deadlineList.withMistakes`, `homework.withMistakes`,
     `submissions.withMistakes`);
   - a finished homework shows «Выполнено · с ошибками: N» (`deadlineList.progressDoneWithMistakes`).

   `mapStudentHomeworksToDeadlineItems` adds `mistakesNumbers = min(mistakesCount, solvedCount)`.

   **[DECISION — this spec]**:
   - Rows keep their one figure on the right («2/3», design §1a). The mistakes count goes into the row's
     `accessibilityLabel` only.
   - The homework card's status bar already shows the yellow share.
   - On the homework detail, «с ошибками: N» is one muted line under the status bar, shown only when N > 0.
     That screen is opened for exactly this fact.
4. «Расписание» → «Ближайший дедлайн» progress reads `dict.schedule.nextUp.deadlineProgress` «Выполнено {solved}
   из {total}», counting green + yellow (`bb38e10`).
5. When no homework was ever issued (`deadlines.length === 0`), the deadline half of the next-up card shows
   `nextUp.noHomeworkYetTitle` «ДЗ пока не выдавали», not `noDeadlineTitle`.

### 2.5 Homework detail (`student.homework`) **[CODE]** `app/(dashboard)/student/homeworks/[assignmentId]/page.tsx` @ `3c60088`, `d126460`; `components/student-single-number-card.tsx`; `lib/homework-topics.ts`

1. **Gone homework.**
   - `getHomework` rejects `404 homeworkNotFound`. The code and status are unchanged.
   - The screen no longer shows a not-found state. It **replaces** itself with `student.homeworks {gone: true}`.
   - The list shows a dismissible `Notice` with `dict.student.homeworks.gone` («Этого ДЗ больше нет: учитель
     его отменил.»).
   - Covers a notification link to a cancelled homework, and a homework cancelled while it is open (a realtime
     re-read answers 404).
2. **Deadline.**
   - The site writes «до 14 декабря 2026 г., 23:59» (`submissions.deadlineUntil` lost its trailing « · »),
     plus days left.
   - The app keeps `deadlineCaption` in the `NumbersOverview` aside (§2.4).
   - Overdue and not done: a red «просрочено …» aside. `dict.student.homework.overdueStillOpen` goes into the
     screen's one `<Hint>`.
3. **Links of the top line.**
   - The site has «N номеров» (anchor) · «Скачать задания» · «Теория по теме» / «Теория: {topic}».
   - **[DECISION — this spec]** The app has header icon buttons:
     - `download` — exists: the tasks PDF.
     - **new** `book-open` with the label `homework.theory`. It shows when at least one topic of the homework has
       a theory file (`number.topicTheoryFile !== null`).
       - One such topic: the tap opens `student.theory {topicId}`.
       - Several: it opens an action sheet with one row per topic (`homework.theoryForTopic`), main topic
         first, in the order of `assignmentTopics`.
   - The number count stays in `NumbersOverview`.
4. **Status hint once.**
   - `dict.student.homework.statusHint` («Отметки ставит автопроверка по фото, учитель может их поправить.»)
     is the screen's `<Hint>` above the numbers, when there is no overdue hint. With an overdue hint, the
     overdue one wins: one hint per screen. CORRECTION (102 · 9.12): it stands only until his first hand-in, while something here is his to hand in.
   - The selected-number card no longer repeats it (`homework-number-card.tsx:92` goes).
5. **Grouping by topic.**
   - The site groups the numbers with `groupNumbersByTopic(assignment.topicId, numbers)`: main topic first, then
     topics in order of appearance, with a topic kicker when there are two or more groups.
   - **[DECISION — this spec]** The app keeps the many-numbers rule (design §1 rule 5):
     - The tile row and the «Все номера» sheet order numbers by `groupNumbersByTopic` inside each status group.
     - The selected-number card shows the topic title as its caption when the homework has 2+ topics.
6. **Condition in the PDF.**
   - Applies when a number has no condition (`conditionLatex` empty after trim) and `number.topicTasksFile` is
     not null.
   - The card shows one pressable line: `format(dict.student.numberCard.conditionInPdf, {link:
     dict.student.numberCard.conditionPdfLink})` → «Условие — в PDF заданий темы», icon `file-text`.
   - A tap opens the file viewer with that `StoredFileRef`.
   - With no file: nothing (no phrase). CORRECTION (102 · 1.7): one line in its very place, «Условия пока нет, спроси учителя»; of a counted number, or of one nobody has set, «Условия пока нет».
   - Not on the lesson tab (`lesson-item-card.tsx` stays as it is). CORRECTION (102 · 1.7): there too; the app reads the page of that number to learn whether its topic has the PDF.
7. The number sign is `dict.common.numberSign` («№ {n}» / en «No. {n}») wherever a site text composes it.
   `m.*` strings that hard-code «№» keep their own en wording.

### 2.6 Number page (`student.number`) **[CODE]** `app/(dashboard)/student/numbers/[number]/page.tsx` @ `3c60088`; `components/student-single-number-card.tsx` @ `2b73931`, `29ce96d`; `lib/char-counter.ts`

1. **Back.**
   - The site uses `HistoryBackLink` with the label `dict.student.number.back` «← Назад» and a fallback to
     `/student`.
   - The app: `DetailAppBar backTitle={m.common.back}` (no arrow: the bar draws the chevron) instead of
     `m.shell.tabs.homeworks`.
   - `useAppNavigation().back()` already falls back to the role home.
2. **Tasks PDF.** `topic.tasksFile` (new, §3.1) drives the «Условие — в PDF заданий темы» line (§2.5 item 6).
3. **Status hint.** The site shows `numberCard.statusHint` under the number on this page. In the app it is the
   page's `<Hint>` under the status (unchanged position, now the only one). CORRECTION (102 · 9.12): a plain line, only until his first hand-in and at a number that is still to be handed in.
4. **Note, «Сохранено».**
   - The saved state stays until the next edit, with `role="status"`.
   - In the app, `use-note-editor.ts` drops the `savedFlash` timeout: status `saved` persists until the next
     keystroke.
5. **Note, counter.**
   - `isCharCounterVisible(length, 240)` is true when less than 20 % of the limit remains. That is the design's
     «counters appear when 80 % is used».
   - The text is «{length} / 240» (`charCounterText`), drawn muted under the field.
   - Port `src/domain/char-counter.ts` (shared).

### 2.7 Week card (streak) **[CODE]** `lib/student-streak.ts` @ `3c60088`; `lib/progress-timeline.ts`; `components/student-weekly-activity.tsx` @ `3c60088`, `bb38e10`

- **Data.**
  - `TimelineEntry` gains `yellowCount?: number`. The timeline counts YELLOW marks per day.
  - `buildStudentStreak` gains `mistakesThisWeek` = the sum of `yellowCount ?? 0` over the last 7 entries.
  - `solvedThisWeek` still counts green + yellow.
  - `statusMarkedAt(row)` gives the date of a mark: `statusChangedAt`, else `updatedAt` when a status is set.
    The mock's timeline uses it.
- **Site texts.**
  - `weekly.goalDays` «до {days} подряд»: the next threshold of the flame colour. It replaces `daysToGo`.
  - `goalHint` (no params) «Тогда огонёк сменит цвет».
  - `keepAlive` (streak > 0) / `igniteToday` (streak 0), shown while `solvedToday === 0`. CORRECTION (102 · 5.6): the app says `m.student.home.keepAliveNew` / `igniteNew`, «Реши новый номер — огонёк не погаснет / загорится».
  - `teacherMarksCount` «Засчитываются и отметки учителя», always shown.
  - Week summary: `weekEmpty` / `weekSolved {solved}` / `weekSolvedWithMistakes {solved: solvedThisWeek −
    mistakes, mistakes}`.
- **[DECISION — this spec]** App layout (`study/week-card.tsx`, `streak-model.ts`):
  - **Figures.**
    - Main figure: `solvedThisWeek − mistakesThisWeek`, labelled with `dict.studentHome.progress.statuses.GREEN`
      («решено»).
    - A second, muted figure `mistakesThisWeek` labelled `…statuses.YELLOW` («с ошибками»), only when it is > 0.
  - **Today line.**
    - While nothing is closed today, one muted line: `keepAlive` or `igniteToday`. This is the owner's
      always-on line, kept as the card's only sentence.
    - Otherwise the goal chip: `goalDays`, or `maxColor` at the top tier.
  - **Hints.** `teacherMarksCount` and `goalHint` go into the screen's `<Hint>` and the chip's
    `accessibilityLabel`.
  - **Accessibility.** The card's `accessibilityLabel` is the site's week sentence (`weekSolved*` /
    `weekEmpty`).
  - `WeeklyCopy` drops `daysToGo` / `weekSummary`. `m.student.home.weekA11y` is removed (the site sentence
    replaces it).

### 2.8 «Расписание» (`student.deadlines`) **[CODE]** `app/(dashboard)/student/deadlines/page.tsx` @ `91b9ce3`, `fdca04a`; `components/deadlines-calendar.tsx`; `components/schedule-lesson-list.tsx` @ `b596212`; `components/lesson-start-watcher.tsx`; `lib/schedule-view.ts`

1. **Sets.**
   - `own` = `lessons.filter(enrolled)`.
   - `upcoming` = status ≠ FINISHED.
   - `mine` = upcoming ∩ enrolled.
   - `open` = upcoming, not enrolled, and either `status === "PLANNED"` or `signup ∈ {request, requested,
     declined}`.

   These are unchanged from `91` §3.7.
2. **Open lessons first.** When `mine.length === 0 && open.length > 0` (`openFirst`), the «Открытые занятия»
   section (title `schedule.sections.open · N`) is rendered **above** the month card. It is not repeated below.
3. **Lists under the month leave out the selected day.**
   - `withoutSelectedDay(list, selectedKey, zone)` gives `{rest, hidden}`. Lessons of the chosen day are already
     inline under the month.
   - `hidden > 0 && rest > 0`: `schedule.calendar.belowHidden` goes into the screen's `<Hint>`.
   - `rest.length === 0 && hidden > 0`: the section's empty line is `calendar.belowAllInDay`.
   - Applies to «Мои занятия», and to «Открытые» when it is not `openFirst`.
4. **«Мои занятия» empty line.**
   - `own.length > 0`: `schedule.empty.studentMineNoneAhead` («Впереди своих занятий нет — запишись на открытое
     занятие.»).
   - Otherwise: `schedule.empty.studentMine` (reworded).
5. **Cancel confirmation.**
   - «Отказаться» in the lesson sheet opens a `Dialog`:
     - title `card.cancelConfirmTitle`;
     - text `format(card.cancelConfirmText, {title: lessonDisplayTitle(...)})`;
     - confirm `card.cancel`, destructive;
     - dismiss `card.cancelConfirmKeep`.
   - Only after confirm does `cancelLessonSignup` run.
6. **Self-refresh at the next change.**
   - `nextScheduleChangeAt(lessons, now)` gives the next start or end of a lesson that is not FINISHED.
   - At that moment the screen re-reads `getSchedule`. «Записаться» becomes «Попроситься», «Отказаться»
     disappears, «Идёт» becomes «Прошло».
   - §3.4 R-RT1.
7. **Texts.**
   - `card.enrolledBadge` «Ты в списке».
   - `legendMineStudent` «Твоё занятие» (a11y only, no legend).
   - `card.goToLesson` / `nextUp.enter` «Перейти к занятию».
   - `card.actionFailed` / `networkError` reworded.
   - `calendar.dayWithWeekday` «{date}, {weekday}» for the selected-day heading under «Сегодня/Завтра».
   - `calendar.selectedAnnounce` «Выбрано: {day}» is announced with `AccessibilityInfo.announceForAccessibility`
     when a day is chosen.
8. **Next-up card** (top of the screen, `variant "full"`):
   - The title is `lessonDisplayTitle`.
   - New line: the topics of the student's own lesson — `nextUp.topicOne` «Тема: …» / `topicsMany` «Темы: …»,
     from `topicTitles`. Never numbers.
   - Deadline half: §2.4 items 4–5.

### 2.9 «Занятие» tab (`student.lesson`) **[CODE]** `app/(dashboard)/student/lesson/page.tsx` @ `91b9ce3`, `2b73931`, `87caef3`, `de481c9`; `components/student-lesson-view.tsx` @ `fdca04a`; `lib/lesson-finalize.ts` @ `63d4e00`

1. **Waiting for the next lesson** (`upcoming` and no `active`):
   1. Line 1, `nextLessonLine`:
      - `student.lesson.nextLessonToday` «Следующее занятие — сегодня, {time}»;
      - `nextLessonTomorrow`;
      - `nextLesson {date}` with «сб, 12 декабря, 11:00».

      Today and tomorrow are counted by `dayOffset` in the display zone.
   2. Line 2: `lessonDisplayTitle` · leaders (`leadOne` «ведёт {name}» / `leadMany` «ведут {names}»).
   3. Line 3: topics (`dict.schedule.nextUp.topicOne` / `topicsMany`).
   4. Line 4: `opensBefore {minutes: 5}`.
   5. A link button `openSchedule` «Расписание» → `/student/deadlines`.

   `student.lesson.upcoming` is gone.
2. **No lesson** (neither): title `noLessonTitle`, line `noUpcoming`, `openSchedule`. When the student's board is
   open, a board button (item 5).
3. **Join pending:** `format(joinPending, {title: lessonDisplayTitle(pendingLesson)})`.
4. **Active lesson.**
   - Title: `lessonDisplayTitle(active)`.
   - Meta `activeLessonMeta`: (`liveUntil {time: end}` while `start ≤ now < end`, else `timeRange {start, end}`)
     joined with « · » to the leaders.
5. **Board entry** **[DECISION — owner, 15.12.2026]**:
   - A primary «Доска» button with icon `pen`, label `dict.whiteboard.open`.
   - It shows while the student's board is open: `whiteboardPhase(lesson, now) === "open"`, from −30 min to
     end + 60 min.
   - The lesson comes from `getStudentOpenBoardLessonId`.
   - It leads to `/board/{lessonId}`.
   - The board area owns the screen and the data field. §3.2 note.
6. **Summary bar** (`student-lesson-view.tsx`):
   - No summary at all when the lesson has no items (R8).
   - When every main-part item is closed: `lessonView.summaryDone` «Основная часть закрыта», instead of the
     counter.
7. **A finished lesson reaches the student.**
   - The early «Завершить» and the automatic finalisation now publish `lesson-activity` with `studentId` to
     **every participant**.
   - Their tab closes by itself, and their results («не успел» / «не решил») appear without a reload.
   - Mock: §3.4 R-RT2.

### 2.10 Homework PDF file name **[CODE]** `lib/homework-pdf-name.ts` @ `0d0fa46`, `3c60088`; `app/(dashboard)/student/homeworks/[assignmentId]/pdf/route.ts`

- `homeworkPdfFileNames({title, deadlineAt, createdAt, timeZone}, answersOnly)` gives `{ascii, utf8}`.
- utf8 format:
  - `«{safeFileTitle(title) || "ДЗ"}{ — до 12 декабря}.pdf»`;
  - the date is always in ru, in the downloader's zone;
  - answers: `«Ответы — …»`.
- ascii: `dz-do-YYYY-MM-DD.pdf`, or `dz-{Moscow day of createdAt}.pdf` without a deadline. Answers:
  `otvety-dz-…`.
- `safeFileTitle` strips `\ / : * ? " < > |` and control characters, collapses spaces, cuts leading dots and
  caps the result at 120 characters plus «…».
- **[DECISION — this spec]** The app's `DownloadedFile.name` is the **utf8** name. With `format: "html"` the
  extension is swapped to `.html` **[MOBILE]**.
- The title is the homework label: `homeworkLabel` («ДЗ 1 · Тема», or the teacher's own title; CORRECTION (102 · 1.10): the first of a topic «ДЗ · Тема»).
- The teacher area's `teacherStudents.downloadHomeworkPdf` uses the same helper with `answersOnly`.

### 2.11 Exam info (`student.info`) **[CODE]** `lib/exam-scores.ts` @ `87caef3`; `components/student-exam-info.tsx`; `app/(dashboard)/student/info/page.tsx`

- `GradeRow` gains `max: number`, the top of the range: 31 / 21 / 14 / 7.
- The points word agrees with `max`: `plural(locale, row.max, dict.student.examInfo.pointsForms)`. It replaces
  `examInfo.points` (removed). Example: «15–21 балл».
- New threshold line: `format(examInfo.threshold, {primary, secondary})` for `EGE_PROFILE_MIN_PRIMARY`.
- `dict.student.info.examsExplained` is the page meta. It is empty in ru. Render it only when it is not empty.
- `src/domain/exam-scores.ts` and `study/grade-list.tsx` / `exam-section.tsx` follow.

### 2.12 Solution photos **[CODE]** `components/student-homework-photos.tsx` @ `c9df32d`, `b1d9010`; `components/lesson-photo-picker.tsx`; `components/photo-crop-dialog.tsx`, `lib/photo-crop.ts` @ `b596212`

1. **Crop before upload.**
   - Every picked or shot photo goes through the crop queue before it is prepared and uploaded. This holds for
     homework and for lesson items.
   - Each photo gets three choices:
     - «Готово» — crop and/or rotate;
     - «Без обрезки» — keep the original;
     - cancel — do not add this photo.
   - An untouched frame with no rotation sends the original (`isUntouchedCrop`).
   - PDFs, unsupported files and photos beyond the free room skip the crop (`cropQueuePlan`).
   - The component and geometry are in §3.5 and §3.8 S8.
2. **One upload at a time.**
   - The site chains uploads and counts `photos + inFlight` against the limit.
   - The app already blocks «add» while an upload runs (`homework-photos-block.tsx` `addBusy`). No change.
     `free` stays `max − photos − pending`.
3. **A11y names.** The picker sheet rows take `dict.student.photos.takePhotoAria` / `pickAria`. The camera
   screen's title is `photos.cameraTitle`. These replace `photos.inputAria` (removed).

### 2.13 Notifications the student receives (shell area renders them) **[CODE]** `lib/notification-text.ts`, `lib/lesson-schedule-notice.ts`, `lib/lesson-schedule-notify.ts`, `app/api/teacher/lessons/[lessonId]/join-requests/[requestId]/route.ts`

New types and bodies. They are listed here so the student mock produces them; the text belongs to the shell's
`src/domain/notification-text.ts`.

| Type | Params | When | Target |
|---|---|---|---|
| `lesson-scheduled` (new) | `title`, `autoTitle`, `subject`, `startsAt`, `variant?: "moved"` | a lesson the student takes part in was scheduled or moved (`lessonScheduleNotice(input, now)`, planner side) | `/student/deadlines` |
| `lesson-join-decided` (new) | `title`, `autoTitle`, `subject`, `startsAt`, `decision: "approve" \| "decline"` | the leader answered the student's join request (`planner.decideJoinRequest`) | approve → `/student/lesson`; decline → `/student/deadlines` |
| `homework-assigned` (edited body) | `addedNumbers`, `removedNumbers`, deadline change | the AI edit or a re-issue changed the homework (`editedAddedOne/Many/Count`, `editedRemovedOne/Many/Count`, `editedDeadline`) | `/student/homeworks/{id}` (direct to the card) |
| lesson titles in all lesson notifications | `autoTitle`, `subject`, `startsAt` next to `title` | — | rendered with `lessonDisplayTitle` |

### 2.14 Audit rows of the student's actions **[CODE]** `lib/audit-events.ts` `auditLessonEvent` @ `89e6e26`; `app/api/student/lesson-signups/route.ts`, `…/lesson-join-requests/route.ts`

| Method | `action` | text `key` |
|---|---|---|
| `signUpForLesson` | `open_lesson.signup` | `open_lesson.signed_up` |
| `cancelLessonSignup` | `open_lesson.signup_cancel` | `open_lesson.signup_cancelled` |
| `requestToJoinLesson` | `open_lesson.join_request` | `open_lesson.join_requested` |
| `withdrawJoinRequest` | `open_lesson.join_withdraw` | `open_lesson.join_withdrawn` |

Every row has category DATA, `targetType: "Lesson"`, `targetId` = the lesson id, `targetLabel` = `lesson.title`,
text params `{title, startsAt, name: student name}`, and `meta {lessonId, studentId}`. Write them with
`ctx.audit.write` after the store change succeeds. The journal texts (`dict.auditText`) belong to the developer
area.

### 2.15 Texts in «ты» **[DECISION — owner, 09.12.2026]**

- `dict.student.*`, `dict.apiStudent.*`, `dict.schedule.*` (student-facing lines) and `dict.studentHome.*` were
  reworded. They arrive through `sync:i18n`.
- `dict.studentHome.title` is «Твой кабинет».
- Mobile-only student strings are checked for «вы»-forms and reworded to «ты» with the same keys. In
  `src/i18n/mobile/student.ts` / `student-work.ts` today: none found apart from those in §2.2. Re-check on
  every edit.

---

## 3. Added

### 3.1 Types

```ts
// src/api/types/shared.ts
/** Streak — `shell.getStreak`. */
export type StudentStreak = {
  /* …existing… */
  /** YELLOW marks of the last 7 days (part of `solvedThisWeek`). Site `lib/student-streak.ts`. */
  mistakesThisWeek: number;
};

// src/api/types/student-study.ts
export type HomeworkDeadlineSummary = {
  /* …existing… */
  /** YELLOW numbers of the homework (part of `solvedCount`). */
  mistakesCount: number;
};

export type StudentNumberDetailResponse = {
  /* …existing… */
  topic: {
    id: string;
    title: string;
    description: string;
    /** The topic's tasks file (`Topic.homeworkFileId`); null → no «Условие — в PDF заданий темы» line. */
    tasksFile: StoredFileRef | null;
  };
};

/** One shared row for student and staff (92 R9). Fields marked (staff) are defined by the lessons sync. */
export type ScheduleLessonDto = {
  /* …existing… */
  /** Render the title with `lessonDisplayTitle` (true = «Математика, суббота 18:00» in the viewer's locale/zone). */
  autoTitle: boolean;
  subject: Subject;
  /** (staff) Leaders except the viewer; for a STUDENT viewer equal to `teacherNames`. */
  otherTeacherNames: string[];
  /** (staff) Students of an individual lesson; always [] for a STUDENT viewer and for open lessons. */
  studentNames: string[];
  /** STUDENT viewer, own (enrolled) lesson only: `lessonTopicTitles(lesson topic, own item topics)`; else []. */
  topicTitles: string[];
};

/** «Мой прогресс» (site `lib/student-progress.ts`). */
export type StudentProgressCountsDto = { green: number; yellow: number; red: number; none: number; total: number };
export type StudentProgressNumberDto = { id: string; number: string; status: HomeworkNumberStatus | null };
export type StudentProgressTopicDto = {
  id: string;
  title: string;
  counts: StudentProgressCountsDto;
  /** Every number of the topic in bank order, marked or not. */
  numbers: StudentProgressNumberDto[];
};
export type StudentProgressTopicsResponse = { topics: StudentProgressTopicDto[] };

// src/api/types/student-homework-lesson.ts
export type StudentHomeworkNumberDto = {
  /* …existing… */
  /** The number's topic tasks file (`Topic.homeworkFileId`); null → no PDF line. Never used on the lesson tab. */
  topicTasksFile: StoredFileRef | null;
  /** The number's topic theory file; non-null → the topic gets a theory link (§2.5 item 3). */
  topicTheoryFile: StoredFileRef | null;
};
// HomeworkSummaryDto extends HomeworkDeadlineSummary → gains `mistakesCount` with no further edit.

export type ActiveLessonDto = {
  /* …existing… */
  autoTitle: boolean;
  subject: Subject;
  /** Primary leader if role TEACHER, then co-leaders by join order (site `lessonLeaderNames`). */
  teacherNames: string[];
};

export type UpcomingLessonDto = {
  /* …existing… */
  autoTitle: boolean;
  subject: Subject;
  teacherNames: string[];
  /** Topic titles only — numbers are never sent before the start. */
  topicTitles: string[];
};

export type GetLessonResponse = {
  /* …existing… */
  pendingJoinRequest: { lessonId: string; title: string; autoTitle: boolean; subject: Subject; startsAt: IsoDateTime } | null;
  /** The lesson whose whiteboard is open for this student now (site `getStudentOpenBoardLessonId`); defined by the board sync. */
  openBoardLessonId: string | null;
};
```

`DownloadedFile.name` of `studentWork.downloadHomeworkPdf` follows §2.10. The type does not change.

### 3.2 ApiClient deltas (relative to `src/api/client.ts` today)

| | Member.method | Change |
|---|---|---|
| ✎ | `shell.getStreak(): Promise<StreakResponse>` | `StudentStreak.mistakesThisWeek` |
| ✎ | `studentStudy.getHomeworkDeadlines(): Promise<HomeworkDeadlinesResponse>` | items gain `mistakesCount` |
| ✎ | `studentStudy.getNumberDetail(number: string): Promise<StudentNumberDetailResponse>` | `topic.tasksFile` |
| ✎ | `studentStudy.getSchedule(opts?: Abortable): Promise<ScheduleResponse>` | rows gain `autoTitle`, `subject`, `otherTeacherNames`, `studentNames`, `topicTitles` |
| ✎ | `studentStudy.signUpForLesson` / `cancelLessonSignup` / `requestToJoinLesson` / `withdrawJoinRequest` | no shape change; write audit rows (§2.14) |
| ★ | `studentStudy.getProgressTopics(opts?: Abortable): Promise<StudentProgressTopicsResponse>` | new (below) |
| ✎ | `studentWork.listHomeworks(opts?: Abortable): Promise<GetHomeworksResponse>` | items gain `mistakesCount`; numbers gain `topicTasksFile`, `topicTheoryFile` |
| ✎ | `studentWork.getHomework(assignmentId: string, opts?: Abortable): Promise<GetHomeworkResponse>` | same; `404 homeworkNotFound` now leads to the «gone» redirect (§2.5) |
| ✎ | `studentWork.getLiveLesson(opts?: Abortable): Promise<GetLessonResponse>` | `active` / `upcoming` / `pendingJoinRequest` title fields, `teacherNames`, `topicTitles`, `openBoardLessonId` |
| ✎ | `studentWork.downloadHomeworkPdf(assignmentId: string, opts?: { format?: "pdf" \| "html" }): Promise<DownloadedFile>` | file name per §2.10 |

```ts
export interface StudentStudyApi {
  /* …existing 9… */
  /**
   * [MOBILE] `GET /student/progress-topics` · S · «Мой прогресс» on home: bank topics (bank order) in which the
   * student has at least one marked number, each with every number of the topic and the counts; [] when the
   * student has no marks. Site: `getStudentProgressTopics` (read by the page, no API route). Errors: —
   */
  getProgressTopics(opts?: Abortable): Promise<StudentProgressTopicsResponse>;
}
```

- Add `getProgressTopics: true` to `API_METHOD_TABLE.studentStudy`. The header comment changes from (9) to (10).
- The `ApiClient` doc line «02 — … (9)» becomes «(10)». The method count is 119 → 120 (this area alone).
- Query key: `qk("studentStudy", "getProgressTopics")`.
- **[DECISION — this spec]** The home screen gets its next-up lessons and the open-lesson count from the existing
  `getSchedule`, not from a new member:
  - `nextUp` = `lessons.filter(l => l.enrolled)`. `pickNextLesson` / `pickFollowingLesson` already ignore
    anything more than 20 minutes past its end.
  - `openLessonCount` = `lessons.filter(l => l.isOpen && !l.enrolled && Date.parse(l.startsAt) >= now).length`.
    Seats are not checked, as on the site (`countUpcomingOpenLessons`).
  - The site reads a narrower window (`NEXT_UP_WINDOW`: enrolled only, past 24 h ≤ 5, upcoming ≤ 5) only to
    save a query.
  - The app shares one cached `getSchedule` between home and «Расписание». `schedule-changed` already
    invalidates it.
- **Board field.** `openBoardLessonId` is named and computed by the whiteboard sync, for the board area. If that
  spec chooses another carrier (a separate member, or a field on `active`), the student tab reads that instead.
  The student area renders only the button.

### 3.3 Error codes

**No new codes for the student.** Codes the changed flows rely on:

| Code | HTTP | Methods | Dict leaf | Use |
|---|---|---|---|---|
| `homeworkNotFound` | 404 | `getHomework`, `getLatestHomeworkCheck`, `downloadHomeworkPdf`, photo methods | `dict.apiStudent.*` (unchanged) | `getHomework` → «gone» redirect (§2.5) |
| `lessonNotFound` | 404 | sign-up family | unchanged | — |
| `cancelClosed` | 409 | `cancelLessonSignup` | unchanged | the confirm dialog shows the error message inline when the start passed while it was open |
| `signupClosed` | 409 | `signUpForLesson` | unchanged | prevented by the refresh at `nextScheduleChangeAt` (§2.8) |
| `sessionExpired` | 401 | all | `dict.apiCommon.sessionExpired` | no session only (already in `src/mock/rules/auth.ts`) |
| `unauthorized` | 403 | all | `dict.apiCommon.unauthorized` | signed in with another role (O17, already in the app) |

### 3.4 Mock rules

| # | Rule | Where |
|---|---|---|
| M1 | **Lesson title fields.** Every student DTO that carries a lesson title copies `Lesson.autoTitle` / `Lesson.subject` (and `startsAt` for `pendingJoinRequest`). `title` stays the stored snapshot. | `members/student-study.ts` `scheduleRow`, `members/student-homework-lesson.ts` `getLiveLesson` |
| M2 | **`teacherNames` of the live lesson** = the primary leader if their role is TEACHER, then co-leaders by `LessonCoTeacher.createdAt`. Use `ctx.q` leaders; no developer name. | `student-homework-lesson.ts` |
| M3 | **`topicTitles`** = `lessonTopicTitles(topicOf(lesson.topicId), topics of the participant's items by order)`. Only for the student's own lesson (`getSchedule`: `enrolled`; `getLiveLesson`: `upcoming`). Never numbers. | both members |
| M4 | **`mistakesCount`** = YELLOW statuses among the homework's numbers. It is part of `solvedCount` (GREEN + YELLOW). | `getHomeworkDeadlines`, `listHomeworks`, `getHomework` |
| M5 | **Topic files on numbers.** `topicTasksFile` = `ctx.files.storedRef(topic.homeworkFileId)` or null. `topicTheoryFile` = the same for `theoryFileId`. `getNumberDetail.topic.tasksFile` likewise. The student may read both files already (`file-access`). | both members |
| M6 | **`mistakesThisWeek`.** The timeline counts `yellowCount` per day with `statusMarkedAt`. `buildStudentStreak` sums the last 7 entries. | `shell.getStreak` → `src/domain/student-streak.ts`, `progress-timeline.ts` |
| M7 | **`getProgressTopics`.** Skeleton = topics by `displayOrder` then `createdAt`, each with its numbers by `displayOrder` (all topics, no subject filter, as `getBankSkeleton`). Marks = the student's `StudentTopicNumberStatus` rows with `status !== null`. Result = `buildStudentProgressTopics(skeleton, marks)`. Role STUDENT (`ctx.auth.require(["STUDENT"])`). | `members/student-study.ts` |
| M8 | **PDF name.** `downloadHomeworkPdf` names the file `homeworkPdfFileNames({title: homeworkLabel(...), deadlineAt, createdAt, timeZone: DEVICE_ZONE}, false).utf8`, with `.html` for the html format. | `student-homework-lesson.ts` (today `dz-${mskDayKey}`) |
| M9 | **Audit.** The four sign-up methods write the rows of §2.14. | `student-study.ts` |
| M10 | **Gone homework.** A cancelled (deleted) assignment answers `404 homeworkNotFound` (unchanged). The fixture notification that points to one exists (§3.7 F9). | — |
| M11 | **Notifications** `lesson-scheduled` / `lesson-join-decided` are created by the planner members (`scheduleLesson`, `createLesson`, `decideJoinRequest`), and the edited `homework-assigned` by the homework issue rule. Listed for the planner/shell owners. | `members/planner.ts`, `rules/homework-issue.ts` |

**How the mock stands in for realtime** (there is no server push for changes driven by time):

- **R-RT1 — schedule changes at a lesson's start or end.**
  - `getSchedule` derives `status` / `signup` / `openForWork` from the mock clock at call time, as it does
    today.
  - The client keeps a timer at `nextScheduleChangeAt(lessons, serverNowCorrected)`. It uses the server-clock
    offset (`src/domain/server-clock.ts`) and caps the delay at 2³¹−1 ms.
  - When the timer fires, the client calls `refreshQueries({queryKey: qk("studentStudy", "getSchedule")})`, then
    re-arms from the new data.
  - Mounted on `student.home` and `student.deadlines`. Shared helper: §3.8 S3.
  - The 20-second `useNowTick` keeps the next-up card's phase and countdown moving between refetches, as the
    site's `TICK_MS`.
- **R-RT2 — a lesson finishes for its students.**
  - Change `src/mock/rules/lesson-finalize.ts`: after the auto-finalisation, also emit one `lesson-activity`
    `{lessonId, teacherId, studentId}` per participant. `planner.finishLesson` already does this
    (`members/planner.ts:1185`).
  - The student invalidation table re-reads `getLiveLesson` / `getLiveLessonState`; FINISHED ends the live
    screen.
- **R-RT3 — invalidation table** (`src/services/realtime/invalidation.ts`, services layer):
  - `student-progress-changed` += `key("studentStudy", "getProgressTopics")`;
  - `lesson-activity` += `key("studentStudy", "getSchedule")` (home's next-up card);
  - `topic-content-changed` already covers all of `studentStudy`.
  - The bell already refetches on every delivered event, which matches the site's new student rule (`lesson-activity`
    of the student and `schedule-changed`).
- **R-RT4 — the «Занятие» tab** keeps its existing timer at `lessonOpensAt(upcoming.startsAt)`. That is the
  site's `LessonStartWatcher` plus `autoRefresh`.

### 3.5 Pure helpers to port into `src/domain` (1:1, with the site tests)

Every helper takes a `DisplayZone` (`DEVICE_ZONE` by default) wherever the site takes `timeZone: string`.
Moscow-only rules keep `SCHOOL_ZONE`.

| Site file | Mobile file | Exports (signatures) |
|---|---|---|
| `lib/auto-title.ts` | `src/domain/auto-title.ts` (+) | `export type LessonTitleTexts = { autoTitle: string; subjects: LessonSubjectLabels }`; `export function lessonDisplayTitle(lesson: { title: string; autoTitle?: boolean \| null; subject?: string \| null; startsAt: Date \| string \| null; kind?: string \| null }, texts: LessonTitleTexts, locale: Locale, zone?: DisplayZone): string` (`lessonAutoTitle` takes `LessonTitleTexts`) |
| `lib/schedule-view.ts` | `src/domain/schedule-view.ts` (+) | `withoutSelectedDay<T extends { startsAt: Date \| string }>(lessons: readonly T[], selectedKey: string, zone?: DisplayZone): { rest: T[]; hidden: number }`; `nextScheduleChangeAt(lessons: readonly Pick<TimedLesson, "startsAt" \| "durationMinutes" \| "status">[], now: number): string \| null`; `export const FOLLOWING_LESSON_WINDOW_MS = 7 * 24 * 60 * 60_000`; `pickFollowingLesson<T extends TimedLesson & { id: string }>(lessons: readonly T[], next: T \| null, now: number): T \| null`; `lessonTopicTitles(lessonTopic: { id: string; title: string } \| null, itemTopics: ReadonlyArray<{ id: string; title: string }>): string[]`. (`calendarKeyTarget` is not ported: web keyboard only.) |
| `lib/homework-deadline.ts` | `src/domain/homework-deadline.ts` (+) | `export const HOMEWORK_DAYS_LEFT_URGENT = 1`; `export type HomeworkDaysLeft = { days: number; urgent: boolean }`; `homeworkDaysLeft(deadlineAt: Date, now: Date, zone: DisplayZone, isCompleted: boolean): HomeworkDaysLeft \| null` |
| `lib/homework-topics.ts` | `src/domain/homework-topics.ts` (+) | `groupNumbersByTopic<T extends { topicId: string; topicTitle: string }>(mainTopicId: string \| null, numbers: readonly T[]): Array<{ topicId: string; topicTitle: string; numbers: T[] }>` |
| `lib/student-deadline-groups.ts` | `src/domain/student-deadline-groups.ts` (✎) | input `StudentHomeworkDeadlineInput.mistakesCount?: number`; output item `mistakesNumbers: number` (= `min(mistakesCount ?? 0, solvedCount)`) |
| `lib/student-streak.ts` | `src/domain/student-streak.ts` (✎) | `StudentStreak.mistakesThisWeek: number` = Σ `yellowCount ?? 0` of the last 7 entries |
| `lib/progress-timeline.ts` | `src/domain/progress-timeline.ts` (✎) | `TimelineEntry.yellowCount?: number`; `statusMarkedAt(row: { status: HomeworkNumberStatus \| null; statusChangedAt: string \| null; updatedAt: string }): string \| null` (ISO in, ISO out); `buildProgressTimelineEntries` counts YELLOW into `yellowCount` |
| `lib/student-starter.ts` | `src/domain/student-starter.ts` (new) | `export type StudentStarterInput = { homeworkCount: number; progressTopicCount: number; currentStreak: number; solvedThisWeek: number }`; `showStudentStarter(input: StudentStarterInput): boolean` (all four are 0) |
| `lib/student-progress.ts` | `src/domain/student-progress.ts` (new) | types `ProgressMarkStatus`, `ProgressSkeletonTopic { id; title; homeworkNumbers: ReadonlyArray<{ id; number }> }`, `ProgressMark { homeworkNumberId; status: ProgressMarkStatus \| null }`, `StudentProgressCounts`, `StudentProgressNumber`, `StudentProgressTopic`; `buildStudentProgressTopics(topics: readonly ProgressSkeletonTopic[], marks: readonly ProgressMark[]): StudentProgressTopic[]`; `progressBarShares(counts: StudentProgressCounts): { green: number; yellow: number; red: number }` (non-zero share ≥ 2 %, scaled to ≤ 100) |
| `lib/homework-pdf-name.ts` | `src/domain/homework-pdf-name.ts` (new, shared with teacher) | `export type HomeworkPdfFileInfo = { title: string; deadlineAt: Date \| null; createdAt: Date; timeZone: DisplayZone }`; `safeFileTitle(title: string): string`; `homeworkPdfFileNames(info: HomeworkPdfFileInfo, answersOnly: boolean): { ascii: string; utf8: string }` |
| `lib/photo-crop.ts` | `src/domain/photo-crop.ts` (new, shared with the board) | `CropRect`, `CropSize`, `QuarterTurn`, `CropHandle`, `CROP_HANDLES`, `FULL_CROP`, `CROP_MIN_SIDE_PX = 48`, `nextQuarterTurn`, `rotatedSize`, `rotateCropClockwise`, `containSize(content, box): { width; height; left; top }`, `cropToPixels`, `cropToFractions`, `clampCropRect(rect, bounds, minSide?)`, `dragCropRect(start, handle, dx, dy, bounds, minSide?)`, `isUntouchedCrop(rect, rotation)`, `cropSourceRect(rect, source, rotation)`, `cropOutputSize(sourceRect, rotation, maxSide)`, `cropQueuePlan(files: ReadonlyArray<{ name: string; type: string }>, room: number): boolean[]` (uses `classifySolutionFile` from `solution-photo-format.ts`) |
| `lib/char-counter.ts` | `src/domain/char-counter.ts` (new, shared) | `CHAR_COUNTER_REMAINING_SHARE = 0.2`; `isCharCounterVisible(length: number, max: number): boolean`; `charCounterText(length: number, max: number): string` |
| `lib/exam-scores.ts` | `src/domain/exam-scores.ts` (✎) | `GradeRow.max: number`; OGE ranges carry `max` 31 / 21 / 14 / 7 |
| `lib/lesson-status.ts` | `src/domain/lesson-status.ts` (+, teacher-side use) | `lessonHistoryDate(lesson, now, hasActivity)` — ported by the teacher area; the student does not use it |

`src/domain/student-progress.ts` declares its own structural types, as the site does. The API DTOs of §3.1 have
the same shape.

### 3.6 Dictionaries

#### 3.6.1 Removed or renamed site keys (they break compilation after `npm run sync:i18n -- <site repo>`)

| Old key | Replacement | App use today |
|---|---|---|
| `student.lesson.upcoming` | `nextLesson` / `nextLessonToday` / `nextLessonTomorrow` + `opensBefore` | `work/lesson-waiting.tsx:86` |
| `student.number.backToHomeworks` | `student.number.back` | — (app uses `m.shell.tabs.homeworks`) |
| `student.deadlineList.meta` | `metaDue` + `metaSolved` | — |
| `student.examInfo.points` | `pointsForms` (plural by `GradeRow.max`) | `study/grade-list.tsx` |
| `student.numberCard.title` | `common.numberSign` | `work/homework-number-card.tsx:83` (a11y label) |
| `student.notifications.ariaUnread` | `ariaUnreadForms` (plural) | `screens/shell/ShellActions.tsx:35` (shell) |
| `student.photos.inputAria` | `takePhotoAria` / `pickAria` / `cameraTitle` | — |
| `student.weekly.daysToGo` | `goalDays` | `study/streak-model.ts` |
| `student.weekly.weekSummary` | `weekSolved` / `weekSolvedWithMistakes` / `weekEmpty` | `study/streak-model.ts` |
| `student.weekly.goalHint` (`{days}` dropped) | same key, no params | `study/streak-model.ts` |
| `student.submissions.deadlineUntil` (trailing « · » dropped) | same key | — |
| `apiPlanner.lessons.autoTitle`, `.subjects` | `lessonTitle.autoTitle`, `.subjects` | `src/mock/fixtures/builder.ts:242` |
| `schedule.form.{titleLabel,titlePlaceholder,dateTimeLabel,dateTimePlaceholder,durationLabel,cancel,created}` | — (lesson creation moved, owner 17.12.2026) | planner area: `open-lesson-form.tsx`, `PlannerScheduleScreen.tsx:198` |

#### 3.6.2 New site keys the student screens use

| Path | Use |
|---|---|
| `lessonTitle.{autoTitle,subjects}` | `lessonDisplayTitle` |
| `status.*` (new words), `studentHome.progress.statuses` | §2.3 |
| `studentHome.title` | not shown: the home header keeps the greeting (§3.8 S1) |
| `studentHome.starter.*` | S1 |
| `studentHome.progress.*` | S1 |
| `common.numberSign` | §2.5 item 7 |
| `student.homeworks.gone` | §2.5 |
| `student.homework.{withMistakes, overdueStillOpen, theory, theoryForTopic, numberCountForms, statusHint}` | §2.5 |
| `student.info.examsExplained`, `student.examInfo.{pointsForms, threshold}` | §2.11 |
| `student.lesson.{nextLesson, nextLessonToday, nextLessonTomorrow, opensBefore, openSchedule, liveUntil, timeRange, leadOne, leadMany}` | §2.9 |
| `student.deadlineList.{progressDoneWithMistakes, withMistakes, metaDue, metaSolved}` | a11y labels (§2.4) |
| `student.daysLeft.{today, forms}` | a11y labels (§2.4) |
| `student.submissions.withMistakes` | homework detail line (§2.4) |
| `student.numberCard.{conditionInPdf, conditionPdfLink}` | §2.5 |
| `student.photos.{takePhotoAria, pickAria, cameraTitle}` | §2.12 |
| `student.photoCrop.*` (14 keys) | S8 |
| `student.lessonView.summaryDone` | §2.9 |
| `student.weekly.{goalDays, keepAlive, igniteToday, teacherMarksCount, weekSolved, weekSolvedWithMistakes, weekEmpty}` | §2.7 |
| `schedule.empty.studentMineNoneAhead`, `schedule.card.{cancelConfirmTitle, cancelConfirmText, cancelConfirmKeep}`, `schedule.calendar.{dayWithWeekday, selectedAnnounce, belowHidden, belowAllInDay}`, `schedule.nextUp.{topicOne, topicsMany, followingLabel, following, noHomeworkYetTitle}` | §2.8, S1 |
| `whiteboard.open` | §2.9 item 5 |

`student.photos.touchHint` and `student.photos.gallery.late` are not used by the student screens: the first is
the web drop zone, the second is teacher-only.

#### 3.6.3 Mobile strings (`m.*`, ru + en, same keys)

- `m.student.home`: remove `lessonNow`, `lessonToday`, `lessonTomorrow`, `lessonOn`, `lessonA11y`, `weekA11y`.
  Add:
  - `progressEmpty` — ru «Отметок пока нет», en «No marks yet». The site's long `studentHome.progress.empty`
    goes into the card's `<Hint>`.
  - `progressSheetA11y` — ru «{topic}: номера темы», en «{topic}: problems of the topic».
- `m.studentWork.lesson`: reword per §2.2. Add `boardA11y` only if `dict.whiteboard.open` does not read well as
  a label. Prefer the site key.
- `m.common.statuses`: §2.3 (shared).
- `m.common.back` (exists: «Назад» / «Back») is the number page's back title.
- `m.shell.tabs.lesson` and friends: §2.2 (shell).

### 3.7 Fixtures (bump `FIXTURES_REVISION` 6 → 7)

The new DTO fields are computed from existing rows: `Lesson.autoTitle` / `subject` / `topicId`,
`Topic.homeworkFileId` / `theoryFileId`, statuses. The rows below are what the screens need to show every new
state. Personas in `fixtures/personas.ts` get their notes updated.

| # | Row(s) | Persona | Shows |
|---|---|---|---|
| F1 | none: Timur already has no homework, marks or streak. At least 2 open lessons ahead that he is not signed up for exist. | timur | starter card «… в расписании 2 занятия»; «Расписание» with `openFirst` |
| F2 | At least 2 YELLOW marks of Ilya with `statusChangedAt` inside the last 7 days, and one in an active homework | ilya | week «решено N · с ошибками M»; `mistakesCount` on a homework |
| F3 | In one of Ilya's homeworks, a number with `conditionLatex: null` in `linear` (has a tasks PDF) and one in `derivative` (no tasks PDF) | ilya | «Условие — в PDF заданий темы» vs no line |
| F4 | Ilya's two-topic homework (exists) has both topics with a theory file (`linear` + `log`) | ilya | theory action sheet; topic captions |
| F5 | Ilya's individual lesson tomorrow gets `topicId` + items in 2 topics; one more own lesson within 7 days after it | ilya | next-up «Темы: …»; «Потом: …» |
| F6 | One lesson with `subject: "INFORMATICS"`, `autoTitle: true` | ilya or dasha | auto-title in en / another zone |
| F7 | Kirill: own lessons only in the past (none ahead) | kirill | «Впереди своих занятий нет …» |
| F8 | The open lesson co-led by Анна and Игорь has Ilya signed up | ilya | «ведут Анна Петрова, Игорь Соколов» |
| F9 | A notification `homework-assigned` for Ilya pointing to a homework that was cancelled (no row) | ilya | tap → homeworks list with the «gone» notice |
| F10 | A homework of Ilya due today and one due tomorrow (check: probably exist) | ilya | urgent yellow caption |
| F11 | Notifications `lesson-scheduled` (one with `variant: "moved"`) and `lesson-join-decided` (approve for Polina, decline for Maria) | ilya, polina, maria | new notification texts (shell) |

Bump the revision once for the whole sync. If another area also bumps it, the reconciler keeps a single
6 → 7. `builder.ts` `lessonAutoTitle` switches to `getDictionary("ru").lessonTitle`; the output is unchanged.

### 3.8 Screens and navigation

There is no new `ScreenId`. The dock is unchanged except for the label «Занятие» (shell). Route params change on
two screens.

| ScreenId | Route | Placement | Change |
|---|---|---|---|
| `student.home` | `/student` | tab 1 «обзор» | S1: next-up card, starter, «Мой прогресс»; lesson line removed |
| `student.lesson` | `/student/lesson` | tab 2 «занятие» | S2: waiting / active texts, board button |
| `student.homeworks` | `/student/homeworks` → **`?gone=1`** | tab 3 «дз» | params `{ gone?: true } \| undefined`; «gone» notice |
| `student.homework` | `/student/homeworks/[assignmentId]` | student stack | §2.5 |
| `student.deadlines` | `/student/deadlines` | tab 4 «расписание» | S3 |
| `student.theory` | `/student/theory` → **`?topic={id}`** | tab 5 «теория» | params `{ topicId?: string } \| undefined`: scrolls to the topic's card and gives it the soft fill for a moment |
| `student.number` | `/student/numbers/[number]` | student stack | §2.6 |
| `student.info` | `/student/info` | tablet tab «инфа» / profile on a phone | §2.11 |

Navigation layer, shared (`src/navigation/routes.ts`, `targets.ts`, `parseAppLink`):
- the two optional params;
- `/student/homeworks?gone=1` and `/student/theory#topic-{id}` / `?topic={id}` parse as deep links (a site URL
  with the hash maps to the param);
- `parseAppLink` accepts `{screen: "student.homeworks", gone: true}`.

**S1 — Home (`StudentHomeScreen.tsx`).**

Data: `getHomeworkDeadlines`, `shell.getStreak`, `studentStudy.getSchedule`, ★`getProgressTopics`.
`getLiveLesson` is no longer read here.

Header: `ShellAppBar title` stays the greeting (`m.student.home.greeting`). **[DECISION — this spec]** The
site's «Твой кабинет» is a page title; the app's section root already says hello.

Phone, top to bottom:
1. **Next-up card.**
   - The shared `ScheduleNextUp` with `variant="lesson"` (`study/schedule-next-up.tsx` gains `variant` and
     `following`).
   - Lessons: enrolled lessons from the schedule. No next lesson: no card.
   - Card content:
     - title `lessonDisplayTitle`;
     - one caption `whenToday` / `whenTomorrow` / `whenDate` with a time range;
     - a topics line when `topicTitles` is not empty;
     - on the right, the countdown figure, or the primary button `nextUp.enter` once the phase is open.
   - Leaders and the phase note go into the card's `accessibilityLabel`. The note `noteUpcoming` («Откроется за
     5 мин») goes into its `<Hint>`.
   - `pickFollowingLesson` non-null: one muted line under a hairline, `followingLabel` + `following {title,
     when}`.
   - The button and the card tap go to `student.lesson`.
2. **Starter card** — when `showStudentStarter({homeworkCount: deadlines.items.length, progressTopicCount:
   topics.length, currentStreak, solvedThisWeek})`.
   - Card title `studentHome.starter.title`.
   - One line: `plural(openLessonCount, m.student.home.openLessonsForms)` «Можно записаться на открытое занятие: в расписании 9
     занятий.» (CORRECTION: the site's `starter.openLessonsForms` «А пока можно…» goes on from `starter.homework`, which the app
     shows only in the Hint below), or `noOpenLessons` when the count is 0.
   - Primary button `starter.schedule` → `student.deadlines`. Text button with icon `book-open`, label
     `m.shell.tabs.theory` → `student.theory`.
   - `starter.homework` and `starter.theory` go into the card's `<Hint>` (design §1a: an empty state is one
     line plus its action).
   - **[DECISION — this spec]** about the line and the Hint.
   - With the starter shown, the cards of item 3 are not rendered.
3. **Otherwise**, in order:
   - the homework rows (`deadlineCaption` + urgent tone, «done/total» on the right);
   - the week card (§2.7);
   - «Мой прогресс».
4. **«Мой прогресс».**
   - A `ListCard` titled `studentHome.progress.title`.
   - One row per topic:
     - title = topic title;
     - caption = a thin three-segment status bar (`progressBarShares`, a shape, not text) with
       `accessibilityLabel = format(progress.barAria, counts)`;
     - right = «{green}/{total}» (`progress.solved` stays in the a11y label).
   - The row opens `AllNumbersSheet` (`@/components/numbers`) for that topic. Its numbers are grouped by status
     (design §1 rule 5). A tile opens `student.number {number}`, with `progress.numberAria` per tile.
   - Topics empty (and no starter): one row `m.student.home.progressEmpty`. `progress.hint` / `progress.empty`
     go into the card's `<Hint>`.
   - **[DECISION — this spec]** The site's inline expansion becomes a sheet (design §1 rule 1). There is no
     legend: the names are in a11y labels.

Tablet (`Panels`):
- Left panel: next-up card + homework rows.
- Right panel: week card + «Мой прогресс».
- **[DECISION — this spec]** The month-calendar panel of today's tablet home is dropped: the site has none, and
  «Расписание» owns the month. The two panels fill the height.
- Starter: a single full-width panel with the next-up card (if any) and the starter card.

**S2 — «Занятие» tab (`StudentLessonScreen.tsx`, `work/lesson-waiting.tsx`, `work/lesson-live.tsx`,
`work/lesson-summary-bar.tsx`).**
- **Header.** `ShellAppBar title={m.shell.tabs.lesson}`, `subtitle = lessonDisplayTitle(active)`.
  `aside` = the board button.
  - The board button is a round glass icon button `pen`, a11y label `dict.whiteboard.open`.
  - It is shown while `openBoardLessonId !== null` (from the response, re-read with the lesson), in every state:
    active, waiting or empty.
  - It navigates to the board screen of the board area.
- **Active.**
  - The time fact (`liveUntil` / `timeRange`) is the left text of the summary bar.
  - Leaders (`leadOne` / `leadMany`) go into the summary bar's `accessibilityLabel`.
  - **[DECISION — this spec]** The header carries one fact only (design §1a). The site's single « · » line is
    split.
  - `summaryDone` replaces the counter when the main part is closed. No bar when there are no items.
- **Waiting.**
  - One card: title `nextLessonLine`, caption `lessonDisplayTitle`, the topics line when not empty.
  - The countdown figure on the right stays (**[MOBILE]**, existing).
  - Leaders go into the card's a11y label.
  - `opensBefore {minutes: 5}` goes into `<Hint>`.
  - Secondary button `student.lesson.openSchedule` → `student.deadlines`.
- **Empty.** Title `noLessonTitle`, one line `noUpcoming`, the same button.
- **Join pending.** Title `joinPendingTitle`, and one line `format(joinPending, {title: lessonDisplayTitle(…)})`.
  That line is the screen's one sentence, as today. `autoRefresh` is not shown (design §1a).

**S3 — «Расписание» (`StudentDeadlinesScreen.tsx`, `study/schedule-*.tsx`, `use-schedule-action.ts`).**
- Order on a phone:
  1. next-up (full);
  2. **the open section, if `openFirst`**;
  3. the month card with the selected day inline;
  4. «Мои занятия» (rest);
  5. «Открытые занятия» (rest, unless `openFirst`).
- Empty lines and hint: §2.8.
- Cancel confirmation: a `Dialog` from `use-schedule-action.ts`. The sheet stays open under it, and closes on
  success.
- Self-refresh: a new hook `useScheduleChangeRefresh(lessons, serverClock)`.
  - It lives in `src/navigation/` or `src/services/clock/`, because planner «Расписание» needs it too (site
    `LessonStartWatcher` on both).
  - It is used by home and «Расписание».
- Tablet: month on the left. Right panel: `openFirst` open section first, then the lists.

**S4 — Homeworks list.** A `Notice` (tone info, dismissible) with `dict.student.homeworks.gone` when opened with
`gone`. Once shown, the screen calls `useAppNavigation().replace({screen: "student.homeworks"})` to drop the param, so the notice does not come back on focus. The notice itself stays in local state until dismissed.

**S5 — Homework detail.** §2.5. Header asides: `download`, `book-open` (conditional). The Hint holds
`statusHint` or `overdueStillOpen`. The «с ошибками: N» line sits under the bar.

**S6 — Number.** §2.6: back title, the PDF line, the note counter, a persistent «Сохранено».

**S7 — Info.** §2.11.

**S8 — Photo crop sheet (new shared component `src/components/photo-crop/`).**

`PhotoCropSheet` plus `usePhotoCropQueue(): { cropPhotos(files: PhotoUpload[], room: number): Promise<PhotoUpload[]>; cropSheet: ReactNode }`.
It is used by `use-photo-source.tsx` (homework and lesson). The board area will use it for PDF pages. Behaviour
1:1 with `components/photo-crop-dialog.tsx`:

- **Queue.** One photo at a time; header `photoCrop.title` with `format(photoCrop.counter, {n, total})` when
  total > 1. Files beyond `room`, PDFs and unsupported files pass through uncropped (`cropQueuePlan`).
  Results come back in the original order. An unmount mid-queue resolves with what is ready.
- **Stage.**
  - A full-screen `Modal`. It renders `<OverlayCoverSlot />` and reads `useWindowInsets()`.
  - The photo is fitted with `containSize` inside 24 pt padding, on a dark scrim.
  - The frame has corner marks and 44 pt hit zones (`CROP_HANDLES` + `move`), dragged with
    `react-native-gesture-handler` + `react-native-reanimated` through `dragCropRect`.
  - The outside is dimmed.
  - Minimum side: `CROP_MIN_SIDE_PX`.
  - `photoCrop.hint` goes into `<Hint>`; `photoCrop.frameAria` is the frame's label.
- **Tools.** A floating glass capsule — liquid glass is allowed here as a control bar, design §2:
  - «Повернуть» (icon `rotate-cw`, `rotateAria`; `nextQuarterTurn` + `rotateCropClockwise`);
  - «Сбросить» (`rotate-ccw`, `resetAria`);
  - «Без обрезки» (`skip`, `skipAria`);
  - close ✕ (`cancelAria`): do not add the photo;
  - primary «Готово» (`done`; while working, `applying`). The primary button is the mint gradient, not glass.
- **Output.**
  - `isUntouchedCrop` → the original `PhotoUpload` unchanged.
  - Otherwise `ImageManipulator.manipulate(uri).crop(cropSourceRect(rect, source, rotation)).rotate(rotation)`,
    resized to `cropOutputSize(…, PHOTO_MAX_SIDE)`, saved as JPEG at `PHOTO_JPEG_QUALITY` (0.88), with a name
    from `normalisedPhotoName`.
  - Source size: the picker asset's `width` / `height`.
- **Web** (verification only): the same component. Gestures work through react-native-web pointer events.
  `ImageManipulator` has a web implementation; if a format cannot be drawn, the sheet skips it, as the site does
  for HEIC in Chrome.
- New Lucide icons `crop`, `rotate-cw`; `pen` comes from the board area (`scripts/build-lucide-icons.mjs`
  table, shared `src/ui`).

---

## 4. Not ported

| What | Why |
|---|---|
| `calendarKeyTarget`, roving tabindex, `refocus` after actions | web keyboard only |
| `common.skipToContent`, `nav.search.hintKey` («/») | web keyboard only |
| Photo drop zone and `photos.touchHint`; camera hidden on `hover: hover` devices | web input. The app always offers the camera / gallery sheet |
| `loading.tsx` removal, `.ui-page` entry animation, top loading bar | site page transitions. The app has its own navigator animations and skeletons |
| `TitleWithDot` / `lib/title-tail.ts` | the site's title accent dot. The app's headers have none (design doc) |
| `isSentLate` / `photos.gallery.late` | teacher-only |
| `lessonHistoryDate` | teacher side («Последние занятия», selection dossier). Ported by the teacher area |
| `leaderNamesExceptViewer`, `otherTeacherNames`, `studentNames`, `card.coTeachers` | staff side of the shared schedule row. Lessons/planner area |
| `timeZoneLabel`, `brand`, `settings.timeZone`, the login placeholder | shell area |
| `lesson-schedule-notice.ts`, notification texts | planner / shell areas (§2.13 lists what the student receives) |
| Teacher progress chart helpers (R12) | stats / teacher areas |
| The whiteboard screen itself | board area. The student side is only the entry button (§2.9 item 5) |
| `documentAwareDenial` of the PDF route | browser document navigation. The app calls the method |
| `formatDate` without a leading zero, `formatDateWithTime` | the app formats with `formatInZone` styles. The site's long date is not shown (§2.5 item 2) |

---

## 5. Checklist — mobile files

| File | Owner | Change |
|---|---|---|
| `src/lib/i18n/**` | shared (generated) | `npm run sync:i18n -- /home/user/web_shetya` at `af41b25` |
| `src/api/types/shared.ts` | shared | `StudentStreak.mistakesThisWeek` |
| `src/api/types/student-study.ts` | shared | `mistakesCount`, `topic.tasksFile`, `ScheduleLessonDto` +5, progress DTOs |
| `src/api/types/student-homework-lesson.ts` | shared | number file refs, lesson title fields, `teacherNames`, `topicTitles`, `pendingJoinRequest`, `openBoardLessonId` |
| `src/api/client.ts` | shared | ★ `getProgressTopics`; method table; counts 9 → 10, 119 → 120 |
| `src/domain/{auto-title,schedule-view,homework-deadline,homework-topics,student-deadline-groups,student-streak,progress-timeline,exam-scores}.ts` | shared | §3.5 (+/✎) |
| `src/domain/{student-starter,student-progress,homework-pdf-name,photo-crop,char-counter}.ts` | shared | new, §3.5 |
| `src/domain/deadline-caption.ts` | shared | `urgent` flag (§2.4) |
| `src/mock/fixtures/{builder,lessons,homeworks,progress,notifications,personas,index}.ts` | shared | `lessonTitle` dict; F1–F11; `FIXTURES_REVISION = 7` |
| `src/mock/rules/lesson-finalize.ts` | shared | per-student `lesson-activity` (R-RT2) |
| `src/mock/members/student-study.ts` | student | M1, M3, M4, M5, M7, M9; `getProgressTopics` |
| `src/mock/members/student-homework-lesson.ts` | student | M1–M5, M8 |
| `src/mock/members/shell.ts` (streak) | shell | M6 through the domain |
| `src/services/realtime/invalidation.ts` | shared | R-RT3 |
| `src/services/notifications/reminders.ts` | shared | `lessonDisplayTitle` for reminder titles |
| `src/navigation/{routes,targets}.ts` | shared | `student.homeworks {gone?}`, `student.theory {topicId?}`, deep links |
| `src/navigation/` or `src/services/clock/` | shared | `useScheduleChangeRefresh` (R-RT1) |
| `src/components/photo-crop/**` | shared | S8 |
| `scripts/build-lucide-icons.mjs` → `src/ui/internal/generated/**` | shared | icons `crop`, `rotate-cw` |
| `src/i18n/mobile/common.ts` | shared | `statuses` words (§2.3) |
| `src/i18n/mobile/shell.ts` | shell | «Занятие» (§2.2) |
| `src/i18n/mobile/student.ts`, `student-work.ts` | student | §3.6.3, §2.2 |
| `docs/design/glass-over-paper.md` | shared | status words in §2, §6, §7 |
| `src/screens/student/StudentHomeScreen.tsx` | student | S1 |
| `src/screens/student/study/{schedule-next-up,week-card,streak-model}.tsx/ts` | student | `variant` / `following` / topics; §2.7 |
| `src/screens/student/study/progress-card.tsx` (new), `progress-topic-sheet.tsx` (new) | student | «Мой прогресс» |
| `src/screens/student/study/starter-card.tsx` (new) | student | starter |
| `src/screens/student/StudentDeadlinesScreen.tsx`, `study/{schedule-lessons,schedule-lesson-sheet,schedule-calendar,schedule-day-panel,schedule-model,use-schedule-action}.ts(x)` | student | S3 |
| `src/screens/student/StudentLessonScreen.tsx`, `work/{lesson-waiting,lesson-live,lesson-summary-bar}.tsx` | student | S2 |
| `src/screens/student/StudentHomeworksScreen.tsx` | student | «gone» notice |
| `src/screens/student/StudentHomeworkScreen.tsx`, `work/{homework-detail,homework-number-card,homework-card}.tsx` | student | §2.5 |
| `src/screens/student/StudentNumberScreen.tsx`, `study/{number-card,note-field,use-note-editor}.ts(x)` | student | §2.6 |
| `src/screens/student/StudentTheoryScreen.tsx` | student | `topicId` param scroll |
| `src/screens/student/study/{grade-list,exam-section}.tsx` | student | §2.11 |
| `src/screens/student/work/use-photo-source.tsx`, `homework-photos-block.tsx`, `lesson-submit-sheet.tsx` | student | crop queue between pick and upload |
| `src/screens/student/work/use-homework-tasks-pdf.ts` | student | file name from the response (no change expected) |
| `src/screens/shell/ShellActions.tsx` | shell | `ariaUnreadForms` |

---

## 6. Tests

Port the site tests 1:1 into `tests/` (pure, `tsx --test`). Where a site test hard-codes `"Europe/Moscow"`, pass
`SCHOOL_ZONE` or a fixed `DisplayZone`.

| Site test | Mobile test | Cases |
|---|---|---|
| `tests/student-progress.test.ts` | `tests/domain-student-progress.test.ts` (new) | `buildStudentProgressTopics` (only marked topics, bank order, cleared marks ignored, empty without marks); `progressBarShares` (2 % minimum, scaling) |
| `tests/student-starter.test.ts` | `tests/domain-student-starter.test.ts` (new) | every combination with one non-zero |
| `tests/photo-crop.test.ts` | `tests/domain-photo-crop.test.ts` (new) | all geometry functions, `cropQueuePlan` |
| `tests/homework-pdf-name.test.ts` | `tests/domain-homework-pdf-name.test.ts` (new) | utf8 / ascii, answers, no deadline (Moscow `createdAt` day), zone of the deadline day, `safeFileTitle` |
| `tests/char-counter.test.ts` | `tests/domain-char-counter.test.ts` (new) | threshold at 20 % remaining, text |
| `tests/homework-topics.test.ts` | `tests/domain-homework-topics.test.ts` (+) | `groupNumbersByTopic` |
| `tests/homework-deadline.test.ts` | `tests/domain-homework-deadline.test.ts` (+) | `homeworkDaysLeft` (today, 1 day urgent, 2 days, done, overdue) |
| `tests/schedule-view.test.ts` | `tests/domain-schedule-view.test.ts` (+) | `withoutSelectedDay`, `nextScheduleChangeAt` (skips FINISHED, start vs end, null), `pickFollowingLesson` (7-day window, same start, not upcoming), `lessonTopicTitles` |
| `tests/auto-title.test.ts` | `tests/domain-auto-title.test.ts` (+) | `lessonDisplayTitle` (own title, auto in ru/en, other zone, HOMEWORK kind, unknown subject → MATH, no time) |
| `tests/student-deadline-groups.test.ts` | `tests/domain-student-deadline-groups.test.ts` (+) | `mistakesNumbers` |
| `tests/student-streak.test.ts` | `tests/domain-student-streak.test.ts` (+) | `mistakesThisWeek` (entries without `yellowCount`) |
| `tests/progress-timeline.test.ts` | `tests/domain-progress-timeline.test.ts` (✎) | `yellowCount`, `statusMarkedAt`. Removed teacher-chart cases are left to the stats area |
| `tests/exam-scores.test.ts` (if present) / `tests/utils.test.ts` | `tests/student-study-models.test.ts` (+) | `GradeRow.max` plural |
| `tests/lesson-status.test.ts` (`lessonHistoryDate`), `tests/open-lesson.test.ts` (`leaderNamesExceptViewer`), `tests/lesson-schedule-notice.test.ts`, `tests/homework-photos.test.ts` (`isSentLate`) | — | other areas (teacher / planner / shell) |

Mock and model tests (app-only):
- `tests/mock-student-study.test.ts` (+):
  - `getProgressTopics` for ilya (non-empty, bank order) and timur (empty);
  - a STUDENT-only guard (teacher → 403);
  - `getNumberDetail.topic.tasksFile` null vs set;
  - audit rows after each sign-up method.
- `tests/mock-student-schedule.test.ts` (+):
  - `autoTitle` / `subject` / `topicTitles` (only enrolled);
  - the student sees `otherTeacherNames = teacherNames` and `studentNames = []`;
  - a sign-up refused with `signupClosed` exactly at `startsAt` (the reason for R-RT1).
- `tests/mock-student-work-homework.test.ts` (+):
  - `mistakesCount`;
  - `topicTasksFile` / `topicTheoryFile`;
  - the PDF name (utf8, `.html` fallback);
  - `404 homeworkNotFound` for a cancelled homework.
- `tests/mock-student-work-lesson.test.ts` (+):
  - `teacherNames` order (no developer);
  - `upcoming.topicTitles` without numbers;
  - `pendingJoinRequest` title fields;
  - the auto-finalisation emits `lesson-activity` per participant.
- `tests/student-schedule-model.test.ts` (+):
  - `openFirst`;
  - `mine` empty-line choice;
  - the open-lesson count for the starter.
- `tests/student-i18n.test.ts` (✎): the new `m.student` keys exist in both languages; the removed ones are gone.
- `tests/shell-services.test.ts` (shared, +; it tests `invalidationPrefixesFor`): R-RT3 entries.
