# 95 — Sync with the site: teacher — students, «Об ученике», homework review, parent calls (site changes 2026-12-21 … 2026-12-23)

> CORRECTION (96 R17): `MAX_HOMEWORK_NUMBERS` lives in `src/domain/homework-repeat.ts`; `LIMITS.homeworkMaxNumbers` (§3.3) is its pinned copy.
>
> CORRECTION (96 R22): the rule «здесь пусто, потому что…» holds on every screen: the first line is never a hint, the second lines stay hints.
>
> CORRECTION (96 R34): the param of `calls.list` is `scope?: "all"`, not `StudentListScope` (§3.7).

Addendum to `93-sync-teacher-students.md` and `94-sync-contract.md`. It maps what changed on the site in the
teacher's students area — the students list, the student card (`«Об ученике» · «Проверка ДЗ» · «Выдать ДЗ» ·
«Занятия»`), the teacher home, creating / deleting a student, the PDF report and «Звонки родителям» — and tells
the implementers what to remove, change and add **relative to what the app has now** (`src/api/client.ts`,
`src/api/types/**`, `src/mock/**`, `src/screens/{teacher,calls}/**`). It does **not** edit earlier files; a line
starting with **CORRECTION to `<file>`** replaces a statement of that file. Precedence: the reconciled contract
(`96`) > this file > `94` > `93-*`. Layout stays ruled by `docs/design/glass-over-paper.md`; this file rules
behaviour, data, texts, limits and error codes.

Markers: **[CODE]** — read from the site code (path relative to the site repo root, commit sha in brackets);
**[DECISION]** — a choice of the owner (with the date the site's `CLAUDE.md` gives) or made here (said so);
**[MOBILE]** — exists only in the app / mock layer.

**Baseline.** The site at `af41b25` (2026-12-21, the 93/94 sync) → `437cbe8` (2026-12-23). Commits of this area:
`7f771fd` (calls by portions), `6a27e81` (one summary reminder), `09c17f8` / `79a9ac3` (namesakes), `ded8c2e`
(row details not cut), `2d2d54a` (review card stays, link finds its homework), `6c86176` («ДЗ за 2 месяца»),
`7c3230e` (submissions without an AI check), `e66a1c3` (report), `2f11427` (deleting a student), `9f10b88` (60
students / 10 min), `a6b1fb5` (repeat guard), `41ad67e` (one issue, no copies), `16446ad` (100 numbers in a
homework, names), `95d8a4b` (passwords built from a name), `5444590` / `7253678` (formulas in AI texts),
`4af9762` / `cb843fd` / `00ef2f4` (broken connection), `4063434` (statements that did not load), `1631768`
(empty sections say why), `a2f04f3` / `ebba25d` (rare actions under «⋯»), `c8892a7` / `0c077a6` (layout),
`5fd4b42` («Показать ещё» in place), `d2cfc04` (past lessons hidden), `8853f39` (request bodies).

Owner decisions that apply throughout (site `CLAUDE.md`): **rare actions live under «⋯» on every page** — a row,
a card or a list row keeps its main action and at most one frequent one, a deletion is the last item under a
separator, an unavailable action is a disabled item with its reason, an action's error is shown next to «⋯», not
in the menu (22.12); **«⋯» stands at the right edge**, not next to the buttons (23.12); **past lessons are hidden
under a button** «Прошедшие занятия (N)» (23.12); a solution handed in after the AI limit ran out is accepted and
waits for the teacher (22.12). Rules the site set by itself on 22.12 (its `CLAUDE.md` names no owner's word): one
parent-call reminder for everybody; a message «здесь пусто, потому что…» is **not** a hint and stays when hints are
off; 60 new students in 10 minutes; what a deleted student leaves behind. There are no groups. The data stays mock.

**Topic progress (`lib/topic-progress*.ts`): the teacher does not see it.** Its only reader is the developer's
statistics (`components/stats-progress-section.tsx`, `app/(dashboard)/teacher/panel/statistics/page.tsx`) →
`95-sync-developer.md`. Nothing in this area.

---

## 1. Removed

| # | What is gone on the site | Evidence [CODE] | Mobile consequence |
|---|---|---|---|
| R1 | A parent-call notification per student (`shouldCreateParentCallNotification`) | `lib/parent-call-state.ts`, `lib/parent-calls.ts` (`6a27e81`) | the function leaves `src/domain/parent-call-state.ts`; `ctx.notify.ensureParentCallReminders` is rewritten to one summary (§3.5.3). Old rows (params with `name`) still render |
| R2 | The whole calls list in one answer | `lib/parent-calls.ts` `getParentCallsOverview` → `getParentCallList` (`7f771fd`) | `getParentCallsOverview` answers a portion + `nextShow` (§2.1) |
| R3 | `keepFirstSeenOrder`, `rememberOrder` | `lib/stable-list.ts` (`7f771fd`) | replaced by `keepSeenRows`; `useStableOrder` → `useSeenRows` (§2.1, §3.4). The only user is `CallsListScreen` |
| R4 | The «PDF ▾» button of a homework card; `dict.students.review.pdfMenu`, `.pdfAria` | `components/teacher-homework-review-list.tsx` (`a2f04f3`) | both PDFs are items of «⋯». `src/screens/teacher/card/homework-head.tsx` **does not compile** after `npm run sync:i18n` |
| R5 | `dict.students.lessons.composeHintEmpty` | `components/teacher-student-lessons.tsx` (`1631768`) | replaced by `lessons.empty` / `lessons.emptyOwn`. `src/screens/teacher/card/lessons-tab.tsx` does not compile |
| R6 | `dict.students.list.deleteBefore`, `.deleteAfter` | `lib/i18n/dictionaries/students.ts` (`2f11427`) | the texts moved to `dict.students.studentsManager.{deleteBefore, deleteLogin, deleteAfter, …}`. `src/screens/teacher/students/delete-student-dialog.tsx` does not compile |
| R7 | The red delete button in a row (`DeleteButton` variants `default` / `sm`) | `components/delete-button.tsx` (`a2f04f3`) | already so in this area (deleting is in «⋯» of the card) |
| R8 | The developer's «Журнал звонков» panel on a tablet | **[DECISION]** made here, **[MOBILE]** | it was built from the histories of **all** rows; with portions the most urgent 30 students are exactly those **without** recent calls, so the «latest calls» would be wrong. Replaced by the history of the selected student (§2.1.7). `call-journal-panel.tsx`, `buildCallJournal`, `m.calls.journal.*` go |

`npx tsc` on a copy of the app with the new dictionaries reports in this area exactly R4 (3 errors), R5 (1) and
R6 (2); nothing else of `src/screens/{teacher,calls}`, `src/mock/members/{teacher-students,calls}.ts` breaks.

---

## 2. Changed

### 2.1 «Звонки родителям»

[CODE] `app/(dashboard)/teacher/calls/page.tsx`, `lib/parent-calls.ts`, `lib/parent-call-state.ts`,
`lib/stable-list.ts`, `components/teacher-parent-calls-list.tsx`, `app/api/teacher/parent-calls/route.ts`
(`7f771fd`, `09c17f8`, `79a9ac3`, `6a27e81`).

1. **Portions of 30, the most urgent of the whole selection first.** The urgency is computed over every student of
   the selection (scope, search, filters), the portion is the first `show` of that order
   (`pickParentCallPage(students, take, linkedStudentId)`), and only its rows carry the history with comments.
   `show` has the bounds of the students list (30 … 300, step 30: `parseStudentListParams`,
   `nextStudentListShow`). Equal rows keep the name order. The order rule itself is unchanged
   (`compareParentCallUrgency`: overdue → due → ok, longest first).
2. **`counts` are over the selection**, not over the portion (total / overdue / due).
3. **The student of a link is always in the portion**: `?studentId=` that did not make it by urgency is appended
   last, once. A link without a chosen tab opens «Все ученики» (as now).
4. **A shown row never disappears** until the teacher leaves the page, the search, a filter or the tab changes: a
   student just called stops being urgent and drops out of the server's portion, but stays on the screen, in its
   place, with fresh data — the answer of the write returns the student's fresh row. «Показать ещё» appends.
   Now: `useStableOrder` keeps the order only of rows the server still sends.
5. **Full namesakes show the login** under the name. They are looked for among **all shown rows**
   (`namesakeIds(rows)`), not by the server: the one just called may no longer be in the portion.
6. The dates, the record form, the day choice, `canRecord`, the author line, the 20-entry history, the 4000-char
   comment, the rate limit (60 / 60 s) and the journal row are unchanged.
7. **Translation into the app:**
   - phone and tablet list: rows as now; under them the footer of «Ученики»: `dict.students.scope.shownOf`
     «Показано 30 из 120», the button `scope.showMore`, at the cap the line `scope.refineSearch`. The toolbar
     count is `counts.total`. A growing portion neither scrolls the list nor changes the places of the rows;
   - a namesake's row: the caption **is the login** (one caption per row; the state is the chip, the days are in
     the row's spoken name and behind the row). **[DECISION]** made here: the design rule «logins are not row
     captions» (glass-over-paper §1a) has one exception — a full namesake. The login also stands as a muted
     small line at the top of the record sheet, the history sheet and the tablet panel of that student, so a
     call cannot be written to the wrong one;
   - tablet, DEVELOPER: the right panel is the history of the selected row (`CallHistory`; the first row until
     one is picked, a selected row like the teacher's), a student without calls — one line `m.calls.history.empty`;
   - a student that turned out to be deleted (`404 studentNotFound` of the write) leaves the list at once
     (`drop`), although shown rows are kept otherwise;
   - pull-to-refresh keeps the shown rows and their places, as now (93); leaving the screen starts afresh.
8. The caption of a due row, the chip words and the hidden summary sentence (`calls.summary`) stay as they are
   (93 §2.12, design §1a).

### 2.2 The parent-call reminder of the developer

[CODE] `lib/parent-calls.ts` `runEnsureParentCallDueNotifications`, `lib/parent-call-state.ts`
`summarizeDueParentCalls`, `lib/notification-text.ts` (`6a27e81`, the site's rule of 22.12.2026).

- One notification for everybody: type `parent_call_due`, params `{ count, overdue }`, href
  `/developer/calls?scope=all`; title `plural(notifications.parentCall.summaryTitleForms, count)` «Пора позвонить:
  27 учеников», body `summaryOverdue` «Просрочено, 45 дней и дольше без разговора: 5. Они первые в списке.» when
  `overdue > 0`, else `summaryDue`.
- A **new** one is created only when somebody became «пора» or «просрочено» after the previous summary
  (`hasNews`); creating it marks every unread notification of the type read (the previous summary and the old
  per-student ones), so at most one is unread.
- Without news the numbers of the **unread** summary are brought up to date; when nobody is left it goes read.
- After a REACHED call: the old per-student reminders of that student go read and the unread summaries of every
  recipient are recounted (one fewer; the last one goes read). NO_ANSWER changes nothing.
- Recipients (developers only), the one-minute throttle and the triggers (bell, opening the calls) are unchanged.

### 2.3 Namesakes and names

[CODE] `lib/student-list.ts` `namesakeIds`, `lib/utils.ts` `personNameKey`, `normalizePersonName` (`09c17f8`,
`16446ad`). Two students are namesakes when their names look the same: case, «ё/е», spaces and punctuation, word
order, Latin letters instead of Cyrillic ones and invisible characters do not matter.

- «Ученики»: on the site every row shows the login, so namesakes were never confused there; the app's rows do not
  (§1a). **[DECISION]** made here: `StudentRow` of a namesake (among the rows shown) has the login as its caption
  instead of the first detail; the details stay in the spoken name and on the tablet summary.
- «Новое занятие» (student chooser) and the developer's accounts / broadcast use the same helper — lessons and
  developer files.
- A new student's name goes through `normalizePersonName` (NFKC, invisible characters cut) instead of
  `normalizeSingleLineText`, before the 120-character check; a name of only invisible characters is empty →
  `400 invalidData`.

### 2.4 The details line is never cut

[CODE] `lib/student-row-details.ts` (`ded8c2e`): spaces **inside** a fact are non-breaking, so the line wraps
between facts («занятие завтра в 17:00 · ДЗ до 12 дек. · не решено: 2 · занимался вчера»). In the app the line is
shown whole only in the tablet summary (`student-summary.tsx`): `studentRowDetails` joins facts whose inner
spaces are `\u00a0`, and the text there loses its `numberOfLines={2}`. `studentRowDetailParts` stays plain (one
part in a caption).

### 2.5 Teacher home: «Требует внимания» shows solutions nobody checked

[CODE] `lib/teacher-attention-data.ts`, `lib/teacher-attention.ts`, `lib/lesson-live.ts` `needsTeacherVerdict`,
`UNMARKED_SUBMISSION_MS` (`7c3230e`, `16446ad`; **[DECISION]** owner, 22.12.2026).

A lesson submission **needs the teacher** when it was accepted without an AI check (the daily AI limit ran out:
`status DONE`, `error === "check-skipped:aiBudget"`) or when it is `UNCERTAIN` with `injectionSuspected`. Such a
submission without a result:

- counts in the student's «на проверку» for **14 days** from the lesson's start (a plain `UNCERTAIN`: 48 h + the
  longest lesson, as now);
- is shown for **every student of the lessons the teacher leads**, not only for the focus set (favorites ∪
  students of the coming week); a student outside the focus appears with this one reason — no homework, no red
  numbers;
- waits also while the lesson has ended but its results are not closed yet
  (`isLessonDoubtAwaitingTeacher(lesson, now, needsTeacher)`).

The row, its texts and its target (the lesson board) are unchanged. The pulse, the next lesson and «Материалы» are
unchanged (`getBankTotals` gives the same three numbers).

### 2.6 «Об ученике»

[CODE] `lib/student-overview.ts`, `lib/student-overview-data.ts`, `lib/platform-data.ts` (`6c86176`, `7c3230e`),
`components/student-overview-view.tsx`, `components/student-ai-profile-editor.tsx` (`4af9762`, `0c077a6`).

1. **«ДЗ за 2 месяца» counts every homework** (`homeworkResults`), not the last 8: done / partly / not started /
   overdue, `hasWorkFacts` and the facts of the portrait. «Решает сейчас» still shows the last 3. The mock cuts
   its history with `.slice(0, 8)` (`overviewInputOf`) — the same mistake: Илья has 10 homeworks, the card says 8.
2. **«В среднем на занятии»** (`level.lessonAverage`) counts only lessons where **every** number is marked: an
   unmarked submission is not «не решено».
3. A recent lesson with some numbers unmarked ends its result line with « · {current.lessonPartlyMarked}» «без
   отметки 5»; a lesson with nothing marked — `lessonUnmarked`, as now.
4. The AI profile: when a save **did not reach the server**, the message stays under the fields with «Повторить»
   until a save succeeds (the short «Ошибка» flash remains for a refusal of the server). App: on
   `isNetworkError(error)` — `errorText(...)` + a `TextButton` `m.common.actions.retry` that sends the current
   speed and note; it goes away on the next success. The note takes the full width of a tablet card — already so.

### 2.7 «Проверка ДЗ»

[CODE] `components/teacher-homework-review-list.tsx`, `lib/stable-list.ts`, `components/latex-inline-text.tsx`,
`lib/latex-inline.ts` (`2d2d54a`, `a2f04f3`, `ebba25d`, `5444590`).

1. **A card keeps its place, not only its group.** The server puts a finished homework last; the card the teacher
   has just finished stayed among the current ones but jumped to their end. `keepFirstSeenGroup` now orders the
   items by first appearance. The app gets it with the port **and** must build its rows from the groups' order:
   `buildReviewRows` walks `assignments` in the server's order today.
2. **Actions of the head**: «Изменить с ИИ» (issuer / DEVELOPER, when available) stays a button, everything else is
   in «⋯»: `review.pdfTasks` «Задания (PDF)», `review.pdfAnswers` «Ответы (PDF)», a separator, then
   `review.cancelLabel` (danger) or the disabled `review.cancelOnlyIssuer`. «⋯» stands at the right edge of the row
   and does not fall onto a row of its own on 320–390 pt. While a PDF is being built «⋯» shows a spinner and is
   disabled; its error stays under the row (as now).
3. **AI texts are typeset.** The recognised answer («Распознано: …») and the AI's comment may contain formulas
   between `$` signs; they are drawn, not shown as source. A long answer is shortened, never inside a formula
   (`shortenRecognizedAnswer`: ≥ 5 `;`-parts and > 80 characters → first two, «…», last; else ≤ 140 characters; a
   `;` inside a formula does not split). A formula KaTeX cannot read stays its own text. App: the number sheet
   (`review-number-card.tsx`) through the shared `MathInlineText` (§3.7); a row (`review-number-row.tsx`) shows
   only the verdict word — already so; its spoken text keeps the source.
4. The deadline with «просрочено на 89 дней» wraps to its own line on a phone, a link to a homework scrolls to it
   and opens it — already so in the app (`HomeworkDeadline`, `focusAssignment`).
5. Cancelling a homework twice → `404 homeworkNotFound` — already so.

### 2.8 «Выдать ДЗ»

[CODE] `lib/homework-issue.ts`, `lib/homework-repeat.ts`, `app/api/teacher/homeworks/route.ts`,
`components/teacher-homework-assign-board.tsx` (`41ad67e`, `16446ad`, `8853f39`, `c8892a7`, `0c077a6`, `4063434`).

1. **At most 100 numbers in one homework** (`MAX_HOMEWORK_NUMBERS`): more → `400`, `apiPlanner.homeworkIssue
   .tooManyNumbers` with `{max}`; nothing is created. An AI draft (≤ 60) is always issued whole.
2. **The same homework issued twice within 60 seconds is one homework**: the same student, the same deadline and
   the same set of numbers in any order (a second press, a second teacher) answers with the assignment already
   issued — no copy, no second notification, no journal row, no event. An issue from a draft still stamps its
   participant.
3. A deadline outside the years 2000–2100 (`isStorableDate`) → `400 invalidData`, like an unparsable one.
4. «Снять выбор» stands always, disabled while nothing is selected: appearing with the first number it moved the
   grid under the finger.
5. When the statements of a topic did not load the notice reads `dict.topics.widgets.conditionsFailed` «Условия
   номеров не загрузились.» with a retry — the app already has this notice with its own string; use the site's
   and drop `m.teacher.assign.conditionsFailed`.

### 2.9 The card's «Занятия» tab

[CODE] `components/teacher-student-lessons.tsx` (`d2cfc04`, `1631768`, `a2f04f3`, `c5b7c12`). **[DECISION]** owner:
item 1 (23.12.2026) and «⋯» of item 3 (22–23.12.2026).

1. **Past lessons are hidden** under «Прошедшие занятия (N)» (`students.lessons.pastLessons`). Past = `status ===
   "FINISHED"` (20 minutes after the end by the schedule, or finished early); the rest — planned, going, without a
   time — stand above it. Closed on every visit; the cards are rendered when it is opened. A lesson that ends
   while the tab is open stays where it is (`keepFirstSeenGroup`, the memory of a visit like in the review).
   Both parts keep the server's order (`createdAt` desc).
2. **An empty tab says why, hints on or off**: a TEACHER — `lessons.emptyOwn` «Ваших занятий с учеником пока нет.
   Занятия с другими учителями здесь не показаны.», a DEVELOPER — `lessons.empty`. The «Составить занятие» card
   above it always carries `composeHint` (spoken).
3. The row of a lesson's actions: «Открыть», «Выдать ДЗ» (the results), «+» (add a number) and «⋯» at the right
   edge with «Скачать PDF» (`lessons.downloadPdf`); a11y `common.moreActionsFor` with the lesson's title. The
   download icon button goes.
4. Saving the set tells the server **what the card showed** (`knownHomeworkNumberIds`), so a number a co-leader
   added meanwhile is not erased; «+ Добавить номер» respects the 40 + 40 limit (`planItemsRoom`, the disabled
   part button with `lessonManualAdd.{mainRoomLeft, extraRoomLeft}`, `lessonCompose.limitReached`). Signatures,
   rules and error codes — `95-sync-lessons.md`; this tab only uses them (§3.2, §3.7).
5. A refused result goes back to the previous one at once — already so.

### 2.10 Create student

[CODE] `actions/student.ts`, `lib/repeat-guard.ts`, `lib/password-policy.ts`, `components/student-create-form.tsx`
(`9f10b88`, `a6b1fb5`, `95d8a4b`, `16446ad`).

1. **60 students in 10 minutes** per teacher (was 20; `create-student`). Password reset (20 / 10 min) and the
   developer's `create-account` (20 / 10 min) are unchanged.
2. **A repeated press after a lost answer creates nothing new**: the same teacher + name + login + password within
   2 minutes returns the first result (the created student with its final login) instead of `409 exists` or a second
   student. Only successes are remembered. The app's form keeps every typed value on a `network` error and sends
   the same input — already so, keep it.
3. **A password built from the person's name is refused**: the name, the surname or the login plus up to four digits
   («Smirnova-472», «smirnova2010») → problem `common`; so are the dictionary words with digits («qwerty12»,
   «student1», «Parol2026»). The generated «Smirnova-beku4725» passes. The live line under the password checks with
   the typed name (`{ name, login: "" }`), the server with the login too. A password reset checks the same with the
   student's name (form) and name + login (server, after the student is found) → `400 invalidData`
   (`notices.passwordInvalid`).

### 2.11 Deleting a student (DEVELOPER)

[CODE] `lib/student-delete.ts`, `actions/student.ts` `deleteStudentAction`, `app/(dashboard)/teacher/accounts/
page.tsx`, `components/account-students-manager.tsx` (`2f11427`, the site's rule of 22.12.2026).

1. **Held lessons stay, and so do the teachers' hours**: for every LESSON of the student that has started
   (`startsAt <= now`, or no time and `finishedAt` set) the student's attendance mark moves into the lesson itself
   (`Lesson.goneAttendance`), then the participation goes.
2. **Upcoming one-to-one lessons are deleted**: LESSON, not open, not finished, `startsAt > now`, this student is the
   only participant. Their leaders' schedules are told (live events), the lesson's whiteboard closes as «cancelled»,
   its call closes. Open lessons and lessons with other participants stay without him.
3. **The confirmation names the login and what will happen**: «Аккаунт «Кирилл Савченко», логин kirill.savchenko,
   будет удалён вместе со всеми ДЗ, фото решений, проверками и отметками. Это действие нельзя отменить.», then only
   the non-zero lines `studentsManager.{deleteHomeworks, deletePhotos, deleteUpcoming, deleteHeld}`.
4. Journal: `student.deleted_with_lessons` `{ name, count }` when lessons were deleted, else `student.deleted`; meta
   `{ studentLogin, lessonsDeleted }`.

In the app the delete lives in «⋯» of the student card (94 R5), so the facts come with the card (§3.1). Whether the
accounts list gets the action too is the developer file's.

### 2.12 The PDF report

[CODE] `app/(dashboard)/teacher/students/[studentId]/export/pdf/route.ts`, `lib/student-report.ts`,
`lib/weekly-report-pdf.tsx` (`e66a1c3`, `c8d74f6`).

1. **40 reports in 5 minutes** (was 5): a teacher downloads them for the whole class. At most 2 are built at a time
   (`503 reportsBusy`, retry after 30 s) — unchanged; the role is now checked **before** the «busy» answer, as the
   mock already does (its `SPEC-GAP` note in `downloadStudentReport` is resolved — remove it).
2. The content of the sheet (lessons dated by the day they were held, a homework past its deadline is «Просрочено»,
   statuses in the site's words) is server-side: the mock opens a sample document. Nothing to port (§4).
3. «Отчёт ▾» deliberately stays a button on the site (22.12); in the app the three reports are rows of the card's
   «⋯» (approved design) — unchanged.

---

## 3. Added

### 3.1 Types

```ts
// src/api/types/calls.ts
export type ParentCallStudentOverview = {
  studentId: string;
  studentName: string;
  /** ★ Shown only for full namesakes (`namesakeIds` over the rows on screen). */
  studentLogin: string;
  /* …every other current field unchanged… */
};

export type ParentCallsQuery = {
  scope?: StudentListScope;
  q?: string;
  activity?: StudentActivityFilter;
  hw?: StudentHomeworkFilter;
  /** ★ Portion size: 30 by default, 30..300 (`parseStudentListParams`). */
  show?: number;
  /** ★ The student a reminder leads to: always in the portion (last, when not urgent enough); without `scope` and `q` it opens «all». */
  studentId?: string;
};

export type ParentCallsOverviewResponse = {
  canRecord: boolean;
  scope: StudentListScope;
  scopeCounts: StudentScopeCounts;
  /** ✎ The portion: the most urgent `show` rows of the selection (+ the linked student). */
  students: ParentCallStudentOverview[];
  /** ✎ Over the whole selection, not over `students`. */
  counts: { overdue: number; due: number; total: number };
  /** ★ The next `show` for «Показать ещё»; null = everything is shown or the 300 cap. */
  nextShow: number | null;
};

export type RecordCallResponse = {
  call: ParentCallEntry;
  /** ★ The student's fresh row (the portion may no longer contain him); null when it could not be read. */
  student: ParentCallStudentOverview | null;
  // ✗ `reminder` ([MOBILE]): it is `student.reminder` now; no screen reads it.
};

// src/api/types/teacher-students.ts
/** ★ What a deletion erases and what it keeps — for the confirmation dialog (`lib/student-delete.ts`). */
export type StudentDeletionFacts = {
  homeworks: number;
  /** Files uploaded by the student. */
  photos: number;
  /** Upcoming one-to-one lessons: deleted with the student. */
  upcomingLessons: number;
  /** Started and past lessons: they stay, the teachers' hours do not change. */
  heldLessons: number;
};
/** ✎ `deletion` — for a DEVELOPER (he is the only one who deletes); null for a TEACHER. */
export type StudentCardResponse = { student: TeacherStudentHeader; activeHomeworksCount: number; deletion: StudentDeletionFacts | null };

// src/api/types/entities.ts
export interface Lesson {
  /* …every current field… */
  /** ★ Attendance marks of students deleted after the lesson: it stays held, the teachers' hours do not change. Never on the wire. */
  goneAttendance: AttendanceStatus[];
}
```

`StudentOverviewDto`, `TeacherHomeworkAssignment`, `TeacherStudentLesson`, `TeacherHomeSummary` keep their shapes
(`current.lessons[].unmarked` is already on the wire). **[DECISION]** made here: the deletion facts ride on the card
(the site sends them with every accounts row); a new method for four numbers is not needed.

### 3.2 ApiClient deltas (relative to `src/api/client.ts`)

The number of methods does not change (23 + 3 in the two members).

```ts
interface ParentCallsApi {
  /**
   * ✎ `GET /teacher/parent-calls?scope=&q=&activity=&hw=&show=&studentId=` · T · D · rows by urgency over the whole
   * selection, a portion of `show` 30..300 (+ the linked student), `counts` over the selection, `nextShow` · Errors: —
   */
  getParentCallsOverview(query?: ParentCallsQuery): Promise<ParentCallsOverviewResponse>;
  /** ✎ `POST /teacher/parent-calls` → 201 · T only · answers `{ call, student }` · errors unchanged. */
  recordParentCall(input: RecordCallRequest): Promise<RecordCallResponse>;
}

interface TeacherStudentsApi {
  /** ✎ `GET /teacher/home` · T · attention + submissions that need the teacher (14 days, every student of his lessons) · Errors: — */
  getTeacherHome(): Promise<TeacherHomeSummary>;
  /**
   * ✎ `POST /teacher/students` → 201 · T · 60 / 10 min · a repeat of the same input within 2 min returns the first
   * student. Errors: `400 invalidData` (incl. a password built from the name) · `409 exists` · `429 rateLimited`.
   */
  createStudent(input: StudentCreateInput): Promise<{ student: CreatedStudent }>;
  /** ✎ `DELETE /teacher/students/{studentId}` · D · also deletes his upcoming one-to-one lessons · Errors: `404 studentNotFound`. */
  deleteStudent(studentId: string): Promise<void>;
  /** ✎ `POST /teacher/students/{studentId}/password` · T · D · Errors: `400 invalidData` (also: built from the student's name / login) · `404 studentNotFound` · `429 rateLimited`. */
  resetStudentPassword(studentId: string, password: string): Promise<void>;
  /** ✎ `GET /teacher/students/{studentId}` · T · D · + `deletion` (D; null for T) · Errors: `404 studentNotFound`. */
  getStudentCard(studentId: string): Promise<StudentCardResponse>;
  /**
   * ✎ `POST /teacher/homeworks` → 201 · T · D · ≤ 100 numbers; the same student + deadline + set within 60 s answers
   * with the homework already issued. Errors: + `400 tooManyHomeworkNumbers` (`params.max = 100`); a deadline outside
   * 2000–2100 → `400 invalidData`; the rest unchanged.
   */
  issueHomework(input: IssueHomeworkRequest): Promise<IssueHomeworkResponse>;
  /** ✎ `GET /teacher/homeworks/{assignmentId}/pdf` · + `503 pdfBusy` (`retryAfterSeconds: 60`). */
  downloadHomeworkPdf(assignmentId: string, part: "tasks" | "answers"): Promise<DownloadedFile>;
  /** ✎ `GET /teacher/students/{studentId}/report.pdf?period=` · 40 / 5 min · errors unchanged. */
  downloadStudentReport(studentId: string, period: ReportPeriod): Promise<DownloadedFile>;
}
```

Used by this area, declared by siblings: `planner.saveLessonItems(lessonOrPlanId, participantId, main, extra?,
known?: string[])` and its 40 + 40 refusals (lessons); `content.getTopicConditions` → `503 serviceUnavailable`
instead of `{}` when the bank cannot be read (content, `d436654`); `503 pdfBusy` is shared with the student's PDF and
the handout.

### 3.3 Error codes

| Code | HTTP | Method | Dictionary leaf |
|---|---|---|---|
| ★ `tooManyHomeworkNumbers` (`params.max`) | 400 | `issueHomework` | `apiPlanner.homeworkIssue.tooManyNumbers` |
| ★ `pdfBusy` (`retryAfterSeconds: 60`) | 503 | `downloadHomeworkPdf` (T · D) | `apiCommon.pdfBusy` |

**[DECISION]** made here: the site answers the first one with its generic «invalid»; the app needs a code of its own.
The name differs from the planner's set limits on purpose (`apiPlanner.lessons.tooManyNumbers` is another leaf).
`pdfBusy` is only declared: the mock has no render queue and never answers it (a failure switch may).

Rate limits (`src/api/types/limits.ts` `RATE_LIMITS`): `create-student` 20 → **60** / 600 s; `api:pdf-export` 5 →
**40** / 300 s. **CORRECTION to `limits.ts`** (the site had these before the baseline): `api:homework-ai-edit` 10 →
**20** / 60 s, `api:student-portrait` 30 → **20** / 60 s. New constant `LIMITS.homeworkMaxNumbers: 100`.

### 3.4 Pure rules → `src/domain/` (1:1 ports)

| Site | Mobile | Exports |
|---|---|---|
| `lib/parent-call-state.ts` | `src/domain/parent-call-state.ts` (re-port) | ★ `PARENT_CALL_NOTIFICATION_TYPE`, ★ `compareParentCallUrgency(left: ParentCallReminder, right: ParentCallReminder): number`, ★ `pickParentCallPage<T extends { id: string; reminder: ParentCallReminder }>(students: readonly T[], take: number, linkedStudentId?: string \| null): T[]`, ★ `type ParentCallSummary = { total: number; overdue: number; hasNews: boolean }`, ★ `summarizeDueParentCalls(students: readonly { createdAt: Date; lastReachedAt: Date \| null }[], lastSummaryAt: Date \| null, now?: Date): ParentCallSummary`; ✗ `shouldCreateParentCallNotification`. **[MOBILE]** the moment a state begins («midnight of the anchor's day + 30 / 45 days») is a **Moscow** midnight (`moscow-time.ts`), not the device's |
| `lib/stable-list.ts` | `src/domain/stable-list.ts` (re-port) | ★ `keepSeenRows<T>(seenRows: readonly T[], freshRows: readonly T[], keyOf: (item: T) => string): T[]`; ✎ `keepFirstSeenGroup` (items in the order of first appearance); `rememberGroups`; ✗ `keepFirstSeenOrder`, `rememberOrder` |
| `lib/student-list.ts` | `src/domain/student-list.ts` | ★ `namesakeIds(students: readonly { id: string; name: string }[]): string[]`, ★ `studentSearchMatcher(query: string): (student: { name: string; login: string }) => boolean` (the developer's broadcast) |
| `lib/utils.ts` | `src/domain/text.ts` | ★ `normalizePersonName(value: string): string`, ★ `personNameKey(value: string): string` (both regexes compile with the bundled `hermesc`) |
| `lib/password-policy.ts` | `src/domain/password-policy.ts` (re-port) | ✎ `validatePasswordStrength(password: string, owner?: { name: string; login: string }): PasswordProblem \| null`, ★ `isPasswordFromName(password: string, owner: { name: string; login: string }): boolean` |
| `lib/student-overview.ts` | `src/domain/student-overview.ts` | ✎ `lessonAverage` over fully marked lessons; `homeworkHistory` = all homeworks |
| `lib/student-row-details.ts` | `src/domain/student-row-details.ts` | ✎ `studentRowDetails` joins facts with non-breaking inner spaces |
| `lib/teacher-attention.ts` | `src/domain/teacher-attention.ts` | ✎ `isLessonDoubtAwaitingTeacher(lesson: LessonReviewTiming, now: number, needsTeacher?: boolean): boolean` |
| `lib/homework-repeat.ts` | `src/domain/homework-repeat.ts` ★ | `HOMEWORK_REPEAT_WINDOW_MS = 60_000`, `isSameNumberSet(left: readonly string[], right: readonly string[]): boolean`; + `MAX_HOMEWORK_NUMBERS = 100` (from `lib/homework-issue.ts`) |
| `lib/repeat-guard.ts` | `src/domain/repeat-guard.ts` ★ | `createRecentMemory<Value>(windowMs: number, now?: () => number)`, `createRepeatGuard<Result>(windowMs: number, isDone: (result: Result) => boolean, now?: () => number): (key: string, run: () => Promise<Result>) => Promise<Result>` |
| `lib/latex-inline.ts` | `src/domain/latex-inline.ts` ★ | `type InlineLatexSegment = { type: "text" \| "math"; value: string }`, `splitInlineLatex(text: string): InlineLatexSegment[]`, `shortenRecognizedAnswer(answer: string): string` — replaces the two copies in `screens/teacher/card/review-logic.ts` and `screens/student/work/logic.ts` |
| `lib/notification-text.ts` | `src/domain/notification-text.ts` | ✎ `parent_call_due` with a numeric `count` renders the summary (`plural(locale, count, t.parentCall.summaryTitleForms)`); the shell file owns the other cases (`whiteboard-pdf`, `lesson-cancelled` assigned) |

From siblings: `needsTeacherVerdict`, `UNMARKED_SUBMISSION_MS`, `CHECK_SKIPPED`, `isCheckSkipped`
(`src/domain/lesson-live.ts`, lessons); `planItemsRoom`, `MAX_PLAN_ITEMS` (lessons); `isStorableDate`,
`storableText` (`lib/request-body.ts`, shell — the mock's one input layer). `lib/student-report.ts` is not ported.

`src/domain/account-validation.ts` follows: `validateNewAccountInput` normalises with `normalizePersonName` and
checks the password with `{ name, login }`; `normalizeUserName` with `normalizePersonName` (its «name of a member of
staff» rule is the shell file's).

### 3.5 Mock rules

`src/mock/members/calls.ts`

1. `getParentCallsOverview`: `show` through `parseStudentListParams`; scope = `q ? "all" : scope ?? (studentId ? "all"
   : favorites while there are any)`; reminders of **all** matching students → `counts` → `pickParentCallPage(…, show,
   studentId)` → the row (with the history and `studentLogin`) only for the page; `nextShow =
   nextStudentListShow(show, total)`. An unknown `studentId` changes nothing.
2. `recordParentCall` answers `{ call, student: overviewOf(student) }`.

`src/mock/rules/notifications.ts`

3. `PARENT_CALLS_SUMMARY_HREF = "/developer/calls?scope=all"`. `ensureParentCallReminders(developerId)` (same throttle):
   anchors of all students → `summarizeDueParentCalls(anchors, createdAt of the newest `parent_call_due` with that
   href, now)`; `hasNews` → every unread `parent_call_due` of the developer goes read, then one is created with
   `{ count, overdue }`; else `refreshUnreadSummaries(summary, developerId)` — the unread summary gets the new params
   and title / body snapshot, or goes read when `total === 0`.
4. `markParentCallRemindersRead(studentId)`: the two per-student hrefs as now, then `refreshUnreadSummaries` for every
   recipient. The comment of a call never gets into a notification — unchanged.

`src/mock/members/teacher-students.ts`

5. `overviewInputOf`: `homeworkHistory` without `.slice(0, 8)` (newest first). The scripted portrait reads the same
   overview, so its overdue sentence becomes right by itself.
6. `getTeacherHome`: `lessonReviewOf` runs over the participants of all LESSON lessons the teacher leads or co-leads
   (`startsAt ≥ now − UNMARKED_SUBMISSION_MS`); the latest submission of an item without a result counts when
   `needsTeacherVerdict` (any student), or `UNCERTAIN` of a **focus** student within the old window; then
   `isLessonDoubtAwaitingTeacher(lesson, now, needsTeacher)`. Students outside the focus enter the queue with
   `homeworks: []`, `redCount: 0`.
7. `createStudent`: `createRepeatGuard(2 * 60_000, …, () => ctx.now())` keyed by `[teacher id, name, login, password]`
   as typed (before normalisation; `loginAuto` is not in the key), around the whole operation — a repeat does not
   consume a rate-limit slot, writes no journal row and emits nothing.
8. `resetStudentPassword`: the strength without the owner → rate limit → the student → the strength with `{ name,
   login }` → write.
9. `issueHomework`: `isStorableDate` with the date checks; `ctx.homework.issue`: > 100 unique ids →
   `tooManyHomeworkNumbers` right after the shape check; inside the transaction `findRepeatedHomework` (same student,
   equal `deadlineAt`, `createdAt ≥ now − 60 s`, `isSameNumberSet`) → its id, `repeated: true`, the draft participant
   is stamped as usual; on `repeated` no notification, no event, no journal row. `IssueHomeworkFailureCode` +
   `"tooManyHomeworkNumbers"`.
10. `getStudentCard`: `deletion` for a DEVELOPER: `homeworks` = his assignments, `photos` = `files.by("uploadedById")`,
    `upcomingLessons` / `heldLessons` by the two predicates of §2.11.
11. `deleteStudent` (new helper `src/mock/rules/student-delete.ts`, both predicates and the facts live there): collect
    the upcoming one-to-one lessons with their leaders → append the attendance of held lessons to `goneAttendance` →
    `ctx.cascade.deleteStudent` → `ctx.cascade.deleteLesson` for each → files. After the transaction: the journal row
    (§2.11.4), `ctx.board.forget(lessonId, "cancelled")`, the call of the lesson closes (video-calls file), one
    `lesson-activity` per leader and `schedule-changed`, then `students-changed`.
12. `deleteTeacher`, `getProgressHistory`, the AI edit and the portrait keep their rules. The teacher's personal share of
    the AI budget and queue (`teacherPlanDailyLimit`: half of the school's limit, at least 60; 90 of 150 queue places;
    developers have none) applies to `requestHomeworkAiEdit` too, **not** to portraits — the rule is declared in
    `95-sync-lessons.md`, this member only passes the teacher to `reserveAiSlot`.

`src/mock/fixtures/builder.ts`: `goneAttendance: []` on every lesson.

### 3.6 Fixtures (`FIXTURES_REVISION` 7 → 8, once for the whole sync)

- **F1. A full namesake.** A student «Егор Лебедев» No 2 (`usr_egor2`, login `lebedev.egor2@example.com`), created 12
  days ago by Анна, starred by nobody, no profile, homework, lessons or calls. «Все ученики», search «лебедев», «Звонки»
  → «Все» and the lesson chooser show both logins. (Nobody's favorite on purpose: the favorites counts do not move.)
- **F2. Reminders.** The three seeded per-student `parent_call_due` rows stay (they are the site's old rows): the
  developer's first bell read turns the two unread ones read and creates the summary `{ count: 4, overdue: 1 }`
  (Артём, Мария, Софья due, Кирилл overdue).
- **F3. A submission without an AI check** of a student outside Анна's focus: Саша Ким, an item of `les_held_coled`
  without a result (`CHECK_SKIPPED`). The student file's F2 (Полина, `les_live`) is inside the focus and does not show
  this rule. One author merges the lesson rows of all files.
- **F4. Formulas in AI texts.** The row is `95-sync-student.md` F4 (`hw_ilya_overdue`, number `118`: a formula in the
  answer and in the comment). This area adds to another verdict of a checked homework an answer of ≥ 5 `;`-parts (> 80
  characters) with a formula among them — the shortened form in the review sheet.
- **F5. More than eight homeworks** — already so (Илья has 10). Deletion facts of Илья at T0: 10 homeworks, 27 files, 5
  upcoming one-to-one lessons, 3 held ones.
- `coverage.ts`: ★ `students.namesakes`, ★ `lessons.submissionWithoutCheck.outsideFocus`, ★ `homeworks.aiTextFormulas`;
  counts of students in existing keys and tests go up by one.
- More than 30 students are not seeded (**[DECISION]** made here: a demo of 15 students reads better): portions are
  covered by tests that insert rows.

### 3.7 Screens and navigation

No ScreenId is added or removed.

| ScreenId | Roles | Route | Change |
|---|---|---|---|
| `calls.list` | T · D | `/teacher/calls`, `/developer/calls` | ✎ params `{ studentId?: string; scope?: StudentListScope }` (`?scope=all` of the summary; other values are ignored). Portions, seen rows, namesakes, D's tablet panel (§2.1) |
| `teacher.students` | T | `/teacher/students` | namesake captions; create / reset forms |
| `teacher.student.about` · `.review` · `.assign` · `.lessons` | T · D | unchanged | §2.6 – §2.9 |
| `teacher.home` | T | `/teacher` | data only (§2.5) |

- `src/navigation/targets.ts` `staffTarget`: `/developer/calls?scope=all` → `{ screen: "calls.list", scope: "all" }`
  (today a calls link without `studentId` gives **null** — the summary would not open anything). The screen applies
  `scope`, then drops it from the address (as it does with `studentId`), so a second tap on the notification works.
- `CallsListScreen`: query `{ q, scope, activity, hw, show, studentId }`; the reset key of the seen rows is `visit ·
  scope · q · activity · hw` — **not** `show` and not `studentId`. After a save: `put(response.student)`, then the reload
  the form waits for (unchanged, ≤ 10 s).
- Shared hook **[MOBILE]** `src/components/stable-list/use-seen-rows.ts` instead of `use-stable-order.ts`'s
  `useStableOrder`:

  ```ts
  export function useSeenRows<T>(freshRows: readonly T[], keyOf: (item: T) => string, resetKey: string): {
    rows: T[];
    /** The row a write returned: it replaces the shown one in place. */
    put: (row: T) => void;
    /** The item no longer exists: it leaves the list until `resetKey` changes. */
    drop: (key: string) => void;
  };
  ```

- Shared component **[MOBILE]** `MathInlineText` in `@/components/math` (the site's `LatexInlineText` /
  `RecognizedAnswer`), declared in `95-sync-student.md` §2.8 item 3 — the same component, not a second one. Here: the
  answer and the comment in the number sheet of the review; the screen reader gets the source. The tap that unfolds a
  long answer stays.
- `ActionSheet` (`@/components/action-sheet`): a hairline above the first `danger` row (the site's
  `ActionMenuSeparator`). `IconButton`: `loading` (a spinner in place of the glyph, disabled) for a busy «⋯».
- «⋯» of a student, a lesson and a summary: a11y `dict.common.moreActionsFor`; `m.teacher.students.actionsFor` goes.
- The homework head: one row `HomeworkStats` with the progress bar right under it / then «Изменить с ИИ» … «⋯»
  (`marginLeft: 'auto'`), both 44 high; without the AI button «⋯» joins the row of the status boxes, at its right edge.
- «Ученики» on a tablet is laid out as its twin page «Звонки»: the toolbar and the states of the list (loading, empty,
  failed) inside the left panel, 3 : 2; the summary's «Открыть» and «⋯» (the login, a password reset) in the footer of the
  right one. While the list loads the right panel is a skeleton, and a search that finds nobody leaves the student who was
  there: neither the header nor the field moves.
- «Занятия» tab: phone — compose card, current lessons, `DisclosureRow` with `pastLessons`, then the past cards; the
  list stays one FlashList (rows `lesson` / `pastToggle`). Tablet — the same inside the left panel; the right one shows
  the picked lesson, else the first current one. **[DECISION]** made here: with no current lessons a tablet opens the
  past block by itself (its second panel must not be empty, design §1.7); a phone keeps it closed.
- `DeleteStudentDialog`: `studentsManager.deleteTitle`; the sentence with the name and the login in bold; the non-zero
  facts as short lines under it. The facts are those of `getStudentCard`; opening the dialog re-reads the card.
- PDF viewer titles: `use-homework-pdf.ts` composes «{label} · {part}»; the dictionary now says «Задания (PDF)» — use
  `m.teacher.review.{tasks, answers}` «Задания» / «Ответы» there.

Mobile strings (`src/i18n/mobile`): `teacher` — ★ `review.tasks`, `review.answers`; ✗ `students.actionsFor`,
`assign.conditionsFailed`; `calls` — ★ `history.empty` («Звонков пока нет»); ✗ `journal.*`.

### 3.8 Dictionary paths the screens use

`students.scope.{shownOf, showMore, refineSearch}`, `students.lessons.{pastLessons, empty, emptyOwn, composeHint,
downloadPdf}`, `students.review.{pdfTasks, pdfAnswers, moreActions, cancelLabel, cancelOnlyIssuer, recognized}`,
`students.about.current.lessonPartlyMarked`, `students.studentsManager.{deleteTitle, deleteBefore, deleteLogin,
deleteAfter, deleteHomeworks, deletePhotos, deleteUpcoming, deleteHeld}`, `students.assign.clearSelection`,
`topics.widgets.conditionsFailed`, `common.moreActionsFor`, `planner.lessonManualAdd.{mainRoomLeft, extraRoomLeft}`,
`planner.lessonCompose.limitReached`, `apiPlanner.homeworkIssue.tooManyNumbers`, `apiCommon.pdfBusy`,
`notifications.parentCall.{summaryTitleForms, summaryDue, summaryOverdue}`, `audit.*["student.deleted_with_lessons"]`.

`students.review.{pdfTasks, pdfAnswers}` changed their text («Задания» → «Задания (PDF)»).

---

## 4. Not ported

- **Server work**: request bodies in one place (`lib/request-body.ts` size and part limits), caches per student
  (`1e0f2e2`, `7a9b393`), row locks and write-conflict retries (`41ad67e`, `87d0a99`), counting queries (`3f6489c`), the
  PDF queue and the Chromium sandbox, checking the role before the report queue slot (`c8d74f6`).
- **Browser plumbing**: `AppLink` instead of preloading, `navigateInPlace` / `ShowMoreLink`, `useBackgroundRefresh`,
  `apiFetch` time limits, «Сайт обновился», the anchor scroll of a full page load, focus traps, `formatDateText` for
  Safari — the app has its own navigation, query layer and date tables.
- **The page «Файл не скачался»** (`lib/document-refusal.ts`): a browser tab; the app shows the error next to the action.
- **The report's sheet** (`lib/student-report.ts`, `lib/weekly-report-pdf.tsx`): built by the server, never drawn by the
  app; the mock opens a sample PDF. Port nothing, keep the rule in §2.12 for the real backend.
- **Nightly deletion of read notifications older than 60 days** (`03d1dcb`): parent-call reminders are exempt; the mock
  has no nightly job.
- **Forgetting failed logins after a password reset** (`forgetLoginAttempts`, `95d8a4b`) — the shell file (sign-in limits);
  **removing the student from a running call after a reset** (`removeUserFromCalls`) — the video-calls file.
- **The flame icon of the pulse** (`0c077a6`): the app's pulse row shows the streak in the spoken name only.
- **Layout of the site's rows** (column widths, 320 px fixes, the account row's meta spans): the app has its own layout.
- **Topic progress and teacher hours** (`92828b9`, `1442c35`): the developer's statistics; this area only keeps
  `goneAttendance` for them.

---

## 5. Checklist of mobile files

Shared layer
- [ ] `src/lib/i18n/**` — `npm run sync:i18n -- /home/user/web_shetya`
- [ ] `src/api/types/{calls,teacher-students,entities,limits,shared}.ts` — §3.1, §3.3 (`tooManyHomeworkNumbers`, `pdfBusy`)
- [ ] `src/api/client.ts` — docs of the methods of §3.2
- [ ] `src/domain/{parent-call-state,stable-list,student-list,text,password-policy,account-validation,student-overview,student-row-details,teacher-attention,notification-text}.ts`; ★ `homework-repeat.ts`, `repeat-guard.ts`, `latex-inline.ts`; `src/domain/index.ts`
- [ ] `src/components/stable-list/**` (`useSeenRows`), `src/components/math/**` (`MathInlineText`, with the student area), `src/components/action-sheet/**` (hairline), `src/ui/icon-button.tsx` (`loading`)
- [ ] `src/navigation/{routes,targets}.ts`, `src/app/(teacher)/teacher/(tabs)/(students)/calls.tsx`, `src/app/(developer)/developer/(tabs)/(accounts)/calls.tsx` — `scope`
- [ ] `src/mock/rules/{notifications,homework-issue}.ts`, ★ `src/mock/rules/student-delete.ts`, `src/mock/store/cascade.ts` (doc), `src/mock/fixtures/{people,builder,homeworks,coverage,personas,ids,index}.ts`

Mock members
- [ ] `src/mock/members/calls.ts` — §3.5.1–2
- [ ] `src/mock/members/teacher-students.ts` — §3.5.5–12

Screens — `src/screens/calls`
- [ ] `CallsListScreen.tsx` — portions, `useSeenRows`, `scope` param, footer, D's panel
- [ ] `list/call-row.tsx`, `logic.ts` — the namesake caption (`callRowCaption` + login), ✗ `buildCallJournal`, `JournalEntry`
- [ ] `panels/record-call-panel.tsx`, `sheets/{record-call-sheet,history-sheet,use-record-call}.tsx?` — the login line; ✗ `panels/call-journal-panel.tsx`, ★ `panels/call-history-panel.tsx`

Screens — `src/screens/teacher`
- [ ] `TeacherStudentsScreen.tsx`, `students/student-row.tsx`, `students/student-summary.tsx` — namesakes, the uncut line, `moreActionsFor`
- [ ] `students/{account-form.ts,password-feedback.tsx,create-student-sheet.tsx,password-reset-sheet.tsx}` — the password's owner (also used by `src/screens/developer/accounts/create-account-fields.tsx`)
- [ ] `students/delete-student-dialog.tsx`, `TeacherStudentScreen.tsx` — login and facts
- [ ] `card/homework-head.tsx`, `card/use-homework-pdf.ts` — «⋯»
- [ ] `card/review-tab.tsx`, `card/review-logic.ts` (`buildReviewRows` from the groups; ✗ `shortenRecognizedAnswer`), `card/review-number-card.tsx` — places, formulas
- [ ] `card/lessons-tab.tsx`, `card/lesson-detail.tsx`, `card/lessons-logic.ts`, `card/lesson-add-sheet.tsx`, `card/use-student-lessons.ts`, `card/lesson-compose-card.tsx` (comment) — past block, empty text, «⋯», `known`, the 40 + 40 room
- [ ] `card/assign-tab.tsx` — «Снять выбор» always there, the site's notice text
- [ ] `card/about-logic.ts` (`overviewLessonResult`), `card/about-profile-editor.tsx` — §2.6
- [ ] `src/i18n/mobile/{teacher,calls}.ts`

Docs: `docs/design/glass-over-paper.md` — §1a: the login of a full namesake is a caption; an empty section says why with
hints off; §7: the «⋯» rule (rare actions, right edge, separator before a deletion).

---

## 6. Tests to write

Ports of site tests (`/home/user/web_shetya/tests/…` → `tests/domain-*.test.ts`):

- `parent-call-state.test.ts` → `domain-parent-call-state.test.ts`: replace «уведомления: одно на «пора»…» with the four
  new cases (the summary counts, news only after the previous one, the most urgent of the selection, the linked
  student exactly once); + one **[MOBILE]** case: the state begins at Moscow midnight in another device zone.
- `stable-list.test.ts` → `domain-stable-list.test.ts`: `keepSeenRows` (2), `keepFirstSeenGroup` keeps the place of a
  finished homework; drop the `keepFirstSeenOrder` / `rememberOrder` cases.
- `student-list.test.ts` → `domain-student-list.test.ts`: `namesakeIds`, `studentSearchMatcher`.
- `utils.test.ts` → `domain-utils.test.ts`: `normalizePersonName`, `personNameKey`.
- `password-policy.test.ts` → `domain-password-policy.test.ts`: words with digits, passwords from a name.
- `student-overview.test.ts` → `domain-student-overview.test.ts`: the average over fully marked lessons, 17 homeworks.
- `student-row-details.test.ts` → `domain-student-row-details.test.ts`: non-breaking spaces inside a fact.
- `teacher-attention.test.ts` → `domain-teacher-attention.test.ts`: `needsTeacher` always waits.
- `latex-inline.test.ts` → ★ `domain-latex-inline.test.ts`; `homework-repeat.test.ts` → ★
  `domain-homework-repeat.test.ts`; `repeat-guard.test.ts` → ★ `domain-repeat-guard.test.ts`.
- `record-text.test.ts` → `domain-record-text.test.ts`: the summary in ru / en with 1, 22, 27 students; the old
  per-student params still render.

Mock and screen logic:

- `mock-calls.test.ts`: with 35 inserted students — 30 rows, `nextShow` 60, `counts` over all; the linked student is the
  31st row, once; a REACHED call answers the fresh row; `scope` / filters unchanged.
- `mock-shell.test.ts` (rewrite «creates parent-call reminders lazily…» and the unread count): one unread summary
  `{ count: 4, overdue: 1 }`, the old ones read; no duplicate after 2 minutes; 15 days later a new one; a REACHED call
  lowers the number; the last one goes read; no teacher gets it.
- `mock-teacher-students*.test.ts`: Илья — `discipline.homework.total` 10; attention shows Саша outside the focus (F3)
  and drops her after 14 days; the 21st … 60th student is created, the 61st refused; the same create twice returns one
  student and one journal row; `Smirnova-472` refused at create and at reset; 101 numbers → `tooManyHomeworkNumbers`
  with `max`; the same issue twice within a minute — one homework, one notification, a third after 61 s — a new one; a
  deadline in 2101 → `invalidData`; the 6th report in 5 minutes is allowed, the 41st refused.
- ★ `mock-student-delete.test.ts`: the facts of the card (D) and `null` (T); deleting Илья removes his 5 upcoming
  one-to-one lessons, keeps the open one and the 3 held ones with their marks in `goneAttendance`; the journal key and
  meta; the leaders' events; nothing left of the student.
- `calls-logic.test.ts`: the namesake caption; drop the journal cases. `teacher-card.test.ts`: `buildReviewRows` keeps
  the place of a homework finished on the screen; past / current rows of the lessons tab, a lesson that ends stays.
  `overviewLessonResult` with some numbers unmarked (the existing case is there too). `teacher-students.test.ts`: the
  feedback with an owner.
- `nav-targets.test.ts`: `/developer/calls?scope=all` → `calls.list { scope: "all" }` for staff, null for a student.
  `shell-routes.test.ts`: the param round trip. `mock-fixtures.test.ts`: the new coverage keys.

---

## 7. Added by the completeness pass

1. **«Требует внимания» of a teacher without a focus set** [CODE `7c3230e`, `lib/teacher-attention-data.ts`
   `getTeacherAttention`]. The site hides the queue only when the teacher has no focus students **and** nobody outside
   it waits (`students.length === 0 && otherIds.length === 0`). A teacher with no favorites and no lessons in the
   coming week, whose student handed in a solution nobody checked, therefore gets the queue with that one row. The
   app's `attention` is always a list, so the shape does not change; the rule of §3.5 item 6 must run **before** any
   early return on an empty focus set, and the pulse stays empty next to it. Test: a teacher without favorites, one
   unchecked submission of ten days ago → one row; fifteen days ago → none.
2. **Nothing else** of this area was found uncovered. Re-checked and already so: the cancel dialog of a homework keeps
   the reason of a failed call (`4af9762`); a refused result goes back only while it is still the shown one
   (`cb843fd`).
