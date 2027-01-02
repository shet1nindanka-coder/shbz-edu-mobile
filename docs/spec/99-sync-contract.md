# 99 — Contract of the sync of 24.12.2026 (site `47513190..f8b186bc`, 20 commits)

The delta is small and touches the same few screens from several sides, so there are no area files: this is the **single source of
truth of the whole sync** — decisions, API, domain, mock, screens, texts, fixtures, tests and who does what.

Precedence: `99` > `98` > `97-*` > `96` > `95-*` > `94` > `93-*` > `92` > `91-*` > `90-*` > `00`–`09`. Where this file is silent, `98` with
its `97` files rules. `102-owner-list.md` (the owner's list of 02.01.2027) goes before this file on the points it names; a row it cancels carries «CORRECTION (102 · item)».

**Superseded.** Of `98`: R16 (`PERSIST_BUSTER`), R28 (two texts of «Отказаться»), R34 (`FIXTURES_REVISION`), §3.5 the row «following
lessons of the overview», §3.7 `teacher.home` (the tablet's two panels, «Ближайшие занятия»), §4 the methods of `shell`. Of `97-sync-staff`: §2.5
«Новое занятие» in the header of the schedule, §2.10. Of `96`: R21 — its rule on «⋯» goes on in §6 here; the exception for a student's sign-up stays.
`docs/design/glass-over-paper.md` is already changed (§1.7, §1.9, §4, §5, §7, §9 there).

Markers: ★ new · ✎ changed · ✗ removed · = unchanged · **[MOBILE]** the app's own form.

---

## 1. Owner decisions (binding; the site's `CLAUDE.md`)

| # | Date | Decision | Where it lands |
|---|---|---|---|
| O1 | 23.12 | **Number search is a window of its own** over the dimmed page: a large field without a frame or a mint ring, under it up to six numbers with topic and level while one types. The small framed field does not come back | §7.1 |
| O2 | 23.12 | **The teacher's overview is one feed** of full width: the lesson → «Требует внимания» → «Ученики» (two columns inside its card). Two blocks of different length never stand side by side: the longer one outweighs the other | §7.2 |
| O3 | 24.12 | Under the nearest lesson — the other lessons of today; «занятие завтра в 17:00» at a student is only the teacher's **own** lesson; the rest of the students unfold in place (testers) | §7.2 |
| O4 | 24.12 | «Составить занятие» is **not in the schedule**: a lesson is made in «Занятия». Removed by the owner; it does not come back. CORRECTION (102 · 4.3), owner 02.01.2027: but for «Составить» under an empty day that is not over, with that day in the form | §7.3 |
| O5 | 24.12 | «⋯» with a single action is not made: «нажать на троеточие, потом на пункт — лишнее действие». The action is a button | §6.4 |
| O6 | 24.12 | In one list «⋯» stands at every row or at none («в одной карточке троеточие есть, в другой нет — раздражает»), and so does a second button. The **list** sets what a menu holds, not the state of a row | §6.2 |
| O7 | 24.12 | An unavailable action is grey with a short reason (to ~35 characters) in **one line**; a second line is a mistake, what is longer is cut with «…» | §6.5 |
| O8 | 24.12 | **One menu of a lesson in every list**: «бар в расписании и бар в занятиях — разные вещи, так не должно быть» | §6.3 |
| O9 | 21 / 24.12 | **One definition of a student's last activity**: a mark, a homework hand-in and its photo, a hand-in and presence at a lesson. A lesson closing itself is not work | §5.1 |
| O10 | 24.12 | A teacher's mark closes only the photos he had before him; «проверено учителем» on the card and in the bell | §5.2, §7.4 |
| O11 | 24.12 | The first star does not hide the other students | §7.5 |
| O12 | 24.12 | An AI refusal stays in the form with the wish; the texts do not name a button that is not there | §7.6 |
| O13 | 24.12 | Beside a student's yellow mark stands what it means | §7.8 |
| O14 | 24.12 | «Только сбои сайта» in the journal, and the notice «Ошибки на платформе» counts the same | §7.9 |

---

## 2. Decisions

| # | Topic | Decision |
|---|---|---|
| R1 | Search method | ★ `shell.suggestNumbers`, ✗ `shell.findNumber`: the screen was its only caller. The site keeps the old route «для приложения»; the app does not need it. Still **136** methods |
| R2 | Form of the search [MOBILE] | It stays a panel **at the top** (the keyboard is below; the site does the same on a phone), on a tablet 580 wide, 96 under the top. O1 is carried over as: no frame, no ring, a large field, the list, an entrance |
| R3 | What «Найти» of the keyboard opens | The first **found** number, also when it was pressed before the answer. A number «по соседству» is never opened by itself: it is not what was typed. CORRECTION (test people, round 7): only the typed number or the only one found — end of §7.1 |
| R4 | Overview on a tablet | A scrolling page of three full-width cards, `Panels` go. This is the one tablet page that is a feed (design doc §1.7) |
| R5 | «Дальше» on the card | From `planner.listLessons`, already read by the screen; no field of `getTeacherHome`. An open lesson nobody has signed up for is neither the next nor a later one (site) |
| R6 | Rest of the students | `getTeacherHome({ students: "all" })`, at most 40; not a second method |
| R7 | The student list and the overview | Name one moment: both read `q.lastActivityAt`. The own-lesson rule of O3 is the overview's only; the lists of students name any lesson |
| R8 | Lesson menu on the wire | One shape for the three DTOs: ✎ `LessonManageAccess` (§3.2). The server says what may be done; no screen derives it from `teacherId`, `status` or a name |
| R9 | «Отказаться» on the board [MOBILE] | The same rule as in the lists, also for the primary leader (the server always allowed it). The site hides it there; two rules for one action would break O8 |
| R10 | One question of «Отказаться» | `schedule.card.releaseConfirm*` everywhere: it names the lesson, who has signed up and whether anybody else leads. `lessonBoard.manage.leave{Title,Description}` and ★ `leaveFromListDescription` of the site are not used |
| R11 | The sheet of a schedule row stays | Rows of the app have no buttons and no «⋯»; the sheet **is** «Открыть доску» + the lesson menu. In «Занятия» a tap opens the board (phone) or the panel (tablet), whose «⋯» is the same menu. CORRECTION (102 · 1.11): the row says «Перейти к занятию» |
| R12 | A lesson of somebody else | One thing can be done with it, so its sheet is not a menu (O5): the facts and one button (§6.4) |
| R13 | Disabled row of a sheet | ★ `SheetAction.disabledLabel` for a reason that names its action («Удалить может только Анна Петрова»): it stands **in place of** the label. `reason` stays for a cause that does not («Пока в наборе нет номеров», «Повторить через 12 с»): under the label. Each is one line |
| R14 | A copied value is an action | «⋯» of a student's summary keeps two things (copy the login, change the password), so it stays |
| R15 | AI pick sheet | Works as «Изменить с ИИ» of a homework already does: it closes only when the request is accepted |
| R16 | `mistakesHint` | Drawn with the hints off, on the card of a yellow number only: the owner's «не ui-hint», and one line at the place where the question arises |
| R17 | Deep links | `outcome: "broken"` beside `"failed"`; old links with `failed` keep their meaning |
| R18 | Cache on disk | `PERSIST_BUSTER` → `"shbz-query-v4"`: lessons and schedules gain required fields |
| R19 | Fixtures | One author, one bump 9 → **10**, in the shared package |
| R20 | Marks without history | [MOBILE] Seeded marks have no events. They count for «when last» (as on the site before 05.09.2026), not for «дней с активностью» and the statistics |

---

## 3. API

`ApiClient` — 12 members, **136** methods, `API_METHOD_COUNT` and its sum comment do not change.

| Member | Delta |
|---|---|
| `shell` (11) | ★ `suggestNumbers` · ✗ `findNumber` |
| `teacherStudents` (24) | ✎ `getTeacherHome(query?)` · ✎ `setNumberStatus(…, seen?)` · DTOs |
| `planner` (31) | ✎ DTOs of `listLessons`, `getSchedule`, `getPlatformSchedule`, `getLessonBoard` |
| `developer` (7) | ✎ `getJournal`, `exportJournal` (`outcome`) |
| `studentStudy` (10) | ✎ `getSchedule` (`manage: null`) |

### 3.1 Signatures

```ts
/**
 * ★ `GET /number-suggest?q=<digits>` · S T D · numbers that begin with what was typed, in the order of the bank; `more` — there are more than
 * six; `near` — only when `items` is empty. An empty, too long (> 20) or non-numeric `q` answers with empty lists, not with an error.
 * Errors: `429 rateLimited`.
 */
suggestNumbers(query: string): Promise<NumberSuggestResponse>;

/** ✎ `GET /teacher/home?students=all` · `students: "all"` — up to 40 pulse rows instead of 8. */
getTeacherHome(query?: TeacherHomeQuery): Promise<TeacherHomeSummary>;

/**
 * ✎ body `{ status, assignmentId?, photosSeenAt? }` · `seen` — the homework on whose card the mark was made and the time of the newest photo shown
 * there. A homework that is not this student's or has no such number is ignored, never refused.
 */
setNumberStatus(studentId: string, homeworkNumberId: string, status: HomeworkNumberStatus | null, seen?: HomeworkMarkSeen): Promise<Res<SetNumberStatusResponse>>;
```

Query keys: `["shell","suggestNumbers",query]` (memory only: `MEMORY_ONLY_METHODS`), `["teacherStudents","getTeacherHome",{ students: "all" }]`.

### 3.2 Types

```ts
// shared.ts — ✗ NumberFindResult; `numberFindTarget` takes Pick<NumberSuggestion, "number" | "topicId">
export type NumberSuggestion = { number: string; topicId: string; topicTitle: string; /** Third digit of a six-digit code. */ level: number | null };
export type NumberSuggestResponse = { items: NumberSuggestion[]; near: NumberSuggestion[]; more: boolean };
NavTarget "developer.journal": outcome?: "failed" | "broken"                              // ScreenParams, journalOutcomeParam, journalTarget, parseAppLink too

// planner.ts
/** ✎ What the lesson menu may offer the viewer, computed by the server at response time (§6.3). */
export type LessonManageAccess = {
  canDelete: boolean;                          // = DEVELOPER or the primary leader
  /** ✎ was `canLeave`. TEACHER who leads an open lesson: "can" before the start by schedule, "late" after it; else null: no such row. */
  leave: "can" | "late" | null;
  primaryName: string | null;                  // = whatever his role
  /** ★ Somebody's set has numbers: the handout and the answers have something to print. */ hasNumbers: boolean;
};
LessonListItem: ✗ canDelete; ★ manage: LessonManageAccess; ★ boardPdfUntil: IsoDateTime | null      // as on the other two DTOs
ScheduleLessonDto += { manage: LessonManageAccess | null }     // null: a student, or a teacher who does not lead it (`canOpenBoard: false`)

// teacher-students.ts
export type TeacherHomeQuery = { students?: "all" };                                                                       // ★
export type HomeworkMarkSeen = { assignmentId: string; photosSeenAt: IsoDateTime | null };                                 // ★
HomeworkPhotoGallery += {
  /** When the newest of `pending` was attached: goes with the mark. */ newestAt: IsoDateTime | null;
  /** The teacher's last mark, when every pending photo was before him. */ reviewedAt: IsoDateTime | null;
};
StudentPulseRow: ✎ lastActiveAt = §5.1; ✎ nextLessonAt = the nearest lesson THIS teacher leads
TeacherHomeSummary.pulse.rows: ≤ 8, ≤ 40 with `students: "all"`
StudentOverviewDto.current.lessons[]: `total: 0` = a lesson without numbers; discipline.{activeDays30, lastActivityAt} = §5.1

// entities.ts: ProgressEventContext += { photosSeenAt?: IsoDateTime }
// primitives / shared: "homework-submitted" params += { reviewed?: boolean }
// developer.ts: JournalQuery.outcome?: "failed" | "broken"; JournalFeed.filters: ✗ onlyFailed; ★ outcome: "failed" | "broken" | null
```

A student's gallery (`StudentHomeworkGalleryDto`) gets neither field: he does not see the line «Проверены учителем».

### 3.3 Limits, codes, constants

| What | Value |
|---|---|
| `RATE_LIMITS` | ★ `"api:number-suggest"`: 240 / 60 s, fixed, per user, `shell.suggestNumbers` · ✗ `"api:find-number"`, `"api:student-find-number"` |
| `LIMITS` | `numberSearchMaxDigits: 20` =; ★ `numberSuggestions: 6`, `pulseRowsExpanded: 40` |
| Error codes | no new one. `invalidNumber`, `numberNotFound` stay for `studentStudy.getNumber`, `content.getNumber`; `searchFailed` goes if nothing else uses it |
| Forced errors | the row `"shell.findNumber": "numberNotFound"` of `MockApiClient` goes |

---

## 4. Domain modules (pure, 1:1 with the site and its tests, all in the shared package)

| Module | Port |
|---|---|
| ★ `number-suggest` | `parseNumberQuery`, `suggestNumbers`, `suggestNearNumbers`, `NUMBER_SUGGEST_LIMIT`; tests `domain-number-suggest` = the site's `number-suggest.test.ts` (12) |
| ★ `teacher-home` | `pickNextLesson` → `{ lesson, live, later }`, `laterLessonRows` → `{ rows, today, hidden }`, `LATER_LESSONS_LIMIT = 4`. [MOBILE] a candidate is a `LessonListItem`: `participantsCount > 0` for `participants.length`; `status: "FINISHED"` is dropped first (an early finish has no `finishedAt` on the wire), then `deriveScheduledLessonStatus` by the clock — «Идёт» only between the start and the end. Import by path: `schedule-view` has another `pickNextLesson` |
| ★ `teacher-marks` | `teacherReviewOf`, `arePhotosReviewed`, types `TeacherMark`, `TeacherReview`; the loader is the mock's; tests `domain-teacher-marks` (3) |
| ✎ `homework-photos` | `attached` rows carry `attachedAt`; third argument `review`; `newestAt`, `reviewedAt` |
| ✎ `homework-submission-notice` | `SubmissionNews += "marked"`; `waitingPhotos` → `attachedPhotos` |
| ✎ `notification-text` | `reviewed` after `summary` in `homeworkSubmittedBody` |
| ✎ `journal-query` | `outcome` instead of `onlyFailed`, `JournalOutcome`, `brokenWhere` as a row predicate: failed, not `AUTH`, and (the action is not one of `ai.refused · ai.plan_failed · homework.ai_edit · lesson.call_failed`, or `meta.reason` is one of `unavailable · emptyPlan · network · server · lost · other`) |
| ✎ `developer-alerts` | link `/developer/panel/journal?outcome=broken&days=1` |
| ✎ `student-overview` | inputs `lessonsWithoutNumbers`, `activityTimes`, `lastActivityAt`; ★ `current.lessonsWithNumbers`; exported `ACTIVITY_WINDOW_DAYS`; [MOBILE] keeps `discipline.lastActivityAt` = the input |
| ✎ `student-portrait` | facts from `lessonsWithNumbers` |
| ✎ `teacher-pulse` | `PULSE_EXPANDED_LIMIT = 40` |

---

## 5. Mock

### 5.1 One definition of activity — ★ `src/mock/rules/student-activity.ts`

| Function | Rule | Read by |
|---|---|---|
| `activityRows(store, from, until)` | progress events except `lesson_end` · homework checks · homework photos (`createdAt`) · hand-ins at a lesson (`submittedAt`) · participants `PRESENT` / `LATE` by the lesson's `startsAt` | `rules/statistics.ts` (its own copy goes), days with activity of «Об ученике» (30 days) |
| `q.lastActivityAt(studentId)` | the latest of these rows ≤ now and of the coloured marks whose number has **no** event at all (`statusChangedAt ?? updatedAt`, R20); null — never | `q.filterFacts` → lists, filter «Активность», calls, accounts; `getTeacherHome`; «Об ученике» and its `changeTimes` (the portrait is stale after a lesson without numbers too) |

`lastMarkAt` of `members/teacher-students.ts` and the loop over events in `q.filterFacts` go. Values at `TEST_T0` (after the lazy closing of
`les_g_unfinalized`; measured on revision 9): Кирилл 12.11 17:00 Мск (the list said «сегодня», the overview «9 дней назад»), Лев 16.11 11:20 (was null), Илья 11:00,
Мария 10:00, Саша 10:30, Полина 11:51, Софья 11:45, Даша 15.11 19:05, Егор 29.10 18:00, Захар 03.09 18:00; Вера, Никита, Тимур, the second Егор — null. «Без активности» loses Лев,
«Занимались» gains him.

### 5.2 A teacher's mark and the photos

| Step | Rule |
|---|---|
| `setNumberStatus` | order of checks as now; `seen.assignmentId` counts only for a homework of this student with this number; `photosSeenAt` only with it and when `isStorableDate`. Both go into `context` of the event (`ProgressReferences += photosSeenAt`) |
| review of a homework | `teacherReviewOf(marks, assignmentId, numberIds)`: events of source `teacher`, newest first; of each number the last one; a cleared mark and a mark from another homework's card do not count. No `photosSeenAt` with a homework = no photo was seen; no homework (older events) = everything up to the mark |
| `photoGallery.reviewedAt` | staff only (`getStudentHomeworks`) |
| ★ `ctx.notify.teacherMarked(studentId, homeworkNumberId, markedById)` | after the transaction and the emit of `setNumberStatus`: every homework of the student with this number that has photos or a finished check → `homeworkSubmitted(id, "marked", markedById)` |
| `homeworkSubmitted` with `"marked"` | never makes or raises a row. `reviewed` = every attached photo was seen, or — none attached — a mark later than the end of the last check. Then `photos: 0`, `nothingFound: false`. The row of the one who marked becomes read when `reviewed` and no verdict waits (`uncertain` 0). Same text and nothing to read → no write, no ring |

`SubmissionFacts` gains the attach times, the teacher's marks and the end of the last check; the fixtures use the same function.

### 5.3 The rest

| Member | Rule |
|---|---|
| `shell.suggestNumbers` | bank = topics in order with their numbers; `suggestNumbers(…, 7)`, six shown, `more` = the seventh; `near` when nothing is found |
| `teacherStudents.getTeacherHome` | rows cut at 8 or 40; `nextLessonAt` = `q.nextLessonAt(studentId, now, ledBy)` (★ third argument, only here) |
| `teacherStudents.getStudentOverview` | `lessonsWithoutNumbers` = lessons of the last 70 days with `PRESENT` / `LATE` and no item of this student |
| `planner` DTOs | one helper `manageAccessOf(viewer, lesson)` for the list, both schedules and the board. `leave` by `deriveScheduledLessonStatus`, the rule of `releaseLessonLead` itself |
| `developer` alerts | `ensureDeveloperAlerts` counts with `journalWhere(parseJournalFilters({ outcome: "broken", days: "1" }), now)` |

---

## 6. «⋯» in the app

### 6.1 The rule

1. A row of a list has no «⋯» and no button (one star of a student excepted). Its tap opens a page, a sheet or the panel beside it; the rare actions are there.
2. On a page, a card or a panel: the main action, at most one frequent one, the rest under «⋯» at the right edge — **from two actions on**. One rare action is a button: an icon with its name
   for the screen reader, or a worded `outline` button where the icon would be a riddle.
3. What a menu holds is set by the **place**, not by the state: a row that cannot be used now is grey with its reason. `{canX ? <row/> : null}` is allowed only for what the viewer's role or the kind of
   the thing excludes for good («Отказаться» for an individual lesson, «Удалить ученика» for a teacher). The extra rows of the lesson board («Перенести», «Ведущие») keep their conditions, as on the site. CORRECTION (102 · 3.1): «Перенести» is a row of the common menu, grey when it cannot be done. (102 · 1.12): a lesson the teacher has set has no «Отменить запись».
4. The same holds for a second button of a card and for what a tap does: in one list all rows answer it.

### 6.2 Every list

| List | Tap on a row | Actions | Change |
|---|---|---|---|
| «Занятия», phone | the board | its «⋯» (§6.3) | = |
| «Занятия», tablet | picks the lesson for the panel | «Открыть доску» (CORRECTION (102 · 1.11): «Перейти к занятию») + «⋯» (§6.3) | ✎ button and menu |
| «Расписание» of the staff, own lesson; the developer — any | sheet | «Открыть доску» (CORRECTION (102 · 1.11): «Перейти к занятию») + §6.3 as rows | ✎ |
| «Расписание» of a teacher, somebody else's | sheet with one button «Вести занятие» / «Вести тоже»; nothing to do any more — a plain row | | ✎ |
| later lessons of the overview | the board | — | ★ |
| lessons of a student's card | unfolds (phone) / panel (tablet) | «Открыть» · «Выдать ДЗ» · «+» · PDF | ✎ PDF is a button |
| lessons of a student's summary (tablet) | the board | — | = |
| «Черновики ДЗ» | the draft | its «⋯»: answers · source lesson · delete | = |
| numbers of a draft, of a lesson's set | tile → the one card of the number | a bin (draft); history and a bin (lesson) | = ; name of the bin (§8) |
| «Проверка ДЗ» | unfolds / panel | «Изменить с ИИ» + «⋯» (tasks · answers · cancel) on **every** card | ✎ |
| «Ученики», «Аккаунты» → students | the card (phone, developer) / the summary | a star in every row; the card's «⋯» | ✎ first star |
| «Аккаунты» → teachers | sheet: login · password · delete | | = |
| «Звонки», teacher | the record form with the history | — | = |
| «Звонки», developer | the history | — | ✎ also at a student without calls |
| «Темы», numbers of a topic, numbers in the editor | the page of the topic / number | its «⋯» | ✎ number |
| «Расписание» of a student | sheet with the one thing he can do | | ✎ grey «Отменить запись» — CORRECTION (102 · 1.12): of an open lesson that has begun, never of one the teacher has set |
| «Мои ДЗ», bell, journal, statistics, monitor | page / target / sheet | — | = |

### 6.3 The one lesson menu — ★ `src/screens/planner/shared/lesson-menu.ts` (pure rows) and `use-lesson-menu.tsx` (handout, deletion, «Отказаться», their dialogs)

| # | Row (icon) | Text | Grey when | Reason |
|---|---|---|---|---|
| 1 | handout (`fileDown`) — CORRECTION (test people, round 3): «Задания (PDF)», beside «Ответы (PDF)» and «PDF доски» the site's «Скачать PDF» did not say which one | the words of the homework menu, `dict.students.review.pdfTasks` | no `hasNumbers` · cooling down | `lessonBoard.pdfNoNumbers` · `useWaitText` — under the label |
| 2 | answers (`fileDown`) | `planner.lessonBoard.answersPdf` | the same | the same |
| 3 | board PDF (`fileDown`) → `board.pdf` | `whiteboard.pdf` | no `boardPdfUntil` | `schedule.card.boardPdfNone` when `FINISHED`, else `boardPdfLater` — in place of the label |
| | «Перенести» (`calendar`) — CORRECTION (102 · 3.1), owner 02.01.2027: in every menu, its sheet over the page it is pressed on | `planner.lessonBoard.move` | begun or over (by the clock) · no time · cooling down | `m.planner.lessonMenu.moveLate` «Перенести можно до начала» — in place · `common.noTimeShort` · `useWaitText` — under the label |
| 4 | «Отказаться» (`logout`) — a TEACHER and an open lesson only (`leave !== null`) | `schedule.card.release`. CORRECTION (test people, round 4): «Отказаться вести», `m.planner.lessonMenu.stopLeading` — right above «Удалить занятие» the bare word did not say from what | `leave: "late"` | `schedule.card.releaseStarted` — in place |
| | hairline | | | |
| 5 | delete (`trash`, `danger`) | `planner.lessonDelete.label` | no `canDelete` | `lessonBoard.manage.deleteOnlyPrimary` / `deleteOnlyPrimaryNoName` — in place |

| Place | What stands around it |
|---|---|
| panel of «Занятия» (tablet) | button: a lesson with a time `schedule.card.openBoard` (icon `forward`; CORRECTION (102 · 1.11): `schedule.card.goToLesson`, the arrow from 1000 pt on), without one `lessonsList.assignTime` (icon `calendar`), both to the board; «⋯» = rows 1–5 |
| sheet of the schedule (phone, tablet) | first row `schedule.card.openBoard` (`presentation`; CORRECTION (102 · 1.11): `goToLesson`), then 1–5 |
| «⋯» of the lesson board | rows 1–5 in the same order; between 3 and 4 the board's own: homework from the results, «Перенести», «Ведущие» (CORRECTION (102 · 3.1): the first before the common «Перенести», the last after it). Row 1 is left out while «Задания (PDF)» is the button of the page |

Questions: deletion — `planner.lessonDelete.{title, description}` in the two lists, the board keeps its own fuller text, both as now (CORRECTION (test people, round 4): **one question for the lists, the schedule and the board**, `deleteQuestion` of `lesson-menu.ts` — which lesson and when, who gets the notice, what goes with it; each sentence only when it is true of this lesson); «Отказаться» — R10, neutral, names the full title. After a deletion or a refusal the
list is read again in place (`invalidateAroundLesson`); the board goes back to «Занятия», as now. Errors stand above the list, not in the sheet.

### 6.4 «⋯» of one action → a button

| Where | Was | Becomes |
|---|---|---|
| `teacher/card/lesson-detail.tsx` | «⋯» with «Скачать PDF» | `IconButton icon="fileDown"` at the right edge, name «Скачать PDF: {title}» (`students.lessons.downloadPdf`), `loading`-free, disabled while the bucket cools down (the wait line under the set says it). CORRECTION (test people, round 4): the row «Открыть · Выдать ДЗ · + · PDF» stands first, under the head; «Выдать ДЗ» is grey until the lesson begins (`homeworkTooEarly`, «ДЗ по итогам — после занятия»), the PDF while the set is empty |
| `PlannerScheduleScreen`, somebody else's lesson | a sheet of one row | ★ `schedule/schedule-lead-sheet.tsx`: title, «когда · 60 мин» (CORRECTION (102 · 3.3): «когда, 16:00–17:00»), leaders and seats (`staffLessonMeta`), one `Button` `fullWidth` in the footer — `schedule.card.lead` (`userCheck`) or `join` (`userPlus`); spinner while it runs, a refusal is said in the sheet, success closes it |
| `PlannerLessonsScreen`, a co-leader | «⋯» with «Скачать PDF» | the whole menu §6.3 |
| `ContentNumberScreen` (developer) | 0–3 rows by what is saved, no «⋯» with none | always «⋯»: «Редактирование темы» (left out only when the editor is the screen below) · «Удалить условие» · «Удалить ответ»; the last two grey with `topics.answerManager.deleteConditionNone` / `deleteAnswerNone` in place of the label |

Stay as they are: «⋯» of a topic (two actions), of a student's card and summary (R14), of a draft, of a homework. The «⋯» of a video call is not in the site's delta; it also holds the students removed from the call.

### 6.5 Kit — `src/components/action-sheet`

`SheetAction` and `SheetActionRow` gain `disabledLabel?: string` (R13). Disabled with it: one line, `numberOfLines={1}`, `textMuted` and not dimmed, the icon dimmed; spoken «{label}. {disabledLabel}» whole.
`reason` becomes one line too. Labels of enabled rows may still take two. Callers that move to `disabledLabel`: §6.3 rows 3–5, `cancelOnlyIssuer` of `homework-head.tsx`, the number's two deletions.

---

## 7. Screens

### 7.1 Number search — `src/screens/shell/NumberSearchScreen.tsx` (+ ★ `shell/number-search/`)

Now: a panel at the top with a framed field, an arrow and a close mark; the number is looked up on submit, an error hangs under the field.

| Part | Target (phone = tablet; R2) |
|---|---|
| Panel | card of radius 24 on the dimmed page, gutters 16, under the status bar; comes down by 8 with a fade (`motion.duration.enter`), with reduced motion only the route's fade. Never higher than the room above the keyboard: the list scrolls inside, `keyboardShouldPersistTaps="handled"` |
| Field | one line 52 high: glyph `search` 24 (a spinner while «Найти» waits for the answer), the text in `sectionTitle`, no frame, no ring, no fill, no submit arrow; at the right the close mark, `numberSearch.close`. `number-pad`, placeholder `numberSearch.placeholder`, name `numberSearch.aria`, focus at once. Digits only, 20 |
| Before typing | student: `numberSearch.studentFormat`, always visible (not a hint); staff: nothing under the field |
| Rows | up to six, 52 high, hairlines: «№» muted, the matched digits `textStrong`, the rest muted (tabular, 15 / 600); under it the topic (13, one line); at the right `numberSearch.level` when `level !== null`. Name: «№ 021001, Показательные уравнения, уровень 1». The list is named `resultsAria` / `nearAria` |
| `more` | under the rows, muted 13, not a hint: `numberSearch.more` |
| Nothing found | `numberSearch.noResults`; with neighbours `noResultsNear` over their rows. `{query}` — the digits the answer is for |
| Letters | `/\p{L}/u` in what was typed without the «№» / «No.»: a line `numberSearch.digitsOnly` above the rest; it goes with the next clean input. A dash, a dot, «№ 211» pasted — silently cleaned |
| Failure | the text of the error (`network` → `connection.offlineAny`) in `redText` in place of the rows; «Найти» asks again |
| Requests | 120 ms after the last digit; the rows of the previous answer stay until the next one comes (no flicker), an answer to older digits is not shown as the new one's |
| Open | a tap, or «Найти» by R3: `numberFindTarget` → `navigation.open`; the guard `useStillHere` stays. The button in the header is called `numberSearch.open` |

What the demo bank answers: `21` → 211 215 218 021001 021002 021003 · `021` → 021001–021003 · `0` → six of 0102… and «Есть и другие» · `021004` → nothing, neighbours 021001–021003 · `119` → 112 113 118 · `999` → nothing at all.

CORRECTION (test people, round 7) — R3 is narrower and the rows say more [MOBILE]. For 210 the first found number was 021001 (it matches without its
leading zero), no word said that there is no 210, and «Найти» opened it:

- **«Найти» opens** the number that is typed, as it is written or without its leading zeros, or the only one in the list; else nothing, and the line
  «№ 210 нет. Похожие:» (`m.shell.numberSearch.notThereNear`, alone `notThere`) stands over the rows — also at once when nothing begins with the
  digits as they are typed. The site's `noResults` / `noResultsNear` are not used. The answer of `shell.suggestNumbers` is as it was.
- After the found ones up to four numbers that **end** with the digits (from two digits on), from what the phone knows of the bank.
- The level stands with the topic, «Показательные уравнения · уровень 1»; at the right edge of a student's row is his own mark.
- Before typing a student reads `m.shell.numberSearch.start`, «Набери первые цифры номера».
- The page of a number has the button of the search on a phone too; the search over it goes on (design doc §5).

### 7.2 Overview — `src/screens/teacher/TeacherHomeScreen.tsx`, `home/overview-model.ts`

Now: phone — three cards; tablet — the lesson card over two panels, «Ближайшие занятия» under the queue; footer «Все на главной (9)».

| Block | Phone | Tablet |
|---|---|---|
| Page | scrolls | ✎ scrolls too: `Screen` without `scroll={false}`, `maxWidth="full"`, no `Panels`; pull to refresh |
| 1. Lesson | as now (icon, name, «Идёт» / when, button 52); the lesson and «Идёт» by `pickNextLesson` | as now: one row, the button at the right |
| — later | under a hairline, inside the card, rows of 44, `inset 0`: **one** row — `teacherHome.next.then` «Дальше: Даша Белова · 17:40–18:25» (CORRECTION (test people, round 3): till when, too; another day: `formatLessonWhen`, «завтра, 15:00»); **two to four** — caption of a part `next.laterToday` «Дальше сегодня», rows «17:40–18:25  Даша Белова»; **more** — the last row `next.moreToday` «Ещё сегодня: 1» → `planner.schedule` (CORRECTION (test people, round 4): one lesson over the four is the fifth row; «Ещё сегодня: N» only from two, and it opens today, `?day=`). Who: the only student of an individual lesson, else `nameNearTime`. A row opens the board | the same, full width |
| — which | the rest of today in the device zone; nothing more today and a lesson is on → the nearest one, any day; nothing more today and none is on → no rows | |
| 2. «Требует внимания» | = | `ListCard` with the title inside, chips at the right always (`CHIP_BESIDE_MIN_WINDOW` goes) |
| 3. «Ученики» | rows = | two columns in the order of reading (left, right, next line), 24 between them, a hairline under every line but the last; an odd last one leaves the right half empty |
| — footer | `pulse.showMore` «Показать ещё 1» (`TextButton`, `chevronDown`; spinner while it comes; the eight rows stay; a failure is said there) and the row `pulse.all` «Список учеников» | both in one line |
| — unfolded | up to 40 rows, the button goes; if there are still more — `pulse.shownPart`, not a hint | |

✗ `m.teacher.home.upcoming`, `pulseFooterTitle`, `upcomingLessons`, `useSelectingPoll` here. The unfolded state lives with the screen. `tests/section-captions.test.ts` gets the file: «the card of the next lesson: the rest of the day under it».

### 7.3 Schedule and lessons — `src/screens/planner`

| Screen | Now → target |
|---|---|
| `PlannerScheduleScreen` | ✗ the button «Новое занятие» in the header (O4), phone and tablet; no other way to a new lesson here (CORRECTION (102 · 4.3): «Составить» under an empty day). Empty: `schedule.empty.staff` — its new text says where a lesson is made. Sheets by §6.3, §6.4; `staffActions` keeps only `lead` / `join` / own |
| `PlannerLessonsScreen` | tablet: button and «⋯» by §6.3 |
| `lessons/lesson-board-view.tsx` | «⋯» by §6.3; «Отказаться» by R9, R10 |
| student `study/schedule-lesson-sheet.tsx` | an own lesson that is not over always has «Отменить запись»: enabled for `signup === "enrolled"`, else grey with the reason as a caption under it — `card.cancelStarted` (open lesson) / `card.cancelAssigned` (set by the teacher). CORRECTION (102 · 1.12): a lesson set by the teacher has no such button, `cancelAssigned` has no reader. The rest = |

### 7.4 Review of a homework — `teacher/card/{use-review.ts, review-tab.tsx, review-photo-gallery.tsx, review-logic.ts, homework-head.tsx}`

- `setStatus(assignment, homeworkNumberId, status)` sends `{ assignmentId, photosSeenAt: photoGallery.newestAt }` of the card **as it is drawn at the press**, not of a list that came later.
- The group of attached photos: `student.photos.gallery.pending` «Ждут проверки», with `reviewedAt` — `gallery.reviewed` «Проверены учителем · 16 дек., 17:30» (`shortDateTime`).
- «Изменить с ИИ» (when `aiEditAvailable`) stands on every card; somebody else's — disabled, `accessibilityHint` = `review.aiEdit.onlyIssuer`; who issued it is already in the line under the title. «⋯» by §6.5.

### 7.5 Students, accounts, «Об ученике», calls

| Place | Target |
|---|---|
| `TeacherStudentsScreen`, `DeveloperAccountsScreen` | ★ `withFirstStar(state, favorites)`: `state.scope === null` and the answer's `counts.favorites === 0` → `scope: "all"`, set at the press, before the answer. A failed star does not take it back. A search already keeps the chosen tab (`withStudentQuery`, `withQuery`): a test holds it |
| `about-facts.tsx`, `about-logic.ts` | a lesson with `total: 0` → `about.current.lessonNoNumbers` «без номеров». `discipline.lastActivity` / `noActivity` — new words of the site |
| `student-row`, accounts, calls | no change on the screen: the facts change (§5.1) |
| `CallsListScreen` | the developer on a phone: every row opens the history; none yet → `planner.calls.historyEmpty` in the sheet and in the tablet's panel (✗ `m.calls.history.empty`) |

### 7.6 AI pick — `planner/lessons/ai-pick-sheet.tsx`, `use-lesson-board.ts`, `drafts/use-draft-board.ts`

| State | Sheet |
|---|---|
| sending | spinner in the button, fields and closing blocked (`dismissible={false}`) |
| accepted | closes; the row waits, as now |
| refused (`budgetExhausted`, `queueFull`, `plannerUnavailable`, `setFull`, `editNeedsItems`, no connection) | stays open, the wish, the mode and the count stay; `Notice` tone `error` under the fields; it goes with the next keystroke. `429` — `RetryWaitLine`, the button locked |

`onSubmit` returns `Promise<string | null>` (the refusal). A pick from the form does not set the notice of the board; «Повторить» of a failed pick (no `params`) still does. See it: `/demo` → the queue is full.

### 7.7 Developer's number, topic pages — `content/ContentNumberScreen.tsx`, `browse/number-actions-sheet.tsx`: §6.4. Topics =.

### 7.8 Student

| Screen | Target |
|---|---|
| `student.number` (`study/number-card.tsx`) | status YELLOW: under the mark a visible line 13, `student.numberCard.mistakesHint`; the hint about who sets the marks stays a `<Hint>` |
| `student.homework` (`work/homework-number-card.tsx`), phone and tablet | the same line under the title row of the picked yellow number. Nothing is added over the numbers |

### 7.9 Journal — `developer/panel/journal-logic.ts`, `DeveloperJournalScreen.tsx`

`JournalState.outcome: "failed" | "broken" | null`; the group «Итог» has three options: `filters.anyOutcome` · `onlyFailed` · ★ `onlyBroken` «Только сбои сайта»; the chip carries the same words; link and export with `outcome=broken`.

---

## 8. Texts

`npm run sync:i18n -- /home/user/web_shetya`: 20 files, 8 changed, then **8** TypeScript errors in three files (measured) and one failing test (`teacher-home.test.ts`, the footer).

| ✗ key | Its place in the app |
|---|---|
| `numberSearch.{searching, invalid, studentInvalid, notFound, submit, hint, hintKey}` | §7.1; also ✗ `m.shell.numberSearch` |
| `teacherHome.pulse.allCount` | `showMore`, `shownPart`, `all` |
| `schedule.sections.createHint` | goes with the button |
| `students.detail.moreActions`, `topics.view.moreActions` | not used by the app |

| ★ key | ru |
|---|---|
| `numberSearch.noResults` · `noResultsNear` | «Номеров, которые начинаются на {query}, нет.» · «… нет. Похожие:» |
| `numberSearch.digitsOnly` · `more` · `level` | «Только цифры: в номере нет букв.» · «Есть и другие — следующая цифра сузит список.» · «уровень {n}» |
| `teacherHome.next.{laterToday, moreToday}` | «Дальше сегодня» · «Ещё сегодня: {n}» |
| `teacherHome.pulse.{showMore, shownPart}` | «Показать ещё {n}» · «Показаны {shown} из {total}. Остальные — в списке учеников, через поиск по имени.» |
| `schedule.card.{cancelStarted, cancelAssigned, releaseStarted, boardPdfLater, boardPdfNone}` | «Запись не отменить: занятие идёт» · «Отменить может только учитель» · «Отказаться можно до начала» · «PDF доски появится после занятия» · «PDF доски нет» |
| `planner.homeworkPlans.board.removeNumber` | «Убрать № {n} из набора» — name of the bin in `draft-item-card.tsx` |
| `planner.calls.historyEmpty` · `planner.journal.filters.onlyBroken` | «Звонков пока не было» · «Только сбои сайта» |
| `notifications.homeworkSubmitted.reviewed` · `student.photos.gallery.reviewed` | «проверено учителем» · «Проверены учителем · {date}» |
| `student.numberCard.mistakesHint` | ««С ошибками» — решено, но не с первого раза или с недочётами.» |
| `students.about.current.lessonNoNumbers` · `students.review.aiEdit.onlyIssuer` | «без номеров» · «Изменить может только выдавший» |
| `topics.answerManager.{deleteConditionNone, deleteAnswerNone}` | «Условия пока нет» · «Ответа пока нет» |

✎ by themselves: `planner.planErrors.*` (no «Повторить»), `schedule.empty.staff`, `about.discipline.{lastActivity, noActivity}`. No new mobile string. Not used: `numberSearch.{openTitle, keySelect, keyOpen, keyAnywhere}`, `lessonBoard.manage.leaveFromListDescription`.

---

## 9. Fixtures, revision 10

| # | Rows | Shows |
|---|---|---|
| F1 | `lessons.ts`: Игорь's day — `les_igor_day_1…5`, individual, auto-titled, 45 min, `b.rel(70 / 120 / 170 / 220 / 270 min)`, students Софья, Егор, Лев (`USER.orphan`), Егор, Лев; plan ready, sets empty; created yesterday | `teacher2@example.com`: «Дальше сегодня» with four rows and «Ещё сегодня: 1»; the lesson menu with `pdfNoNumbers`; «Показать ещё 1», as now (his nine students stay the same nine). Seeded late in the evening, the last ones fall on tomorrow and the block is shorter |
| F2 | `homeworks.ts`: `hw_maria_legacy` += `photos: 2` (the builder dates them an hour after the homework, before both marks; the names and pictures of later seeded photos shift by two); `progress.ts`: two events of source `teacher` by Анна for 120 and 121 **at the times their marks already have**, `context { assignmentId, photosSeenAt: the second photo }`; `notifications.ts`: its row, read | «Проверены учителем · 2 нояб.…» on the card (under «Выполненные ДЗ»), «… · проверено учителем» in Анна's bell. No status moves |
| F3 | `journal.ts`: `ai.plan_failed`, reason `emptyPlan`, Кирилл of `les_unscheduled`, a minute after the row of Полина; the `dev_errors` notice: `{ count: 2 }`, link with `broken` | «Только сбои сайта» has it and has not the `noCandidates` one beside it. Of 10 failed rows of the default week 5 stay broken (6 with F3) |
| F4 | nothing to add | lessons without numbers: Егор (two, and «Занятий пока не было» above them today), Саша (`les_dev_held`); live «Дальше: Даша Белова»: Анна; the later photo that a mark does not close: a scenario of the tests |

`coverage.ts`: ★ `home.laterToday`, `photos.reviewedByTeacher`, `overview.lessonsWithoutNumbers`, `journal.broken`; ✎ `journal.decemberActions`. Not seeded: more than 40 students (`shownPart` is a unit test). Then recount what the tests pin
(lessons of Игорь, of the developer, of the platform's schedule; the next lesson of Софья, Егор, Лев; the week of the journal 54 → 55).

---

## 10. Who does what

An area that needs a shared file writes it in its report. Gate of every package, on its own files while the others work:

```bash
npx tsc --noEmit
npx eslint --max-warnings=0 <paths>
TZ=Europe/Moscow npx tsx --test tests/<file>.test.ts
npx jest --ci native-tests/<file>.test.tsx --selectProjects ios          # the path BEFORE the flag; never the whole native suite
CI=1 EXPO_OFFLINE=1 npx expo export -p web --output-dir <scratch>/web-<label>
VISUAL_PORT=<own port> node tests/visual/check.mjs --dir <scratch>/web-<label> --out <scratch>/vis-<label> --only <name part>   # never --update
```

Nobody touches: `src/ui/glass/**`, `src/navigation/dock*`, `src/ui/launch-art.tsx`, `src/providers/launch-*`, `src/screens/shell/LaunchScreen.tsx`, `CLAUDE.md`; `tests/visual/**` — only the lines of `screens.mjs` below. No new
dependencies, no commits.

| Package | Files |
|---|---|
| **SHARED** (first, one agent) | `src/{api,domain,navigation,providers,services,ui}/**`, `src/components/**`, `src/mock/**` except the members below, `sync:i18n`, `docs/foundation.md`; tests `domain-*`, `contract-drift`, `mock-{rules,fixtures,homework-notice,student-activity}`, `nav-*`, `shell-{routes,services}` |
| **A1 planner** | `src/screens/planner/**`, `members/planner.ts`, `i18n/mobile/planner.ts`; tests `planner-*`, `mock-planner-*`, native `planner-*` |
| **A2 teacher + calls + shell** | `src/screens/{teacher,calls,shell}/**`, `members/{teacher-students,calls,shell}.ts`, `i18n/mobile/{teacher,calls,shell}.ts`; tests `teacher-*`, `calls-*`, the other `shell-*`, `mock-{teacher-*,calls,shell}`, native `teacher-*`, `shell*`, `staff-review`, `ui-fixes*`, `navigation-state` |
| **A3 student + developer + content + stats** | `src/screens/{student,developer,content,stats}/**`, `members/{student-*,developer*,content,stats}.ts`, `i18n/mobile/{student,student-work,developer,accounts,content,stats}.ts`; tests of those names, native `flows` |

**SHARED** — S1 dictionaries and the smallest compile fixes: the header button of the schedule goes; `NumberSearchScreen` opens `items[0]` of `suggestNumbers`, else `noResults`; the footer of the overview is `pulse.all`; `manage.canDelete`,
`manage.leave === "can"` in the planner; `outcome` in the journal. S2 §3 with `contract-drift`. S3 §4. S4 §5.1, §5.2 (`rules/{student-activity,notifications,homework-notice,progress,queries,statistics}.ts`, `journalWhere` in the alerts). The member half of §5.2 and §5.3 is the area's; until then
new required fields get their real value where it is one line, else `// SYNC-TODO(<area>)`. S5 §6.5. S6 §9, `PERSIST_BUSTER`. S7 `foundation.md`: a section «Sync of 24.12.2026 (99)».

**A1** — §6.3, §6.4 (schedule, lessons), §7.3, §7.6, the bin of a draft; mock `manageAccessOf`, `boardPdfUntil` of the list.
**A2** — §7.1, §7.2, §7.4, §7.5 but the accounts, §6.4 (student's lesson); mock `suggestNumbers`, `getTeacherHome`, `setNumberStatus`, gallery, overview input.
**A3** — §7.8, §7.9, `ContentNumberScreen`, the student's schedule sheet, the first star of the accounts; mock: `outcome` of the journal.

**FINISH** — delete `src/ui/search-field.tsx` with its three uses in `/dev-ui`, `m` strings nobody reads, SYNC-TODOs; `npm run test:native`; `npm run test:visual`, look, then `-- --update` once.

`tests/visual/screens.mjs`, a line per state: `student-number-search` and `teacher-number-search` (`/number-search`), a new account `teacher2@example.com` with `teacher-day` (`/teacher`) and `teacher-day-schedule`, `teacher-review-by-hand`
(`/teacher/students/usr_maria/review?assignmentId=hw_maria_legacy`, `still: false`), `teacher-student-no-numbers` (`/teacher/students/usr_egor`), `dev-journal-broken` (`/developer/panel/journal?outcome=broken`).

---

## 11. Tests

| File | What |
|---|---|
| ★ `domain-number-suggest`, `domain-teacher-marks`, `domain-teacher-home` | the site's tests; `teacher-home`: + an open lesson with nobody, an early finish, a lesson in its last minute and 20 minutes after the end |
| ✎ `domain-homework-photos`, `domain-homework-submission-notice`, `domain-student-overview`, `domain-student-portrait`, `domain-journal`, `domain-developer-alerts` | as on the site |
| ✎ `mock-homework-notice` | the two new scenarios of the site: marks one after another; photos that came after the page was opened; a cleared mark; another homework with the same number; two doubts, read only when both are marked |
| ★ `mock-student-activity` | the scenario «автозакрытие урока и пропуск не считаются»; the list, the filter, the overview, «Об ученике» and the statistics name one moment for every student (loop over all 15) |
| ✎ `mock-shell` | `suggestNumbers`: table of §7.1, letters and 21 digits → empty, 241st call → 429, the same for the three roles |
| ✎ `mock-planner-lessons` | `manage` of the list, the schedule and the board are equal for one lesson and one viewer: primary, co-leader, developer × before, during, after |
| ✎ `teacher-home` | one / four / six later lessons, another day, unfolded, `shownPart` with 41 |
| ★ `planner-lesson-menu` | rows, order, `disabledLabel` for every cell of §6.3; the number of rows does not depend on the status |
| ✎ `teacher-list-state`, `accounts-logic` | `withFirstStar`; a search keeps the tab |
| native | `planner-open-lessons` (no `schedule-create`; the lead sheet; the menu), `planner-fixes-round2`, `staff-review` and `flows` (`number-actions` always there, grey rows), `teacher-sync-98` (one feed), `shell`, `shell-sync-95`, `navigation-state`, `ui-fixes*` (search); ★ the AI sheet keeps the wish after `queueFull` |

---

## 12. Not ported

| Site | App |
|---|---|
| «/», ⌘K, arrows, Esc, focus trap, legend of the keys, blur of the page | a round button and the keyboard's «Найти» |
| The search window in the middle of a wide screen | R2 |
| «ДЗ просрочено» across the card, «Раздатка», the clock «17:00 · идёт 30 мин из 90» on the next-lesson card | the app's card never had them: the overdue homework is the first row right under it, the rest is on the board |
| Tiles of numbers in «Мои ДЗ» that open the number | a row of the app has no tiles; the tiles stand in the homework and pick the number there |
| `?scope=all`, `?students=all` in the address | state of the screen |
| A bin on a card of the topics list, buttons beside the tabs of a topic or a student | rows without buttons; the page's «⋯» has two actions and more |
| The grey reason in a tooltip | the reason is written (§6.5) or spoken |
| `find-number` routes, limits in memory, SQL of the activity, the race of two marks | R1; the mock writes in one thread |
| Site snapshots, CSS of the window | `npm run test:visual` |

---

## 13. Checklist

- [ ] `21`, `021`, `021004`, `119`, `999`, a letter, «№ 211» pasted, no connection, «Найти» at once after the last digit; small phone with the keyboard up; tablet; student, teacher, developer
- [ ] the field has no frame and no mint ring; nothing jumps between two digits; the second open of the search is empty
- [ ] overview: Анна (one «Дальше»), Игорь (four and «Ещё сегодня»), Ольга (empty); tablet 1024 and 820: no two blocks side by side, students in two columns; «Показать ещё» offline
- [ ] a lesson ends while the overview is open: within a minute the next one takes its place
- [ ] schedule: no way to create; own lesson, a co-led one, somebody else's free, led and past one; developer
- [ ] the same lesson opened from the schedule, the tablet panel and the board shows the same rows in the same order
- [ ] no «⋯» with one row in any state (new number without texts, co-leader, lesson without numbers); every reason in one line at 360 pt
- [ ] «Отказаться» from the list, the schedule and the board, as the primary and as a co-leader; alone and with others
- [ ] Кирилл: the list, the overview, «Об ученике» and the statistics say the same day
- [ ] mark a number with photos: the label changes, the bell of the teacher goes read; a photo sent meanwhile keeps «ждут проверки»; clear the mark
- [ ] the first star with no favourites: everybody stays; the same in accounts
- [ ] AI refusal in the lesson, the draft, on a phone over a student's sheet: the wish is there, the sheet comes back afterwards
- [ ] a yellow number of a student with hints off; a red and an unmarked one without the line
- [ ] journal: three outcomes, chip, export, the notice opens «Только сбои сайта»
- [ ] English, dark, large OS font: the search rows, the later lessons, the grey reasons

---

## 14. For the orchestrator — `CLAUDE.md` (no package touches it)

- Precedence: `99` first; item 0 = this file («the sync to the site of 24.12.2026, `47513190..f8b186bc`: number suggestions, the overview as one feed, one definition of activity, photos a mark has seen, the one lesson menu; single source of truth of its
  delta»), `98` with `97-*` moves to item 1 and the rest by one.
- `FIXTURES_REVISION` 9 → 10. Methods stay 136.
- **«⋯»**: + from two actions on, one rare action is a button; what a menu holds is set by the place, not by the state; a reason in one line, in place of the label when it names the action; the lesson menu is `planner/shared/lesson-menu` — a new row goes there, not into one screen.
- **Layout**: + the teacher's overview is one feed on a tablet too; no two blocks of different length side by side.
- Mock: `q.lastActivityAt` is the only «when last»; no member counts it itself. `ctx.notify.teacherMarked`.
- «Новое занятие» is not in the schedule.

---

## 15. Owner questions

None blocks the work. What he will meet on his phone, in case he wants it otherwise:

1. A tap on his own lesson in the schedule still opens a sheet (now with the whole menu), in «Занятия» — the board at once (R11).
2. «Отказаться» also stands on the board of a lesson he leads as the main teacher (R9); the site has it only in the lists.
3. The line about «с ошибками» is always visible on a yellow number (R16): one more sentence on the screen, by his own rule for the site.

---

## 16. For the site

What the app does better than the site since the test people have walked through it, and the site may want:

- **`pickFollowingLesson`** (`lib/schedule-view.ts`; the app's `src/domain/schedule-view.ts`, `[MOBILE]`, round 5, 26.12.2026). The second line of
  «Следующее занятие» takes only lessons that are still `upcoming`. In the last twenty minutes of a lesson (`overtime`) the card is held by it
  (`pickNextLesson`), and from five minutes before its start the next one is `entry`: at 17:36 the lesson of 17:40 stood nowhere, and «Потом» named
  tomorrow's. The app also takes `entry` and `live` of a lesson other than the one shown.
- **The order of the class on the lesson board**: 95-sync-lessons §2.4.2 item 8.
