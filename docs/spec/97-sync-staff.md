# 97 — Sync with the site: teachers and lessons (site changes 2026-12-23, `437cbe8..47513190`)

Baseline: site `437cbe8` (what the app mirrors after `96-sync-contract.md`) → site `47513190` (20 commits). Area: homework
drafts, «Занятия», «Новое занятие», the lesson board, the staff's «Расписание», the teacher's overview, students, the student
card, parent calls. This file overrides `95`, `94`, `93`, `92` on the points it names; the reconciled contract of this sync
wins over it. Visual rules stay with `docs/design/glass-over-paper.md`.

> **The reconciled contract is `98-sync-contract.md`.** It wins on names, shapes, codes, routes and on the look of rows, titles and
> captions (98 §3). Where this file differs:
>
> - **CORRECTION (102 · 3.3)**: wherever this file writes or speaks «60 мин» of one lesson, its end is said, «16:00–17:00», «до 17:00».
> - **CORRECTION (98 R27)** §2.4: the subtitle of the lesson board is `formatLessonWhen` + « · 60 мин»; «сегодня» and «завтра» are said there too.
> - **CORRECTION (98 R6)** §2.2, §2.9: a row of a lesson has one fact in its caption. «· 60 мин» is spoken and stands on the board, not in the row; on the student's card the caption is the first of «Идёт» · «Завершено» · the time (own title) · «время не назначено» · «60 мин».
> - **CORRECTION (98 R13)** §3.1: `TeacherHomeSummary` has no lessons (the overview reads `planner.listLessons`); `LessonNaming` lives in `shared.ts` and is a part of six DTOs.
> - **CORRECTION (98 R14)**: `LessonNewFormModel.kicker` goes.
> - **CORRECTION (98 R1, R2, §3.7)** §2.9 «cards without visible titles»: the four fact blocks and «Коротко от ИИ» of «Об ученике» keep their titles inside, only the note card has none. §2.10: «Ближайшие занятия» of a tablet is a title, not a small caption.
> - **CORRECTION (98 R18, R19)** §2.8, §2.9: the deadline of a draft row keeps the app's words («до пятницы»), only it turns red; a draft at the student is title · «Черновик, ученик его не видит» · number of problems, without a chevron.
> - **CORRECTION (98 R17)** §2.7: a tablet with one student shows «набор» on the left and the card of the number on the right.
> - **CORRECTION (98 R20 – R22)** §3.5 rules 6 and 8: clearing the stamp, moving the interpreter (`rules/homework-edit.ts`) and pruning the notices are done in the shared package; §1.3 last row: the interpreter also understands words of a statement.
> - **CORRECTION (98 R25)** §2.1: the two titles stay 24 and may wrap; nobody measures.
> - **CORRECTION (98 R32)** §3.4: the old `lessonWhen` with its strings goes in the shared package; short dates are `shortDay` / `shortDateTime` of `dates.ts`.

Markers: ★ new · ✎ changed · ✗ removed · **[MOBILE]** exists only in the app · **[PROPOSAL Qn]** needs the contract author,
see §7. Dictionary keys are shortened: `hp.*` = `planner.homeworkPlans.*`, `lb.*` = `planner.lessonBoard.*`, `common.*` =
`planner.common.*`. All texts are quoted in ru; en comes with the same resync (`npm run sync:i18n`).

**The rule behind most of §2** (site `CLAUDE.md`, owner 23.12.2026, «Плашка объясняет себя сама»):

| # | Rule | In the app |
|---|---|---|
| P1 | No heading above a card, a list or a form | a `SectionCaption` outside a card goes; the name stays as `accessibilityLabel` of the card / list |
| P2 | A caption is allowed only as the first line **inside** the card, in four cases: bare figures or bars; one list with different things (own and others' lessons); many alike tiles or fields; a form whose first field does not say what it is («Новый ученик») | §2 names every caption that stays |
| P3 | Otherwise the content says it: the word on the button, the day in the row, «Кому ДЗ — …» in the field, the chip «дополнительный», «время не назначено» | |
| P4 | A line over the title only with new information (the lesson's time, «Черновик · ученик его не видит») | the header's `subtitle`; never the name of the section |
| P5 | The student's name instead of an auto-title; zeros and obvious chips are not written; a placeholder does not repeat its label; the year only for a far date (> 300 days) | `lessonRowName`, `joinCounts`, `formatLessonWhen` |

---

## 1. Removed

### 1.1 Behaviour and screens

| Removed on the site | In the app now | Action |
|---|---|---|
| Segment «Занятия / Черновики ДЗ» under the title | `src/screens/shell/PlannerSegments.tsx`, its export, `docs/foundation.md` line | delete; both pages take `<SectionTitleSwitch active=… />` (§2.1) |
| Captions «Время не назначено · Сегодня · Ближайшие» of the lessons list | `lessons-list-logic.ts` (`sectionTitle`, sections untimed / today / upcoming), `PlannerLessonsScreen.tsx` | one list (§2.2) |
| Live panel before the start of a lesson | `lesson-clock.tsx`, `use-lesson-clock.ts` draw the date before the start | §2.4 |
| «Основные / Дополнительные задания» captions | `participant-detail.tsx` (~183, ~190), `teacher/card/lesson-detail.tsx`, `lesson-item-row.tsx` | chip `lb.extraChip` (§2.4, §2.10) |
| Join-request badge at the board's title | the app never drew one: the block `JoinRequests` stands above the board | nothing to do |
| `groupByDay`, `calendar.belowHidden`, `belowAllInDay`, «Ближайшие занятия · N» of the staff schedule | `schedule/schedule-lessons.tsx` | §2.5 (the student screens use the same helpers — student scope) |
| Overview block «Материалы» | `TeacherHomeScreen.tsx` `materialsRow`, `home/overview-model.ts` `materialsLine`, `TeacherHomeSummary.stats` | delete with the mock's counters |
| Fact «Скорость» on «Об ученике» | `card/about-facts.tsx`, `about-logic.ts` | delete; the speed is edited in the note card |
| Calm state of a call reminder | `calls/logic.ts:75` | `reminderStateLabel` → `null` |
| Draft: selects «тема → №», single-number add | `drafts/draft-add-sheet.tsx` | delete → `LessonNumberPicker` |
| Draft: «Пересобрать», a second «Выдать» beside the header's one | `draft-participant-actions.tsx` | §2.7 |
| Draft: days, minutes and comments of the items | `draft-participant-detail.tsx`, DTO `minutes`, `comment`, `daysUntilDeadline` | delete |
| Draft form: «к следующему занятию» hint and the budget line «минуты × дни» | `drafts-logic.ts` `draftBudget`, `draft-form.tsx` `nextLessonLabel`, `budgetForms` | §2.6 |
| Refusal of an AI edit of a draft | `ApiErrorCode editNotForDraft`, `members/planner.ts:1615`, doc line `client.ts:706`, `tests/mock-planner-sets.test.ts:978` | delete |

### 1.2 Removed dictionary keys → what replaces them

The list was checked by the compiler: the app at `437cbe8` with the new dictionaries (`tsc`), staff files only. A key without a
file breaks nothing.

| Key | Breaks | Replacement |
|---|---|---|
| `planner.lessonsList.{kicker,title,composeTitle,untimed,today,upcoming}` | `PlannerSegments.tsx:28`, `PlannerLessonsScreen.tsx:137,140` | `planner.lessonsSection.lessons`; `lessonsList.current` for the reader |
| `planner.lessonNew.kicker`, `planner.lessonDetail.fallbackKicker`, `hp.new.kicker` | the loading titles `PlannerLessonBoardScreen.tsx:31`, `PlannerDraftBoardScreen.tsx:103` | `planner.lessonsSection.lessons` / `.drafts` |
| `planner.lessonDetail.leadersSelf` | `lesson-board-view.tsx:416`, `board-logic.ts:447` `LeadersLineTexts` | `leadersLine` → `string \| null`: `null` when the viewer leads alone |
| `lb.live.openEarly` | — (the app builds the line from `openEarlyLabel`) | `openEarlyLabel` + `startsIn` |
| `planner.lessonCreateForm.submit` | `solo-lesson-form.tsx:208` | `planner.lessonCompose.compose` for both modes |
| `hp.list.{kicker,title}` | `PlannerSegments.tsx:29` | `planner.lessonsSection.drafts` |
| `hp.detail.{deadlineForms,noDeadline,afterLesson}` | `PlannerDraftBoardScreen.tsx:240` | `homeworkDeadlineText`, `hp.new.afterLesson` |
| `hp.board.{issuedOf,tasksCount,regenerate,addNumber}` | `use-draft-caption.ts:46`, `use-board-signal.ts:119`, `draft-participant-actions.tsx:76` | `hp.list.issuedOf`, `hp.list.numberForms` (plural), `lb.aiPick.*` and `hp.aiPick.*`, `common.add` |
| `hp.createForm.{pickDeadline,nextLessonLabel,nextLessonHint,dateTimePlaceholder}` | `draft-form.tsx:125,137` | the button is disabled without a future deadline; `deadlineLabel`, `deadlinePlaceholder` |
| `schedule.page.kicker`, `schedule.sections.create`, `schedule.card.ownBadge`, `schedule.calendar.{belowHidden,belowAllInDay}` | `PlannerScheduleScreen.tsx:113`, `schedule-lessons.tsx:47,58,154,161` | the header button reads `planner.lessonNew.title` «Новое занятие» (as `97-sync-developer` §2.5); own badge `calendar.legendMineTeacher` |
| `teacherHome.{kicker, next.kicker, next.kickerLive, next.emptyText, attention.noOverdueCalls, reference.*}` | `TeacherHomeScreen.tsx:252,253`, `overview-model.ts:98`, `domain/teacher-attention.ts:289,296`, `tests/teacher-home.test.ts:106` | `next.label`, `next.labelLive` (spoken), `attention.callsTitle`; the rest goes |
| `students.list.{kicker,addStudent}`, `students.createForm.{first,last}NamePlaceholder` | `TeacherStudentsScreen.tsx:304`, `create-student-sheet.tsx:157` | `students.list.newStudent`; no placeholders |
| `students.credentials.kicker`, `students.passwordReset.kicker` | — | the sheet has its title |
| `students.about.level.{speed,speedValue,speedNotSet,counts,noLevels}`, `about.discipline.{attendanceValue,homeworkValue}`, `about.notes.hint` | `about-facts.tsx:117,118,126,199,254,271`, `about-profile-editor.tsx:147` | `about.counts.*` through `joinCounts`; `notes.visibility` |
| `students.review.{overdue,issuedAt,downloadTasks,downloadAnswers,deadlineLabel}` | `homework-head.tsx:68`, `review-summary.ts:100` | `review.deadlineUntil` + `homeworkDeadlineText`; `pdfTasks`, `pdfAnswers` |
| `topics.viewNumbers.condition` | `review-number-card.tsx:156` | nothing: the statement stands first under its disclosure and says itself what it is (P1); «Ответ» stays |
| `student.homeworks.kicker` | `students/student-summary.tsx:80` | `m.shell.tabs.homeworks` «Домашние задания» (as `97-sync-student-shell` Q11) |
| `students.lessons.{status.PLANNED,mainPart,extraPart}` | `lessons-tab.tsx:101`, `card/lesson-detail.tsx:135` (`:145` reads the student's `lessonView.extraPart`, it goes too) | no chip; `lb.extraChip` |
| `planner.calls.{ok,okNoCalls,summary,colStudent,colStatus,colActions}` | `calls/logic.ts:75` | `calls.summaryOverdue`, `calls.summaryDue` |
| `apiPlanner.lessonItems.editNotForDraft` | `members/planner.ts:1615`, `tests/mock-planner-sets.test.ts:978` | — |

### 1.3 Web-only: not ported

| Site | In the app |
|---|---|
| `page-scroll*`, `same-page-anchor`, `AppLink` (Next scroll reset, a hash on the open page) | a pushed screen opens at its top; a link to a card is the `assignmentId` param (§2.9) |
| `?past=`, `?upcoming=`, `?drafts=`, `?issued=` in the address | screen state with the same steps and limits (`nextFoldedShow`) |
| Migration `reopen_cancelled_homework_drafts` | a fixture change (§3.7) |
| `HeadingSwitch inPlace`, hover titles, the hotkeys line | `SectionTitleSwitch`; `accessibilityLabel` |
| CI workflows, visual snapshots, Prisma indexes, meta titles | nothing |
| Prompt text of the AI (theme 7, `EDIT_SET_RULES_NOTE`, `condition` in the edit context) | nothing: the app has no prompt builder; the mock model already knows its numbers |

---

## 2. Changed

### 2.1 Section header «Занятия · Черновики ДЗ» (`planner.lessons`, `planner.drafts`)

- `<ShellAppBar titleNode={<SectionTitleSwitch active="planner.lessons" />} aside=… />` and the same with `"planner.drafts"`;
  the registry already has both segments (`registry.ts:213,217`). `screen-titles.ts` maps `planner.drafts` to `lessons`
  today → its own title «Черновики ДЗ» **[PROPOSAL Q9]**.
- Phone at 360 pt: if the two titles do not stand in one row next to the round buttons, both take `pageTitleRow` (the rule
  the three titles of the developer panel already use) — never two lines.
- Aside buttons: lessons — `m.planner.lessonsList.compose` «Составить» with the reader's `planner.lessonComposeCard.title` (as now); drafts — `hp.new.title` «Новое ДЗ» (reader adds `hp.list.composeHint`).

### 2.2 «Занятия» (`PlannerLessonsScreen.tsx`, `lessons/lesson-row.tsx`, `lesson-detail.tsx`, `lessons-list-logic.ts`)

| Point | Now | Target |
|---|---|---|
| Order | three captioned sections + past | one list: untimed first, then by start; `accessibilityLabel` = `lessonsList.current` «Ближайшие занятия»; portions of 30, `students.scope.showMore` |
| Row title | display title | `lessonRowName(lesson, soloName).name`: an auto-titled lesson of one student is the student's name; an auto-titled one of several is «Математика»; an own title stays |
| Caption | the clock under «Сегодня», the date elsewhere | `formatLessonWhen` · `common.minutesShort`: «сегодня, 17:00 · 60 мин», «пт, 18 декабря, 18:30 · 60 мин». No time → `common.noTimeShort` «время не назначено» (attention tone, as now). `lessonTimeCaption(today)` and `rowDateTime` go here |
| Right (`meta`) | who, when no mark takes the place | the same: the student (absent when he is the title), «3 ученика» (`common.studentForms`), or the words of the next row |
| Open lesson with nobody | «записано 0» | ahead `lessonsList.nobodyEnrolled` «пока никто не записался»; over `lessonsList.nobodyCame` «никто не записался» |
| Status | chip for `ACTIVE` only | + a grey one for a `FINISHED` lesson of today that stands above the fold («Завершено»); order of the one element: errors · status · selecting |
| Past | `DisclosureRow` «Прошедшие занятия (N)» | unchanged, same row rules |
| Menus, dialogs | title | the **full** display title everywhere a lesson is named in a question («Удалить занятие «Математика, пт 18:30»?») |

Tablet: the same list in the left panel; the detail panel's head = near-time name, second line = when · duration · leaders.

### 2.3 «Новое занятие» (`PlannerLessonNewScreen.tsx`, `solo-lesson-form.tsx`, `open-lesson-form.tsx`, `target-chooser.tsx`)

- Chooser: no caption «Выберите ученика»; the search field's placeholder = `lessonNew.forStudent` «Имя или логин ученика».
  `TargetChooser` gains `searchPlaceholder: string` and `testID` (the draft chooser passes its own, §2.6).
- One button text for both modes: `lessonCompose.compose` «Составить занятие» (busy: `creating` / `composing`).
- Labels «Дата и время», «Название» without «занятия». A counted number is not blocked here — only marked (blocking is for
  homework, `blockedReason` stays `null`).

### 2.4 Lesson board (`PlannerLessonBoardScreen.tsx`, `lesson-board-view.tsx`, `lesson-clock.tsx`, `participant-detail.tsx`)

| Point | Target |
|---|---|
| Title | `nameNearTime` («Математика») or the own title; auto-titled solo lesson too — the student is in the card below |
| Header subtitle | «пн, 21 декабря, 16:00 · 60 мин» — weekday, day, month, time, never «завтра»; untimed → none. Leaders follow after « · » on a phone only when somebody besides the viewer leads; tablet: in the panel's head as now |
| Live panel | absent while `PLANNED` (last branch of `use-lesson-clock.ts`: the date is in the header now). Entry window (`ACTIVE` before the start): «Вход открыт · начало **через 4 мин**» — `live.startsIn` instead of the bare `until`. Running / over — unchanged |
| Seats of an open lesson | the figure «5/6» stays **[MOBILE]**; before the start it follows the subtitle, because the panel it stood in is gone |
| Extra numbers | no captions; the tiles of the extra part continue after the main ones and their card carries a grey `Badge` `lb.extraChip` «дополнительный»; the tile's `accessibilityLabel` ends with the same word; part names stay for the reader |
| Join requests | the block `lb.manage.joinRequests*` stays; no count at the title |

### 2.5 The staff's «Расписание» (`PlannerScheduleScreen.tsx`, `schedule/*`, `use-staff-schedule.ts`)

- Title `schedule.page.title` «Расписание». No caption over the coming lessons and none over the day groups.
- **Row of a coming lesson**: above the time stands its day, first letter capital: «Сегодня» · «Завтра» · «Пт, 18 дек.»
  (`lessonRowDay`, year only by `yearMatters`; the left column day · time · duration is the shared `ScheduleRowTime`, both from
  `97-sync-student-shell` §2.13 and Q6). In the panel of the picked day the day is not repeated.
- Name: `lessonRowName` — a lesson with one student is his name (staff only; a student never sees another's name).
- **Two parts inside one card** for a teacher — `scheduleListParts(lessons, "TEACHER", texts)`: `own` = `sections.mine` «Мои
  занятия» only when both kinds are there; `other` = `sections.canLead` «Можно вести» when any of them can be taken, else
  `sections.open` «Открытые занятия». One kind only → no caption. The developer: one list, no captions.
- The own badge `calendar.legendMineTeacher` «Вы ведёте» only in the day panel, and only when that day has others' lessons too. CORRECTION (102 · 4.4): and at the only lesson of a day.
- Nothing ahead: `empty.staffNoneAhead` «Впереди занятий нет.» when there have been lessons (teacher: `lessons.length > 0`;
  developer: some count of the shown month), else `empty.staff`. Everything ahead is in the picked day → the section is not
  drawn (tablet: **[PROPOSAL Q8]**) — cancelled by 102 · 1.9: the list has the picked day too.
- **«Отказаться» asks first** (new): `Dialog`, title `card.releaseConfirmTitle` «Отказаться от занятия?»; text
  `card.releaseConfirmText` ««{title}», {when}. Вы перестанете его вести.» (`nameNearTime`, `formatLessonWhen`) +
  `releaseConfirmSignups` «Записались: {n}.» when `taken > 0` + `releaseConfirmAlone` «Других ведущих нет — занятие останется без учителя.» when the viewer leads alone;
  confirm = `card.release`, neutral (not red). The question of the lesson board's «⋯» (`lb.manage.leave*`) is another text and
  stays.

### 2.6 «Новое ДЗ» (`PlannerDraftNewScreen.tsx`, `draft-form.tsx`, `drafts-logic.ts`)

Entrances: «Черновики ДЗ» → the chooser (no params; today `draftSourceOf` → `null` = NotFound); student → `?studentId=`;
a lesson's «Выдать ДЗ по итогам» → `?lessonId=[&studentId=]`. Built from the parts of «Новое занятие».

| Block (top to bottom) | Content |
|---|---|
| Header | title `hp.new.title`; subtitle only from a lesson: `hp.new.afterLesson` «По итогам занятия «{title}»» |
| Chooser | `TargetChooser` over `planner.getLessonTargets`, placeholder `m.planner.draftNew.forStudent` «Кому ДЗ — имя или логин» **[MOBILE]** (`hp.new.forStudent` «… ученика» is cut in a phone's field and stays its spoken name) |
| Student | one member: the field «Ученик» as in `solo-lesson-form` (avatar, name, login for a namesake), «Сменить» unless from a lesson. Several: `CheckRow` list, all checked, reader label `createForm.studentsLabel`. None: `hp.new.nobody`. CORRECTION (102 · 2.1): not from a lesson others are added inside the form, «Ещё ученику» → «Кому ДЗ» |
| Срок сдачи | `DateTimeField`, label `deadlineLabel`, placeholder `deadlinePlaceholder` «Выбрать дату и время» |
| Минут в день | AI mode only: stepper 15…240, step 5, default 60 (CORRECTION (102 · 10.6): the form offers 30). Right of it, not a hint: `totalTime` «всего до срока ≈ {time}», `time = formatDuration(minutes × daysUntil(deadline), planner.statistics.hours.duration)`; absent without a deadline. `<Hint>` `dailyMinutesHint` |
| Задания | `Segmented` `lessonCompose.modeAi` / `modeManual` (label `createForm.modeAria`). AI: `noteLabel`, `notePlaceholder`, ≤ 500. Manual: `LessonNumberPicker` over `model.topics`; numbers counted for the only member are disabled with `hp.board.solvedBlocked`; several members → the bank without marks (CORRECTION (102 · 2.1): with a line by name, «Вера не получит: уже засчитан»; counted for all — locked) |
| AI off | the segment is absent, manual mode, `Notice` `hp.new.aiUnavailable` |
| Button | sticky as in `solo-lesson-form`: AI `createForm.submit` «Подобрать ДЗ» (sparkles), manual `submitManual` «Собрать черновик» (plus); busy `creating`. Over it in manual mode `lessonCompose.selected` «Выбрано: {n}» and `clearSelection`; limit 40 — `lessonCompose.limitReached` |

Enabled only when: deadline > now, ≥ 1 student, and in manual mode ≥ 1 number (CORRECTION (rounds 8 and 10; 102 · 2.1): never off without a word, it names the first missing step, «Выбрать ученика» first). No «выберите срок» errors. After success
`nav.replace` to `planner.draftBoard`. Tablet: two panels as in the lesson form (left — who and when, right — tasks).

### 2.7 The draft (`PlannerDraftBoardScreen.tsx`, `drafts/*`)

**Header.** Title = the draft's title; subtitle (state): `hp.detail.draftSolo` / `draftMany` / `draftPartly` «Черновик · выдано
{issued} из {total}» / `issued` «Выдано». Back title «Черновики ДЗ». The row «По итогам занятия» leaves the page → «⋯».

**Row of actions** (phone: under the header; tablet: header aside)

| Control | Rule |
|---|---|
| Primary | one student: `hp.board.issue` «Выдать ДЗ»; several: `issueAll` «Выдать всем ({n})», n = issuable. Hidden when all are issued. Disabled when nothing is issuable or the deadline has passed. Issuable = not issued, not waiting for the AI, non-empty set. A set with a counted number stays issuable: the server refuses it and the refusal is listed (`solvedConflict`) |
| Deadline (outline, red text and border when passed) | `hp.board.deadline` «Срок: 24 дек., 20:00» (short month); tablet adds « · через 5 дней» (`homeworkDeadlineText`); reader: `deadlineChangeAria` + the relative word. Opens a sheet built like `MoveSheet`: `deadlinePanel` «Новый срок сдачи», `DateTimeField` prefilled, `deadlineSave` (disabled for an empty or past value), `common.cancel`. All issued → plain text, no button |
| «⋯» | `hp.board.answersPdf` (disabled when every set is empty) · `openLesson` «Занятие «{title}»» (only with a source lesson) · hairline · `delete` |

**Notices.** Deadline passed and not all issued: red `Notice` `deadlinePassed`, its action opens the deadline sheet (the site keeps
its panel open; a sheet that opens by itself would cover the page **[MOBILE]**). Several students, some pending:
`common.readyOf` «Готово {ready} из {total}…». Issue result: `issuedTo` + «Отменить» for **20 s** (`UNDO_ISSUE_MS`), the text
stays after that — until one of the homeworks it counts is cancelled; undo = `teacherStudents.cancelHomework` for every `issued[].assignmentId` (404 counts as done) →
`issueUndone`; any failure → `undoFailed`. `issueFailures` lists names with messages.

**One student** — his card lies on the page. **Several** — rows (`draft-participant-row.tsx`: name, caption = set or state;
issued → «Выдано») + sheet on a phone, left panel + detail on a tablet; the sheet has `issueOne` «Выдать».

| Card part (`draft-participant-detail.tsx`) | Rule |
|---|---|
| Head | avatar, name (opens `teacher.student.about`), login for a namesake; issued: `Badge` `issued` + `studentHomework` «ДЗ ученика» → `teacher.student.review` **with `assignmentId`** (today the id is missing) |
| State | pending `hp.board.aiSelecting`; stale (> 15 min from `planRequestedAt`) `common.planLost` + `common.retry`; `planError` + retry (AI on) — `PlanStatusBlock` as on the lesson board: at the head of an empty set, under a set with numbers beside «Изменить с ИИ» **[MOBILE]** (the head of a long set is off the screen by then). `homeworkParams` of a draft with a deadline is never drawn: the page's own notice says it while it is true |
| Summary | `planSummary`; `editedAfterPlan` → `lb.editedManually` under it |
| Set | `TileGrid` of `NumberTile`s in number order, tile colour = the student's status; one `NumberSelectCard` of the picked number instead of the site's rows (design §1). First picked: the first counted number, else the first |
| Number card | «№ N», status dot + word; the reason chip (as on the lesson board: «Пробел», «Повторение») only when there is no status; until issued: red `Badge` `solvedChip` «уже засчитан — уберите из набора» for GREEN / YELLOW and `lb.row.inHomeworkUntil` for an active homework; statement (`MathContent`); trash button |
| Removal | at once, `lb.removedFromSet` + `common.undo` for **5 s** (`UNDO_REMOVE_MS`), text and place as on the lesson board: an inline notice right under the bin that was pressed **[MOBILE]** |
| Empty | `common.noTasksYet`; a tablet with one student says it in the right panel, which stands there from the first frame (a skeleton while the AI selects); in a row of several students — `lb.overview.noNumbers` |
| Add | «+ Добавить номер» (`planner.lessonManualAdd.label`) → sheet with `LessonNumberPicker` (several numbers, the draft's topics first, statuses, `inHomeworkUntil`, counted ones disabled with `solvedBlocked`), button `common.add`, room = 40 − set |
| AI | empty set: `lb.aiPick.open` «Подобрать ИИ», one note field, button `lb.aiPick.submit` «Подобрать задания». Non-empty: `lb.aiPick.reopen` «Изменить с ИИ» → `ai-pick-sheet` with `Segmented` `aiPick.modeEdit` «Изменить по просьбе» (default, note required, placeholder `editPlaceholder`, `<Hint>` `editNote`) · `modeReplace` «Подобрать заново» (`replaceWarning` **always visible**); buttons `lb.aiPick.submitEdit` «Изменить набор» / `lb.aiPick.submit`. No «добавить к набору». Absent while the AI selects (as on the lesson board). AI off → absent, page notice `hp.board.aiUnavailable` |
| Issued | read-only: no trash, add, AI |

`ai-pick-sheet.tsx` gains `draft?: boolean`; `aiPickModes` for a draft → `[]` or `["edit", "replace"]`; the edit sends
`{ teacherNote, edit: true }`, the replace `{ teacherNote }`.

Poll 2 s while anyone is pending; a moved signature re-reads the board. After issue, undo, deadline, items: invalidate
`["planner"]` and `["teacherStudents"]` (`invalidateStudentData`; `AROUND_LESSON_KEYS` lacks the drafts list).

### 2.8 «Черновики ДЗ» (`PlannerDraftsScreen.tsx`, `draft-row.tsx`, `draft-summary.tsx`)

- Rows: title = `soloStudentName ?? title`; caption = «{topicTitle or title} · {deadline}», deadline `hp.list.deadline` «срок
  {date}» red when passed; several students → `common.studentForms` before the deadline. Right (one element, first match): red
  count of errors (reader: `common.errorsCount`) · spinner (reader: `hp.list.selecting`) · «1/3» partly issued (reader:
  `issuedOf`) · number of problems of a solo draft (reader: `hp.list.numberForms`).
- Not issued: portions of 30, `createdAt` desc. Issued: `DisclosureRow` `hp.list.issuedPlans` «Выданные ({n})», closed, read when
  opened, portions of 30, up to 300. A draft is issued when it has students and all of them are.
- Nothing prepared: `emptyTitle` + `emptyHint` («Здесь лежат ДЗ, которые вы подготовили и ещё не выдали.»), the fold still under it.
- Tablet: list panel + summary panel; with nothing prepared the fold opens by itself so that the right panel is not empty
  **[MOBILE]**.

### 2.9 Student card (`src/screens/teacher/card/*`)

| Tab | Target |
|---|---|
| All | cards without visible titles; the name goes to `accessibilityLabel` |
| «Выдать ДЗ», «Проверка ДЗ» | on top the student's unissued drafts (★ `StudentDrafts`, §3.1): a row with the caption `studentDrafts.title` «Черновик, ученик его не видит», title «{title} · {n} номеров \| ИИ подбирает… · срок {date}», chevron; the whole row opens the draft (reader: `studentDrafts.open`); ≤ 5; none → nothing |
| «Об ученике» | counts through `joinCounts` with `about.counts.*` in `current.progress`, `current.lessonResult`, `discipline.attendance`, `discipline.homework` — a zero is not written; «Уровни» absent without levels; last lessons by `nameNearTime` («Математика», not «Математика, пт 18:30» next to its date), dates `formatDayMonth`; no speed fact. `about-profile-editor.tsx`: no card title (spoken `notes.title`), `notes.visibility` «Видят учителя и ИИ, ученик — нет. Сохраняется само.» is **always** visible, not a `Hint`; label `aiProfile.speed` «Скорость решения» |
| «Проверка ДЗ» | deadline line `review.deadlineUntil` «до 18 декабря, 19:00 · через 2 дня» without the word «Срок» (`homework-head.tsx`; `deadlineRelativeText` of `review-summary.ts` → the domain's `homeworkDeadlineText`); boxes «Красные 0», «Не отмечено 0» hidden; no «Выполнено» badge inside the fold «Выполненные ДЗ (n)» |
| Link to a card | `…/review#homework-<id>` and `?assignmentId=` expand the homework (inside «Выполненные» too) and scroll to it — works. ✎ **The same** link again on the open page must do it again and re-read the list: today `assignmentId !== focusedParam` swallows it → the tab drops `assignmentId` after the focus (`AppNavigation.setParams`, `97-sync-student-shell` §2.14, Q5) |
| «Выдать ДЗ» | a counted number (GREEN / YELLOW) is disabled with `hp.board.solvedBlocked`; words «Срок сдачи», `selectNumbersAndDeadline` |
| «Занятия» | an auto-titled lesson is named by its time, first letter capital («Пт, 18 декабря, 18:30»), caption «60 мин · …»; an own title keeps «когда · N мин» below. Chip only `ACTIVE`, or `FINISHED` outside the fold. No part captions — chip `lb.extraChip`. `howSolved` once as one hint line, not per number |

`TeacherStudentsScreen` / `create-student-sheet.tsx`: sheet title and reader label `students.list.newStudent` «Новый ученик»; no
placeholders in the name fields. `student-summary.tsx` (tablet): the two captions stay (one panel, two kinds of rows, P2),
the first from `m.shell.tabs.homeworks`; its lessons follow §2.2. `student-summary` and `about` dates: `yearMatters` instead of
«another calendar year».

### 2.10 Teacher's overview (`TeacherHomeScreen.tsx`, `home/overview-model.ts`)

| Block | Target |
|---|---|
| Next lesson | no caption; spoken `next.label` / `next.labelLive`; first line the student (solo) or `nameNearTime`; the duration is not written while the lesson runs (the bar says it). Nothing ahead: `next.emptyTitle` + button `next.compose`, no text |
| Following lessons | `nameNearTime` / the student · `formatLessonWhen` |
| «Требует внимания», «Ученики · N» | captions stay (many alike rows) but stand **inside** their cards as the first line; on a phone they are `SectionCaption` above the cards today (lines 335, 343). The calls row is titled `attention.callsTitle` «Звонки родителям», without «просроченных нет» |
| Pulse row | nothing solved in 7 days → `pulse.metaIdle` «активность {last}» instead of «0 за 7 дней · …»; spoken text unchanged |
| Footer | `pulse.all` «Список учеников» |
| «Материалы» | gone |

### 2.11 Parent calls (`src/screens/calls/*`)

- A row: a badge only for `overdue` / `due`; calm rows have none.
- ★ One muted line above the rows when fewer rows are shown than the selection holds (`counts.total > students.length`):
  `calls.summaryOverdue` «Просрочено: {n}», `calls.summaryDue` «Пора позвонить: {n}» joined with « · », zeros left out, nothing
  when both are zero. The figures are `counts` of `calls.getParentCallsOverview` (no new field).

---

## 3. Added

### 3.1 Types (`src/api/types/planner.ts`, `teacher-students.ts`, `student-study.ts`)

```ts
/** ★ Next to `title` on LessonListItem, LessonBoardModel, ScheduleLessonDto, TeacherStudentLesson and the lessons of
 *  StudentOverviewResponse.current / TeacherHomeSummary. Rendered by the server like `title` (94 R1). [PROPOSAL Q2] */
type LessonNaming = { title: string; autoTitle: boolean; nameNearTime: string };

HomeworkPlanListItem   + soloStudentName: string | null; soloItemsCount: number | null; pendingCount: number;
type HomeworkPlanList  = { serverNow; drafts: HomeworkPlanListItem[]; issued: HomeworkPlanListItem[]; draftsTotal; issuedTotal };  // ★
type HomeworkPlanListQuery = { drafts?: number; issued?: number };   // ★ 30…300; issued absent or 0 = folded, rows not read
HomeworkPlanNewModel   ✎ kicker: string | null; members + login: string | null; + topics: ComposeBoardTopic[]; + aiAvailable: boolean;
CreateHomeworkPlanInput + numberIds?: string[];       // an array = manual draft
CreateHomeworkPlanResponse.plan: CreatePlanOutcome;   // "skipped" for a manual draft
HomeworkPlanItem       − minutes − comment;           // sorted by number
HomeworkPlanParticipant + studentLogin: string | null; editedAfterPlan: boolean; planRequestedAt: IsoDateTime;
                        + statuses: Record<string, HomeworkNumberStatus>; inHomeworkUntil: Record<string, IsoDateTime>;
HomeworkPlanBoardModel − daysUntilDeadline − topicTitle; + topicIds: string[];   // the draft's topics, first in the picker
HomeworkPlanParams     + manualEdits?: Record<string, IsoDateTime>;
type StudentHomeworkDraft = { id; title; deadlineAt: IsoDateTime | null; numbersCount: number; selecting: boolean };  // ★
TeacherHomeSummary     − stats;
PickerNumber (lesson-number-picker) + blockedReason?: string | null;   // disabled, the text replaces the footnote
```

### 3.2 Methods (`src/api/client.ts`) — 134 → 136 **[PROPOSAL Q1]**

| Method | Site route | Limit | Notes |
|---|---|---|---|
| ✎ `planner.listHomeworkPlans(query?)` → `HomeworkPlanList` | page | — | was an array |
| ✎ `planner.getHomeworkPlanNewForm(src)` | page | — | several members → `topics` without marks |
| ✎ `planner.createHomeworkPlan(input)` | `POST …/homework-plans` | `api:homework-plan` 10 / 60 s | order of checks: deadline → topics → students → too many students → numbers |
| ★ `planner.setHomeworkPlanDeadline(planId, deadlineAt)` → `{ deadlineAt }` | `PATCH …/homework-plans/{planId}` | 30 / 60 s, bucket of `api:homework-plan#issue-delete` | `400 topicAndDeadlineRequired` (invalid, not storable, ≤ now) · `404 draftNotFound` |
| ✎ `planner.regenerateParticipant` | `…/regenerate` | as before | `edit: true` works for a draft; `addCount` is ignored for it |
| ★ `teacherStudents.getStudentHomeworkDrafts(studentId)` → `StudentHomeworkDraft[]` | block of the student pages | — | T own drafts, D all; ≤ 5, newest first |

`API_METHOD_TABLE` (`client.ts` ~1178, ~1186), `RATE_LIMITS`, `docs/foundation.md` counts and `tests/contract-drift.test.ts` follow.

### 3.3 Error codes and limits

| Code | HTTP | Method | Text |
|---|---|---|---|
| ★ `pickNumbers` | 400 | `createHomeworkPlan` (array given, nothing known in it) | `apiPlanner.homeworkPlans.pickNumbers` «Выберите номера для ДЗ.» |
| `tooManyMain` (reuse, `params.max` 40) | 400 | `createHomeworkPlan` | `apiPlanner.lessonItems.tooManyMain` |
| `topicAndDeadlineRequired` (reuse) | 400 | + `setHomeworkPlanDeadline` | «Укажите срок сдачи в будущем.» |
| ✗ `editNotForDraft` | | | |

Limits: set 40 (`MAX_PLAN_ITEMS`); AI set of a homework `homeworkPlanMaxItems` (default 40, 3…60); note 500; minutes 15…240
step 5; list 30 / 300; drafts on a student 5; undo 5 s (number) and 20 s (issue); stale 15 min; poll 2 s; year after 300 days.

### 3.4 Domain modules (pure, ported 1:1, `src/domain/`)

| Site | App | Differences **[MOBILE]** |
|---|---|---|
| `lib/lesson-when.ts` | `lesson-when.ts` **[PROPOSAL Q3]** — replaces the module of the same name (`lessonWhen`, `LessonWhenCopy`) and its strings `m.teacher.home.{lessonNow,lessonToday,lessonTomorrow,lessonOn,lessonWith}` | `DisplayZone`, date tables of `dates.ts` instead of `Intl` |
| `lib/auto-title.ts` | `auto-title.ts`: + `lessonNameNearTime`, `lessonRowName` | the client form takes `{ autoTitle, nameNearTime }` |
| `lib/join-counts.ts`, `homework-solved.ts`, `homework-anchor.ts` | same names | — |
| `lib/folded-list.ts`, `homework-plan-list.ts`, `lesson-list.ts` | `folded-list.ts`, `homework-plan-list.ts`, `lesson-list.ts` rebuilt on it | query by hand; + `nextFoldedShow(show, total)` (`nextLessonShow` = alias) |
| `lib/homework-deadline.ts` | + `homeworkDeadlineText` | — |
| `lib/homework-plan.ts` | `daysUntil` = calendar days in the Moscow zone, 1…60 | — |
| `lib/open-lesson.ts` | + `scheduleListParts` | — |
| `lib/schedule-view.ts` | − `groupByDay` (with the student scope) | — |
| `lib/time-zone.ts` | `time-zone.ts`: + `yearMatters`; `dates.ts`: + `formatDayMonth`, `formatDayMonthTime` (ruled by `97-sync-student-shell` §2.13) | locale instead of the Intl tag |
| `lib/teacher-attention.ts`, `teacher-students-pulse.ts` | calls row title; `metaIdle` | — |

`lib/homework-draft-topic.ts` and `lib/compose-topics.ts` are database code → mock helpers (§3.5).

### 3.5 Mock rules (`src/mock/**`)

1. `ctx.titles.lessonNearTime(row)` beside `ctx.titles.lesson(row)`; every DTO of §3.1 fills `autoTitle`, `nameNearTime`.
2. One helper builds the compose topics of a student (today inside `getLessonNewForm`, `planner.ts:1102`) and serves both forms:
   status, `lessonMark`, `inHomeworkUntil`, statements of the first topic only.
3. **Manual draft**: numbers deduplicated, unknown ones dropped, sorted by number, > 40 refused (never cut); every participant is
   created with the set, `reason: "NEW"`, `planGeneratedAt` = now; no job, no AI slot, no budget, works with the AI off.
4. **Main topic** (`setDraftMainTopic`, line 748): after an AI pick, an AI edit, a manual creation and a manual save —
   `pickMainTopicId` of all items of all participants **without** the preferred topic; `autoTitle` → «ДЗ · {topic}» cut to 200;
   an empty set changes nothing; an own title is never touched.
5. **Manual save of a draft** (`saveLessonItems`, 1496, 1565) records `manualEdits[participantId]` for HOMEWORK too →
   `editedAfterPlan` (same rule as a lesson).
6. **AI edit of a draft** (`regenerateParticipant`, 1590; `generateHomeworkPlan`, 722): the set in number order, nothing locked;
   removes and adds only what is asked; counted numbers (GREEN, YELLOW) are never added; room = `homeworkPlanMaxItems` − kept;
   nothing changed → plan error `editNoChanges`, the set stays. Reuse the interpreter of `teacher-students.ts` (`interpretEdit`,
   it knows «добавь два номера по …») — moved to `src/mock/rules/homework-edit.ts`. Errors `editInstructionRequired`,
   `editNeedsItems` as for a lesson. «Подобрать заново» uses the personal note instead of the draft's note and topic.
7. **Issue** (1931): `title = plan.autoTitle ? null : plan.title` — today the auto-title is stored in the homework (drift).
   A counted number refuses the student with `solvedConflict` (texts changed by the resync).
8. **Cancel a homework** (`teacherStudents.cancelHomework`): the participant whose `issuedAssignmentId` is this homework gets
   `issuedAssignmentId = null`, `issuedAt = null` (his `updatedAt` stays) → a draft again. Comment of `store/cascade.ts:46`
   changes; `ctx.notify.pruneHomeworkSubmitted()` follows (shell scope).
9. **Deadline**: checked by `isStorableDate`; an issued homework keeps its own deadline; no journal row, no notification.
   A participant with `homeworkParams` («Срок уже прошёл — поменяйте его и нажмите «Повторить».») recovers by the retry.
10. `daysUntil` by calendar days changes the budget of the mock model.

### 3.6 Notifications and journal

| What | Rule |
|---|---|
| Bell of a teacher: «ученик сдал решение» | shell scope; its `href` = `homeworkReviewHref(prefix, studentId, assignmentId)`, already resolved by `targets.ts` |
| Journal ✎ `homework_plan.edit` | also written for the edit of a draft: the row of `homework_plan.generate` (`planner.ts:891`) with this action, `text.key = homework_plan.edit`, `meta { lessonId, participantId }`; name «ИИ-правка ДЗ», text «Правка ДЗ по просьбе учителя для ученика {name}»; `developer-stats.ts:99` already counts it |
| Student | nothing is sent about a draft; an undone issue sends what a cancel sends today |

### 3.7 Fixtures (`FIXTURES_REVISION` 8 → 9, once for the whole sync, one author)

| Fixture | Change | Shows |
|---|---|---|
| `drafts.ts` `hp_issued` | Полина's stale stamp `hw_polina_cancelled` → `null` | «Черновик · выдано 1 из 2», primary «Выдать всем (1)» |
| `homeworks.ts` `hw_maria_done3` | `title: null` (the draft's title is automatic) | rule 7 |
| ★ `hp_solo` (Илья, deadline +2 d) | summary, `manualEdits`, one counted number (`010206`), one number of an active homework | solo page, red chip, the issue refused by `solvedConflict`, «Набор изменён вручную.» |
| ★ `hp_manual` (Мария, deadline +5 d) | no summary, four numbers, auto-title | manual draft; «Подобрать ДЗ» never run |
| `hp_past` (Илья) | as is | red deadline, `deadlinePassed`, retry after a new deadline |
| `hp_ready`, `hp_past`, `hp_solo` | as is | three drafts on Илья's «Выдать» and «Проверка» |
| an open lesson of Анна ahead without sign-ups | new or `les_open_*` | «пока никто не записался»; `les_open_empty` (Игорь) shows «никто не записался» |

`coverage.ts`: `draft.issued.staleStamp.deadlinePassed` → `draft.issued.partly.deadlinePassed` (Полина's stamp is `null`), keep `draft.issue.fullyIssued`,
`draft.issue.mixed`; add `draft.solo.countedNumber`, `draft.manual`, `draft.editedByHand`, `planner.openLesson.nobody`. The own /
others' parts of the schedule are already there (`les_igor_vera`, `les_open_full`).

---

## 4. Texts

- `npm run sync:i18n -- <site>`; the keys of this area: §1.2 removed; added and changed as quoted in §2 and §3. Changed values
  that need no code: `planErrors.homeworkParams`, `hp.board.regenerateFailed` «Не удалось запустить ИИ.», `hp.list.emptyHint`,
  `apiPlanner.homeworkPlanIssue.{missingTopicOrDeadline,deadlinePassed}`, `apiPlanner.homeworkIssue.solvedConflict{One,Many}`
  («уже засчитан ученику (решён или решён с ошибками)»), `students.assign.steps`. The word is «срок», never «дедлайн».
- Mobile-only strings:

| File | Change |
|---|---|
| `src/i18n/mobile/shell.ts` | ★ `tabs.drafts` «Черновики ДЗ» / “Homework drafts” **[PROPOSAL Q9]** |
| `src/i18n/mobile/teacher.ts` | ✗ `home.lessonNow`, `lessonToday`, `lessonTomorrow`, `lessonOn`, `lessonWith`; a running lesson says `planner.lessonStatus.ACTIVE` «Идёт» |
| `src/i18n/mobile/planner.ts` | ★ `schedule.nothingElse` (Q8); `drafts`, `draftNew`, `draftBoard`: keep `openDraft`; delete what only the budget line, the next-lesson button and the single-number add used |

---

## 5. Checklist

Shared
1. Dictionaries resynced; no removed key of §1.2 is read; `npm run typecheck` clean.
2. Domain modules of §3.4 ported with their tests; the old `lessonWhen` and its strings are gone.
3. Types and methods of §3.1–3.2, `API_METHOD_TABLE`, `RATE_LIMITS`, error codes; `contract-drift` green.
4. `autoTitle`, `nameNearTime` in every DTO of §3.1; no screen builds a title itself.

«Занятия»
5. `PlannerSegments` is deleted; «Занятия · Черновики ДЗ» switches by the title for both roles, one row at 360 pt.
6. One list without captions, untimed first; a solo auto-titled lesson shows the student once (not in the caption again).
7. Chip only for a running lesson and for today's finished one.
8. An open lesson with nobody: ahead and over have different words.
9. Menus and dialogs name the lesson by the full title.
10. «Новое занятие»: no caption over the chooser; one button text.

Lesson board
11. Subtitle «пн, 21 декабря, 16:00 · 60 мин»; none for an untimed lesson; no «Ведёте вы».
12. No live panel before the entry window; «Вход открыт · начало через 4 мин» in it.
13. Extra numbers carry «дополнительный»; no part captions; the reader still hears the parts.

Schedule
14. The day stands in the row; it is absent in the picked day's panel.
15. Two captioned parts inside one card only when a teacher has both kinds; the developer has none.
16. «Отказаться» asks; the text names the sign-ups and the missing teacher when they exist; the button is not red.
17. «Впереди занятий нет.» differs from the first-use text.

Drafts
18. The page opens without params on the chooser; its field reads «Кому ДЗ — имя или логин ученика».
19. Manual creation works with the AI off, refuses 0 and > 40 numbers, runs no job and takes no budget.
20. «всего до срока ≈ …» follows the deadline and the minutes and stays with the hints off.
21. A counted number cannot be picked in the draft form, in the draft's add sheet and in «Выдать ДЗ»; the reason is read.
22. The draft of one student has exactly one issue button; of several — one for all and one in each sheet.
23. After «Выдать» the notice offers «Отменить» for 20 s; undo makes it a draft again, also in the list and on the student card.
24. The deadline is changed from the draft; a passed one blocks the issue and says so in red.
25. A removed number returns within 5 s to the same place.
26. «Изменить с ИИ»: edit by request is the default; «Подобрать заново» warns always; no append.
27. The auto-title and the topic follow the set after every way of changing it; an own title never changes.
28. The list: prepared by 30, issued folded «Выданные (n)», partly issued stays among the prepared.
29. «ДЗ ученика» opens the very homework.

Teacher
30. Overview: no «Материалы», no caption over the next lesson; the two captions stand inside their cards.
31. Pulse of an idle student: «активность …», no «0 за 7 дней».
32. Card: no zero counts anywhere; no speed fact; «Видят учителя и ИИ …» visible with the hints off.
33. Drafts of the student above «Выдать ДЗ» and «Проверка ДЗ», both roles by their rights.
34. The same homework link pressed twice scrolls twice.
35. Calls: no badge for the calm state; the summary line only for a part of the list.

Finish
36. Fixtures and coverage of §3.7, one bump to 9.
37. `docs/foundation.md` (PlannerSegments, counts, lesson-when), design doc §1a / §7 where P1–P5 change it (contract author).
38. `npm run typecheck`, `npm run lint`, `TZ=Europe/Moscow npm run test`, `npm run test:visual` (once per sync).

---

## 6. Tests

| New (from the site) | From |
|---|---|
| `tests/domain-lesson-when.test.ts` | `tests/lesson-when.test.ts` (replaces the `lessonWhen` part of `domain-deadline-caption`) |
| `tests/domain-folded-list.test.ts` | `tests/homework-plan-list.test.ts`; + `nextFoldedShow` |
| `tests/domain-homework-solved.test.ts`, `domain-join-counts.test.ts` | same names |
| `tests/domain-homework-anchor.test.ts` | the anchor part of `tests/homework-submission-notice.test.ts` |

| Extended | What |
|---|---|
| `domain-auto-title`, `-homework-plan`, `-homework-deadline`, `-lesson-list`, `-open-lesson`, `-schedule-view`, `-teacher-attention`, `-teacher-pulse`, `-dates` / `-time-zone` | the site's new cases |
| `mock-planner-drafts` | list shape, manual creation (0, 41, unknown, duplicate numbers; AI off; order of checks), deadline (past, foreign draft, rate limit), issue title `null` for an auto-title (564–566), undo → draft again, topic refresh in the four ways |
| `mock-planner-sets` | edit of a draft: removes / adds only what is asked, never a counted number, `editNoChanges`; line 978 goes |
| `mock-teacher-students-homework` | `cancelHomework` un-stamps the draft; `getStudentHomeworkDrafts` (own / all, ≤ 5, not issued) |
| `mock-fixtures`, `contract-drift` | stale stamp list → `[]` (193); 136 methods |
| `planner-drafts`, `planner-lessons`, `planner-schedule`, `planner-board`, `planner-new-lesson`, `lesson-number-picker-logic`, `teacher-card`, `teacher-home`, `teacher-about-logic`, `calls-logic` | logic of §2 |

`tests/visual/screens.mjs`: + `draft-new-chooser` `/teacher/homework-plans/new`, `draft-solo` `hp_solo`, `draft-past` `hp_past`,
`draft-partly` `hp_issued`, `draft-full` `hp_full`.

---

## 7. Questions for the contract author

| # | Question | Proposal |
|---|---|---|
| Q1 | Names and count of the new methods | `planner.setHomeworkPlanDeadline`, `teacherStudents.getStudentHomeworkDrafts`; total 136 plus whatever the other scopes add. Alternative for the second: a `drafts` field in the answers of «Выдать» and «Проверка» — one read less, but two DTOs change |
| Q2 | Naming of a lesson on the wire (shared with the student's schedule and next-up card, `ScheduleLessonDto`) | `autoTitle` + server-rendered `nameNearTime` beside `title`; the client never gets `subject`. This changes the sentence «no DTO carries `autoTitle`» in `types/planner.ts` (94 R1) |
| Q3 | `src/domain/lesson-when.ts` exists with other content | the site's module takes the name; its only screen is `TeacherHomeScreen`, changed here (§2.10), so the old function and its five strings go in the same sync (the two sibling files keep it «until its caller goes») |
| Q4 | `editNotForDraft` | remove from `ApiErrorCode`: no code path answers it |
| Q5 | `pickNumbers` or the existing `numbersRequired` | a new code: the text differs («Выберите номера для ДЗ.» / «Передайте список номеров.») |
| Q6 | `groupByDay`, `belowHidden`, `empty.studentOpen` are used by the student too | the student scope removes its uses in the same change; the helper is deleted once, in the shared package |
| Q7 | `isCountedAsSolved` in more than one area (draft, assign, picker, mock) | `src/domain/homework-solved.ts`, one owner — the shared layer |
| Q8 | Tablet schedule when every coming lesson is in the picked day: the site drops the section, the app's second panel would be empty (design §1) | the panel stays with one muted line, ★ `m.planner.schedule.nothingElse` «Других занятий впереди нет.» / “No other lessons ahead.” (proposed by `97-sync-developer` §7.5, one text for both roles). The phone follows the site |
| Q9 | Title «Черновики ДЗ» of `planner.drafts` | `m.shell.tabs.drafts` in the shell's file (`screenTitle` reads only `m.shell.tabs`); same words as `planner.lessonsSection.drafts`; `97-sync-student-shell` §2.11 declares it too |
| Q10 | The draft as tiles + one card, not the site's rows | keep the app's kit: 40 rows with statements would grow the screen (design §1), and the lesson board next to it already works so |
| Q11 | Link to the same homework pressed again | `AppNavigation.setParams` does not exist yet: the shell builds it, the review tab uses it |
| Q12 | `HomeworkPlanBoardModel.statuses` grows with the bank (site: every mark of every student of the draft) | same as on the site; the picker needs it before the first tap |
