# 93 — Sync with the site: teacher — students, «Об ученике», homework review, parent calls (site changes 2026-12-08 … 2026-12-21)

> CORRECTION (94 R1): `TeacherStudentLesson` and the overview lessons keep `title` only (display title rendered by the mock); no `autoTitle`, `subject` or `titleSource` on the wire, no `lessonDisplayTitle` in screens.
>
> CORRECTION (94 R13): `AssignBoardTopic` numbers are `Omit<ComposeBoardTopic["numbers"][number], "lessonMark">` (`inHomeworkUntil` comes from the compose number).
>
> CORRECTION (94 R14, R17): counters are rendered automatically by `TextField` / `TextArea`; audit merges use the shared `ctx.audit.write({ …, merge })`.

Addendum to `00`–`09`, `90-addendum-1` … `90-addendum-6`, `91-sync-teacher-students.md` and
`92-sync-contract.md`. It maps what changed on the site for the teacher's students area — the students list,
the student card (`«Об ученике» · «Проверка ДЗ» · «Выдать ДЗ» · «Занятия»`), the teacher home pulse, progress
history and «Звонки родителям» — after the 92 sync, and tells the implementers what to remove, change and
add. It does **not** edit the existing files; a line starting with **CORRECTION to `<file>` §x** replaces a
statement of that file (92 included). Layout stays ruled by `docs/design/glass-over-paper.md`; this file
rules behaviour, data, texts, limits and error codes.

Markers: **[CODE]** — read from the site code (paths relative to the site repo root, commit sha in
brackets); **[DECISION]** — a choice made here (or by the owner, said so with the date); **[MOBILE]** —
exists only in the app / mock layer.

**Baseline.** The site at `dbab757` (2026-12-08, the 92 sync) → `af41b25` (2026-12-21). Commits that touch
this area: `29ce96d` «Решения владельца 09.12, часть 3: учитель, тексты, API», `1472c68` «…часть 4: мелкие
пожелания», `0c9b4e0`, `0b48232`, `91b9ce3`, `b596212` (calls), `cca1640` «избранные у разработчика»,
`4773e28` (calls list), `8a6e596` / `87caef3` / `fd5d1e9` («Об ученике», QA cycles), `0d0fa46` (password of a
new student), `2b73931` / `d126460` (QA night 10.12: titles in the viewer's language, homework due dates),
`b200172` (portrait rules date), `be4613c` (old statistics removed), `89e6e26` (journal writes),
`9afdf7e` / `c5994a8` / `0d21fe4` (17.12: the number-picker grid on the student's «Занятия» tab).

Owner decisions that apply throughout (site `CLAUDE.md`, 09.12 / 10.12 / 17.12.2026): mock data stays;
dates are **shown and entered** in the device time zone, rules stay Moscow; **favorites also belong to the
developer** and the developer opens a student card «as a teacher» (09.12); the issuer of a homework is
shown on its card (09.12); search is transliterated (09.12); lists never jump under the teacher's finger
(«Учителю: списки не уезжают», 09.12); a character counter appears when less than 20 % of a limit is left
(09.12); statuses are words, not «зелёный/жёлтый/красный» (09.12); the number picker is one grid
everywhere (17.12). **There are no groups.**

---

## 1. Removed

| # | What is gone on the site | Evidence [CODE] | Mobile consequence |
|---|---|---|---|
| R1 | «A DEVELOPER is bounced from the student card» | `app/(dashboard)/teacher/students/[studentId]/layout.tsx` and every page under it: `requireUser([TEACHER, DEVELOPER])` (`cca1640`, `29ce96d`); `next.config.ts` rewrite `/developer/:path*` → `/teacher/:path*` | **CORRECTION to `92-sync-contract.md` R10:** `teacher.student.*` are **STAFF** (T · D). §2.1, §3.6 |
| R2 | «A DEVELOPER has no favorites» (`setStudentFavorite` T only, calls `scope` ignored for D, `scopeCounts.favorites = 0`) | `lib/teacher-students.ts` `viewerHasFavorites` (T · D); `app/api/teacher/students/[studentId]/favorite/route.ts` (`cca1640`) | **CORRECTION to `92-sync-contract.md` R6:** `setStudentFavorite` and `setNumberStatus` are no longer in the list of TEACHER-only methods; **R18:** a DEVELOPER's calls honour `scope`. §2.2 |
| R3 | `dict.planner.calls.daysAgo` («{n} дн. назад») | `lib/i18n/dictionaries/planner.ts` (`b596212`) | replaced by `calls.yesterday` + `calls.daysAgoForms` (plural). `src/screens/calls/logic.ts` `agoLabel` breaks after `npm run sync:i18n` |
| R4 | `dict.students.about.level.lessonValue` | `lib/i18n/dictionaries/students.ts` (`29ce96d`) | replaced by `lessonValueForms` (plural by the average). `src/screens/teacher/card/about-facts.tsx` breaks |
| R5 | `dict.students.row.lastActive` as a string | same file (`1472c68`) | now `{ male, female, unknown }` (§2.3). `src/domain/student-row-details.ts` breaks |
| R6 | `dict.students.timelineFilter`, `students.timelineChart`, `students.timeline`; the chart / filter / teacher-timeline builders of `lib/progress-timeline.ts` | `be4613c` (old statistics replaced) | owned by the developer/stats sync (`93-sync-developer.md`); this area keeps only `statusMarkedAt` (§3.3). `src/screens/stats/**` and the builders in `src/domain/progress-timeline.ts` break / die there, not here |
| R7 | `dict.apiPlanner.lessons.autoTitle`, `apiPlanner.lessons.subjects` | moved to `dict.lessonTitle.{autoTitle, subjects}` (`2b73931`) | owned by `93-sync-lessons.md`; the overview and the «Занятия» tab of the card use `lessonDisplayTitle` (§2.7, §2.13) |
| R8 | The disabled «История (—)» button of a student without calls | `components/teacher-parent-calls-list.tsx` (`91b9ce3`) | the history action is **absent** when `totalCalls === 0` (§2.12) |
| R9 | «— {teacherName}» shown to a DEVELOPER only | same component (`29ce96d`) | the author is shown to every reader (§2.12) |
| R10 | «Уже в ДЗ с дедлайном» from the number's mirrored `deadlineAt` | `app/(dashboard)/teacher/students/[studentId]/assign/page.tsx` + `lib/lesson-board-notes.ts` `activeHomeworkUntil` (`2b73931`) | the assign board sends `inHomeworkUntil` instead of `deadlineAt` (§2.9) |
| R11 | «Изменения до включения истории не записывались» under every progress history | `components/progress-status-history.tsx`, `lib/progress-history.ts` `historyMayMissEarlier` (`29ce96d`) | the line only when `notRecordedBefore` (§2.10) |
| R12 | A homework jumping to «Выполнено» right after its last number is marked; a calls row jumping to a new place right after a call is saved | `lib/stable-list.ts` (`29ce96d`) | §2.8, §2.12 |
| R13 | Placeholders «Мария» / «Смирнова», the button text «Другой» | `students.createForm.*` (`0d0fa46`, `29ce96d`) | text only (dictionary) |
| R14 | A manually issued homework with a deadline in the past | `app/api/teacher/homeworks/route.ts` POST (`87caef3`) | `400 deadlinePassed` (§3.3) |

---

## 2. Changed

### 2.1 Access — the developer on the student card

[CODE] `requireUser([TEACHER, DEVELOPER])` on `layout.tsx`, `page.tsx` («Об ученике»), `review`, `assign`,
`lessons`, `lessons/new`; back link of a DEVELOPER → `/developer/accounts`; the developer reaches the card
from his accounts row (`components/account-students-manager.tsx`: the whole row is a link to
`/developer/students/{id}`, the star lies on the row) and from the «ученики в риске / новички» rows of the new
statistics (`app/(dashboard)/teacher/panel/statistics/page.tsx` → `/developer/students/{id}`). He may cancel
**any** homework (`review/page.tsx`: `canCancel = D || issuedById === null || issuedById === user.id`).

Access matrix after the sync (relative to `src/api/client.ts` today):

| Member.method | Mobile today | After |
|---|---|---|
| `teacherStudents.getStudentCard` | T | **T · D** |
| `teacherStudents.getStudentOverview` | T | **T · D** |
| `teacherStudents.getStudentHomeworks` | T | **T · D** (D: `canCancel` always true) |
| `teacherStudents.getAssignBoard` | T | **T · D** |
| `teacherStudents.listStudentLessons` | T (led / co-led lessons) | **T · D** (T: led / co-led; D: every LESSON of the student — `ownResourceWhere`: D = `{}`) |
| `teacherStudents.setNumberStatus` | T (D → 403) | **T · D** (`app/api/teacher/number-status/route.ts`) |
| `teacherStudents.setStudentFavorite` | T (D → 403) | **T · D** (`viewerHasFavorites`) |
| `calls.getParentCallsOverview` | T scope · D all | **T · D scope** (§2.12); `canRecord` stays T only |
| `teacherStudents.getStudentPortrait` / `requestStudentPortrait` / `setStudentAiProfile` / `issueHomework` / `cancelHomework` / `requestHomeworkAiEdit` / `getHomeworkAiEdit` / `downloadHomeworkPdf` / `getProgressHistory` / `downloadStudentReport` | T · D | unchanged |
| `teacherStudents.getTeacherHome` / `listStudents` / `createStudent` | T | unchanged (the developer's list is `accounts.listAccounts`, his create is `accounts.createAccount` — developer area) |
| `calls.recordParentCall` | T | unchanged (+ `calledAt`, §2.12) |

API denials keep the 90-addendum-1 contract (the site adopted it, `lib/api-auth.ts` `apiAuthFailure`,
owner 09.12 №32): no session → `401 sessionExpired`; wrong role → `403 unauthorized` /
`developerRightsRequired`. Nothing to change in `src/api/errors.ts`.

### 2.2 Favorites for the developer

[CODE] `lib/teacher-students.ts` (`cca1640`): `viewerHasFavorites(role)` = T | D;
`getStudentScopeCounts` counts favorites for both; `resolveStudentListSelection` resolves the scope for
both (default favorites while he has any); `defaultStudentsWhere` (home, realtime) stays «all students» for
D. `actions/account.ts`: a student created by the developer becomes his favorite.

In this area: `setStudentFavorite` accepts a DEVELOPER; the calls overview gives him the «★ Избранные и
занятия на неделе» scope (`withUpcomingLessons` → `teacherFocusStudentsWhere(devId)`: his favorites ∪
students of LESSON lessons he leads or co-leads now … +7 days) with real `scopeCounts.favorites`; the
student card's header star (if the card shows one — it does not today) works for him too. The accounts tab
scope, the star on accounts rows and the favorite-on-create are `93-sync-developer.md`; the lesson target
chooser opening on his favorites is `93-sync-lessons.md`.

### 2.3 The details line of a student row

[CODE] `lib/student-row-details.ts` (`1472c68`, `2b73931`, `d126460`), used by the teacher's «Ученики», the
developer's «Аккаунты» and the home pulse. The line is now up to four parts, in this order, joined with
« · »:

1. the nearest **lesson** within 14 days (`NEXT_LESSON_WINDOW_MS`): LESSON kind, `finishedAt === null`,
   `startsAt ∈ (now, now + 14 d]` — «занятие сегодня в 17:00» / «занятие завтра в 17:00» /
   «занятие 12 дек. в 17:00» (`row.lessonToday` / `lessonTomorrow` / `lessonOn`, device zone);
2. the nearest **open homework** deadline ≥ now — «ДЗ до 12 дек.» (`row.homeworkInWork`). A homework is
   done when ALL its numbers are GREEN or YELLOW; a done homework gives no date; a homework with no numbers
   is never done (`nearestOpenHomeworkDue`);
3. «не решено: {n}» when the student has RED numbers now (`row.notSolved`);
4. the last activity, **gendered by the name** (`guessNameGender`): «занимался вчера» / «занималась вчера»
   / «активность: вчера» when the gender is not guessed (`row.lastActive.{male, female, unknown}`; en:
   always «active {when}»).

**[DECISION]** (glass-over-paper §1a: «never two facts joined by «·»»): on a **phone** the row caption
shows **only the first present part** (lesson → homework → not solved → activity); the full line is the
row's `accessibilityLabel` and the details line of the tablet summary panel (`student-summary.tsx`). The
same applies to the developer's accounts rows (developer area). If the owner wants the site's full line,
swap `studentRowDetailParts(...)[0]` for `studentRowDetails(...)` — one call per row file.

### 2.4 The «ДЗ в работе» filter

[CODE] `studentFiltersWhere(filters, now, openHomeworkStudentIds)` (`d126460`): `hw=has` = students with an
**open** homework (§2.3 rule 2) whose deadline is still ahead; `hw=none` = the rest. Was: any homework with
`deadlineAt >= now`. Applies to `listStudents`, the calls overview and `accounts.listAccounts`.

### 2.5 Search — transliteration

[CODE] `lib/translit.ts` + `lib/student-list.ts` `studentSearchVariants` (owner 09.12): each word also
matches its Latin→Cyrillic variants («smirnov» finds «Смирнова», at most 8 variants: е/э at the start, ы/ий,
the soft sign) and its Cyrillic→Latin form («петров» finds the login `petrov.ivan`). Only whole-alphabet
words of ≥ 2 letters are transliterated. `toolbar.searchPlaceholder` is now «Имя или логин».

### 2.6 Teacher home pulse

[CODE] `lib/teacher-students-pulse.ts` (`1472c68`): a pulse row of a student **without any marks**
(`daysAgo === null`) also carries `nextLessonAt` (§2.3 rule 1) and `homeworkDueAt` (§2.3 rule 2) and shows
the first present instead of «нет активности» (screen reader: «нет активности, занятие завтра в 17:00»).
`lessonAt` (a lesson later today) still wins. The footer link reads `pulse.allCount` «Все на главной ({n})»
only when `total > rows.length`, else `pulse.all` («Ученики и прогресс»).

### 2.7 «Об ученике»

[CODE] `app/(dashboard)/teacher/students/[studentId]/page.tsx`, `lib/student-overview.ts`,
`lib/student-portrait.ts`, `lib/platform-data.ts` `getLessonPlanContext` (`8a6e596`, `fd5d1e9`, `87caef3`,
`2b73931`, `d126460`, `b200172`, `29ce96d`, `cca1640`).

1. **`hasWorkFacts`** (new in `StudentOverview`): `marked > 0 || markedLessons > 0 || attendance.total > 0
   || (any homework not untouched, or untouched but overdue)`. `isEmpty` stays (no marks, no lessons in the
   history, no homework).
2. **The portrait card** is shown iff `hasWorkFacts && (aiAvailable || portrait)`. Else, when `!isEmpty &&
   aiAvailable` — the waiting state (`about.portrait.waiting`, a sentence). Else nothing.
3. **Portrait rules**: `PORTRAIT_RULES_SINCE = 2026-12-10T01:16:00Z` (was 01.12 11:48Z) — older portraits are
   hidden and rewritten; `portraitNeedsRefresh` and the job skip a student **without work facts** (was:
   `isEmpty`); the model gets `studentGender` (`guessNameGender`, the name itself is not sent) and the
   prompt's gender rules (copy `PORTRAIT_SYSTEM_PROMPT` verbatim from the site).
4. **Empty student** (`isEmpty`): `about.emptyTitle` + two buttons — `about.emptyAssign` «Выдать ДЗ» (icon
   `send` → the «Выдать ДЗ» tab) and `about.emptyCompose` «Составить занятие» (icon `plus` →
   `/lessons/new?studentId=`).
5. **Lesson history** («Занятия» facts and the model's history): dated **by the schedule** —
   `lessonHistoryDate(lesson, now, hasActivity)`: a lesson that has not started yet is excluded; a lesson
   with no time is included only when it has activity (an item result or a submission) and is dated by
   `createdAt`. Sorted by that date desc, ≤ 8 (overview shows ≤ 3). Was: every lesson by `createdAt`.
6. **Lesson titles** in the viewer's language and zone: `lessonDisplayTitle(lesson, dict.lessonTitle,
   locale, zone)` from a `titleSource { autoTitle, subject, startsAt }` (was the stored snapshot, «Maths,
   Wednesday 10:18» in a Russian UI).
7. **Marks dated like the home**: a status without `statusChangedAt` counts at `updatedAt`
   (`statusMarkedAt`) for 7 / 30 days and weeks.
8. Texts (dictionary only): `level.lessonValueForms` (plural by the average number), genderless
   `current.lessonResult`, `level.topicLevel`, `weak.errors`, `weak.lessonNotSolved`,
   `discipline.attendanceValue`, `discipline.activeDays`. The AI-profile editor's speed field shows
   `planner.lessonCreateForm.speedHint` as its hint (17.12: a ui-hint), the note has a counter (§2.14).

### 2.8 «Проверка ДЗ»

[CODE] `review/page.tsx`, `components/teacher-homework-review-list.tsx`, `components/homework-photo-gallery.tsx`
(`29ce96d`, `d126460`):

1. **Issuer** under the title, after the topic: viewer → `review.issuedBy.self` «выдали вы 3 дек.»; no
   recorded issuer (or a deleted teacher) → `review.issuedOn`; else gendered by the issuer's name
   `issuedBy.female` «выдала Анна Петрова 3 дек.» / `male` / `unknown` «выдано 3 дек., Анна Петрова».
   Date: day numeric + month short, device zone.
2. **Foreign homework**: the «⋯» menu is always present; for a homework the viewer may not cancel, the
   cancel item is **disabled** with `review.cancelOnlyIssuer` «Отменить может только выдавший» (was: no «⋯»
   at all). «Изменить с ИИ» stays gated by `canCancel` (the site's issuer rule of the AI edit).
3. **Stable groups**: a homework that became done while the tab is open stays among the current ones with
   the «Выполнено» badge (`review.completed`) until the teacher leaves the screen (`keepFirstSeenGroup`,
   natural group: `"done"` when `totalNumbers > 0 && solvedCount === totalNumbers`, else `"active"`).
4. **Late photo batches** in the teacher gallery: a checked batch sent after the deadline gets
   « · {dict.student.photos.gallery.late}» (`isSentLate(sentAt, deadlineAt)`).
5. The AI-edit instruction field has a counter (500, §2.14). `review.hideDiagnostics` text («…занятия»).
6. **Cancel** writes the journal row `homework.cancel`; an AI-edit request writes `homework.ai_edit_request`
   (§3.4).

### 2.9 «Выдать ДЗ»

[CODE] `assign/page.tsx`, `components/teacher-homework-assign-board.tsx`, `app/api/teacher/homeworks/route.ts`
(`2b73931`, `1472c68`, `87caef3`, `29ce96d`):

1. A number that sits in an **active** homework (deadline ≥ now; the nearest when in several) carries
   `inHomeworkUntil`; its card footnote is `assign.alreadyAssigned` «Уже в ДЗ до {date}» (day numeric +
   month short, device zone). Rule: `activeHomeworkUntil(assignments, now)` (`lib/lesson-board-notes.ts`,
   also used by the lesson compose form — lessons area).
2. After a successful issue: `assign.assignedShort` «ДЗ выдано.» with the action `assign.openAssigned`
   «Открыть ДЗ» → the «Проверка ДЗ» tab scrolled to that homework (`teacher.student.review` with
   `assignmentId`).
3. The title field (≤ 200) has a counter (§2.14).
4. The deadline picker disables past days (`ShbzDateTimePicker disablePastDays`); the server rejects
   `deadlineAt <= now` with `400 deadlinePassed` (`apiPlanner.homeworkIssue.deadlinePassed`) and an
   unparsable deadline with `400 invalidData` (`apiPlanner.homeworkIssue.invalidData`).
5. The number picker is the grid of condition cards (17.12, `9afdf7e`) — the board already is one in the
   app (91 §2.5); no change beyond the footnote.

### 2.10 Progress history

[CODE] `lib/progress-history.ts` (`29ce96d`): `notRecordedBefore = historyMayMissEarlier(status.createdAt,
historySince)` — true only when the student's status row for this number was created **before** the
progress history was switched on (the migration `20260905120000_add_progress_status_history`, fallback
`PROGRESS_HISTORY_FALLBACK_SINCE = 2026-09-05T12:00:00Z`); a number never marked → false. The UI shows
`topics.history.notRecorded` only when true.

### 2.11 Create student

[CODE] `components/student-create-form.tsx`, `lib/password-generate.ts` (`0d0fa46`, `87caef3`, `29ce96d`,
`0c9b4e0`):

1. The password is **shown as the name is typed**: a `PasswordSeed` (syllables, digits, word) is drawn once
   when the form opens; `passwordFromSeed(fullName, seed)` → «Smirnova-beku4725» (the transliterated
   surname is used only once the last name is typed; a Latin surname shorter than 3 letters →
   «Bekuma-4725»). «Другой пароль» (`createForm.anotherPassword`) draws a new seed. A password the teacher
   typed himself is not overwritten. CORRECTION (102 · 8.1), owner 02.01.2027: `shortPassword`, «beho6245», without the surname; drawn at the first letter, it does not change while the name is typed.
2. Placeholders «Имя» / «Фамилия»; first and last name (≤ 60 each) have counters (§2.14).

### 2.12 «Звонки родителям»

[CODE] `app/api/teacher/parent-calls/route.ts`, `lib/parent-call-state.ts`,
`components/teacher-parent-calls-list.tsx`, `app/(dashboard)/teacher/calls/page.tsx` (`b596212`, `91b9ce3`,
`29ce96d`, `1472c68`, `0c9b4e0`, `0b48232`, `4773e28`, `cca1640`):

1. **When the call took place**: the record form has a day choice «Сегодня · Вчера · Другая дата»
   (`calls.whenToday / whenYesterday / whenOther`, a11y `calls.whenAria`); «Другая дата» opens a date-only
   picker (`calls.dateLabel`) bounded to [today − 60 days, today] in the device's days; no day chosen →
   `calls.dateRequired`. The moment sent: today → omitted (= now); yesterday → yesterday at the current
   time; another day → 12:00 of that day (today's key → now) — `parentCallMomentFor`. The server
   (`resolveParentCallDate`) accepts: omitted / empty → now; unparsable → `400 dateInvalid`; later than now
   + 5 min → `400 dateFuture`; more than 61 calendar days back → `400 dateTooOld`; a moment up to 5 min ahead
   is clamped to now.
2. **Row texts**: the `ok` chip of a student never reached reads `calls.okNoCalls` «Звонка ещё не было»;
   «N days ago» is `calls.today` / `calls.yesterday` / `plural(calls.daysAgoForms)`.
3. **Author** «— {teacherName}» under each history entry for **every** reader (the journal is shared).
4. **History** action is absent when `totalCalls === 0`.
5. **Saving**: the form stays open with a spinner on «Сохранить» until the refreshed list arrives, then
   closes; the saved row stays **where it was** — rows keep the order of first sight
   (`keepFirstSeenOrder`) until the search / filter / scope changes or the teacher leaves the page.
6. **DEVELOPER** sees the scope toggle (§2.2); he still cannot record (`canRecord: false`).
7. Recording writes the journal row `parent_call.record` (no comment) (§3.4).

### 2.13 The card's «Занятия» tab

[CODE] `lessons/page.tsx`, `components/teacher-student-lessons.tsx`, `components/lesson-manual-add.tsx`
(`2b73931`, `fd5d1e9`, `9afdf7e`, `c5994a8`, `0d21fe4`):

1. D sees every LESSON of the student (§2.1).
2. Titles via `lessonDisplayTitle`; a lesson with no time shows `planner.common.noTimeShort` «время не
   назначено» instead of a date.
3. The result toggle of an item is hidden while the lesson has not started and the item has no result
   (`status === "PLANNED" && result === null`); the server answers a result on a not-started lesson with
   `apiPlanner.lessonResult.notStarted` (lessons area).
4. «+ Добавить номер» opens the number grid with **multi-select**; the footer shows
   `planner.lessonCompose.selected` and adds the selection «В основную» or «В доп.» in one write
   (`onAdd(ids, toExtra)`).

### 2.14 Character counters

[CODE] `lib/char-counter.ts`, `components/char-counter.tsx` (owner 09.12): a counter «287 / 300»
appears when less than 20 % of the limit is left, turns the danger colour at the limit. In this area: first
/ last name of a new student (60), the AI note (300), the AI-edit instruction (500), the assign title (200).
This matches glass-over-paper §1a («counters appear when 80 % of the limit is used»).

---

## 3. Added

### 3.1 Types (`src/api/types/teacher-students.ts`, `src/api/types/calls.ts`)

```ts
// teacher-students.ts — home
export type StudentPulseRow = {
  id: string;
  name: string;
  redCount: number;
  lastActiveAt: IsoDateTime | null;
  solved7: number;
  streak: number;
  lessonAt: IsoDateTime | null;
  /** ★ Only when `lastActiveAt === null`: the nearest LESSON within 14 days (`NEXT_LESSON_WINDOW_MS`), else null. */
  nextLessonAt: IsoDateTime | null;
  /** ★ Only when `lastActiveAt === null`: the nearest open homework deadline ≥ now (`nearestOpenHomeworkDue`), else null. */
  homeworkDueAt: IsoDateTime | null;
};

// teacher-students.ts — list
export type TeacherStudentRow = {
  id: string;
  name: string;
  email: string;
  favorite: boolean;
  lastActiveAt: IsoDateTime | null;
  /** ✎ The nearest deadline ≥ now of an OPEN homework (not all numbers GREEN/YELLOW); was: of any homework. */
  homeworkDueAt: IsoDateTime | null;
  /** ★ The nearest LESSON within 14 days (`startsAt ∈ (now, now+14 d]`, not finished). */
  nextLessonAt: IsoDateTime | null;
  /** ★ RED numbers now. */
  redCount: number;
};
/** ✎ doc: `has` — an open homework with a deadline still ahead (`studentFiltersWhere`); `none` — no such homework. */
export type StudentHomeworkFilter = "has" | "none";

// teacher-students.ts — «Об ученике»
/** ★ `lessonDisplayTitle` input (the stored `title` is the fallback). */
export type LessonHistoryTitleSource = { autoTitle: boolean; subject: Subject | null; startsAt: IsoDateTime | null };
export type StudentOverviewDto = {
  isEmpty: boolean;
  /** ★ `marked > 0 || markedLessons > 0 || attendance.total > 0 || started-or-overdue homework`. Gates the portrait. */
  hasWorkFacts: boolean;
  current: {
    topics: /* unchanged */ StudentOverviewDto["current"]["topics"];
    lessons: {
      title: string | null;
      /** ★ */
      titleSource: LessonHistoryTitleSource;
      /** ✎ `lessonHistoryDate`: `startsAt` (started lessons only), or `createdAt` for an unscheduled lesson with activity. */
      date: IsoDateTime;
      topics: string[];
      total: number; solved: number; partial: number; notSolved: number; skipped: number; unmarked: number;
    }[];
    homeworks: /* unchanged */ StudentOverviewDto["current"]["homeworks"];
  };
  level: /* unchanged */ StudentOverviewDto["level"];
  weak: /* unchanged */ StudentOverviewDto["weak"];
  discipline: /* unchanged */ StudentOverviewDto["discipline"];
};
// StudentOverviewResponse: ✎ doc of `portraitNeedsRefresh` — `aiAvailable && portraitNeedsRefresh({…, hasWorkFacts})`.

// teacher-students.ts — review
export type TeacherHomeworkAssignment = {
  /* …every current field… */
  /** ✎ doc: DEVELOPER true; TEACHER: he issued it, or no issuer is recorded. Gates cancel and AI edit; the «⋯» is shown anyway. */
  canCancel: boolean;
  /** ★ The issuer's name; null = no recorded issuer (or the teacher was deleted). */
  issuedByName: string | null;
  /** ★ The viewer issued it (→ `review.issuedBy.self`). */
  issuedByViewer: boolean;
};

// teacher-students.ts — assign board
export type AssignBoardTopic = Omit<ComposeBoardTopic, "numbers"> & {
  numbers: (Omit<ComposeBoardTopic["numbers"][number], "inLesson"> & {
    /** ★ replaces `deadlineAt`: the nearest deadline ≥ now of an active homework of this student containing the number (`activeHomeworkUntil`). */
    inHomeworkUntil: IsoDateTime | null;
  })[];
};

// teacher-students.ts — progress history
export type ProgressHistoryPage = {
  /* …every current field… */
  /** ★ `historyMayMissEarlier(status.createdAt, historySince)` — show `topics.history.notRecorded` only when true. */
  notRecordedBefore: boolean;
};

// teacher-students.ts — the card's lessons tab
export type TeacherStudentLesson = {
  /* …every current field… */
  /** ★ with `subject` and `startsAt`: `lessonDisplayTitle` (`title` stays the stored snapshot). */
  autoTitle: boolean;
  /** ★ */
  subject: Subject;
};

// calls.ts
export type ParentCallEntry = {
  id: string;
  outcome: ParentCallOutcome;
  comment: string | null;
  calledAt: IsoDateTime;
  /** ✎ Shown to every reader («— {teacherName}»); null = the teacher was deleted. */
  teacherName: string | null;
};
/** ✎ doc: DEVELOPER honours `scope` too («★ Избранные и занятия на неделе» = his favorites ∪ students of lessons he leads this week). */
export type ParentCallsQuery = { scope?: StudentListScope; q?: string; activity?: StudentActivityFilter; hw?: StudentHomeworkFilter };
// ParentCallsOverviewResponse: ✎ doc — `scope` resolved for both roles; `scopeCounts.favorites` real for a DEVELOPER.
export type RecordCallRequest = {
  studentId: string;
  outcome: ParentCallOutcome;
  comment?: string;
  /** ★ ISO instant from `parentCallMomentFor`; omitted = now («Сегодня»). */
  calledAt?: IsoDateTime;
};
```

`Subject` is the existing `src/api/types/entities.ts` union. No type is removed.

### 3.2 ApiClient deltas (relative to `src/api/client.ts`)

All signatures stay; changes are roles, payloads (§3.1) and errors.

```ts
interface TeacherStudentsApi {
  /** ✎ `PUT|DELETE /teacher/favorite-students/{studentId}` · T · D · idempotent · Errors: `404 studentNotFound`. */
  setStudentFavorite(studentId: string, favorite: boolean): Promise<{ favorite: boolean }>;
  /** ✎ `GET /teacher/students/{studentId}` · T · D · Errors: `404 studentNotFound`. */
  getStudentCard(studentId: string): Promise<StudentCardResponse>;
  /** ✎ `GET /teacher/students/{studentId}/overview` · T · D · + `hasWorkFacts`, lesson `titleSource`, schedule dates · Errors: `404 studentNotFound`. */
  getStudentOverview(studentId: string): Promise<StudentOverviewResponse>;
  /** ✎ `GET /teacher/students/{studentId}/homeworks` · T · D · + `issuedByName`, `issuedByViewer` · Errors: `404 studentNotFound`. */
  getStudentHomeworks(studentId: string): Promise<TeacherStudentHomeworks>;
  /** ✎ `GET /teacher/students/{studentId}/assign-board` · T · D · numbers carry `inHomeworkUntil` · Errors: `404 studentNotFound`. */
  getAssignBoard(studentId: string): Promise<AssignBoardResponse>;
  /**
   * ✎ `POST /teacher/homeworks` → 201 · T · D · Errors: `400 invalidData` (no / unparsable deadline) ·
   * `400 deadlinePassed` (deadline ≤ now) · `404 studentOrNumberNotFound` · `409 solvedConflict` · `503 migrationMissing`.
   */
  issueHomework(input: IssueHomeworkRequest): Promise<IssueHomeworkResponse>;
  /** ✎ `PUT /teacher/students/{studentId}/numbers/{homeworkNumberId}/status` · T · D · Errors: `404 studentOrNumberNotFound`. */
  setNumberStatus(studentId: string, homeworkNumberId: string, status: HomeworkNumberStatus | null): Promise<Res<SetNumberStatusResponse>>;
  /** ✎ `GET /progress-history?…` · T · D · + `notRecordedBefore` · errors unchanged. */
  getProgressHistory(studentId: string, homeworkNumberId: string, cursor?: string): Promise<ProgressHistoryPage>;
  /** ✎ `GET /teacher/students/{studentId}/lessons` · T (led / co-led) · D (all the student's LESSON lessons) · `lesson.createdAt` desc · + `autoTitle`, `subject` · Errors: `404 studentNotFound`. */
  listStudentLessons(studentId: string): Promise<{ lessons: TeacherStudentLesson[] }>;
  // listStudents: ✎ rows + `nextLessonAt`, `redCount`; `homeworkDueAt` = open homework; `hw` filter semantics (§2.4); search transliterated.
  // getTeacherHome: ✎ pulse rows + `nextLessonAt`, `homeworkDueAt`.
}

interface ParentCallsApi {
  /** ✎ `GET /teacher/parent-calls?scope=&q=&activity=&hw=` · T · D — both resolve `scope` (D: favorites ∪ his lessons of the week); `canRecord` = T · Errors: — */
  getParentCallsOverview(query?: ParentCallsQuery): Promise<ParentCallsOverviewResponse>;
  /**
   * ✎ `POST /teacher/parent-calls` → 201 · T only · body + `calledAt?` · Errors: `400 studentRequired` · `400 outcomeRequired` ·
   * `400 callDateInvalid` · `400 callDateFuture` · `400 callDateTooOld` · `404 studentNotFound`.
   */
  recordParentCall(input: RecordCallRequest): Promise<RecordCallResponse>;
}
```

Error codes (add the three `callDate*` to `EndpointErrorCode` in `src/api/types/shared.ts`; `deadlinePassed`
and `invalidData` exist):

| Code | HTTP | Method | Message (dict leaf) |
|---|---|---|---|
| `deadlinePassed` | 400 | `teacherStudents.issueHomework` | `apiPlanner.homeworkIssue.deadlinePassed` (new leaf; the draft issue keeps `apiPlanner.homeworkPlanIssue.deadlinePassed`) |
| `invalidData` | 400 | `teacherStudents.issueHomework` (NaN deadline) | `apiPlanner.homeworkIssue.invalidData` |
| `callDateInvalid` **[DECISION]** name | 400 | `calls.recordParentCall` | `apiPlanner.parentCalls.dateInvalid` |
| `callDateFuture` **[DECISION]** name | 400 | `calls.recordParentCall` | `apiPlanner.parentCalls.dateFuture` |
| `callDateTooOld` **[DECISION]** name | 400 | `calls.recordParentCall` | `apiPlanner.parentCalls.dateTooOld` |

The site answers only `{ error }`; the code names are ours (prefixed, so they never collide with the
global `invalidData`). The form branches only to show `message` under the day choice.

### 3.3 Pure rules → `src/domain/` (1:1 ports; tests in §6)

New files:

| Site file | Mobile file | Exports |
|---|---|---|
| `lib/person-name.ts` | `src/domain/person-name.ts` | `type NameGender = "female" \| "male"`; `guessNameGender(fullName: string): NameGender \| null` |
| `lib/stable-list.ts` | `src/domain/stable-list.ts` | `keepFirstSeenOrder<T>(items: readonly T[], seenOrder: readonly string[], keyOf: (item: T) => string): T[]`; `rememberOrder<T>(seenOrder: readonly string[], items: readonly T[], keyOf: (item: T) => string): readonly string[]`; `keepFirstSeenGroup<T, G extends string>(items: readonly T[], seenGroups: ReadonlyMap<string, G>, keyOf: (item: T) => string, naturalGroup: (item: T) => G): Map<G, T[]>`; `rememberGroups<T, G extends string>(seenGroups: ReadonlyMap<string, G>, items: readonly T[], keyOf: (item: T) => string, naturalGroup: (item: T) => G): ReadonlyMap<string, G>` |
| `lib/char-counter.ts` | `src/domain/char-counter.ts` | `CHAR_COUNTER_REMAINING_SHARE = 0.2`; `isCharCounterVisible(length: number, max: number): boolean`; `charCounterText(length: number, max: number): string` |
| `lib/translit.ts` | `src/domain/translit.ts` | `latinToCyrillicVariants(word: string): string[]`; `cyrillicToLatin(word: string): string \| null` (uses `transliterateRuToLatin` of `./password-generate`) |
| `lib/progress-history.ts` (pure part) | `src/domain/progress-history.ts` | `PROGRESS_HISTORY_FALLBACK_SINCE = new Date("2026-09-05T12:00:00Z")`; `historyMayMissEarlier(numberSince: Date \| null, since: Date): boolean` |
| `lib/lesson-board-notes.ts` | `src/domain/lesson-board-notes.ts` (**owned by `93-sync-lessons.md`**; this area needs one export) | `activeHomeworkUntil(assignments: ReadonlyArray<{ deadlineAt: Date \| null; numberIds: readonly string[] }>, now: Date): Record<string, string>` |

Re-ports of existing files:

| Site file | Mobile file | Change |
|---|---|---|
| `lib/student-list.ts` | `src/domain/student-list.ts` | `studentSearchVariants(word)` appends `latinToCyrillicVariants(word)` and `cyrillicToLatin(word)` (dedup, site order); `matchesUserSearch` [MOBILE] matches through these variants. `StudentFilterFacts` [MOBILE]: `{ lastActiveAt: string \| null; openHomeworkDueAt: string \| null }` (replaces `homeworkDeadlines`); `matchesStudentListFilters` `hw=has` ⇔ `openHomeworkDueAt !== null` |
| `lib/student-row-details.ts` | `src/domain/student-row-details.ts` | rewrite: `NEXT_LESSON_WINDOW_MS`; `earliestByStudent(rows: ReadonlyArray<{ studentId: string; at: Date \| null }>): Map<string, Date>`; `nearestOpenHomeworkDue(assignments: ReadonlyArray<{ studentId: string; deadlineAt: Date \| null; numberIds: readonly string[] }>, solvedKeys: ReadonlySet<string>): Map<string, Date>` (key `"studentId:numberId"`); `relativeDay(value: DateInput, now: DateInput, locale: Locale, zone: DisplayZone, t: RowTexts): string`; `describeNextLesson(startsAt: DateInput, now: DateInput, locale: Locale, zone: DisplayZone, t: RowTexts): string`; `describeHomeworkDue(deadlineAt: DateInput, locale: Locale, zone: DisplayZone, t: RowTexts): string`; `describeLastActive(lastActive: DateInput, studentName: string, now: DateInput, locale: Locale, zone: DisplayZone, t: RowTexts): string`; [MOBILE] `type StudentRowDetailFacts = { nextLessonAt: DateInput \| null; homeworkDueAt: DateInput \| null; redCount: number; lastActiveAt: DateInput \| null }`, `studentRowDetailParts(facts: StudentRowDetailFacts, studentName: string, now: DateInput, locale: Locale, t: RowTexts, zone?: DisplayZone): string[]` and `studentRowDetails(…same…): string` (= parts joined « · », the site's `studentRowDetailsFormatter`). `RowTexts = Dictionary["students"]["row"]`. Dates «12 дек.» via `formatInZone(…, "dayMonthShort", …)`, time via `formatInZone(…, "time", …)` (no `Intl`). `studentRowRelativeDay` is removed |
| `lib/teacher-students-pulse.ts` | `src/domain/teacher-pulse.ts` | `describePulseMeta(row: { solved7: number; daysAgo: number \| null; lessonAt: Date \| null; nextLessonAt?: Date \| null; homeworkDueAt?: Date \| null }, locale: Locale, t: PulseTexts, zone: DisplayZone, upcoming?: { rowTexts: RowTexts; now: Date }): { text: string; sr: string }` |
| `lib/student-overview.ts` | `src/domain/student-overview.ts` | `type LessonHistoryTitleSource = { autoTitle: boolean; subject: string \| null; startsAt: Date \| null }`; `OverviewInput.lessonHistory[].titleSource?`; `StudentOverview.hasWorkFacts: boolean`; `lessonHistoryForModel<T extends { titleSource?: LessonHistoryTitleSource }>(lessons: ReadonlyArray<T>): Array<Omit<T, "titleSource">>` |
| `lib/student-portrait.ts` | `src/domain/student-portrait.ts` | `PORTRAIT_RULES_SINCE = new Date("2026-12-10T01:16:00Z")`; `portraitNeedsRefresh(input: { portrait: string \| null; portraitUpdatedAt: Date \| null; lastChangeAt: Date \| null; hasWorkFacts: boolean; now: number }): boolean`; `buildPortraitFacts(input: { speed: number \| null; teacherNote: string \| null; overview: StudentOverview; gender?: NameGender \| null })` (+ `studentGender`, lessons through `lessonHistoryForModel`); `PORTRAIT_SYSTEM_PROMPT` verbatim |
| `lib/parent-call-state.ts` | `src/domain/parent-call-state.ts` | `PARENT_CALL_MAX_BACKDATE_DAYS = 60`; `type ParentCallDayChoice = "today" \| "yesterday" \| "custom"`; `localDayKey(date: Date): string`; `parentCallDayBounds(now?: Date): { min: string; max: string }`; `parentCallMomentFor(choice: ParentCallDayChoice, customDay: string, now?: Date): Date \| null`; `type ParentCallDateResult = { ok: true; calledAt: Date } \| { ok: false; code: "invalid" \| "future" \| "too_old" }`; `resolveParentCallDate(raw: unknown, now?: Date): ParentCallDateResult`. [MOBILE] the client helpers (`localDayKey`, bounds, moment) use the **device-local** `Date` getters exactly like the browser; `resolveParentCallDate` counts days with the existing Moscow `calendarDaysBetween` (the site server runs in Moscow) |
| `lib/password-generate.ts` | `src/domain/password-generate.ts` | `type PasswordSeed = { syllables: string; digits: string; word: string }`; `createPasswordSeed(randomInt?: RandomIntSource): PasswordSeed`; `passwordFromSeed(fullName: string, seed: PasswordSeed): string` |
| `lib/homework-photos.ts` | `src/domain/homework-photos.ts` | `isSentLate(sentAt: Date \| string, deadlineAt: Date \| string \| null): boolean` (shared with the student area; whoever lands first) |
| `lib/lesson-status.ts` | `src/domain/lesson-status.ts` | `lessonHistoryDate(lesson: { startsAt: Date \| null; createdAt: Date }, now: number, hasActivity: boolean): Date \| null` (shared with the lessons area) |
| `lib/progress-timeline.ts` | `src/domain/progress-timeline.ts` | `statusMarkedAt(row: { status: HomeworkNumberStatus \| null; statusChangedAt: Date \| null; updatedAt: Date }): Date \| null` (= `statusChangedAt ?? (status ? updatedAt : null)`). The chart builders go with the stats sync (R6) |
| `lib/auto-title.ts` | `src/domain/auto-title.ts` | `lessonDisplayTitle(lesson: { title: string; autoTitle?: boolean \| null; subject?: string \| null; startsAt: Date \| string \| null; kind?: string \| null }, texts: LessonTitleTexts, locale: Locale, zone: DisplayZone): string` — **owned by `93-sync-lessons.md`**; used here |

### 3.4 Mock rules (`src/mock/members/teacher-students.ts`, `src/mock/members/calls.ts`, `src/mock/rules/queries.ts`)

1. **Roles** — `getStudentCard`, `getStudentOverview`, `getStudentHomeworks`, `getAssignBoard`,
   `listStudentLessons`, `setNumberStatus`, `setStudentFavorite`: `auth.requireTeacher()` →
   `auth.requireStaff()`. The favorites table is keyed by the viewer's user id (`teacherId` column = any
   staff id; rename nothing, fix the doc comments). `listStudentLessons`: TEACHER — led / co-led
   (`lessonLedBy`), DEVELOPER — every LESSON lesson of the student, `lesson.createdAt` desc.
2. **Row facts** — `q.filterFacts(studentId)` returns `{ lastActiveAt, openHomeworkDueAt }`;
   `openHomeworkDueAt` = `nearestOpenHomeworkDue` over the student's assignments with `deadlineAt ≥ now`
   (solved keys = statuses GREEN/YELLOW). New `q.nextLessonAt(studentId, now)`: LESSON participations,
   `finishedAt === null`, `startsAt ∈ (now, now + NEXT_LESSON_WINDOW_MS]`, earliest. `listStudents` rows
   and pulse rows fill `nextLessonAt`, `homeworkDueAt` (open), `redCount` (`listStudents` only; the pulse
   already has it); pulse rows fill the two only when `lastActiveAt === null`. The `hw` filter of
   `listStudents`, `calls.getParentCallsOverview` and `accounts.listAccounts` uses `openHomeworkDueAt`.
3. **Search** — every list search goes through the new `studentSearchVariants` (translit).
4. **Overview** — `hasWorkFacts` from `buildStudentOverview`; lesson history built with
   `lessonHistoryDate` (activity = any item `result !== null` or a submission), sorted by that date desc,
   ≤ 8, each with `titleSource { autoTitle, subject, startsAt }`; marks dated by `statusMarkedAt`. Portrait:
   `needsPortraitRefresh` / the portrait job use `hasWorkFacts` (not `isEmpty`); keep the existing
   `rulesApply()` guard (the device clock may be before `PORTRAIT_RULES_SINCE`). The scripted portrait text
   [MOBILE] picks a gendered variant by `guessNameGender(student.name)` (neutral when null).
5. **Homeworks** — each assignment carries `issuedByName = q.user(issuedById)?.name ?? null` and
   `issuedByViewer = issuedById === viewer.id`; `canCancel` unchanged (D true).
6. **Assign board** — `inHomeworkUntil = activeHomeworkUntil(student's assignments, now)[numberId] ?? null`.
7. **issueHomework** (the member, NOT `ctx.homework.issue`, which the lesson finish also uses — the site
   checks in the route only): blank / missing deadline or `Number.isNaN(Date.parse(deadlineAt))` →
   `400 invalidData` (`apiPlanner.homeworkIssue.invalidData`); `Date.parse(deadlineAt) <= ctx.now()` →
   `400 deadlinePassed` (`apiPlanner.homeworkIssue.deadlinePassed`). Fix the member's comment «neither side
   requires it to be in the future».
8. **Progress history** — `notRecordedBefore = historyMayMissEarlier(statusRow?.createdAt ?? null,
   historySince)`. **[DECISION] [MOBILE]** `historySince` = `store.meta.t0 − 56 days` (the mock database
   «switched the history on» eight weeks before the seed), because the fixtures are relative to T0 and
   the site's fixed 05.09.2026 would make the line always true or always false depending on the device
   date. A fixture status created earlier than that gives `true` (§3.5).
9. **Calls overview** — scope for both roles: `requested ?? (favoritesFocus.size > 0 ? "favorites" :
   "all")`, a search forces `all`; `favoritesFocus` = new `q.callsFocusIds(viewer)` = the teacher focus
   formula (`teacherFocusStudentIds(viewer.id, favoriteIds(viewer.id), led lessons, now)`) for **both**
   roles — not `q.focusStudentIds`, which stays «all students» for a DEVELOPER (home, realtime).
   `scopeCounts.favorites = favoritesFocus.size` for both; `canRecord = role === "TEACHER"`.
10. **recordParentCall** — `resolveParentCallDate(input.calledAt, ctx.nowDate())`: `invalid` →
    `400 callDateInvalid`, `future` → `400 callDateFuture`, `too_old` → `400 callDateTooOld` (messages
    `apiPlanner.parentCalls.date*`); the row stores the resolved `calledAt` (`createdAt` = now). Journal
    and reminder order by `calledAt` desc, ties by `createdAt` desc (a backdated call can land below a
    newer one); the reminder anchor is the newest REACHED by `calledAt`; REACHED still marks the
    `parent_call_due` notifications read.
11. **Journal rows** (`ctx.audit.write`; templates, `studentNounInGender` and the merge helper are
    `93-sync-developer.md`'s): `cancelHomework` → `homework.cancel` (`homework.cancelled`, params `{ name,
    photos, checks }`, meta `{ studentId, topicId, issuedById }`); `requestHomeworkAiEdit` →
    `homework.ai_edit_request` (`homework.ai_edit_requested`, `{ name }`, meta `{ studentId, requestedAt }`,
    the instruction is NOT written); `recordParentCall` → `parent_call.record`
    (`parent_call.reached` / `parent_call.no_answer`, `{ name }`, meta `{ studentId, callId, outcome,
    calledAt }`, **never the comment**); `setStudentAiProfile` → `student_profile.update`
    (`student_profile.updated`, `{ name, speedFrom, speedTo, noteChanged }`, merged into the same actor's
    row on the same student within 10 minutes, «from» kept from the first save, the note text never
    written); `issueHomework` (in `ctx.homework.issue`, both manual and from a draft) → `homework.assign`
    (`homework.assigned` / `homework.assigned_from_plan`, `{ name, count, deadlineAt }`).
12. **Realtime** — unchanged; a DEVELOPER's live updates cover all students (`q.focusStudentIds`).

### 3.5 Fixtures (`src/mock/fixtures/**`, `FIXTURES_REVISION` 6 → 7)

Bump once together with the other 93 areas (coordinate the number in `94`). Needed rows (relative to T0):

1. A student with history but **no work facts**: one homework, not started, deadline ahead; no marks, no
   lesson with results, no attendance → «Об ученике» shows the waiting state (not the portrait).
2. An **idle student** (no progress events) with a LESSON starting in 3 days → pulse / row «занятие
   {date} в {time}»; another idle one without lessons but with an open homework → «ДЗ до …».
3. A student whose **nearest homework is fully solved** (all GREEN/YELLOW, deadline ahead) and a later open
   one → the row shows the later date; the `hw=has` filter keeps him only for the open one.
4. A **female** student with recent activity (e.g. «Мария Волкова» exists) → «занималась вчера»; a name
   the guesser cannot classify (e.g. «Саша Ким») → «активность: …».
5. A homework of a student issued by **another teacher** (with a guessable female name, e.g. «Анна
   Петрова») and one with `issuedById: null` → the issuer line variants and the disabled cancel item.
6. A homework with a photo batch **sent after its deadline** → « · после срока» in the teacher gallery.
7. A number in an **active** homework of the student on the assign board (footnote «Уже в ДЗ до …»), and a
   number whose only homework is overdue (no footnote).
8. A status row created before `t0 − 56 days` (rule 8 of §3.4) with history events → the «not recorded»
   line; a recent number → no line.
9. A lesson **without time** with no activity (excluded from the overview history) and one created long
   ago but scheduled in the future (excluded); a lesson with an auto title (`autoTitle: true`) → rendered
   in the viewer's language.
10. A parent call recorded **yesterday** and one 20 days back by another teacher (author line for every
    reader); a student never reached (`okNoCalls`).
11. A developer favorite (`favorites` row with `teacherId = USER.developer`) on two students → the
    developer's calls scope opens on favorites.

`src/mock/fixtures/people.ts`: Артём's outdated portrait follows the constant (`PORTRAIT_RULES_SINCE − 24 h`)
— no change. Coverage (`src/mock/fixtures/coverage.ts`): add a case per item above.

### 3.6 Screens and navigation

Registry / routes (shell owns the files, this area owns the screens):

| ScreenId | Roles | Route | Placement |
|---|---|---|---|
| `teacher.student.about` | **T · D** (was T) | `/teacher/students/[studentId]` · **★ `/developer/students/[studentId]`** | stack (changed: + developer) |
| `teacher.student.review` | **T · D** | `/teacher/students/[studentId]/review` · **★ `/developer/students/[studentId]/review`** | stack (changed) |
| `teacher.student.assign` | **T · D** | `/teacher/students/[studentId]/assign` · **★ `/developer/students/[studentId]/assign`** | stack (changed) |
| `teacher.student.lessons` | **T · D** | `/teacher/students/[studentId]/lessons` · **★ `/developer/students/[studentId]/lessons`** | stack (changed) |
| `teacher.students` | T | `/teacher/students` | tabRoot (changed: row caption, filter, search) |
| `teacher.home` | T | `/teacher` | tabRoot (changed: pulse idle rows) |
| `calls.list` | T · D | `/teacher/calls` · `/developer/calls` | tabSegment (changed: D scope, record form, stable order) |

The progress-history sheet (`src/components/progress-history/`, not a screen) changes too: `notRecordedBefore`.

- `src/navigation/registry.ts`: `teacher.student.*` roles `TEACHER_ONLY` → `STAFF`.
- `src/navigation/routes.ts` `DEVELOPER_ROUTES`: the four patterns above, `placement: "stack"`;
  `paramsOf` unchanged (same ScreenIds). Route files `src/app/(developer)/developer/students/[studentId]/
  {index,review,assign,lessons}.tsx` render the same screens as the teacher's.
- Entry points for a DEVELOPER: a student row of «Аккаунты» (the whole row → `teacher.student.about`; the
  row's actions sheet moves behind the row's «⋯»/long press — developer area) and the at-risk / newcomer
  rows of the new statistics (developer area). `DetailAppBar backTitle`: `m.shell.tabs.accounts` for a
  DEVELOPER, the students tab title for a TEACHER.
- «Составить занятие» → `planner.lessonNew { studentId }` (exists for both roles); «Открыть ДЗ» →
  `teacher.student.review { studentId, assignmentId }`.

Layout (glass-over-paper; nothing below adds a card or row type):

1. **Students list row** — avatar, name, ONE caption (§2.3 [DECISION]), the star on the right; full line in
   the `accessibilityLabel`. Toolbar unchanged (search placeholder from the dictionary).
2. **Home pulse** — the idle row caption is the first of next lesson / homework due (`describePulseMeta`
   with `upcoming`); the footer button title `pulse.allCount` only when `total > rows.length`, else
   `pulse.all`.
3. **«Об ученике»** — portrait card per §2.7.2. **[DECISION]** the waiting state is **not a card**: the
   sentence `about.portrait.waiting` is a `<Hint>` line under the facts (hidden with hints off) — it
   carries no data. Empty student: `EmptyState` with the one line `about.emptyTitle` (`about.emptyHint` in
   `<Hint>`) and two buttons — primary `about.emptyAssign` (icon `send`), secondary `about.emptyCompose`
   (icon `plus`). Lesson facts: title via `lessonDisplayTitle`, value `plural(locale, n,
   level.lessonValueForms)`.
4. **«Проверка ДЗ»** — the issuer text joins the existing meta line after the topic («Тема · выдала Анна
   Петрова 3 дек.», the card's caption, not a row); the «⋯» button is always there; its sheet shows the
   cancel item disabled with `review.cancelOnlyIssuer` as its subtitle when `!canCancel`. The «Выполнено»
   disclosure receives a homework only after the screen lost focus (§3.7). Late batch: the batch caption
   gets « · {late}».
5. **«Выдать ДЗ»** — footnote of a number card `format(assign.alreadyAssigned, { date })`; success →
   announce `assign.assignedShort` with the action `assign.openAssigned`; the deadline field uses
   `disablePastDays`; the title field shows the counter.
6. **Calls record sheet** (phone) / record panel (tablet) — outcome `Segmented`, then the day `Segmented`
   (three items — on a 375 pt phone they fit one row: the site fixed it, `0b48232`), then, for «Другая
   дата», `DateTimeField mode="date"` with `minDay` / `maxDay` from `parentCallDayBounds`, then the comment.
   «Сохранить» shows a spinner until the overview refetch resolves, then the sheet closes. History action
   hidden when `totalCalls === 0`; author line «— {teacherName}» in every history entry.
7. **Create student sheet** — the suggested password field fills as the name is typed; «Другой пароль»
   text button; counters on the name fields.
8. **The card's «Занятия» tab** — lesson row title `lessonDisplayTitle`, caption the date or
   `planner.common.noTimeShort`; item result buttons hidden for a not-started lesson without a result;
   «+ Добавить номер» opens the shared number grid in multi-select (lessons area component) with the two
   footer buttons «В основную» / «В доп.».

`<Glass>` only where it already is (dock, header buttons, sheets, segment thumbs); the day `Segmented` is a
control (glass thumb), the counter is plain text.

### 3.7 Client rules ([MOBILE])

1. **Order memory = «until the teacher leaves»**: the calls list and the review tab keep `seenOrder` /
   `seenGroups` in component state; they reset when the query key changes (calls: `scope | q | activity |
   hw`) and when the screen **loses focus** (`useScreenFocused()` false → true starts a new memory) —
   the app's equivalent of leaving the page. Pull-to-refresh keeps the memory.
2. **Counters**: `isCharCounterVisible(value.length, max)` → render `charCounterText` on the field's label
   row (`TextArea` already has a right-aligned label slot; `TextField` gets the same — shared need); danger
   colour when `length >= max`.
3. **Call moment**: computed on «Сохранить» (not when the day was chosen) so «Сегодня» after midnight is the
   new day; `calledAt` omitted for «Сегодня».

---

## 4. Not ported

- `loadStudentRowFacts` / `loadOpenHomeworkDue` / `loadStudentUpcomingFacts` (Prisma) — the mock computes the
  same facts per row (§3.4.2).
- `studentFiltersWhere` / `resolveStudentFiltersWhere` / `resolveStudentListSelection` (Prisma) — the mock's
  `matchesStudentListFilters` + scope code mirror them.
- `writeOrMergeAuditLog` (Prisma) — the mock merge is a few lines in the member (§3.4.11).
- `progressHistorySince()` reading `_prisma_migrations` — replaced by the T0-relative moment (§3.4.8).
- The scroll-into-view of the calls form (`scrollIntoView`) — the form is a sheet / a fixed panel.
- The credentials dialog's focus trap (`0c9b4e0`) — web-only DOM behaviour; RN `Modal` traps focus.
- `.shbz-list-results` dimming while the server fetch runs — the app shows its own pending state.
- `documentAwareDenial` of the PDF routes — the app downloads through the API, never as a document.
- The developer home pulse («у разработчика главная — все ученики») — the developer dock has no home.
- Report PDF filename by `zonedDayKey(exportDate, DEFAULT_TIME_ZONE)` — the mock already names the file;
  keep it.

---

## 5. Checklist of mobile files

API / types
- `src/api/types/teacher-students.ts` — §3.1 (pulse row, list row, overview `hasWorkFacts` + `titleSource`,
  assignment issuer fields, assign number `inHomeworkUntil`, history `notRecordedBefore`, student lesson
  `autoTitle` + `subject`, `LessonHistoryTitleSource`).
- `src/api/types/calls.ts` — `RecordCallRequest.calledAt`, doc of `teacherName`, `ParentCallsQuery`,
  `ParentCallsOverviewResponse`.
- `src/api/types/shared.ts` — `callDateInvalid`, `callDateFuture`, `callDateTooOld`.
- `src/api/client.ts` — §3.2 doc comments (roles, errors).

Domain
- new: `src/domain/person-name.ts`, `stable-list.ts`, `char-counter.ts`, `translit.ts`,
  `progress-history.ts`; `src/domain/index.ts` exports.
- changed: `student-list.ts`, `student-row-details.ts`, `teacher-pulse.ts`, `student-overview.ts`,
  `student-portrait.ts`, `parent-call-state.ts`, `password-generate.ts`, `homework-photos.ts`,
  `lesson-status.ts` (`lessonHistoryDate`), `progress-timeline.ts` (`statusMarkedAt`); uses
  `lesson-board-notes.ts` and `auto-title.ts` `lessonDisplayTitle` from the lessons sync.

Mock
- `src/mock/members/teacher-students.ts` — §3.4 rules 1–8, 11.
- `src/mock/members/calls.ts` — rules 9–11.
- `src/mock/rules/queries.ts` — `filterFacts` shape, `nextLessonAt`, `callsFocusIds`, doc comments.
- `src/mock/rules/homework*.ts` (`ctx.homework.issue`) — `homework.assign` journal row.
- `src/mock/fixtures/**`, `src/mock/fixtures/index.ts` (`FIXTURES_REVISION` 7), `coverage.ts` — §3.5.

Navigation / routes (shell)
- `src/navigation/registry.ts` — `teacher.student.*` → STAFF.
- `src/navigation/routes.ts` — four developer patterns; route-table comment.
- `src/app/(developer)/developer/students/[studentId]/{_layout?,index,review,assign,lessons}.tsx`.

Screens (teacher area)
- `src/screens/teacher/students/student-row.tsx`, `student-summary.tsx` — §2.3 caption / full line.
- `src/screens/teacher/students/create-student-sheet.tsx`, `password-suggestion.tsx` — live password, seed,
  counters.
- `src/screens/teacher/home/overview-model.ts`, `TeacherHomeScreen.tsx` — pulse idle rows, footer text.
- `src/screens/teacher/card/about-tab.tsx`, `about-facts.tsx`, `about-portrait.tsx`, `about-logic.ts`,
  `about-profile-editor.tsx` — §2.7 (portrait gating, waiting hint, empty buttons, titles,
  `lessonValueForms`, counter, speed hint).
- `src/screens/teacher/card/review-tab.tsx`, `review-logic.ts`, `review-summary.ts`, `homework-head.tsx`,
  `review-assignment-card.tsx`, `review-assignment-panel.tsx`, `review-photo-gallery.tsx`,
  `homework-ai-edit-sheet.tsx` — issuer, disabled cancel, stable groups, late mark, counter.
- `src/screens/teacher/card/assign-tab.tsx`, `assign-logic.ts` — footnote, success action, past days,
  counter, `400 deadlinePassed` message.
- `src/screens/teacher/card/lessons-tab.tsx`, `lesson-card.tsx`, `lesson-item-row.tsx`,
  `lesson-add-sheet.tsx`, `use-student-lessons.ts` — titles, no-time label, hidden toggle, multi-add.
- `src/screens/teacher/card/card-screen.tsx` (+ `TeacherStudentScreen.tsx`, `TeacherStudentAboutScreen.tsx`)
  — `backTitle` by role.
- `src/screens/calls/logic.ts` (`agoLabel` → today / yesterday / `daysAgoForms`; `okNoCalls`),
  `CallsListScreen.tsx` (stable order, D scope toggle), `list/call-row.tsx`,
  `sheets/record-call-form.tsx`, `record-call-sheet.tsx`, `use-record-call.ts`,
  `panels/record-call-panel.tsx` (day choice, date field, spinner until refetch, `callDate*` errors),
  `sheets/call-history.tsx`, `history-sheet.tsx`, `panels/call-journal-panel.tsx` (author for all, hidden
  history action).
- `src/components/progress-history/progress-history-sheet.tsx` — `notRecordedBefore`.

i18n (`src/i18n/mobile/teacher.ts`, `calls` keys if any) — no new mobile strings are needed: every new text is
a site key (`students.*`, `planner.calls.*`, `apiPlanner.*`).

---

## 6. Tests to write

Port the site tests 1:1 (`tests/<name>.test.ts` → `tests/domain-<name>.test.ts`, pure logic):

| Site test | Mobile test | Covers |
|---|---|---|
| `tests/person-name.test.ts` | `tests/domain-person-name.test.ts` | surnames, unisex and «-а» male names, unknown → null |
| `tests/stable-list.test.ts` | `tests/domain-stable-list.test.ts` | order kept, new items appended, groups kept until reset |
| `tests/char-counter.test.ts` | `tests/domain-char-counter.test.ts` | the 20 % threshold, clamp at max |
| `tests/translit.test.ts` | `tests/domain-translit.test.ts` | clusters, ≤ 8 variants, non-alphabet words |
| `tests/student-list.test.ts` | `tests/domain-student-list.test.ts` (extend) | `studentSearchVariants("алёна") = ["алена", "fk\`yf", "alena"]`, `"ilya.p2"`, `matchesUserSearch` translit, `hw` filter on `openHomeworkDueAt` |
| `tests/student-row-details.test.ts` | `tests/domain-student-row-details.test.ts` (rewrite) | `nearestOpenHomeworkDue` (done / no numbers), next lesson today / tomorrow / date, gendered activity, order of parts, `studentRowDetailParts` |
| `tests/teacher-students-pulse.test.ts` | `tests/domain-teacher-pulse.test.ts` (extend) | idle row → next lesson / homework due, sr text |
| `tests/student-overview.test.ts` | `tests/domain-student-overview.test.ts` (extend) | `hasWorkFacts` cases, `lessonHistoryForModel` |
| `tests/student-portrait.test.ts` | `tests/domain-student-portrait.test.ts` (extend) | `RULES_SINCE` not in the future of the site's own date, `hasWorkFacts` gate, `studentGender` in facts |
| `tests/parent-call-state.test.ts` | `tests/domain-parent-call-state.test.ts` | day bounds, moment per choice, `resolveParentCallDate` invalid / future / too_old / clamp |
| `tests/password-generate.test.ts` | `tests/domain-password-generate.test.ts` (extend) | `passwordFromSeed` with / without surname, short Latin surname |
| `tests/homework-photos.test.ts` | `tests/domain-homework-photos.test.ts` (extend) | `isSentLate` |
| `tests/progress-history.test.ts` | `tests/domain-progress-history.test.ts` | `historyMayMissEarlier` |
| `tests/lesson-board-notes.test.ts` (`activeHomeworkUntil` part) | with the lessons sync | nearest active deadline, overdue ignored |
| `tests/lesson-status.test.ts` (`lessonHistoryDate`) | `tests/domain-lesson-status.test.ts` (extend) | future / unscheduled with and without activity |
| `tests/progress-timeline.test.ts` (`statusMarkedAt`) | `tests/domain-progress-timeline.test.ts` | fallback to `updatedAt`, null status |
| `tests/teacher-students-favorites.test.ts` | `tests/mock-teacher-students.test.ts` (extend) | D may star / unstar; D's calls scope and counts |

Mock member tests (`createTestMock()`):
- `tests/mock-teacher-students.test.ts` — D opens card / overview / homeworks / assign board / lessons
  (all lessons), D `setNumberStatus`; rows carry `nextLessonAt` / `redCount` / open `homeworkDueAt`;
  `hw=has` excludes a fully solved homework; translit search finds «Смирнова» by «smirnov».
- `tests/mock-teacher-students-homework.test.ts` — `issueHomework` past deadline → `400 deadlinePassed`,
  NaN → `400 invalidData`; `issuedByName` / `issuedByViewer`; `inHomeworkUntil`; journal rows on cancel /
  AI edit / issue.
- `tests/mock-teacher-students-ai.test.ts` — no portrait job without work facts; waiting state data;
  overview history dates by schedule, unscheduled lesson without activity excluded; `titleSource`.
- `tests/mock-calls.test.ts` (new or in `calls-logic`) — `calledAt` yesterday / 30 days back accepted and
  ordered; future → `callDateFuture`; 62 days → `callDateTooOld`; garbage → `callDateInvalid`; journal row
  without the comment; D scope favorites.
- `tests/calls-logic.test.ts` — `agoLabel` today / yesterday / plural; `okNoCalls`.
- `tests/teacher-card.test.ts` — review groups stay stable (`keepFirstSeenGroup` wiring in `review-logic`).

---

## 7. Added by the completeness pass

Items found by walking every site commit `dbab757..af41b25` against the six 93 files. Same markers.

### 7.1 Attention rows say «с занятия» **[CODE]** `lib/i18n/dictionaries/ru.ts` `teacherHome.attention.reviewLessonForms`, `tests/teacher-attention.test.ts` (`91b9ce3`)

- «1 номер с урока на проверку» → «1 номер с занятия на проверку» (plural forms of
  `teacherHome.attention.reviewLessonForms`); `src/domain/teacher-attention.ts` itself did not change on the
  site (wording only, arrives with the resync).
- Test: `tests/domain-teacher-attention.test.ts:261` — the expectation follows the site test:
  `"1 номер с занятия на\u00a0проверку"` (and the comment «Сомнение с занятия …»).
- `tests/teacher-card.test.ts:630` (`overviewLessonResult(...).startsWith("решил 2")`) must follow the
  genderless `students.about.*` texts of §2.7 item 8 (expectation only).
