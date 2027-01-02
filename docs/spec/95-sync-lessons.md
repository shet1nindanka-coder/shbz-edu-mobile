# 95 — Sync with the site: lessons (site changes 2026-12-21 … 2026-12-23)

> CORRECTION (96 R1–R3): no slot for the call on the lesson board, no equal halves, the call button is always `outline` (§2.3.1, §3.9 item 1); the row is `useLessonHeaderActions`.
>
> CORRECTION (96 R5): `LessonBoardModel` also gains `call: LessonCallView | null` (§3.1); `hasCall` is computed by the screen, there is no such field.
>
> CORRECTION (96 R11): `les_live_igor` has three students (Софья, Лев, Захар), not four (§3.6).
>
> CORRECTION (96 R13): there is no `rules/lesson-item-reopen.ts`: `ctx.submissions.{reopenResubmittedItem, wasMarkedAfterSubmission, wasMarkedNotSolved}` (§3.5 rule 5).
>
> CORRECTION (96 R17, R19): `isStorableDate` is exported by `src/domain/storable.ts` only (§3.4); the component for AI texts is `MathInlineText`, not `LatexInlineText` (§2.4.6).
>
> CORRECTION (96 R39): `deleteLesson` also emits `lesson-activity` for the leaders and every participant (§3.5 rule 4).

Baseline: site `af41b25` (the state the mobile app mirrors after `94-sync-contract.md`) → site `437cbe8`.
This file maps what changed on the site in the TEACHER / DEVELOPER lessons area — the lessons list, the lesson
board with its live panel, the number picker, the staff schedule, the homework drafts — and tells the implementers
what to change in the app **relative to what the app has now** (`src/api/client.ts`, `src/api/types/planner.ts`,
`src/mock/members/planner.ts`, `src/screens/planner/**`). It does not edit earlier files; where they are wrong a
line starts with **CORRECTION to `<file>` §x**. Precedence: this file overrides `94`, `93-sync-lessons.md`, `92`, `91`
on the points it names; the reconciled contract of this sync wins over it.

Markers: **[CODE]** — fact read from the site (path relative to the site repo root, commit sha); **[DECISION]** —
choice made here or by the owner (owner decisions carry the date the site's `CLAUDE.md` gives); **[MOBILE]** —
exists only in the app / mock. ★ new · ✎ changed · ✗ removed · = unchanged.

Inputs (owner): data stays **mock**; dates are shown and entered in the **device zone**, rules stay Moscow; every
lesson `title` arrives rendered (94 R1); the visual layer is `docs/design/glass-over-paper.md` — one screen, one
task; a row is a title, one caption and at most one element on the right; secondary actions fold into sheets;
explanations only inside `<Hint>`; liquid glass on navigation and controls only (this area adds **no** new glass:
the sheets and the header it already uses are enough).

Sibling areas: the **video call** (button, slot, engine: the lesson-call file), the **whiteboard** (`board.main`,
«PDF доски», «Сдать»), the **student** side (submissions, «Занятие» tab, sign-up), **teacher-students** (student card
with its «Занятия» tab, homework issue, namesakes, deleting a student), **shell** (notification texts, network
errors), **developer** (settings, statistics, hours). What this file declares for them is listed in §3.9.

Site sources read: `app/(dashboard)/teacher/lessons/{page,new/page,[lessonId]/page}.tsx`,
`[lessonId]/{pdf,print}/route.ts`, `app/(dashboard)/teacher/{schedule,homework-plans}/**`,
`app/api/teacher/{lessons,open-lessons,homework-plans}/**`, `app/api/teacher/topics/conditions/route.ts`;
`components/{teacher-lesson-board,lesson-live-panel,lesson-class-overview,lesson-actions-menu,lesson-manage-section,
lesson-row-menu,past-lessons-toggle,show-more-link,lesson-join-requests,lesson-board-item-row,
lesson-submission-review,lesson-manual-add,lesson-number-picker,number-select-card,use-topic-conditions,
topic-conditions-notice,use-held-row,solo-lesson-compose-form,open-lesson-create-form,lesson-form-fields,
lesson-ai-unavailable-notice,schedule-lesson-list,deadlines-calendar,platform-schedule,
teacher-homework-plan-board,teacher-homework-plan-create-form}.tsx?`; `lib/{lesson-list,lesson-class-overview,
lesson-live-panel,lesson-live,lesson-live-signature,lesson-pending-marks,lesson-item-reopen,lesson-item-result,
lesson-plan,lesson-plan-store,plan-items-limit,lesson-starts-at,lesson-status,lesson-finalize,lesson-presence,
lesson-pdf-name,lesson-print-data,open-lesson,open-lessons-data,schedule-address,plan-budget,ai-personal-limits,
homework-plan,homework-plan-generate,homework-issue,homework-repeat,platform-data,progress-policy}.ts`; the
dictionaries `planner.ts`, `schedule.ts`, `api-planner.ts`, `students.ts` (flattened and diffed `af41b25` ↔ HEAD);
the site's `CLAUDE.md` diff.

Site commits of this area: `e8a8699` (form limits, 18.12); `32ed297`, `22efbfe`, `7c3230e`, `c5b7c12`, `73eae8b`,
`bcccff8` (live panel, unchecked submissions, 22.12); `6b9f360`, `a2f04f3`, `ebba25d` («⋯»); `7c8f439`, `830f373`,
`14e7496`, `2d893e0`, `87d0a99`; `b122fd8`, `1ea9830`, `227ec0f`, `f986adf`, `09c17f8`, `1631768`, `4063434`, `d436654`,
`b69bdc9`, `c8892a7`, `2f11427`, `a8e943b`; `437cbe8`, `d2cfc04` (past lessons, 23.12); `4731bb8`, `16446ad`
(security: personal AI shares).

---

## 0. Corrections to earlier files and to the app

| # | Where | Correction |
|---|---|---|
| K1 | `src/domain/progress-policy.ts` | **The port is stale since before 93.** The site's `lesson_teacher` intent has `statusBeforeLesson?: HomeworkNumberStatus \| null` (site `5f09851`, 02.12.2026): clearing a result (or «не успел») returns the number to **the colour it had before the lesson**, and leaves the colour alone when it is no longer the lesson's own. The app clears to `null` («прогресс обнуляется»). Re-port 1:1; `tests/domain-progress-policy.test.ts` lines 71 – 86 change with it. |
| K2 | `src/mock/members/planner.ts` `finishLesson` | [CODE] `finish/route.ts` refuses **before the start by schedule** too: `deriveLessonStatus !== "ACTIVE" \|\| deriveScheduledLessonStatus === "PLANNED"` → `409 lessonNotActive`. The mock lets a lesson be finished in the five minutes before its start (`tests/mock-planner-lessons.test.ts:997` asserts it) — everyone would get «не успел» / «не был». |
| K3 | `src/mock/members/planner.ts` `saveLessonItems` | [CODE] `lib/lesson-plan-store.ts`: a number is blocked when it has a submission **or a result other than SKIPPED**. The mock blocks on submissions only — a marked number can be removed and leaves a colour without a lesson. |
| K4 | `src/mock/rules/lesson-finalize.ts` | [CODE] `lib/lesson-finalize.ts`: `Lesson.status = FINISHED` («results are closed») is written only when no unmarked item still has a check in flight; otherwise the next lazy read closes the rest. The mock always writes it, so an item whose check ends «не распознано» after the end never gets a result. |
| K5 | `src/mock/members/planner.ts` `planContext` | The site's rule is `plannedItemEffect` (`lib/lesson-plan.ts`): an **issued** draft's rows are free, untouched rows of the set being replaced are free. The mock excludes both. Port the function (§3.4) and use it. |
| K6 | `93-sync-lessons.md` §2.7.5 | «Управление занятием» no longer exists (§1.2). |
| K7 | `91-sync-lessons.md` §2.6 item 8 | The «Решение» panel (recognised answer, reference answer, AI comment, error note) was specified there and **never built**, although the board payload carries all its fields. See §2.4.6: with submissions accepted without an AI check it becomes necessary. |
| K8 | «⋯» of the lesson board, `print` («Версия для печати») | [DECISION] owner 27.11.2026 on the site: there is no «Для печати» action, it duplicated the PDF. Drop the item; the HTML version stays as the fallback inside `HandoutNotice` (`503 pdfRendererUnavailable`). |

---

## 1. Removed

### 1.1 Past lessons shown at once

[CODE] `app/(dashboard)/teacher/lessons/page.tsx` (`437cbe8`), `lib/lesson-list.ts`. [DECISION] owner 23.12.2026: past
lessons are hidden behind the button «Прошедшие занятия (N)», like completed homework in review; lessons that ended
today stay in «Сегодня». The section title «Прошедшие» (`planner.lessonsList.past`) is gone.
[MOBILE] Now the app shows «Прошедшие» open, 20 rows at a time, from a full client-side list (`PAST_PAGE`,
`pastShown` in `PlannerLessonsScreen.tsx`) — both go (§2.1).

### 1.2 The «Управление занятием» block

[CODE] `components/lesson-manage-section.tsx`, `lesson-actions-menu.tsx` (`a2f04f3`): no block, no explanatory
sentences (`manage.title`, `manage.coLeader*`). Delete and leave are items of the board's «⋯»; the developer has a
block «Ведущие» (`schedule.board.leaderLabel`). [DECISION] owner 22.12.2026 («редкое — под "⋯", на всех страницах»).
[MOBILE] The app already has both actions in «⋯»; what goes is the hint line `manageNote` and the name «Управление
занятием» of the leaders action and sheet (§2.3.3, §2.5).

### 1.3 Moving a lesson after its start; reopening a closed one

[CODE] `app/api/teacher/lessons/[lessonId]/route.ts` (`7c8f439`): `canRescheduleLesson` — a timed lesson moves only
while it is `PLANNED` strictly by schedule; an untimed old one gets a time until it is FINISHED. The «reopening» branch
(a closed lesson without submissions came back to life) is deleted with `409 alreadyClosed`. [DECISION] owner
09.12.2026, enforced on the server 22.12.2026.

### 1.4 Silent cutting to 40 numbers; accepting a past start

[CODE] `e8a8699`. [DECISION] owner 18.12.2026: «лишнее не отрезается молча» — `400`; a past time is refused on
creation and on a move (§2.6, §3.3).

### 1.5 Words of the live panel

[CODE] `32ed297`, `22efbfe`, `7c3230e`. «Сдано N», «Пока без сдач», «Сданное отмечено», «Нет сдач N мин — подойти»,
«до конца», the elapsed minutes and the common topic of the class are **not** to come back (owner 22.12.2026:
«натыкано много статусов»).

### 1.6 Removed dictionary keys (compile breaks after `npm run sync:i18n`)

| Removed key | Used in the app | Replace with |
|---|---|---|
| `planner.lessonsList.past` | `PlannerLessonsScreen.tsx` (`sectionTitle.past`) | `students.lessons.pastLessons` ★ «Прошедшие занятия ({n})» in the toggle (§2.1) |
| `planner.lessonsList.hintEmpty` | `PlannerLessonsScreen.tsx` (the hint) | nothing: an empty list says `m.planner.lessonsList.empty`; the hint stays `lessonsList.hint` for a non-empty one |
| `planner.lessonBoard.manage.title` | `PlannerLessonBoardScreen.tsx:427`, `lessons/leaders-sheet.tsx:44` | `schedule.board.leaderLabel` «Ведущие» |
| `planner.lessonBoard.manage.{coLeaderLeave, coLeaderLeaveNoPrimary, coLeaderOnly, coLeaderOnlyNoPrimary}` | `PlannerLessonBoardScreen.tsx:464 – 468` | the disabled «Удалить может только {name}» item: `manage.deleteOnlyPrimary` ★ / `deleteOnlyPrimaryNoName` ★ |
| `planner.lessonBoard.noSubmissions` | `lessons/use-participant-caption.ts:49` | `lessonBoard.overview.{idle, idleAbsent}` ★ with `formatMinutesSpan` |
| `planner.lessonBoard.live.{clock, timeBarValue}`, `overview.{idleAlert, idleWarn, submittedMarked, noSubmissions, legendEmpty}`, `planner.common.pdf` | not used in screens | — |
| `apiPlanner.lesson.alreadyClosed` | `src/mock/members/planner.ts:1255`, `tests/mock-planner-lessons.test.ts:918` | `apiPlanner.lesson.alreadyStarted` ★ |
| `schedule.card.{withdrawingRequest, cancelling}` | `src/screens/student/study/schedule-lesson-sheet.tsx` (**student area**) | the label without its «-ем…» form (`withdrawRequest`, `cancel`) with the button's own spinner |
| `schedule.card.releasing` | not used | — |

**Changed value that breaks a screen without breaking the compile:** `planner.lessonDelete.label` is now «Удалить
занятие» (was «Удалить»). `PlannerDraftBoardScreen.tsx:255` uses it for a **draft** → use
`planner.homeworkPlans.board.delete` («Удалить черновик»). On the lesson board and in the list the new value is right.

---

## 2. Changed

### 2.1 Lessons list (`planner.lessons`)

[CODE] `app/(dashboard)/teacher/lessons/page.tsx`, `lib/lesson-list.ts`, `lib/platform-data.ts` `getTeacherLessons`
(`f986adf`, `437cbe8`), `components/lesson-row-menu.tsx` (`a2f04f3`).

- The server answers **portions**: untimed (not finished) and today's lessons in full; «Ближайшие» the nearest 30;
  past ones **only when the section is open**, 30 newest; «Показать ещё» adds 30, at most 300 per section
  (`LESSON_LIST_STEP`, `LESSON_LIST_MAX`). Totals of both sections come along.
- «Прошедшие занятия (N)» is a toggle below the other sections; N is the total. Folded by default, the state is in the
  address (`?past=30`), so the way back from a board keeps it.
- Row: one action («Открыть» / «Назначить время») and «⋯» with the handout and, for whoever may, the delete.

[MOBILE]

1. **Data.** `planner.listLessons({ upcoming, past })` (§3.2). Screen state `show: { upcoming: number; past: number }`
   = `{ upcoming: 30, past: 0 }`; the query key is `qk('planner', 'listLessons', show)` with
   `placeholderData: keepPreviousData` (opening the past must not blank the list). `TeacherHomeScreen` keeps
   `listLessons()` under the bare key: 30 upcoming lessons are enough for its rows, and the lesson that runs over
   midnight is among the current ones (§3.5 rule 1). Every existing invalidation uses the key prefix and keeps working.
   A portion that did not arrive never takes the shown rows away: the list keeps the last answer (`useListPage`), and the
   place of the portion says why with a way to ask again.
2. **Toggle.** The section caption «Прошедшие» becomes a disclosure row: label `students.lessons.pastLessons` with
   `n = pastTotal`, chevron `chevronDown` / `chevronUp`, a spinner in the chevron's place while its first page loads,
   `accessibilityState.expanded`. It is `DisclosureRow` of `src/screens/teacher/card/` — now needed by three screens
   (review, the card's «Занятия» tab `d2cfc04`, this list), so it **moves to `src/components/disclosure-row/`** and gains
   `busy?: boolean`. Press: `past: 0 ↔ 30`. Not shown when `pastTotal === 0`. The state lives with the screen (a tab
   root stays mounted), so coming back from a board finds the section as it was left. On a **tablet** without a single
   current lesson the section opens by itself (the second panel must not be empty, design §1 rule 7; the same decision
   as the student card's, `95-sync-teacher-students.md`).
3. **«Показать ещё»** (`students.scope.showMore`) under «Ближайшие» and under the open past:
   `nextLessonShow(show.upcoming, upcomingTotal)` / `nextLessonShow(show.past, pastTotal)` (§3.4); no button when `null`.
4. `groupLessons` keeps its rules (a lesson finished today stays in «Сегодня» — already so); the `past` key is fed only
   from the past portion. The list is empty when `lessons.length === 0 && upcomingTotal === 0 && pastTotal === 0`.
5. **Row** — already without buttons (design §1 rule 2). **Tablet panel:** its footer is «Открыть» · «Раздатка» · a red
   «Удалить». [DECISION] owner 22.12.2026: no red delete button in a row, delete lives under «⋯» at the right edge. The
   footer becomes «Открыть» (`flex: 1`) + the shell's `<MoreButton name={title} />` →
   `ActionSheet`: `lessonBoard.downloadPdf`, `lessonDelete.label` (danger) only when `canDelete` (the site leaves the
   item out of a row menu; the reason is told on the board).

### 2.2 «Новое занятие» (`planner.lessonNew`)

- **Past time refused** [CODE] `lib/lesson-starts-at.ts` (`e8a8699`): `400 startsAtInPast` from `createLesson` and
  `scheduleLesson`, as `createOpenLesson` already does. The forms block it already; the new thing is a form left open
  until its time has passed — the server's text is shown in the form's error notice (existing path).
- **At most 40 numbers** [CODE] `lesson-number-picker.tsx`, `solo-lesson-compose-form.tsx`: when 40 are picked, unpicked
  cards are inactive (picked ones can be unpicked) and next to «Выбрано: 40» stands `lessonCompose.limitReached {max}`
  «Не больше 40 номеров в наборе» — a limit, not a hint. [DECISION] owner 18.12.2026. [MOBILE] `LessonNumberPicker`
  gets `remaining?: number` (§2.7); the solo form passes `LIMITS.maxItemsPerPart - selectedIds.length`; the limit text
  is a second muted line of the summary row in the footer, `accessibilityLiveRegion="polite"`.
- **Namesakes** [CODE] `new/page.tsx`, `lib/student-list.ts` `namesakeIds` (`09c17f8`): a student whose full name occurs
  more than once in the shown list has his login after the name — in the chooser and in the form's student field.
  [MOBILE] The chooser row: `subtitle = student.login ?? undefined` (one caption, only for namesakes). The form's student
  row: the same subtitle. `accessibilityLabel` = name, login. Fields: §3.1.
- «ИИ-подбор недоступен» notice — already so (one screen for both entries, 94 R21).

### 2.3 Lesson board: header and actions (`planner.lessonBoard`)

[CODE] `components/teacher-lesson-board.tsx`, `lesson-actions-menu.tsx`, `app/globals.css` `.shbz-lesson-actions`
(`6b9f360`, `a2f04f3`, `ebba25d`). [DECISION] owner 22 – 23.12.2026: in the row stand «Доска», «Видеозвонок» and **one
action of the current state** — before the start «Скачать PDF», from the start «Выдать ДЗ по итогам» (the main button of
a finished lesson); everything else, the delete last, is in «⋯», which stands at the right edge.

#### 2.3.1 Layout on a phone — [DECISION] here

```
‹ Занятия                                  (⋯)     DetailAppBar: title, leaders line, right = «⋯»
[ ✎ Доска ]        [ ▣ Видеозвонок ]                aside: LessonBoardActions
 просьбы опоздавших · N                             JoinRequests, ACTIVE only — the first block (§2.3.4)
 (the call, when it is open)                        slot of the lesson-call area
 осталось 67 из 90 мин                      3/8     LessonClock (§2.4.1)
 ▓▓▓▓▓▓▓░░░
 [ class rows ]                                     §2.4.2
 [ state action, full width ]                       §2.3.2
```

- `LessonBoardActions` (new, `lessons/lesson-board-actions.tsx`) is the header's `aside`: a row, gap `space.xs`, each
  child `flex: 1` with `minWidth: 0`. It holds the whiteboard `Button` (rules of 94 R9 unchanged) and the lesson-call
  area's button. One visible → full width; none → no `aside`. **Constraint for the call button:** it must fit half a
  row — 167 pt at a 375-pt window, 139 pt at 320 — so «Видеозвонок с 17:25» needs a short form or two lines.
- One accent per screen: «Доска» stays `primary` while the lesson is not FINISHED; the call button is `outline` next to
  it and may be `primary` only when it stands alone (the site paints both; [DECISION] here).
- The site puts the third action into the same row; on a phone it wraps. [DECISION] here: the state action takes the
  place where the app already has «Завершить занятие» — under the class.
- **Tablet:** header `aside` = «Доска» · «Видеозвонок» · the state action, in one row.

#### 2.3.2 The state action (one, never two)

| State | Action | Variant |
|---|---|---|
| timed or untimed, before the start (`PLANNED`) | `lessonBoard.downloadPdf` → handout | `outline`, icon `download`; disabled while no participant has numbers |
| the entry window (ACTIVE, start by schedule ahead) | none — [CODE] `canFinish = live && !early && now < closesAt` | — |
| running and the 20 minutes after the end | «Завершить занятие» (existing) | `dark` |
| FINISHED | `lessonBoard.issueHomework` «Выдать ДЗ по итогам» → `planner.draftNew { lessonId }` | `primary`, icon `send` |

[MOBILE] The app shows «Завершить» for the whole ACTIVE state — hide it in the entry window (K2). While the lesson runs
«Выдать ДЗ по итогам» is in «⋯»: the site keeps «Завершить» in the live panel and the homework in the row; the app has
one slot, and finishing is what the running lesson needs ([DECISION] here).

#### 2.3.3 «⋯»

Order, items left out when they do not apply: handout (not when it is the state action) · `lessonBoard.answersPdf` ·
`whiteboard.pdf` «PDF доски» (when `boardPdfUntil`, whiteboard area) · `lessonBoard.issueHomework` (not when it is the
state action) · `lessonBoard.move` (`canMove`) · `schedule.board.leaderLabel` (developer) ·
`manage.leave` (`canLeave`) · — hairline — · delete.

- **Handout and answers without numbers** [CODE] `e8a8699`, [DECISION] owner 18.12.2026: visible but inactive with the
  reason `lessonBoard.pdfNoNumbers` «Пока в наборе нет номеров»; `hasAnyItems = participants.some(p => p.items.length > 0)`.
- **Delete for a co-leader** [CODE] `lesson-actions-menu.tsx`: the item stays, disabled, and names the reason:
  `manage.deleteOnlyPrimary {name}` / `deleteOnlyPrimaryNoName`. A vanished action reads as a breakage.
- «Отказаться» is neutral, not red; its confirm dialog is unchanged.
- [MOBILE] The sheet is the shell's version of `ActionSheet` (`95-sync-shell.md` §2.11): `SheetAction.reason?` — the
  muted line of a disabled item (a phone has no tooltip) — and the hairline the sheet draws before the first `danger`
  row. The disabled delete keeps `tone: "danger"`, its label is `lessonBoard.delete`, its `reason` the text above. The
  button is the shell's `<MoreButton>`. The sheet's title is `lessonBoard.manage.more` («Ещё действия с занятием»), so `m.planner.lessonBoard.actions`
  goes. An error of an action is shown on the board, not in the sheet (already so).

#### 2.3.4 Join requests first

[CODE] `b122fd8`, [DECISION] site 22.12.2026: the late students' requests are the first block; their count stands at the
title and leads to the block. [MOBILE] `JoinRequests` already precedes the class, but `BoardNotices` stands above it.
Split the notices: answers to the last action (refresh error, notice, wait line, handout failure) stay on top — they are
short-lived and the screen scrolls to them; the standing ones (`aiUnavailable`, the generation counter, the «no time»
card) go **below** the requests. No count chip at the title: on a phone the block itself is right under the header.

### 2.4 Lesson board: the course of the lesson

[CODE] `components/lesson-live-panel.tsx`, `lesson-class-overview.tsx`, `lib/lesson-live-panel.ts`,
`lib/lesson-class-overview.ts`. [DECISION] owner 22.12.2026, models: the live tables of Formative and Socrative. One
phrase and the time bar; one row per student: name, his own topic under it, the scale of numbers with the marked count,
and **one** signal — only what needs the teacher.

#### 2.4.1 The clock

`LessonClock` (new, `lessons/lesson-clock.tsx`) replaces the kicker above the class (`minutesLeft`,
`m.planner.lessonBoard.timeLeft` go).

| State | Left text | Bar |
|---|---|---|
| `PLANNED` | the existing date caption, or «Время не назначено» | none |
| entry window (ACTIVE, start ahead) | `live.openEarlyLabel` + « · » + `describePlannedStart(…).until` → «Вход открыт · через 3 мин» | none |
| running | `format(clock.template, clock)` of `lessonClockLeft(lessonLiveClock(…), live)` → «осталось 67 из 90 мин»; from 100 minutes «осталось 4 ч 17 мин из 16 ч» | `progress` |
| time is over, students still hand in | `live.clockOvertime {left}` → «время вышло · досдают ещё 12 мин» | full |
| time is over, nothing left | `live.clockTimeUp` | full |
| `FINISHED` | the existing date caption | none |

- The bar is `ProgressBar` (mint: progress), directly under the text, `accessibilityLabel` = `live.timeBar` +
  `lessonClockElapsed(clock, live)`. **CORRECTION**: the app says «Осталось 94 мин» in the entry window of a 90-minute
  lesson and «Осталось 0 мин» for the 20 minutes after the end.
- Right side, one figure: a running or finished class (≥ 2 students) — `overview.awaitingTotal {n}` when `awaiting > 0`,
  else `overview.marked {count}` (live) / `overview.solvedTotal {count}` (finished) — CORRECTION (102 · 3.2): both «засчитано 12 из 27», green and yellow —; an open lesson before the start — its
  seats (`m.planner.schedule.seatsShort`). The phrase that is not drawn is spoken. [DECISION] here (design §1a: one fact).
- `useNowTick(15_000)` on the board (the site's `TICK_MS`; now 30 s). The clock is already the server's
  (`serverClockOffset`); no change is needed for the site's `clockOffset`.

#### 2.4.2 The class rows

`ParticipantRow` is rebuilt on `ClassOverviewRow` (`buildClassOverview`, §3.4) — used for every status, also with one
participant's data, so the row, the sheet and the tablet panel say the same words.

```
(ИС)•  Илья Смирнов                                 3/7
       Логарифмы и ещё 1
       ▇▇▇▇ ▢ ▭ ▭   ▭▭
       ● 1 сдача ждёт отметки
```

1. **Avatar** — neutral, 36; `row.present` while the lesson is ACTIVE → a dot at its lower right edge (12, border of the
   card colour, `colors.accentSolid`); not present → initials in `textMuted`. The entry time is **not** drawn in the row;
   it is spoken (`lessonBoard.inClassSince` / `notOpened`) and shown in the student's sheet.
2. **Title** — the name, two lines.
3. **Caption** — the student's topic: `formatLessonTopics(row.topics, lessonBoard.topicMore)`; the topic is cut, «и ещё
   N» is not (two `Text`s, the second `flexShrink: 0`). Every student has his own; there is no common topic anywhere
   (owner 22.12.2026). Finished and not present: `overview.notOpenedFinished` in front of the topic.
4. **Right** — one figure: live `{marked}/{total}` (CORRECTION (102 · 3.2): `{solved}/{total}`, as after the end); finished `{solved}/{total}`; before the start the number of
   problems; the spinner while the plan is built (existing).
5. **The scale** — `SegmentScale` (new, `lessons/segment-scale.tsx`), 8 high, under the caption, only when `total > 0`
   and the lesson is not PLANNED: one equal segment per number, a wider gap (`space.xxs`) before the extra part. Colours:
   `SOLVED / PARTIAL / NOT_SOLVED` — `theme.status.*.solid`; `SKIPPED` — `textMuted`; `awaiting` — `progressTrack` with a
   1.5 border `textStrong`; `checking` — the same with `textMuted`; `empty` — `progressTrack`. Gap 2, a hairline above 24
   segments. Decorative; the words come from `describeSegments` in the row's label. It replaces the tablet's `StatusBar`.
6. **The signal** — a last line, present **only** when there is something to do, else nothing:

| `signal.kind` | Text | Tone |
|---|---|---|
| plan failed / lost (app: `planStateOf`) | `planner.common.error` | red |
| `idleAlert` | `overview.idle {time}` or, not present, `overview.idleAbsent {time}` | red, strong |
| `awaiting` | `plural(overview.awaitingForms, count)` | `textStrong` strong; red when `urgent` |
| `noNumbers` | `overview.noNumbers` | `textStrong` |
| `idleWarn` | as `idleAlert` | `theme.status.YELLOW.text` |
| `checking`, `allMarked`, `away`, `solved`, `submittedMarked`, `noSubmissions`, `null` | nothing drawn; spoken (`checkingForms`, `allMarked`, the attendance word) | — |

   `time` = `formatMinutesSpan(minutes, live)`. The word `overview.urgent` is spoken before a red signal.
   [DECISION] here: the site also draws «на проверке», «всё отмечено» and «не был» at the right edge; on a phone the
   scale and the figure already say the first two, and an away student is drawn with a muted avatar, last in the list.
   The 4-line row is a deliberate exception to design §1 rule 2: both the topic and the signal are owner decisions.
7. **No legend** — [DECISION] here (design §1a, §7 «no legend»): the site draws one for two or more colours
   (`classOverviewLegend`); in the app the colours are the platform's statuses and the outline is explained by the signal
   line. The function is ported with its module and stays unused.
8. **CORRECTION (round 5 of the test people, 26.12.2026): one order by name for the whole lesson**, before, during and after it — the
   server's; `classOverviewOf` puts the rows of the port back in it. Two teachers opened somebody else, because the rows had changed places since
   they last looked, and the pause below did not cure it. A student who is let in while the class is on the screen stands last until it is
   out of sight (`withArrivals`). The signal of a row says who needs the teacher. What follows is history.
   ~~**Order** — `buildClassOverview` order («к кому подойти»), not the server's.~~ The site re-sorts on every render; a
   list that is also the way into a student must not move under the finger (owner 09.12.2026): while the student's sheet
   is open, and for `HOLD_MS = 3 000` after a press on a row, the order is frozen (`heldRowOrder`, §3.4). This is what the
   site's `use-held-row.ts` does for its cards. On a tablet the pinned panel student stays pinned (existing).

#### 2.4.3 When a student alarms

[CODE] `lib/lesson-class-overview.ts` `participantIdle`, `liveSignal` (`7c3230e`, `c5b7c12`) — port, do not re-derive:

- Silence is idleness only when the student **has something to hand in** (`openLessonWork`): solved everything, waiting
  for a mark or for a check, or no numbers yet → no alarm. «Номеров пока нет» is the teacher's move, not idleness.
- It is counted from the latest of: entry, last submission, a mark on a number without a submission (he works on paper),
  his appearance in the lesson (a late student let in at minute 20), the moment there was work to do (numbers given, «не
  решил» marked, the extra part opened).
- Not entered → «не в классе N мин» while any number is unmarked; a student the teacher marked «был» / «опоздал» is
  present; «не был» without entry and «по уважительной» → `away`, no alarm.
- An unmarked submission outranks idleness and never disappears; older than the alert threshold it is `urgent`.
- After the end by schedule nobody is idle (existing `lessonEndsAt`; **the app does not pass it today**).

[MOBILE] `participantLive().idle`, `participantCaption`, `ParticipantCaption`, `itemAttention`'s row role and
`solvedCount` in `board-logic.ts` are replaced by `boardSignal(participant, plan, lesson, now)` — plan state first, then
`liveSignal` / the overview's finished signal. `spentByItemId` stays.

#### 2.4.4 The student's sheet / panel

- The state line keeps the presence («в классе с 17:02», «ещё не в классе»); below it, in the same words and colour as
  the row, the signal — only `idleAlert`, `idleWarn`, `awaiting` (the site's header chip).
- `pickBoardItemId` first looks for a number that waits for the teacher — extend `itemAttention` with `notChecked`
  (§2.4.5).
- [CODE] `c5b7c12`: the card the teacher works in never folds by itself — not five minutes before the start, not when a
  second student is let in, and nothing unfolds when the lesson closes. [MOBILE] The app folds in one case: a phone with
  **one** student shows him inline, and a second participant turns the screen into rows. If the teacher has touched the
  inline detail since the board opened, open that student's sheet at that moment (`openId = firstId`); open sheets
  («Добавить номер», the AI pick) stay open.
- The student's own status («не решено» before the lesson) is no longer shown for a colour set **during** this lesson
  (§3.5 rule 8).

#### 2.4.5 Submissions accepted without an AI check

[CODE] `73eae8b`, `7c3230e`; [DECISION] owner 22.12.2026: the day's AI limit is over → a solution handed in at a lesson is
accepted, gets no verdict and waits for the teacher (`checkSkipped`).

- `SubmissionInfo`: `lessonBoard.notChecked` «без проверки ИИ — отметьте вручную» in place of `uncertain`, red while
  unmarked. Marked numbers say nothing more (existing rule: once a number has a result it is settled).
- `ItemAttention` gains `"notChecked"` (after `injection`, before `uncertain`).
- A photo with an instruction to the AI (`injectionSuspected`) is no longer closed as «верно» by itself
  (`holdVerdictsOnInjection`): it arrives `UNCERTAIN` and waits for the teacher — the existing injection line covers it.
- Finishing the lesson does not close such numbers (§2.4.7); a resubmission after «не решил» that the site could not
  check takes the «не решил» off and the number waits again (`lesson-item-reopen`, §3.5 rule 5).

#### 2.4.6 «Решение» — the missing review sheet (K7)

[CODE] `components/lesson-submission-review.tsx`. The teacher now marks by hand what the AI did not see, and the app
shows him neither the reference answer nor what the AI read. [MOBILE] A `TextButton` `review.open` «Решение» at the
submission line of `BoardItemCard` opens a `BottomSheet` (title `common.numberSign`): the photos; `review.aiVerdict` with
the verdict word and `review.confidence`, or `review.skipped` for `checkSkipped`, or `review.failed`;
`review.studentAnswer` (**absent** for `checkSkipped`); `review.referenceAnswer`; `review.aiComment`; `review.errorNote`;
the result buttons in the footer (`ItemResultBar`). Formulas: answers through `MathContent`, the AI's texts through `<LatexInlineText>`
(`5444590`; built by the shell, §2.13 of its file). `review.overrideHint*` inside `<Hint>`. The two-modal rule of the
board applies (`leaveSheetFor`). Staff only — nothing of it reaches a student.

#### 2.4.7 «Завершить занятие»

[CODE] `lesson-live-panel.tsx`: the dialog tells what will happen to unmarked numbers. The app's own line «Номерам без
отметки итог проставится сам» is now **false** for unchecked submissions. [MOBILE] Title `live.confirmTitle`, buttons
`lessonBoard.finish` / `live.continue`; the description is built by `finishDialogLines(marks, …)` from
`countLessonMarks` (now with `unchecked`): `confirmUnmarked` when `total − marked − checking − unchecked > 0`;
`confirmChecking`; `confirmUnchecked`; `call.finishWarning` when the call is open (`hasCall`, lesson-call area); nothing of
these → `confirmEffect`. `m.planner.lessonBoard.{finishTitle, finishDescription, finishConfirm}` go; if «Завершить
занятие» does not fit half of a phone dialog, keep `finishConfirm`.

#### 2.4.8 The board does not lose actions

[CODE] `14e7496`, `c5b7c12`, `2d893e0`.

- **Two leaders at once.** A set edit also sends the numbers the board saw (`knownHomeworkNumberIds`); the server keeps
  numbers it finds in the set and the sender did not see (`keepUnseenNumbers`), before the newly added ones. Without the
  field (an old client) the list replaces the whole set. [MOBILE] `saveLessonItems` gets `known` (§3.2): `removeItem`,
  `addNumbers` send the ids of the shown set; `undoRemoval` sends the set before the removal; the draft board does the same.
- **An own mark is not switched off by an older page.** The mark's answer carries `savedAt`; a page read earlier does not
  override it (`applyPendingMarks`). [MOBILE] The app holds the mark until its request settles, cancels reads in flight and
  re-reads — the same effect in one process. With a real server a read may start before and arrive after: replace
  `applyPendingResults` by the port, `pageReadAt = Date.parse(board.serverNow)`; the patch also sets `markedAt` (the
  silence rule needs it).
- **Freshness.** The board carries a `signature`, the poll returns a fresh one; they are compared with each other, not
  with the previous poll. The site polls once right after opening, whatever the status, then every 15 s while the lesson
  runs. [MOBILE] `useLessonBoard` compares `live.signature !== board.signature` (the `lastLiveSignature` ref goes); a
  second refresh for the same signature is asked for not sooner than 40 s later (`STALE_REFRESH_RETRY_MS`). Attendance,
  results and join requests are part of it now.

### 2.5 Leaders (developer)

[CODE] `1ea9830`, `lib/open-lessons-data.ts` `setLessonLeaders`: a lesson the developer created for himself is led by him;
he is listed among the leaders with the note `schedule.board.leaderDeveloper` «разработчик» and stays when a teacher is
added, until he is removed. A developer who is not a leader yet still cannot be assigned.
[MOBILE] `leaders-sheet.tsx`: title `schedule.board.leaderLabel`, the inner label goes; the row caption is
`leaderDeveloper` for `!isTeacher`, else `leaderPrimary` for the first of **several** (now shown for a single leader too —
the site does not); both facts are spoken. The menu item is named the same.

### 2.6 Moving (`MoveSheet`, `ScheduleBanner`)

`moveReady` is unchanged. New refusals: `400 startsAtInPast`, `409 alreadyStarted` — the sheet closes, the board shows the
text and re-reads (existing `fail`). A move no longer returns `reopened`. The whiteboard learns about the move
(`forgetWhiteboardLesson(id, "moved")`) and the call is checked against the new time — hooks of their areas (§3.5 rule 3).

### 2.7 The number picker (`src/components/lesson-number-picker`, `number-select-card`)

- `remaining?: number` — `≤ 0`: unpicked cards are disabled and dimmed, picked ones can always be unpicked.
  `NumberSelectCard` `disabled` applies to unpicked cards only when it comes from the limit: pass
  `disabled={disabled || (remaining !== undefined && remaining <= 0 && !selected)}`.
- **«Условия номеров не загрузились»** [CODE] `4063434`, `d436654`, `components/topic-conditions-notice.tsx`: a failed read is
  said above the grid with «Повторить»; the cards stay selectable. `GET /topics/{id}/conditions` answers
  `503 serviceUnavailable` instead of an empty record (content area: the doc line «a failing query yields `{}`» goes).
  [MOBILE] `statements.isError` → the shell's `<TopicConditionsNotice onRetry />` (`95-sync-shell.md` §2.9) above the grid;
  `fetched` stays `{}` for the cards.
- **«+ Добавить номер»** (`manual-add-sheet.tsx`): 40 in the main and 40 in the extra part. `room = planItemsRoom(mainCount,
  extraCount)`, `remaining = room.pick − picked.length`; the button of a part that cannot hold the picked numbers is
  disabled and the reason stands above the buttons: `lessonManualAdd.mainRoomLeft {n}` / `extraRoomLeft {n}`; at
  `picked.length ≥ room.pick` also `lessonCompose.limitReached`. One line, muted, spoken politely.

### 2.8 Staff schedule (`planner.schedule`)

#### 2.8.1 Developer: every day of the month

[CODE] `components/platform-schedule.tsx`, `lib/schedule-address.ts`, `lib/open-lessons-data.ts` (`227ec0f`). The developer
sees the lessons of the whole platform; the common limits (150 past, 300 ahead) were used up in a day and a half and the
rest of the month looked empty. Now: the marks of the month are **counts per day** of the shown month; the day panel
holds **every** lesson of the chosen day; «Ближайшие занятия» come 30 at a time without the chosen day, with the real
total. Month and day are in the address. A teacher's calendar is unchanged.

[MOBILE] The same screen, two data sources: a teacher reads `planner.getSchedule`, a developer ★
`planner.getPlatformSchedule({ day, month, show })` (§3.2) — `use-staff-schedule.ts` (new, `schedule/`) hides the
difference and returns `{ byDay | counts, dayLessons, dayLoading, upcoming, total, hidden, nearestKey }`.

- A day press asks at once; month arrows ask after `LOAD_DELAY_MS = 200` of quiet. The key contains day, month and
  portion; `keepPreviousData` keeps the grid. While `data.day !== selectedKey` the day panel shows a spinner
  (`calendar.dayLoading` is its label) — never the previous day's lessons under the new date. While `data.month` is not
  the shown month the grid has no marks.
- The day panel of the developer has a second caption line `calendar.dayAriaLessons {n}` «занятий: 12».
- «Ближайшие занятия · {total}»; «Показать ещё» (`students.scope.showMore`) while `total > lessons.length` and
  `show < 300`. `hidden` = the chosen day's lessons that are not finished.
- `nearestLessonDay` for him: the keys of `counts` plus the day of the first upcoming lesson.
- `useScheduleChangeRefresh` gets the day's and the upcoming lessons together.
- A developer has no «own» lessons: every mark is a ring (existing).

#### 2.8.2 Rows and their sheet

[CODE] `schedule-lesson-list.tsx` (`a2f04f3`): one action in the row, rare ones in «⋯». [MOBILE] The row already opens a
sheet. Its order becomes: lead / lead too · open the board · `whiteboard.pdf` (when `boardPdfUntil`) · give up
(last, neutral). `StaffAction` gains `"boardPdf"`; `staffActions` returns `release` last.

#### 2.8.3 The day panel comes into view

[CODE] `c8892a7` `revealDayPanel`: on a phone the panel is under the grid, beyond the edge — a press looked as if nothing
had happened. [MOBILE] After a day press on a phone, scroll just enough for the panel's head and first row to be visible
(no scroll when it already is; no animation with reduced motion). `MonthCalendar` reports the panel's layout
(`onDayPanelLayout`), the screen scrolls through its `scrollRef`. Student and staff schedules both get it.

### 2.9 Homework drafts

[CODE] `teacher-homework-plan-board.tsx` (`a2f04f3`, `14e7496`): «Ответы» and «Удалить черновик» are in «⋯» — already so in
the app. New: `known` numbers in a set edit (§2.4.8); the main part holds 40 (`400 tooManyMain`); the delete's label (§1.6).
Issuing a draft whose homework was issued a moment ago (a second press, the second leader) returns the existing homework
(`lib/homework-repeat.ts`, 60 s; teacher-students area owns `rules/homework-issue.ts`).

### 2.10 Handout: date and name

[CODE] `lib/lesson-print-data.ts`, `lib/lesson-pdf-name.ts` (`b69bdc9`): the sheet and the file carry the day **of the
lesson** (`startsAt ?? createdAt`), in Moscow time, and the student: «Занятие 22 декабря — Илья Смирнов.pdf», «Ответы —
Занятие 22 декабря — …»; several students → the lesson's title with «18.00» for «18:00»; a draft → «ДЗ 22 декабря …».
[MOBILE] `src/components/lessons/handout-file.ts`: `handoutFileName(info, options)` calls the port `lessonPdfFileNames`
(`utf8`; `.html` for the print version). `HandoutRequest` gets `kind`, `date`, `title`, `studentNames` instead of
`createdAt`; callers: the board, the list panel, the draft board, the student card (`studentNames` = its one student).
`src/services/files/mock-print-html.ts` prints the lesson's date.

### 2.11 Notifications triggered by lessons

[CODE] `[lessonId]/route.ts` DELETE (`7c8f439`): **an assigned lesson** deleted before its start also notifies its student —
`lesson-cancelled` with `variant: "assigned"` (body `bodyAssigned`, without the invitation to sign up elsewhere). Params
type: `LessonTitleParams & { startsAt: IsoDateTime; variant?: "assigned" }`. The shell renders it.

### 2.12 AI planner: a teacher's share

[CODE] `lib/plan-budget.ts`, `lib/ai-personal-limits.ts` (`16446ad`): one teacher may use half of the day's plan budget
(at least 60) and 90 of the 150 places in the queue; the developer has no personal share. The refusals are the existing
`budgetExhausted` / `queueFull` — no new code or text.

---

## 3. Added

### 3.1 Types

```ts
// src/api/types/planner.ts

/** ★ Portions of the list (`parseLessonListShow`): each 30…300. `past` absent = folded: past lessons are not read. */
export type LessonListQuery = { upcoming?: number; past?: number };

/** ★ `GET /teacher/lessons?upcoming=&past=`. */
export type LessonListResponse = {
  serverNow: IsoDateTime;
  /** Untimed (not finished) and today's in full, then the nearest `upcoming`, then the newest `past`. */
  lessons: LessonListItem[];
  /** Lessons from tomorrow on / before today (an untimed finished one counts as past). Days — the viewer's zone. */
  upcomingTotal: number;
  pastTotal: number;
};

export type LessonTargetChooser = {
  // …existing…
  /** ✎ + `login`: only when another student of the shown list has the same full name; null otherwise. */
  students: { id: string; name: string; login: string | null; favorite: boolean }[];
};
/** ✎ + `login`: only when another student of the platform has the same full name. */
export type LessonFormMember = { id: string; name: string; login: string | null; speed: number | null };

export type LessonBoardSubmission = {
  // …existing…
  /** ★ Accepted without an AI check: the day's limit was over (`isCheckSkipped`). It waits for the teacher. */
  checkSkipped: boolean;
};

export type LessonBoardItem = {
  // …existing…
  /** ★ When the number joined the set: before it there was nothing to hand in. */
  createdAt: IsoDateTime;
  /** ★ When the result was set; null — no result, «не успел», or unknown. */
  markedAt: IsoDateTime | null;
  /** ✎ The colour BEFORE this lesson: null when it was set after the lesson opened (`lessonOpensAt`). */
  studentStatus: HomeworkNumberStatus | null;
};
// LessonBoardParticipant: unchanged; the site's `addedAt` is the existing `createdAt`.

export type LessonBoardModel = {
  // …existing…
  /** ★ Opaque fingerprint of everything the board shows; compared with `getLessonLive().signature`. */
  signature: string;
  /** ★ Until when the whiteboard's PDF is kept; null — no PDF (whiteboard area fills it). */
  boardPdfUntil: IsoDateTime | null;
};

export type LessonLeaderControl = {
  /** ✎ + `isTeacher`: false — the developer who created the lesson and leads it himself. */
  leaders: { id: string; name: string; isTeacher: boolean }[];
  teachers: { id: string; name: string }[];
};

/** ✎ `serverNow` lets a poll correct the board's clock. */
export type LessonLiveSnapshot = { signature: string; serverNow: IsoDateTime };

/** ✎ `reopened` is gone. */
export type ScheduleLessonResponse = { ok: true; status: DerivedLessonStatus };

/** ✎ `knownHomeworkNumberIds` — every number the sender saw in the set; others found there are kept. */
export type SaveSetRequest = {
  homeworkNumberIds: string[];
  extraHomeworkNumberIds?: string[];
  knownHomeworkNumberIds?: string[];
};

/** ✎ `savedAt` — the server's clock right after the write. `studentStatus` as on the board item (before the lesson). */
export type SetItemResultResponse = {
  ok: true;
  result: LessonItemResult | null;
  studentStatus: HomeworkNumberStatus | null;
  savedAt: IsoDateTime;
};

/** ★ The developer's schedule (`lib/schedule-address.ts`). Day keys `YYYY-MM-DD`, month `YYYY-MM`, viewer's zone. */
export type PlatformScheduleQuery = {
  day: string;
  /** Omitted = the month of `day`. */
  month?: string;
  /** «Ближайшие» shown: 30…300, default 30. */
  show?: number;
};
export type PlatformScheduleResponse = {
  serverNow: IsoDateTime;
  /** The resolved address: rubbish in the query falls back to today. */
  day: string;
  month: string;
  /** Lessons per day of `month`; a day without lessons is absent. */
  counts: Record<string, number>;
  /** Every lesson of `day`, `startsAt` asc (cap 1000). */
  lessons: ScheduleLessonDto[];
  /** Running and coming lessons except those of `day`; `total` counts all of them. */
  upcoming: { lessons: ScheduleLessonDto[]; total: number };
};
```

```ts
// src/api/types/student-study.ts — declared with the whiteboard area
export type ScheduleLessonDto = {
  // …existing…
  /** ★ Until when the PDF of a past lesson's whiteboard is kept, for whoever may download it; null otherwise. */
  boardPdfUntil: IsoDateTime | null;
};
// src/api/types/shared.ts — NotificationParams
//   ✎ "lesson-cancelled": LessonTitleParams & { startsAt: IsoDateTime; variant?: "assigned" };
```

[DECISION] here: the site's wire carries `now` / `savedAt` as epoch ms; the app's contract keeps instants as ISO strings.

### 3.2 `ApiClient` — planner deltas (29 → 30 methods; the app's total grows by 1 from this area)

| | Method | Change |
|---|---|---|
| ✎ | `listLessons(query?: LessonListQuery): Promise<LessonListResponse>` | portions, totals |
| ★ | `getPlatformSchedule(query: PlatformScheduleQuery, opts?: Abortable): Promise<PlatformScheduleResponse>` | the developer's calendar |
| ✎ | `getSchedule(opts?: Abortable): Promise<ScheduleResponse>` | **T only**; D → `403 unauthorized` (his page never reads it any more) |
| ✎ | `saveLessonItems(lessonOrPlanId: string, participantId: string, main: string[], extra?: string[], known?: string[]): Promise<LessonBoardItem[]>` | `known`; `400 tooManyMain` / `tooManyExtra` instead of cutting |
| ✎ | `createLesson(input)` | `400 startsAtInPast`, `400 tooManyNumbers`; nothing is cut |
| ✎ | `scheduleLesson(lessonId, startsAt): Promise<Res<ScheduleLessonResponse>>` | `400 startsAtInPast`, `409 alreadyStarted`; ✗ `409 alreadyClosed`, ✗ `reopened` |
| ✎ | `finishLesson(lessonId)` | not before the start by schedule (K2); unchecked submissions stay open; closes the call |
| ✎ | `deleteLesson(lessonId)` | also notifies the students of an assigned lesson |
| ✎ | `setItemResult(…)` | + `savedAt`; clearing restores the colour before the lesson |
| ✎ | `getLessonBoard`, `getLessonLive` | `signature`, `boardPdfUntil`, item and submission fields; `serverNow` |
| ✎ | `getLessonTargets`, `getLessonNewForm` | `login` of namesakes |
| ✎ | `setLessonLeaders` | keeps a leading developer |
| = | the other 16 | unchanged |

```ts
  /**
   * ✎ `GET /teacher/lessons?upcoming=&past=` · T own · D any · runs lazy finalisation first. Untimed and today's
   * lessons in full, the nearest `upcoming` (default 30), past ones only when `past` is given (owner 23.12.2026);
   * both 30…300, clamped. Errors: —
   */
  listLessons(query?: LessonListQuery): Promise<LessonListResponse>;

  /**
   * ★ `GET /developer/schedule?day=&month=&show=` · D (T → `403 developerRightsRequired`) · counts per day of the month (CORRECTION (102 · 4.9): of its whole drawn grid),
   * every lesson of the day, the nearest lessons in portions. Rubbish in the query means today. Errors: —
   */
  getPlatformSchedule(query: PlatformScheduleQuery, opts?: Abortable): Promise<PlatformScheduleResponse>;

  /**
   * ✎ `PATCH …/participants/{participantId}/items`. `known` = every number the sender saw in the set: numbers another
   * leader has added since are kept (without `known` the lists replace the set). Each part ≤ 40: a part that is over the
   * limit AND grew → `400 tooManyMain` / `400 tooManyExtra` (`params.max`); an older, larger set can be shortened.
   * Errors: `400 numbersRequired` · `400 tooManyMain` · `400 tooManyExtra` · `404 participantNotFound` ·
   * `409 homeworkAlreadyIssued` · `409 blockedNumbers` (submission or a result other than «не успел»).
   */
  saveLessonItems(lessonOrPlanId: string, participantId: string, main: string[], extra?: string[], known?: string[]): Promise<LessonBoardItem[]>;

  /**
   * ✎ `PATCH /teacher/lessons/{lessonId}` · only before the start by schedule; an untimed lesson until it is finished.
   * Errors: `400 invalidStartsAt` · `400 startsAtInPast` · `404 lessonNotFound` · `409 alreadyFinished` ·
   * `409 alreadyStarted` · `500 scheduleFailed`.
   */
  scheduleLesson(lessonId: string, startsAt: IsoDateTime): Promise<Res<ScheduleLessonResponse>>;
```

`createLesson` errors: `selectAtLeastOneStudent` · `tooManyStudents` · `startsAtRequired` · `invalidStartsAt` ·
`startsAtInPast` · `tooManyNumbers` (`params.max = 40`) · `createFailed` · `rateLimited`.
`API_METHOD_TABLE.planner` gains `getPlatformSchedule: true`; `MOCK_COVERAGE`, `API_METHOD_COUNT` follow.
Query keys: `["planner", "listLessons", show]`, `["planner", "getPlatformSchedule", query]`.

### 3.3 Error codes

| Code | HTTP | Method(s) | Site dict leaf | Note |
|---|---|---|---|---|
| `startsAtInPast` | 400 | `createLesson`, `scheduleLesson` (new here) | `apiPlanner.lessons.startsAtInPast` | the code exists (`createOpenLesson` keeps its leaf `apiPlanner.openLessons.startsAtInPast`) |
| `tooManyNumbers` ★ | 400 | `createLesson` | `apiPlanner.lessons.tooManyNumbers` | `params.max = 40`. The homework issue has its own code `tooManyHomeworkNumbers` (100, teacher-students area) |
| `tooManyMain` ★ / `tooManyExtra` ★ | 400 | `saveLessonItems` | `apiPlanner.lessonItems.tooManyMain` / `tooManyExtra` | `params.max = 40` |
| `alreadyStarted` ★ | 409 | `scheduleLesson` | `apiPlanner.lesson.alreadyStarted` | replaces `alreadyClosed` |
| `alreadyClosed` ✗ | 409 | — | removed | delete from `EndpointErrorCode` |
| `invalidStartsAt` | 400 | `createLesson`, `scheduleLesson` | unchanged | now also for years outside 2000 – 2100 (`isStorableDate`) |

### 3.4 Domain ports (`src/domain/`, pure, 1:1, with the site's tests)

| Site lib | App file | Exports |
|---|---|---|
| `lib/lesson-class-overview.ts` | re-port | `ClassOverviewParticipant` (+ `addedAt?`, `attendance?`; items + `createdAt?`, `markedAt?`, `submission.verdict?`, `submission.checkSkipped?`), `ClassOverviewSignal` (+ `awaiting.urgent`, `noNumbers`, `away { attendance }`), `ClassOverviewRow` (+ `present`), `lessonTopics`, `formatLessonTopics(topics, moreTemplate): { topic: string; more: string \| null } \| null`, `isParticipantPresent`, `participantIdle(participant, options): { level; idleMinutes; absent } \| null`, `liveSignal(participant, options): ClassOverviewSignal`, `buildClassOverview`, `classOverviewLegend(rows)`, `describeSegments(row, labelOf): string`, `formatJoinedClock`, `showClassOverview`, `overviewSegment`, `lessonCardHeadingId` |
| `lib/lesson-live.ts` | re-port (shared with the student area) | + `isLessonItemPassed`, `openLessonWork<T>(items): T[]`, `decideAutoLessonResult({ …, markedMeanwhile? })`, `lastLessonMark(eventsNewestFirst): string \| null`, `CHECK_SKIPPED = "check-skipped:aiBudget"`, `UNMARKED_SUBMISSION_MS` (14 days), `isCheckSkipped(submission)`, `needsTeacherVerdict(submission)`, `decideEndOfLessonResult({ …, needsTeacher? })` |
| `lib/lesson-live-panel.ts` | re-port | + `formatMinutesSpan(minutes, t): string`, `lessonClockLeft(clock, t): { template; left; total }`, `lessonClockElapsed(clock, t): string`; `countLessonMarks` + `unchecked` |
| `lib/lesson-status.ts` | re-port | + `canRescheduleLesson(lesson, now?): boolean` |
| `lib/lesson-list.ts` | ★ `lesson-list.ts` | `LESSON_LIST_STEP = 30`, `LESSON_LIST_MAX = 300`, `type LessonListShow = { upcoming: number; past: number }`, `parseLessonListShow(params)`, `togglePastLessonsHref(basePath, show)`, `nextLessonListHref(basePath, show, section, total)`; [MOBILE] `nextLessonShow(show: number, total: number): number \| null` |
| `lib/schedule-address.ts` | ★ `schedule-address.ts` | `ScheduleMonth`, `ScheduleAddress`, `TimeSpan`, `parseScheduleAddress(params, todayKey)`, `scheduleAddressQuery(address)`, `daySpan(dayKey, zone)`, `monthSpan(month, zone)`, `countByDay(rows, zone)` — `DisplayZone` in place of an IANA name |
| `lib/plan-items-limit.ts` | ★ `plan-items-limit.ts` | `PlanItemsPart`, `planItemsOverLimit(next, current?, max?): PlanItemsPart \| null`, `planItemsRoom(mainCount, extraCount, max?): { main; extra; pick }` |
| `lib/lesson-starts-at.ts` + `isStorableDate` of `lib/request-body.ts` | ★ `lesson-starts-at.ts` | `LessonStartsAtCheck`, `parseFutureStartsAt(raw, now?)`, `isStorableDate(date)` |
| `lib/lesson-pending-marks.ts` | ★ `lesson-pending-marks.ts` | `PendingMark`, `PendingMarks`, `applyPendingMarks(participants, pending, pageReadAt)` |
| `lib/lesson-plan.ts` | re-port the additions | + `keepUnseenNumbers(requested, existing, knownIds)`, `PlannedItemFact`, `plannedItemEffect(item, replacingParticipantId?): "excluded" \| "attempted" \| "free"` (K5) |
| `lib/lesson-pdf-name.ts` | ★ `lesson-pdf-name.ts` | `LessonPdfFileInfo`, `lessonPdfFileNames(info, answersOnly): { ascii; utf8 }` (Moscow day, `SCHOOL_ZONE`) |
| `lib/progress-policy.ts` | re-port (K1) | `statusBeforeLesson` in the `lesson_teacher` intent |
| `lib/ai-personal-limits.ts` | ★ `ai-personal-limits.ts` (shared) | `teacherPlanDailyLimit(dailyLimit)`; the student shares belong to the student area |
| `lib/student-list.ts` | re-port the addition (teacher-students area) | `namesakeIds(students): string[]` |
| [MOBILE] | `src/screens/planner/lessons/board-logic.ts` | `heldRowOrder(shown: readonly string[], next: readonly string[], held: boolean): string[]` (held: `shown` minus the gone ones, new ids appended), `boardSignal(…)`, `finishDialogLines(…)`, `lessonStateAction(lesson, now): "handout" \| "finish" \| "homework" \| null` |

Not ported to the domain: `lib/lesson-live-signature.ts` (server; `node:crypto`) — the mock has its own string (§3.5
rule 9); `lib/lesson-counts.ts`, `lesson-item-result.ts`, `lesson-item-reopen.ts`, `lesson-plan-store.ts` (database).

### 3.5 Mock rules

1. **`listLessons(query)`** — `finalizeDue`; `show = parseLessonListShow(query)` (numbers are clamped, a missing `past` is
   0). Day bounds in `DEVICE_ZONE` (the same assumption as 94 R1). Current: `startsAt` today, or no start and not
   FINISHED. Upcoming: from tomorrow, asc. Past: before today, or untimed and FINISHED, newest first (untimed last, by
   `createdAt`). Totals count the own lessons (D: all) before the cut. [MOBILE] A deviation from the site, for the real
   server too: a lesson that began before today and is **not over** is current, not past (`past` and `pastTotal` leave it
   out). The site puts it among the past ones, but its home reads the running lesson with a query of its own; the app's
   home has this answer only, and a lesson that runs over midnight would be on neither screen.
2. **`createLesson`** — after the student checks `parseFutureStartsAt(body.startsAt, ctx.now())`: `required` →
   `startsAtRequired`, `past` → `startsAtInPast`, else `invalidStartsAt`. Then, with `skipPlan`, the deduplicated ids:
   more than 40 → `tooManyNumbers` before anything is written.
3. **`scheduleLesson`** — body first (`startsAtInPast` / `invalidStartsAt`), then 404, `alreadyFinished` (`finishedAt`),
   `!canRescheduleLesson(lesson, now)` → `alreadyStarted`. The reopening branch goes. After the write
   `ctx.board.forget(lessonId, "moved")` and the call check (their areas).
4. **`deleteLesson`** — `notify = startsAt !== null && deriveScheduledLessonStatus === "PLANNED"` for **every** lesson;
   `ctx.notify.lessonCancelled(studentIds, lesson)` adds `variant: "assigned"` when `!lesson.isOpen`. The board closes as
   `"cancelled"`.
5. **Resubmission after «не решил»** — ★ `src/mock/rules/lesson-item-reopen.ts` (shared: the student member calls it, this
   area reads its effect): `reopenResubmittedItem({ itemId, submittedAt, unchecked? }): boolean`,
   `wasMarkedAfterSubmission(…)`, `wasMarkedNotSolved(…)`, 1:1 with `lib/lesson-item-reopen.ts` over
   `store.progressEvents`. Not taken off when the teacher marked the number after that submission, or when the lesson is
   over (an unchecked submission is exempt).
6. **`setItemResult`** — `previousResult = item.result ?? (clears && wasMarkedNotSolved(…) ? "NOT_SOLVED" : null)`, `clears`
   = `null` or `SKIPPED`; when it takes a real result off, `statusBeforeLesson` = `previousStatus` of the first progress
   event of this item (K1). An item that is gone → `404 itemNotFound`. Answer + `savedAt = ctx.nowIso()`.
7. **`saveLessonItems`** — ids trimmed and deduplicated, main wins over extra, **no cut**; with `known`,
   `keepUnseenNumbers(wanted, existing, known)`; `planItemsOverLimit(next, current)` → `tooManyMain` / `tooManyExtra`;
   unknown numbers are dropped after that; blocked = submission or a result other than `SKIPPED` (K3).
8. **Board projection** — `createdAt` of the item; `markedAt` = the status row's `statusChangedAt` when
   `result && result !== "SKIPPED"`, else null; `studentStatus = null` when `statusChangedAt ≥ lessonOpensAt(startsAt)`;
   `checkSkipped = isCheckSkipped(submission)`; `leaders[].isTeacher`; `boardPdfUntil` from the board rules.
9. **`signature`** — ★ `src/mock/rules/lesson-signature.ts`: a JSON string of `finishedAt`, participants by id
   (`joinedAt`, `attendance`, items by id: result + latest submission's status, `submittedAt`, `checkedAt`) and the pending
   join-request ids, sorted. Board and `getLessonLive` call the same function. A new visible field of the board belongs
   here too.
10. **`finishLesson`** — K2; `ctx.lessons.finalize`; the call is closed through the lesson-call area's hook.
11. **Finalisation** (`src/mock/rules/lesson-finalize.ts`) — `needsTeacher = latest submission && needsTeacherVerdict(it)`
    → no result; `status = "FINISHED"` only when no unmarked item has a check in flight (K4); `finalized` is false then.
12. **`setLessonLeaders`** — an id is valid when it is a TEACHER, or a DEVELOPER **who is a leader already**.
13. **`getLessonTargets`, `getLessonNewForm`** — `login` through `namesakeIds` (of the returned page / of all students).
14. **`getPlatformSchedule`** — D only; `parseScheduleAddress(query, zonedDayKey(now))`; `counts = countByDay(lessons of
    monthSpan)`; the day through `daySpan`; upcoming: not finished by schedule, not in the day, running ones first, first
    `show`; `total` before the cut. Rows by the existing `scheduleRow`.
15. **Plan reservations** — for a TEACHER: jobs queued by him + count > 90 → `queueFull`; his personal day counter over
    `teacherPlanDailyLimit(aiPlanDailyLimit)` → `budgetExhausted`; a refusal of the school budget gives the personal slots
    back. Needs a personal bucket in the limiter (§3.9).
16. **`planContext`** — `plannedItemEffect` with `longAgo = startsAt && now − startsAt > UNMARKED_SUBMISSION_MS` and
    `replacingParticipantId` for a replacing pick.
17. **Realtime** — no new event kinds and **no new script**: the changes a second person makes on a lesson (checks that end,
    a student who joins, the seeded in-flight submissions) already run on the mock clock. `["planner",
    "getPlatformSchedule"]` joins `STAFF_SCHEDULE_KEYS` (`src/services/realtime/invalidation.ts`) and
    `AROUND_LESSON_KEYS` (`src/screens/planner/shared/invalidate.ts`).

### 3.6 Fixtures (`FIXTURES_REVISION` 7 → 8, once for the whole sync)

| Fixture | Why |
|---|---|
| ★ `les_live_igor` — open, Игорь leads alone, started 40 min ago, 90 min, capacity 8, four students who have no other lesson today and no persona text about today (check `personas.ts`): (a) two unchecked submissions (`status: "DONE"`, `verdict: "UNCERTAIN"`, `error: CHECK_SKIPPED`), the older one past the alert threshold, numbers of **two topics**; (b) in class, **no numbers**; (c) attendance `EXCUSED`; (d) a number marked «не решил», resubmitted, taken off again (result null, status RED, the progress events in order) | every new signal: `awaiting` urgent, `noNumbers`, `away`; «и ещё 1»; `notChecked`; the reopened number. The student file (its F2) adds one unchecked submission to `les_live` (Полина, `010209`): the counts of the `finishLesson` test change with it |
| ★ `les_dev_lead` — open, `teacherId: USER.dev`, in 2 days, one student signed up | the developer among the leaders; adding a teacher does not replace him |
| `submissions` builder | keeps `error` of a `DONE` submission |
| two students with one full name | the login in the chooser — one pair for the whole sync, owned by teacher-students |
| `coverage.ts` | the new states above |

Existing past lessons of Анна are enough for the toggle; the portions of 30 are covered by tests that create rows. The
developer's calendar shows several days of the month with the lessons there are.

### 3.7 Screens and navigation

| ScreenId | Roles | Route | Placement | Change |
|---|---|---|---|---|
| `planner.lessons` | T · D | `/…/lessons` | tab «занятия» | §2.1; the fold is screen state, not a route param |
| `planner.lessonNew` | T · D | `/…/lessons/new` | stack | §2.2, §2.7 |
| `planner.lessonBoard` | T · D | `/…/lessons/[lessonId]` | stack | §2.3 – §2.6; the lesson-call area may add a param that opens the call |
| `planner.schedule` | T · D | `/…/schedule` | tab «расписание» | §2.8; day, month and portion are screen state |
| `planner.drafts`, `planner.draftNew`, `planner.draftBoard` | T · D | unchanged | unchanged | §2.9 |

No new ScreenId, route, `NavTarget` or dock item. [DECISION] here: the site keeps `?past`, `?day`, `?month`, `?show` in the
address because its pages are built by the server; a tab root of the app stays mounted, so state is enough, and route
params stay untrusted input nobody needs.

### 3.8 Dictionaries and own strings

`npm run sync:i18n -- /home/user/web_shetya`. New leaves this area uses: `students.lessons.pastLessons`,
`students.scope.showMore`, `common.moreActionsFor`; `planner.lessonBoard.{notChecked, pdfNoNumbers, downloadPdf,
answersPdf, issueHomework, topicMore}`, `lessonBoard.row.notCheckedMarked`, `lessonBoard.review.*` (+ `skipped`),
`lessonBoard.live.{clockLeftMinutes, clockLeft, clockTimeUp, clockOvertime, spanMinutes, spanHours, spanHoursMinutes,
openEarlyLabel, timeBar, timeBarMinutes, timeBarSpan, confirm*, numberForms, continue}`, `lessonBoard.manage.{more,
deleteOnlyPrimary, deleteOnlyPrimaryNoName}`, `lessonBoard.overview.{idle, idleAbsent, urgent, noNumbers, awaitingForms,
checkingForms, allMarked, awaitingTotal, marked, solvedTotal, count, notOpenedFinished, segment*}`;
`planner.lessonCompose.limitReached`; `planner.lessonManualAdd.{mainRoomLeft, extraRoomLeft}`;
`planner.homeworkPlans.board.delete`; `schedule.board.{leaderLabel, leaderDeveloper}`; `schedule.calendar.dayLoading`;
`topics.widgets.conditionsFailed`; `whiteboard.{pdf, pdfUntil}`; `call.finishWarning`; the `apiPlanner` leaves of §3.3.
Removed: §1.6.

`src/i18n/mobile/planner.ts` (ru and en): ✗ `lessonBoard.{timeLeft, actions, finishTitle, finishDescription, notJoined,
solvedAria}`, ✗ `lessonsList.results` (unused today); `finishConfirm` — §2.4.7; `lessonBoard.print` **stays** (the button of
`HandoutNotice`). No new own string: the row's figure is spoken with the site's words — `overview.marked` /
`overview.solved` around `overview.count` («отмечено 3 из 7»; CORRECTION (102 · 3.2): `m.planner.lessonBoard.countedTotal`, «засчитано 3 из 7»).

### 3.9 Shared needs and conflicts (for the reconciler)

1. **Row around the call button.** This file owns `LessonBoardActions`; the lesson-call area supplies the button (its
   states, its short text for half a row, `outline` next to «Доска»), the slot under the join requests and `hasCall`.
2. **`boardPdfUntil`** on `LessonBoardModel` and `ScheduleLessonDto` — declared here, filled and opened by the whiteboard
   area; the student's schedule row reads the same field.
3. **`src/domain/lesson-live.ts`, `rules/lesson-item-reopen.ts`, `rules/lesson-finalize.ts`** are described by the student
   file too (its M6 – M9) with the same rules, K4 included: build them once. It writes `CHECK_SKIPPED` and calls
   `reopenResubmittedItem`; this area only reads.
4. **`DisclosureRow` → `src/components/disclosure-row/`** (+ `busy`), three users.
5. **`ActionSheet`** — `reason`, the hairline before `danger`, `<MoreButton>`: declared by the shell (§2.11 of its file);
   used here as is.
6. **`MonthCalendar` + `onDayPanelLayout`** — student and staff schedules (§2.8.3; the student file, §2.6 item 5,
   declares the same).
7. **`LessonNumberPicker` + `remaining`; `NumberSelectCard`** — also used by the student card. The failed-conditions
   notice and `503 serviceUnavailable` of `content.getTopicConditions` are the shell's.
8. **Limiter:** one mechanism for personal day buckets. The student file (M5) adds `takeStudentAiSlot` /
   `releaseStudentAiSlot`; this area needs the same for plans — `takeTeacherPlanSlots(teacherId, count): "ok" | "limit"`,
   `releaseTeacherPlanSlots(teacherId, count)`, scope `api:ai-plans:teacher-day` — used by `createLesson`,
   `createHomeworkPlan`, `regenerateParticipant` and the AI edit of a homework (teacher-students).
9. **Design doc §2, sanctioned colour exceptions** — add (c): on the lesson board an idle student is `status.YELLOW.text`,
   an alarm red, and the «в классе» dot is `accentSolid`; and to §1 rule 2 — the 4-line class row (§2.4.2).
10. **`progress-policy.ts` (K1)** changes the numbers a cleared result returns to; `teacher-students` and `student` tests
    that clear lesson results must be re-read.
11. **Deleting a student** (`2f11427`: upcoming individual lessons disappear, attendance of held lessons moves to
    `goneAttendance`) belongs to teacher-students / accounts; it must call `ctx.announceScheduleChange` for each lesson, so
    this area's lists refresh.
12. **`getSchedule` becomes T only** — tests and native tests that read it as the developer move to
    `getPlatformSchedule`.

---

## 4. Not ported

- **Database concurrency** — `lockLessonParticipant`, `claimLessonParticipant`, `lib/write-conflict.ts`, `lesson-counts.ts`,
  query waves: the mock runs one call at a time.
- **Caches and page refreshes** — `revalidate*`, `platform-data-cache`, `use-background-refresh`, `navigateInPlace`,
  `AppLink`, prefetch, `LessonStartWatcher`: TanStack invalidation and the existing timers do it.
- **Request plumbing** — `readJsonBody`, `apiFetch` timeouts, `dict.connection` texts, `documentAwareRefusal`, the PDF render
  queue, KaTeX macro limits in the handout: server, or the shell's network layer.
- **AI queue recovery and prices** — resuming plans after a restart, `check-queue-state`, exact cost from the provider: the
  mock's jobs survive in the store.
- **Address state** — `?past`, `?day`, `?month`, `?show` (§3.7); `scheduleAddressQuery` and the `*Href` helpers come with
  their modules and stay unused.
- **Keyboard and hover** — result hotkeys, arrow keys in the date picker (`pickerDayByKey`, `pickerFocusDay`), roving focus of
  the calendar, tooltips, forced-colours styles.
- **Collapsed cards of the board** (`expandedIds`, sticky card heads) — the app has rows and one sheet / panel instead.
- **The legend of the class scale** and the count chip at the title — §2.4.2 item 7, §2.3.4.
- **The student's profile in a new tab** from the board card — a browser idiom; the card is one tap away in «Ученики».
- **`LessonComposeCard`** — the app's entry is the header button (93-sync-lessons §4, unchanged).
- **HTTP 401 / 403 / 500 texts of the lesson routes** — handled centrally.

---

## 5. Checklist of mobile files

**Generated / ported**
- [ ] `npm run sync:i18n -- /home/user/web_shetya` (shared, once).
- [ ] `src/domain/` — re-port `lesson-class-overview.ts`, `lesson-live.ts`, `lesson-live-panel.ts`, `lesson-status.ts`,
      `lesson-plan.ts` (additions), `progress-policy.ts` (K1); new `lesson-list.ts`, `schedule-address.ts`,
      `plan-items-limit.ts`, `lesson-starts-at.ts`, `lesson-pending-marks.ts`, `lesson-pdf-name.ts`,
      `ai-personal-limits.ts`; `index.ts`.

**Contract**
- [ ] `src/api/types/planner.ts` — §3.1. `src/api/types/student-study.ts` — `boardPdfUntil`.
- [ ] `src/api/types/shared.ts` — codes of §3.3 (✗ `alreadyClosed`), `lesson-cancelled` params.
- [ ] `src/api/client.ts` — §3.2, `API_METHOD_TABLE`, the member count in the header comment.

**Mock**
- [ ] `src/mock/members/planner.ts` — rules 1 – 4, 6 – 10, 12 – 16, K2, K3, K5.
- [ ] `src/mock/rules/lesson-finalize.ts` — rule 11, K4; ★ `rules/lesson-item-reopen.ts`, ★ `rules/lesson-signature.ts`.
- [ ] `src/mock/rules/notifications.ts` — `variant: "assigned"`. `src/mock/rules/rate-limit.ts` — personal buckets.
- [ ] `src/mock/fixtures/{lessons,builder,coverage,index}.ts` — §3.6.

**Shared UI and services**
- [ ] `src/components/disclosure-row/` (moved from `src/screens/teacher/card/disclosure-row.tsx`, + `busy`).
- [ ] `src/components/lesson-number-picker/lesson-number-picker.tsx` — `remaining` (the failed-conditions notice, the
      `ActionSheet` changes and `<MoreButton>` come from the shell).
- [ ] `src/components/month-calendar.tsx` — `onDayPanelLayout`.
- [ ] `src/components/lessons/{handout-file,use-handout}.ts` — §2.10. `src/services/files/mock-print-html.ts` — the date.
- [ ] `src/services/realtime/invalidation.ts` — `getPlatformSchedule`.
- [ ] `docs/design/glass-over-paper.md` — §3.9 item 9. `docs/foundation.md`, `CLAUDE.md` — the moved composite, 30 methods.

**Screens (`src/screens/planner/`)**
- [ ] `PlannerLessonsScreen.tsx`, `lessons/lessons-list-logic.ts` — portions, toggle, «⋯» in the tablet panel.
- [ ] `PlannerLessonBoardScreen.tsx` — action row, state action, «⋯», block order, dialog, 1 → 2 students; ★
      `lessons/{lesson-board-actions,lesson-clock,segment-scale,submission-review-sheet}.tsx`.
- [ ] `lessons/board-logic.ts` — ✗ `minutesLeft`, `participantCaption`, `solvedCount`, `applyPendingResults`; ★ `boardSignal`,
      `heldRowOrder`, `lessonStateAction`, `finishDialogLines`; `itemAttention` + `notChecked`.
- [ ] `lessons/participant-row.tsx`, `use-participant-caption.ts` (→ `use-board-signal.ts`), `participant-detail.tsx`,
      `board-item-card.tsx`, `submission-info.tsx`, `board-notices.tsx` (split), `join-requests.tsx` (place only),
      `leaders-sheet.tsx`.
- [ ] `lessons/use-lesson-board.ts` — `known`, pending marks, signature, 15-second clock, new codes in the comments.
- [ ] `lessons/{manual-add-sheet,solo-lesson-form,target-chooser}.tsx` — limits, login.
- [ ] `PlannerScheduleScreen.tsx`, `schedule/{schedule-logic.ts,schedule-lessons.tsx,schedule-calendar.tsx}`, ★
      `schedule/use-staff-schedule.ts` — §2.8.
- [ ] `PlannerDraftBoardScreen.tsx`, `drafts/use-draft-board.ts` — delete label, `known`, handout request.
- [ ] `shared/invalidate.ts` — `getPlatformSchedule`.
- [ ] `src/i18n/mobile/planner.ts` — §3.8.

**Other areas touched by a key or a shape:** `src/screens/student/study/schedule-lesson-sheet.tsx` (§1.6),
`src/screens/teacher/TeacherHomeScreen.tsx` (response type only), `src/screens/teacher/card/*` (disclosure row, handout
request, picker), `src/screens/content` (nothing).

---

## 6. Tests

Run with `TZ=Europe/Moscow`. Site files are under `/home/user/web_shetya/tests/`.

| File | Contents |
|---|---|
| `domain-lesson-class-overview.test.ts` (re-port) | site `lesson-class-overview.test.ts` — all cases, the ones on idleness, «номеров пока нет», urgent submissions, attendance, late students included |
| `domain-lesson-live.test.ts`, `domain-lesson-live-panel.test.ts`, `domain-lesson-status.test.ts`, `domain-lesson-items-update.test.ts` (extend) | site `lesson-live.test.ts`, `lesson-live-panel.test.ts` (spans, `clockLeft`, `unchecked`), `lesson-status.test.ts` (`canRescheduleLesson`), `lesson-items-update.test.ts` (`keepUnseenNumbers`) |
| ★ `domain-lesson-list.test.ts` | site `lesson-list.test.ts` + `nextLessonShow` |
| ★ `domain-schedule-address.test.ts` | site `schedule-address.test.ts` (`fixedOffsetZone` for the zones without DST; the New York cases need a zone with transitions — keep them through a test zone) |
| ★ `domain-lesson-form-limits.test.ts` | site `lesson-form-limits.test.ts` (`parseFutureStartsAt`, `planItemsOverLimit`, `planItemsRoom`) |
| ★ `domain-lesson-pending-marks.test.ts`, ★ `domain-lesson-pdf-name.test.ts` | site files of the same names |
| `domain-lesson-plan.test.ts` (extend) | site `plan-teacher-request.test.ts`, the four `plannedItemEffect` cases |
| `domain-progress-policy.test.ts` (change) | `statusBeforeLesson`: a cleared result returns the earlier colour, and leaves a colour that is not its own (site `tests/progress-policy.test.ts`) |
| ★ `domain-ai-personal-limits.test.ts` | site `ai-personal-limits.test.ts`, the teacher's part |
| `mock-planner-lessons.test.ts` (change) | portions and totals, past only when asked, today's finished stays; `startsAtInPast`, `alreadyStarted` for a running and a past lesson, an untimed one gets a time; `tooManyNumbers`; finishing in the entry window refused; the assigned lesson's `lesson-cancelled` with `variant`; leading developer kept, a foreign developer refused; `getSchedule` as D → 403; `getPlatformSchedule`: counts, a day beyond the old limits, totals, rubbish = today, T → 403 |
| `mock-planner-sets.test.ts` (change) | two boards with an empty set both add — nobody's numbers disappear; own numbers can be removed while foreign ones stay; `tooManyMain` / `tooManyExtra`, a 45-number set can be shortened; a marked number is blocked; `signature` equal on the board and the poll and changed by attendance, a result, a join request |
| ★ `mock-planner-unchecked.test.ts` | site `lesson-submissions.integration.ts`: an unchecked submission has no result after the end; a resubmission after «не решил» waits again, unless the teacher marked it later or the lesson is over; «не успел» returns the colour before the lesson; a lesson with a check in flight is not closed until it ends |
| `planner-board.test.ts` (change) | `boardSignal` (plan first, then the live signal; one participant), `heldRowOrder`, `lessonStateAction` in all five states, `finishDialogLines`, `itemAttention` with `notChecked` |
| `planner-lessons.test.ts`, `planner-schedule.test.ts`, `planner-new-lesson.test.ts` (extend) | the toggle's section feed; `staffActions` order with `boardPdf`, the developer's `nearestKey` and `hidden`; the 41st number cannot be picked |
| `lesson-number-picker-logic.test.ts` (extend) | `remaining ≤ 0` locks unpicked cards only |
| `contract-drift.test.ts`, `mock-fixtures.test.ts`, `shell-services.test.ts` | method count, revision 8, the invalidation list with `getPlatformSchedule` |
| `native-tests/` (type-checked) | `planner-open-lessons.test.tsx` (developer's schedule read), `planner-fixes-*.test.tsx` where they name removed test ids |

Visual check (web export, 375 / 834 / 1194): the lessons list folded and open; the board PLANNED, in the entry window,
running (`les_live`, `les_live_igor`), after the end, FINISHED, with one and with no students; «⋯» for a primary leader, a
co-leader and the developer; the review sheet of an unchecked submission; the picker at 40; the developer's calendar
switching days and months. Long names, two-line signals and 80-segment scales must not widen a row at 320 pt.

---

## 7. Added by the completeness pass

1. **Limits the app never followed** — **CORRECTION to `src/api/types/limits.ts`** (the site had them before
   `af41b25`; `91-sync-lessons.md` §2.7 and its method table already say so):

   | Scope [CODE] | Limit | Methods | The app today |
   |---|---|---|---|
   | `api:lesson-plan-participant` | 40 / 60 s | `planner.regenerateParticipant` | shares `api:lesson-plan` (10 / 60 s) with `createLesson`: ten re-picks lock «Новое занятие» |
   | `api:open-lesson-create` | 20 / 60 s | `planner.createOpenLesson` | `api:open-lessons`, 30 |
   | `api:open-lesson-lead` | 30 / 60 s | `planner.takeLessonLead`, `releaseLessonLead` | `api:lesson-lead`, 60, shared with `setLessonLeaders` |
   | `api:lesson-teacher` | 60 / 60 s | `planner.setLessonLeaders` | the same shared scope |

   `tests/mock-planner-lessons.test.ts:583` («shares the 10-per-minute limit with regenerate») asserts the old rule:
   rewrite it.
2. **The year rule of the other two dates** [CODE `8853f39`, `lib/homework-plan.ts`, `lib/lesson-starts-at.ts`,
   `app/api/teacher/open-lessons/route.ts`]. A date outside 2000 – 2100 (`isStorableDate`) is also refused by
   `createHomeworkPlan` — `normalizeHomeworkParams` returns null → `400 topicAndDeadlineRequired`, like a past
   deadline — and by `createOpenLesson` → `400 startsAtRequired` (both «required» and «invalid» of
   `parseFutureStartsAt`; only «past» → `startsAtInPast`). Re-port `normalizeHomeworkParams`; `createOpenLesson` calls
   `parseFutureStartsAt` instead of its own two checks.
3. **What «Завершить занятие» says** [CODE `components/lesson-live-panel.tsx`, HEAD]. §2.4.7 leaves out two lines and
   shows `confirmEffect` only when nothing else applies. The site, top to bottom:
   - always: `live.confirmLeft {left}` («По расписанию осталось 23 мин.», only while the scheduled time runs,
     `formatMinutesSpan`) followed by `live.confirmEffect`;
   - `call.finishWarning` when the call is open;
   - when the class has numbers: `live.confirmAllMarked` if every number is marked, else `confirmUnmarked {count,
     skipped, notSolved}` (the two names from `dict.students.lessonResult`) and / or `confirmChecking {count}`;
   - `confirmUnchecked {count}`.

   `finishDialogLines(marks, { clockLeft, hasCall })` returns them in this order. `{count}` =
   `plural(live.numberForms)`.
4. **The presence line of a student's sheet** [CODE `components/teacher-lesson-board.tsx`, HEAD]. §2.4.4 keeps «ещё не
   в классе» at all times. On the site: `inClassSince` when he entered; `notOpened` **only** while the lesson runs,
   his attendance is `UNKNOWN` and no signal stands next to it (the signal says «не в классе 23 мин» itself, and a
   teacher's own mark — «опоздал», «не был» — is on the attendance chip); after the end — `overview.joinedFinished
   {time}` («вход в 17:02») for a student who entered, nothing otherwise. The app has no line at all after the end
   today (`participantCaption` → `tasks`).
5. **«Показать ещё» of the list**: the button carries `loading` while its portion is on the way and the rows stay in
   place, as in «Ученики» (`5fd4b42`). The total of «Ближайшие» is printed on the site next to the title («Ближайшие ·
   42»); the app's captions carry no numbers (93), so it goes into the caption's `accessibilityLabel` only [DECISION]
   here.

Tests: `mock-planner-lessons.test.ts` — the 11th re-pick within a minute passes, the 41st does not and does not touch
`createLesson`; the 21st open lesson is refused; a draft with a deadline in 2101 → `topicAndDeadlineRequired`; an open
lesson in 2101 → `startsAtRequired`. `planner-board.test.ts` — `finishDialogLines` for: all marked, time left, nothing
to mark, unchecked only; the presence line in the five cases of item 4.
