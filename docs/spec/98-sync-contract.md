# 98 — Reconciled contract of the sync of 23.12.2026, evening (site `437cbe8..47513190`, 20 commits)

Three files were written separately against the same delta: `97-sync-staff.md` (homework drafts, lessons, schedule of the
staff, teacher's overview, student card, calls), `97-sync-student-shell.md` (student, settings, the bell, page headers, dates)
and `97-sync-developer.md` (panel, journal, topics, statistics). This file settles every point where they disagree or ask.
It is the **single source of truth of this sync for names, shapes, member keys, error codes, routes and params, and for the
look of rows, titles and captions** (§3), and it hands the work out (§8, §9).

Precedence: `98` > `97-*` > `96` > `95-*` > `94` > `93-*` > `92` > `91-*` > `90-*` > `00`–`09`. Behaviour, texts, layouts of one
screen, fixtures and tests stay in the `97` file of the area; where this file is silent, that file rules. A `97` file that was
wrong on a point carries a `CORRECTION (98 Rn)` note at its top (list: §11). `102-owner-list.md` (the owner's list of 02.01.2027) goes before this file on the points it names; a row it cancels carries «CORRECTION (102 · item)».

**Superseded.** Of `96`: §2 counts (134 → 136 methods) · R40 (`PERSIST_BUSTER`) · R42 (`FIXTURES_REVISION`) · R44 stays, restated
in R35 · the sentence «the staff bell: only after a gap and on the return» in §5. Of `94`: R1, the words «no DTO carries
`autoTitle`» (R13 here; the server still renders every title) · the «Занятия / Черновики ДЗ» segment of §4. Of
`95-sync-lessons`: the captions of the lessons list, the draft form with «Дата следующего занятия», «Пересобрать». Of
`95-sync-shell` §2.3: the title «Сменить пароль». Of `docs/design/glass-over-paper.md`: «a caption above a card» (§1a, §4, §7;
the design doc is already changed, §1b there).

Markers: ★ new · ✎ changed · ✗ removed · = unchanged · **[MOBILE]** the app's own form.

---

## 1. Owner decisions (binding; the site's `CLAUDE.md` and `DESIGN.md`, all of 23.12.2026)

| # | Decision | Where it lands |
|---|---|---|
| O1 | **«Плашка объясняет себя сама».** No heading above a card, a list of cards or a form. What is not clear is fixed in the content: a word on the button, the day and the name in the row. A caption stands only **inside**, as the first line, in four cases: bare figures and bars; one list of unlike things; many alike tiles or fields; a form its first field does not explain. The name of a section without a visible caption stays for the screen reader | §3, every area |
| O2 | A chip does not repeat the obvious («Запланировано», «Черновик» among drafts), zeros are not written, a placeholder does not repeat its label, a year only at a far date, a figure says what it counts. A line over the page title only when it says something new | §3 |
| O3 | Gone for good, «не возвращай без слова владельца»: the profile status card, the count of join requests at the board's title, «темы, номера, файлы» on the teacher's overview, the calm states of «Звонки», the count of coming lessons; «Вы ведёте» only in a day that has others' lessons too; one button text «Составить занятие». CORRECTION, owner 02.01.2027: (102 · 10.9) of «Звонки» the word and the chip of the calm state are gone, the day of the last call stays; (102 · 4.4) «Вы ведёте» also at the only lesson of a day | §3.7 |
| O4 | The homework draft is built from the parts of a lesson. The drop-downs «тема → №», the red cross and a second «Выдать» do not come back. A counted number (solved, or with mistakes) cannot be chosen for a homework. An unissued draft is visible at the student. Cancelling an issued homework returns the draft | R17–R21, planner, teacher |
| O5 | «Занятия · Черновики ДЗ» and «ЕГЭ · ОГЭ» are switched by the page title; drafts issued to everybody are folded under «Выданные (N)» | R25, R26 |
| O6 | The teacher learns from the bell that a student has sent a homework solution, from the first photo. **One homework, one row** | R22, R23 |
| O7 | Site availability is judged by two independent sources; never go back to one | R30 |
| O8 | The journal is one feed, the day stands at the time | §3.5, developer |
| O9 | Past lessons and issued drafts are folded (the first half is 96); no heading above «Составить занятие» and «Новое ДЗ» | §3.7 |
| O10 | What tells a consequence is not a hint: «Видят учителя и ИИ, ученик — нет» under the note about a student, «сначала загрузите файлы» at the grey button of a new topic | §3.6 |

The site set by itself: the bell shows every unread row, not only the last 20; a typed statement waits in memory and is never
saved by itself; days until a deadline are calendar days. Still binding from before: mock data only, the device zone for
showing and the Moscow zone for rules, no groups, the dock of 94 §4.6, «Стекло над листом» and its text diet.

---

## 2. Decisions (R = reconciliation)

| # | Topic | Decision | Settles / corrects |
|---|---|---|---|
| R1 | Scope of O1 | The whole app, not only the screens the delta touched: a heading left above a card on one page would make the rule unreadable. So the phone statistics move their captions inside too | developer §7.1, §7.7 |
| R2 | Two looks of a caption | **Title** (`sectionTitle`, 17 / 20) for the first caption of a surface and for every equal part of one list; **part** (`SectionCaption`, 13 / 600, muted) only for what is subordinate to a title, a person's name or a number standing above it in the same surface. There is no third look | student K3 («only inside a panel or a sheet» does not say which look); staff P2; developer `BlockHead` |
| R3 | What may still stand between the header and a card | A control (segments, toolbar, button, fold), a `Notice`, and one **line of information** (§3.2). None of them is a heading | staff §2.11 (the calls' summary line), developer §2.9 (the period line) |
| R4 | The name of a section for a reader | `accessibilityLabel` on the container View of `ListCard` / `Card` / `Panel`, never with `accessible`: it swallows nothing. Every row's label is complete without it, because iOS does not read a container's label | staff P1 over student §1.3 («nothing is added»): both hold, this is how |
| R5 | Counters and zeros | §3.4. In short: a title has no count; a count stays only where it says what is **not** visible; a lone zero is not written; **a fraction keeps its zero** («0/3» is the size of the homework). CORRECTION (102 · 7.16): one title has a count, «засчитано 10» of the student's «Мой прогресс» | student §2.2.2 («nothing when `green` is 0» — no) |
| R6 | One fact in a caption | The diet stands: the site's «сегодня, 17:00 · 60 мин» becomes «сегодня, 17:00» in a row, the duration is spoken and stands on the board. Exceptions only in §3.5. CORRECTION (102 · 3.3): the end in the place of the duration, «до 18:00», on the board «17:00–18:00» | staff §2.2, §2.9 (duration in the caption) |
| R7 | The name of a lesson | Beside its day or time `nameNearTime`; in a list of the staff the student instead of an auto-title (`lessonRowName`); in a question, a notification, the call, a file name the full `title`. A student never sees another student's name | one rule for the three files |
| R8 | Dates | §3.6: two ported functions for a lesson and for a past moment, one shared short date with one rule of the year; the five local copies go | developer §7.2, student §2.13 |
| R9 | The week card of a student | Keeps its figures (the diet had replaced the site's sentence by them) and gets the title the owner's first case asks for: ★ «За 7 дней». No marks → no figures, the title is `weekly.weekEmpty` | student §2.2.1, Q9: the sentence does not come back |
| R10 | Statistics on a phone | Accepted: `hours`, `progress`, `work` are one `<Card>` each with the title inside (developer §2.9) | developer Q7 |
| R11 | Yellow for «Условие не сохранено» | Accepted as the one new exception of the colour rule: caption and dot of a row of the topic editor. `ListRow subtitleTone="warning"` | developer Q3 |
| R12 | Methods | **136**: ★ `planner.setHomeworkPlanDeadline`, ★ `teacherStudents.getStudentHomeworkDrafts`. The second stays a read of its own: two answers would carry the same list otherwise | staff Q1 |
| R13 | A lesson's name on the wire | ★ `LessonNaming = { title; autoTitle; nameNearTime }` in `shared.ts`, a part of six DTOs (§4.2). The client never gets `subject` and never builds a title | staff Q2, student Q1. `TeacherHomeSummary` has no lessons (the overview reads `planner.listLessons`): staff §3.1 is wrong there |
| R14 | `LessonNewFormModel.kicker` | ✗ Nothing reads it, and the site dropped it: the student stands in the field «Ученик» | ★ here |
| R15 | Error codes | ★ `pickNumbers`, ✗ `editNotForDraft`; `tooManyMain` and `topicAndDeadlineRequired` in new places (§4.3) | staff Q4, Q5 |
| R16 | Cache on disk | `PERSIST_BUSTER` → `"shbz-query-v3"`, once: schedules and lessons gained required fields, `listHomeworkPlans` is not an array any more | student Q2; developer («not needed by this area») |
| R17 | The page of a draft | The app's kit, not the site's rows with statements: number tiles and one card of the picked number, as on the lesson board. **Layout:** phone, one student — his card on the page; several — rows and a sheet. Tablet, several — rows on the left, the student on the right; **one student — «набор» on the left (state, summary, tiles, «Добавить номер», «Изменить с ИИ»), the card of the number on the right**, or the left panel would hold one row | staff Q10; adds the tablet with one student |
| R18 | A row of «Черновики ДЗ» | §3.5. The deadline keeps the app's words (`draftDeadlineCaption`: «до пятницы», «просрочено 2 дня»), not the site's «срок 24 декабря, 20:00» | staff §2.8 |
| R19 | A draft at the student | §3.5: title of the draft, caption «Черновик, ученик его не видит», on the right the number of problems. The deadline is spoken. No chevron, no «Открыть» | staff §2.9 |
| R20 | A cancelled homework returns its draft | The stamp is cleared by the store's own cascade (`cascade.deleteHomeworkAssignment`), so every way a homework disappears does it ([MOBILE]: the site does it only at a cancellation and tells the rest when it reads); `updatedAt` of the participant does not move. Done in the shared package, not by an area | staff rule 8, student Q10 |
| R21 | The AI edit of a set | ★ `src/mock/rules/homework-edit.ts`: the interpreter of `members/teacher-students.ts` (`interpretEdit`) moved and used by the issued homework, the draft and the lesson. ★ It also understands words of a statement (site theme 7: the model now sees the statements of the set): «убери задачу с параметром» removes the numbers of the **current** set whose statement holds the word (stem of 5 letters, only when the request has no number codes after «убери») | staff §1.3 («nothing to port») |
| R22 | Who writes the notice of a sent solution | `ctx.notify.homeworkSubmitted(assignmentId, news)` and `ctx.notify.pruneHomeworkSubmitted()`, the rule and **all six call sites** in the shared package: three in `members/student-homework-lesson.ts`, `cancelHomework` and `deleteStudent`, `content.deleteTopic`. Always after the transaction, never inside `ctx.cascade`: an event must not leave before the write | student §3.3, staff rule 8, developer §7.4: three files asked, one hand does it |
| R23 | The bell | Newest 20 and every older unread row (≤ 100 more); `notifications-changed` to one user, the DEVELOPER included; staff bell 1 s after the first event of a burst, the page under it is not read | student §2.12 |
| R24 | The same screen asked for again | A link whose screen and path params are those of the top screen of the role's stack **sets its query params** instead of pushing a twin. ★ `AppNavigation.setParams(params)`; the review tab drops `assignmentId` when the flash is over, so the same homework can be asked for twice | student Q5, staff Q11 |
| R25 | `HeadingSwitch` | Two titles are `pageTitle` (24 / 34), three `pageTitleRow`; the row wraps when it must (320 pt, a large OS font), nobody measures. «Занятия · Черновики ДЗ» fits one row from 360 pt on | staff §2.1 («never two lines») |
| R26 | «ЕГЭ · ОГЭ» | `navigation.replace({ screen: "student.info", exam: "oge" })`: a tab root, as «Теория» drops its param. `setParams` is for screens of the stack | student §2.9 |
| R27 | Header of the lesson board | `subtitle` = `formatLessonWhen` + « · 60 мин» (CORRECTION (102 · 3.3): «завтра, 16:00–17:00»), so «сегодня» and «завтра» are said there too, as on the site. On a phone the leaders follow after « · » only when somebody besides the viewer leads | staff §2.4 («never «завтра»») |
| R28 | «Отказаться» | Asks first, in the schedule and on the board; neutral button; two different texts (`schedule.card.releaseConfirm*`, `planner.lessonBoard.manage.leave*`) stay | staff §2.5 |
| R29 | Second panel of a tablet schedule when every coming lesson is in the picked day | Staff: one muted line, ★ `m.planner.schedule.nothingElse` «Других занятий впереди нет.». A student's right panel is never empty (the cards on top). CANCELLED by 102 · 1.9: the list leaves nothing out, `nothingElse` is gone | staff Q8, developer Q5 |
| R30 | Two sources | `AvailabilitySourceName` and the stored shape live in `src/domain/availability-sources.ts`; the API type re-exports them, as `lesson-calls.ts` does with its domain. Control `availabilityOutcome` += `"oneSilent"` | developer §3.1 (types declared twice) |
| R31 | Typed statements | The store is a **service**: ★ `src/services/number-drafts/` (memory only), five functions of developer §3.3, cleared on sign-out next to `clearOneShotNotices` and on a reset of the demo data. A screen folder would make the session provider import a screen | developer §3.3 («the implementer's choice») |
| R32 | Homes of the date helpers | `yearMatters` → `src/domain/time-zone.ts` (as on the site). `formatLessonWhen`, `formatPastMoment`, `lessonRowDay` → `src/domain/lesson-when.ts`; the app's own `lessonWhen` and its five strings go **now**, in the shared package: its only caller is one line of `TeacherHomeScreen`. `formatDayMonth`, `formatDayMonthTime`, ★ `shortDay`, ★ `shortDateTime` → `src/domain/dates.ts` | student Q4 and developer §7.2 («stays until its caller goes»); developer (`yearMatters` in `dates.ts`) |
| R33 | Helpers with two users | `groupByDay`, `formatDate`, `formatShortDate`, `formatDateWithTime` are deleted in FINISH (§9), after both schedules and the review tab have moved. No area deletes a shared helper | staff Q6, student Q7 |
| R34 | Fixtures | One author, one bump `FIXTURES_REVISION` 8 → **9**, in the shared package (§9 S6) | all three |
| R35 | Visual check | Areas add lines to `tests/visual/screens.mjs` and look at their screens; `--update` is run once, in FINISH | 96 R44 |
| R36 | Not ported | §12 | all three |

Everything else in the `97` files is accepted as written; §7 of each file is answered by this table (staff Q3 → R32, Q7 → §4.5,
Q9 → §5.3, Q12 → §4.2; student Q3 → §3.7, Q6 → §3.3, Q8 → keep, Q11 → §7, Q12 → done).

---

## 3. «Плашка объясняет себя сама» in the app

### 3.1 Does this card need a caption?

Ask in this order and stop at the first yes.

1. **The page title names it** (the only list of the page, the tab, the sheet's own title) → no caption.
2. **The content can say it** — the day in the row, the student's name, the word on the button, the search field «Кому ДЗ — …», the
   chip «дополнительный» → change the content, no caption.
3. **One of the four cases** → a caption **inside**, the first line of the card:
   bare figures or bars · one list of unlike things (own and others' lessons) · many alike tiles or fields · a form its first field
   does not explain. On a phone such a form lives in a sheet, and the sheet's title is its caption.
4. Otherwise nothing: the name goes to `accessibilityLabel` (R4).

### 3.2 The two looks, and what may stand above a card

| Look | How | Where |
|---|---|---|
| **Title** | in a list ★ `<ListCardTitle>`, in a card or as the header of a panel `<Text variant="sectionTitle" accessibilityRole="header">`: 17 phone / 20 tablet, `textStrong`, sentence case, **no count** (but for 102 · 7.16), one line that may wrap; a mark (button, chip, time of the snapshot) stands at its right edge | the first caption of a surface; every equal part of one list («Мои занятия», «Можно записаться») |
| **Part** | `<SectionCaption>`: 13 / 600, `textMuted`, on the left edge of its rows | inside the same surface, under a title, a person's name or a number |
| **Line of information** | `<Text variant="small" color="textMuted">`, `space.xxs` at the sides, **not** a header | above a card, at most one per page, only when it says something new: the period of the statistics, «Просрочено: 2 · Пора позвонить: 3» |

`ListCardTitle` stands on the left edge of the rows (`inset ?? useRowInset() ?? space.card`), `space.card` under the top edge of the
card, `space.lg` under the row before it when it is a second title, `space.xxs` above its first row; the hairline of the row before it
stays. `SectionCard` draws its title the same way inside the card. A `Hint` of a titled card is its second line, inside. Between cards
`space.block`, everywhere; the larger gap that made room for captions goes.

Never above a card: a heading, the name of a list, a day, a count, a hint. A segmented control, the toolbar, a button, a `DisclosureRow`
and a `Notice` are controls and stay where they are.

### 3.3 Kit (built in the shared package)

```ts
// src/ui/list-card.tsx
export type ListCardProps = { children?: ReactNode; /** ★ Name of a list without a visible title. */ accessibilityLabel?: string; testID?: string; style?: … };
/** ★ The title of a card of rows, or of one of its equal parts. `ListCard` finds the first one by its place; a FlashList passes `first`. */
export type ListCardTitleProps = { children: string; first?: boolean; inset?: number; right?: ReactNode; testID?: string };
// src/ui/section-card.tsx — ✎ title, description and action INSIDE the card; `bare` ✗ with its one use in /dev-ui
// src/ui/section-caption.tsx — ✎ comment only: a part inside a surface, never above a card
// src/ui/panels.tsx — ★ Panel.accessibilityLabel?: string
// src/ui/dialog.tsx — ✗ kicker
// src/screens/shell/HeadingSwitch.tsx ★
export type HeadingSwitchProps = {
  pages: readonly { key: string; title: string }[]; active: string; onSelect: (key: string) => void; testID?: string;   // `{testID}-{key}`
};
// src/screens/shell/SectionSwitch.tsx — SectionTitleSwitch on HeadingSwitch; its props and testIDs do not change
// src/screens/shell/DetailAppBar.tsx — ★ titleNode?: ReactNode (instead of the title text, under the back link)
// src/screens/shell/PlannerSegments.tsx — ✗
// src/components/schedule-row-time/ ★ the left column of every schedule row
export type ScheduleRowTimeProps = { day?: string; time: string; duration: string };   // width 88 with a day, 64 without, through widthForText
```

`Card` has `accessibilityLabel` already. `ScheduleRowTime`: the day `captionStrong` `textStrong` (up to two lines, only a far date needs the
second), the time `bodyBold` tabular, the duration `caption` muted.

### 3.4 Counters and zeros

| Written | Not written |
|---|---|
| a count that says what is hidden: «Прошедшие занятия (14)», «Выданные (3)», «Выполненные ДЗ (2)», «Показано 50 из 214», «Требуют внимания · 5» | a count in a title of a list on the screen: «Мои занятия · 7», «Ближайшие занятия · 12» (spoken in the list's label) |
| the count of a segment or a filter («Проверка · 9», «За неделю 64»), of an action («Выдать всем (3)») | a lone zero: «0 за 7 дней», «записано 0», «0 учеников», the topic without numbers — the site's words («номеров пока нет», «пока никто не записался») or nothing |
| a fraction with its zero: «0/3», «0 / 300» | zero members of a list of counts: `joinCounts` («верно 4, не решено 2»); a status box with 0 on the review card |
| a **gauge** with its zero: the tiles of «Сейчас», «Платформа», the statistics — a tile that is there reads 0 | a note under a figure that repeats it or says «ничего нет» |

### 3.5 What a row shows

A row is a title, one caption (one fact) and at most one element on the right. «First of» means the first that applies.

CORRECTION (26.12.2026, the first walk of the test people): the red count of errors is no longer an element on the right, neither of a
lesson nor of a draft — it is a red chip with the site's word («ошибка подбора: 3») under the caption (CORRECTION, round 10: in the words of the lesson's own page,
«ИИ не подобрал номера · 3 ученика», of an only student «ИИ не подобрал номера»: two names of one thing). While «Идёт», the spinner or «Завершено» stands on the right of a lesson,
its caption says with whom it is («сегодня, 15:50 · 3 ученика»). «Идёт» follows the timetable, not the five minutes before it.

CORRECTION (test people, round 4). **Every list of today** — «Занятия», the panel of the day of all roles — runs «идёт → впереди → закончилось»
(`todayOrder`), and a finished lesson of today stays above the fold «Прошедшие занятия (N)» (CORRECTION (102 · 4.5): only while its whiteboard is open, an hour after its end). A **student's row** of a schedule has the figure of the
seats alone, «3/10»: «Осталось мест: 1» beside it in the next row meant the opposite of the same figure. An auto-titled **individual lesson** of his
is «Индивидуальное · Математика» (`studentLessonName`), not a bare «Математика» with the word in the caption. The **draft at the student** has the
caption «Черновик»; that he does not see it is spoken and stands on the draft's own page. The **topic** under a student's name on the page of
a lesson is written only when the lesson's name does not say it (`topicIsLessons`). In a **student's row** the topics his lesson's name leaves out are
«Ещё тема: Линейные уравнения» (`topicFact`), and a lesson the teacher has moved says «Перенесено учителем» — an open one «Перенесено · Ты в списке» —
in place of «Назначено учителем», first under the name. The figure of an **overdue homework** is grey in every list: red is the word «просрочено».
Two own lessons of a teacher at one time: «Накладка по времени», beside another state «Вы ведёте · накладка»; the hours under the date count that
time once. A pick that was lost is that chip in «Занятия» too, not a spinner (`useLostPicks`).

CORRECTION (test people, rounds 7, 9 and 10). A lesson of the coming week that is ahead and has students without one number says it at the end of its caption, «вт,
5 января, 16:00 · номеров пока нет»; one where only some of them have none — «… · у 1 нет номеров» (`useMissingNumbers`: the pages of the eight nearest lessons with
several students are asked for it).

| Row | Title | Caption | Right | Always spoken |
|---|---|---|---|---|
| **Lesson in «Занятия»**, the following lessons of the overview, the lessons of a student's summary | `lessonRowName`: own title; auto-titled with one student — his name (not in the student's own summary: «Математика»); else «Математика» | `formatLessonWhen` «сегодня, 17:00», «пт, 18 декабря, 18:30» · without a time «время не назначено» (red, as now) · an open lesson with nobody: « · пока никто не записался», over «· никто не записался» (the one second fact; it asks for attention) | first of: red count of errors · «Идёт» · spinner (AI) · «Завершено» as grey text, only above the fold · the student, when he is not the title · «3 ученика» | full title, when, duration, for whom, status |
| **Lesson in a list of a schedule** (S · T · D) | staff `lessonRowName`; student `nameNearTime` | the state word (green «Идёт сейчас», else `label` colour) · who leads (student) or the students (staff, when not the title) | seats «3/10» of an open lesson | the day, too |
| — its left column | «Сегодня» · «Завтра» · «Пт, 18 дек.», the time, the duration. CORRECTION (102 · 6.1, 3.3): the day at its first row in the part alone; «до 18:25» in the place of the duration | | | |
| **Lesson in the picked day** | the same | the same; staff: «Вы ведёте» heads it only when the day has both own and others' lessons (CORRECTION (102 · 4.4): and at the only lesson of a day; while it runs «Идёт сейчас · вы ведёте»); student: «Ты в списке» / «Назначено учителем» heads it wherever the list has no «Мои занятия» title | the same | the same, without the day |
| **Lesson on a student's card** («Занятия» tab) | auto-titled — its time with a capital «Пт, 18 декабря, 18:30»; own title as it is; auto-titled without a time «Математика» | first of: «Идёт» · «Завершено» (only above the fold) · the time (own title) · «время не назначено» · «60 мин». CORRECTION (test people, round 4): a lesson ahead with several students says how many, «60 мин · 5 учеников» (a TEACHER, from his `getSchedule`; CORRECTION (102 · 3.3): «до 19:30», «до 19:30 · 5 учеников»); a nearest lesson with another teacher is one muted line over the fold, «Сегодня, 17:40 — занятие с другим учителем» (`otherTeacherLessonAt`) | chevron of the fold, as now | everything |
| **Next lesson of the teacher's overview** (a card) | `lessonRowName` (`bodyBold` phone, `sectionTitle` tablet), no word above it | green «Идёт» while it runs, else `formatLessonWhen` | button «Открыть доску» | `next.label` / `next.labelLive` first |
| **Homework of a student** (list) | «ДЗ 2 · Логарифмы, Дроби» or its own title. CORRECTION (102 · 1.10): the first one of a topic has no number, «ДЗ · Логарифмы» | `deadlineCaption` (no change) | «0/3» | = |
| **Homework in «Проверка ДЗ»** (a card) | = | «до 18 декабря, 19:00 · через 2 дня», red when overdue, without the word «Срок» | boxes: solved «0/3» always, red and unmarked only above 0; no «Выполнено» inside the fold | = |
| **Draft in «Черновики ДЗ»** | one student — his name; several — the draft's title. CORRECTION (102 · 2.1): several — their names, «Вера, Кирилл, Саша», from the fourth on «… и ещё 2»; in the head of the tablet's panel the draft's title | one: «Логарифмы · до пятницы» (the topic is what the title gave way to); several: «3 ученика · до пятницы» (CORRECTION (102 · 2.1): as of one). Only the deadline turns red when it has passed | first of: red count of errors · spinner · «1/3» partly issued · the number of problems (one student) | full title, `selecting` / `issuedOf` / `numberForms` in words |
| **Draft at the student** | the draft's title | «Черновик, ученик его не видит» | number of problems, or the spinner | + the deadline, «Открыть черновик» |
| **Entry of the journal** | = | = | «16:37» · «вчера, 15:30» · «14 дек., 11:20» | the same string |
| **Student in the overview** | = | «4 за 7 дней · вчера»; nothing solved → «активность 9 дней назад» | red count, only above 0 | = |
| **Student in «Звонки»** | = | = | badge only «Просрочено» / «Пора позвонить» | = |
| **Topic** | = | without numbers «номеров пока нет» | number of problems, never «0» | students only above 0 |
| **Number in the topic editor** | = | only what is missing or not saved; «не сохранено» yellow | = | the same parts |

### 3.6 Dates

| What | Function | ru |
|---|---|---|
| a lesson, one line | `formatLessonWhen(startsAt, now, locale, days, zone)`, `days` = `dict.planner.common.days` | «завтра, 17:00» · «пт, 18 декабря, 18:30» · «сб, 15 ноября 2025, 12:00» |
| the day of a schedule row | ★ `lessonRowDay(startsAt, now, locale, labels, zone)` [MOBILE] | «Сегодня» · «Пт, 18 дек.» |
| a past moment in a feed | `formatPastMoment(…)` | «16:37» · «вчера, 15:30» · «14 дек., 11:20» |
| a deadline in a sentence of the staff | `formatDayMonthTime(value, locale, zone, now)` | «18 декабря, 19:00» |
| every other short date of the app | ★ `shortDay`, `shortDateTime(value, locale, zone = DEVICE_ZONE, now = new Date())` | «24 нояб.», «24 нояб., 16:00»; far «24 нояб. 2025, 16:00» |

The year is written only by `yearMatters`: more than 300 days away, before or after — not «another calendar year». `shortDay` /
`shortDateTime` replace `planner/shared/row-date.ts`, `teacher/card/short-date.ts`, `teacher/students/short-when.ts` and the local copies in
`developer/panel/logic.ts`, `calls/logic.ts`, `stats/logic.ts`; each area deletes its own. A line that starts a sentence or a title gets a capital
(★ `capitalized` in `src/domain/text.ts`, moved from the student's `schedule-model`), a caption does not. `deadlineCaption`, the bell's `formatNotificationTime` and dates with seconds do not change.

A line that names a consequence is drawn with the hints off (O10): `about.notes.visibility`, the missing file of a new topic, `aiOff` of
the settings, `aiPick.replaceWarning`, the reason of a blocked number, «всего до срока ≈ …» (a value).

### 3.7 Screen by screen

Screens that are not listed keep their captions as they are (they had none above a card). «Title» and «part» are the looks of §3.2.

| Screen | Phone | Tablet |
|---|---|---|
| `student.home` | next lesson: no word above the name · homeworks: no caption · week card: title «За 7 дней» with the flame chip at its right, the figures under it · «Мой прогресс»: title inside its card, the hint under it | left panel: lesson, homeworks, no captions · right: the week as a soft panel with its title, then «Мой прогресс» as a title |
| `student.lesson` | header subtitle `lessonHeaderLine` · topic under the number only when there are several · «дополнительный» at an extra number | the same; «План занятия» stays the title of its panel |
| `student.homeworks` | segments, no caption | «Активные», «Выполненные» are titles of the two parts of the list |
| `student.homework` | subtitle only with an own title · «Фото решений», «Осталось 4 из 5» already inside | = |
| `student.deadlines` | cards on top → month with the day → one card: titles «Мои занятия», «Можно записаться» only when both are there; no days, no counts (cases: 97-student §2.6) | the same list flat in the right panel under the cards on top |
| `student.info` | title «ЕГЭ · ОГЭ», subtitle `egeMeta`; three cards of figures with their titles | the same with `ShellAppBar` |
| `student.number` | no caption over the statement; the note says itself what it is | = |
| `shell.settings` | sheet «Имя и пароль»: no captions, a divider · «Напоминания» is the title inside its card | = |
| `teacher.home` | next lesson · «Требует внимания» and «Ученики» are titles inside their cards · ✗ «Материалы» | titles of the panels as now · «Ближайшие занятия» becomes a title (a second equal part) · ✗ «Материалы» |
| `teacher.students`, `calls.list` | no caption; calls: the line of information only for a part of the list | the summary of a student: his name is the head, «Домашние задания» and «Занятия» are parts |
| `teacher.student.about` | the four fact blocks and «Коротко от ИИ» **keep** their titles inside (bare figures); the note card has none (spoken `notes.title`), under it `notes.visibility` always | = |
| `teacher.student.review`, `.assign`, `.lessons` | the student's drafts first, no caption · a homework: «Ответ» is a part, the statement has no caption · a lesson's set: one list, chip «дополнительный», one hint line | = |
| `planner.lessons` | title switch · «Составить» · one list, untimed first · fold of the past | the list panel the same; the detail: name, «когда · 60 мин · кто ведёт» (CORRECTION (102 · 3.3): «когда, 16:00–17:00 · …») |
| `planner.drafts` | title switch · «Новое ДЗ» · one list · fold «Выданные (N)» | the same; with nothing prepared the fold opens by itself |
| `planner.lessonNew` | segments · search «Имя или логин ученика» · list without a caption · form: one card, labels only | two panels, no titles |
| `planner.draftNew` | the same chooser with «Кому ДЗ — …»; form in one card; subtitle only «По итогам занятия «…»»; several students: a card of check rows without a caption (spoken `studentsLabel`). CORRECTION (102 · 2.1): one student has «Ещё ученику» under his name, and with more the same check rows | left who and when, right the tasks, no titles |
| `planner.lessonBoard` | subtitle «сегодня, 17:00 · 60 мин» (CORRECTION (102 · 3.3): «сегодня, 17:00–18:00») · no clock before the entry window · «Просятся на занятие» stays the title inside its card (people without it say nothing) · extra tiles follow the main ones | = ; leaders in the head of the class panel |
| `planner.draftBoard` | subtitle = state · row of actions: primary takes the rest of the width, the deadline its own, two rows when they do not fit | R17; ✗ the title «Ученики» and the caption under it |
| `planner.schedule` | month with the day → one card (teacher: titles «Мои занятия» / «Можно вести» when both kinds are there; developer: none) | right panel the same; R29 (cancelled by 102 · 1.9) |
| `content.topics`, `.topic`, `.topicEdit`, `.number` | no captions; a teacher's number: statement without one, «Ответ» is the title of the second card (two alike cards) | the same |
| `developer.panel` | «Статус»: four cards with titles («Сервер», «Запуски ИИ сегодня», «Сейчас», «Платформа»), incidents are a part; «Настройки»: eight cards named by their switch or title | the same titles in the panels |
| `developer.journal` | one card from the first entry to the last, no days | = |
| `developer.accounts` | no caption; «Новый аккаунт» is the sheet's title | the panel's title |
| `stats.main` | the period line, then three cards with titles inside, their marks at the right; «Тема», «Учитель», «Требуют внимания · 5» are parts | not moved |
| `/demo`, `/dev-ui`, `/dev-math` | `SectionCard` by itself | = |
| `board.*`, `lessonCall.main` | nothing: captions there are parts inside a sheet | = |

`subtitle` of a header (the site's line over the title) is allowed only for: the lesson's time, the state of a draft, the source lesson of a new
homework, the topics of a homework with its own title, the lesson and topic of «Занятие», the level of the exam, the topic of a number.
✗ the student's name under «Новое ДЗ»: he stands in the field.

---

## 4. `ApiClient` — 12 members, 136 methods (was 134)

| Member | Before → after | Delta |
|---|---|---|
| `teacherStudents` | 23 → **24** | ★ `getStudentHomeworkDrafts`; ✎ `getTeacherHome` (no `stats`), `cancelHomework` (returns the draft), DTOs with `LessonNaming` |
| `planner` | 30 → **31** | ★ `setHomeworkPlanDeadline`; ✎ `listHomeworkPlans`, `getHomeworkPlanNewForm`, `createHomeworkPlan`, `getHomeworkPlanBoard`, `regenerateParticipant`, `saveLessonItems` |
| `shell` | 11 | ✎ `listNotifications`, `subscribeRealtime` |
| `studentStudy`, `studentWork` | 10, 11 | ✎ DTOs with `LessonNaming` |
| `developer` | 7 | ✎ `getServerMonitor` (`latest.sources`) |
| `accounts`, `calls`, `stats`, `content`, `board`, `lessonCalls` | 4, 3, 3, 19, 9, 4 | = |

`API_METHOD_COUNT = 136`, sum comment «11 + 10 + 11 + 24 + 4 + 31 + 3 + 3 + 19 + 7 + 9 + 4 = 136»; doc lines of `ApiClient`: `04 — … (24)`,
`05 — … (31)`.

### 4.1 Signatures

```ts
// ── 4. teacherStudents (24) ──
/**
 * ★ `GET /teacher/students/{studentId}/homework-drafts` · T own drafts · D every draft · homework prepared for this student and not
 * issued to him, newest first, at most 5. Errors: `404 studentNotFound`.
 */
getStudentHomeworkDrafts(studentId: string): Promise<StudentHomeworkDraft[]>;
// cancelHomework ✎ a homework issued from a draft makes the student's part of it a draft again; the notices about its solution go.
// getTeacherHome ✎ without `stats`.

// ── 6. planner (31) ──
/**
 * ✎ `GET /teacher/homework-plans?drafts=&issued=` · T own · D any · `createdAt` desc. A draft is issued when it has students and all of
 * them have the homework. Both numbers 30…300, clamped; `issued` absent or 0 = folded: those rows are not read. Errors: —
 */
listHomeworkPlans(query?: HomeworkPlanListQuery): Promise<HomeworkPlanList>;
/**
 * ✎ `GET /teacher/homework-plans/new-form?lessonId=[&studentId=]` | `?studentId=` · T own · D any · `topics` with the marks of the only
 * member, without marks for several. Errors: `404 lessonNotFound` · `404 studentNotFound`.
 */
getHomeworkPlanNewForm(src: { lessonId: string; studentId?: string } | { studentId: string }): Promise<HomeworkPlanNewModel>;
/**
 * ✎ `POST /teacher/homework-plans` → 201 · `numberIds` present = a set picked by hand: deduplicated, unknown ids dropped, sorted by
 * number, ready at once, `plan: "skipped"`; no AI, no budget, works with the AI off. Absent = the AI selects.
 * Errors in this order: `400 topicAndDeadlineRequired` · `404 topicNotFound` (legacy) · `400 selectAtLeastOneStudent` ·
 * `400 tooManyStudents` · `400 pickNumbers` (nothing known in the array) · `400 tooManyMain` (`params.max = 40`, never cut) ·
 * `500 createFailed` · `429 rateLimited`.
 */
createHomeworkPlan(input: CreateHomeworkPlanInput): Promise<CreateHomeworkPlanResponse>;
/**
 * ★ `PATCH /teacher/homework-plans/{planId}` body `{ deadlineAt }` · T own · D any · homework already issued from the draft keeps its own
 * deadline; no journal row, no notification. Bucket of `api:homework-plan`, 30 / 60 s, with issue and delete.
 * Errors: `400 topicAndDeadlineRequired` (missing, not storable, not in the future) · `404 draftNotFound` · `429 rateLimited`.
 */
setHomeworkPlanDeadline(planId: string, deadlineAt: IsoDateTime): Promise<{ deadlineAt: IsoDateTime }>;
// regenerateParticipant ✎ `edit: true` works for a draft too (`editInstructionRequired`, `editNeedsItems`); `addCount` is ignored for it.
// saveLessonItems       ✎ a manual change of a DRAFT is recorded as well (`editedAfterPlan`); its topic and auto-title follow the set.
// issueHomeworkPlan     ✎ a draft with an auto-title gives the homework `title: null` («ДЗ N · Тема» is built when shown).

// ── 1. shell ──
// listNotifications ✎ the newest 20 and every older unread row, at most 100 more, newest first.
// subscribeRealtime ✎ `notifications-changed` reaches only its `userId`, whatever the role: the bell is read again, the page is not.
```

Query keys: `["planner","listHomeworkPlans",{ drafts, issued }]` (the prefix still invalidates all), `["teacherStudents",
"getStudentHomeworkDrafts",studentId]`.

### 4.2 Types

```ts
// src/api/types/shared.ts
/** ★ How a lesson is named. Rendered by the server in the session locale and the device zone (94 R1); the app never builds a title. */
export type LessonNaming = {
  /** The full title: «Математика, пятница 18:30» or the teacher's own. For questions, notifications, the call, files. */
  title: string;
  /** The title is automatic: a list of the staff puts the only student's name in its place (`lessonRowName`). */
  autoTitle: boolean;
  /** The name beside a day or a time: «Математика», or the teacher's own title. */
  nameNearTime: string;
};
// …is a part of (`title` moves into it): LessonListItem, LessonBoardModel (planner.ts) · ScheduleLessonDto (student-study.ts) ·
// TeacherStudentLesson (teacher-students.ts) · ActiveLessonDto, UpcomingLessonDto (student-homework-lesson.ts).
// StudentOverviewDto.current.lessons[] += nameNearTime: string | null (null with `title: null`).
// Only `title`: pendingJoinRequest, sourceLesson, BoardView, LessonCallPage, CreateOpenLessonResponse, notifications.

export type NotificationType += "homework-submitted";                          // primitives.ts, NOTIFICATION_TYPES
"homework-submitted": {                                                          // NotificationParamsByType
  assignmentId: string; name: string; title: string | null; order: number; topics: string; photos: number;
  /** Over the whole homework, the freshest verdict of every number; absent while no check has ended. */
  correct?: number; incorrect?: number; uncertain?: number;
  /** The last check found no number of this homework in the photos. */
  nothingFound: boolean;
};
DashboardRealtimeEvent += { kind: "notifications-changed"; occurredAt: IsoDateTime; userId: string };   // RealtimeEvent: seven kinds

// src/api/types/planner.ts
LessonListItem += { leaders: LessonLeader[] };                                   // ★ as on the board, primary first: the panel of a tablet names them (§3.7)
export type HomeworkPlanListItem = {
  id: string; title: string; deadlineAt: IsoDateTime | null; createdAt: IsoDateTime; topicTitle: string | null;
  participantsCount: number; readyCount: number; failedCount: number; issuedCount: number;
  /** ★ Students whose set the AI is still selecting. */ pendingCount: number;
  /** ★ The only student and the size of his set; null for several. */ soloStudentName: string | null; soloItemsCount: number | null;
};
export type HomeworkPlanListQuery = { drafts?: number; issued?: number };                                        // ★
export type HomeworkPlanList = {                                                                                  // ★
  serverNow: IsoDateTime; drafts: HomeworkPlanListItem[]; issued: HomeworkPlanListItem[]; draftsTotal: number; issuedTotal: number;
};
export type HomeworkPlanNewModel = {
  /** ✎ «По итогам занятия «…»» with a source lesson, else null. */ kicker: string | null;
  members: { id: string; name: string; login: string | null }[];                                                  // ✎ + login (namesakes only)
  sourceLessonId: string | null;
  topics: ComposeBoardTopic[]; aiAvailable: boolean;                                                              // ★
};
CreateHomeworkPlanInput += { numberIds?: string[] };                 CreateHomeworkPlanResponse.plan: CreatePlanOutcome;   // + "skipped"
export type HomeworkPlanItem = Pick<LessonBoardItem, "id" | "homeworkNumberId" | "number" | "conditionLatex" | "reason" | "studentStatus">;
HomeworkPlanParticipant += {                                                                                      // items sorted by number
  studentLogin: string | null; editedAfterPlan: boolean; /** Anchor of the 15-minute stale timer. */ planRequestedAt: IsoDateTime;
  /** Every mark of the student, for the picker. */ statuses: Record<string, HomeworkNumberStatus>;
  inHomeworkUntil: Record<string, IsoDateTime>;
};
HomeworkPlanBoardModel: ✗ daysUntilDeadline, ✗ topicTitle; ★ topicIds: string[]    // the topics of the draft, first in the picker
LessonNewFormModel: ✗ kicker                                                        // R14
// src/api/types/entities.ts: HomeworkPlanParams += manualEdits?: Record<string, IsoDateTime>

// src/api/types/teacher-students.ts
export type StudentHomeworkDraft = { id: string; title: string; deadlineAt: IsoDateTime | null; numbersCount: number; selecting: boolean };   // ★
TeacherHomeSummary: ✗ stats

// src/api/types/server-monitor.ts
export type { AvailabilitySourceName } from "@/domain/availability-sources";
export type AvailabilitySourceDto = StoredSource;      // { source; status; okCount; totalCount; error: string | null; reportUrl: string | null }
ServerMonitorView.availability.latest += { sources: AvailabilitySourceDto[] };     // [] for a check made before 23.12.2026
```

### 4.3 Error codes

| Code | HTTP | Method | Dictionary leaf | Note |
|---|---|---|---|---|
| `pickNumbers` ★ | 400 | `planner.createHomeworkPlan` | `apiPlanner.homeworkPlans.pickNumbers` | «Выберите номера для ДЗ.» |
| `tooManyMain` | 400 | + `planner.createHomeworkPlan` | `apiPlanner.lessonItems.tooManyMain` | `params.max = 40` |
| `topicAndDeadlineRequired` | 400 | + `planner.setHomeworkPlanDeadline` | `apiPlanner.homeworkPlans.topicAndDeadlineRequired` | «Укажите срок сдачи в будущем.» |
| `editNotForDraft` ✗ | | — | removed | |

### 4.4 Limits (`src/api/types/limits.ts`)

`LIMITS.olderUnreadNotificationsReturned: 100` · `LIMITS.homeworkDraftsAtStudent: 5` · `POLLING.bellSettleMs: 1000` · `RATE_LIMITS["api:homework-plan#issue-delete"].methods`
+= `planner.setHomeworkPlanDeadline`. Undo: 5 s for a removed number (`UNDO_REMOVE_MS`), 20 s for an issue (`UNDO_ISSUE_MS`), both constants of the
planner area.

### 4.5 Domain modules (pure, 1:1 with the site's tests, all in the shared package)

| Module | Work |
|---|---|
| ★ `join-counts`, `homework-solved` (`isCountedAsSolved`, the only home), `homework-anchor`, `homework-submission-notice`, `folded-list` (+ ★ [MOBILE] `nextFoldedShow(show, total)`), `homework-plan-list`, `exam-kind`, `topic-number-drafts`, `availability-sources` (without the network client) | new |
| ✎ `lesson-when` (R32), `auto-title` (+ `lessonNameNearTime`, `lessonRowName({ title, autoTitle, nameNearTime }, studentName)` → `{ name, student }`), `time-zone` (+ `yearMatters`), `dates` (§3.6; styles `weekdayDayMonthShort`, `weekdayDayMonthYear`, `dayMonthShortYear`), `open-lesson` (+ `scheduleListParts`), `homework-deadline` (+ `homeworkDeadlineText`), `homework-plan` (`daysUntil` in calendar days of Moscow), `lesson-list` (on `folded-list`; `nextLessonShow` = alias), `notification-text`, `dashboard-refresh`, `teacher-attention`, `teacher-pulse`, `exam-scores`, `availability-check` (+ `hasBrokenRegion`, `MIN_REGION_NODES`), `deadline-caption` (far date with its year) | re-ports, each with the smallest change of its callers |
| `journal-query` (✗ `groupJournalByDay`, `JournalDay`) | the developer area: its callers are only there |

---

## 5. Screens, routes, links

**40 screens, the registry, the placements and the dock do not change.**

### 5.1 `ScreenParams`

```ts
"student.info": { exam?: "oge" } | undefined;                       // ✎ ?exam=oge; ЕГЭ has no param; unknown → ЕГЭ (`examParam`, over parseExamKind)
"planner.draftNew": { lessonId?: string; studentId?: string };      // = the shape; ✎ without params it is the student chooser, not «не найдено»
```

`/student/info ?exam` in the route table and in `parseAppLink`; `src/app/(student)/student/(tabs)/info.tsx` reads it.

### 5.2 Links to the card of a homework

| Link | Target |
|---|---|
| `/{teacher\|developer}/students/{id}/review#homework-{assignmentId}` (`homeworkReviewHref`; the notice, the history, «ДЗ ученика» of a draft) | `teacher.student.review { studentId, assignmentId }`: unfolds the card, also inside «Выполненные», scrolls to it, flashes it |
| the same with a broken anchor (`#homework-%`) | `teacher.student.review { studentId }` |
| `…/students/{id}#homework-{assignmentId}` (old rows) | as the first line |
| the same homework asked for again on the open screen | the card again (R24): `navigateTo`, case `stack`, after `closeOverlays()` sets the query params of the top screen when screen and path params are equal; the list is read again |

`HOMEWORK_HASH_PREFIX` of `targets.ts` → `homeworkIdFromHash`. No new `NavTarget`. ★ `AppNavigation.setParams(params: Record<string, string |
undefined>): void` — acts only on the focused screen, adds no history.

### 5.3 Titles and back links

`screen-titles.ts`: `planner.drafts` → ★ `m.shell.tabs.drafts` «Черновики ДЗ» (a test compares it with `dict.planner.lessonsSection.drafts`).
Back link of `planner.draftNew` (opened from the list) and `planner.draftBoard`: «Черновики ДЗ». Loading titles: «Занятия», «Черновики ДЗ», «Домашнее задание», «Тема».

---

## 6. Realtime, notifications, journal

| What | Rule |
|---|---|
| `notifications-changed` | published by `ctx.notify.homeworkSubmitted` / `pruneHomeworkSubmitted` for every user whose rows changed; `shouldReceiveRealtimeEvent`: `event.userId === viewer.id`, **before** the DEVELOPER branch; the teacher's focus set does not matter |
| the bell | staff: 1 s after the first event of a burst; a student: 1.5 s after every event, as before. `refresh-scheduler.ts` rings and returns: no plan, no prefixes, nothing stale. `invalidation.ts`: the kind has `[]` for a student and must not fall through to `STAFF_MEMBERS` |
| `homework-submitted` | recipient — the issuer (TEACHER or DEVELOPER); without one, everybody who starred the student. Row id `homework-submitted:{assignmentId}:{userId}`. `raise` / `update` / `remove` / `none` by `submissionNoticeAction`. A FAILED check, a mark of the teacher, an upload in which every photo was already there are no news. Never throws, no journal row, no limit |
| «new» in the open bell | by `id` **and** `createdAt` |
| journal | `homework_plan.edit` is written for the edit of a draft too (label «ИИ-правка ДЗ»); `developer.availability_check` meta += `sources`; a changed deadline writes nothing |
| a student | nothing about a draft; an undone issue sends what a cancel sends today (nothing) |

---

## 7. Mobile strings (`src/i18n/mobile/*`, ru + en; the site's texts come by `npm run sync:i18n`)

| Key | Change | Owner |
|---|---|---|
| `m.shell.tabs.drafts` | ★ «Черновики ДЗ» / “Homework drafts” | shared |
| `m.student.home.weekTitle` | ★ «За 7 дней» / “Last 7 days” (R9) | student |
| `m.student.info` | ✗ the group | student |
| `m.studentWork.homework.titleLoading` | ★ «Домашнее задание» / “Homework” | student |
| `m.teacher.home.{lessonNow, lessonToday, lessonTomorrow, lessonOn, lessonWith}` | ✗ | shared (R32) |
| `m.planner.schedule.nothingElse` | ★ «Других занятий впереди нет.» / “No other lessons ahead.” | planner |
| `m.planner.lessonBoard.joinRequests` | ★ «Просятся на занятие» / “Asking to join” (FINISH: the site's title has the count in it, a title has none — §3.2) | planner |
| `m.planner.draftBoard.studentCard` | ★ «Карточка ученика» / “Student card” (FINISH: the last row of a student's sheet on a phone, whose title is his name) | planner |
| `m.planner.lessonsList.signedUp`, `m.planner.draftNew`, `m.planner.draftBoard.numbersAria` | ✗ (`common.studentForms`, `createForm.totalTime`, the picker) | planner |
| `m.developer.status.budgetSpent`, `m.developer.actions.resetBudgetTitle` | ✎ «запуски», not «бюджет» | developer |
| `m.content.number.condition`, `m.content.topic.title` | ★ «Условие» / “Statement”, «Тема» / “Topic” | developer |
| `m.content.list.createAction` | ✗ → `dict.topics.list.newTopic` | developer |

`student.homeworks.kicker` in `teacher/students/student-summary.tsx` → `m.shell.tabs.homeworks`. The word is «срок», never «дедлайн», for the staff too.

---

## 8. Ownership

| Area | Screens and components | Mock | i18n | Tests |
|---|---|---|---|---|
| **SHARED** (first, one agent) | `src/{api,domain,navigation,app,providers,services,ui}/**`, `src/components/**`, `src/screens/shell/{HeadingSwitch,SectionSwitch,DetailAppBar,PlannerSegments,screen-titles,index}`, the smallest compile fix anywhere | `src/mock/{store,fixtures}/**`, `context.ts`, `controls.ts`, `rules/**` except below, the call sites of R20–R22 and the names of R13 in every member | `sync:i18n`, `m.shell.tabs.drafts`, `m.teacher.home` | `domain-*`, `contract-drift`, `mock-rules`, `mock-fixtures`, `nav-*`, `shell-routes`, `shell-services`, ★ `mock-homework-notice` |
| **planner** | `src/screens/planner/**` | `members/planner.ts`, `rules/lesson-signature.ts` | `planner.ts` | `planner-*`, `mock-planner-*` |
| **teacher + calls** | `src/screens/{teacher,calls}/**` | `members/{teacher-students,calls}.ts`, `rules/student-delete.ts` | `teacher.ts`, `calls.ts` | `teacher-*`, `calls-*`, `mock-teacher-*`, `mock-calls` |
| **student + shell** | `src/screens/student/**`, the rest of `src/screens/shell/**`, `src/components/photo-crop/**` | `members/{student-study,student-homework-lesson,shell}.ts` | `student.ts`, `student-work.ts`, `shell.ts`, `common.ts` | `student-*`, `mock-student-*`, `mock-shell`, `shell-*` |
| **developer + content + stats** | `src/screens/{developer,content,stats}/**`, `src/domain/journal-query.ts` | `members/{developer,developer-accounts,content,stats}.ts`, `rules/{server-monitor,statistics}.ts` | `developer.ts`, `accounts.ts`, `content.ts`, `stats.ts` | `developer-*`, `content-*`, `stats-*`, `mock-{developer,accounts,content,stats}*` |

`board` and `lesson-call` have no work in this sync. An area that needs a change in a shared file writes it in its report; it does not fork the file.
`tests/visual/screens.mjs` is appended by every area (one block per area, at the end of its account).

---

## 9. Work packages

Gate of every package: `npm run typecheck`, `npm run lint`, `TZ=Europe/Moscow npm run test`.

### SHARED (one agent, now)

**S1 — dictionaries.** `npm run sync:i18n -- /home/user/web_shetya`: 20 files, 9 changed; then 106 TypeScript errors (measured). Every break gets the
**smallest** change, layouts are the area's: the replacement keys are in the tables `97-staff §1.2`, `97-student-shell §1.2`, `97-developer §1`. Where a key was a
whole line of layout:

| Where | Until the area comes |
|---|---|
| `PlannerSegments`, both planner lists | the file goes, `titleNode={<SectionTitleSwitch …/>}`; the three captions of the lessons list go (one `ListCard`, untimed first) |
| both schedule lists | `belowHidden` / `belowAllInDay` lines go; empty → `empty.student` / `empty.staff`; `ownBadge` → `calendar.legendMineTeacher` |
| `settings-form.ts`, `settings-tab.tsx` | `SettingsGroup.title` (97-developer §2.3), nine groups may stay |
| `TeacherHomeScreen`, `overview-model.ts` | «Материалы» goes with `TeacherHomeSummary.stats`; `whenOf` = «Идёт» or `formatLessonWhen` |
| `about-facts.tsx` | `joinCounts` over `about.counts.*`; the speed fact goes |
| `StudentInfoScreen` | labels `student.info.{ege, oge}`, still segments |
| `week-card.tsx`, `streak-model.ts` | `solvedTodayForms` |
| `answers-section.tsx`, `journal-logic.ts`, `panel/logic.ts` | the nearest new key; tiles without a note |
| `members/planner.ts:1615` | `edit` of a draft → `errors.notImplemented`, `// SYNC-TODO(planner)`; `tests/mock-planner-sets.test.ts:978` goes |

**S2 — contract.** §4.1–§4.4 in `src/api/**`, `contract-drift` (136). Stubs: `setHomeworkPlanDeadline`, `getStudentHomeworkDrafts` → 501. `listHomeworkPlans` answers the new
object at once (counts are cheap), its screen reads `drafts` and, when asked, `issued`. New required fields get their value when it is a one-line
query, else the neutral one with `// SYNC-TODO(<area>)`: `statuses: {}`, `topics: []`, `sources: []`.

**S3 — domain.** §4.5 with the site's tests; `tests/domain-deadline-caption.test.ts` loses its `lessonWhen` part.

**S4 — mock core.**
- `ctx.titles.lessonNearTime(row)`; ★ `ctx.titles.naming(row): LessonNaming` — every member spreads it, nobody fills the three fields by hand.
- `rules/notifications.ts`: `createNotifications(core, q, { emit })`, `homeworkSubmitted`, `pruneHomeworkSubmitted`, `list` (97-student-shell §3.3) and the six
  call sites of R22, each after its transaction.
- `rules/realtime.ts`: the filter of §6.
- `store/cascade.ts`: R20, with its comment. `store/schema.ts`: `MockAvailabilityCheck.sources: StoredSource[]`; `controls.ts`: `"oneSilent"`.
- ★ `rules/homework-edit.ts`: `interpretSetEdit({ instruction, current, studentId, mainTopicId }): { remove: string[]; add: string[] }` (R21), used by the issued
  homework now, by drafts and lessons in the planner area.

**S5 — navigation.** §5. `navigate.ts`: R24 (how `router.setParams` behaves after a `dismiss` is checked by `native-tests/navigation-state`, not assumed).

**S6 — fixtures, revision 9.** `drafts.ts`, `homeworks.ts`, `lessons.ts` by 97-staff §3.7; nine rows of `homework-submitted` in `notifications.ts` by
97-student-shell §3.5, params and texts computed by the rule's own pure functions; the availability row of `journal.ts` by 97-developer §3.6; `coverage.ts` for all.
Then recount what tests pin. `PERSIST_BUSTER` v3.

**S7 — kit and services.** §3.3; `lesson-number-picker`: `PickerNumber.blockedReason?: string | null` (disabled, the reason in place of the footnote, read by the screen
reader); `src/services/realtime/**` (§6), ★ `src/services/number-drafts/` (R31) with its cleaner in `session-provider.tsx` and in the demo reset.

**S8 — documents.** `docs/foundation.md`: section «Sync of 23.12.2026, evening (98)» (136 methods, `LessonNaming`, `ctx.titles.naming`, the two notify rules, `homework-edit`,
the kit of §3.3, date helpers, `number-drafts`, `setParams`), the lines on `PlannerSegments`, `SectionCard`, `Dialog kicker`; `README.md`: 136 methods. The design doc is
done. `CLAUDE.md` is the orchestrator's (§14).

### AREAS (four agents, in parallel, after SHARED)

**A1 planner** — 97-staff §2.1–§2.8, §3.5 rules 2–7, 9–11; 97-developer §2.5 for the developer's schedule. R6, R7, R17, R18, R27–R29.
1. «Занятия»: the row of §3.5, one list, menus and questions with the full title. 2. «Новое занятие»: chooser and texts. 3. Lesson board: header, clock, extra chip.
4. Schedule: `ScheduleRowTime`, two titled parts, «Отказаться». 5. «Новое ДЗ» with the chooser and `LessonNumberPicker`. 6. The draft: header, actions, deadline sheet, tiles and the
number card, add sheet, AI sheet, undo. 7. «Черновики ДЗ» with the fold. 8. Mock: `setHomeworkPlanDeadline`, manual creation, topic and auto-title after every change of a set, the edit
through `interpretSetEdit`, `issue` with `title: null`.

**A2 teacher + calls** — 97-staff §2.9–§2.11, §3.5 rule 1. 1. Overview without «Материалы», titles inside, the lesson card of §3.5. 2. Student card: drafts on two tabs, `joinCounts`,
note card, review head, lessons tab, the repeated link (R24). 3. «Выдать ДЗ»: counted numbers disabled. 4. «Новый ученик», summary panel. 5. Calls: calm rows, the line of
information. Mock: `getStudentHomeworkDrafts`.

**A3 student + shell** — 97-student-shell §2.2–§2.10, §2.12 (B4 and the list). R5, R9, R26. 1. «Обзор». 2. Homework header. 3. «Занятие». 4. «Расписание»: the seven cases. 5. The note
with ★ `note-footer`. 6. «ЕГЭ · ОГЭ». 7. Settings. 8. The bell: rows of the notice, `newsKey`, up to 120 rows.

**A4 developer + content + stats** — 97-developer §2, §3.4 (`rules/server-monitor.ts`, `finishAvailabilityCheck`). R10, R11, R30, R31. 1. «Статус». 2. Availability sheet.
3. «Настройки». 4. Journal. 5. Topics, editor, number page over `number-drafts`. 6. Statistics on a phone.

### FINISH (the orchestrator)

Delete `groupByDay`, `formatDate`, `formatShortDate`, `formatDateWithTime`, unused `zonedYear` and dead strings; ★ `tests/section-captions.test.ts` (below); `npm run
test:native`; `npm run test:visual`, a look at every changed screen, then `-- --update` once.

---

## 10. Tests

- Ports and changes: `97-staff §6`, `97-student-shell §6`, `97-developer §6`. The site's `page-scroll` and the network half of `availability-sources` are not ported.
- `contract-drift`: 136 methods, the event union, `LessonNaming` in six DTOs.
- ★ `tests/mock-homework-notice.test.ts`: the scenarios of the site's `homework-submission-notify.integration.ts` but its race.
- `mock-planner-drafts`: list object and portions, manual creation (0, 41, unknown, twice the same; the AI off; order of checks), deadline (past, foreign, 429), undo → a draft again
  in the list, on the board and at the student, `title: null`.
- `mock-planner-sets`: an edit of a draft removes and adds only what is asked, never a counted number; «убери … параметр» by the statement (R21).
- `navigation-state` (native): the bell over the review of the same student → one review screen in the stack, the card shown both times.
- `domain-dates`: `shortDay` on 31 December for 3 January has no year; 301 days away has one; ru and en.
- ★ `tests/section-captions.test.ts` (FINISH): `SectionCaption` and `variant="kicker"` are used only in `lesson-call/call-menus`, `stats/parts/{block-head,journey-body}`,
  `teacher/students/student-summary`, `teacher/card/review-number-card`, `developer/panel/server-monitor-block`, `board/board-conditions-sheet` and the `/dev-*` galleries. A new user is a
  heading above a card until somebody shows otherwise.
- `tests/visual/screens.mjs`: + `draft-new-chooser`, `draft-solo` (`hp_solo`), `draft-past` (`hp_past`), `draft-partly` (`hp_issued`), `draft-full` (`hp_full`), `student-info-oge`, `teacher-notifications`.
- By hand, on a phone (390 and 360) and a tablet, light and dark: no heading above a card on any screen of §3.7; the left column of a schedule row with a large OS font.

---

## 11. Corrections written into the 97 files

| File | Note |
|---|---|
| `97-sync-staff.md` | R27: the subtitle of the board says «завтра» · R6: no duration in the caption of a lesson row, §2.2 and §2.9 · R13: `TeacherHomeSummary` has no lessons; `LessonNaming` is in `shared.ts` · R2, §3.7: the fact blocks of «Об ученике» keep their titles · R18, R19: rows of drafts, no chevron · R20–R22: the un-stamp, the interpreter and the prune are in SHARED · R21: words of a statement · R25: two rows are allowed · R32: `lessonWhen` goes in SHARED · R17: a tablet with one student |
| `97-sync-student-shell.md` | R9: the week card keeps its figures, the sentence does not come back · R5: a fraction keeps its zero · R2: «Активные» / «Выполненные» of a tablet are titles · R4: the label of a container · R32: the old `lessonWhen` goes now · R13: `LessonNaming` · R22: call sites are in SHARED |
| `97-sync-developer.md` | «97-sync-lessons» is `97-sync-staff.md` · R32: `yearMatters` in `time-zone.ts` · R30: the types come from the domain · R31: the store is a service · R10, R11: accepted · R22: `deleteTopic` prunes in SHARED · R29: the line for the empty panel |

---

## 12. Not ported, and what the app has instead

| Site | App |
|---|---|
| Scroll reset of Next.js, same-page anchors, `AppLink` | a pushed screen starts at its top; R24 for the same screen again |
| Section state in the address (`?past=`, `?drafts=`, `?issued=`) | state of the screen with the same steps and limits |
| Meta titles, order of `h1`–`h3`, hover titles, hotkeys | `accessibilityRole="header"`, `accessibilityLabel` |
| The offline toast at a tap in the bell | the target opens and shows its cache or `LoadFailure` |
| Telegram bot and alerts, clients of check-host and Globalping with their retries | the mock computes the outcome; the panel shows it |
| CI, integration tests on Postgres, site snapshots | scenarios on the mock (§10), `npm run test:visual` |
| Prisma migrations `reopen_cancelled_homework_drafts`, `availability_sources` | fixtures of revision 9 |
| Prompts of the AI with the statements of the set | R21: the mock understands the words |
| Nightly sweep of photos and its prune | nothing: the notices go with the deletes |

---

## 13. Owner questions

None blocks the work and none is left open. Choices the owner will meet on his phone, in case he wants them otherwise:

1. The week card says «За 7 дней» over its figures «12 решено · 3 с ошибками»; the site says one sentence instead (R9).
2. A lesson row says only when the lesson is; its length is on the board and in the schedule (R6).
3. A draft shows its numbers as tiles and one card, as the lesson board of the app does; the site lists them with their statements (R17).
4. The statistics on a phone are three cards with their names inside (R1, R10); the site did not touch that page.

---

## 14. `CLAUDE.md`

Applied by the orchestrator together with the shared layer:

- Precedence: `98` > `97-*` > `96` > `95-*` > `94` > `93-*` > `92` > `91-*` > `90-*` > `00`–`09`; item 0 becomes this file («the sync to the site of 23.12.2026,
  evening, `437cbe8..47513190`: no heading above a card, the homework draft built from the parts of a lesson, the teacher's notice of a sent solution, availability
  from two sources; single source of truth for names, shapes, codes, routes, params and for what a row, a title and a caption show; 12 client members, 136
  methods, 40 screens») with `97-sync-{staff,student-shell,developer}.md`; `96` with `95-*` becomes item 1, «binding except where 98 supersedes it; ScreenIds, the registry and the
  dock are still ruled by it»; the rest moves down by one.
- Counts: 134 → 136 methods; `FIXTURES_REVISION` 8 → 9.
- **Layout**: «no heading above a card, a list or a form; a caption stands inside, in the four cases of design doc §1b».
- **Styling**, sanctioned exceptions: + «a typed text that is not saved (topic editor)».
- **Hints**: + «a line that names a consequence is never a hint».
- **Time**: «the year only beyond 300 days (`yearMatters`)»; lesson names beside a time are `nameNearTime`, in lists of the staff `lessonRowName`.
- Titles that switch pages: + «Занятия · Черновики ДЗ»; the two exams `HeadingSwitch`.
- Services: + `number-drafts`; components: + `schedule-row-time`; mock: `ctx.titles.naming`, `ctx.notify.homeworkSubmitted` / `pruneHomeworkSubmitted`, `rules/homework-edit.ts`.
