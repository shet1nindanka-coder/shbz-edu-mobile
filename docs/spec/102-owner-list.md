# 102 — The owner's list of 02.01.2027

The owner read `docs/qa/itog.md` after the ten rounds of the test people and said on 02.01.2027: «Делай ДЗ и мелочи» — question 6 of the
twelve (one homework for several pupils) and every item of «Хватит твоего „да“». This file says exactly what each of them is.

Precedence: `102` > `101-sync-contract` > … **Only for the points it names**: where an item cancels an older decision of the owner, that one
decision falls and nothing beside it. Everything else of the syncs and of the ten rounds holds.

An item marked ★ is a word or a rule shared with the site. The app has it now, the site will follow: `src/lib/i18n/**` and the ported
functions are never edited for it — a text goes to `src/i18n/mobile/<area>.ts`, a rule is a `[MOBILE]` function beside the port. §4 is the list for
the site.

Numbers of the items are those of the reports (`docs/qa/round-NN.md`, «Нужно твоё решение»): 4.10 is round 4, item 10.

**AS BUILT** in an item — where the finished app differs from the text over it, and why; there the note wins.

---

## 1. Rulings — where two items meet, and where an item is not done to the letter

These win over the text of an item in §3.

| # | Ruling |
|---|---|
| R1 | **Nothing of the list is silently narrowed.** Where the wording would have done harm the nearest form was taken, and the owner is told: 1.10, 2.9, 5.7, 9.13, 4.5, 4.4, 1.13 (below) |
| R2 | **1.10: the first homework of a topic never has a number** — «ДЗ · Логарифмы», then «ДЗ 2 · Логарифмы». Not «while it is the only one»: that would rename the first one on the day the second is given («Вы мне имена переставили!», round 9). **One name everywhere**, the rows of «дз» included: the bare topic there, proposed in §3, is NOT taken — one list would mix «Логарифмы» and «ДЗ 2 · Логарифмы», and a row and its page would be called differently. So `HomeworkCard` gets no `inHomeworks` |
| R3 | **2.9: only an old RED is hidden**, number by number, until somebody has judged the number after this homework was given (`markedBefore`, from the mock). Green and yellow stay: they are counted, and «1/3» must stay true |
| R4 | **9.13: a sheet holds ten numbers.** A part is sent when `open > 10 × photos`. It is the PUPIL's rule alone (`homeworkWait`); `ctx.q.isHandedIn` stays the only judge for the staff, the statistics and the report. A part-sent homework is not «settled», so 1.8 puts it among the overdue, it stays in «Мои занятия и ДЗ» (4.11) and its day is red — by itself, without a second rule |
| R5 | **9.12 and 2.9 are one function** (`homeworkHints` / `marksOrigin`): a homework whose only old marks are hidden has no origin to explain, and «Отметки ставит автопроверка…» comes only under the three conditions of 9.12 |
| R6 | **«He has handed in nothing yet»** is one pure function, `hasHandedInNothing` (`src/domain/first-hand-in.ts`), for 9.12 and 1.4. `useFirstHandIn` keeps its name and reads it |
| R7 | **10.8** hides «Решение проверит учитель» only once photos are with the teacher. Before the hand-in it stays: with the AI off it is the one thing that says who will look (9.12 relies on it) |
| R8 | **4.9 against «over»**: a day of the neighbour month loses its fill and its weight and keeps its coloured dots; a day that is over has muted dots too. Never one look for two meanings |
| R9 | **1.9**: the lists of «Расписание» leave nothing out, for every role. On a tablet today's lessons then stand in both panels; that is what the owner said yes to. The next walk of the test people asks about it |
| R10 | **4.5**: a lesson of today that is over goes to «Прошедшие занятия» — but not while its whiteboard is still open (an hour after the end): in that hour the homework is given and the marks are corrected, and behind thirty coming lessons and a fold it would be lost. `todayOrder` of `src/domain/schedule-days.ts` is shared with the schedules and is NOT changed |
| R11 | **4.4**: said once. A day that is all his has the word in the line under the date; «Вы ведёте» stands in the rows of a mixed day and of a day of one lesson |
| R12 | **1.13** is a `<Hint>`: it explains. New pupils have the hints on (1.4) |
| R13 | **3.3**: the end is said wherever the length of ONE lesson was; a lesson finished early has no end as long as that end is ahead (`endedEarly`, round 10) |
| R14 | **2.11** is not shared with the site (it draws no glyph at a mark); the star in `itog.md` was a mistake |
| R15 | **10.9 and the A4 sheet** («так и оставить»): nothing to build. 98 O3 is narrowed: the calm state of a call has no word and no chip, the day of the last call stays. The question of 101 R6 is answered: the sheet stays the whole width |
| R16 | **10.3**: 30 is the setting of the demo school, not a new default. On the real site the owner raises it himself in the panel |
| R17 | **One bump**: `FIXTURES_REVISION` 12 → **13**, once, by SHARED |
| R18 | **Client**: still 13 members, 147 methods, 44 screens. Changed shapes: `markedBefore?` on a pupil's homework numbers (list and page), `HomeworkPlanListItem.studentNames`, `getLiveLesson(opts?: { lessonId? })`, the meaning of `getPlatformSchedule().counts` (the whole drawn grid), the meaning of the names in a call for a pupil. Navigation: `planner.lessonNew` takes `day`, `student.lesson` takes `lesson` |
| R19 | **One read of the live lesson**: every `useQuery` of `getLiveLesson` goes through one `liveLessonQuery(...)`; a test greps that nobody writes his own `queryFn` for it |
| R20 | A defect found on the way, fixed with the list: «Накладка по времен/и» torn inside the word in the staff's schedule at 768 pt |

---

## 2. Who owns what while it is built

SHARED first (two authors at once: S1 the components of every schedule, S2 domain, mock, types), then the areas at once, each in its own files only; then 4.14
is joined to the schedule and the overview.

---

## 3. The items

Places with file and line are of commit `00e8ee5`. Texts are `ru | en`.

### 3.1 One homework for several pupils

#### 2.1 — One homework for several pupils

One tap for one student stays as it is. Others are added INSIDE the form. Same for teacher and developer, in both themes (tokens only).

A. FORM OPENED FOR ONE STUDENT (`?studentId=`: from the chooser, from his card, from «Такое же ещё ученику»)
1. Right under his name stands `Button variant="outline" size="md" leftIcon="plus"`, at its own width at the left: «Ещё ученику». On a phone it is in the same card, on a tablet in the left panel. It is NOT shown when the form comes from a lesson (`sourceLessonId`): there the lesson's participants are the choice.
2. It opens a `BottomSheet` «Кому ДЗ», a new `DraftStudentsSheet`, sibling of Screen in every return of DraftForm, built as `RecipientsSheet` (src/screens/developer/panel/recipients-sheet.tsx): search field «Имя или логин», tabs «Избранные / Все ученики» exactly when the chooser has them, `CheckRow`s, «Показать ещё» by 30.
   - Data: `getLessonTargets`, same query rules as the chooser.
   - Whoever was ticked when the sheet opened stands first. Rows do not move while ticking.
   - A tick works at once. Footer: «3 ученика» at the left, «Готово» at the right. Closing in any way keeps the ticks.
   - At 30 ticked the other rows are disabled and the footer says the site's `apiPlanner.homeworkPlans.tooManyStudents` («Не больше 30 учеников за раз.»).
3. From two students on, the form looks as after a lesson: `CheckRow`s with avatar, name and login of a namesake, in their own card above (phone) or at the top of the left panel (tablet). «Ещё ученику» is the last thing in it. Untick = not given. The one-student row with «Сменить» is back when only the first is left.
4. State: the route keeps ONLY the first student. The others are `others?: {id, name, login}[]` of the kept form `HomeworkDraft`, so a turn, another page or a closed app loses nothing. `isBegunHomework` counts a non-empty `others` as begun. «Продолжить: Вера, Кирилл, Саша» with the `users` circle instead of an avatar; the press opens the first student's form. A seed from another screen clears `others`.
5. Deadline, minutes and wish are one for all.

B. AI («Подобрать ДЗ»)
One draft, and the AI picks a set for each. Whose consent is missing is named over the wish as today (`AiByNoteOnly names`). An empty wish is asked for when at least one TICKED student needs it. Each added student's `aiByNoteOnly` and marks come from his own `getHomeworkPlanNewForm({ studentId })` (useQueries, the same key as the form's).

C. BY HAND («Собрать черновик»), two or more ticked — also after a lesson
The grid stays without coloured marks. Marks of the ticked ones are read by the same useQueries, only in manual mode for a lesson. On a card, the first that applies:
- counted for ALL ticked → locked, folded under «Уже засчитаны (n)», reason «Уже засчитан всем»
- counted for SOME → can be picked, note «Вера не получит: уже засчитан»
- in a homework ahead of some → note «Уже в ДЗ: Вера, Кирилл»; when all have it, it goes under «Уже заданы»
Exactly one ticked → the locking rule of one student. The grid opens on the first student's own topic (`useStudentNumberFacts(first)`). It is a skeleton until the reads answer or fail, at most 1.5 s as now.

After `createHomeworkPlan` with `numberIds` for 2+ students, and before the page opens (`leaveCountedOut`), the app takes the counted numbers out of the sets of those who have them: `getHomeworkPlanBoard` → for each participant with counted items `saveLessonItems(planId, participantId, rest, [], known)`. A failure here is silent: the draft then says it itself, as today. So «Выдать всем (3)» gives all three.

D. MAIN BUTTON, first missing step first
Nobody ticked → «Выбрать ученика» (opens the sheet; after a lesson it says «Отметьте учеников галочкой» in the grey notice and scrolls to them) → «Поставить срок» → «Выбрать номера» / «Написать просьбу» → «Подобрать ДЗ» / «Собрать черновик». Never grey without a word.

E. LATER SCREENS
- Draft page, «Выдать всем (n)», «Выдать» in the sheet, the answer with names, «Отменить»: unchanged.
- «Черновики ДЗ», row of several: title = the names as in the answer («Вера, Кирилл, Саша», from the fourth on «… и ещё 2»); caption = own title or topic · deadline, exactly as the row of one. Right side unchanged («1/3», spinner). Spoken: the title, all full names, deadline, state. AS BUILT: an answer without `studentNames` (of an older build on the disk, of the site) leaves the draft's title alone.
- Tablet panel head of a draft of several: the draft's own title («ДЗ · Логарифмы») and the deadline, because the names are the rows right under it.
- «Такое же ещё ученику» stays in a draft of one, and its form has «Ещё ученику» too.

**Words**

- `m.planner.draftNew.oneMore`: Ещё ученику | One more student
- `m.planner.draftNew.who`: Кому ДЗ | Who gets it
- `m.planner.draftNew.nameOrLogin`: Имя или логин | Name or login
- `m.planner.draftNew.pickStudent`: Выбрать ученика | Pick a student
- `m.planner.draftNew.tickStudents`: Отметьте учеников галочкой | Tick the students in the list
- `m.planner.draftNew.skipsOne`: {name} не получит: уже засчитан | {name} won't get it: already counted
- `m.planner.draftNew.skipsMany`: {names} не получат: уже засчитан | {names} won't get it: already counted
- `m.planner.draftNew.countedAll`: Уже засчитан всем | Already counted for everyone
- `m.planner.draftNew.inHomeworkOf`: Уже в ДЗ: {names} | Already in homework: {names}

**Edges**

- The first student (of the route) is unticked and others stay: he remains an unticked row, the homework goes to the others. When only he is left he is ticked by himself, as now.
- A student is added while a number that is counted only for the first was locked: it becomes pickable with «Вера не получит…». When the others are removed it is locked again and drops out of the picked ones (the filter at draft-form.tsx:134-135).
- Everything picked is counted for one of them: `saveLessonItems` with an empty list is allowed, his row says «номеров пока нет», the button counts the others («Выдать всем (2)»), and the press lists him: «Набор пуст — добавьте номера» (checked in the mock).
- The read of an added student's marks failed: no note about him. The clean-up after creating still works, because it reads the draft's own statuses.
- An added student was deleted meanwhile (404 on his read): he leaves the list. The server drops unknown ids anyway.
- The teacher's daily AI share is smaller than the number of students: the server refuses ALL picks, the draft exists, every row is red. Same as after a lesson today; the plan error says why.
- The answer to create was lost: lists are read again, nothing is sent twice, as now.
- An old kept form without `others` stays valid (optional field). Empty `others` is stored as absent, so an untouched form is still «empty».
- Two full namesakes: login on the check row, in the sheet and on the draft page. In the list row both full names stand, as in the answer to «Выдать».
- Kirill is in Vera's begun form and the teacher opens Kirill from his card: that is his own, separate form.
- AI switched off: only the manual way; «Ещё ученику» works the same.
- A tablet is turned while the sheet is open: the sheet and the ticks stay (sibling of Screen, state in the kept form).

**API, mock, navigation.** One new field: `HomeworkPlanListItem.studentNames: string[]` — full names of the draft's students, in the order of names. `soloStudentName` stays. Mock: one line in `listHomeworkPlans`. Nothing else changes: `createHomeworkPlan`, `getHomeworkPlanNewForm`, `getHomeworkPlanBoard`, `saveLessonItems`, `issueHomeworkPlan` are used as they are. No new method, error code, route parameter or limit. No FIXTURES_REVISION bump: stored rows do not change.

#### 10.6 — ★ Thirty minutes a day in «Новое ДЗ»

The field «Минут в день» of «Новое ДЗ» opens with 30: phone and tablet, teacher and developer, for one student, for several and after a lesson.

1. New constant beside the port: `/** [MOBILE] What the form offers; the site's 60 came to forty numbers a week (owner 02.01.2027). */ export const OFFERED_DAILY_MINUTES = 30;` in src/domain/homework-plan.ts. `DEFAULT_DAILY_MINUTES` and the limits stay 60: that is what the server takes when nothing is sent.
2. It is used in `draftFormStart` (after the minutes of the seed and the remembered ones), in `clampDailyMinutes` for garbage, and in use-draft-board.ts:314.
3. A set made by hand sends `dailyMinutes` too (the value the form holds, 30 or the remembered one). The server takes and stores it already, so a later AI pick of that draft is not counted by 60. The comment at buildDraftInput changes; `onSuccess` still tells the AI way by `numberIds === undefined`.
4. What the teacher sets is remembered as now. The range 15…240 and the step 5 stay.

No new words on the screen.

**Edges**

- A begun form with 60 in it from before the update keeps its 60: the teacher's form is not changed behind his back. It goes within 7 days.
- An untouched old form is not kept at all, so it opens with 30.
- Drafts that already exist keep their own minutes on the server.
- A deadline tomorrow: 3–5 numbers instead of 7–10. The number asked for in the wish («6 номеров») is still stronger than the minutes.
- «Такое же ещё ученику» carries the minutes of that homework, not 30, when the app remembers them.
- AI off: the field is not shown, nothing changes.

**API, mock, navigation.** none. `dailyMinutes` is already optional in CreateHomeworkPlanInput and is read for both ways; no mock rule and no fixture changes.

### 3.2 The pupil's homework

#### 1.8 — ★ Overdue first

[MOBILE] in `splitHomeworks`, `sortHomeworksForStudent` untouched. 1) «дз», phone and tablet, both themes: «Активные» = ALL overdue ones that are his to do, the freshest first -> ahead, nearest first -> without a deadline -> what waits for the teacher (`useWaitingHomeworks`) last, as now. Look of a row unchanged (red «просрочено 9 дней», «можно сдать»). A tablet opens the first row, i.e. the overdue one, unless he had one open. 2) The red line «Просрочено: N» over the list is REMOVED (with `hiddenOverdue`, `overdueRef`, its style): they are on top and red themselves. 3) «Обзор», 4 rows: overdue first, but at most TWO of them while something of his is ahead: shownLate = overdue.slice(0, max(2, 4 - number of his other ones)); then the nearest ahead, no deadline, waiting, cut to 4; then up to two with an unsent photo, as now. So the nearest deadline is always on the first page. 4) The red row «Просрочено: N» of «Обзор» stays, only while an overdue one is not among the rows (from three on). Its press: «дз» on «Активные», page at its top, the overdue rows lit for `freshMark` (`askForOverdue` stays; `showLate` = setLit + scroll to top, the branch «one -> open it» goes). 5) `numberPlace` keeps today's order. AI on / ask / off: no difference.

**Edges**

- A deadline passes while the list is open: the row goes up to the overdue ones on the next minute of `useServerNow` (today it goes down). The homework open on a tablet stays open (`pick`).
- Due exactly now = still ahead; one minute later overdue: unchanged (`isHomeworkOverdue`).
- Overdue but «сдано, ждёт проверки», or only a mistake in the statement left: not overdue for him, stays at the end.
- Overdue only because of one red number: first too, with its own word «перерешать · просрочено 2 дня».
- Everything overdue (3+): «Обзор» shows up to 4 of them, no «Просрочено» row when all fit.
- Five and more overdue (the year-old school has 3 at most): on «дз» today's row may slip under the edge; «Обзор» still has it among its four.

#### 1.10 — ★ A homework without «ДЗ 1»

[MOBILE], one rule in src/domain/auto-title.ts: **the first homework of a topic has no number, never**; from the second on «ДЗ 2 · Логарифмы» as now. Both functions, `orderInTopic <= 1` and no own title: with a topic «ДЗ · Логарифмы» («Homework · Logarithms», several topics «ДЗ · Логарифмы, Дроби»), without one «ДЗ» — built from the site's own template with an empty {n}, so no new dictionary key and every caller above changes at once, staff, bell, reminder and PDF alike. Given a second one, the first KEEPS its name: nothing is renamed under anybody. One name everywhere, the rows of «дз» included (R2). Page of a number: for the first one use the quoted form that exists, «Задан в ДЗ «Линейные уравнения»» / «Был в ДЗ «…»» (`inNamedHomework`, `wasInNamedHomework` with the topics as the name). Question before a cancel: when the renumbered ones begin with ДЗ 2, the new words below; else as now.

**Words**

- `m.teacher.cancelHomework.renumberFirst (only ДЗ 2 follows)`: ДЗ 2 этой темы станет первым, без номера. | Homework 2 of this topic becomes the first one, without a number.
- `m.teacher.cancelHomework.renumberFromFirst (ДЗ 2 and more follow; {from} = «2–6»)`: ДЗ {from} этой темы станут на номер меньше, ДЗ 2 — без номера. | Homework {from} of this topic move down by one; Homework 2 loses its number.

**Edges**

- Literally as worded («while it is the only one») the first would be renamed «ДЗ 1» the day the second is given: round 9 complains of exactly that («Вы мне имена переставили!»), and it would need the count of homeworks in five answers and in the params of the bell; old rows, PDFs and what the teacher has written to the pupil would keep the other name. The nearest form without the harm is «never a 1».
- Two of one topic: «ДЗ · Логарифмы» and «ДЗ 2 · Логарифмы»: told apart (Игорь, round 2).
- First one of the topic has the teacher's own title, the second none: «Подготовка к контрольной» and «ДЗ 2 · Логарифмы», as now.
- First one cancelled: «ДЗ 2» becomes the first and loses its number; the question says so before.
- Topic removed / unknown: «ДЗ» alone.
- English lead «Homework» is 8 letters: `isLead` (< 10) keeps it with the topic.

**API, mock, navigation.** none. The stored Russian snapshots in the fixtures' bell (`body`) change with the template: covered by the one common FIXTURES_REVISION bump.

#### 2.9 — A new homework without old red

Rule: **in a homework of the pupil an old «не решено» is not shown until somebody has judged the number after this homework was given.** Only RED is hidden; green and yellow stay: they are counted, there is nothing to solve, and hiding them would make «1/3» untrue. Per number, not «until the first photo»: else at the first hand-in of № 204 the untouched 207 and 211 would turn red as if in answer to his photo (the complaint of Даша, round 10). The server says which: new field `markedBefore` (below). `homework-detail` derives `shown = numbers.map(n => n.markedBefore ? { ...n, status: null } : n)` and gives `shown` to: NumbersOverview (bar, tiles, row order, spoken breakdown), «Все номера», the choice of the open number (`pickFocusNumberId`, `resultFocusId`), the card (no mark, no word, spoken «не отмечено»), `marksOrigin` / `homeworkHints`, `reviewLines`; raw statuses go on to the records, `leftToTeacher`, `checkSummary`, verdicts. So a fresh homework is grey, in its own order, «Осталось 3 из 3», «0/3». If one number is already green: its tile is green, «Осталось 2 из 3», «1/3». The line «Отметки — с прошлых работ» stays only when a green or yellow old mark is shown. The mark comes back red when: the check of this homework says «неверно» for it; a teacher marks it, on paper too; a lesson or another homework after this one judges it; the teacher has looked at the photos of this homework (then a red he left is his word, as the list already treats it). Row in «дз»/«Обзор»: no «перерешать» for such a number. Phone and tablet, AI on / ask / off alike. Staff unchanged.

**Edges**

- All three old red: grey tiles, no hint about marks; the line about how marks are set follows item 9.12.
- A check runs or a photo is attached: the old reds do not come up meanwhile (today `photosCount > 0` would end «untouched»).
- The check leaves it «Проверит учитель»: neutral tile with the outline of waiting.
- The teacher marks red by paper, no photo: shown at once — a rule without the server field would have hidden his mark; that is why the field is needed.
- Teacher adds to an old homework a number that became red after the homework was given: shown red; rare and true.
- Every number green from before: «Все номера решены / Сдавать ничего не нужно», unchanged.
- Field absent (an older server): as today, nothing hidden.

**API, mock, navigation.** NEW [MOBILE] optional `markedBefore?: boolean` in `HomeworkSummaryDto.numbers[]` and `StudentHomeworkNumberDto`. True when status === RED and the last judgement of the number (newest of `statusChangedAt` and the newest ProgressStatusEvent with `requestedStatus !== null`; neither known = old) is before `assignment.createdAt`, and no teacher has reviewed photos of this homework (AS BUILT: `seenUntil` is after the homework was given **and** a photo of it was there to see by then — a mark made from no card counts for every homework with the number, so `seenUntil > 0` would have called every old red of a teacher «looked at»). AS BUILT, in the app: a number the phone remembers as «неверно» of a check of this very homework stays red, whatever the server says (`foundWrong`). The event is needed because «неверно» over an existing red does not move `statusChangedAt` (src/domain/progress-policy.ts: `unchanged`). Everything for it exists on the site (`statusChangedAt`, `ProgressStatusEvent`). Mock rule in `ctx.q`; fixtures have such numbers.

#### 9.13 — ★ One sheet of forty numbers is not «сдано»

[MOBILE] in `homeworkWait`. A sheet holds at most ten numbers: `NUMBERS_ON_A_SHEET = 10`. open = totalNumbers - solvedCount. **A part is sent** when photosCount > 0 and open > 10 × photosCount: one photo of 11 and more open numbers, two of 21 and more, of forty — up to three photos. Otherwise everything is as now: one photo of 10 is «сдано». Order of the rule: completed / check runs / photo on the phone -> null; all left to the teacher by the AI -> word alone (there the numbers are known); **part -> null**; then the rest. What the pupil sees without the AI: row «1 фото у учителя, до пятницы, 20:00», the first part muted and not bold, the deadline in its own colour: yellow on the last day, red «просрочено 2 дня» after it, sent in time or late. It stands among what is his to do (by item 1.8), counts in «Просрочено: N», the diamond of the day is red, never green. Page: headline «Осталось 40 из 40» with the deadline beside it in its colour; under the bar, muted, «1 фото у учителя» (instead of «без отметки: …»); the short overdue line of 10.8; the button «Добавить фото» as the main one (mint) while a part is sent; «Сдано сегодня, 16:42» over the photos stays: it is about them. With the AI on, never started, deadline passed: part -> no «сдано», the row says «фото не сдано · просрочено …» as it did before the deadline, the button «Сдать на проверку · 1 фото». Teacher: unchanged — «на проверку · 40 номеров», not overdue while his look is awaited, because there it is his move; after his marks it is overdue as now. `q.isHandedIn` is not touched. Both themes, phone and tablet alike.

**Words**

- `m.studentWork.list.partSentForms`: {n} фото у учителя (три одинаковые формы) | {n} photo with your teacher / {n} photos with your teacher

**Edges**

- He really put 12 short answers on one sheet: he reads «1 фото у учителя», which is true, and sees the day open; nothing says «не всё сдано». One more photo ends it. The border of ten is generous on purpose.
- 40 numbers, 31 counted, one new photo: open 9 -> «сдано».
- Photos already looked at are counted too (the list has one figure): then the word «сдано» comes a little early, as today.
- Part with the teacher and one more on the phone: «не все фото сданы» stays first.
- Teacher has looked at all: `photosReviewed` -> «перерешать» / «можно досдать», as now.
- Before the list of homeworks has come «Расписание» may say «сдано…» for a moment (it does not know the photos). Accepted: the list is one cache entry with «дз» and «Обзор».
- The AI allowed again after a part was sent without it (`sentWithoutAi`): the same words, and the button «Включить и проверить…» rules stay.

**API, mock, navigation.** none (`totalNumbers`, `solvedCount`, `photosCount` are in every answer that needs them). No fixture needed: tests/people/year.ts has the big open homeworks; a unit and a native case build their own.

#### 5.7 — ★ The question goes when it is finished

A draft while he writes, a question when he has finished. 1) Pause of 650 ms: the text goes to the queue as a **held** entry (`held: true`): on the disk, sent to nobody, skipped by `flush`, by the retries and by the sign-in. 2) It is released and sent when: the field loses the focus; another number or page takes its place (unmount, and `useScreenFocused()` false — a page pushed over it does not always blur); the app goes to the BACKGROUND (not at iOS `inactive`: a banner or the control centre is no end); or 60 s without a key while the app is in front (`NOTE_IDLE_MS`). 3) Nothing is lost: killed in the middle, the held entry is read at the next start as an ordinary waiting one and goes by itself. 4) Under the field, left: while it is held «Учитель увидит, когда допишешь»; right: nothing (no «Сохранено», it would read as «отправлено»). Sent: «Сохраняем…», then «Учитель видит этот вопрос» + «Сохранено» as now; without a connection «Сохраним при подключении» as now. A question that was sent and is being changed: the teacher keeps the old text until the new one is finished. Emptied: deleted at the same moments, then «Вопрос удалён · Вернуть». 5) «Заметка для себя» (reaches === false) keeps the old saving at a pause: nobody else reads it. Phone and tablet, homework card and number page alike. AS BUILT: a draft is released by the editor that wrote it, or by the blur of either field — any other end of the second editor (its page lies under the one he is writing on) would send a piece. HONEST LIMIT: a call in the middle of a word still sends the piece (the app is in the background). Holding it back there would leave a finished question of everybody who writes and closes the app on the phone until the next day; that is the greater harm. What goes away is a piece at every short pause.

**Words**

- `m.student.note.draft`: Учитель увидит, когда допишешь | Your teacher will see it when you finish

**Edges**

- Two editors of one number: both follow the held entry; the blur of either sends the newest text.
- A request for the older text is in flight when he types on: the newer one replaces the entry as held; the answer of the old one must not take it away (`isStillSame` by `updatedAt` already guards) and must not send it.
- Back to the text the server has: the held entry is discarded.
- Session expires while he types: unmount -> ordinary waiting entry of its owner, goes after he signs in.
- Sign-out: the question counts it, then it is deleted, as now.
- `429`: fewer requests than today; the wait works as now.
- A hardware keyboard / web: focus stays for long -> the 60 s rule sends.
- Spaces only: nothing to send.

#### 10.8 — ★ Shorter lines

(1) New text of `m.studentWork.homework.overdue`, the same place and rule (overdue, not done, not «сдано», no check running), still no <Hint>: it names a consequence. (2) `HomeworkByTeacher` is drawn only BEFORE the hand-in: nothing attached, or shots lie on the phone alone and nothing is with the teacher. Once a photo is with him (`attached > onPhone`) or all is left to him, the block is not drawn at all; its state `sent` goes. The card then begins with «Фото ко всему ДЗ» and «Сдано сегодня, 16:42»; the accessible name of that line becomes «Сдано сегодня, 16:42. Фото отправлены, учитель их видит. Когда проверит, придёт уведомление.» (`byTeacherSent`). The same when only a part is sent (9.13): «1 фото у учителя» says it. (3) Nothing to do. Phone and tablet, both themes; with the AI on the block is not there anyway.

**Words**

- `m.studentWork.homework.overdue`: Ещё можно сдать, учитель увидит, что позже | You can still submit, your teacher will see it was late

**Edges**

- Photos with the teacher and one more on the phone: no block; «Ещё не сдано» over the new one says the rest.
- Why there is no AI (`whyParent`, `whyUnderAge`) is said only before the hand-in — already so.
- Teacher has looked and something is left: the block was hidden already (`isReviewed`).
- The homework sent late, «после срока»: no overdue line, as now.
- 320 pt: (1) is two lines instead of three.

### 3.3 Numbers, marks, the overview

#### 1.7 — ★ «Условия пока нет»

One rule, statementPlace(number) → 'text' | 'pdf' | 'none' (trim the text first), replaces conditionInPdf in sync-model.ts. For 'none' the pupil reads ONE line in the very place of the statement: variant small, color label, no panel, no icon, not a <Hint>, the same in both themes, on phone and tablet, with the AI on / ask / off.

Two forms, chosen as for a broken formula. ASK form «Условия пока нет, спроси учителя»: the number is unmarked or red AND somebody hears him. CALM form «Условия пока нет»: the number is counted (green or yellow), or it is set nowhere, so the teacher does not see its note.

Places. Homework card: ask when status is null or RED, else calm; the row «Спросить учителя» right under it is the way to do it. Page of a number: ask by the existing canAsk (number-card.tsx:126), else calm. Lesson card: ask while the number is his move (`todo`), else calm.

On the lesson the app first has to know whether the topic has a PDF. When the current item has no statement, read studentStudy.getNumberDetail(item.number) (same query key as the page of the number, enabled only then). It answers tasksFile → the same pressable row «Условие — в PDF заданий темы» as in a homework; no file → the new line; still reading or failed → nothing, as today.

«Реши в тетради и сфотографируй…» is not shown under a number without a statement (homework and lesson). The button «Сдать фото» stays as it is: the teacher may have given the problem on paper. Test ids: number-no-condition, number-no-condition-{number}, lesson-no-condition-{number}.

**Words**

- `m.common.math.noStatementStudent`: Условия пока нет, спроси учителя | No statement yet, ask your teacher
- `m.common.math.noStatementCalm`: Условия пока нет | No statement yet

**Edges**

- A statement of blanks only counts as none (lesson-item-card.tsx:171 tests truthiness today: trim it)
- A topic with a tasks PDF keeps the PDF row, never the new line
- Set nowhere: «Условия пока нет», then «Сейчас не задан: в твоих ДЗ его нет». No «спроси учителя», nobody would hear it
- The homeworks are not read yet on the page of a number: canAsk counts as true, the line may lose its second half a moment later, exactly as the broken-formula line does today
- The teacher adds the statement later: the read after the realtime event replaces the line
- The solved number of a done homework: calm form
- Offline on a lesson: the PDF is not known, nothing is claimed

**API, mock, navigation.** none. The lesson reads the existing studentStudy.getNumberDetail; no new field and no fixture change (310, 508 and 124 are there)

#### 9.12 + 3.9 + 4.16 — «Отметки ставит автопроверка…» until the first check

The line is shown only while ALL of this is true: (1) nothing of his homework has ever been handed in (useFirstHandIn: no homework has a check in any state, none has photos a teacher looked at, and with the AI off none has photos), read from listHomeworks, no new field; (2) here something is still to be handed in; (3) nothing better is said of the mark. Once it is gone it does not come back.

Homework page (phone and tablet panel): under the numbers, AI on or ask → the site's text «Отметки ставит автопроверка по фото, учитель может их поправить.»; AI off → nothing, the card below says «Решение проверит учитель». Condition: firstHandIn && !isCalm (isCalm = on its way, waits for the teacher, nothing of it is his, or done; homework-detail.tsx:666). Overdue → only the overdue line; marks of earlier work → only that line, as today. homeworkHints(overdueOpen, marks, explains): the third argument becomes `explains`, default false.

Page of a number (phone and tablet): only when the number is unmarked or red, and stands in an unfinished homework or in the lesson that is on with canSubmit, and there is no check, no lesson word, and everything is read (isRead). AI on or ask → statusHint; AI off → statusHintTeacher «Отметки ставит учитель.» A number that is set nowhere, a counted one, one of a done homework: no line. With a mark and nothing to explain the card is the mark, its word and, for yellow, its meaning.

«Ask» counts as «the AI will check», as everywhere (100-sync-student §0). Move the predicate to a pure function, hasHandedInNothing(response) in src/domain/first-hand-in.ts (false when `available` is false); the hook and item 1.4 use it. Mark the rule [MOBILE].

**Edges**

- Only lessons were checked so far, no homework yet (Полина in the fixtures: 21 counted, no homework check): the line stands in her first homework until its first check. The server's lists do not tell a lesson check, and for a homework it is still true
- A first check that failed counts as a check: he has seen how it goes, and its own words say what to do
- He presses «Сдать на проверку» for the first time: the line goes together with «Проверяется…», one change, not two
- The list of homeworks is not read: nothing is claimed; it is in the phone as a rule, the overview reads it
- The teacher cancels the only checked homework: the line may come back for the next one, harmless
- A number set nowhere has «Сейчас не задан…» or «Отметка — с занятия или от учителя» alone
- The first hand-in also has «Реши в тетради и сфотографируй» on the number's card: two different facts, one visit

#### 2.11 — Another glyph at a yellow number

YELLOW becomes lucide `check-line`: the check of a solved number with a line under it. Semantic name `checkLine: 'check-line'` in the group «number statuses» of scripts/build-lucide-icons.mjs, STATUS_ICONS.YELLOW = 'checkLine'. Same sizes (16 on tiles and lines, 20 in the search), same colours (theme.status.YELLOW.text), both themes, both roles, every place above at once, because all of them read STATUS_ICONS.

It reads «решено, но с пометкой»: a check means counted, the line says «not clean». Green is a bare check, red a cross; on the black selected tile, where there is no colour, the line alone tells yellow from green. rotateCcw stays in the table for «Сбросить» only.

I rendered 26 candidates on the real tiles (16 px, light, dark, selected tile) and beside «верно, но не с первого раза»: pictures in /tmp/claude-0/s/064864649834/scratchpad/icon-try/try.png and two.png.

**Edges**

- Selected (ink) tile: the check with a line in white, told from the bare check
- A tile with `solvedBefore` keeps the muted bare check: «решён раньше», no clash
- A dense row of four on a small phone: the glyph is as wide as before, 16 px, no number is cut more than today
- A tile whose check runs, or whose photo has not gone, keeps its ring or cloud
- Colour-blind pupils: three shapes, check / check over a line / cross

#### 7.16 — The sum in «Мой прогресс»

The same muted word at the right of the title gets the figure: «засчитано 10». Sum = green + yellow over ALL topics of getProgressTopics, also those behind «Показать ещё». Same place, size (small) and colour (textMuted, tabular) as the word today, phone and tablet, both themes, with the AI on, ask or off.

It goes on naming the column: «засчитано 10» over 5/8, 3/6, 2/9. No «из», no percent, no second line. When the sum is 0 (red marks only) the bare word «засчитано» stays: zeros are not written.

With a figure in it the text is read aloud as it stands; with the bare word it stays hidden. Without a topic there is no text, as today. ProgressCard gets a prop `total`; the page counts it with a pure countedTotal(topics) in home-model.ts. The teacher's side does not change: he reads the same ten as «решено 6, с ошибками 4».

This cancels «у заголовков карточек нет счёта» (23.12.2026) for this title only; say so in the comment of ListCardTitle.

**Words**

- `m.student.home.progressTotal`: засчитано {n} | {n} done
- `m.student.home.progressColumn (unchanged, for a sum of 0)`: засчитано | done

**Edges**

- Six topics of twenty on a phone: the figure is of all twenty, more than the visible rows add up to; «Показать ещё 14» under them says why
- Large font: the title wraps first, the figure does not shrink
- A number whose mark the teacher cleared leaves the sum at the next read
- Bind the figure to its word with a no-break space
- Кирилл in the fixtures has exactly 10: take him for the native test

#### 5.6 — ★ Honest words about the flame

AI on or ask, and something is left to hand in (`asks`): «Реши новый номер — огонёк загорится» (streak 0) / «Реши новый номер — огонёк не погаснет» (streak > 0), in the week card and in the newcomer's card. AI on or ask, nothing left to hand in: «Реши номер на занятии — …», unchanged, it is true. AI off: the two lines of the teacher, unchanged.

The hint under the week card: «Огонёк — дни подряд, когда засчитан новый номер».

Rule of the flame itself does not change. The site's texts stay in the generated dictionary; flameTexts takes its two AI texts from m.student.home instead of dict.student.weekly (only keepAliveTeacher and igniteTeacher are still read from there). No text about the flame is added to the result of a check. Phone and tablet, both themes: the same line in the same place, now one line instead of two.

**Words**

- `m.student.home.igniteNew`: Реши новый номер — огонёк загорится | Solve a new problem — your streak lights up
- `m.student.home.keepAliveNew`: Реши новый номер — огонёк не погаснет | Solve a new problem — your streak stays alive
- `m.student.home.streakHint (changed)`: Огонёк — дни подряд, когда засчитан новый номер | The flame counts days in a row with a new problem counted

**Edges**

- A red number solved at last also lights the flame: «новый» does not say it, but promises nothing false
- A yellow one solved again in a homework stays yellow: no flame, as the line says
- Number solved again on a lesson: the flame lights although the number is old. More than promised, never less
- A newcomer without one mark: everything is new to him
- The line is gone as soon as one number is closed today, as now

#### 1.4 — Hints on for a new pupil

Who is new: a STUDENT who has done nothing yet, by two reads the app makes anyway: no homework of his was ever handed in (hasHandedInNothing of listHomeworks, item 9.12) AND he has not one mark (getProgressTopics is empty). Not the age of the account: a login may lie for a month before the first sign-in.

When: a small keeper <NewcomerHints /> in ShellEffects, for the role STUDENT only. It asks the storage once per session: is there NO stored value of shbz-hints, and has this user not switched the hints off on this phone before? If so it waits for both reads, and if he is new it stores and applies 'on'. One moment: the overview is drawn from the same two reads, so nothing moves under the finger (his overview has no hint line yet).

After that it is an ordinary stored choice. The hints stay on until he switches them off in the profile; they never go off by themselves. Lines that disappear without a press are «пропало», and the line that annoyed Артём for a year is gone by 9.12.

Explicit off is remembered: the switch stores 'off' as today, and the user's id goes into a small list shbz-hints-refused (JSON array of ids, the last 20); switched on by hand, it leaves the list. So on a shared phone, where a change of owner erases the value, he is not offered them again.

Teacher and developer: never, default off. Pupils who use the app already: one who has chosen keeps his choice; one who never chose and has a check or a mark keeps «off»; one who never chose and has done nothing yet gets them, he is new by the same rule. First sign-in with an issued password is the plain case: no stored value, no work, hints on. No text, no window, no toast about it.

**Edges**

- Brother and sister on one phone, both new: each gets the hints again after the change of owner; the one who refused does not
- A pupil with two years of work installs the app: off
- He is given the hints and then hands in his first homework: they stay on
- No connection at the first start, nothing in the cache: nothing is decided, the next start decides
- Storage that cannot be read: nothing is offered; a failed write: on for this run
- The teacher's phone with hints on, the pupil signs in: reset first, then the rule for the pupil
- The homeworks table is missing (`available: false`): not decided
- The switch pressed before the reads have come: the stored value is asked again right before writing, his press wins
- The consent window at the entry stands over the page: no conflict, the hints are under it

**API, mock, navigation.** none. AuthenticatedUser.createdAt exists but is not used; no fixture change (Тимур and Вера are new by this rule)

### 3.4 «Расписание»

#### 4.9 — ★ Pale days of the neighbour months

All roles, phone and tablet, both themes. (1) Every drawn week is whole: seven days, Monday first. NO row is added for it, so a month is as high as before (4-6 rows) and nothing jumps. (2) New pure file src/domain/calendar-weeks.ts [MOBILE]: `calendarWeeks(month, { fromKey?: string | null, atLeast?: number }): string[][]` - day keys of all weeks that have a day of `month`; `fromKey` and `atLeast` are for 4.10. Both builders map the keys to cells; a cell gets `outside: boolean` (not of the shown month). `null` cells disappear. (3) Look of an `outside` day: figure `bodyMedium` / `textMuted`, NO fill even with something on it, its dots as they are (solid, ring, red, green in their own colours, full ink). It differs from a pupil's `past` day, whose dots are muted too. Today keeps its ring and the picked day is dark also when `outside`. (4) A tap on such a day picks it and DOES NOT turn the month: the day is dark where the finger is, its panel opens under the grid. A second tap on the next day therefore hits what was aimed at. (5) One rule for the panel: it stands under the grid while the picked day is among the DRAWN days (was: of the shown month). (6) One rule for arrows of the day, «Ближайшее - …» and links: the month turns only when the new day is not drawn; then to the month of that day. (7) Teacher: older lessons are asked by the first DRAWN day (`gridFrom < reach`), not by the 1st. (8) Developer: `counts` cover all drawn days, from the Monday of the first week to the Sunday of the last; until the real server does so the neighbour days simply have no dot.

**Edges**

- January 2027 ends on a Sunday: no trailing days, and no extra row is added; the pupil has the fourth row by 4.10, staff turn the page
- Days before the teacher's/pupil's reach (`scheduleReach`): no dot, as in the month itself; the panel says «Занятия здесь видны с …»
- Today is 30 Dec and January is shown: 30 Dec stands in the first row with its ring (or dark) and its panel may hang there - true, because the day itself is seen in the grid. This keeps Полина's rule of round 4 («под «Декабрь 2027» висело 28-е 2026») in its sense
- Screen reader: the label is the full date already («2 января, занятий: 1, Твоё занятие»); `gridAria` stays
- 320 pt: the cell stays 34.6 x 44 (measured), as every other day

**API, mock, navigation.** No new field. Meaning of `PlatformScheduleResponse.counts` changes: lessons per day of the whole drawn grid of `month` (first Monday - last Sunday), not of the month alone. Mock `getPlatformSchedule`: take the span of `calendarWeeks(month)` in place of `monthSpan`. No fixture.

#### 1.13 — What the dots mean

One line under the last week, inside the grid's padding, over the soft floor of the day. It is a `<Hint>`: it explains, so it obeys the switch; together with 1.4 (hints on for a new pupil) those who asked for it see it at once, and an old hand with the hints off gets no extra line. What stands in it: mark + word, in this order, 13 / muted, 12 pt between them, wraps between the items, never inside. PUPIL: ● «твоё занятие»  ○ «открытое»  ◆ (red) «срок ДЗ». TEACHER: ● «вы ведёте»  ○ «другие». DEVELOPER: no line, he has one kind of mark. An item is there only when the loaded schedule has such a thing at all (any own lesson; any lesson of others that is not over — AS BUILT, of the staff: also one that is over, its day has the ring; any deadline) - counted on everything loaded, not on the shown month, so the line does not change its height while months are turned. Nothing of the three - no line. Same on a tablet and in both themes (the marks have their grid colours). Hidden from a screen reader: every day says it. Measured at 320: one line, 26 pt with its gap; in English two lines.

**Words**

- `m.common.schedule.legendOwnStudent`: твоё занятие | your lesson
- `m.common.schedule.legendOpen`: открытое | open to all
- `m.common.schedule.legendDeadline`: срок ДЗ | homework due
- `m.common.schedule.legendOwnTeacher`: вы ведёте | you lead
- `m.common.schedule.legendOthers`: другие | others

**Edges**

- A newcomer with rings only: one item «○ открытое» - exactly Вера's question
- A pupil of an open lesson he has signed up for has a solid dot: «открытое» is only said of the ring, and every lesson a pupil sees that is not his IS open (getSchedule gives open or own ones)
- The grey and the green diamond are not named: the row of the day says «выполнено», «сдано, ждёт проверки»
- The figure of 9.7 needs no word: it stands at the dot

#### 9.7 — ★ How many lessons a day has

A small NUMBER beside the mark, from two lessons on; one lesson is the bare dot («1» is not written). Measured at 320 pt (cell 34.6): dot + figure + red diamond = 27.6, fits; three dots + diamond = 37.2, it comes out of the day's fill on both sides. So not dots. What it counts is what the mark says: PUPIL - at the solid dot, how many lessons of HIS OWN the day has; the ring of others has no number (they are not his load, and ten of them with a diamond would not fit: 35.1). TEACHER - at the solid dot how many HE leads; on a day without his own, at the ring, how many there are. DEVELOPER - at the ring, all lessons of the day. Look: 11 / 600, line height 12, the ink of its dot (muted in a day that is over, `tabActiveText` in the picked one), 3-4 pt after the dot; then the diamond. The row of marks is 12 high in EVERY cell, also an empty one (was 8), the cell stays 44: otherwise the day's figure stands 3 pt higher in the cells with a number (seen in the probe). Above 99 - «99». Phone and tablet, both themes.

**Words**

- `m.common.schedule.ownManyStudent`: твоих: {n} | yours: {n}
- `m.common.schedule.ownManyTeacher`: вы ведёте: {n} | you lead: {n}

**Edges**

- Spoken: «17 декабря, занятий: 6, твоих: 2, ДЗ: 1, Есть невыполненные номера»; with one own lesson the old words stay («Твоё занятие»)
- Own and others' on one day: the solid dot with the number of his own; the others are heard and seen in the day
- OS font 1.3: figure 14 pt, dot + figure + diamond about 31 of 34.6 - fits
- Cancelled or finished lessons: as the panel of the day counts them, no new rule
- A teacher's older months: the number from «Занятия» (`withOlderMarks` adds up)

**API, mock, navigation.** none (the developer's `counts` are numbers already)

#### 4.10 — The pupil's calendar begins with this week

PUPIL, PHONE (width < 768) only. (1) While the month of today is shown, the weeks before the current one are folded away: the first row is this week. Under it all weeks to the end of the month, and never fewer than FOUR rows: on 28 Dec the next weeks of January follow, pale as in 4.9. So the needed week is always on top, the card keeps nearly one height all month, and a month ahead is in sight. `calendarWeeks(month, { fromKey: todayKey, atLeast: 4 })`. The title is the name of today's month, as now. (2) The way back costs no new element: ‹ of the month shows first what was folded away, the whole month from its 1st (title and arrows stay where they are, the rows come under them); the next press turns to the month before. In the first week nothing is folded and ‹ turns at once. While something is folded ‹ is spoken «Показать начало месяца». (3) Unfolded it stays until «Сегодня», a second press on «расписание» in the dock, or leaving the page (AS BUILT: until the section is opened anew, by the dock or a link; «Назад» from a homework uncovers the page as it was left). «Сегодня» is therefore also shown while the month is unfolded. › from the month BEFORE into today's month shows it whole (days 7-13 must not be skipped); ‹ from the month AFTER shows it folded. (4) The picked day is always in sight: a link, «Ближайшее - …» or ‹ of the day that leads to a folded week unfolds the month. (5) The arrows of the DAY stay under the finger then: new `hold()` of `useDayPanelReveal` - before the step the top of the panel is measured, after the layout the page is moved by the difference, without animation (it also cures today's jump when the month turns from 5 to 6 rows). (6) `cardKey` of `useDayRoom` gets the folded state. (7) The skeleton draws as many rows as the phone will. TABLET (pupil) and STAFF: the whole month as now - the grid stands at the top of its panel, and the staff go back to past days all the time. A tablet split to a phone's width folds by the same rule; the picked day and the unfolded state live in the page and stay.

**Words**

- `m.student.schedule.monthStart`: Показать начало месяца | Show the start of the month

**Edges**

- 1-6 December: nothing is folded, five rows as today
- February 2027: four rows, no row is added
- Midnight from Sunday to Monday: the first row goes by the clock tick; the picked day is today
- The picked day is in a past week, he leaves and comes back: folded to today? No - a picked day stays picked while the app runs, so the month opens unfolded with it; «Сегодня» is one press
- iPad turned in the middle: see (7)
- Screen reader: the first focusable day is this week's Monday; the button before it says how to get the rest

#### 1.9 — The picked day stays in the lists

The lists never leave anything out, for every role, on a phone and on a tablet: pressing a day changes the day panel and nothing else on the page. «Мои занятия», «Можно записаться», «Можно вести», the developer's list and «Мои прошедшие занятия» are whole, also for today. So `withDayFolded`, `besidesDay`, the day rows of `DayElsewhereRow`, `dayPlace`, `onShowDay`, `showPastOfDay`, `toDay`, `nothingElse` and the words dayAbove / dayBeside go away. `DayElsewhereRow` keeps one use, the line «Твоих занятий впереди нет» (rename it `ListRemark`). The staff's list is drawn whenever a lesson is ahead, also when all of them are in the picked day. The developer's rows of the answered day are put back in their place by `withAnsweredDay`, which stays (AS BUILT: the list is cut at the portion, or its length would change with the pressed day). «Можно записаться» keeps its first four rows and «Показать ещё {n}».

**Edges**

- On a tablet the lessons of today stand in both panels at once. Саша complained of that in round 7 and of the missing ones in round 1; five people said the second. The owner's yes decides; on the page of a tablet this is the one thing to look at again with people
- One lesson has two rows with the same testID (`schedule-lesson-…`): tests must look inside `schedule-list` or `schedule-day-panel`, most do already
- The developer: between a press on a day and the answer the list still has the previous answer's rows - as now, nothing is folded, so nothing jumps
- A screen reader hears the same lesson in two places, each time with its day in the list

**API, mock, navigation.** none (the developer's `upcoming` keeps its rule «except those of `day`»)

#### 4.11 — Deadlines in «Мои занятия»

PUPIL, phone and tablet. The own part of the list has his lessons ahead AND the homeworks that are still his to do, mixed by time. WHICH: the deadline is ahead, it is not done, and its row does not say «сдано, ждёт проверки» (`settled`). Not there: done ones (nothing to do), those wholly with the teacher (not his), overdue ones (the list is what is ahead; they are first in «дз» by 1.8, red in the month, and on top of this page when nothing else is due). A check that runs stays, with «Проверяется…». ORDER: by the instant; at one minute the lesson first. THE ROW, one component for the list and for the day panel: left column - the day as in 6.1, then «до 23:59» in the bold line of the time, no third line (AS BUILT: in a day's panel with homeworks the column of every row is 72, `withDue`: in 64 «до 23:59» would be cut); name «ДЗ 2 · Квадратные функции» (up to 3 lines), under it the topics of a named one, then the state alone («фото не сдано», «новое», «Проверяется…»; nothing when there is nothing to say - the deadline stands at the left); right «0/2». In the panel of a day also «выполнено», red «просрочено 2 дня», «сдано, ждёт проверки · после срока», as now. A press opens the homework. TITLE of the part, only where a title is today (others' lessons beside it): lessons alone - «Мои занятия»; with homeworks - «Мои занятия и ДЗ»; homeworks alone - «Сроки ДЗ». NO OWN LESSON AHEAD but open ones (phone): «Можно записаться» stays above the month, and his homeworks are a card of their own under the month, without a title; on a tablet both parts are in the one list. AI on / ask / off: the same rule; without the AI a sent one is `settled` and leaves the list.

**Words**

- `m.student.schedule.mineAndHomework`: Мои занятия и ДЗ | My lessons and homework
- `m.student.schedule.homeworkOnly`: Сроки ДЗ | Homework deadlines
- `m.common.schedule.until`: до {time} | to {time}
- `m.common.schedule.dueBy`: до {time} | by {time}

**Edges**

- Two rows of one homework on a page (top card, list) - as with the next lesson: the card says «что дальше», the list «что есть вообще» (round 1)
- The deadline passes while he looks: the row leaves the list with the clock tick and is «просрочено» in its day
- The list of homeworks has not come: rows without the state words, as in the panel now
- English title 215 pt at 320: two lines, allowed
- Six deadlines of one day: six rows, the day said once
- 9.13 (one sheet of forty is no «сдано») changes `settled`: such a homework then stays in the list by itself

**API, mock, navigation.** none: `getHomeworkDeadlines` has all of them

#### 6.1 — The day once

Every role, phone and tablet, every list of many days of «Расписание». The day is drawn only when the row right above it IN THE SAME PART is of another day, or there is none. The next ones of that day show the time and the end alone; their column keeps its 88 pt, so all names stand on one edge. A new part says the day again. «Можно вести» may go back to an earlier day: there it is written again, because only the row above is asked. A row of a homework (4.11) counts as a row of its day. «Показать ещё» goes on by the same rule. `ScheduleRowTime` gets `inList?: boolean` (the width) beside `day?: string` (what is drawn). Every row still BEGINS its spoken name with the day. Hairlines stay as they are.

**Edges**

- A day longer than the screen (seven lessons, about 550 pt): its name may be scrolled away, the next day's name is still clearly another one. Accepted by the owner's variant
- «Сегодня» turns into yesterday at midnight: recounted by the clock tick
- The same hour twice («18:00» / «18:00»): only the first has the day
- A far date «Сб, 15 ноября 2025» takes two lines in the first row only

#### 3.3 — ★ «до 18:25»

Every place that shows a length of ONE lesson shows its end. (1) Time column of every schedule row, all roles: «18:00» / «до 19:00» (13, muted). (2) `useLessonWhen`: «завтра, 16:00–17:00» in place of «завтра, 16:00 · 60 мин» - page of the lesson, panel of «Занятия», window of somebody else's lesson. (3) Card of a lesson in the student's card, where its title is the time: «Пт, 18 декабря, 18:30» / «до 19:30 · 5 учеников». (4) Spoken names say the end in the same words; the pupil's window goes on speaking the length as well. The end is the one of the timetable. A lesson finished before its time has NO end anywhere as long as that end is still ahead (`endedEarly`, moved to the domain; the staff's page knows `finishedAt` and uses it): the line is empty. One helper: `lessonUntil(lesson, now): Date | null` in src/domain/lesson-when.ts [MOBILE].

**Words**

- `m.common.schedule.until`: до {time} | to {time}

**Edges**

- Over midnight: 23:30 / «до 01:00» - less than the start, understood; the row stays at the day of the start
- Width: «до 18:25» 50 pt, «to 18:25» 48, the column without a day is 64; «until 18:25» 61 would not survive a larger font, so «to»
- A lesson without a time: no end, as it has no start
- The sum under the day (`ownSpan`) still counts minutes; one lesson of a day no longer says its length there, and that is fine

#### 1.12 — ★ No dead «Отменить запись»

A lesson the teacher has set (`enrolled`, not open) has no «Отменить запись» at all and no line in its place: the window says «Назначено учителем», when it is, where the entry is, the reminder, the theory - and «Перейти к занятию» while it is open. `cancelBlockedReason` gives only `cancelStarted` or null. An OPEN lesson that has begun keeps the grey «Отменить запись» with «Запись не отменить: занятие идёт»: that one was his own action a minute ago, and its disappearance would be a riddle. Same on a phone and a tablet, in every AI mode.

**Edges**

- A lesson without any action has no footer: the window is its text and the cross
- The teacher has signed a pupil up for an OPEN lesson: `signup === 'enrolled'`, it can be cancelled as before
- What to do when he cannot come is item 4.13 (needs the owner's words); until then nothing says it. Before, the grey line at least said «учитель» - the badge «Назначено учителем» does too

#### 4.14 — Two lessons at once: he chooses

WHO IS OPEN: an own lesson from 5 minutes before its start to 20 minutes after its end (`lessonPhase`). (A) THE QUESTION. He comes to the tab, two or more open lessons of his overlap by the timetable and are on or about to begin, he has not chosen, and the server's default one he has not entered (`joinedAt` null): in place of the lesson stands one card «Какое занятие открыть?» with a row each: name («Индивидуальное · Математика»), under it «Идёт до 17:40 · Анна Петрова» (before the start «Начнётся в 16:40 · …»), chevron. Nobody is marked present before the press. No «Доска» / «Видеозвонок» in the header meanwhile. (B) THE OTHER ONE. Whenever a lesson is on the page and another own one is open, a row card first under the header, before the requests, one row per lesson, same look: a press opens that one. In its last 20 minutes it says «Можно досдать до 18:00 · …». A third that begins is one more row; nothing on the page is replaced. (C) A page that is open is never turned into the question: what he has on the screen stays. (D) AS BUILT: a press on the lesson the server opens anyway, with nothing beside it, is no choice (`isKeptChoice`): kept, it would have held whoever came by the big button or a reminder in the old lesson until 17:20, against (E). THE CHOICE lives for that lesson until it closes (20 minutes after the end, or finished by the teacher): `useKeptForm({ member: 'studentWork', name: 'lessonChoice' })` - it survives other tabs and a restart, and goes with the sign-out. Then the other open one opens by itself. He changes it by the row (B) or by «Перейти к занятию» in the window of the other. (E) WITHOUT a choice all is as now: one after another needs no question, at 17:00 the next lesson takes the tab, and the ended one is the row «Можно досдать до 17:20». (F) WINDOW of a lesson: every own open lesson has «Перейти к занятию», and it opens THAT lesson. The line about the other one stays («В это время у тебя уже: …»), and after it one sentence in place of six: «Какое открыть, выберешь во вкладке «Занятие»»; over the tab itself «… выберешь здесь»; for a request «Если пустят, выберешь, какое открыть». The entry line is always «с 16:35», its own five minutes. (G) CARD of «Обзор» and «Расписание»: the chosen one, else the default; its button opens that very lesson. The row under it is «В это же время: …» when the two overlap, else «Потом: …». (H) LINKS: `student.lesson` takes `lesson` (`?lesson=`): open now - it is the choice; else ignored. Reminders and the bell pass it when they know it. (I) While the answer is on its way the tab shows its loading state; no answer - the choice is dropped (AS BUILT: the former choice comes back with the former lesson: with A chosen and B pressed offline, A stays his), the former lesson stands again with the notice «Не удалось открыть занятие». Phone: cards in the page; tablet: the rows over the panels. AI modes do not matter.

**Words**

- `m.studentWork.lesson.chooseTitle`: Какое занятие открыть? | Which lesson to open?
- `m.studentWork.lesson.handInUntil`: Можно досдать до {time} | You can hand in until {time}
- `m.studentWork.lesson.switchFailed`: Не удалось открыть занятие | Could not open the lesson
- `m.student.schedule.chooseInTab`: Какое открыть, выберешь во вкладке «Занятие». | You choose which one to open in the Lesson tab.
- `m.student.schedule.chooseHere`: Какое открыть, выберешь здесь. | You choose here which one to open.
- `m.student.schedule.chooseIfLetIn`: Если пустят, выберешь, какое открыть. | If you are let in, you choose which one to open.
- `m.student.schedule.sameTime`: В это же время: | At the same time:

**Edges**

- Both called «Математика»: the row has the teacher, and the header adds him too while another is open (`titleBesideSame`)
- Attendance: present only where he has entered; with both opened - in both, as the server has it
- Unsent shots and the board lie by the lesson's id: nothing is mixed
- He is in the call of A and opens B: the call goes on in its window (the call is a thing of its own), B's header has its own button
- The schedule has not come: no question and no row, the server's default
- Offline: a switch needs an answer of the server; see (I)
- The chosen one is deleted or he is taken out: no choice, the default

**API, mock, navigation.** Changed method: `studentWork.getLiveLesson(opts?: Abortable & { lessonId?: string })` = `GET /student/lesson?lesson={id}`: `active` is the asked lesson when he takes part in it and it is open for work, else the server's own pick as now. No new field, no new error, no fixture (the member test makes two overlapping lessons). Goes to the list for the server beside `asksAtEntry` and `planRunning`.

### 3.5 The staff's lessons

#### 3.1 — «Перенести» in the one menu

`move` becomes a row of the common menu: handout · answers · board PDF · **Перенести** (icon `calendar`) · Отказаться вести · hairline · Удалить занятие. It is in every menu of every lesson the viewer leads (primary, co-teacher) and, for the developer, of every lesson; never in the sheet of somebody else's lesson. On the board the order of today stays: homework · move · leaders (`withBoardRows` puts «ДЗ по итогам» before `move` and «Ведущие» after it), and the board's own copy of the row goes.

State, by the corrected clock of the page (`lessonMenuRows` gets `now`): movable = `startsAt !== null && status !== 'FINISHED' && now < startsAt` (the server's own rule, so also in the last five minutes before the start). Begun or over: grey, `disabledLabel` «Перенести можно до начала». Without a time: grey, label «Перенести», `reason` = `dict.planner.common.noTimeShort` with a capital letter (the button beside it already says «Назначить время»). Cooling down after 429: grey with the usual «Повторить можно через …».

Press: the menu sheet leaves, then the existing `MoveSheet` opens OVER THE LIST; the page does not change. It is rendered once inside `questions` of `useLessonMenu`, so it is a sibling of `Screen` and survives a turn of the tablet. In the lists the sheet gets a `subtitle` «{nameNearTime}, {when}» (the three together, as both questions say); on the board none, its header says it. «Кирилл Зайцев получит уведомление» (`toldLine`, up to three names) stays in it. `student` for «В это время у вас…» comes from `getLessonBoard(lesson.id)`, asked when the sheet opens, for a teacher and a lesson with one student; until it has come nothing is said.

«Сохранить время» → `planner.scheduleLesson`. Worked: `invalidateAroundLesson` + the board query of that lesson, wait for the active lists (`untilReadAgain`, as «Отказаться» does), the sheet closes, and a card over the dock says «Занятие перенесено: {ученик или название}, {когда}» for 8 s (same place and look as «Занятие удалено»). Not worked: the sheet stays with the picked time, no connection = «Не перенесено: занятие по-прежнему {when}» (`lessonBoard.notMoved`), other = the server's words; final codes (`alreadyStarted`, `alreadyFinished`, `lessonNotFound`) close it and the page says why. AS BUILT: on the page of the lesson itself there is no such card after a move, its header has the new day and time at once. If only the answer was lost and the re-read list shows the asked time, the sheet closes by itself.

**Words**

- `planner.lessonMenu.moveLate`: Перенести можно до начала | Can be moved only before it starts
- `planner.lessonMenu.moved`: Занятие перенесено: {who}, {when} | Lesson moved: {who}, {when}

**Edges**

- Lesson with several students from «Занятия»: the list knows only their number, so «3 ученика получат уведомление»
- Open lesson nobody has signed up for: no «получит уведомление», no student line
- Offline: the row is alive, the sheet opens, the press answers «Не перенесено: …» and keeps the time
- The lesson leaves the picked day of the schedule: its row goes, the floating card names the new day
- The lesson begins while the sheet is open: `alreadyStarted`, the sheet closes, the card over the dock says it
- Developer: BusyNotice says nothing for him, as now
- Co-teacher moves the lesson: the other leaders are not notified (as on the site)

**API, mock, navigation.** none (`LessonMenuLesson` gains `durationMinutes`, which all three answers have)

#### 4.3 — «Составить» under an empty day

When the picked day is today or later and has no lessons at all (of anybody the calendar shows), the panel is `<EmptyState variant="plain" inset={theme.space.card}>`: the line «В этот день занятий нет.» and ONE button «Составить» (`outline`, `sm`, `plus`; spoken «Составить занятие: 8 января»). The way to the nearest lesson stays beside it as a quiet `TextButton` «Ближайшее — 1 января» (new prop `quiet` of `ScheduleDayJump`), in one wrapping row, so that there are not two buttons. Teacher and developer alike, phone and tablet alike (the same panel, in the left panel of a tablet). A past day, a day before the calendar begins, a day that is loading or has failed: no «Составить», the jump stays the outlined button it is.

Press → `navigation.open({ screen: 'planner.lessonNew', day })`. New optional param `day` («2027-01-08», through `dayParam`; a past or malformed one is dropped). It is carried by every `replace` inside «Новое занятие» (student picked, the row back to the chooser, the switch of the kind), not by «Продолжить: …», which opens the begun form with its own time. The kind opens as always, «Одному ученику», and «Открытое, с записью» is one press in the header with the same day.

In the form the start is that day alone, `YYYY-MM-DD`; no hour is offered (the owner's rule of 09.12.2026: the time is picked by hand). The main button is «Поставить время» and opens the wheel on that day. While the person has not touched the field the red «Выберите время начала…» is not shown (the label `timeRequired` is not passed), the button says what is missing. A form begun earlier for this student keeps its words, numbers and length; its date becomes the asked day when it was another one, and stays with its hour when it was the same. The day from the link alone is not a begun form: nothing is kept and no «Продолжить» appears (`empty` of `useKeptForm` carries the day, `isEmpty` accepts it). «Назад» returns to the schedule on the same day; a created lesson opens its page, as now.

**Words**

- `planner.schedule.composeOn`: Составить занятие: {date} | Compose a lesson: {date}

**Edges**

- A day that holds only others' lessons is not empty: no button (the owner's «да» is for an empty day); «Занятия» is one press away
- Today late in the evening: the button is there, the field refuses a time that has passed
- Nothing is ahead at all: only «Составить»
- Teacher without students: the chooser says «Учеников пока нет», the open kind works
- Developer: the same button; his open form names the teacher, as now
- Offline: the page of the form says so itself

**API, mock, navigation.** none for the API. Navigation only: `ScreenParams['planner.lessonNew']` gains `day?: string`

#### 1.11 — «Перейти к занятию»

Both buttons read `dict.schedule.card.goToLesson`: «Перейти к занятию» / «Go to the lesson». The site's text exists, so no new key and no override. Where they lead does not change. For every kind and state of a lesson, both roles, phone and tablet. The icon of the sheet row stays `presentation` (the app's icon of a lesson). In the tablet panel the arrow on the right of the button is drawn only from 1000 pt on (`useWideTablet()`): on an iPad held upright (768–820 pt) the button is 180–200 pt wide and the longer label with an arrow would be cut. The spoken line of a row with a failed pick says «Откройте занятие: там видно, что не получилось, и можно повторить».

**Words**

- `common.lesson.pickFailedHint`: Откройте занятие: там видно, что не получилось, и можно повторить | Open the lesson to see what went wrong and try again

**Edges**

- Lesson without a time: «Назначить время», as now
- Past lesson: «Перейти к занятию» is true as well
- Beside it stands «Перейти к занятию» of «Обзор»: one page, one word everywhere

#### 3.2 — ★ Solved, not marked

One figure before and after the end: **засчитано** = «решил» + «с ошибками» (green + yellow) of all his numbers, main and extra. Row of a running lesson: «✓ 4/9» with the green check when it is above zero, plain «0/9» otherwise, spoken «засчитано 4 из 9». Class line of a running lesson: «засчитано 12 из 27» in place of «отмечено 14 из 27». Before the start nothing changes (no figure). Nothing jumps any more when the lesson is finished. Phone and tablet, teacher and developer, AI on or off alike.

What is left to mark is said where it is said now and is not lost: the class line gives its place to «ждут отметки: 2» while anything waits; under the name «2 сдачи ждут отметки» (red when it waits long); an outlined segment on the scale; an outlined tile inside; the finish dialog names what waits and how many will be closed as «не успел». «всё отмечено» is still spoken.

Code: `done = solved`, `counted = (live || finished) && done > 0`, `figureText` always `m.planner.lessonBoard.countedTotal`; in the clock `overview.solved` for both states. `overview.marked` of the ported domain stays and is not read: mark both places [MOBILE].

**Edges**

- Three red of seven marked: the row shows 4/9 and three red segments, not 7/9
- A number marked «не решил» and solved again: the figure grows
- «Не успел» is not counted
- Work without the AI: everything waits for the teacher, so the figure stands at 0/9 and the line says «9 сдач ждут отметки»: true
- Lesson of one student: no figure on the page, his numbers are tiles

#### 4.4 — «Вы ведёте» on any day

Every day of the schedule says what is his, and says it ONCE where all of it is his:
1. The day has his and others' lessons: «Вы ведёте» at each of his rows, as now.
2. All lessons of the day are his and there are two or more: the line under the date says it for all of them, «Вы ведёте 4 занятия, 4 ч · …» (it is there already); the rows stay without the word.
3. The day has one lesson and it is his: «Вы ведёте» stands in its row (the line under the date has no sum for one lesson).
In code: `markOwn = hasMixedLessons(lessons, role) || lessons.length + olderRows.length === 1`.
A running lesson of his in cases 1 and 3 reads «Идёт сейчас · вы ведёте» on the same state line (second fact in the muted label colour, like «· накладка»). Past lessons by the same rule. Somebody else's row is unchanged: «Ведёт Игорь Соколов». The screen reader hears «Вы ведёте» at every own lesson of every state. Teacher only; a developer leads nothing. Phone and tablet alike, both themes alike.

**Words**

- `planner.schedule.ownShort`: вы ведёте | you teach this

**Edges**

- Ten own lessons in a day: read once, above them
- One own and one foreign: at the own row
- One own lesson led with a colleague: «Вы ведёте» and «Вместе с вами: Игорь», as in a mixed day now
- Two own at one time: day sum above, «Накладка по времени» at both, no extra word
- Today where finished ones are folded: the count is of the whole day, so the word does not come and go with the fold

#### 4.5 — Finished today is past

«Занятия»: a lesson of today that is over goes under «Прошедшие занятия (N)». N = `pastTotal` + today's ones under the fold. They are in the answer already, so on opening they stand there at once, first in the fold, the last one on top, without the word «Завершено»; the earlier ones follow as now (portion of 30, its spinner or failure under them).

One exception, so that the lesson just finished is at hand: while its whiteboard is still open (until an hour after its end by the timetable, `whiteboardWindow(lesson).closesAt`) it keeps its place at the end of today, with «Завершено». In that hour a teacher sets the homework, corrects marks, takes the PDF; the fold stands after up to thirty coming lessons and would be three screens away. A lesson is never in both places. `todayHalf` becomes `todayPlace(lesson, now): 'ahead' | 'recent' | 'past'`, given to `useStableGroups` as now: nothing moves under the eye, a row goes into the fold only on the next visit.

When nothing else is left (no lesson ahead, none recent), the fold opens by itself: on a tablet as now, on a phone only if it holds lessons of today, or an evening page would be one closed row. Teacher and developer alike.

«Расписание», the student's card and «Обзор» stay as they are: there the past has one place already.

**Edges**

- Finished early at 17:10 of 17:00–18:00: stays till 19:00, as its board does
- Finished lesson without a time: straight into the fold
- Evening with lessons of tomorrow: list begins with tomorrow, fold «Прошедшие занятия (19)» has today's five on top
- Today's lesson from the morning is wanted quickly: «Расписание» opens on today, one press on its fold
- The fold cannot be read (offline): today's rows are there, the reason stands under them
- A tablet whose panel shows a lesson that has gone into the fold: the panel takes the running or the next one, as when a lesson leaves the list
- Midnight: nothing special, it was in the fold already

#### 10.9 — Calm rows of «Звонки»

Nothing to build. The owner said «да» on 02.01.2027: the days stay at calm rows. The caption has the days, the calm state still has no chip and no word. The tests above hold it. Only write it down: in the new contract (102) as an owner's decision that narrows 98 O3 («the word and the chip of the calm state are gone, the day of the last call stays»), and the same in the comment over `callRowCaption`.

**Edges**

- Never called: «родителям не звонили», not an empty line
- Beyond 30 days the row is due and has its chip; the days stay as the reason

#### 10.3 — Thirty hand-ins an hour

The number is **30**. In the app the school's own setting is raised, not the site's default: `settings: { ...defaultSiteSettings(), lessonCallsMode: "all", aiPerStudentHourlyLimit: 30 }` in src/mock/fixtures/index.ts, with the common `FIXTURES_REVISION` bump. `defaultSiteSettings()` and the fallback in limits.ts stay 10 as long as the site's are. 30 is the largest number that changes nothing else: a pupil's share of the day is at least 30 in any case.

The field gets no text. The hint of the neighbouring field «Сдач в час на ученика» goes (`null` in settings-form.ts:115), because «лимит выше, чем у ДЗ» would be false; its caption is then the range alone, as at the homework field. The words of the refusal stay. No counter and no warning in advance: the server does not say how many are left.

The owner does not have to wait for anybody on the real site: Дев-панель → настройки → «Проверка решений» → «Проверок ДЗ в час на ученика» → 30 → «Сохранить». Tell him so, and that the school's whole day is 300 checks: if many pupils send one photo at a time, «Проверок ДЗ в день, всего» is the next to raise.

**Edges**

- 31st hand-in within an hour: «Слишком много сдач за час», and after that hour the share of the day is spent as well; it refuses in the server's words. At 30 in an hour that is a rare case
- Refused starts (check switched off, no consent, nothing new) also use the hour, as on the site
- Owner sets 50: the share of the day becomes 50 by itself

**API, mock, navigation.** none. Fixture: `settings.aiPerStudentHourlyLimit` 30 in the demo school, `FIXTURES_REVISION` +1 (one bump for the whole change)

### 3.6 Call, whiteboard, accounts

#### 3.8 — ★ Into the first call silent and unseen

PUPIL ONLY; staff (teacher, developer) stay with both on.
1. Defaults by role: `defaultCallPrefs(role)` in call-storage.ts: leader `{ camera: true, mic: true, facing: 'user' }`, student `{ camera: false, mic: false, facing: 'user' }` [MOBILE, owner 02.01.2027].
2. «First» = this pupil has not yet switched anything himself on this phone. There is no counter: nothing stored → off / off; every press of microphone, camera or «Перевернуть» (on the check or in the call) is remembered as today and is how he comes in the next time. Whoever came in silent and pressed nothing comes in silent again — that IS what he had last time.
3. The memory is per person: one key `shbz-call-prefs`, value `{ [userId]: CallPrefs }`, read at app start as now; `prefs(userId, role)`, `savePrefs(userId, prefs)`. The old record of the whole device (`{ camera, mic, facing }`) is nobody's: ignored and overwritten. `CreateCallEngine` takes `userId: string | null` (from `createCallSession`); null → defaults, nothing is written.
4. The check looks as now with both off: avatar + «Камера выключена», plate «Тебя пока не видно и не слышно», «микрофон / выключен», «камера / выключена», main button «Войти без камеры и микрофона». The OS question about the camera comes only when he presses camera or flip (`startCamera(true)`), no longer by itself.
5. So that he notices at an individual lesson that he is not heard — one new line on the PAGE of the call: kind `unheard`, a pressable capsule in the place and look of «Анна показывает экран · Открыть»: «Тебя не слышно» + mint «Включить»; the whole capsule (≥ 44) is pressed → `onDevice('mic'); engine.setMic(true)`, then the usual «Микрофон включён» for 3 s. Shown while ALL hold: viewer is a student, `status === 'connected'`, `micOn === false`, no `micProblem`, exactly one other PERSON in the call (by userId, a shared screen does not count) and he is a leader, and the microphone has not been on once since this joining. It stays until it is pressed or somebody else comes in; it takes the place of the 3-second «Тебя не видно и не слышно» / «Микрофон выключен» of the joining. Order in `callMessage`: failed › link › notice › connecting / reconnecting › sharing › said (except the joining line when `unheard` applies) › unheard › alone › frozen › weak. Not in the window and not in the capsule: there the white crossed microphone stands right under it. Phone and tablet alike; both themes the same (the call is dark).
A lesson of several: nothing new, silence is normal there.

**Words**

- `m.lessonCall.unheard.text`: Тебя не слышно | Nobody hears you
- `m.lessonCall.unheard.turnOn`: Включить | Turn on
- `(spoken name of the capsule: text + existing dict.call.controls.micOn)`: Тебя не слышно. Включить микрофон | Nobody hears you. Turn the microphone on

**Edges**

- A group lesson where only the teacher is in the call yet: the line stands until the next one comes. True and harmless
- The teacher mutes him one to one: `notices.mutedByLeader` as now; `unheard` does not come, the microphone has been on
- He wants to stay silent: on and off once, and the line does not come back in this call
- A drop and a rejoin: not a new joining, «has been on once» stays; a return after the app was closed is a new one
- Existing leak that now matters: after a mute by the leader `this.prefs.mic` is false, and the next press of the camera writes the whole object (base-engine.ts:311-320, :511-514), so he would start every later lesson silent. Keep the saved wish apart: `setPrefs(patch)` merges the patch into what was last SAVED; `flipCamera` passes `{ facing }` instead of `{}` (:605)
- Two pupils of one phone, or a teacher who signs in on a pupil's phone: each has his own start
- `callDevices: denied` of Demo data: no card on opening, it comes on the press of the camera
- Hints off or on, AI on / ask / off: no influence

**API, mock, navigation.** none (device storage and the engine seam only)

#### call-names — ★ Short names in a call

Whoever is a STUDENT gets the other PUPILS of a call by short names from the mock, word for word as on the whiteboard of that lesson; the leaders keep their whole name («Анна Петрова»), because every page of his app calls the teacher so. Staff get whole names, as now.
- One function for both: move `shortNameOf` of rules/board.ts:505 into the queries as `ctx.q.shortNameIn(lessonId, user)` (all pupils of the lesson through `shortPersonNames`, so namesakes are «Анна Ко.» / «Анна Кр.»; somebody outside the lesson — the demo crowd — `shortPersonName`). The board and the call use it.
- rules/lesson-call.ts: `peopleIn(lesson, viewer)` and `peopleFor(room, viewerId)` map `role === 'student'` people through it when the viewer's role is student; sorted by the whole name before that, so the order does not change.
- His own tile: `me.name` stays whole (only its initials are seen); the label stays «Ты».
- Result on phone and tablet: check «В звонке: Анна Петрова, Артём К.», large and wide tiles «Артём К.», narrow «Артём», window and capsule as now, spoken names the same short form. Both themes alike. No screen code changes.

**Edges**

- Two full namesakes: both «Егор Л.», as on the board; the pictures tell them apart
- An account written «Кузнецов Артём»: `splitPersonName` gives «Артём К.»
- A one-word name stays as it is
- A co-teacher and the developer are leaders: whole names
- The crowd of 12 of Demo data: not in the lesson, each shortened alone
- A pupil who was removed or let in during the call: names are made at every read, nothing is stored
- `lessonCalls` is a memory-only member (persist-policy.ts:57): no old whole names on the disk, no PERSIST_BUSTER bump

**API, mock, navigation.** No new field. Meaning of `LessonCallPage.people[].name` and of the names in the room changes for a student viewer. New mock query `shortNameIn`. Fixtures unchanged.

#### 6.3 — The sheet in the evening

Data, colours of ink and paper stay as they are; in the app's DARK theme (`useTheme().dark` — the chosen theme, or the system's with «Авто») one flat shade lies over everything that is ON the sheet: `BOARD_SHADE = 'rgba(0, 0, 0, 0.12)'` in board-palette.ts. White becomes `#e0e0e0`.
- `SheetShade` in board-paper.tsx: `theme.dark ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: BOARD_SHADE }]} testID="board-sheet-shade" /> : null`. One plain view, no subscription to the view store, no opacity layer, no new drawing of strokes.
- On the board it stands INSIDE `ClipLayer`, after `LiveLayer` and before `LaserLayer`: cut by the edge of the sheet by itself; it covers paper, grid, name, photos, condition cards, finished and running lines alike, so a line does not change its tone when it is finished. Above it, at full brightness: laser, frames (selection, «Сдать»), cursors with names, islands.
- While loading: `<SheetClip …><SheetGrid …/><SheetShade /></SheetClip>` over `SheetPaper`, so nothing flashes.
- Light theme: nothing. No switch in the settings and no word about it. Both roles, phone and tablet.
- Others see their own theme; PDF, «Сдать», the picture for the AI, photos in the viewer: white as before.
Contrast to the paper (WCAG), today → with the shade over all: black 15.8 → 12.6, violet 5.55 → 5.12, blue 4.91 → 4.58, red 4.51 → 4.25, green 3.45 → 3.29, orange 2.48 → 2.41, name of the sheet 3.32 → 3.17, grid 1.23 → 1.22, markers the same: nothing that was readable stops being so. Sheet to desk 14.8.

**Edges**

- The theme changes while the board is open: the view comes or goes, no line is drawn again, the place of the sheet stays
- Zoom 600 %: the shade is as large as the window inside the clip, never as the sheet
- A photo that has not loaded: its grey box is under the shade too
- «Клетка» off: unchanged
- The black pen on `#e0e0e0` 12.6: very readable outdoors too; whoever wants white chooses the light theme
- Reduce transparency, reduced motion: no influence

#### 8.1 — ★ A short password

Everywhere the app itself proposes a password it is «beho6245»: two syllables and four digits, small letters, no dash, no name. One rule for pupils and teachers, for a new account and for «Сменить пароль».
- New file src/domain/short-password.ts [MOBILE, owner 02.01.2027]: `shortPassword(owner: { name: string; login: string }, randomInt: RandomIntSource): string`. It takes `createPasswordSeed(randomInt)` of the port and returns `seed.syllables + seed.digits` — the same alphabets, the same randomness as today's tail. It draws again (20 times at most) while `isPasswordFromName(candidate, owner)` or the syllables are in a short list of rude words (`suka, zopa, popa, kaka, dura, muda, mudo, pedo, homo, sosu, tupa`).
- Strength: 23.6 bits, exactly today's for everybody with a usual surname; the exclusions cost less than 0.01 bit. Under the limits of the sign-in (20 in 15 min, 400 a day for a login, src/api/types/limits.ts:277-280) half of all variants take about 44 years. Honest remark: for a surname under three Latin letters (Ли, Ё) the old spare form had 29.4 bits; the new one is weaker there and equal to everybody else's.
- The alphabets are not touched: already without i, l, c, q, w, x, y, j and the digits 0 and 1, so nothing is mixed up by ear or eye; «h» stays, it is in the owner's own example; fewer letters would be weaker. No capital and no dash: no Shift, one change of the keyboard.
- New pupil (teacher): drawn once at the first letter of the name and then does NOT change while the surname is typed (today it does); drawn anew only if the name or login typed meanwhile makes it «из имени», by «Другой пароль», or when the field was emptied. A password typed by hand is never touched.
- «Сменить пароль»: `shortPassword({ name: target.name, login: target.login ?? '' })`.
- Developer's form: the row under the field shows `shortPassword({ name, login })`; the rest as now (AS BUILT: kept while the name is typed, by the rule of the teacher's form, `suggestedPassword`).
- The port src/domain/password-generate.ts stays 1:1; `generatePasswordFromName`, `passwordFromSeed`, `generateReadablePassword` have no caller in the app any more — one comment says so.

**Edges**

- A pupil Вера, Рома, Дана, Гена, Вова… is four letters of this very alphabet: 1 of 3136 draws gives «vera6245», which the form and the site refuse («В пароле есть имя или логин»). That is why it is drawn again against the name AND the login
- «suka6245» for an eleven-year-old: possible today too, but there it hid behind the surname; now it is the whole password. Hence the short list
- A test source that gives only zeros («baba2222»): allowed, the loop ends
- Length is exactly the minimum of 8 (password-policy.ts:58): if the site ever raises it, this is the place to change
- `COMMON_WORD_WITH_DIGITS`: none of its words has this shape
- Teachers' accounts: same strength as today (23.6); a teacher may set his own in the settings
- The random source is expo-crypto (`secureRandomInt`), as now

**API, mock, navigation.** none; the server's rule (`validatePasswordStrength` with the owner) accepts it already

#### A4 — The A4 sheet on a phone

Nothing to build. The sheet stays the whole width, the card 14 / 28 as on the site (R7), a tap opens the condition large, two fingers enlarge. Mark the question of R6 in 101 as answered: «owner 02.01.2027: stays».

**Edges**

- 6.3 does not touch it: the shade changes no size

---

## 4. For the site

What the site has to change to agree with the app. Nothing breaks while the two differ. The server items the app cannot do without are at the end.

- **2.1** One homework for several pupils: 1) «Новое ДЗ»: let several students be picked (the server takes 30 already).
2) The list of drafts sends and shows the names of all students of a draft instead of «3 ученика» — needed for the app's row.
3) Better on the server: when a hand-made set goes to several, leave out of each set the numbers that student has counted already. The app does it with a few extra saves until then, and finds nothing to do afterwards.
4) The same words on the cards of numbers for several.
- **10.6** Thirty minutes a day in «Новое ДЗ»: lib/homework-plan.ts: DEFAULT_DAILY_MINUTES 60 → 30 (the form and the value for «nothing sent»), and its test. Then the app drops its own constant and the limits become 30 with the next sync. The site's form should also send the minutes with a hand-made set.
- **1.8** Overdue first: `lib/homework-attention.ts` sortHomeworksForStudent: overdue first on «Мои ДЗ»; `components/upcoming-deadlines-card.tsx`: at most two overdue rows before the nearest deadline.
- **1.10** A homework without «ДЗ 1»: `lib/auto-title.ts` homeworkLabel / homeworkLabelWithTopics: the same rule (one line). Until then texts the SERVER renders (Telegram, file names, the snapshot of a notice) still say «ДЗ 1».
- **2.9** A new homework without old red: The server should send `markedBefore` (third field of the list «Серверу для приложения нужны…» in itog.md). The site's own page may take the same rule.
- **9.13** One sheet of forty numbers is not «сдано»: `showsHandedIn` (lib/homework-attention.ts:106) needs the same condition and the site's deadline answer the photo count; the parents' report says «Сдано, ждёт проверки» of such a homework until then.
- **5.7** The question goes when it is finished: components/student-single-number-card.tsx: save on blur and on hiding the page instead of after 650 ms.
- **10.8** Shorter lines: `student.homework.overdueStillOpen` shorter; components/student-homework-check.tsx: no «Решение проверит учитель» under the badge «Сдано, ждёт проверки». The third text the site has changed itself.
- **1.7** «Условия пока нет»: components/student-single-number-card.tsx: add the same line in place of nothing when a number has neither a condition nor tasksFileId; components/student-lesson-view.tsx: the same, and the link to the tasks PDF. Site decision of 09.12.2026 «без файла фразы нет» is cancelled for this
- **9.12 + 3.9 + 4.16** «Отметки ставит автопроверка…» until the first check: app/(dashboard)/student/homeworks/[assignmentId]/page.tsx:247-251 and components/student-single-number-card.tsx: show the line only until the pupil's first homework check, not in a done homework, not at a number that is set nowhere. The mistakesHint after it must stay
- **5.6** Honest words about the flame: lib/i18n/dictionaries/student.ts weekly.keepAlive and weekly.igniteToday: «Реши новый номер — огонёк не погаснет» / «… загорится». After the next sync the two mobile keys can go
- **4.9** Pale days of the neighbour months: components/deadlines-calendar.tsx: draw the days of the neighbour months pale with their dots, a tap picks without turning the month. lib/open-lessons-data.ts:187: count by the grid, not by `monthSpan` (also needed by the app's server).
- **9.7** How many lessons a day has: components/deadlines-calendar.tsx `LessonMark`: the same small number from two on.
- **1.9** The picked day stays in the lists: Not marked for the site. If it follows: `withoutSelectedDay` out of components/deadlines-calendar.tsx:514.
- **6.1** The day once: components/schedule-lesson-list.tsx: the same, if the site wants it (not marked)
- **3.3** «до 18:25»: components/schedule-lesson-list.tsx:390 «до {time}» in place of `t.duration`; teacher/lessons/[lessonId]/page.tsx:101 and lessons/page.tsx:83 - the range in place of « · 60 мин».
- **1.12** No dead «Отменить запись»: components/schedule-lesson-list.tsx:358: no button at a lesson that is not open.
- **4.14** Two lessons at once: he chooses: The app's server must take `?lesson=`. The page /student/lesson may follow: the same question and the same row; until then the site opens the one that began first, so a pupil may see another lesson there than in the app.
- **3.1** «Перенести» in the one menu: «Перенести» in the row menu of «Занятия» and of the schedule (components/lesson-row-menu.tsx), with «Перенести можно до начала» after the start; on the board the condition by the clock and not by `status === "PLANNED"` (components/teacher-lesson-board.tsx:232).
- **4.3** «Составить» under an empty day: If wanted there too: «Составить занятие» under an empty day of /teacher/schedule with `?day=` read by /teacher/lessons/new. Today the site has no button there.
- **1.11** «Перейти к занятию»: `schedule.card.openBoard` → «Перейти к занятию» in components/schedule-lesson-list.tsx:316, app/(dashboard)/teacher/lessons/page.tsx:150, components/teacher-next-lesson-card.tsx:244, and `errorsCountLessonHint`.
- **3.2** Solved, not marked: components/lesson-class-overview.tsx:281 and :404 show `overview.marked` / `row.marked` while the lesson runs: should be `solved`, and «решили» → «засчитано» (round 8 asked for that word).
- **4.4** «Вы ведёте» on any day: components/schedule-lesson-list.tsx:153 `markOwn` requires a mixed day: also when the day has one lesson. The site has no line of hours under the date, so there it would rather be at every own row.
- **4.5** Finished today is past: app/(dashboard)/teacher/lessons/page.tsx:67 (`pastCount`) and its «Сегодня» section: the same split, lessons of today that are over and whose board is closed go to «Прошедшие».
- **10.3** Thirty hand-ins an hour: Default 10 → 30 in lib/site-settings.ts:127 (or the owner sets it in the panel, today) and the hint `lessonHourlyLimitHint` loses «лимит выше, чем у ДЗ».
- **3.8** Into the first call silent and unseen: components/lesson-call/call-engine.ts:113-121 `readPrefs`: for a student the fallback is `{ camera: false, mic: false }`; docs/video-calls-tz.md; optional — the line «Тебя не слышно · Включить» one to one.
- **call-names** Short names in a call: lib/lesson-call-server.ts:330-336: the LiveKit token carries `name: user.name`, and every participant reads it, so a per-viewer name is impossible there. Needed: the token of a pupil carries the short name (`shortPersonNames` of the lesson); the page for a student answers short names; the page for a leader answers whole ones by id from the database (not from `participant.name`, :157-161), and the leader's tiles take the name by id from that list. The same for the presence of the board (already on the owner's list).
- **8.1** A short password: lib/password-generate.ts (`passwordFromSeed`, `generatePasswordFromName` → without the surname, drawn again when `isPasswordFromName`), components/student-create-form.tsx:61-69, components/account-create-form.tsx:190, :217, scripts/create-test-accounts.ts, tests/password-generate.test.ts, CLAUDE.md:159 of the site. Nothing breaks while the two differ.

**Fields and parameters the server must have for the app**: `markedBefore` on a pupil's homework numbers (2.9), `studentNames` of a draft in the list (2.1), `?lesson=` of GET /student/lesson (4.14), `counts` of GET /developer/schedule over the whole drawn grid (4.9), short names of the other pupils in a call (call-names) — beside `asksAtEntry` and `planRunning` of 101.
