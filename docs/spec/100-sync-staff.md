# 100 · staff — the teacher's and the developer's side of the sync of 27.12.2026 (site `f8b186bc..353c6d2b`)

What this file rules: the teacher's overview and «Требует внимания», students and the card in all its tabs, AI picks and edits of a set
for a student without a consent, lessons, homework drafts, the schedule, parent calls, handouts and PDF names, topics, the developer
panel, journal and statistics, the notice «Учитель проверил ДЗ», the deletion of a student, English and hints on these screens.

What it only **uses** and does not rule: the consent model itself, the page «Согласия родителей» (`/teacher/students/consents`,
`/developer/students/consents`), legal documents, their acceptance, the student's window and settings, the student's homework and lesson. Those are
the other `100-*` files; a place here that needs them is marked **→ consent**.

Precedence inside the sync: the contract of the sync > this file > `99` > `98` > … Visual: `docs/design/glass-over-paper.md`. Decisions of rounds
1–8 of the test people stay unless a row here says otherwise.

> **`100-sync-contract.md` wins over this file.** Corrected there, and marked at the place: CORRECTION (100 R13, R15) the line is on «Сводка» alone and its
> button shares · CORRECTION (100 R16) the message is whole · CORRECTION (100 R17, R23, R24) shapes of the DTOs · CORRECTION (100 R20) the line stands over the
> field · CORRECTION (100 R25) a foreign model is saved · CORRECTION (100 R30) `callsEnabled` · CORRECTION (100 R33) fixtures · CORRECTION (100 R38) no card
> without a summary. The questions of §7 are decided there (§2).

Markers: ★ new · ✎ changed · ✗ removed · = unchanged · **[MOBILE]** the app's own form.

Owner decisions behind the delta (site `CLAUDE.md` and commit texts):

| # | Date | Decision | Lands in |
|---|---|---|---|
| O1 | 27.12 | The AI is open from the first day: a student allows it himself; a parent and a teacher can turn it off, and their refusal is above his | §2.3, §2.7 → consent |
| O2 | 27.12 | An AI pick and an edit of a set are open to the teacher **always**. Without a consent the request holds not a word about the student: only the wish and the problems of the bank | §2.4–2.6, §3.4 |
| O3 | 26.12 | A homework sent in time that waits for the teacher is neither «Просрочено» nor «Не начато» — in no list, count, report or attention | §2.1, §2.2, §3.2 |
| O4 | 26.12 | After the teacher has marked a sent homework the student hears it in the bell | §3.5 |
| O5 | 26.12 | A homework sheet carries no name; a handout carries «Илья С.»; the full name only in the teacher's answers | §2.10 |
| O6 | 26.12 | With a student go the drafts of his homework and what a teacher wrote about him in lessons | §3.6 |
| O7 | 26.12 | A line that names a consequence is not a hint; a new hint is given only where a newcomer was lost | §2.11, §4.4 |

---

## 1. Removed

| What the site removed | In the app |
|---|---|
| ✗ Refusal «Проверка решений ИИ сейчас отключена…» of a lesson hand-in (`apiStudent.lessonSubmissions.disabled`) | `src/mock/members/student-homework-lesson.ts:1106` and `board.ts:192` accept without a check instead of refusing (§3.4.5). The student's screen line `student/work/lesson-live.tsx:276` is the student file's |
| ✗ «создан сегодня / N дней назад» of a newcomer in the risk list | Delete `describeAccountAge`, `isIdleNewcomer` and their tests (`src/domain/platform-statistics.ts:168, 309`); no screen calls them |
| ✗ Import into an **existing** topic in the panel (the site's page has not had it since 11.08.2026) | The app has it and keeps it, §7 Q3. Its five texts move to `m.content.importPanel` |
| ✗ `conditionLatex` / `answerLatex` in the teacher's review; `minutes`, `comment`, `speed`, `checkedAt` in the lesson board; `speed`, `weekStarts`, `errorProfile.checks`, `recentMistakes.number` in «Об ученике» | Nothing goes: the app shows them (condition card of a number, `about-logic.ts` `weeksAtSchool`). Mark the fields **[MOBILE]** in `src/api/types`, and in the note to the future server (§7 Q9) |
| ✗ Statistics totals nobody saw (`e9f6941a`) | Nothing visible. Port only if the function is re-ported anyway |
| ✗ Import preview: empty panels of a file with nothing to show | `content/shared/import-panel.tsx` — check that a zero draws no block |
| Web only, not ported: parent's page `/s/[token]`, nginx, Telegram, backups, licence file, Prisma, middleware, page snapshots | The app shows none of them; the parent answers in a browser, the app only makes the message with the link → consent |

---

## 2. Changed, per screen

### 2.1 Overview — `src/screens/teacher/TeacherHomeScreen.tsx`, `home/overview-model.ts`

| Item | Now in the app | Target |
|---|---|---|
| A homework sent in time, its deadline passed, not marked | «просрочено» in «Требует внимания», red, counted as overdue | reason `review`, chip «на проверку · 3 номера» (`m.teacher.review.toReviewForms`, as now), rank after the overdue ones. The count is **numbers − solved**: a handed-in homework waits as a whole. It is counted in «просрочено» nowhere |
| Several homeworks of one student | the top one by overdue | an overdue one that was not sent stays above one that was |
| «не решено: {n}» | mobile text `m.teacher.home.notSolvedForms` | the site has its own now: chip `teacherHome.attention.redChipForms` «не решено · {n}», line `redForms` «{n} номер не решён / номера не решены / номеров не решено», pulse `pulse.redForms`. Delete the mobile string and the override in `attentionTexts`; `reviewChipForms` stays overridden |
| Empty «Требует внимания» | `attention.emptyText` | same key, text changed |
| «Дальше» on the lesson card | the port `laterLessonRows` has `today` | = (the site dropped the field, the app draws by it) **[MOBILE]** |

Phone and tablet alike: the feed is one column (99 §7.2). No new element on this screen.

### 2.2 Card, tab «Проверка ДЗ» — `card/review-tab.tsx`, `review-summary.ts`, `review-assignment-{card,panel}.tsx`, `homework-head.tsx`

| Item | Target |
|---|---|
| Deadline of a card | `homeworkDeadlineState(deadline, now, zone, completed \|\| handedIn)`: never red, never «просрочено» for a sent one; before the deadline it is also calm (no «осталось 2 дня») |
| The one element on the right of a row | after the deadline a sent one gives the kind `waiting`: «на проверку · N номеров», N = total − solved — the same figure as the overview. The order of kinds is unchanged: a lost mark is above it |
| Order of the homeworks | `homeworkAttentionRank`: a passed deadline gives 1 for a sent one, 0 otherwise (port) |
| «ИИ не проверил · фото {when}» (`m.teacher.review.aiNotChecked`, card and `review-photo-gallery.tsx`) | untrue for a student the AI may not check. When `aiConsent` is false: site's `student.photos.gallery.pending` «Ждут проверки»; with the AI allowed the text stays |
| Sheet «Изменить с ИИ» `homework-ai-edit-sheet.tsx` | the consequence line `students.review.aiEdit.note` leaves its `<Hint>`: always visible. Under the field `planner.lessonCompose.byNoteOnly` for a student without a consent (§2.4) |
| Dialog «Отменить ДЗ?» `cancel-homework-dialog.tsx` | the staying button is site's `students.review.cancelKeep` «Не отменять»; delete `m.teacher.cancelHomework.keep` («Отменить · Оставить» was read as two ways to cancel; English «Yes, cancel homework · Keep homework») |
| Hints ★ `students.review.expandHint` «Раскройте ДЗ, чтобы увидеть фото и номера.», ★ `aiMarksHint` «Проверка ИИ ставит отметки сама, поправить можно любую.» | one `<Hint>` line above the list, only when an active homework exists. Phone: both, joined by a space. Tablet: the second only — its homework is open beside the list. The second only when some homework of the list has a check |
| Report for the parent (PDF) | state «Сдано, ждёт проверки» is drawn by the server; the app only downloads. The mock's file is a sample |

After a mark: the student's bell gets a row (§3.5). Nothing changes on the teacher's screen.

### 2.3 Card, header and tab «Об ученике» — `TeacherStudentScreen.tsx`, `card/about-*.tsx`, `student-menu-sheet.tsx`

**The consent line** (→ consent for the state and its words; here the place). One block for every tab:

CORRECTION (100 R13): on **«Сводка» alone**, its first block; the other tabs have the two rows of «⋯» only. CORRECTION (100 R15): the button opens the share sheet (`send` /
`remind`); it copies and is called so only where there is none (web). The look is 100-contract §6.1, the menu §6.2; the table below is superseded.

| | Phone | Tablet |
|---|---|---|
| Place | first block of the page, above the content of the tab, under the segments; scrolls away with it | first block of the left panel |
| Form | one `ListCard` row: the text of `consentStateText`, at most three lines; under it one button, only while the parent has not answered: `consent.teacher.copyLink` «Скопировать сообщение» / `copyReminder` «Скопировать напоминание» | same |
| Answered, nothing to do | the text alone, `small`, muted, no card frame of its own | same |
| Rare actions | in the card's «⋯» (`StudentMenuSheet`), above the red one: «Выключить нейросеть» / «Включить нейросеть», «Отменить ответ родителя». No second «⋯» inside the block | same |

A press on the button copies the message and marks the link as sent; the toast is `consent.teacher.copied` «Сообщение скопировано — вставьте его в
личный чат с родителем.»; `copyHint` is a `<Hint>`. The three dialogs with their texts → consent (`offReasons`, `eraseNote`, `offNote`, `turnOnNotes`,
`cancelNote`, `cancelRestores`, `keep`): all their lines are consequences, none is a hint.

**«Об ученике».**

| Item | Target |
|---|---|
| «Резюме» without a consent | an old text stays readable while the server has it; «Обновить» is disabled and says why **in one line under it**: `students.about.portrait.noConsent` «Резюме не обновить: нейросеть этому ученику ещё не разрешена или выключена.» No text yet → the same line in place of the empty text, no button. No spinner and no poll. CORRECTION (100 R38): no text yet → no card at all, as on the site |
| Caption under the note (`about-profile-editor.tsx`) | without a consent `students.about.notes.visibilityNoAi` «Видят учителя, ученик — нет. Сохраняется само.»; not a hint (as now) |
| Figures of discipline «сдано / просрочено» | a homework sent in time and not marked is not overdue **[MOBILE]**: the site's own `buildStudentOverview` does not know it, §7 Q2 |

`students.about.notes.visibility` lines and the speed field are unchanged; the speed is still kept, it is only not sent.

### 2.4 «Подобрать с ИИ» without a consent — one rule for five places

Text (always visible, **not** a hint; it says what will happen): one student `planner.lessonCompose.byNoteOnly` «Сведения об этом ученике нейросеть не
получает и подберёт только по вашей просьбе. Напишите тему и уровень, а о самом ученике не пишите.»; several `byNoteOnlyFor` with `{names}` — only the
names it is true for. CORRECTION (100 R20): in all five places the line stands right **over** the field.

| Place (file) | Line stands | The wish is |
|---|---|---|
| «Новое занятие» → solo, mode ИИ (`planner/lessons/solo-lesson-form.tsx`; the card's «Составить» opens the same form) | above the wish field | required. The speed field is hidden |
| «Новое ДЗ» (`planner/drafts/draft-form.tsx`) | above the wish field | required unless the draft is made from a lesson (`sourceLessonId`): the topics come from the lesson then |
| Lesson board, sheet «Подобрать / Изменить» (`planner/lessons/ai-pick-sheet.tsx` from `lesson-board-view.tsx`) | under the field | required for a new pick and for an edit; not for «добавить ещё» |
| Draft board, the same sheet (`PlannerDraftBoardScreen.tsx`) | under the field | the same |
| «Изменить с ИИ» of an issued homework (§2.2) | under the field | required (as now) |

**[MOBILE]** the button says what is missing instead of going grey, as the app's forms already do («Поставить время», «Выбрать номера»):
★ `m.common.actions.writeWish` «Написать просьбу» / “Write the request” — a press puts the caret into the field. In a sheet it is the sheet's main button.

No refusal, no «почему нет ИИ», no link to the consents on these forms: the pick is open (O2). `aiUnavailable` (the AI is off for the whole school or the
limit is out) is unchanged and is shown instead of the line above, never together with it.

### 2.5 Lessons — board `planner/lessons/*`

| Item | Target |
|---|---|
| A solution accepted without a check (`submission-info.tsx`, `submission-review-sheet.tsx`) | site's `planner.lessonBoard.review.skipped` «не запускалась, отметьте номер сами» for every cause. Delete `m.planner.lessonBoard.checkSkipped` («…лимит ИИ … кончился»): the cause is not always the limit, and a teacher must not be told of a limit that is not there |
| Nothing else of the row changes | such a number waits for him («на проверку»), a «не решил» of his before it waits again |
| After an edit of a set without a consent | the result line reads the server's text; when a number he asked to take away stayed: `planner.common.keptWorked` «Остались в наборе: № 5, № 7 — с ними ученик уже работал.» |
| «убрать» of a number, spoken (`board-item-card.tsx:131`) | `planner.homeworkPlans.board.removeNumber` «Убрать № {n} из набора» |
| Signals `noSubmissions`, `submittedMarked` | = in the app (`board-logic.ts` rewrites them); the site only lost the text |
| Join requests: `schedule.board.joinRequestsHint` | new shorter text; it is a `<Hint>` in the app already |
| ★ hints `schedule.board.beforeStart`, `attendanceOrder`, hotkeys row | not ported: the app says the first in the lesson's facts line («Доска и видеозвонок с … · номера у ученика с …»), attendance is a sheet with named options, there are no hotkeys |

### 2.6 «Открытое занятие» — `open-lesson-form.tsx`

★ Under «Мест», when the field holds more than 11 **and** video calls are on for the chosen leader: `schedule.form.callSeatsForms` with `n = 11` —
«В видеозвонок помещаются 11 учеников». Plain `small` text, not a hint, not an error, does not lock the button. Same on a phone and a tablet. Where the
form learns whether calls are on: §7 Q7.

### 2.7 Students and accounts — `TeacherStudentsScreen.tsx`, `DeveloperAccountsScreen.tsx`, `students/*`, `developer/accounts/*`

| Item | Phone | Tablet |
|---|---|---|
| ★ Counter of consents: `consent.teacher.counter` «Родители ответили: {n} из {total}»; a caption `counterScope` only when the school has more students than are counted | one `ListRow` with a chevron, first under the toolbar, scrolls with the list; hidden when `answered ≥ total`, while a search or a filter is on, and on a filter that shows nobody | the same row at the top of the list panel |
| Press | `/teacher/students/consents`, for the developer `/developer/students/consents` → consent | same |
| Developer: tab «Ученики» only; not on «Учителя» | | |

**The window with the login and password of a NEW student** (`credentials-sheet.tsx`, `create-student-sheet.tsx`, `developer/accounts/create-account-*`):
(CORRECTION (100 R16): the message is a legal text — whole, never folded; the window is laid out by 100-contract §6.6: two rows in the pinned foot, «Скопировать» and «Поделиться» right
under the credentials.) Under the credentials one more block — caption `consent.teacher.messageTitle` «Сообщение родителю», the text of the message (at most six lines,
unfolded by a tap), `underAgeNote` «Если ученику нет 14 лет, выключите ему нейросеть на его странице.» (not a hint), button `copyMessage` «Скопировать для
родителя». On a phone the button is in sight without scrolling (the site's fix `8fe9cdbe`): it is the second wide button of the pinned
footer, `outline`, between «Скопировать» of the credentials and the row «Поделиться · Готово». Not shown for a new teacher, for a changed password and when the server gave no message. The two copies never merge: the
password goes to the student, the message to the parent.

| Dead keys of these screens | Replacement |
|---|---|
| `students.list.loginLabel` (5 places) | `students.credentials.login` «Логин» |
| `students.list.viewProgress` (2 rows, `accessibilityHint`) | drop the hint: the row is a button with a name |
| `students.directory.searchTeachers / searchStudents` | `students.toolbar.searchPlaceholder` «Имя или логин» (as on the student list) |
| `students.scope.tabsAria`, `tabWithCount` (`target-chooser.tsx`) | `students.toolbar.panelTitle` (same words); the count — ★ `m.planner.targets.withCount` «{label} · {n}». CORRECTION (100 §10): the existing `m.common.statuses.groupCount`, no new string |
| `students.detail.deleteStudent` (menu) | ★ `m.teacher.students.deleteStudent` «Удалить ученика» |
| `students.list.notices.studentDelete{,Missing}` | `students.accounts.notices.studentDelete{,Missing}`: one text for both roles, `teacher-students.ts:134, 1038` |

### 2.8 Schedule and calls

| Screen | Item | Target |
|---|---|---|
| `schedule/schedule-lead-sheet.tsx` | ★ `schedule.sections.canLeadHint` | not ported: the sheet says it already (`leadMeans`, `leadForGood`), so `schedule-logic.ts` passes no `otherHint` |
| `src/components/month-calendar.tsx:90` | `calendar.dayAria` is gone | the spoken name of a day is its date alone, then the counts as now |
| `calls/CallsListScreen.tsx:476` | mobile `m.calls.list.rule` | site's `planner.calls.hint` with `{due}` 30, `{overdue}` 45, in the same `<Hint>`; delete the mobile string |
| `calls/sheets/record-call-form.tsx:104` | `<Hint>` with `m.calls.form.attemptHint` | site's `planner.calls.attemptHint`, **always visible, only while «Не дозвонились» is chosen**; delete the mobile string |
| `calls/list/call-row.tsx`, `logic.ts` | — | ★ a student whose parent has not answered: «согласия ещё нет» (`consent.teacher.callsNote`) is the **last** part of the caption, muted, never a badge; said in the row's spoken line too. Not in the history and not in the form: the call is the moment to ask, the list is where he picks whom to call |

### 2.9 Topics — `src/screens/content/**`

| Item | Target |
|---|---|
| Line under «Создать тему» (`browse/create-hint.ts`) | order: a file is uploading → `hintUploading`; all filled → `hintReady`; files there, a field empty → ★ `hintFields` «Файлы загружены. Осталось заполнить название и номера.»; nothing there at all → ★ `hintAll` «Нужны название, номера и оба файла.»; else `hintTheoryLeft` / `hintHomeworkLeft` / `hintStart`. Only `hintReady` is a hint |
| Numbers field (`shared/numbers-field.tsx`) | `finalList` «Итоговый список: …» leaves its `<Hint>`: it is what will be saved. `numbersField.description` «Запятая, пробел, новая строка или диапазон через тире.» is a `<Hint>` under the field |
| Edit: the line that a chosen file waits for saving; warnings of an import; numbers without an answer | not hints: visible with the hints off |
| Answers (`m.content.number.latexHint`) | site's `topics.edit.answersDescription` «Формулы — в $…$, отдельной строкой — в $$…$$.»; delete the mobile string |

### 2.10 Handouts and PDF names

| Item | Target |
|---|---|
| Name **on the sheet** | made by the server: homework — none; handout — «Илья С.», two alike in a group «Анна Ко.», «Анна Кр.»; answers — full. The app prints nothing itself. The mock's sample `lessonHandout` holds no name, its `homework-1-page.pdf` neither (`scripts/build-mock-files.mjs:472`) — check, do not rebuild for this |
| Name **of the file** (`src/domain/lesson-pdf-name.ts`, `handout-file.ts`) | = «Занятие 22 декабря — Илья Смирнов.pdf»: a teacher's own file |
| Cut titles | `safeFileTitle` cuts through `storableText` (a halved emoji breaks a download): `src/domain/homework-pdf-name.ts:34` |

### 2.11 Developer — panel, journal, statistics

| Place | Target |
|---|---|
| «Настройки» (`panel/settings-tab.tsx`) | always visible: `retentionHint`, `checksKeptHint` (what is deleted). Other captions stay hints. New texts `maxPhotosHint` «После проверки можно приложить следующие. Без нейросети — до 30», `callsModeHint` |
| «Рассылка» (`broadcast-tab.tsx`) | `bodyHint` «Необязательно» always visible |
| Server monitor (`server-monitor-logic.ts:363–378`) | reasons of sources and nodes pass through ★ `availabilityErrorText` (§3.3): the interface language, unknown text as it is. Line 459 `incidents.at` → `incidents.from` |
| Settings with a model of another vendor | the server refuses and writes `legal.ai_vendor_mismatch`; the mock does not play it. CORRECTION (100 R25): they are **saved**, and the row is written as `server.error` — by the mock too (site `actions/developer.ts`) |
| Journal | title of an unknown failure in English from ★ `audit.eventTitles.*` (no entry → its code); a teacher's wish in the details in `planner.journal.quoted` «…»; `targetLabel` of a number with `common.numberSign` (`journal-detail-body.tsx:39`, `journal-logic.ts:270`); ★ actions of the consent and of the acceptance of the documents have titles → consent |
| Statistics | risk «N ДЗ просрочено» excludes the sent ones **[MOBILE]**, §7 Q2. No form change |

---

## 3. Added

Shared with `100-sync-student.md`, written once by the author of the shared layer: `teacher-marks`, `homework-attention`, `lesson-call`,
`notification-text`, the type and the mock rule of `homework-reviewed` with its test, `MAX_HOMEWORK_PHOTOS`, `month-calendar.tsx`.

### 3.1 Types — `src/api/types`

| Type | Change |
|---|---|
| `TeacherHomeworkAssignment` | ★ `handedIn: boolean` — some photo came by the deadline and no teacher has marked a number since; computed on every homework, read where the deadline matters |
| `TeacherStudentHomeworks` | ★ `aiConsent: boolean` |
| `StudentOverviewResponse` | ★ `aiConsent: boolean` (the reason of the disabled «Обновить») |
| `LessonNewFormModel`, `HomeworkPlanNewModel.members[]`, `LessonBoardParticipant`, `HomeworkPlanParticipant` | ★ `aiByNoteOnly: boolean` per student (the site sends lists of ids `aiByNoteFor`; §7 Q4) |
| `ParentCallStudentOverview` | ★ `consentPending: boolean` |
| `TeacherStudentsPage`, `AccountListPage` with `role: "students"` | ★ `consents: { answered: number; total: number; all: number } \| null` |
| the answers of `teacherStudents.createStudent` and `accounts.createAccount` | ★ `parentMessage: { text: string } \| null` beside `student` / `account`; null for a teacher |
| `StudentCardResponse` | ★ `consent` → consent. CORRECTION (100 R17, R23, R24): not here — `consent.getStudentConsent`, in memory only; `consents` is `{ answered, total } \| null`, «all» is `counts.all`; `parentLink: string \| null` in place of `parentMessage` |
| `NOTIFICATION_TYPES` | ★ `"homework-reviewed"` with params `{ title: string \| null; order: number; topics: string; solved: number; mistakes: number; unsolved: number }` |

No new staff **method** is needed here; those of the consent (turn off, turn on, cancel, mark the link sent, the page) → consent.

Error codes: ★ `noConsent` (409) of `requestStudentPortrait(id, true)`; ★ `legalRequired` (403, `apiCommon.legalRequired`) of **every** staff method,
files and PDF included → consent. ✗ `disabled` of a lesson hand-in. Limits: ★ `MAX_HOMEWORK_PHOTOS = 30` without the AI (the student file rules on it);
`LESSON_CALL_MAX_STUDENTS = 11` exists.

### 3.2 «Сдано» — one rule, `src/domain/teacher-marks.ts` (port 1:1)

`awaitsTeacherCheck(attachedAt[], deadlineAt, review)` = some photo at or before the deadline (or no deadline), and no review of a teacher or the photo
later than `review.seenUntil`. Read by: `attentionHomeworks` (`teacher-students.ts:295`), `assignmentDto` (`:199`), the top homework of
`getTeacherHome`, `scriptPortrait` (`:612`), the discipline figures and `overdueByStudent` of the statistics (`rules/statistics.ts:108`, §7 Q2). Put it into
`ctx.q` as ★ `q.isHandedIn(assignmentId)`; no member counts it itself.

### 3.3 Domain modules

| Module | Do | Tests of the site to port |
|---|---|---|
| `teacher-marks.ts` | ★ `awaitsTeacherCheck`, ★ `marksOnSentWork(marks, assignmentId, numberIds, attachedAt, referred)` | `teacher-marks.test.ts` (+2) |
| `homework-attention.ts` | `handedIn?`, rank 1; ★ `showsHandedIn({ handedIn, deadlineAt }, aiChecks, now)` (used by the student file) | `homework-attention.test.ts` (+2) |
| `teacher-attention.ts` | `handedIn?`, `awaitingCount` | `teacher-attention.test.ts` (+1, changed texts) |
| ★ `availability-errors.ts` | `availabilityErrorText` | `availability-errors.test.ts` |
| `person-name.ts` | ★ `splitPersonName`, `shortPersonName`, `shortPersonNames` | `person-name.test.ts` |
| `storable.ts` | ★ `clippedText`; use it in the cuts of `student-portrait.ts`, `lesson-plan.ts`; `storableText` in `homework-pdf-name.ts` | `storable.test.ts`, `homework-pdf-name.test.ts` |
| `lesson-call.ts` | ★ `seatsExceedCall(capacity, callsEnabled)` | `lesson-call.test.ts` |
| `lesson-plan.ts` | ★ `editSummary` beside the mock's texts (the site keeps it in the generator) | `planner-student.test.ts` (the rules of §3.4, on the mock) |
| `notification-text.ts` | ★ the case `homework-reviewed`; parts without zeros: «решено — 3, с ошибками — 1, не решено — 1» | `record-text.test.ts` (the app's `domain-record-text.test.ts`) |
| `audit-text.ts` | failure titles in the reader's language | `record-text.test.ts` |
| `platform-statistics.ts` | ✗ two functions (§1) | — |

Not ported: `personal-text.ts` (cuts names out of what goes to the model) — the mock sends nothing; the future server does it.

### 3.4 Mock: the AI without a consent — `src/mock/members/planner.ts`, `teacher-students.ts`

`consented` = ★ `ctx.ai.hasConsent(studentId)` — the consent alone (the site's `hasAiConsent`). `ctx.ai.mode(studentId, kind)` of the student's file also
reads the school's switches of the checks, so it must not decide a pick; rule 5 uses it. Read **when the job runs**, not when it was asked for.

1. **Candidates**: solved and already given numbers are taken out as now; from the rest every mark, deadline and «был на занятии» is wiped *before* anything
   is chosen by them. So no gap, no level of the class, no speed.
2. **Topics**: from the wish; else, for a draft from a lesson, the topics of that lesson; else all.
3. **Texts**: reason `NEW` only, no `gapComment`; summary speaks about the problems only.
4. **Edit**: a number the student has worked on stays; if it was asked to go, the summary is `keptWorked` with those numbers; what was to come in its place is
   not added (`62ae8640`).
5. **Hand-in on a lesson and on the board** while the check is off for the school **or** for him: accepted, `verdict UNCERTAIN`, `error CHECK_SKIPPED`, no
   daily share taken; a «не решил» before it waits again.
6. **Portrait**: not written; `requestStudentPortrait(id, false)` answers `{ pending: false }`, with `force` → `409 noConsent`.
7. A consent that goes while a job runs: the pick starts anew by rule 1, the portrait is dropped. What is erased then → consent.

### 3.5 Notice «Учитель проверил ДЗ» — `ctx.notify.homeworkReviewed(studentId, homeworkNumberId, assignmentId | null)`

| Rule | |
|---|---|
| Called | in `setNumberStatus` after `notify.teacherMarked` (`teacher-students.ts:1408`), with the homework it was marked in; `null` (marked from a lesson or the theory) → every homework of the student with the number |
| Row | one per homework, id `homework-reviewed:<assignmentId>`, user = student, href `/student/homeworks/<id>` |
| Counts | `marksOnSentWork`: only marks made in this homework after what was sent. `referred` = numbers whose **last** finished check said `UNCERTAIN`, with its time |
| No such mark left | the row is deleted |
| Same body as before | nothing is written and the bell is silent |
| Else | text and params new, unread again, `createdAt` = now, event `notifications-changed` |
| Homework cancelled | the row goes with it (`pruneHomeworkSubmitted`) |
| Name of the homework | «ДЗ 3 · Логарифмы» or its own title: the params builder of `homework-submitted` (`rules/homework-notice.ts`), shared |

Bell (`shell/notification-row.ts`, owner of the student file or shell): it is a result like `homework-checked` for `homeworkNews.isChecked`, opens the homework.
No journal row.

### 3.6 Deletion of a student — `src/mock/rules/student-delete.ts`

★ Besides today's rules: his homework **drafts** where he is alone are deleted; a held or individual lesson that stays with nobody else in it loses its own title
(→ the auto title, `autoTitle: true`) and `planParams`; the consent ends (→ consent). The dialog's lines are unchanged (§7 Q8).

### 3.7 Fixtures (one `FIXTURES_REVISION` bump for the whole sync, by its author)

CORRECTION (100 R33): the pupils are those of 100-contract §9 — sent in time and over: Артём (Анна's overview); without the AI: Лев; Анна's counter: 5 of 9.

At T0 no fixture homework is «сдано вовремя, срок прошёл» (measured on the test mock). Needed:

| State | Proposal |
|---|---|
| Student who has not allowed the AI yet, with 3 photos sent before a deadline that passed yesterday, unmarked | `usr_vera`-like new student with a homework of Анна: overview, card, statistics |
| The same after two marks of the teacher | bell row `homework-reviewed`; on another homework of the same student |
| AI turned off by a parent, with an old portrait erased | «Об ученике», note caption |
| Lesson hand-in accepted without a check, student without a consent, in the live lesson | review sheet |
| Draft and lesson with one student without a consent among two | the line with names, `keptWorked` after an edit |
| Calls: parents answered and not | caption |
| Counter: «Родители ответили: 5 из 7» for Анна; all answered for Ольга's empty list → hidden | |
| Journal: an unknown server failure read in English; a monitor check with each reason | |
| Handout of two «Анна К…» | not a fixture: test of `shortPersonNames` |

---

## 4. Texts

### 4.1 Dictionary after `npm run sync:i18n -- /home/user/web_shetya` (measured in a copy: 256 keys added, 101 removed, 36 Russian texts changed, 166 English only)

New staff keys used: `students.about.portrait.noConsent`, `students.about.notes.visibilityNoAi`, `students.review.{expandHint,aiMarksHint,cancelKeep}`,
`planner.common.keptWorked`, `planner.lessonCompose.{byNoteOnly,byNoteOnlyFor}`, `planner.calls.hint`, `planner.devPanel.status.server.errors.*` (6),
`planner.journal.quoted`, `schedule.form.callSeatsForms`, `topics.createForm.{hintAll,hintFields}`, `audit.eventTitles.*` (20),
`notifications.homeworkReviewed.*`, `apiCommon.legalRequired`, `consent.teacher.*`.
New, not used on staff screens: `planner.lessonBoard.live.hotkeysRow`, `schedule.sections.canLeadHint`, `schedule.board.{beforeStart,attendanceOrder}`.

Changed Russian on staff screens, taken as they come: `teacherHome.attention.{redChipForms,redForms,emptyText}`, `teacherHome.pulse.redForms`,
`students.review.statusRed`, `students.lessons.{description,composeHint,howSolved,emptySet}`, `students.compose.description`,
`students.createForm.autoPlaceholder`, `planner.planErrors.setFull`, `planner.lessonBoard.{row.submittedAt,review.skipped}`,
`planner.homeworkPlans.createForm.dailyMinutesHint`, `planner.devPanel.settings.{maxPhotosHint,callsModeHint}`, `schedule.board.joinRequestsHint`,
`topics.view.materialsDescription`, `topics.viewNumbers.emptyHint`, `topics.edit.{replaceHint,answersDescription}`, `topics.createForm.fileHelper`.

### 4.2 Removed keys the app still reads: 37 type errors, each with its way out

Staff ones are in §1, §2.5, §2.7, §2.8, §2.11. The rest:

| Key → file | Way out |
|---|---|
| `topics.importPanel.{done,doneSkipped,overwriteLabel,overwriteWarning,apply}` → `content/shared/import-panel.tsx` | ★ `m.content.importPanel.*`, old words verbatim |
| `planner.common.lessonForms` → `schedule-lessons.tsx:361` | `planner.statistics.hours.lessonsForms` (same words) |
| `planner.common.nothingFound` → `StudentTheoryScreen.tsx` | student file; ★ `m.common.nothingFound` «Ничего не нашлось» |
| `whiteboard.conditions.put`, `call.leader`, `lessonSubmissions.disabled` (screen) | board, call and student files. «Ведущий» = `schedule.form.teacherLabel` |
| `common.noDate`, `students.accounts.notices.rateLimited` | only in tests: `domain-dates.test.ts:112`, `mock-rules.test.ts:788` — take another key |

### 4.3 Mobile strings: go · stay · new

| Go (the site has the words now) | Stay | New (ru / en) |
|---|---|---|
| `m.teacher.home.notSolvedForms` · `m.teacher.cancelHomework.keep` · `m.planner.lessonBoard.checkSkipped` · `m.calls.list.rule` · `m.calls.form.attemptHint` · `m.content.number.latexHint` | `m.teacher.review.toReviewForms` («Needs review» of the site was misread by the test people) · `aiNotChecked` (AI allowed) · `m.planner.schedule.{leadMeans,leadForGood}` | `m.common.actions.writeWish` «Написать просьбу» / “Write the request” · `m.common.nothingFound` · `m.content.importPanel.*` · `m.planner.targets.withCount` · `m.teacher.students.deleteStudent` «Удалить ученика» / “Delete student” |

### 4.4 English

The site reread its English: «problem» for a number everywhere, «problem file» for the homework file, counts as “{n} correct”, periods “Last 7 days”, “Signed in”,
straight apostrophes. The dictionary brings it; the app's own strings of the same words follow: `src/i18n/mobile/{teacher,planner,content,stats,developer}.ts`,
English half — «number» meaning a problem → «problem», curly apostrophes → straight ones (8 lines of `src/i18n/mobile` have them). A check: no `’` there.

---

## 5. Checklist

1. A homework with photos before the deadline, passed and unmarked: overview says «на проверку · N номеров», the card says the same N, neither is red, «просрочено» counts nothing.
2. The same with photos only **after** the deadline: still overdue.
3. The teacher marks one number: the card and the overview go to the usual rules; the student has one unread row «Учитель проверил ДЗ», «… : решено — 1».
4. The same mark again: the row is not raised. Another mark: the row is new and unread. Every mark taken off: no row. The homework cancelled: no row.
5. A mark set in a lesson before anything was sent does not make a row.
6. «не решено · 3» in the chip and «3 номера не решены» in the line; English “3 not solved”.
7. Without a consent: all five places of §2.4 show the line with the hints **off**, the main button is «Написать просьбу» while the field is empty and puts the caret there; a draft from a lesson can be started with an empty wish.
8. With a consent none of them shows anything new.
9. A pick without a consent never says «Пробел», never names a level of the student; with two students only the names it is true for.
10. An edit that asks to remove a worked number: «Остались в наборе: № …», the set is unchanged by its replacement.
11. «Об ученике» without a consent: «Обновить» is disabled with its line, no spinner; the note says «Видят учителя, ученик — нет».
12. The consent line is on every tab of the card, once; rare actions are in the card's «⋯»; there is no second «⋯».
13. The counter row: hidden when all have answered, during a search and a filter; the developer has it on «Ученики» only.
14. New student: both copies in sight on 375×667 without scrolling; no block for a teacher and for a changed password.
15. A lesson hand-in with the AI off is accepted; the review sheet says «не запускалась, отметьте номер сами».
16. «Мест» 12 with calls on: the line; 11 — none; calls off — none.
17. Calls: «согласия ещё нет» is last in the caption; the attempt line stands only at «Не дозвонились», also with the hints off.
18. Create a topic: each of the seven lines in its state; «Итоговый список» with the hints off.
19. Developer: «Необязательно», the two lines about deletion with the hints off; the monitor's reasons in English.
20. A deleted student: his drafts are gone, a held lesson with him alone is called by its subject, the wish of the pick is not in its details.
21. `rg "m\.(teacher\.home\.notSolvedForms|calls\.list\.rule)" src` and the other keys of §4.3 «go» find nothing.
22. `npm run typecheck`, `npm run lint`, `TZ=Europe/Moscow npm run test` clean; `npm run test:visual` once, after the last area (96 R44); new states go into `tests/visual/screens.mjs` as lines.

---

## 6. Tests

Ported with the modules: §3.3. New:

| File | Holds |
|---|---|
| `mock-teacher-handed-in.test.ts` | checklist 1, 2 on overview, card, «Об ученике», statistics: one figure |
| `mock-homework-reviewed.test.ts` (one with the student's file) | 3–5, a referred number, the cancelled homework, the reader's language |
| `mock-planner-no-consent.test.ts` | 7–10 and §3.4 rules 1–4, 7 |
| `mock-lesson-hand-in-without-ai.test.ts` | §3.4.5, also from the board |
| `mock-student-delete.test.ts` (+) | §3.6 |
| `teacher-card.test.ts`, `calls-logic.test.ts`, `content-browse.test.ts` (+) | the words of §2.2, §2.8, §2.9 |

Existing tests that fail **only because of the new dictionary** (22 of 4311, measured in a copy; change the expected text, not the rule):
`developer-server-monitor-logic` (2), `domain-dates`, `domain-platform-statistics` (2), `domain-record-text`, `domain-solution-check-student-view`,
`domain-teacher-attention` (4), `i18n` (the section `fileSize` is gone), `lesson-number-picker-logic`, `mock-developer`, `mock-rules`, `mock-student-study`,
`mock-student-work-homework` (2), `mock-student-work-lesson` (2), the last-lessons counts in English, `teacher-home`.

---

## 7. Questions for the contract author, with a proposal

| # | Question | Proposal |
|---|---|---|
| Q1 | One word for a homework that was sent and waits | The student's file (`100-sync-student.md` §2.0) takes the site's «сдано, ждёт проверки» for a homework and leaves «{n} у учителя» for a count of numbers: agreed. The staff side says neither: for the teacher the same state is work for him, «на проверку · N номеров», as on the site after the deadline |
| Q2 | The site forgot the sent homework in «Об ученике» (discipline) and in the statistics' risk «N ДЗ просрочено» | The app excludes it in both: O3 says «nowhere», and two figures about one student would argue. **[MOBILE]**, worth telling the site |
| Q3 | Import into an existing topic: gone from the site's panel, its API still takes `topicId` | Keep; move the texts. The app's editor has no other way to fill a topic from a file |
| Q4 | Consent on DTOs: lists of ids as on the site, or a flag at the student | A flag at the student (`aiByNoteOnly`): no screen joins two lists |
| Q5 | `aiConsent` in three DTOs or one shape | `aiConsent: boolean` everywhere; the full state only in `getStudentCard` |
| Q6 | The consent line on a phone costs 60–100 pt above every tab | Full block while the parent has not answered or the AI is off; one muted line otherwise. Not foldable |
| Q7 | (CORRECTION (100 R30): `LessonTargetChooser.callsEnabled` for the teacher himself, `AccountTeacherRow.callsEnabled` for the one the developer picks) How the open-lesson form learns that calls are on for a leader (the developer picks one from `accounts.listAccounts`) | ★ `callsEnabled: boolean` in the response the form already reads for its leaders; for a teacher — from `LessonNewFormModel`. Never from settings on a screen |
| Q8 | The deletion dialog says nothing of the drafts and titles that go | Leave it so, as on the site: they are not what a teacher would miss |
| Q9 | Fields the site no longer sends (§1) | Keep in the types with a `// [MOBILE] not sent by the site since 353c6d2b` note; the server route for the app must send them |
| Q10 | Hints not ported: `canLeadHint`, `beforeStart`, `attendanceOrder`, hotkeys | As proposed: each is said by an existing element |

---

## 8. Clean-up commits that change behaviour

| Commit | What was wrong | The app |
|---|---|---|
| `863a49fd` | portrait poll goes on after leaving the tab | has not: `about-portrait.tsx` stops on `cancelled` |
| `863a49fd` | preview of a replaced import file overwrites the new one | has not: the fields are locked while it is read |
| `863a49fd` | a cancelled upload resets the next | has not: `use-upload-slot.ts` counts its runs |
| `6c46b557` | a second filter takes off the first; a PDF preview goes on loading | the filter: does not apply, it is state and not an address. The PDF: `FileService` has no cancel, nothing to see with the mock; a note for the HTTP client |
| `e7de0658` | the timer of the last «убран» toast hides the next early | has not: a toast is owned by its state, its effect clears its timer (`cleared-mark.tsx:36`, `use-draft-board.ts:115`) |
| `62ae8640` | an edit adds a replacement for a number that stays | has it for a set without a consent (new, §3.4.4); with a consent the mock never removes such a number |
| `2828030e`, `0272bb36` | a halved emoji or NUL breaks a save and a download | has the cut in `homework-pdf-name.ts:34`, `lesson-plan.ts:302, 334`: §3.3 |
| `b5d1b19a` | the journal falls on a repeated address parameter | has not: every parameter goes through a parser (`routes.ts:744`); a test with an array is worth adding |
| `0e986c2e` | drafts, titles and wishes about a deleted student stay | **has it**: §3.6 |
| `3b03a57d` | a lesson hand-in is refused while the AI is off | **has it**: §3.4.5 |
| `dd82dc01`, `e378d117`, `0931381e` | a homework sent in time is overdue, or drops out of the attention | **has it**: §3.2 |
| `0cc490ba` | a limit is named when the AI is not allowed | **has it**: `checkSkipped`, §2.5 |
| `c5a51a26`, `dbf72b40` | «Подобрать ИИ» leads to a closed form | does not apply: taken back by O2 |
| `be2a4beb` | four small failures of the server (photo deleted twice, realtime slot, orphan file, log) | server only |
| `e9f6941a`, `30e06552`, `f2129f25`, `0a8592d9`, `1cebf6a5`, `c5cf49db`, `877df40b`, `14c9d236`, `cc58e3ec` | fields, queries and texts nobody reads | no visible change; the keys are §4.2 |
| `2c5549b6` | dead branches of the pages, `?error=constructor` in an address | does not apply |
| `4dca29f1`, `ff30ac4a` | one renderer of a PDF | server only |
| `66ab6fd8`, `465cffcd` · `389f0ec7`, `b018f951`, `de016cab` | whiteboard · hand-in, call, photos | board file · student and call files |
