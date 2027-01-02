# 93 — Sync with the site: lessons (site changes 2026-12-08 … 2026-12-21)

> CORRECTION (94 R2): `ScheduleLessonDto.topicTitles` is required (`[]` when not applicable), not optional.
>
> CORRECTION (94 R17): attendance merging uses `ctx.audit.write({ …, merge: { windowMs: 120_000 } })`; there is no `ctx.audit.writeOrMerge`.

Baseline: site `dbab757` (state the mobile app mirrors after `92-sync-contract.md`) → site `af41b25`.
This file maps what changed on the site in the TEACHER / DEVELOPER lessons area — the one «Новое занятие»
form, the lesson board, the number picker, the staff schedule and the homework drafts — and tells the
implementers what to change in the app **relative to what the app has now** (`src/api/client.ts`,
`src/api/types/planner.ts`, `src/mock/members/planner.ts`, `src/screens/planner/**`). It does not edit
earlier files; where they are wrong a line starts with **CORRECTION to `<file>` §x**. Precedence: this file
overrides `92-sync-contract.md`, `91-sync-lessons.md`, `05-*` and `00-*` on the points it names; the 94
contract (reconciler) wins over it.

Markers: **[CODE]** — fact read from the site (path relative to the site repo root, commit sha);
**[DECISION]** — choice made here or by the owner (owner decisions carry their date, as written in the
site's `CLAUDE.md`); **[MOBILE]** — exists only in the app / mock.

Inputs (owner): data stays **mock**; AI generation stays mocked on the mock clock; dates are shown and entered
in the **device time zone**, rules stay in Moscow time; the visual layer is «Стекло над листом»
(`docs/design/glass-over-paper.md`): liquid glass (`<Glass>`) only on navigation and controls (dock, header
buttons, sheets, segment thumbs, floating tool islands), never on cards or rows; one screen — one task; a row
is a title + one caption + one element on the right; forms and secondary actions are folded behind a button
that opens a sheet; minimal text, explanations only inside `<Hint>`. **There are no groups.**

Sibling files: `93-sync-student.md` (student schedule, «Следующее занятие», sign-up, the student side of
`ScheduleLessonDto` and of the two new notifications), `93-sync-teacher-students.md` (student card, its
«Занятия» tab, homework assign), `93-sync-whiteboard.md` (the whiteboard `/board/{lessonId}`, ScreenId `board.main`), `93-sync-shell.md`
(notifications rendering, 401/403, date-time field, char counter), `93-sync-developer.md` (journal texts).
Where a shape is shared (`ScheduleLessonDto`, `ComposeBoardTopic`, `src/domain/schedule-view.ts`,
`src/domain/auto-title.ts`) it is declared here with the site's exact semantics; a sibling must use the same.
Display titles follow `93-sync-shell.md` §2.3 (the mock renders them, `ctx.titles.lesson(row)`).

Site sources read: `app/(dashboard)/teacher/lessons/{page,new/page,[lessonId]/page}.tsx`,
`app/(dashboard)/teacher/schedule/page.tsx`, `app/(dashboard)/teacher/homework-plans/{page,new/page,[planId]/page}.tsx`,
`app/api/teacher/lessons/**` (create, PATCH/DELETE, finish, items, result, attendance, join-requests),
`app/api/teacher/open-lessons/**`, `app/api/teacher/homework-plans/**`, `components/lesson-kind-switch.tsx`,
`lesson-form-fields.tsx`, `solo-lesson-compose-form.tsx`, `open-lesson-create-form.tsx`,
`lesson-number-picker.tsx`, `number-select-card.tsx`, `use-topic-conditions.ts`, `lesson-manual-add.tsx`,
`lesson-board-item-row.tsx`, `lesson-manage-section.tsx`, `lesson-attendance-toggle.tsx`,
`teacher-lesson-board.tsx`, `lesson-live-panel.tsx`, `teacher-student-lessons.tsx`, `lesson-compose-card.tsx`,
`schedule-lesson-list.tsx`, `deadlines-calendar.tsx`, `shbz-datetime-picker.tsx`, `char-counter.tsx`,
`teacher-homework-plan-create-form.tsx`; `lib/auto-title.ts`, `lib/lesson-board-notes.ts`,
`lib/lesson-compose-data.ts`, `lib/lesson-schedule-notice.ts`, `lib/lesson-schedule-notify.ts`,
`lib/attendance.ts`, `lib/person-name.ts`, `lib/lesson-status.ts`, `lib/open-lesson.ts`,
`lib/open-lessons-data.ts`, `lib/plan-error.ts`, `lib/schedule-view.ts`, `lib/datetime-picker-value.ts`,
`lib/char-counter.ts`, `lib/lesson-finalize.ts`, `lib/notification-text.ts`, `lib/audit-events.ts`,
`lib/platform-data.ts` (`getTeacherLessons`, `getLessonDetail`, `getHomeworkPlans`,
`getTeacherStudentLessons`, `getLessonPlanContext`), `lib/homework-plan-generate.ts`,
`lib/lesson-plan-generate.ts`, site `CLAUDE.md`; dictionaries `planner.ts`, `api-planner.ts`, `schedule.ts`,
`lesson-title.ts`, `topics.ts` (flattened and diffed `dbab757` ↔ HEAD).

Site commits of this area: `3c60088`, `91b9ce3`, `29ce96d`, `1472c68`, `0c9b4e0` (owner decisions 09.12,
parts 1–4 and fixes), `b596212`, `0d0fa46`, `fd5d1e9`, `af8d8d5`, `97306d4`, `92c856c`, `87caef3`, `bb38e10`
(QA 09.12), `2b73931`, `d126460`, `63d4e00`, `fdca04a` (QA night 10.12), `a3d261c`, `4cd0dce`, `c5994a8`,
`416f44a`, `9afdf7e`, `0d21fe4`, `f9025cc` (one «Новое занятие», 17.12), `80b7db5` (delete closes the
whiteboard, 18.12).

---

## 1. Removed

### 1.1 The open-lesson form in «Расписание»

[CODE] `app/(dashboard)/teacher/schedule/page.tsx` (`a3d261c`): the schedule no longer has a creation form.
Its place is `LessonComposeCard` («Составить занятие», hint `schedule.sections.createHint`) → `/teacher/lessons/new`.
[DECISION] owner 17.12.2026: «один вход "Новое занятие" `/teacher/lessons/new` с выбором вида; не возвращать
отдельную форму в расписание».

[MOBILE] Delete `src/screens/planner/schedule/open-lesson-form.tsx` (the header «+» sheet of
`PlannerScheduleScreen`), its state helpers in `schedule/schedule-logic.ts` (`OpenLessonFormState`,
`openLessonInput`, …) and the toast `t.form.created`. The header button of `planner.schedule` now opens
`planner.lessonNew` (§3.7).

### 1.2 Creating a lesson without a time

[CODE] `app/api/teacher/lessons/route.ts` (`b596212`): `startsAt` is required (`400 startsAtRequired`).
[DECISION] owner 09.12.2026: «дата и время занятия обязательны при создании; старые занятия без времени —
группа «Без времени» с действием «Назначить время»». The «Без времени» state still exists for old lessons
(fixtures keep some), so `LessonBoardModel.startsAt` / `LessonListItem.startsAt` stay nullable and the board's
«no time» block stays.

### 1.3 Dropdown pickers of a number

[CODE] `components/lesson-manual-add.tsx` (`9afdf7e`): «+ Добавить номер» on the board was «Тема» select →
«Номер» select (one number). Now it is the same grid of cards with conditions as the manual composer
(`LessonNumberPicker`), several numbers at once. [DECISION] owner 17.12.2026: «выбор номеров — сеткой
карточек с условиями везде, где выбираются номера; выпадающие списки не возвращать».

[MOBILE] Replace the two `Select`s of `src/screens/planner/lessons/manual-add-sheet.tsx` with the shared
picker (§2.6); `onAdd(homeworkNumberId, toExtra)` becomes `onAdd(homeworkNumberIds: string[], toExtra)`.

### 1.4 The manual selection reset on a topic change

[CODE] `components/lesson-number-picker.tsx` (`af8d8d5`): the selection is kept across topics (per-topic count
in the topic select, summary «Выбрано: 5 · тем: 2»). [MOBILE] `manual-compose.tsx` clears the selection when
the topic changes — remove that.

### 1.5 «Уже был на занятии» for any set of the student

[CODE] `lib/lesson-compose-data.ts` (`d126460`, QA 10.12): the mark came from every set of the student,
including homework drafts and future lessons. Now: only `kind = LESSON`, split into «был» / «запланирован»,
and a separate «уже в ДЗ до …» from active homework. [MOBILE] `ComposeBoardTopic.numbers[].inLesson`
(and the mock's "ANY set of this student (lessons and drafts)") is removed (§3.1).

### 1.6 Deleting a lesson by a co-leader

[CODE] `app/api/teacher/lessons/[lessonId]/route.ts` DELETE (`91b9ce3`): only the primary leader
(`Lesson.teacherId`) or a DEVELOPER may delete → otherwise `403 apiPlanner.lesson.deleteOnlyPrimary`.
[DECISION] owner 09.12.2026: «удаляет основной ведущий и разработчик; соведущий может только отказаться».
**CORRECTION to `91-sync-lessons.md` §2.1 / `client.ts` `deleteLesson` doc** («T own · D any»): T primary only.

### 1.7 Results before the lesson starts

[CODE] `…/items/[itemId]/result/route.ts` (`91b9ce3`): `result !== null && deriveLessonStatus(lesson) ===
"PLANNED"` → `409 apiPlanner.lessonResult.notStarted`; clearing (`null`) stays allowed. The board and the
student card's «Занятия» tab hide the result toggle while `status === "PLANNED"` unless a result is already
set. [DECISION] owner 09.12.2026.

### 1.8 Auto-title texts under `apiPlanner.lessons`

[CODE] `lib/i18n/dictionaries/lesson-title.ts` (`2b73931`): `apiPlanner.lessons.{autoTitle, subjects.MATH,
subjects.INFORMATICS}` moved to the top-level `lessonTitle.{autoTitle, subjects.*}` (`LessonTitleTexts`).

### 1.9 Constant «подбор идёт 1/1» chip

[CODE] `app/(dashboard)/teacher/lessons/page.tsx` (`fd5d1e9`): the chip shows only while `pendingCount > 0`
(a participant with a plan error is not pending). [MOBILE] `lessonChips()` in `lessons-list-logic.ts` derives
«selecting» from `readyCount < participantsCount` — switch to `pendingCount`.

### 1.10 Removed dictionary keys used by the app (compile breaks after `npm run sync:i18n`)

| Removed key | Used in the app | Replace with |
|---|---|---|
| `planner.lessonCompose.durationAria` | `lessons/manual-compose.tsx` | `planner.lessonCreateForm.durationLabel` (the field's one name) |
| `planner.lessonCompose.dateTimePlaceholder` | `lessons/manual-compose.tsx:154` (`accessibilityLabel` of the compact start picker) | `planner.lessonCreateForm.dateTimeLabel` (the picker goes, §2.5.3) |
| `planner.lessonCompose.{durationPlaceholder, aiPick, steps}` | not used (`lessonBoard.aiPick` is another, kept key) | — |
| `planner.lessonCreateForm.studentsLabel` | `lessons/ai-lesson-form.tsx` | `planner.lessonCreateForm.studentLabel` |
| `planner.lessonCreateForm.speedAria` | `lessons/ai-lesson-form.tsx` | `planner.lessonCreateForm.speedLabel` |
| `apiPlanner.lessons.{autoTitle, subjects.*}` | `src/mock/members/planner.ts` (createLesson, scheduleLesson, createOpenLesson), `src/mock/fixtures/builder.ts` (`lessonAutoTitle`) | `dict.lessonTitle` |
| `schedule.form.{hint, titleLabel, titlePlaceholder, dateTimeLabel, dateTimePlaceholder, durationLabel, cancel}` | `schedule/open-lesson-form.tsx` (deleted, §1.1) | the new open form uses `planner.lessonCreateForm.*` (§2.5.4) |
| `schedule.form.created` | `PlannerScheduleScreen.tsx` toast | — (the board opens instead) |

`src/screens/teacher/card/about-profile-editor.tsx` reads `students.aiProfile.speedAria` — a different key,
still present; not affected. `planner.homeworkPlans.createForm.studentsLabel` still
exists.

---

## 2. Changed

### 2.1 Who may do what

| Action | Before (app now) | Site now | Mobile |
|---|---|---|---|
| Delete a lesson | any leader, D | primary leader, D (`403 deleteOnlyPrimary`) | `LessonListItem.canDelete`, `LessonBoardModel.manage.canDelete` |
| «Отказаться» (leave as co-leader) | schedule sheet only | also on the board, in «Управление занятием»: `!D && !primary && isOpen && startsAt && deriveScheduledLessonStatus === "PLANNED"` | `manage.canLeave` → `releaseLessonLead` |
| Set an item result | any time | not before the start (`409`) | toggle hidden while `PLANNED` (unless set) |
| Attendance chip | shown when not PLANNED | unchanged (hidden before start) | unchanged |
| «Перенести» (move) | the board's «no time» block only | any leader / D while `startsAt && status === "PLANNED"` | board «⋯» → move sheet (§2.7.3). CORRECTION (102 · 3.1): in the one lesson menu of every list, until the minute of the start by the clock; later the row is grey |
| «Доска» (whiteboard) | — | when `startsAt && whiteboardPhase(lesson, now) === "open"` (30 min before start … 1 h after end) | board header button (§2.7.1) |
| Finish | ACTIVE | unchanged | unchanged |

[CODE] `app/(dashboard)/teacher/lessons/[lessonId]/page.tsx` (`manage = { canDelete: isDeveloper || isPrimary,
canLeave: !isDeveloper && !isPrimary && lesson.isOpen && Boolean(lesson.startsAt) &&
deriveScheduledLessonStatus(lesson) === "PLANNED", primaryName }`).

### 2.2 Wording «урок» → «занятие»

[CODE] dictionaries (`29ce96d`, `1472c68`): «урок» → «занятие», «открытое занятие»; en «lesson», «open lesson».
[DECISION] owner 09.12.2026. Changed site leaves of this area (values come with `npm run sync:i18n`):
`planner.common.errorsCount` («ошибка подбора: {n}»), `planner.lessonStatus.{PLANNED, FINISHED}`
(«Запланировано», «Завершено»), `planner.planErrors.{unavailable, noCandidates}`,
`planner.lessonsList.{kicker, title, hint, hintEmpty}`, `planner.lessonNew.{title «Новое занятие»,
forStudent «Выберите ученика», aiUnavailable}`, `planner.lessonDetail.fallbackKicker`,
`planner.lessonCreateForm.{createFailed, creating, dateTimeLabel, titleLabel, titlePlaceholder «Необязательно.
Иначе: Математика, суббота 18:00»}`, `planner.lessonDelete.{title, failed}`, `planner.lessonBoard.{finish,
finishFailed, mainPart, extraPart, noTime, delete*, scheduleFailed, dateTimeAria, row.beforeLesson,
manage.title, live.*}`, `planner.homeworkPlans.list.emptyHint`, `apiPlanner.lesson.*`, `apiPlanner.lessons.*`,
`apiPlanner.lessonFinish.*`, `apiPlanner.lessonItems.participantNotFound`, `apiPlanner.lessonResult.itemNotFound`,
`schedule.form.submit` («Создать открытое занятие»), `schedule.card.*`, `schedule.calendar.*`.

[MOBILE] `src/i18n/mobile/planner.ts` (ru and en) still says «урок»: `lessonBoard.actions` «Действия с уроком»,
`lessonBoard.finishTitle` «Завершить урок?», `lessonBoard.noTime` «Без времени урок не начнётся»,
`lessonBoard.resultGroupAria` «Итог урока, …», `lessonsList.empty` «Уроков пока нет», `lessonsList.openLesson`
«Открыть урок «…»» → «занятие» forms («Действия с занятием», «Завершить занятие?», «Без времени занятие не
начнётся», «Итог занятия, {number}», «Занятий пока нет», «Открыть занятие «{title}»»). en: «lesson» stays.

### 2.3 Lesson titles are built at display, in the viewer's language and zone

[CODE] `lib/auto-title.ts` `lessonDisplayTitle` (`2b73931`); every lesson title on the site (lessons list,
board, schedule, homework-draft kicker «После занятия …», student card lessons, notifications) goes through
it. [DECISION] owner 09.12.2026: «автоназвание строится при показе на языке и в поясе зрителя
(`lessonDisplayTitle`, `dict.lessonTitle`); `Lesson.title` — снимок на языке создателя для журнала, PDF и
Telegram».

[MOBILE] [DECISION] as `93-sync-shell.md` §2.3 (92 R20: the mock renders server texts in the session locale
and `DEVICE_ZONE`): DTO shapes keep one `title`, and **every planner read returns the display title** —
`ctx.titles.lesson(row)` = `lessonDisplayTitle(row, dict(sessionLocale).lessonTitle, sessionLocale,
DEVICE_ZONE)` — in `listLessons`, `getLessonBoard`, `getSchedule`, `getHomeworkPlanBoard` (`sourceLesson.title`),
`getHomeworkPlanNewForm` (`kicker`); notifications keep the snapshot `title` + `autoTitle` / `subject` params and
the shell renders them (§2.10). Screens show
`title` as received; no `autoTitle` / `subject` on the wire. Writes store the snapshot in the session locale
and `DEVICE_ZONE` (fixtures: ru, `SCHOOL_ZONE`) with `dict.lessonTitle`. A move (`scheduleLesson`) changes the
shown title on the next read. The site's `apiPlanner.lessons.autoTitle` texts no longer exist (§1.8).

### 2.4 Lessons list (`planner.lessons`)

[CODE] `app/(dashboard)/teacher/lessons/page.tsx` (`fd5d1e9`, `91b9ce3`, `2b73931`):

- Sections, in this order, empty ones dropped:
  1. **«Без времени»** (`planner.lessonsList.untimed`) — `!startsAt && status !== "FINISHED"`, `createdAt` desc;
  2. «Сегодня» — the rest whose day (`startsAt ?? createdAt`, **device zone**) is today, ascending;
  3. «Ближайшие» — not today, `status !== "FINISHED"`, ascending;
  4. «Прошедшие» — not today, `FINISHED`, descending.
  (Before: untimed lessons sat in «Сегодня» by `createdAt`.)
- Title: `lessonDisplayTitle`. Caption: the start or `planner.common.noTimeShort` («время не назначено»).
- Errors chip `planner.common.errorsCount {n}` when `failedCount > 0`; its site tooltip
  `planner.common.errorsCountLessonHint`. «подбор идёт {ready} / {total}» only when `pendingCount > 0`.
- An untimed row's action is «Назначить время» (`planner.lessonsList.assignTime`, opens the board, whose time
  block is first); a timed row's is «Открыть».
- Delete only for `DEVELOPER || lesson.teacherId === viewer`.
- Compose entry: `LessonComposeCard` («Составить занятие», hint `lessonsList.hint` / `hintEmpty`).

[MOBILE] Layout per §1 of the design doc: one `ListCard` per section (section caption = the site's group name);
a row = title (the received display title) + ONE caption (the time, or `noTimeShort`; for an untimed row the
caption is coloured as attention — [DECISION] it is the one state that needs action) + ONE element on the right:
the errors count (red, `errorsCount` in its `accessibilityLabel`) when `failedCount > 0`, else a spinner glyph
while `pendingCount > 0`, else nothing / the audience (`lessonAudience`, existing). The row opens the board
(no «Открыть» / «Назначить время» buttons); `assignTime` and `errorsCountLessonHint` go into the row's
`accessibilityLabel`. The header button «Составить» → `planner.lessonNew` stays (the site's compose card is
the same entry, design §7: an «Add…» action is a header button). `lessonsList.hint` / `hintEmpty` → one
`<Hint>` under the header (hint pref). Delete stays on the board (§2.7.6); wherever the app shows delete, it
is gated by `canDelete`.

`groupLessons()` (`lessons-list-logic.ts`) gains the `untimed` section key first: `LessonSectionKey =
'untimed' | 'today' | 'upcoming' | 'past'`.

### 2.5 «Новое занятие» (`planner.lessonNew`) — one screen, two kinds

[CODE] `app/(dashboard)/teacher/lessons/new/page.tsx`, `components/lesson-kind-switch.tsx`,
`lesson-form-fields.tsx`, `solo-lesson-compose-form.tsx`, `open-lesson-create-form.tsx`
(`a3d261c`, `4cd0dce`, `c5994a8`, `416f44a`, `0d21fe4`, `f9025cc`). [DECISION] owner 17.12.2026.

#### 2.5.1 The kind switch

`kind = params.kind === "open" ? "open" : "solo"`. A segmented control at the top of every state:
«Одному ученику» (`planner.lessonNew.kinds.solo`) · «Открытое, с записью» (`kinds.open`), aria `kinds.aria`.
Switching **replaces** the URL: solo → `/lessons/new` (keeping `?studentId` when present), open →
`/lessons/new?kind=open` (drops `studentId`).

[MOBILE] `ScreenParams["planner.lessonNew"] = { studentId?: string; kind?: "open" }`. The switch is a
`Segmented` in the `DetailAppBar` `aside` (the page's one segmented row; the glass thumb is a control).
Switching calls `nav.replace({ screen: "planner.lessonNew", kind: "open" })` /
`nav.replace({ screen: "planner.lessonNew", studentId })`. Route params are untrusted: any other `kind`
value means solo.

#### 2.5.2 Solo, no student — the chooser

Unchanged in data (`getLessonTargets`, favorites ★, search, `nextShow`). Section title `lessonNew.forStudent`
«Выберите ученика» (new wording). Empty texts as before (`dict.students.scope.notFoundHint`,
`dict.students.toolbar.emptyHint`, `favoritesEmptyHint`, `lessonNew.noStudents`). A row opens
`nav.replace({ screen: "planner.lessonNew", studentId })`.

#### 2.5.3 Solo, a student chosen — one form for AI and manual

Site order (one card): **Кто** → **Когда** → **Задания** → sticky actions.

| Field | Rule | Keys |
|---|---|---|
| Student | read-only + «Сменить» (replace → chooser) | `lessonCreateForm.studentLabel`, `changeStudent` |
| Speed (AI only) | Select 1…10 + «Не указана», default = profile speed | `lessonCreateForm.speedLabel` «Скорость решения», `speedNotSet`; `speedHint` is a **ui-hint** |
| Date and time | required; day + time, no past (§2.11) | `lessonCreateForm.dateTimeLabel`, `dateTimePlaceholder` |
| Duration | 15…240, step 5, default 60 | `lessonCreateForm.durationLabel` |
| Title | optional, ≤ 200, char counter (§2.11) | `lessonCreateForm.titleLabel`, `titlePlaceholder` |
| Tasks | segmented AI / manual; AI disabled when `!aiAvailable`, manual disabled when no topics; default `aiAvailable \|\| topics.length === 0 ? "ai" : "manual"` | `lessonCreateForm.tasksLabel`, `lessonCompose.modeAi`, `modeManual`, `modeAria`, `aiUnavailable` |
| AI: wishes | ≤ 500, char counter | `lessonCreateForm.noteLabel`, `notePlaceholder` |
| Manual: numbers | `LessonNumberPicker` (§2.6); summary `lessonCompose.selected {n}` / `selectedAcrossTopics {n, topics}` + «Снять выбор» `clearSelection` | `lessonCompose.*` |
| Submit | disabled until the time is complete and not past (+ ≥ 1 number in manual) | AI `lessonCreateForm.submit` «Подобрать задания» / `creating`; manual `lessonCompose.compose` «Составить занятие» / `composing` |

- Date, duration and title are **kept** across the AI ↔ manual switch (`EMPTY_LESSON_WHEN = { startsAt: "",
  duration: "60", title: "" }`); the manual mode now has a title too (before: none).
- Bodies of `POST /api/teacher/lessons`: AI `{ studentIds: [id], title?, startsAt, durationMinutes,
  teacherNote, speeds: { [id]: speed | null } }`; manual `{ studentIds: [id], title?, startsAt, durationMinutes,
  topicIds: [], teacherNote: "", skipPlan: true, numberIds }`. `title` is trimmed and omitted when empty.
- Success — also a 503 that carries `lessonId` — opens the board `/lessons/{id}?studentId=`.
- Errors: the response `error`, else `createFailed` (AI) / `composeFailed` (manual), network →
  `planner.common.networkError`; the error is scrolled into view (`LessonFormError`).
- `!aiAvailable` banner above the card: `lessonNew.aiUnavailable` (new wording: «Номера на занятие выберите
  вручную»).

[MOBILE] One scrolling form on the screen (not a sheet: the form IS the screen's task). The current header
`Segmented` AI/manual moves into the form as the «Задания» field (it is a field, not page tabs). Sections
without captions (design §1a), in the site's order. The student field is a pressable row (title = name,
right glyph `chevronRight`, `accessibilityLabel` = `studentLabel` + name + `changeStudent`) that replaces the
route with the chooser — no separate «Сменить» button. `speedHint` → `<Hint>`. The submit button is pinned
above the keyboard / dock (as the site's sticky bar). `aiUnavailable` is a `Notice` (tone warning) above the
form. Reuse `DurationStepper`; `durationDecrease/Increase` of `m.planner.lessonNew` stay. `new-lesson-logic.ts`
`buildAiLessonInput` / `buildManualLessonInput` take one shared `LessonWhen` value (`{ startsAt, duration,
title }`) and add `title` to the manual body; `m.planner.lessonNew.start` («Начало», the compact picker of the
manual composer) is removed — one date-time field for both modes.

#### 2.5.4 Open — `?kind=open`

| Field | Rule | Keys |
|---|---|---|
| Hint | ui-hint | `lessonNew.kinds.openHint` |
| Capacity | 1…30, default 10 | `schedule.form.capacityLabel` |
| Leader (DEVELOPER only) | Select of every TEACHER (name asc) + «Без ведущего» | `schedule.form.teacherLabel`, `teacherNone`, `teacherAria` |
| Date and time, duration, title | the same `LessonWhenFields` as solo | `lessonCreateForm.*` |
| Submit | disabled until the time is complete and not past | `schedule.form.submit` «Создать открытое занятие» / `schedule.form.creating` |

Errors: `schedule.form.dateRequired` (client), the response `error`, else `schedule.form.createFailed`;
network → `schedule.card.networkError`. **Success → the board of the new lesson** (`router.push(prefix/lessons/{id})`).
[DECISION] owner 09.12.2026: «после создания открытого занятия открывается его доска».

[MOBILE] Same screen, same field order and components as solo. `CountStepper` for capacity
(`m.planner.schedule.capacityDecrease/Increase` stay); the developer's leader Select reads
`accounts.listAccounts` as now. `createOpenLesson` (contract unchanged) → `nav.replace({ screen:
"planner.lessonBoard", lessonId })`; invalidate `planner.getSchedule` and `planner.listLessons`.

### 2.6 The number picker — one grid everywhere

[CODE] `components/lesson-number-picker.tsx`, `number-select-card.tsx`, `use-topic-conditions.ts`
(`9afdf7e`, `0d21fe4`, `f9025cc`, `af8d8d5`, `d126460`):

- Topic `Select`; option label `format(plural(locale, topic.totalNumbers, lessonCompose.topicOptionForms),
  { title, n })`, and when numbers of that topic are picked `format(lessonCompose.topicOptionSelected,
  { label, n: pickedInTopic })`.
- A grid of `NumberSelectCard`s (number, status badge, condition via KaTeX, footnote, selected state).
  `status === undefined` → **no badge** (the board's add: the bank has no student statuses; before it said
  «Не отмечено» on every card); `null` → «Не отмечено».
- Conditions: the first topic's come with the page; others load on selection. While loading
  (`conditionLatex === undefined`) the card shows a skeleton; a failed load → `{}`, no skeleton, no condition.
- Footnote: the join (« · ») of `lessonCompose.alreadyInLesson` («Уже был на занятии», `lessonMark ===
  "past"`) / `lessonCompose.plannedInLesson` («Есть в запланированном занятии», `"planned"`) and
  `lessonCompose.inHomeworkUntil {date}` (`date` = day + short month in the viewer's zone). The footnote is
  part of the card's aria label. Marks never disable a card.
- The selection survives topic changes; `countSelectedTopics(topics, selectedIds)` feeds
  `selectedAcrossTopics`.

Used by: the solo manual mode (§2.5.3), the board's «+ Добавить номер» (§2.7.7) and the student card's
«Занятия» tab manual add (teacher-students area).

[MOBILE] Move the grid into a shared composite `src/components/lesson-number-picker/` (two areas use it;
CLAUDE.md: a helper two areas need goes to `src/components`) built on `@/components/number-select-card`
(FlashList grid, existing). `NumberSelectCard` gains: `status?: HomeworkNumberStatus | null` (undefined = no
badge), `conditionLatex?: string | null` (undefined = skeleton), footnote in the `accessibilityLabel`. The
manual composer and the board's add sheet render it; the add sheet keeps its two buttons «В основную» /
«В доп.» (`lessonManualAdd.toMain` / `toExtra`) with the summary `lessonCompose.selected {n}`.

### 2.7 Lesson board (`planner.lessonBoard`)

#### 2.7.1 Header, leaders line, whiteboard

[CODE] `app/(dashboard)/teacher/lessons/[lessonId]/page.tsx`, `components/teacher-lesson-board.tsx`
(`91b9ce3`, whiteboard `15.12`):
- Title `lessonDisplayTitle`; kicker uses `planner.common.noTimeShort` when there is no time.
- Leaders line (all roles): names, primary first, the viewer replaced by `lessonDetail.you` («вы»):
  0 leaders → `lessonDetail.noLeader`; only the viewer → `lessonDetail.leadersSelf` («Ведёте вы»);
  1 → `leadersOne {names}` («Ведёт: …»); > 1 → `leadersMany {names}` («Ведут: Анна Петрова, вы»).
  [DECISION] owner 09.12.2026.
- «Доска» (`dict.whiteboard.open`, icon pen) when `startsAt && whiteboardPhase(lesson, now) === "open"` → the
  whiteboard `/board/{lessonId}`; during the lesson it is the main button.

[MOBILE] The leaders line is the board header's one caption line (under the title, grey); on a tablet it sits
in the detail panel's meta. The whiteboard button is specified by `93-sync-whiteboard.md` C2 and accepted
here: a `Button` (icon `pen`, `dict.whiteboard.open`) in the `DetailAppBar` `aside` — primary while the lesson
is not FINISHED, secondary after; shown while `whiteboardPhase({ startsAt, durationMinutes },
correctedNow(serverNow, …)) === "open"`, re-evaluated every 30 s; press → `board.main { lessonId }`. It is not
put into «⋯». The board's own «⋯» (`right`) keeps the secondary actions (§2.7.3, §2.7.5).
`whiteboardPhase` is ported by the board area (`src/domain/whiteboard.ts`).

#### 2.7.2 Results hidden before the start

`resultsHidden = status === "PLANNED"`: the item row shows no result toggle (unless a result is already
set — then it can be cleared), result hotkeys are off; the server rejects a new result (§1.7).
[MOBILE] `item-result-bar.tsx` / `board-item-card.tsx` get `resultsHidden`; `showsAttendance` unchanged.

#### 2.7.3 «Перенести» (move) and «Назначить время»

`canMove = Boolean(startsAt) && status === "PLANNED"` → button «Перенести» (`lessonBoard.move`) opens the time
block: text `lessonBoard.moveHint` («Новое время занятия. Ученики получат уведомление о переносе.»), the
date-time picker (`requireTime`, placeholder `dateTimeAria`), «Перенести» (`moveSubmit`) and «Отмена»
(`planner.common.cancel`). Submit disabled when the value is empty, without time, in the past, or equal to the
current start. A lesson without time (not FINISHED) shows the same block open, text `lessonBoard.noTime`,
button `lessonBoard.schedule`. Both call `PATCH /teacher/lessons/{id}` (`scheduleLesson`, contract unchanged).

[MOBILE] `schedule-banner.tsx` (the untimed block, a card under the header) keeps its place and gets
`requireTime`. «Перенести» is an action of the board «⋯» sheet (shown when `canMove`) that opens a
`BottomSheet` with the `DateTimeField` (`requireTime`), `moveHint` inside a `<Hint>`, and one button
`moveSubmit`; the sheet's close is the cancel. Same disabled rule. On success the sheet closes and the board
refetches.

#### 2.7.4 Participants

- A single participant on a live lesson is always expanded: `collapsible = isLive && participants.length > 1`.
- Attendance chip label by the student's gender: `attendanceLabelFor(labels[value], studentName)`
  (`planner.attendance.labels.<V>.{label, female, neutral}`; «был / была / присутствие»). [DECISION]
  owner 09.12.2026.
- Attendance sync: a server value that differs from a fresh local click is ignored for
  `ATTENDANCE_SYNC_GRACE_MS = 10 000` (`acceptServerAttendance`) — the board refetches on every event and
  used to overwrite the click.
- Plan summary + «Набор изменён вручную.» (`lessonBoard.editedManually`) when `participant.editedAfterPlan`.
- Empty set: `planner.common.noTasksFinished` («На занятии заданий не было.») when `status === "FINISHED"`,
  else `noTasksYet`.
- A FINISHED lesson's participant with no items gets neither «+ Добавить номер» nor AI pick (before: AI pick
  hidden on FINISHED, add shown).
- Item chip `lessonBoard.row.inHomeworkUntil {date}` («уже в ДЗ до 24 дек.») when the number is in an active
  homework of the student (`item.inHomeworkUntil`). [DECISION] owner 09.12.2026: «из реальных ДЗ
  (`activeHomeworkUntil`)», without a ban.

[MOBILE] `attendance-chip.tsx` takes `studentName` and uses `attendanceLabelFor`; its local
optimistic value is guarded by `acceptServerAttendance` (keep `{ value, since }` per participant in
`use-lesson-board.ts`). `participant-detail.tsx` appends `editedManually` after the summary.
`board-item-card.tsx`: the `inHomeworkUntil` chip is the item's one caption when present (neutral grey — a
fact, not an alarm; design §1.3). Single-participant expansion: on a phone the participant list already opens
a participant detail; when `participants.length === 1 && isLive`, render the participant detail inline instead
of the one-row list.

#### 2.7.5 «Управление занятием» — delete vs leave

[CODE] `components/lesson-manage-section.tsx`: text under the title — `canDelete` → `lessonBoard.deleteDescription`;
else with a primary name → `manage.coLeaderLeave {name}` (canLeave) / `manage.coLeaderOnly {name}`; without →
`manage.coLeaderLeaveNoPrimary` / `coLeaderOnlyNoPrimary`. Buttons: delete (confirm `lessonDelete.*`) when
`canDelete`; «Отказаться» (`manage.leave`, confirm `manage.leaveTitle` / `leaveDescription`, failure
`manage.leaveFailed`) when `canLeave` → `DELETE /teacher/open-lessons/{id}/lead`, then → `/schedule`.
DEVELOPER leaders select unchanged (`schedule.board.leader*`).

[MOBILE] The board «⋯» sheet: «Удалить» only when `manage.canDelete`; new action «Отказаться»
(`manage.leave`, icon `logout`) when `manage.canLeave` → `Dialog` (`leaveTitle`, `leaveDescription`) →
`planner.releaseLessonLead(lessonId)` → `nav.replace({ screen: "planner.schedule" })` + invalidate
`planner.getSchedule`, `planner.listLessons`. Error → `Notice` with `errorText(err)` (fallback
`manage.leaveFailed`). The explanatory `coLeader*` texts are shown only inside `<Hint>` at the bottom of that
sheet when neither delete nor leave is available or when only leave is (one line, hint pref); they are
always in the sheet's `accessibilityLabel`. A `403 deleteOnlyPrimary` (stale `manage`) shows its message and
refetches the board.

#### 2.7.6 Delete

Unchanged except the gate (§2.1) and: the delete also closes the whiteboard (`forgetWhiteboardLesson`,
`80b7db5`) and the `lesson-cancelled` notification params gain `autoTitle` / `subject` (§2.10).

#### 2.7.7 «+ Добавить номер»

The shared picker over the bank minus the participant's numbers, no status badges, footnote
`inHomeworkUntil` from `participant.inHomeworkUntil`, multi-select, «В основную» / «В доп.». The save sends the
whole set (`saveLessonItems`, unchanged); the board then shows `editedManually` if the AI had summarised it.

#### 2.7.8 Live refresh at the start

[CODE] `components/lesson-live-panel.tsx` (`fdca04a`): the board refreshes once when the lesson opens, once
**when it starts by schedule** (new: `canLeave` disappears, «Завершить» appears) and once when it closes.
[MOBILE] `nextScheduleRefreshDelay()` in `board-logic.ts` must include the start instant (`startsAt`) between
`lessonOpensAt` and `lessonClosesAt`.

### 2.8 Staff schedule (`planner.schedule`)

[CODE] `app/(dashboard)/teacher/schedule/page.tsx`, `components/schedule-lesson-list.tsx`,
`components/deadlines-calendar.tsx`, `lib/open-lessons-data.ts`, `lib/schedule-view.ts`
(`a3d261c`, `91b9ce3`, `b596212`, `fdca04a`):

- No form (§1.1); compose card → «Новое занятие».
- Below the month: «Ближайшие занятия» **without the selected day's lessons** (`withoutSelectedDay`, they are
  in the day panel already). When some were hidden: `schedule.calendar.belowHidden` (ui-hint); when every
  lesson of the list is in the selected day: `schedule.calendar.belowAllInDay` instead of the list.
- Row meta: `studentNames` (non-open lessons, staff only) first; then leaders: for a TEACHER on his own lesson
  `schedule.card.coTeachers {names}` of `otherTeacherNames` (nothing when he leads alone); otherwise
  `teachers {names}` / `teacher {name}` of `otherTeacherNames` / `noTeacher` when there is no leader; then
  seats for an open lesson. Badge «Не для записи» (`privateBadge`) only for a non-open lesson **without**
  students. Title `lessonDisplayTitle`.
- The page re-renders at `nextScheduleChangeAt(lessons, serverNow)` (a lesson's start or end by schedule),
  not only on events.

[MOBILE] `schedule-logic.ts` `upcomingLessons(lessons)` → `upcomingLessons(lessons, selectedKey, zone)` built on
`withoutSelectedDay`; `StaffLessonList` shows `belowHidden` as a `<Hint>` and `belowAllInDay` as the list's
empty line. `staffLessonMeta()` follows the site's order but, per design §1a (one caption), returns the
**first** applicable part: `studentNames.join(", ")` → else the leaders phrase → else nothing; seats stay the
right element (`m.planner.schedule.seatsShort` «3/10»); the full meta goes into the row's
`accessibilityLabel`. `staffBadge()` gives `private` only when `!isOpen && studentNames.length === 0`.
The screen schedules one refetch at `nextScheduleChangeAt(lessons, serverNowMs)` (re-armed after each fetch,
`useScreenFocused` aware) in addition to the existing `schedule-changed` invalidation. The header button
(`schedule.sections.create` «Новое занятие», icon `plus`) opens `planner.lessonNew` (no params);
`schedule.sections.createHint` → its `accessibilityHint`.

### 2.9 Homework drafts (`planner.drafts`, `planner.draftNew`, `planner.draftBoard`)

[CODE] `app/(dashboard)/teacher/homework-plans/**`, `components/teacher-homework-plan-create-form.tsx`
(`91b9ce3`, `29ce96d`, `2b73931`):
- The «После занятия …» kicker (`homeworkPlans.*.afterLesson`) uses `lessonDisplayTitle` of the source lesson.
- The drafts list errors chip has the tooltip `planner.common.errorsCountDraftHint`.
- The deadline picker disables past days (`disablePastDays`); the teacher note's counter `n / 500` is shown
  only near the limit (`CharCounter`).
- Plan errors of draft participants are journaled (`ai.plan_failed`), and AI edits (`homework.ai_edit`).
- `homework-plans` routes: only 401/403 (`apiAuthFailure`) — no contract change.

[MOBILE] `HomeworkPlanBoardModel.sourceLesson.title` and `HomeworkPlanNewModel.kicker` are built by the
mock with `ctx.titles.lesson(sourceLesson)` instead of the stored title (§2.3); the drafts list row's
errors glyph gets `errorsCountDraftHint` in its `accessibilityLabel`; the draft deadline `DateTimeField`
gets `disablePastDays`; the note `Input` shows the counter per §2.11. `HomeworkPlanListItem` is unchanged
([DECISION]: the site computes `pendingCount` for drafts but shows nothing new with it).

### 2.10 Notifications and realtime triggered by lessons

[CODE] `app/api/teacher/lessons/route.ts`, `[lessonId]/route.ts`, `[lessonId]/finish/route.ts`,
`lib/lesson-finalize.ts`, `[lessonId]/join-requests/[requestId]/route.ts`, `lib/lesson-schedule-notice.ts`,
`lib/lesson-schedule-notify.ts`, `lib/notification-text.ts` (`b596212`, `63d4e00`):

| Trigger | Before | Now |
|---|---|---|
| `createLesson` | `lesson-activity` to students + `schedule-changed` only when timed | always both (every lesson is timed) + notification **`lesson-scheduled`** to each student when `lessonScheduleNotice(...) === "scheduled"` |
| `scheduleLesson` (PATCH) | events | events + `lesson-scheduled` (`variant: "moved"` when moved; `scheduled` when an untimed regular lesson gets a time; nothing for an open lesson getting its first time, for the same time, or a time already over) |
| `finishLesson`, lazy finalisation | `lesson-activity` to the teacher | also `lesson-activity` to **each student** (the student's open «Урок» tab stopped showing submit buttons only after reload) |
| `decideJoinRequest` | `lesson-activity` | + notification **`lesson-join-decided`** to the student |
| `deleteLesson` (open, before start) | `lesson-cancelled` `{ title, startsAt }` | `{ title, startsAt, autoTitle?: true, subject? }` |

Params: `lesson-scheduled` `{ title, startsAt, autoTitle?: true, subject?, variant?: "moved" }`, href
`/student/deadlines`; `lesson-join-decided` `{ title, decision: "approve" | "decline", startsAt?, autoTitle?:
true, subject? }`, href `/student/lesson` (approve) or `/student/deadlines` (decline). The reader's text
re-builds an auto-title with `lessonDisplayTitle` (shell area, `src/domain/notification-text.ts`).

### 2.11 Entering a lesson start, char counters

[CODE] `components/shbz-datetime-picker.tsx`, `lib/datetime-picker-value.ts` (`b596212`, `0c9b4e0`, `fdca04a`);
`lib/char-counter.ts`, `components/char-counter.tsx` (`29ce96d`). [DECISION] owner 09.12.2026.
- `requireTime` (lesson start: new lesson, open lesson, board time block / move): picking a day keeps a
  day-only value («2026-12-01») — no 23:59 default; under the field `topics.widgets.datetime.timeRequired`
  until a time is picked; past days and past hours of today are disabled; minutes step 5
  (`PICKER_MINUTE_STEP`) plus an off-step selected minute; the hour list opens at the current hour today,
  else 18:00 (`PICKER_DEFAULT_HOUR`); a value already in the past shows `topics.widgets.datetime.timeInPast`.
  Hour picked today in the past → bumped to the next future 5-minute slot (`bumpPickerValueToFuture`).
- `disablePastDays` (homework deadlines: draft new, assign): past days disabled; deadlines keep 23:59.
- Char counter «287 / 300» only when less than 20 % of the limit is left (`isCharCounterVisible`).

[MOBILE] `src/ui/date-time-field.tsx` (shared, `93-sync-shell.md`) gets `requireTime?: boolean` and
`disablePastDays?: boolean` with exactly these rules (ported `src/domain/datetime-picker-value.ts`); this
area passes `requireTime` on every lesson start and `disablePastDays` on the draft deadline. The new-lesson
and move submit rules use `pickerTimeMissing` / `pickerValueInPast` from the same module. Inputs with a limit
(title 200, wishes 500, draft note 500) show the shared counter.

### 2.12 Plan errors

[CODE] `lib/plan-error.ts`, `lib/audit-events.ts`, `lib/lesson-plan-generate.ts`, `lib/homework-plan-generate.ts`
(`91b9ce3`, `87caef3`): a participant's plan error (any code except `failed`, which the model call journals
itself) writes an `ai.plan_failed` journal row `{ name, reason: code }`; a manual non-empty set saved on the
board **clears `planError`** and sets `planGeneratedAt ??= now` (`0d0fa46`); for `kind = LESSON` a manual set
change records `Lesson.planParams.manualEdits[participantId] = now` (`withManualEdit`). The AI dossier skips
lessons that have not started (`lessonHistoryDate`).

---

## 3. Added

### 3.1 Types

```ts
// src/api/types/planner.ts
/** «был на занятии» / «в запланированном (или без времени) занятии» — `lessonNumberMarks`. */
export type LessonNumberMark = "past" | "planned";

/** A leader of a lesson; primary first, then co-leaders by join order (deduplicated). */
export type LessonLeader = { id: string; name: string };

/** What the viewer may do in «Управление занятием» — computed by the server at response time. */
export type LessonManageAccess = {
  /** DEVELOPER or the primary leader (`Lesson.teacherId === viewer`). */
  canDelete: boolean;
  /** TEACHER co-leader (not primary) of an open, timed lesson that has not started by schedule. */
  canLeave: boolean;
  /** The primary leader's name, null when there is none. */
  primaryName: string | null;
};

export type LessonListItem = {
  id: string;
  /** ✎ semantics: the display title (`ctx.titles.lesson`, 93-sync-shell §2.3), not the stored snapshot. */
  title: string;
  status: DerivedLessonStatus;
  durationMinutes: number;
  createdAt: IsoDateTime;
  startsAt: IsoDateTime | null;       // null only for old lessons → section «Без времени»
  soloStudentName: string | null;
  isOpen: boolean;
  hasTeacher: boolean;
  participantsCount: number;
  readyCount: number;
  failedCount: number;
  /** ★ `planSelectionCounts`: neither `planGeneratedAt` nor `planError`. */
  pendingCount: number;
  /** ★ DEVELOPER, or the viewer is the primary leader. */
  canDelete: boolean;
};

export type ComposeBoardTopic = {
  id: string;
  title: string;
  totalNumbers: number;
  conditionsLoaded: boolean;
  numbers: {
    id: string;
    number: string;
    /** The student's status; null = «Не отмечено». */
    status: HomeworkNumberStatus | null;
    // ✗ inLesson: boolean
    /** ★ The number is in a LESSON (not a draft) set of this student: past (started) wins over planned. */
    lessonMark: LessonNumberMark | null;
    /** ★ Nearest deadline (≥ now) of an active homework of this student containing the number. */
    inHomeworkUntil: IsoDateTime | null;
    conditionLatex: string | null;
  }[];
};

export type CreateLessonInput = {
  studentIds: string[];
  title?: string;
  durationMinutes?: number;
  /** ✎ REQUIRED now (`400 startsAtRequired` when absent). */
  startsAt: IsoDateTime;
  topicIds?: string[];
  teacherNote?: string;
  speeds?: Record<string, number | null>;
  skipPlan?: boolean;
  /** Deduplicated, first `LIMITS.maxItemsPerPart` (40) kept. */
  numberIds?: string[];
};

export type LessonBoardItem = {
  // …existing fields…
  /** ★ Deadline of the active homework that holds this number (chip «уже в ДЗ до …»); null otherwise. */
  inHomeworkUntil: IsoDateTime | null;
};

export type LessonBoardParticipant = {
  // …existing fields…
  /** ★ The set was edited by hand after the AI summarised it (`editedAfterPlan`). */
  editedAfterPlan: boolean;
  /** ★ homeworkNumberId → nearest active homework deadline of this student (the add picker's footnote). */
  inHomeworkUntil: Record<string, IsoDateTime>;
};

export type LessonBoardModel = {
  // …existing fields… (`title` = display title)
  /** ★ Every role. Primary first. [] = no leader. */
  leaders: LessonLeader[];
  /** ★ */
  manage: LessonManageAccess;
  // leaderControl: LessonLeaderControl | null — unchanged (DEVELOPER only)
};

// HomeworkPlanBoardModel.sourceLesson `{ id; title }` and HomeworkPlanNewModel.kicker: shapes unchanged; the
// title inside is the display title (mock rule 1).
```

```ts
// src/api/types/teacher-students.ts (teacher-students area — keep in step)
// 93-sync-teacher-students replaces the assign board's `deadlineAt` by `inHomeworkUntil` (same semantics as
// here), so the assign number is the compose number without the lesson mark:
export type AssignBoardTopic = Omit<ComposeBoardTopic, "numbers"> & {
  numbers: Omit<ComposeBoardTopic["numbers"][number], "lessonMark">[];
};
// TeacherStudentLesson: shape unchanged, `title` = display title (93-sync-shell §2.3; see Conflicts —
// 93-sync-teacher-students proposes `autoTitle` + `subject` instead).
```

```ts
// src/api/types/student-study.ts — one wire row for both roles (92 R9); student fields: 93-sync-student
export type ScheduleLessonDto = {
  // …existing fields… (`title` = display title, mock-rendered)
  /** ★ TEACHER viewer: leaders except himself (`leaderNamesExceptViewer`); others: all `teacherNames`. */
  otherTeacherNames: string[];
  /** ★ Non-open lessons, staff viewers only (`findLessonStudentNames`); [] for students and open lessons. */
  studentNames: string[];
  /** ★ Student viewer, enrolled: topic titles of his set (`lessonTopicTitles`); absent otherwise. */
  topicTitles?: string[];
};
```

```ts
// src/api/types/entities.ts
export type LessonPlanParams = {
  title: string;
  durationMinutes: number;
  topicIds: string[];
  teacherNote: string;
  outputLocale?: Locale;
  /** ★ participantId → when its set was last edited by hand (`withManualEdit`). Mock-internal. */
  manualEdits?: Record<string, IsoDateTime>;
};

// src/api/types/primitives.ts — NOTIFICATION_TYPES gains (shell area renders them):
//   "lesson-scheduled", "lesson-join-decided"
```

### 3.2 `ApiClient` — planner deltas (relative to `src/api/client.ts` now; method count unchanged: 29)

| | Method | Change |
|---|---|---|
| ✎ | `planner.listLessons(): Promise<{ lessons: LessonListItem[]; serverNow }>` | rows + `pendingCount`, `canDelete`; `title` = display title |
| ✎ | `planner.getLessonNewForm(target: { studentId }): Promise<LessonNewFormModel>` | numbers: `inLesson` → `lessonMark` + `inHomeworkUntil` |
| ✎ | `planner.createLesson(input: CreateLessonInput): Promise<CreateLessonResponse>` | `startsAt` required (`400 startsAtRequired`); `numberIds` dedup + cap 40; notification `lesson-scheduled`; journal `lesson.create` |
| ✎ | `planner.getLessonBoard(lessonId): Promise<LessonBoardModel>` | + `leaders`, `manage`; `title` = display title; participants + `editedAfterPlan`, `inHomeworkUntil`; items + `inHomeworkUntil` |
| ✎ | `planner.scheduleLesson(lessonId, startsAt): Promise<Res<ScheduleLessonResponse>>` | + notification `lesson-scheduled` (`scheduled` / `moved`) |
| ✎ | `planner.finishLesson(lessonId)` | + `lesson-activity` to each student |
| ✎ | `planner.deleteLesson(lessonId): Promise<void>` | T primary only (`403 deleteOnlyPrimary`); closes the whiteboard; `lesson-cancelled` params + `autoTitle`, `subject` |
| ✎ | `planner.saveLessonItems(...)` | items carry `inHomeworkUntil`; manual change of a LESSON set → `manualEdits`; a non-empty set clears `planError`, `planGeneratedAt ??= now` |
| ✎ | `planner.setItemResult(...)` | `409 lessonNotStarted` for a non-null result while PLANNED |
| ✎ | `planner.getSchedule(opts?)` | rows + `otherTeacherNames`, `studentNames`; `title` = display title |
| ✎ | `planner.decideJoinRequest(...)` | + notification `lesson-join-decided`; journal `open_lesson.join_decide` |
| ✎ | `planner.setAttendance(...)` | journal `lesson.attendance` merged within 2 min |
| ✎ | `planner.getHomeworkPlanBoard(planId)`, `planner.getHomeworkPlanNewForm(src)` | shapes unchanged; `sourceLesson.title` / `kicker` use the display title |
| = | `releaseLessonLead`, `createOpenLesson`, `takeLessonLead`, `setLessonLeaders`, drafts mutations, `getLessonStatus`, `getLessonLive`, `regenerateParticipant`, `getHandoutUrl`, `getNumberBank`, `getLessonTargets` | unchanged (the board now also calls `releaseLessonLead`) |

Doc comments to replace in `TeacherPlannerApi`:

```ts
  /**
   * `POST /teacher/lessons` → 201 for EVERY `plan` outcome · T · D. `startsAt` is required (owner 09.12.2026);
   * a past instant is NOT rejected by the server (the form blocks it). Empty title → auto-title snapshot
   * (`autoTitle: true`); `numberIds` deduplicated, first 40 kept. Notifies each student (`lesson-scheduled`).
   * Errors: `400 selectAtLeastOneStudent` · `400 tooManyStudents` (`params.max = 30`) · `400 startsAtRequired` ·
   * `400 invalidStartsAt` · `500 createFailed` · `429 rateLimited`.
   */
  createLesson(input: CreateLessonInput): Promise<CreateLessonResponse>;

  /**
   * `DELETE /teacher/lessons/{lessonId}` · T primary leader · D any. A co-leader → `403 deleteOnlyPrimary`
   * (he may `releaseLessonLead`). An open lesson deleted before its start notifies the signed-up students
   * (`lesson-cancelled`); the whiteboard of the lesson is closed. Then open `planner.lessons`.
   * Errors: `403 deleteOnlyPrimary` · `404 lessonNotFound`.
   */
  deleteLesson(lessonId: string): Promise<void>;

  /**
   * `PATCH …/items/{itemId}/result` · T own · D any · `null` clears (allowed any time); a result before the
   * lesson starts by schedule → `409 lessonNotStarted`. The result mirrors onto the number status.
   * Errors: `400 invalidResult` · `404 itemNotFound` · `409 lessonNotStarted`.
   */
  setItemResult(lessonId: string, participantId: string, itemId: string, result: LessonItemResult | null): Promise<Res<SetItemResultResponse>>;
```

`API_METHOD_TABLE` and `MOCK_COVERAGE`: no new methods.

### 3.3 Error codes

| Code | HTTP | Method(s) | Site dict leaf | Note |
|---|---|---|---|---|
| `startsAtRequired` | 400 | `planner.createLesson` (new here; already used by `createOpenLesson`) | `apiPlanner.lessons.startsAtRequired` («Укажите дату и время занятия.») | code exists in `EndpointErrorCode` |
| `deleteOnlyPrimary` ★ | 403 | `planner.deleteLesson` | `apiPlanner.lesson.deleteOnlyPrimary` | [DECISION] code = leaf; a 403 that never signs out and does not re-fetch `/me` |
| `lessonNotStarted` ★ | 409 | `planner.setItemResult` | `apiPlanner.lessonResult.notStarted` | [DECISION] named like `lessonNotActive` (the bare leaf `notStarted` is too generic for the global union) |

Add the two ★ codes to `EndpointErrorCode` (`src/api/types/shared.ts`) and to `client.ts` docs.

### 3.4 Domain ports (`src/domain/`, pure, unit-tested)

| Site lib | App file | Exported (signatures as on the site; `Date | string` instants accepted) |
|---|---|---|
| `lib/auto-title.ts` | `src/domain/auto-title.ts` (re-port; owned by `93-sync-shell.md` §3.4, listed for completeness) | `type LessonSubjectLabels = { MATH: string; INFORMATICS: string }`; `type LessonTitleTexts = { autoTitle: string; subjects: LessonSubjectLabels }`; `lessonAutoTitle(input: { subject; startsAt: Date \| null }, texts: LessonTitleTexts, locale, zone = DEVICE_ZONE)` (texts now `dict.lessonTitle`); ★ `lessonDisplayTitle(lesson: { title; autoTitle?; subject?; startsAt: Date \| string \| null; kind? }, texts, locale, zone = DEVICE_ZONE): string` — own title or `kind === "HOMEWORK"` → `title`; unknown subject → MATH; invalid date → no time |
| `lib/lesson-board-notes.ts` | ★ `src/domain/lesson-board-notes.ts` | `withManualEdit(planParams: unknown, participantId, at: Date): Record<string, unknown>`; `editedAfterPlan(planParams: unknown, participant: { id; planSummary; planGeneratedAt }): boolean`; `activeHomeworkUntil(assignments: { deadlineAt: Date \| null; numberIds }[], now: Date): Record<string, string>`; `type LessonNumberMark`; `lessonNumberMarks(items: { homeworkNumberId; startsAt: Date \| null }[], now: Date): Record<string, LessonNumberMark>` |
| `lib/lesson-schedule-notice.ts` | ★ `src/domain/lesson-schedule-notice.ts` | `type LessonScheduleNotice = "scheduled" \| "moved"`; `type LessonScheduleNoticeInput = { kind: "LESSON" \| "HOMEWORK"; isOpen; durationMinutes; previousStartsAt: Date \| null; startsAt: Date \| null }`; `lessonScheduleNotice(input, now = Date.now()): LessonScheduleNotice \| null` |
| `lib/attendance.ts` | `src/domain/attendance.ts` (re-port) | + `type PendingAttendance = { value; since: number }`; `ATTENDANCE_SYNC_GRACE_MS = 10_000`; `acceptServerAttendance(incoming, pending \| null, now): boolean`; `attendanceLabelFor(entry: { label; female; neutral }, name: string \| null): string` |
| `lib/person-name.ts` | ★ `src/domain/person-name.ts` | `type NameGender = "female" \| "male"`; `guessNameGender(fullName: string): NameGender \| null` (port the whole table verbatim) |
| `lib/lesson-status.ts` | `src/domain/lesson-status.ts` (re-port) | + `lessonHistoryDate(lesson: { startsAt: Date \| null; createdAt: Date }, now: number, hasActivity: boolean): Date \| null` (mock AI dossier) |
| `lib/open-lesson.ts` | `src/domain/open-lesson.ts` (re-port) | + `leaderNamesExceptViewer(leaders: { id; name }[], viewerId): string[]`; `ScheduleLesson` gains the fields of §3.1 |
| `lib/plan-error.ts` | `src/domain/plan-error.ts` (re-port) | + `planErrorCodeOf(raw: string): string \| null`; `planSelectionCounts(participants: { planGeneratedAt; planError }[]): { readyCount; failedCount; pendingCount }` |
| `lib/schedule-view.ts` | `src/domain/schedule-view.ts` (re-port, shared with the student area) | + `withoutSelectedDay<T extends { startsAt }>(lessons, selectedKey, zone): { rest: T[]; hidden: number }`; `nextScheduleChangeAt(lessons: { startsAt; durationMinutes; status }[], now: number): string \| null`; (student area: `calendarKeyTarget`, `FOLLOWING_LESSON_WINDOW_MS`, `pickFollowingLesson`, `lessonTopicTitles`) |
| `lib/datetime-picker-value.ts` | ★ `src/domain/datetime-picker-value.ts` (shared) | `formatPickerValue(date, withTime = true)`, `parsePickerValue(value): { date; hasTime } \| null`, `pickerTimeMissing(value)`, `pickPickerDay(day, current, requireTime)`, `pickPickerTime(current, { hours?, minutes? }, requireTime, now?)`, `pickPickerToday(current, requireTime, now?)`, `isPickerDayBeforeToday(day, now?)`, `PICKER_MINUTE_STEP = 5`, `PICKER_DEFAULT_HOUR = 18`, `pickerValueInPast(value, now?)`, `pickerMinuteOptions(selectedMinute \| null)`, `pickerSlotInPast(day, hour, minute, now?)`, `pickerHourDisabled(day \| null, hour, now?)`, `pickerHourAnchor(day \| null, now?)`, `bumpPickerValueToFuture(value, now?)` — device wall clock, as `DateTimeField` |
| `lib/char-counter.ts` | ★ `src/domain/char-counter.ts` (shared) | `CHAR_COUNTER_REMAINING_SHARE = 0.2`, `isCharCounterVisible(length, max)`, `charCounterText(length, max)` |
| `components/lesson-number-picker.tsx` (pure part) | `src/components/lesson-number-picker/logic.ts` | `countSelectedTopics(topics, selectedIds): number`; `numberFootnote(number, texts, locale, zone): string \| null`; `topicOptionLabel(topic, pickedInTopic, texts, locale): string` |

### 3.5 Mock rules (`src/mock/members/planner.ts`, `src/mock/rules/**`)

1. **Auto-titles** — every `lessonAutoTitle(…)` call passes `ctx.dict().lessonTitle` (not `apiPlanner.lessons`),
   the session locale and `DEVICE_ZONE` (92 R20); fixtures `getDictionary("ru").lessonTitle`, `SCHOOL_ZONE`.
   Every read that returns a lesson title returns `ctx.titles.lesson(row)` (93-sync-shell §3.6) — lists,
   board, schedule, draft source lesson / kicker; notification params keep `{ title (snapshot), autoTitle?:
   true, subject? }` for the reader-side `lessonDisplayTitle`.
2. **`createLesson`** — after the student checks: `startsAt` missing/blank → `400 startsAtRequired`
   (`dict.apiPlanner.lessons.startsAtRequired`); unparsable → `400 invalidStartsAt`; past accepted.
   `numberIds` → `Array.from(new Set(trimmed non-empty)).slice(0, LIMITS.maxItemsPerPart)` before the bank
   filter. After the transaction: `lesson-activity` to each student, `ctx.announceScheduleChange(lesson.id)`,
   then for each student `ctx.notify.create({ type: "lesson-scheduled", params: { title, startsAt,
   ...(autoTitle ? { autoTitle: true, subject: "MATH" } : {}) }, href: "/student/deadlines" })` when
   `lessonScheduleNotice({ kind: "LESSON", isOpen: false, durationMinutes, previousStartsAt: null, startsAt },
   ctx.now()) === "scheduled"`; journal `{ category: "DATA", action: "lesson.create", text: { key:
   "lesson.created", params: { names } }, meta: { studentIds, manual: skipPlan } }`.
3. **`scheduleLesson`** — after the update: `notice = lessonScheduleNotice({ kind: "LESSON", isOpen,
   durationMinutes, previousStartsAt: lesson.startsAt, startsAt }, ctx.now())`; when not null, each
   participant gets `lesson-scheduled` (`variant: "moved"` for `moved`). Existing events and journal stay.
4. **`deleteLesson`** — after the guard: `user.role !== "DEVELOPER" && lesson.teacherId !== user.id` →
   `403 deleteOnlyPrimary` (`dict.apiPlanner.lesson.deleteOnlyPrimary`); `lesson-cancelled` params add
   `autoTitle: true, subject` for an auto-titled lesson; close the whiteboard — go through
   `ctx.cascade.deleteLesson`, which `93-sync-whiteboard.md` §3.6.4 hooks to `ctx.board.forget(lessonId)`
   (the local `removeLesson` must not bypass it). The SPEC-GAP note about «any
   co-leader may delete» goes.
5. **`setItemResult`** — `result !== null && deriveLessonStatus(lesson, ctx.now()) === "PLANNED"` →
   `409 lessonNotStarted` (`dict.apiPlanner.lessonResult.notStarted`), checked after `invalidResult` and the
   item lookup.
6. **`saveLessonItems`** — for a LESSON whose set actually changed: `lesson.planParams =
   withManualEdit(lesson.planParams, participantId, now)`; a non-empty saved set clears the participant's
   `planError` and sets `planGeneratedAt ??= now`. Returned items carry `inHomeworkUntil`.
7. **`getLessonNewForm`** — `lessonMark` from `lessonNumberMarks(items of the student's participants in
   `kind = "LESSON"` lessons, with each lesson's `startsAt`, now)`; `inHomeworkUntil` from
   `activeHomeworkUntil(homeworks of the student with `deadlineAt ≥ now`, now)`. Drafts never mark.
8. **`getLessonBoard`** — `leaders` = primary (if any) then co-leaders (join order), deduplicated;
   `manage` per §2.1 (`deriveScheduledLessonStatus` on the mock clock); per participant `editedAfterPlan =
   editedAfterPlan(lesson.planParams, participant)` and `inHomeworkUntil = activeHomeworkUntil(that
   student's homeworks, now)`; per item `inHomeworkUntil = participant.inHomeworkUntil[item.homeworkNumberId]
   ?? null`.
9. **`listLessons`** — `pendingCount` / `readyCount` / `failedCount` via `planSelectionCounts`;
   `canDelete = role === "DEVELOPER" || lesson.teacherId === user.id`.
10. **`getSchedule` (staff) and the student schedule** — `otherTeacherNames = role === "TEACHER" ?
    leaderNamesExceptViewer(leaders, user.id) : teacherNames`; `studentNames` = participant names of a
    non-open lesson for staff viewers (`[]` for open lessons and for students).
11. **`finishLesson` and lazy finalisation** (`src/mock/rules/lesson-finalize.ts`) — emit `lesson-activity`
    with `studentId` to every participant in addition to the teacher event.
12. **`decideJoinRequest`** — after the decision: `ctx.notify.create({ userId: request.studentId, type:
    "lesson-join-decided", params: { title, decision, ...(startsAt ? { startsAt } : {}), ...(autoTitle ?
    { autoTitle: true, subject } : {}) }, href: decision === "approve" ? "/student/lesson" :
    "/student/deadlines" })`; journal `{ action: "open_lesson.join_decide", text: { key: decision ===
    "approve" ? "open_lesson.join_approved" : "open_lesson.join_declined" }, meta: { requestId, decision } }`.
    A notification failure never fails the decision.
13. **`setAttendance`** — journal `{ category: "DATA", action: "lesson.attendance", targetType:
    "LessonParticipant", text: { key: "lesson.attendance", params: { name, status } }, meta: { lessonId,
    studentId, attendance } }`, merged into the previous row of the same actor + target written within
    2 min (`ATTENDANCE_MERGE_WINDOW_MS = 120 000`) — add `ctx.audit.writeOrMerge(row, { windowMs })` if the
    audit helper lacks it.
14. **Plan errors** — when the mock planner writes a participant `planError` other than `failed`, it also
    writes `{ category: "AI", action: "ai.plan_failed", outcome: "failed", text: { key: "ai.plan_failed",
    params: { name, reason: planErrorCodeOf(planError) } }, meta: { kind: "lesson" | "homework", lessonId,
    studentId } }`.
15. **Realtime simulation** — no new event kinds. The mock emits `lesson-activity` / `schedule-changed`
    through `ctx.emit` exactly at the site's publish points (rules 2, 3, 11, 12); the in-process stream
    delivers them to the app's realtime service, which invalidates per `src/services/realtime/invalidation.ts`
    (staff: every planner query; students: schedule + live lesson). Changes that happen "by themselves"
    (a lesson starting / ending by schedule) are not events: they are derived from the mock clock on every
    read, and the screens arm one timer (`nextScheduleChangeAt`, the board's `nextScheduleRefreshDelay`).
    Notifications appear in the bell through `ctx.notify.create` (the shell's notification query is
    invalidated on any event).

### 3.6 Fixtures (bump `FIXTURES_REVISION` — once for the whole sync, 6 → 7)

| Fixture | Change |
|---|---|
| `builder.ts` | `lessonAutoTitle(…, getDictionary("ru").lessonTitle, "ru", SCHOOL_ZONE)` |
| `lessons.ts` | keep the three untimed lessons (`startsAt: null`: two of Анна, one of the developer) — they fill «Без времени»; ensure one is not FINISHED |
| `lessons.ts` | one Анна lesson whose participant has `planSummary` + `planGeneratedAt` and `planParams.manualEdits[participantId]` later than it → «Набор изменён вручную» |
| `lessons.ts` | one PLANNED individual lesson (≥ 1 day ahead) of a student who also has a past lesson sharing numbers → the new-lesson grid shows both «Уже был на занятии» and «Есть в запланированном занятии» |
| `homeworks.ts` | an active homework (deadline ahead) of a student in a live or planned lesson that holds one of its numbers → chips «уже в ДЗ до …» on the board and in the picker |
| `lessons.ts` | `les_open_few` (Анна primary, Игорь co-leader, +3 days) already gives Игорь `canLeave` and Анна «Ведут: вы, Игорь Соколов»; add one PLANNED lesson led only by Игорь so Анна (on the schedule) sees `teacher {name}` and the developer sees `teachers` |
| `notifications.ts` | Илья: one `lesson-scheduled` (`{ title, startsAt, autoTitle: true, subject: "MATH" }`), one `lesson-scheduled` `variant: "moved"`, one `lesson-join-decided` approve; `lesson-cancelled` params gain `autoTitle: true, subject: "MATH"` |
| `coverage.ts` | add the two notification types to the covered list |

### 3.7 Screens and navigation

| ScreenId | Roles | Route | Placement | Change |
|---|---|---|---|---|
| `planner.lessons` | T · D | `/teacher/lessons`, `/developer/lessons` | tab «занятия» (segment 1) | §2.4 |
| `planner.lessonNew` | T · D | `/…/lessons/new ?studentId ?kind=open` (+ `/teacher/students/{studentId}/lessons/new`) | stack over tabs | params ✎ `{ studentId?: string; kind?: "open" }`; one screen, three states (§2.5) |
| `planner.lessonBoard` | T · D | `/…/lessons/[lessonId]` | stack | §2.7; opened (replace) after creating a lesson of either kind |
| `planner.schedule` | T · D | `/…/schedule` | tab «расписание» | §2.8; header «Новое занятие» → `planner.lessonNew` |
| `planner.drafts`, `planner.draftNew`, `planner.draftBoard` | T · D | unchanged | unchanged | §2.9 |
| `board.main` (`93-sync-whiteboard.md`) | S · T · D | `/board/[lessonId]` | root-stack overlay, owned by the board area | entry from the lesson board header `aside` (§2.7.1) |

- `src/navigation/routes.ts`: the table comment row of `planner.lessonNew` reads `?studentId ?kind`; the route
  file `src/app/(teacher)/teacher/lessons/new.tsx` (and the developer one) reads `kind` (`"open"` or
  nothing) and passes it to `PlannerLessonNewScreen`.
- `PlannerLessonNewScreen` props: `{ studentId?: string; kind?: "open" }`. Header: `DetailAppBar` title
  `dict.planner.lessonNew.title`, `backTitle` = the opening section, `aside` = the kind `Segmented`.
- Tablet (`theme.tablet`): «Новое занятие» — `<Panels>`: left the form (Кто / Когда / Задания fields),
  right the number grid in manual mode (or the chooser list in the chooser state; the open kind uses one
  panel). Board, lessons, schedule — as now.
- Dock unchanged (teacher обзор · темы · ученики · занятия · расписание; developer темы · аккаунты · занятия ·
  расписание · дев-панель).

### 3.8 Dictionaries

Run `npm run sync:i18n -- /home/user/web_shetya` (never hand-edit `src/lib/i18n/**`). New leaves this area
uses: `lessonTitle.{autoTitle, subjects.*}`; `planner.common.{noTimeShort, errorsCountLessonHint,
errorsCountDraftHint, noTasksFinished}`; `planner.lessonsList.{untimed, assignTime}`;
`planner.lessonNew.kinds.{aria, solo, open, openHint}`; `planner.lessonDetail.{leadersOne, leadersMany,
leadersSelf, you, noLeader}`; `planner.lessonCompose.{topicOptionSelected, selectedAcrossTopics,
plannedInLesson, inHomeworkUntil}`; `planner.lessonCreateForm.{studentLabel, changeStudent, speedLabel,
speedHint, tasksLabel}`; `planner.attendance.labels.<UNKNOWN|PRESENT|LATE|ABSENT|EXCUSED>.{female, neutral}`;
`planner.lessonBoard.{row.inHomeworkUntil, move, moveHint, moveSubmit, editedManually,
manage.{coLeaderLeave, coLeaderLeaveNoPrimary, coLeaderOnly, coLeaderOnlyNoPrimary, leave, leaveTitle,
leaveDescription, leaveFailed}}`; `apiPlanner.lessons.startsAtRequired`, `apiPlanner.lesson.deleteOnlyPrimary`,
`apiPlanner.lessonResult.notStarted`; `schedule.sections.createHint`; `schedule.card.coTeachers`;
`schedule.calendar.{belowHidden, belowAllInDay}`; `topics.widgets.datetime.{timeRequired, timeInPast}`.
Removed / renamed: §1.10.

### 3.9 Conflicts with sibling files (for the reconciler)

1. **Display titles.** This file follows `93-sync-shell.md` §2.3 (mock-rendered `title`, `ctx.titles.lesson`).
   `93-sync-teacher-students.md` adds `autoTitle` + `subject` to `TeacherStudentLesson` and calls
   `lessonDisplayTitle` on the screen — one of the two must give way (this file: the shell's rule).
2. **`ComposeBoardTopic` / `AssignBoardTopic`.** `inLesson` is removed here; `93-sync-teacher-students.md`
   still writes `Omit<…, "inLesson">` and adds its own `inHomeworkUntil` — use `Omit<…, "lessonMark">` (§3.1).
3. **Lesson board header.** `93-sync-whiteboard.md` C2 puts the «Доска» `Button` in the board's
   `DetailAppBar` `aside`; accepted here (§2.7.1). The «⋯» (`right`) keeps move / leave / delete / handout.
4. **Shared number picker.** The student card «Занятия» tab (teacher-students) uses the same grid and
   multi-add; it must import `@/components/lesson-number-picker`, not the planner folder.
5. **`ScheduleLessonDto`** gains `otherTeacherNames`, `studentNames`, `topicTitles?` — one declaration with
   `93-sync-student.md`; `src/domain/schedule-view.ts` and `open-lesson.ts` are re-ported once for both.
6. **`DateTimeField` / char counter / `datetime-picker-value` / `char-counter` / `auto-title`** are ported by
   `93-sync-shell.md`; this area only passes `requireTime` / `disablePastDays` and uses the helpers.
7. **`deleteLesson` cascade** must reach `ctx.board.forget` (`93-sync-whiteboard.md` §3.6.4).
8. **`FIXTURES_REVISION`** — one bump (6 → 7) for the whole sync.
9. **Journal texts** of `lesson.create`, `lesson.attendance`, `open_lesson.join_decide`, `ai.plan_failed` —
   `93-sync-developer.md` renders them; the mock rows here must use the site's keys and params.

---

## 4. Not ported

- **`LessonComposeCard`** (dashed «Составить занятие» card first in a list) — the app's entry is the header
  button (design §7: an «Add…» action is a header button); same target.
- **Grid keyboard of the month** (`calendarKeyTarget`, arrows / Home / End / PageUp) — web keyboard only.
- **Result hotkeys** on the board — keyboard only (the rule «off before the start» is moot).
- **Subgrid / sticky-bar CSS polish** (`4cd0dce`, `0d21fe4`) — web layout.
- **PDF of a lesson** from the list row (`/lessons/{id}/pdf`) — the app keeps the handout behind the board «⋯»
  (`getHandoutUrl`, existing).
- **`revalidatePath` / `router.refresh`** — replaced by query invalidation.
- **`apiAuthFailure` 401/403 split** in lesson routes — handled centrally (`sessionExpired` / `unauthorized`,
  `93-sync-shell.md`).
- **Telegram copy of lesson notifications** and the `Lesson.title` snapshot for Telegram / PDF journal text —
  server-only.
- **Journal text rendering** of the new audit keys — developer area (`93-sync-developer.md`); this area only
  writes the rows in the mock.
- **`logInfoEvent` / `logErrorEvent`** server logs — server-only.
- **Teacher homework assign `deadlinePassed`** (`apiPlanner.homeworkIssue.deadlinePassed`) and parent-call
  date codes — other areas.

---

## 5. Checklist of mobile files

**Generated / ported**
- [ ] `npm run sync:i18n -- /home/user/web_shetya` (shared, once).
- [ ] `src/domain/auto-title.ts` — `LessonTitleTexts`, `lessonDisplayTitle`; callers pass `dict.lessonTitle`.
- [ ] `src/domain/lesson-board-notes.ts` (new), `lesson-schedule-notice.ts` (new), `person-name.ts` (new),
      `datetime-picker-value.ts` (new, shared), `char-counter.ts` (new, shared).
- [ ] `src/domain/attendance.ts`, `lesson-status.ts`, `open-lesson.ts`, `plan-error.ts`, `schedule-view.ts` — additions of §3.4.

**Contract**
- [ ] `src/api/types/planner.ts` — `LessonNumberMark`, `LessonLeader`, `LessonManageAccess`; `LessonListItem`,
      `ComposeBoardTopic`, `CreateLessonInput`, `LessonBoardItem`, `LessonBoardParticipant`, `LessonBoardModel`,
      draft source lesson ref (§3.1).
- [ ] `src/api/types/student-study.ts` — `ScheduleLessonDto` fields (with the student area).
- [ ] `src/api/types/teacher-students.ts` — `AssignBoardTopic` omit list, `TeacherStudentLesson` title inputs (teacher-students area).
- [ ] `src/api/types/entities.ts` — `LessonPlanParams.manualEdits`.
- [ ] `src/api/types/primitives.ts` — `NOTIFICATION_TYPES` + `lesson-scheduled`, `lesson-join-decided` (shell area).
- [ ] `src/api/types/shared.ts` — `deleteOnlyPrimary`, `lessonNotStarted`.
- [ ] `src/api/client.ts` — doc comments of `createLesson`, `deleteLesson`, `setItemResult` (§3.2).

**Mock**
- [ ] `src/mock/members/planner.ts` — rules 1–14 of §3.5.
- [ ] `src/mock/rules/lesson-finalize.ts` — per-student `lesson-activity`.
- [ ] `src/mock/members/student-study.ts` — schedule rows: `otherTeacherNames`, `studentNames: []`, display title (student area).
- [ ] `src/mock/members/teacher-students.ts` — `listStudentLessons` rows: display title (teacher-students area; see Conflicts).
- [ ] `src/mock/fixtures/{builder,lessons,homeworks,notifications,coverage,index}.ts` — §3.6, `FIXTURES_REVISION`.

**Navigation and screens**
- [ ] `src/navigation/routes.ts` — `planner.lessonNew` params `{ studentId?; kind?: "open" }`, table comment.
- [ ] `src/app/(teacher)/teacher/lessons/new.tsx`, `src/app/(developer)/developer/lessons/new.tsx` — read `kind`.
- [ ] `src/screens/planner/PlannerLessonNewScreen.tsx` — kind `Segmented` in the header; chooser; solo form; open form.
- [ ] `src/screens/planner/lessons/ai-lesson-form.tsx` + `manual-compose.tsx` → one `solo-lesson-form.tsx`
      (Кто / Когда / Задания); `lesson-when-fields.tsx` (date-time `requireTime`, duration, title + counter)
      shared with `open-lesson-form.tsx` (new, in `lessons/`).
- [ ] `src/screens/planner/lessons/new-lesson-logic.ts` — `LessonWhen`, `lessonWhenReady`, `lessonWhenPayload`,
      default mode, manual body with `title`; drop the compact start picker.
- [ ] `src/screens/planner/lessons/use-create-lesson.ts` — open kind → `createOpenLesson` → replace to the board.
- [ ] `src/components/lesson-number-picker/` (new, shared) + `src/components/number-select-card` (`status?`, `conditionLatex?`, footnote aria).
- [ ] `src/screens/planner/lessons/manual-add-sheet.tsx` — the picker, multi-select, `onAdd(ids[], toExtra)`, `inHomeworkUntil`.
- [ ] `src/screens/planner/lessons/topic-option-row.tsx` — remove if unused after the picker.
- [ ] `src/screens/planner/PlannerLessonsScreen.tsx`, `lessons/lesson-row.tsx`, `lessons/lessons-list-logic.ts` — untimed section, `pendingCount`, `noTimeShort`.
- [ ] `src/screens/planner/PlannerLessonBoardScreen.tsx` — leaders line, whiteboard button, «⋯»: move, leave, delete gate.
- [ ] `src/screens/planner/lessons/lesson-detail.tsx` — leaders line, `noTimeShort`.
- [ ] `src/screens/planner/lessons/schedule-banner.tsx` — `requireTime`; new `move-sheet.tsx`.
- [ ] `src/screens/planner/lessons/board-logic.ts` — `canMove`, `resultsHidden`, `canAddToParticipant`
      (no add / AI on a FINISHED empty participant), `isCollapsible`, `nextScheduleRefreshDelay` incl. start.
- [ ] `src/screens/planner/lessons/{attendance-chip,participant-detail,participant-row,board-item-card,item-result-bar}.tsx` — §2.7.2, §2.7.4.
- [ ] `src/screens/planner/lessons/use-lesson-board.ts` — pending attendance `{ value, since }`, `acceptServerAttendance`; `releaseLessonLead` mutation.
- [ ] `src/screens/planner/PlannerScheduleScreen.tsx` — remove the sheet; header → `planner.lessonNew`; timer at `nextScheduleChangeAt`.
- [ ] `src/screens/planner/schedule/open-lesson-form.tsx` — delete; `schedule-logic.ts` — `upcomingLessons` via `withoutSelectedDay`, `staffLessonMeta`, `staffBadge`.
- [ ] `src/screens/planner/schedule/schedule-lessons.tsx` — row meta, `belowHidden` / `belowAllInDay`.
- [ ] `src/screens/planner/PlannerDraftBoardScreen.tsx`, `PlannerDraftNewScreen.tsx`, `PlannerDraftsScreen.tsx` — `disablePastDays`, counter, errors hint aria.
- [ ] `src/i18n/mobile/planner.ts` — «урок» → «занятие» (§2.2); remove `lessonNew.start`, `schedule` form-only strings that are unused; add `lessonBoard.move` sheet title only if the site key is not enough (it is: `planner.lessonBoard.move`).

**Tests** — §6.

---

## 6. Tests

Pure-logic tests (`npm run test`, no RN imports); port the cases of the named site tests
(`/home/user/web_shetya/tests/*.test.ts`) 1:1 where the module is ported 1:1.

| App test | Covers | Site test to port |
|---|---|---|
| `tests/domain-auto-title.test.ts` (extend) | `lessonDisplayTitle` (own title, HOMEWORK, unknown subject → MATH, invalid date, other locale / zone) | `tests/auto-title.test.ts` |
| `tests/domain-lesson-board-notes.test.ts` (new) | `withManualEdit`, `editedAfterPlan`, `activeHomeworkUntil` (nearest, past / null ignored), `lessonNumberMarks` (past wins, null start = planned) | `tests/lesson-board-notes.test.ts` |
| `tests/domain-lesson-schedule-notice.test.ts` (new) | HOMEWORK / no time / over → null; created regular → scheduled; created open → null; same time → null; moved | `tests/lesson-schedule-notice.test.ts` |
| `tests/domain-attendance.test.ts` (extend) | `acceptServerAttendance`, `attendanceLabelFor` | `tests/attendance.test.ts` |
| `tests/domain-person-name.test.ts` (new) | `guessNameGender` | `tests/person-name.test.ts` |
| `tests/domain-lesson-status.test.ts` (extend) | `lessonHistoryDate` | `tests/lesson-status.test.ts` |
| `tests/domain-open-lesson.test.ts` (extend) | `leaderNamesExceptViewer` | `tests/open-lesson.test.ts` |
| `tests/domain-plan-error.test.ts` (extend) | `planErrorCodeOf`, `planSelectionCounts` | `tests/plan-error.test.ts` |
| `tests/domain-schedule-view.test.ts` (extend) | `withoutSelectedDay`, `nextScheduleChangeAt` | `tests/schedule-view.test.ts` |
| `tests/domain-datetime-picker-value.test.ts` (new) | every export of §3.4 | `tests/datetime-picker-value.test.ts` |
| `tests/domain-char-counter.test.ts` (new) | 20 % rule, text clamp | `tests/char-counter.test.ts` (if present; else the module's comment cases) |
| `tests/planner-lessons.test.ts` (extend) | `groupLessons` with `untimed` first (createdAt desc; finished untimed by createdAt), chips via `pendingCount` | — |
| `tests/planner-new-lesson.test.ts` (new) | `lessonWhenReady` (empty, day only, past, ok), `lessonWhenPayload` (trim / omit title, default 60), default mode, AI and manual bodies, kind param parsing | — |
| `tests/planner-number-picker.test.ts` (new) | `countSelectedTopics`, `numberFootnote` (past / planned / inHomeworkUntil joins), `topicOptionLabel` | — |
| `tests/planner-board.test.ts` (extend) | `canMove`, `resultsHidden`, `canAddToParticipant`, `isCollapsible`, `nextScheduleRefreshDelay` incl. start | — |
| `tests/planner-schedule.test.ts` (extend) | `upcomingLessons` without the selected day, `staffLessonMeta` order (students → coTeachers / teachers / noTeacher), `staffBadge` private only without students | — |
| `tests/mock-planner-lessons.test.ts` (extend) | `createLesson` without `startsAt` → 400 `startsAtRequired`; past accepted; `numberIds` dedup + cap; `lesson-scheduled` notification; co-leader `deleteLesson` → 403 `deleteOnlyPrimary`, primary / D ok; `setItemResult` before start → 409 `lessonNotStarted`, `null` ok; `scheduleLesson` notices (untimed → scheduled, moved, same time none, open first time none); `getLessonNewForm` marks (drafts ignored, past wins, active homework only); `getLessonBoard` `leaders` / `manage` (primary, co-leader before / after start, D) / `editedAfterPlan` after a manual save / `inHomeworkUntil`; manual save clears `planError`; `finishLesson` emits per-student `lesson-activity`; `decideJoinRequest` notification + journal; `listLessons` `pendingCount` / `canDelete` | `tests/lesson-board-notes.test.ts`, route behaviour of §3.5 |
| `tests/mock-planner-sets.test.ts` (extend) | schedule rows `otherTeacherNames` / `studentNames` by viewer role | `tests/open-lesson.test.ts` |

---

## 7. Added by the completeness pass

Items found by walking every site commit `dbab757..af41b25` against the six 93 files. Same markers.

### 7.1 Plan prompt glossary — re-port `src/domain/number-level.ts` **[CODE]** `lib/number-level.ts` (`1472c68`)

- `SITE_GLOSSARY_NOTE` gains one last line (owner 09.12.2026, part 4: «Промпт подбора: «у номера нет условия
  в банке»»):
  `- Если у номера нет условия (condition пустое), пиши об этом учителю так: «у номера нет условия в банке».`
  Re-port the constant verbatim (the closing backtick moves after the new line); nothing else in the file
  changed.
- **[MOBILE]** The mock planner has no model; the constant only keeps the 1:1 port honest. If a mock plan
  summary mentions a number without a condition, it uses the same words.
- Test: `tests/domain-number-level.test.ts` (extend) — the site's new case in `tests/number-level.test.ts`:
  `assert.match(SITE_GLOSSARY_NOTE, /у номера нет условия в банке/)`.

### 7.2 Handout print page title **[CODE]** `lib/lesson-print-html.ts` (`91b9ce3`)

- The print version of a lesson handout is headed «Раздатка занятия» (was «Раздатка урока»); a homework
  document keeps «Домашнее задание». Print documents are not translated on the site (Russian only).
- **[MOBILE]** `src/services/files/mock-print-html.ts` — `<title>` and `<h1>` «Раздатка урока» →
  «Раздатка занятия» (the static stand-in served by `planner.getHandoutUrl` for the print format). No other
  mock asset carries the word (checked `scripts/build-mock-files.mjs`).
- Test: `tests/files-services.test.ts` (extend, if it reads the sample) — the HTML sample contains
  «Раздатка занятия» and not «Раздатка урока» (the site's `tests/lesson-print-html.test.ts` asserts the
  homework document does not say «Раздатка занятия»).
