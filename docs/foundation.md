# Foundation reference

Public API of the shared layers, as reported by the agents that built them. Area screens and mock members build on these; read the section you need before writing code. The code is the final authority — if a signature here disagrees with the source, trust the source and fix this file.

The newest section is **«The owner's list of 02.01.2027 (102)»** (`docs/spec/102-owner-list.md`): the weeks of every calendar, the day said once, the one read of the live lesson, a question that is held until it is finished,
one homework for several pupils.

The section **«After the first walk of the test people»** right below lists the small shared pieces of the rounds (`docs/qa/`), among them **«The tenth walk»**,
**«The ninth walk»** — long lists, a school that is a year old —, **«The eighth walk»** — the one look of an empty place, the teacher's contact —, **«The seventh walk»** — what is known of a number for one student —, **«The sixth walk»** — a tablet that is turned or split — and **«The
fifth walk»** — what survives a lost connection and a closed app;
**«Sync of 01.01.2027 (101)»** — what the latest sync with the site (`docs/spec/101-sync-contract.md`) added to the shared layers: the whiteboard of A4 sheets with names, the question about the AI at the entry, the last press of a mark;
**«Sync of 27.12.2026 (100)»** — the sync before it: consent to the AI, the
legal documents, the rules of the platform, work without the AI; then, each older than the one over it, **«Sync of 24.12.2026 (99)»**, **«Sync of 23.12.2026, evening (98)»** and **«Sync of 23.12.2026 (96)»**, the video call's engine, provider and
host, `ctx.submissions`, `ctx.lessonCalls`, the personal AI shares; **«December sync (94)»**, what the sync of 21.12.2026 did.
Where an older line further down disagrees with one of them, the newer section wins.

## After the first walk of the test people (26.12.2026)

- **Links** — `student.deadlines` takes `{ day?, lesson? }` (`?day=2026-12-27&lesson=…`; a day that is none is dropped, `dayParam`),
  `student.homework` takes `checked?: true` (`?checked=1`: opened from a finished check). `NavTarget` has neither: they are links of the app itself.
- `useOpenedFrom()` (`@/navigation`) → the page of a tab that lies right under the calling pushed screen, or null (another pushed
  screen, nothing). The second page of a section is told apart («Звонки», «Черновики ДЗ»). The words of the back link are
  `useBackTitle()` of `@/screens/shell`. Pure rule: `openedFrom` in `navigation/opened-from.ts`. A screen is drawn **before** the navigators
  commit the state with it: never take `getRootState()` in a first render for the state the screen is in.
- `deadlineCaption(…, zone, { withTime: true })` — «до понедельника, 20:00», «до 16 января, 20:00» on the page of the homework itself; a row
  keeps the day alone. Every form of a deadline that is ahead has its «до»: «сегодня до 20:00», «завтра до 20:00» («новое · сегодня, 20:00»
  read as the time the homework was set).
- `NumberTile waiting?` — a hand-in that waits for the teacher: outlined, only without a status, said by the caller in the
  `accessibilityLabel`. The selected tile keeps the mark of its status, so its width never depends on the selection.
- `useClearedMark(key, value, onMark)` → `{ mark, restore }` with `<ClearedMark onRestore pending? disabled? testID />` (`@/components/cleared-mark`) —
  after a second press on the lit mark «Снимаем…» while this write is on its way (`pending`; default `disabled`, the cool-down), then «Отметка
  снята · Вернуть» for 8 s from the answer on, while the app is in front; a refused write is never «снята»; `mark` stands in place of the owner's handler. Over the buttons where
  they are pinned to the bottom, under them on a page. An option of `StatusOptionGroup` has the test id `{testID}-{value}`.
- `topicOfSet(bank, ownIds, classIds?)` (`@/domain/topic-of-set`) → the `initialTopicId` of `LessonNumberPicker`; `speedScale(texts)`
  (`@/domain/speed-scale`) → «8 из 10», in the open list «1 — медленно», «10 — быстро».
- `UndoToast` stands above the dock and the window of a call by itself; render it beside the `Screen`, not in it. `undoLabel` / `onUndo` may be
  left out, `undoDisabled?`, `onDismiss?` (a round ✕), `note?` (a grey line that may count down, not spoken).
- `NumbersOverview` — up to six numbers (`STRIP_HOLDS_ALL`) are all in the row, in the order of the homework. Of more, the row is the one the
  page was opened with (`keepStrip(shownIds, numbers, selectedId)`): a solved number stays in its place, one picked in the sheet joins at the
  end. `namedIds` — numbers a line of the page names («Верно: 204») have a tile too. «Все номера» is drawn only when the row lacks a number;
  the review of a homework (`ReviewHomework`) does the same. The selected tile comes to the middle of the row by itself, once per selection.
  `m.common.numbers.prefix` («Номера начинаются с 051») stands over tiles that show tails; `numbers.range` is gone.
- `PhotoGridItem.locked?` — the photo opens but has no ✕.
- `<SeatsFigure taken capacity testID? />` (`@/components/schedule-row-time`) — the people and «3/10», one element, «Занято 3 из 10»; on a
  window under 375 the people stand over the figure.
- **Formulas** — an inline formula that fits a line is never broken (`math/whole-formulas.ts`, runs before the site's line-break script in the
  WebView and on web; `--mc-whole: 0` switches it off, a board card does). `MathContent` says «Формула записана с ошибкой» under a statement
  with an unreadable formula (`buildMathDocument(value).broken`; `brokenNote={false}`, as in `MathPreview`, hides it).
- `NumberSelectCard` — a null or blank `conditionLatex` is said («Условия на платформе нет»); `conditionUnread` — the read failed, so nothing is claimed.
- `DateTimeField` shows the weekday («пт, 01.01.2027, 23:59»); a field too narrow for it drops the weekday, never the year.
- `LessonRow` — `errors` (a red chip with the word, under the caption) is apart from `mark` («Идёт» · spinner · «Завершено»); while a mark stands
  on the right the caption says with whom the lesson is. `lessonRunning(lesson, now)`: «Идёт» by the timetable, not by the five minutes
  before it and the twenty after.
- `LessonNumberPicker initialTopicId?` — the topic to begin with (the lesson's own).

### The second walk (26.12.2026)

- **`@/services/homework-memory`** — what a teacher typed into the last homework, in memory until the sign-out (`forgetHomeworkMemory`, called by
  `clearSessionData`): `rememberDeadline(iso)` after a homework was issued, drafted or moved, `lastDeadline()` (null once it has passed);
  `handDraftSeed({ studentId?, deadlineAt?, note?, minutes?, numberIds? })` right before «Новое ДЗ» is opened and `takeDraftSeed()` in it — given
  once; `rememberWish(planId, { note, minutes })` / `wishOf(planId)` (`subscribeWishes` for a component): the server keeps the numbers of a draft, not
  the words they were asked by. A reset of the demo data forgets all of it, too.
- `useDeadlineSuggestion()` (`@/components/date-time`) → `<DateTimeField suggestion />`: «Как в прошлый раз: ср, 30 дек., 20:00», the first line of
  the date sheet; one press sets it and closes the sheet (round 5). The field drops a suggestion that is set already, has passed or is out of its
  bounds. `DateTimeField open? onOpenChange?` — the form opens the sheet with its own button, `m.common.deadline.set` («Поставить срок»).
- **`@/components/mark-footer`** — `<MarkFooter redo explained next? onNext? onDone error? testID?>{marks}</MarkFooter>`: the foot of every sheet
  where a teacher marks one number. `explained` — the number is yellow: «Засчитан: … Чтобы переделать — «{redo}»», over the marks and
  without a kept room (the third walk); one 44 button, «Дальше: № 305» (test id `{testID}-next`) or «Готово» (`{testID}-done`). `children` —
  the marks with their own `ClearedMark` over them. The owner speaks `error`. `<MarkMeaning shown redo silent? />` — the same line without the
  button; `silent` while a window over it marks the same number and speaks the line itself.
- **`HomeworkCheckFollower`** (`src/providers`, mounted by `ShellEffects` for a student) — while a homework is with the check it reads
  `listHomeworks` every 5 s (15 s after three minutes, never in the background); when the check has ended it reads the page of that homework, then
  the deadlines, the number, the progress and the streak, and the bell last. Pure part: `endedChecks`, `nextCheckWait` (`@/domain/check-follow`).
  The three minutes count from the first read made after the hand-in: a merge into the list does not move its time.
  The list of homeworks is therefore an active query for the whole session of a student. `useAppActive()` (`@/navigation/use-screen-live`) — the app
  is in front, for work that belongs to no screen.
- **`checkSummary(results, numbers, texts, askedId?)`** (`@/domain/check-summary`, texts `m.studentWork.check`) — the one line about a finished
  check, on the page of the homework and in the bell: «Верно: 204 · Засчитано не с первого раза: 207 · На фото не нашли: 211». Made of the
  marks as they are now: a verdict that disagrees with its mark is not said. Null — nothing to say; only when `results` is empty does the
  site's own «номера не распознаны» fit. `counted` — it names a yellow number, so «засчитано с ошибками: 1» under the bar is left out.
- **The checks a device remembers** (`@/domain/check-record`, hooks `src/providers/check-records.ts`) — the server sends the latest check alone and does
  not say when a number was given. `CheckRecord` = the results, the numbers those photos could have held with their marks, and the number that
  was open at the hand-in. `useCheckRecords(assignmentId, assignment)` — the records of one homework, the newest first (page of the homework, page of
  a number); `useKeptCheckRecords(ids)` — for the rows of the bell (`recordOfRow`); `useNoteAskedNumber(assignmentId)`; `useBellRows()` — the bell as
  it is cached, asks nothing. The newest record follows the marks, an older one stays as it was read. `isMissingIn(record, id)` — «на фото не
  нашли» of one number. The entries live in the query cache (keys `studentWork.checkRecords` / `.askedNumber`), so a sign-out takes them. Written by
  `HomeworkCheckFollower` for every homework the bell has a result of; the page of such a homework is read once when the device has none.
  The teacher's side is `checkedNumbers` / `useCheckedNumbers` (`src/screens/teacher/card`): the numbers a homework had when its last check ended.
- `NumberCheckLines` (`src/screens/student/work`) — what the checks have said about one number, on its card and on its page: «на фото не нашли» and
  the last verdict, called «Прошлая проверка» when it is of an earlier check (`isEarlierVerdict`).
- `student.lesson` takes `number?` (`/student/lesson?number=312`): the card of that number is open, once; and `lesson?` (`?lesson=les_1`, 102): which of his lessons he comes for when two are on at once — open now, it opens, else the
  link is the plain one. Then the params leave the address.
- `tilePrefixLength(numbers)` (`@/domain/number-focus`) — what the tiles of a homework may cut off: nothing up to twelve numbers («204» in place
  of 010204 is another number of the bank). `commonPrefixLength` stays for the topics of the bank. `NumbersOverview captionTone="strong"`.
- `LessonNumberPicker` — (between the two parts since round 9: «Уже заданы (7)») the numbers with a `blockedReason` stand after the others, folded under «Уже засчитаны (5)» (`pickerRows`); a picked one
  stays above. Words `m.common.numbers.counted` / `.allCounted`, the same in «Выдать». `topicsMeantIn(text, topics)` lives in
  `@/domain/topic-of-set` now: the topic a teacher means in his own words, also by the stem of a word.
- `FileViewer onRemove?(file, index) removeLabel?` — a bin in place of «скачать / поделиться»; the owner asks and removes, and closes the viewer after
  the last file. `FileViewerModal overlay?` — his question: iOS presents a window only from the one on top.
- `ProgressHistorySheet currentAssignmentId?` — no «Открыть ДЗ» to the homework it was opened from (as `currentLessonId`); `onClosed?` — the sheet has
  gone, the place to bring the number's own sheet back.
- `useHomeworkNews()`, `useHomeworkChange(assignmentId)`, `useReadHomeworkNews(assignmentId, looking)` (`@/screens/shell`) — what the bell knows of the
  homeworks, for their rows and pages: «новое» / «изменено», what the teacher has changed within a day, and its rows marked read while
  the homework is open and in front. They read nothing themselves: the shell owns the read of the bell.
- `<TeacherContact variant="signIn" | "row" | "button" />` (`@/screens/shell`) — whom a student writes to: reads `getMeta().loginHelpContact` itself, copies
  it at a press, keeps its place while it is being read, draws nothing when the school has set none.
- `BottomSheet scrollKey?` — what the sheet is about now: another key begins at the top («Дальше: № 305»); with a `footer` the window of a wide
  screen has one height for every key.
- `breakAtDot(text, fits)` (`@/domain/keep-together`) — «Открытое занятие» / «Логарифмические уравнения»: a title too long for a line breaks where
  its dot was, without the dot. Not for «ДЗ 2 · Тема». `nameLines(name, { fits?, lines? })` — the name of a lesson in any row, card or header (rows
  beside `ScheduleRowTime`: `SCHEDULE_NAME_LINE`); `keepLead(text)` — «ДЗ · Логарифмы» inside a sentence.

### The third walk (26.12.2026)

- **A dot never hangs at the end of a line.** `titleLines(text, width, fontSize)` (`@/domain/keep-together`): `ScreenHeader` (so `ShellAppBar`,
  `DetailAppBar`) and `BottomSheet` draw a string title through it — «Открытое занятие» / «Производная»; a title that fits one line keeps its
  dot, a short lead («ДЗ 2 · Тема», «№ 204 · Софья») takes the first word along, a name inside «…» is not cut. Pass the name as it is;
  a `titleNode` of your own is yours. `<FactLine facts variant? color? tabular? factLines? accessibilityLabel? testID? />` (`@/ui`) — facts, strings
  or nested `<Text>`s, that wrap between them; the mark before a fact is a view, so neither a reader nor the visual check sees it.
  Without an `accessibilityLabel` the parent speaks. `factsOf(line)` splits «a · b». The subtitle of a header, `ListRow subtitle` with
  `subtitleLines` ≥ 2 (of short facts: a part over 40 letters is a sentence, and the caption stays one text) and `BottomSheet subtitle` do it by themselves. `titleFacts(title)` — the same for a title whose
  width nobody measures: `ListRow title` with `titleLines` ≥ 2, the options of a `Select` and the heads of panels are a `FactLine` of it. `breakQuotes` —
  for a name inside a sentence of a phone's width. `breakAtDot` / `nameLines` stay for the name of a lesson in a row.
- `NumberTile skipped? busy?` — «не успел» (a dash, muted) and a running check (a ring, no colour of a status); the first that applies: `busy`,
  the status, `skipped`, `waiting`. `TileGrid columns={4}` from `widthForText(FOUR_TILES_WIDTH, fontScale)` points on: its tiles are `DenseTiles`. A grid of three with exactly four tiles is one row of four by itself where there is that room (`useRoomForFour`, round 10).
- `MarkMeaning` stands over the marks and takes no room while it is not shown (`MarkFooter`): the foot grows upwards.
- `PhotoGrid size="reading"` (`ReadingPhotos`, `@/components/files`) — whole and large, from the file itself; only `photos`, `onOpen`, `testID`, `style`.
- `BottomSheet subtitle?`, `ActionSheet subtitle?` — a small muted line under the title, read with it.
- `Notice tone="neutral"` — nothing is broken, only to be known: announced politely, never an `alert`.
- `NumberSelectCard` says «уровень 2» of a number whose code has a level (`numberLevel`).
- `usePinnedFooterInset()` (`@/ui`) — how many points the pinned footer in front takes above the dock, 0 without one and while the keyboard
  is up; of two panels side by side the higher one counts. `Screen` and, on a tablet, every `Panel` with a footer publish it themselves. The
  window of a call and its capsule stand above it.
- **Formulas** — one longer than its line breaks between its terms: the pieces of a bracket are held in `[data-mw-group]` while they fit the
  line (`whole-formulas.ts`; the site's pass looks through the wrapper, marked [MOBILE] in `math-line-breaks.ts`).
- `keepCheckRecord` — a number an earlier check has left to the teacher keeps that verdict in the record of the next one, when its photos do not
  hold it: read `record.results`, not the results of the bare check. An `UNCERTAIN` result keeps the mark its number had when it was first seen
  (`markedAs`): a different mark now is the teacher's answer, and «Проверит учитель» is over in the line (`waitsForVerdict`) and on the card (`isLookedAt`).
- `useResultNames()` (`@/components/lessons`) — the four marks of a lesson in the gender of the student: the page of the lesson, its dialogs, «Занятия» of his card.
- `lessonChips` — no «ошибка подбора» at a lesson of one student whose set has numbers: only an edit was refused.
- Mock: `interpretSetEdit` understands «оставь 519 и 520», «всего 5 номеров» (`cut: true` — nothing comes in the place of what goes; `locked` — what
  the caller will not take out); `ctx.lessonCalls.refresh(lessonId)` after anything that brings a student into the class.

### The fourth walk (26.12.2026)

- **Links** — `planner.schedule` takes `day` (`?day=2026-12-26`), `student.deadlines` also `signUp: true` (`?signUp=1`: he came for «Можно
  записаться»). What is no day is no param. A link to the schedule names its day whenever it means one: the page keeps the day that was picked last.
- **`student.homework` is a `stack` screen**, as `student.number` and every page of the staff: it lies over the page it was opened from, and
  «back» returns there with its day and its scroll. The URL is the same; the dock lights «дз» by the path, and a press on it leads to the list.
- **A second press on the lit item of the dock** — `navigateTo` finds the page in front already and calls `announceTabAgain()` (`@/ui`).
  `Screen` and every `Panel` scroll to their top by themselves; a page that owns its list takes `useListTop(listRef?)`
  (`@/components/list-page`); a page that has something else to go back to (a calendar — to today) `useTabAgain(callback)` (`@/ui`, `@/navigation`).
- `@/domain/schedule-days` — the rules of both schedules: `jumpDay(dayKeys, pickedKey, todayKey)` (the way out of an empty day: the next
  one after it, else the last one before it, never before today), `todayOrder(lessons, isOwn?)` → `{ ahead, over, folds }` (THE order of every
  list of today: what is on → what is ahead → what is over) and `dayOnce` (102: which rows of a list say their day). Their piece: `<ScheduleDayJump>` (`@/components/schedule-day-jump`; `quiet` — words
  alone beside another button), the words `m.common.schedule`. Since 102 no list leaves the picked day out: `withDayFolded` and `DayElsewhereRow` are gone.
- `CalendarDayCell.past` — the day steps back (no fill, muted figure and marks; the red of a homework stays). The student's month sets
  it; the staff's does not. The other fields of a cell — «The owner's list (102)». The diamond of a done homework is muted: yellow is of number statuses only.
- `@/domain/lesson-move` — the phone remembers from what time a lesson was moved: the notice has only the new time and names no lesson.
  `useKeepLessonMoves()` runs in `ShellEffects`; a page asks `useLessonMove()` (`@/providers`): `(lesson) => { from } | null`, `from: null` —
  it was moved, and neither this phone nor an earlier row of the bell knows from where (`startBefore`: the bell and the window of the lesson
  say one thing). `lessonOfNotice(row, rows, lessons, useLessonMoves())` — the lesson a row of the bell is about; `leftLessonOfNotice` — the open
  one he has given his place up at; `rowsOfLesson` — every row about it, also of one that is gone. What is **not** in the schedule may be said
  only when the schedule was read after the row had been written (`BellLessons.asOf`). Kept under `['studentStudy', 'lessonMoves']`, no
  request. Answers from before the mock put a new set of data in place are not compared (`dataBeganAt`).
- **What only the device knows** (moves of lessons, records of checks, wishes to the AI) lies in the query cache under keys that are no API
  method. «Освободить память» removes the answers of the server alone: `clearServerAnswers(queryClient)` (`@/services/query`), not `queryClient.clear()`.
- `useVisit()` (`@/navigation`) — a number that grows with every return to the page, from another one or to the app after more than a minute
  away: the reset key of what is kept «while the page is looked at» (`useStableGroups`). The focus of the navigator alone misses a locked phone.
- `useFrontPage()` (`@/navigation`) — the person is on this page, also while a file, the bell or the whiteboard opened over it covers it: what a
  page decides when a tablet is split asks this, not `useScreenFocused()`.
- `useLostPicks(lessons)` (`@/components/lost-picks`) — which of the AI picks that «still run» were lost: a list and the student card are not
  told since when a pick runs, so the page of a lesson old enough is read once (`getLessonBoard`, the cache of that page). `planStateOf` lives there too.
- A window (`useLessonSheet`) is drawn at ONE place of the tree in every state of its page: beside two different cards it began anew when
  the cards changed under it, and lost its answer and the guard of its buttons.
- **Reminders** — `planLessonReminders({ schedule, live }, now, texts, { time })` plans every own lesson of `getSchedule` that is ahead, not
  the nearest one alone; the one before the lesson says when the way in opens (`m.common.reminders.lessonSoonBody`).
- `useStudentNextLesson({ id, name }, enabled?)` (`@/components/student-next-lesson`) — the student's nearest lesson with ANY teacher, from his
  row in the list of students; null for a developer, a namesake, a failure.
- `ListToolbar` — the button is as wide as its words, and the row wraps by itself when the search has no room for its placeholder beside it
  (`lineWidth` of `@/domain/keep-together`): no label ends in «…» because of the search.

### The fifth walk (26.12.2026)

What a person has made is not lost by a look at another page, a tunnel or a closed app; and nothing is sent again behind his back (96 R38).
Which memory for what:

| What | Where | Lives |
|---|---|---|
| a typed **note** — the question to a number, the note about a student | the pending-writes queue: goes **by itself** when the connection is back; a question only once it is finished (`keep` / `release`, 102) | on the disk, until it is sent |
| a **shot** of a solution | `unsentPhotos`: waits for the next press | on the disk (picture and index), until the server has it |
| a begun **form** | `useKeptForm` | in the query cache, 7 days |
| what is drawn on a **whiteboard** | its outbox goes on **by itself** (94 R6): `boardParking` while the app runs, `boardDisk` after it was closed | on the disk, until it is sent, a day at most |
| a **mark** the server has not taken | `keepLostMark` + `<LostMarksToast>`: «Повторить» | memory, until the sign-out |
| what a **lesson** has said of a hand-in | `useLessonRecord` | in the query cache, 7 days |

- **`failedActionText(error, fallback)`** (`@/api`) — the text of an action the person has PRESSED: without an answer the caller's own line («Не
  удалось удалить занятие.»), else the server's words. Reads, the sign-in and `LoadFailure` keep `errorText`. After a `network` failure the caller
  also invalidates what a success would have changed: only the answer may have been lost.
- **`untilReadAgain(read)`** (`@/services/query`; it was the planner's) — a window or a dialog never awaits `invalidateQueries` / `refetch` without it: offline
  that promise stands still. Four seconds at most. `mergeLocalWrite` lies there too (it was the student's).
- **`useUnsentPhotos(place)`** → `{ photos, progress, failure, refusal, rejected, shots, outcome }`, an immutable snapshot (`@/providers`; rules and states
  in the header of `src/services/unsent-photos/store.ts`). `place` — `{ kind: 'homework', id }` or `{ kind: 'lesson', id: itemId, lessonId }`.
  `unsentPhotos.add(place, files, { cropping, hold })` the moment they are taken, `.settle(key, file | null, { hold })` after the crop window, `.send(assignmentId)` → `{ left }`
  for «Загрузить» and the big button, `.remove(keys)`, `.markTried(keys, handInId)`, `.dismissRejected(assignmentId)`; `useUnsentHomeworks()` for the rows,
  `useUnsentOfLesson(lessonId)` for a lesson. A homework shot goes up once by itself; `waiting` — no answer, no reason to say but the strip; `failed` — the
  server's `failure`, `limit.note(refusal)` for its wait. The shots of a lesson are sent by the page. `usePendingWritesCount()` counts them: the
  question before a sign-out names them. Pure: `src/domain/photo-batch.ts`, `sender.ts`.
- **`useKeptForm({ member, name, id? }, { empty, isForm, isEmpty })`** (`@/services/kept-forms`) → `{ value, change, forget, kept }`: `useState` for a form that
  must not be lost. `keptForms(queryClient, member, name)` — all of one name. A member that never goes to the disk (`developer`, `accounts`) keeps them in
  memory by itself. **Never for personal data and passwords**: a comment on a call to a parent does not go to the disk (06 §1.4).
- **`@/services/lost-marks`** — `keepLostMark(scope, { …, refusal })` in the `refused` of the queue, with the error, `dropLostMark(scope, key)` when the number is pressed again,
  `settleLostMarks(scope, dataUpdatedAt, valueOf, gone?)` after a read (the server had it, only the answer was lost; `gone` — the number is not there any more), `useLostMarks(scope)`; scopes
  `lesson:<id>`, `homework:<studentId>`. `<LostMarksToast scope onRetry pending />` (`@/components/lost-marks`) beside the `Screen`; while it stands, the page keeps its
  other floating cards back. `who: null` where the page is about one student. Emptied by `forgetHomeworkMemory`. **Why** it was refused is `refusalText(mark, fallback)` (null — no answer came),
  **how long** marks wait is `useMarksWait('lesson' | 'homework')`, one for all lessons and one for all homeworks (both `@/components/lost-marks`): never a state of the page, which may not be the one that has sent the
  press (101 §10.1). `forgetRefusals(scope, whoId)` — the words have been read, the mark stays lost.
- **`saveStudentProfile(studentId, { speed?, aiNote? })`**, `usePendingStudentProfile`, `getPendingStudentProfile`, `discardStudentProfile` (`@/providers`) — the teacher's
  note about a student through the pending-writes queue, only the fields he has changed; an untouched one is read anew before it is sent when the kept
  page is older than a minute (the students are everybody's). Words of the states: `m.common.noteState`.
- **`useLessonRecord(homeworkNumberId)`** (`@/providers`) — the last hand-in of a number on a lesson, its verdict and mark, after the lesson is over: the server gives a
  student no lesson that is. Kept by the shell from the answers of the live lesson; only the fields a student receives.
- **`useForegroundTimeout(active, ms, onEnd)`** (`@/services/clock`) — counts only while the app is in front and begins anew after a return: every line or card
  with a way back that leaves by itself.
- **`LoadFailure`** — without internet the card is grey: «Нет интернета», «Откроется само, когда связь вернётся»; it does open by itself.
- `planner.lessonBoard` takes `studentId?` (`?studentId=`): whose window to open over the board. `quoteIn` is in `@/domain/checker-note`.
- **`UndoToast tone? stays?`**, **`UndoCard`** (`@/components/undo-toast`) — `tone="error"` for what was not done; `stays` for a card that waits for an answer: the page
  gets its height through `useFloatingInset()`. Where it stands is `toastPlace` (pure): over the dock, beside a high window of a call. The window tells its
  rectangle by `setFloatingWindow`; `useFloatingWindow()` / `floatingWindow()` (`@/ui`) read it.
- **`BottomSheet holdHeight?`** — while `true` the sheet stays as high as it was, and a refusal over the button of its `footer` takes its room from the body: ✕ keeps
  its place. Pass `false`, not `undefined`, while there is nothing to hold.
- **`unsentPhotos.send(id)`** → `{ left, rejected }`: whoever hands a homework in stops for both. **`unsentPhotos.waitSeconds()`** — what is left of a wait the server has
  named, one for all homeworks; give it to `limit.hold(seconds)` of `useRetryWait()` when a page opens, not the refusal itself: its minute would begin anew.
- **`LostMark.pressed`** — of a homework mark: the newest photo and the doubts the teacher had before him. «Повторить» sends that (99 §5.2). `MarkFooter retry?` — «Повторить» beside its error.
- **`isWorthKeeping`** (`persist-policy.ts`) — a query whose last read found no server is written to the disk with the data it still has, as a successful one; TanStack drops it,
  and a page read a minute ago was not there after a restart without the internet.
- **`src/services/board-outbox`** — a whiteboard that is left with lines not sent yet hands its engine over; it goes on sending until the queue is empty or the board
  is closed, and whoever comes back takes the same engine. A photo that is on its way goes on with it (101 §9), but is not on the disk. `boardDisk.save(place, ops)` / `.read(place)` / `.forget(place)` keep what it has not sent for an app that is closed meanwhile (round 10; `board-disk.ts`): lines, shapes,
  texts, moves, removals and the pages he has added — no pictures, no lock; one write in half a second, 256 KB a board, a day. `forgetParkedBoards()` at a sign-out and a reset erases both, and resolves when the disk is empty.
- `useDarkOfflineStrip(active)` (`@/services/network`) — the strip about the internet over a page that is dark in both themes. `useLessonChecks(lesson, live, epoch?)`
  (`student/work`) — follows the checks of a live lesson from any page of the student: «Занятие» and the page of one number. `NumberTile unsent?` — a solution that was
  sent and has not arrived. `FileViewer spokenTitle?` — the name of the window for a screen reader where the drawn one is short.
- `useViewerRole()` (`@/providers/session-provider`) — the role, or null where there is no session at all (a gallery, a test): `MathContent` tells a student that a broken
  formula is not his mistake.

### The sixth walk (26.12.2026)

A tablet: held upright, on its side, sharing its screen. The rule of a window that changes is in `docs/design/glass-over-paper.md` §5.

- **Windows beside the `Screen`** — `Screen` builds two trees for `scroll` true and false, and a page with two returns by `theme.tablet` two more: what is
  inside is mounted anew when the window crosses 768 pt. So every sheet, dialog, action sheet, viewer and the crop is a sibling of the `Screen`, in one
  fragment, at the same place in every return; one that a component of the page brings along counts too. `tests/windows-beside-screen.test.ts` reads
  the source and fails otherwise; a place that may stay goes into its list with the reason why nothing is lost there.
- **`useWideTablet()`** (`@/ui`; `WIDE_TABLET_MIN_WIDTH` = 1000 of `@/theme`) — an iPad on its side. No page has a width of its own for that. Where
  words have to fit side by side, compare with `widthForText(WIDE_TABLET_MIN_WIDTH, fontScale)` (`ListToolbar`): a larger text needs a wider window.
- **`Panel`** — `footerAt?: 'content'` (the button under the last field; pinned when the content is higher than the panel, and only then told to
  `setPinnedFooterInset`), `floor?: 'soft'` (what the end of the content lies on, for the haze of the lower edge, `BottomFade`, `BOTTOM_FADE` = 56), `scroll={false}`
  (the body scrolls itself). The haze stands while content — not the empty room after it — is hidden, and never over a footer.
- **`BottomSheet`** — `size="wide"` (960, two columns; only from 1000 pt on and in a window wider than high), `place="bottom" | "topRight"` (a 520 card near the
  hand; a phone knows neither; nothing fades in, or the glass has no blur), `titleAction` (a control in the title row, 16 from ✕; under a title that needs the line). `useSheetWide()` — for what
  stands inside. `<SheetSplit head aside tail gap? />` is one tree in both forms: a turn moves the three and mounts none of them anew, which is why `aside`
  hangs by its place and the box takes its height. `PhotoSourceSheet` stands at the bottom by itself (`place="center"` where its button is higher), `ActionSheet` takes `place` too.
- **`usePinnedFooters()`** → `{ height, left, right }[]`, the same array while nothing changes: every button pinned over the dock, a panel's with its edges.
  `usePinnedFooterInset()` is still the highest of them. `toastPlace({ …, footers, tablet })` — the card stands over the button it crosses; on a tablet in the lower
  left corner, half of the window at most.
- **`ScreenHeader`** — a title that does not fit one line on a tablet is `pageTitleLong`, 24 / 28. Pass the name as it is.
- **`PhotoGrid size="reading"`** — `columns` (whole pages on the full width; one photo alone keeps its frame unless `1`), `compact` (the frame of a phone on a tablet).
  `MarkFooter` puts the marks and «Дальше» in one row inside a wide sheet.
- **`FilePane({ file, onOpenFull?, testID? })`** (`@/components/files`) — a file right in a panel, for `<Panel scroll={false}>`. The pages of the viewer it is made of are
  `DocumentPage` and `PageMessage`.
  A picture keeps its place through a turn; through a split too with `place={…}`, a `createPicturePlace()` the page holds.
- **`useChosenRow(pickedId, pageRef, panelRef)`** (`@/components/chosen-row`) — a list beside its panel that becomes a list alone, and back: the row he has pressed keeps its fill on the
  narrow page until the next press (`unmark()`), and comes into sight in both. One hook for «Ученики», «Темы», «Занятия», «Черновики ДЗ» and «Звонки».
- **`TileGrid dense`** — three tiles in less than `THREE_TILES_WIDTH`: no air inside them, or a six-digit number beside its mark is cut.
- **`MathContent size="large"`** — 20 / 36, text and formulas (`MATH_SIZES`; `estimateMathHeight` takes the font size as its fourth argument).
- **`pastMomentInWords(at, now, locale, days, zone)`** (`@/domain/lesson-when`) — «сегодня, 16:30», «вчера, 16:30», «22 дек., 13:01»: a past moment that stands alone. In a feed
  of today `formatPastMoment` leaves the day out.
- **`useDayPanelReveal({ inPanel })`** — on a tablet pass `inPanel: theme.tablet` and give `scrollRef` to the `Panel` of the month: the band is what the panel shows, less the haze. `hold()` (102) — the other way round: the panel stays where it is.
- **`planner.lessonBoard`** takes `homeworkNumberId?` beside `studentId?`: on which of his numbers to open him; without the student it is dropped, also from a link.
- **`correctedNow`** is never earlier than the answer it is corrected by: a page draws with the last tick of its clock, and for up to twenty seconds a card
  was behind the rows. A device clock that was set back stays set back.
- **`keepCheckRecord`** — an `UNCERTAIN` result also keeps `leftAt` (when that check ended), `looked` and `noted`. `useCheckRecords` asks `getNumberDetail` about the numbers
  that are «не решено» now and were so when the device first saw the verdict (`numbersToAsk`): a row written after the check, with no note in it and
  not at the time of a homework (both write the same row), and with the deadline it had when it was read last (`row`; a cancelled homework moves it and the
  bell says nothing), is the teacher's mark — he has looked, and «Проверит учитель» is over in the homework,
  on the page of the number and in the bell.
- **`turnedView`** (`@/domain/pinch-zoom`) — the view of a zoomed photo in a window of another shape: the same place in the middle, as large as it was.
- Colours: `rowSelected`; `segActiveBg` of the dark theme is lighter than its track.

### The seventh walk (27.12.2026)

- **`useStudentNumberFacts(studentId | null, enabled)`** (`@/components/student-number-facts`) → `{ settled, statusOf(id), inHomeworkUntil(id), noteOf(id),
  isOnLesson(id), isOnLessonAhead(id), openingTopicId }` — what the platform knows of every number for ONE student, for a sheet that offers him the bank (the bank knows no student). It
  reads what his card reads (`getAssignBoard`, `getStudentOverview`, `listStudentLessons`, `getStudentHomeworks`, the same keys), each read may fail in
  silence, and `settled` comes after 1.5 s at the latest: draw the cards then, or they change places under the finger. What has not answered by then stays unknown until the
  next opening. `studentId` null — nothing is
  asked, `settled` at once. The rules (`unmarkedLessonNumbers`, `unfinishedHomeworkNumbers`, `openingTopicId`, `numberNote`) are pure, in its `logic`;
  the words are `m.common.numberFacts`.
- **`PickerNumber.note`** — that line on a card of `LessonNumberPicker`, between the mark of a lesson and «уже в ДЗ до …»; when it speaks of a homework
  itself, leave `inHomeworkUntil` null. **`PickerNumber.counted`** — the number counts as done and can be picked all the same: a card as bright as the
  others in the fold «Уже засчитаны (5)». `blockedReason` is still for one that cannot be picked. A card picked in the open fold stays there; folded, it goes up.
- **`useSectionOpened(screen, callback)`** (`@/navigation`) — this first page of a section was opened by the dock, a link or «На главную» from another page. «Назад» says nothing: it only
  uncovers the page. Heard also by a page that something still lies over, before the navigation begins — so a page drops there what it kept for the way back.
  Its other half is `useTabAgain`: the section is in front already.
- **The search over the page it has opened** — `nav.isUnderSheet(link)` (the page under the bell or the search is the one `link` opens) and `nav.openInPlace(link)`
  (closes the sheet and puts the page in the place of that one, so «Назад» leads past it). `<NumberSearchButton />` (`@/screens/shell`) — the search in the
  header of a pushed page.
- **`ScheduleDayJump label?`** — a template with {date} in place of «Ближайшее — {date}».
- **`AllNumbersSheet`** — `note?` (one muted line first), `apart?: { title, ids }` (unmarked numbers of these ids in a group of their own at the end; one with a mark
  stays with its mark). **`NumbersOverview`** — «Все номера засчитаны» over a yellow one, «решены» when all are green. `m.common.numbers.oldMark(s)` — the one
  wording of «Отметка — с прошлой работы», on the homework and on the page of the number.
- **`lessonRowView`** takes `noNumbers` («номеров пока нет» of a lesson of today that is ahead, has students and no numbers, and no pick on its way or
  failed) and `leaders` (`m.common.lesson`; the developer's rows end with who leads the lesson). `lessonLeadersFact(leaders, texts)` is that fact alone, `lessonLeadersSpoken` the same aloud, with every name. In `LessonRowBase`
  the attention colour is of the first fact of the caption, not of what follows it.
- **`checkSummary`** — «Перерешать» names also the numbers the check had left to the teacher and he has marked «не решено». `texts.left` («Ещё сдать: 113, 120»)
  stands in place of `missing` while every unsolved number without a verdict is named; of a long homework, or when the teacher has given another number since
  (`MarkedNumber.later`, set by `keepCheckRecord`), the open one alone is «На фото не нашли: 120». Not «Осталось»: that word is of the figure under it, which counts
  the numbers to be solved again as well.
- **`isMarkOfOtherWork(records, id, status)`** (`@/domain/check-record`) — the number came with this mark and nobody has judged it in this homework: «Отметка — с прошлой
  работы», and no «перерешать» in the list. **`isUntouched(homework)`** (`student/work/sync-model`) — no check and no photo: only then the marks of a homework are
  called older. **`useReadCheckRecords`** — the records and `asking`: the page of a number is being read for the first time, and what they say may change.
- **`useHeldCredentials()`** (`teacher/students`) → `{ waiting, hold, release }` — a new password until «Готово», one entry that every mounted page follows: confirmed
  on one, it is gone from the others. A list shows whatever waits, the card of a student his own alone.
- **`useStudentNextLessonRead`** — `useStudentNextLesson` with `reading`, for a card that must not move when the answer comes.
- **`StatBox hintBeside`** — another box of the group has a note: the figure stays under its caption. **`student.deadlines ?top=1`** — the page from its beginning
  («Открыть расписание» of a newcomer); a link with `?day` alone brings the day into sight, also today.

### The eighth walk (27.12.2026)

- **`EmptyState`** has one look: at the left edge, `{ title, hint?, action?, variant?: 'panel' | 'plain', inset?, icon? }`. `panel` — a card with the usual padding, dashed inside
  another card. `plain` — a muted line without a side padding of its own, for a panel, a list or a sheet; where the container has none (`<Panel padded={false}>`, `<BottomSheet
  padded={false}>`) pass `inset={theme.space.card}`, as to its rows. With an `icon` it is the state of a whole page and stands in the middle (the board, the call). `hint` is a second line
  that the caller hides with the hints off. What the title says is in design doc §1a.
- **`BottomSheet`** with `scroll` lays a hairline over the upper edge of its body while something is hidden above it (test id `sheet-line-title`); another `scrollKey` begins without
  it. `useHiddenEdges()` is exported from `@/ui` for a scroller of one's own.
- **`TeacherContact`** (its props are in the list of the first walk) stands under the form of the sign-in, in a student's profile and on an empty «дз».
- **`useFirstHandIn()`** (`student/work/use-first-hand-in`) — no homework of his has ever had a check, nor photos that went to the teacher without the AI, also while it was off: «Реши в тетради и сфотографируй» is then said plainly on the card of an unsolved number, later
  it is a hint; and who sets the marks is said to him alone (102). Its rule is `hasHandedInNothing` (`@/domain/first-hand-in`). False while the homeworks have not been read.
- **`useStudentNumberFacts`** also knows the lessons ahead: `noteOf` says «На занятии завтра, 19:00» of a prepared one — one that has begun within 7 days wins, else the nearest —, `isOnLesson(id)` is true
  of a begun lesson alone and `isOnLessonAhead(id)` of one ahead; each takes the bank's own mark away (`lessonMark` `past` / `planned`), or a card says one lesson twice.
- **`AllNumbersSheet`** with `apart` heads the unmarked numbers left in the list «Заданы · 2» (`m.common.statuses.none.set`).
- **`m.common.actions.pickNumbers`** («Выбрать номера», the live main button of a form without numbers), **`m.common.speedForAi`** (the one name of the field of the speed).
- **`useStudentRowRead(student)`** (`@/components/student-next-lesson`) — the row of the students list of one student, `{ row, reading }`: the star and the nearest lesson with anybody.
- **`useLessonCall().left`** — the call he has just hung up, for 8 s (`CALL_LEFT_OFFER_MS`); `hangUp(inWindow)` — the red handset, `close()` says nothing of it.
- **`checkSummary`** lines carry `opens?` — the first number of a line that is the student's move, for a press on it; `missingNumbers` is its rule of «Ещё сдать» / «На фото не нашли», shared with the card.
- `ListRow titleColor?` — a title that is a state in the colour of that state («Ждём ответа учителя»).
- **`NumbersOverview` / `AllNumbersSheet` `waitingIds?`** — the numbers whose last solution waits for the teacher: outlined, and said so (`useNumberTile`). `waitingSaid?: 'aside' | 'caption'` puts
  the small outlined tile (`WaitingGlyph`, `@/components/numbers`; never without an outlined tile) before the words that count them; the line of a lesson has the same one.
- **`useWaitingHomeworks(homeworks, aiMode, now)`** (`student/work/use-homework-row-state`; `useLeftToTeacher` until the sync of 27.12) — the ids of the homeworks that wait for the teacher and in which nothing is
  red. Whatever counts or colours overdue ones asks it: the order of «дз», «Просрочено: 3» and «Все ДЗ» of «Обзор»; the month, the list and the top of «Расписание» have it as `HomeworkRowWords.settled`. `HomeworkRowWords.calm` — muted words, while the deadline
  beside them may still have its colour: «1 фото у учителя» (102).
- **`ScheduleRequests`** (`student/study`) — the one look of «Ждём ответа учителя»; **`AskTeacherRow`** — the question of a number before it is opened, in a homework and on the page of the number: the page
  keeps which one is open, a tablet that is split draws the field anew.
- **`Select status?`** — what has become of the last choice («Сохранено»), in the box before the arrow, so that nothing moves.
- **`FormNotice`** (`planner/shared`) — what stands over the main button of a form: `error`, or `ask` — a missing step in grey (`m.common.actions.tickNumbers`). **`m.common.aiWish`** — the one placeholder of the
  wish for the AI, in its three forms.
- **`useTeacherScheduleRead()`** — the teacher's schedule, null when it did not come: who waits for it waits no longer. `useStudentRowRead().reading` is false then as well.
- **`LessonCallButtonProps.leaderName?`** — of a student's lesson: a tablet keeps the room for «· Анна +1» in the button (`callButtonRoom`).

### The ninth walk (28.12.2026): a school that is a year old

The rule of long lists is the design doc §7. Its pieces:

- **`<ShowMoreRow count loading? onPress testID />`** (`@/components/show-more-row`) — «Показать ещё 13»: the rest of ONE list, in its place.
- **`useTopicFilter(topics, topic, onTopic)`** with **`<TopicTools numbers {...filter.tools} testID />`** and `<NumberNotFound digits onReset />` (`@/components/lesson-number-picker`) — the level of a topic and a known
  number, for a grid of its own; the picker has them already. `filter.shown` — the numbers left, `.missing` — digits no topic has, `.searching`, `.reset()` in the `onChange` of the select. Digits the topic has not lead to
  the topic that has them. Pure rules: `topic-filter.ts`. `<Select search={{ placeholder, clearLabel, nothing }}>` — a field over more than eight options.
- **`<PickedNumbers numbers onRemove limit? disabled? testID />`** with `pickedNumbersOf(topics, pickedIds)` (`@/components/picked-numbers`) — what is picked, by name, over the buttons of a form. `-{number}`, `-limit`.
  The chips wrap; from the third line on they scroll, `-more-above`, `-more-below`. `<NumberNotFound taken>` and `LessonNumberPicker taken` — the numbers the set has already: a typed one is «уже добавлен», not «нет».
- **`<TopicSearchField value onChange testID />`** (`@/components/topic-search-field`) — «Найти тему» over «Темы» and «Теория», with its ✕; the page empties it in `useSectionOpened`.
- **A `FlashList` whose header filters its rows** keeps, by default, the first visible row in its place when the rows change: cleared, a search carried the page to the middle of a hundred cards. `maintainVisibleContentPosition={{ disabled: true }}`, or
  `useKeepsPlace(filter, pending)` (`@/components/list-page`) where new rows may also come on top.
- `LessonNumberPicker`: **`PickerNumber.given`** — he has it to solve already, folded as «Уже заданы (7)»; `inHomeworkUntil` and a planned `lessonMark` mean it by themselves. Pass `useStudentNumberFacts(…).isGiven(id)`: it knows of a homework that is over and not
  done, and of a lesson ahead whose mark has given way to a note. `pickerRows(numbers, selected, { open, show? })`; `layout="inline"` draws portions of 30.
- **`unsentPhotos.add / settle(…, { hold: true })`** — the shot waits for `send`, nothing leaves: for a homework without the AI, where attached is handed in. `UnsentPhoto.tried === false` of a waiting one — held, not broken off.
- **`FileViewer footer? onIndexChange?(fileId)`** — the buttons of the page under the picture; never with `note`, never from a URL. The first row of a footer leaves `useViewerArrowRoom()` at each end: in a browser the arrows stand there.
- **`scheduleReach(lessons, now, zone)`** (`@/domain/schedule-days`) → the first day whose lessons are all known, a day key; the words are `m.common.schedule.reach`. `<ScheduleDayHead onPrev onNext />` — ‹ › of a picked day, `-prev`, `-next`.
  `useDayPanelReveal` moves a phone only for `DAY_HEAD_SHOWN`; ‹ › call its `hold()` first (102).
- `BottomSheet`: `back={{ label, onPress, testID }}` — «‹ Назад» in the fixed head, Android's back button too; `scrollStart` / `onScrolled` — where the content begins and where it is (keep it in a ref; a new scroller says where it begins, so the
  ref is never that of the one before); `onMeasured({ viewport, content })`; `titleLinesMax`.
- `NumbersOverview headline?` in place of «Осталось …»; `<FittedGrid least>` — as many equal tiles to a row as fit. `NumberTile solvedBefore?`. `Segmented onPressSelected?`. A `SheetAction` may have no `icon` (a list of places).
- `byNewestDone`, `doneDay`, `doneDayText` (`@/domain/done-homeworks`) — the one order of done homeworks, and their day in a row. `waitsForNumbers` (`@/components/lesson-row`) — today and tomorrow. `relativeDay` gives a date from the 31st day on (`m.common.lastActiveOn`).
- `ctx.q.namesakeLogin(id)` — the one rule of namesakes, over the whole school; no list looks for them among its own rows. `sortConsentRows` — the order of «Согласия родителей».
- `MarkedNumber.broken` of a check record — every unsolved number whose statement cannot be read: `checkSummary`, `missingNumbers` and `isMissingIn` leave it out of what is asked for.
- **Legal documents**: `useLegalSections(document, scrollRef, variant?)` → `{ button, sheet, sectionRef }`, `legalTypography(text)` — only for the eye —, `<LegalLinks short />`.

### The tenth walk (02.01.2027)

- **`useMissingNumbers(lessons, now)`** (`@/components/lesson-row`) → `countOf(id)`: how many students of a lesson with several have no numbers while the others do. It asks the pages of the eight nearest lessons of the coming week, as
  `useLostPicks` does; 0 until they are read. `<LessonRow missing>`, `lessonRowView({ missing, texts: m.common.lesson, until: m.common.schedule.until })` (`until` — the spoken end, asked for since 102); without `texts` a failed pick has the site's words. `waitsForNumbers` looks seven days ahead.
- **`useOwnNumbers(role, lessons, now)`** (`planner/schedule`) → what a row of «Расписание» says of the numbers of a teacher's own lesson (`ownNumbers`): the schedule does not know of a pick, so the nearest lessons of «Занятия» are
  read beside it, in the answer the overview has read already. The two pages must say one thing.
- **`<DeletedLessonToast>`** (`planner/shared/deleted-lesson`) — «Занятие удалено: …», a sibling of `<Screen>` on every page a lesson is opened from: a new such page needs it, or the answer is lost (it waits three seconds for the page
  that says it). `dropLesson` takes the row out of every list in the memory, the student's card too.
- **`useOpenedForSolution(worked, isUnseen)`** (`planner/lessons`) — the numbers that wait, or have waited since the student was opened, stand with their solution over the statement; only the solution is then brought into sight (`useCardReveal`).
- **`hasNoneFree(numbers)`** (`@/components/lesson-number-picker`) — of a topic as it is, not of what is picked: everything that is not counted he has already. The picker says it and opens «Уже заданы» itself; `-none-free`.
  `openingTopicId(topics, current, isGiven?)` passes over such a topic; `useStudentNumberFacts().openingTopicId` does it for every sheet.
- `Select open? onOpenChange?` — its sheet from a button elsewhere, as of `DateTimeField`. `Chip lines={2}` — a sentence that may take a second line.
- **`MathContent brokenNote="calm"`** — «Ошибка в условии, не у тебя» without «Спроси учителя», where there is nothing to ask about.
- **`MarkedNumber.redo`** (`@/domain/check-summary`, written by `keepCheckRecord`) — an earlier check of this homework has sent the number back and the last photos do not hold it: it stands in «Перерешать», not in «Ещё сдать».
- **The teacher's card**: `handWaiting(studentId, waitingPlace(item))` (`card/waiting-homework`) before «ДЗ» is opened from the overview → it opens on the first homework that waits (`waitingHomework`), or at its top when all that
  waits are numbers of a lesson. Until that is known, 1.5 s at most, the page is not drawn: shown at its top and moved a moment later it lost the mark that was pressed in between. Attached photos go by hand-ins, the newest
  first (`orderedGallery`, one order of the page, the viewer and the window of a number), those of earlier days under «Сдано раньше (25)» (`sentEarlierCount`). «Проверили ИИ и учитель» stands where he has decided on or changed a number
  (`contestedMarks`, at most six histories). «Выдать» opened from «Не решено» stands at those numbers (`unsolvedRowIndex`).
- **What a page remembers**: the tab «Все ученики» chosen by hand goes to the disk (`useStudentListState().choose`), the typed name goes when the section is opened from another one (`useTypedNameForgotten`; «Звонки», «Аккаунты»
  alike); the period of the statistics lives while the app is open (`useStatsPeriod`).
- `@/domain/lesson-move`: of two rows of the bell written in one moment the one about the move, or the cancellation, is the later.
- The scripted participant of a whiteboard (`rules/board-script.ts`) is, for a leader, a student who has come, never one marked as absent.

## The owner's list of 02.01.2027 (102)

What the owner answered to the ten rounds (`docs/qa/itog.md`): question 6 and every small item of «Хватит твоего „да“». What each item is stands in `docs/spec/102-owner-list.md`, §4 there is the list for the site. Every rule
and text of it is [MOBILE], beside the port and the dictionary of the site, so a re-port does not bring the old one back. One stands inside a port and has to be kept in it: the name of a homework without «ДЗ 1» (`withoutNumber` in `@/domain/auto-title`). Below
are its shared pieces.

### API and mock: still 13 members, 147 methods, 44 screens

- ✎ `studentWork.getLiveLesson({ lessonId? })` — of two lessons that are on at once the asked one, while he takes part in it and it is open for work; else the server's own pick, no error.
- ★ `HomeworkNumberMark { status, markedBefore? }` at every number of a pupil's homework, in the list and on the page: the «не решено» is older than the homework. Sent only when true; absent (the site's server), nothing is hidden. The mock's rule is
  `ctx.q.isMarkedBefore(assignmentId, numberId)`: by the day of the mark **and** the history — «неверно» over a red moves no day —, until a teacher has seen photos of this homework.
- ★ `HomeworkPlanListItem.studentNames` — full names, in the order of names; an answer without them (older, of the disk) falls back to the title of the draft.
- ✎ `getPlatformSchedule().counts` — of the whole drawn grid of `month`, not of the month alone.
- ✎ Names for a pupil in a call: ★ `ctx.q.shortNameIn(lessonId, user)` — «Артём К.», the one short form of the school —, for the whiteboard and, with a pupil as viewer, for both exits of `ctx.lessonCalls`. Leaders stay whole, the staff read whole names.
- `FIXTURES_REVISION` is 13, once for the list. The demo school takes 30 homework checks an hour from a pupil (`aiPerStudentHourlyLimit`); the site's default stays 10.

### Schedules

- ★ **`@/domain/calendar-weeks`** — the weeks of every calendar: `calendarWeeks(month, { fromKey?, atLeast? })` gives day keys, every week whole, no row added; each area maps them to its cells. `isOutsideMonth`, `foldsWeeks`, `drawnSpan` (of which days the marks have to be known);
  **`isDrawn(weeks, dayKey)`** — the one rule of the day panel; **`monthShowing(month, weeks, dayKey)`** — the one rule of ‹ › of the day, «Ближайшее — …» and links: a day that is drawn turns no month. `buildMonthWeeks` of the port has no caller but its tests.
- `MonthCalendar`: a cell has `outside` (pale, its marks in full ink), `own` (how many are his: from one on the solid dot, from two on spoken, `ownLessonsLabel`) and `figure` (written beside the mark from two on, at most 99). `legend?: { own?, other?, deadline? }` — the words of the line under the
  grid, each only where everything **loaded** has such a thing, so it keeps its height while months are turned; a `<Hint>`. `prevLabel?` — what ‹ says while weeks are folded.
- `useDayPanelReveal().hold()` — in the press of ‹ or › of the day, before the state change: the panel stays at its place on the screen in the very commit that changes the rows over it. The day and the month have to be state of the component that calls the hook.
- ★ `dayOnce(rows, dayKeyOf): boolean[]` (`@/domain/schedule-days`) — which rows of a list say their day; called once per part. The spoken name of a row begins with its day always.
- ★ `lessonUntil(lesson, now): Date | null`, `lessonUntilText(lesson, now, locale, until, zone)` and `endedEarly` (`@/domain/lesson-when`) — the end in the place of a length; null for a lesson without a time and for one that was finished before its time, as long as that end is ahead. «60 мин» of ONE
  lesson is written nowhere any more (`useLessonWhen` says «завтра, 16:00–17:00»); the pupil's window alone goes on speaking the length as well.
- The student's page (`student/study`): `studentMonth` (the fold of a phone), `homeworksToDo` → `ownScheduleRows` (his lessons and homeworks by time), `ScheduleHomeworkRow` — one row for the list and the day. The staff's: `staffLegend`, `saysOwn`, `withAnsweredDay`.

### The live lesson

- ★ **`liveLessonQuery(api)`** (`@/services/live-lesson`) — the one read of `getLiveLesson`, for every `useQuery` of it: it knows which of two lessons he has chosen. The key names no lesson. `tests/live-lesson.test.ts` forbids another `queryFn`.
- `useChosenLesson()` → `{ chosen, switchingTo, failed, choose(lessonId, { keep? }), closeFailure }`; outside React `readChosenLesson(queryClient)` and `chooseLesson(api, queryClient, lessonId, { keep? })`, which never rejects: `opened` · `closed` · `failed` · `superseded`. The choice lies with the kept
  forms and lives until the server calls that lesson closed; a switch that has no answer yet is in memory only, and the former lesson **and the former choice** stand when none comes.
- `student/work/lesson-choice.ts` (pure, with its table of cases): `openOwnLessons`, `tabLesson`, `lessonUnderTab`, `asksWhichLesson`, `keepsOpenPage`, `isKeptChoice` (a press on the lesson the server opens anyway, with nothing beside it, is no choice: the next lesson has to take the tab), `tabTurnsAt`, `linkedLesson`.
  `useLessonChoice` is the state of the tab: the page of a lesson is drawn only while `shows` is `page`, because it marks him present.
- An unsent shot of a lesson is dropped only when **that** lesson is closed (`isOpenInSchedule`): of two that are on the answer brings one.

### Homework of a pupil

- ★ `@/domain/first-hand-in` — `hasHandedInNothing(response)`, for `useFirstHandIn` and the hints of a new pupil. ✎ `homework-wait` — «Sync of 27.12.2026» below.
- `student/work`: `shownMarks(numbers, foundWrong)` — the marks a homework SHOWS; the type `ShownMark` refuses a raw number where a shown one is asked for. The records of checks, «Проверит учитель» and the verdicts take the raw ones. `foundWrong(records)` — a red this homework's own check has found stays,
  whatever the server says. `statementPlace(number)` → `text` · `pdf` · `none`, for a homework, the page of a number and a lesson (`useLessonStatement` reads the page of the number there, to know whether the topic has the file).
- **A question that is being written** — `queue.keep(kind, id, payload, { overRefusal? })` puts it on the disk as `held`: no flush, no retry and no sign-in takes it, it counts in the question before a sign-out, and the next start of the app reads it as an ordinary waiting one. `queue.release(kind, id)` sends it.
  `unsure` — an earlier text of it may have reached the server, so the old one put back is sent, not dropped. The editor is `student/study/note-loop.ts`, without React; its table is `nextNoteMove` (`note-model`). A note to oneself (`question: false`) is saved at every pause, as before.

### Everything else

- ★ `<NewcomerHints />` (`ShellEffects`, a student): asks the phone once a session whether anybody has chosen, then the two reads of «Обзор» whether he is new, and turns the hints on. A press on the switch wins over it, and who has put them away is remembered by his id. A native test has the hints on; `launch({ hints: 'unset' })` — nobody has chosen.
- The call: a pupil begins with both devices off. The engine keeps what the person **wished** (`savePrefs`) apart from the state of this call: a mute by the leader is not remembered. `isUnheard` (`screens/lesson-call/logic`) — «Тебя не слышно · Включить»; `CallMessageLine press` — a message that is pressed as a whole.
- `SheetShade` / `BOARD_SHADE` (`screens/board`) — the last thing inside `SheetClip` that is of the sheet; the laser is over it.
- `STATUS_ICONS` has a file of its own, `src/ui/status-icons.ts`; yellow is `checkLine`. `calendarCount` — a type of its own, 11 / 600 on a line of 12.
- **«Новое ДЗ» for several** (`planner/drafts`): the address keeps the first student, `HomeworkDraft.others` of the kept form the rest; `draft-students.ts` (pure: who stands in the form, what a press changes), `DraftStudentsSheet`, `useFormNumbers` → `useGroupNumbers` (every student by his own `getHomeworkPlanNewForm`, under the key of his own
  form), `groupPickerTopics` (whom a number does not fit, by name), `leaveCountedOut` (after creating, before the page opens, counted numbers leave the sets of those who have them). `namesInLine(names, andMore)` — «Вера, Кирилл, Саша и ещё 2», wherever several are named.
- **«Новое занятие» from a day**: `planner.lessonNew { day }` (`composeDayParam` drops a day that is over). `emptyFor(EMPTY_SOLO, day)` and `reopened(draft, { day, now, isBegun })` of `planner/shared/begun-forms`: the day alone is no begun form; `askedDay` in the draft tells it from one the teacher has picked.
- «Занятия»: `todayPlace(lesson, now)` → `ahead` · `recent` · `past`, and `isCountedAsPast` (what the server's `pastTotal` holds already). `useLessonMenu` / `useLessonListMenu` take `listed(lessonId)` — the lesson as it was read last; null, he does not lead it any more; undefined, not known —, `onItsPage` where the page is this very lesson;
  `moves` of the list menu belongs into the reset key of `useStableGroups`, or a moved row stays where it stood.

## Sync of 01.01.2027 (101)

What the sync to the site at `83601d6b` (`docs/spec/101-sync-contract.md`) added to the shared layers. Its themes: the whiteboard is A4 sheets with names,
the pupil is asked about the AI as he comes in, a mark is not switched off while it is being saved.

### API: 13 members, 147 methods, 44 screens

- `board` 9 → 11: ★ `addPage(lessonId, { clientId })` → `{ page, owners }` — the server gives the number —, ★ `callStudents(lessonId, { clientId, to, page })`. Requests, not
  ops: never queued, never repeated by themselves. ✎ a `state` op has no `pageCount`; a create on another pupil's sheet is skipped and not in `taken`.
- ★ `WhiteboardState.owners: SheetOwners` (short names; `[]` — one to one), `WhiteboardMember.page?`, `WhiteboardConditionGroup.studentId`, the event `call`. Codes `boardForeignSheet`,
  `boardPagesLimit`, `boardStudentPagesLimit`: each a `403` of its endpoint (no sign-out). `BoardView.pageLimit` is gone: `whiteboardPagesFor(role, owners)`.
- ★ `StudentAiConsent.asksAtEntry` — the one field of the consent that knows the switches of the panel; the window at the entry reads it. ★ `failed[].code: "planRunning"` of `issueHomeworkPlan`.
- `PERSIST_BUSTER` is `shbz-query-v6`: a kept answer without `owners` must not reach the board.

### Domain (imported by path)

- ★ **`whiteboard-sheet`** — the sheet, 840 × 1188, four units to a millimetre, and every function that puts something on it or looks at it. No view is set past `clampSheetView`, nothing is
  put past `clampToSheet` / `fitImageOnSheet` / `placeCardOnSheet`. 1:1 but for `ViewportSize.insets`: the app gives its own, `boardInsets({ height, safe, phone })` (`screens/board/board-insets`).
- ★ **`whiteboard-owners`** — whose a sheet is. **Who writes on a sheet is `canDrawOnSheet(role, userId, state, page)`** of `whiteboard`, asked in the app before anything is drawn and in the mock each time. `sheetNames(owners, pageCount,
  common)` — the names of the list, null one to one; `ownSheets`. How many sheets — `whiteboardPagesFor(role, owners)`.
- ★ `whiteboard-undo` (one history, taken by sheet), ★ `whiteboard-own-page` (the own sheet on the device; the storage is given by the caller and is asynchronous).
- ★ **`whiteboard-card`** [MOBILE] — the one place of the sizes of a condition card, 14 / 28 as on the site: `boardCardLayout({ size, w })` for the screen (`BoardCardMath size w`), the picture of «Сдать» and the
  hit test (`boardCardLabelPoint`); `estimateBoardCardHeight(card)` (`@/components/math`) before it is laid out. Never a size of its own in one of them: what is written under a statement here lies on it at the teacher's.
- ★ **`last-press`** [MOBILE] — `createLastPress(same)`: `press(key, value)` at the tap (true — start the mutation, false — it waits), `run(key, { send, savedAt?, taken, refused })` as its `mutationFn`. `taken` — what the number goes back to,
  `refused(last, error)` — what «Повторить» sends, and why. `saved()` — what the server has taken last, by key, with `savedAt` of its answer: for a page that can tell a read that left before that. The buttons get `busy`, never `disabled`. **A page takes its queue from `useLastPress(scope, same)` of `@/services/lost-marks`, never with `createLastPress`**: it lives outside the page, so a
  page opened again shows what is on its way (`presses`, by key) and a new press goes after it; another session has queues of its own: after a sign-out the press that waits is not sent and a refusal is not kept. Two keepers: a homework (`sameMark` of `teacher/card/review-logic`: value, homework and newest photo seen), and a **lesson** — one queue for both pages that mark it,
  «Занятия» of the card and its board: `LessonMark`, `pressLessonMark` at the tap and `sendLessonMark` as the `mutationFn` of `@/components/lessons`, `useLastPresses(scopes, same)` for a list of them. Whoever sends a mark may be sending the press of the other page, so the press carries
  only what both draw, the answer goes into what both have read, and what was saved or refused is read from the queue and `@/services/lost-marks`; the cache holds only what the server has taken. **A group of marks belongs to what is marked**: where one place serves many numbers
  (`ItemResultBar`) it has a `key` of the number — a button is deaf for 400 ms after its own press.
- ★ `plan-state` (`isPlanRunning`), ★ `count-bump`. ✎ the timeline reaches 366 days back, the streak its own 112.

### Mock

- `MockBoard.sheetOwners` holds the FULL names (alike ones are told apart by them); everything that leaves `rules/board.ts` is short: the sheets through `publicState`, the list of those who are there (`WhiteboardMember.name`) in `join` — by `ctx.q.shortNameIn(lessonId, user)`, which the video call uses for a pupil too (102). ★ `ctx.board.giveSheets(lessonId)`: whoever makes a participant
  calls it (sign-up, let in; `recheck` and `getBoard` do too); he gets his sheet once, nobody's is taken away.
- `ctx.board.isForeignSheet(user, lessonId, page)` for a hand-in. `RATE_LIMITS["whiteboard:student-pages"]` is over by a code of its own, not by a `429`.
- **The scripted participant** works on one sheet. A teacher turns the sheets after each round of scenes by the real op and in a group calls everybody twice a visit (`BOARD_SCRIPT_CALLS`: after the second round to their own sheets, after the
  fourth to his); a pupil is on his own sheet and goes when he is called. Up to three more who have come are in the list and only move a pointer. «Участник на доске» in Demo data turns all of them off.
- Fixtures: `FIXTURES_REVISION` was 12 for the whole sync (13 since 102). `les_live` has six sheets (`fixtures/boards.ts`): shared, Артём, Кирилл, Полина, Полина · 2, shared · 2. **Кирилл alone is asked about the AI at
  the entry**; Тимур and Вера have allowed it. ★ `board-pdf.pdf` (`node scripts/build-mock-files.mjs --only board-pdf.pdf`: the other samples keep their bytes).

### Kit and services

- `BottomSheet`: on its way out it takes no press; ★ `grabber={false}` and `showClose="room"` — a window that only an answer closes shows no way out and keeps the room of both, so nothing moves when they come; while it is not
  `dismissible` its backdrop is no button for a screen reader.
- ★ `useNativeWindows()` (`@/ui`) — is a sheet, a dialog, a menu, the viewer, a modal route open; ★ `useSystemPicker()` (`@/services/photos`) — is a picker of the system. A window that comes without a press waits for both: iOS
  presents no modal over another one.
- `StatusOptionGroup busy` · a button of it is deaf for 400 ms after its own press: the second tap of a double tap took the mark off · the stamp plays on the own press alone, 160 ms · `CountBadge armed`, `IconButton badgeArmed` (`bumpCounts`): the first piece of news jumps in, a start does not, nor does anything with reduced motion.
- `beside-board`: ★ `setBoardNotes` / `useBoardNotes`, a pinned block of the floor for the window of a call.
- ★ `boardOwnSheet` (`@/services/board-outbox`) — the sheet a student has chosen or begun to write on, one record, the last board (`shbz-board-page`); `forgetParkedBoards` erases it with what was not sent.
- **The whiteboard's screen** (`src/screens/board`): `BoardViewStore.setView` is the one way to set a view and passes it through `clampSheetView`; `BoardFollow` (no React) holds the open sheet and who follows
  whom; what the islands, the list and the notes know of the sheets is `BoardSheets` (`use-board-sheets`) and `sheetLabel`. `add('island' | 'list')`: only «+» of the top row is deaf for 600 ms after a turn.
  A board whose kept answer does not know the own sheet yet waits for the newer one that is on its way (`BoardScreen`), 2 s at most, it does not open at the teacher's first.
- **Nothing changes the sheet under a hand that writes**: what turns it or moves it goes through `follow.whenFree(act, turns?)` — at once, or when the hand is lifted. What counts as writing is `BoardPointer.working`. **What the board
  moves by itself on the open sheet waits for any finger**: `follow.whenStill(act)` (`BoardPointer.busy`); fingers that hold a sheet somebody else has moved go on from where it is. After something has been done on the
  sheet the page calls `worked()` (`BoardViewStore.see` and `BoardFollow.workDone`): that is the place a tablet is turned from. Whatever is laid over the top of the sheet goes into the column whose height is `above`, over the tools — into the notes (`below`).
- `BoardEngine`: a read of the board is laid under everything that came or was saved while it was on its way (`since`) and under what is unsent — asked of the outbox itself (`marksOf(unconfirmed)`), never kept beside it. `saved(page)` — wait for it before the server is
  asked to look at a sheet: for what stands there at the press, false when it was refused. A `state` op does not wait for a connection once the page has been left. A photo the server refuses because drawing is off comes back by `onPhotoBack` with its id, and is put
  again under it (`uploadImage(file, data, page, id)`): an attempt whose answer was lost may have been taken. Whatever the server has said, a refusal or the own echo, ends «Нет связи» (`noteConnection`). An event of somebody else lies under what is unsent, as a read does.
  A doubt (`doubt`) holds no answer of its own: the next read compares the sheet before it and after it. One that arose during a read is not of that read: it leaves the thing as it stands here.
- `BoardViewStore.pull(view)` — the board moves the sheet by itself (from under a bar, back): not «what he has last done» in a window between two turns of the tablet. `setView` is for his own doing and for whom he follows.
- ★ `stillPicked(picked, existingIds)` (`@/components/lesson-number-picker`) — every sheet «Добавить номер»: a number that has reached the set is not picked any more.
- **The question at the entry**: ★ `AiConsentEntry` stands once in the root layout, its rules are pure (`entry-logic`). ★ `useSendAiAnswer` is the one write of a pupil's answer, `AI_CONSENT_KEY` the one place it is read from; `ask()` of
  a page looks there first. A native test that needs a pupil unasked calls `passEntry(userId)` (`native-tests/support/entry.ts`) inside `arrange`.
- ★ `bellNews` / `useBell` (`src/screens/shell`): what came with the bell closed is lit once when it opens, in memory until a sign-out.

## Sync of 27.12.2026 (100)

What the sync to the site at `353c6d2b` (`docs/spec/100-sync-contract.md`) added to the shared layers. Its themes: a pupil's work goes to the AI
only with a consent, a solution without the AI is accepted and waits for the teacher, one word for that state everywhere, the documents are data,
a teacher and the developer accept the rules of the platform once.

### API: 13 members, 145 methods, 44 screens

- ★ Member `consent` (7): `getAiConsent`, `setAiConsent({ allow, version })` of the pupil; `listStudentConsents`, `getStudentConsent`,
  `markConsentLinkSent`, `turnStudentAiOff`, `cancelConsentAnswer` of the staff. ★ `shell.getLegalDocuments` (open to everybody), `shell.acceptTerms`.
- `legal: LegalStatus { gate, termsAcceptedAt }` of `login` and `getMe`. **`403 legalRequired`** — a teacher or the developer has not accepted the
  rules; it never signs out and is not a role error (`isLegalRequired`; `onLegalRequired` of `guardApiClient` and of the mock `FileService`).
  The pending-writes queue holds a note that meets it (`isPendingWriteHeld`), and the session sends it once they are accepted; before that nothing is flushed.
- `aiMode: "on" | "off" | "ask"` in place of `aiCheckAvailable` / `lessonCheckAvailable`; `aiOff: AiOff | null` says whose word it is.
  `handedIn` / `photosReviewed` / `sentWithoutAi` of a homework (the last is the app's own: sent while somebody was against the AI, it stays handed in), `aiConsent` / `aiByNoteOnly` for the staff, `parentLink` of a created pupil, `callSeatsShort`, `callsEnabled`.
- Refusals: `409 noConsent` (a homework check, the summary on request), `409 aiConsentBlocked`, `409 consentChanged`. A hand-in at a lesson has no `checkDisabled`.
- **A parent's link is his right to answer.** It is in `parentLink` alone: never in a list, an event, a journal row, a notification, an error or a title; the
  member `consent` is memory-only (`persist-policy`), and mutations are never written to the disk. `PERSIST_BUSTER` was `shbz-query-v5`.
  An answer of the server lives on the disk 7 days from the day it was READ (`isPastItsTime`), however often the app is opened: what was erased after a «no» goes with it. What
  only the device knows (keys that are no `member.method`) has no such term.

### Domain and copied modules (imported by path)

- ★ `consent` (who is above whom: `aiMode`, `aiRefusal`, `canStudentAllowAi`, `parentState`, `sortByParentState`, `isEraseDue`, `studentAiConsentOf`,
  `syncPageAiMode`), ★ `consent-text` (`consentActions`, `parentMessage`, the lines of the staff), ★ `legal-acceptance`.
- ★ `homework-wait` — **`homeworkWait(homework, known, now)`**: does a homework wait for the teacher as a whole, and may the deadline stand beside the
  word: `none` · `muted` · `late` (round 9; it was `red`): sent after the deadline, not looked at yet, overdue nowhere; `isOverdueForStudent` is false for every wait. Null also when only a part is sent (102: `isPartSent`, more open numbers than `NUMBERS_ON_A_SHEET` = 10 to a photo); «1 фото у учителя» is then `isPartWithTeacher(homework, known)`. A new caller passes `sentWithoutAi`, `totalNumbers` and
  `solvedCount` too: without the last two nothing is a part. The staff ask `handedIn` alone. Rows and pages read it through
  `useHomeworkRowWords(homeworks, aiMode)` / `useWaitingHomeworks(…)` (`student/work/use-homework-row-state`); the second has those as well with nothing left but a broken statement («ошибка в условии»).
- `unfinishedHomeworkNumbers` (`@/components/student-number-facts`) gives `{ until, sent }`: of a homework that was sent in time a card of the bank says «Уже в ДЗ до 25 дек., ждёт проверки», never «просрочено».
- `dashboard-refresh`, one difference from the site: `/students/consents` is a page of its own, not a student of that name — `students-changed` and `student-deadlines-changed` (a changed answer about the AI)
  read it again, so the answer of a parent comes to the open page.
- ★ `homework-photo-limit` (30 photos of a homework), ★ `availability-errors`; `clippedText` / `storableText` (`storable`) for every text that is cut.
- ★ `src/lib/legal/**` — copied by `npm run sync:i18n` with the dictionaries, not to be edited; `facts.ts` alone is the app's (no Prisma types).
  `CONSENT_VERSION` goes with every answer.

### Mock context

- **`ctx.ai`** — the ONLY «may the AI»: `mode(studentId, "homework" | "lesson")` (the switches of the panel first, then the answers) for a check, a hand-in and
  every page of the pupil; `off(studentId)`; `hasConsent(studentId)` (the answers alone) for a pick, an edit and the summary. Ask it twice: before the
  slot of a limit is taken, and again when the job runs. `acceptLessonItemSubmission({ aiCheck })` takes the answer the photos were made ready by.
- **`ctx.consent`** (`rules/consent.ts`) — the only writer of answers and links: `record`, `cancel`, `markSent`, `newLink` (in the transaction that makes a
  pupil), `endOfDeleted`, `eraseIfDue`, `sweepDaily`; `row` / `view` / `countsFor` for the staff. The parent of the demo answers 45 s after the link was
  sent (`controls.parentAnswer`; `answerAsParent`, `consentWeekLater`, `consentRow` for the screen «Demo data»).
- **`ctx.legal`** — `status(user)`, `accept`, `documents`; `ctx.auth.requireUser` refuses before the rules are accepted. A method that has to
  answer before that is put into `OPEN` of `tests/mock-legal-gate.test.ts` by hand.
- `ctx.q.isHandedIn(assignmentId)` — sent in time and not looked at: the only «сдано», overdue nowhere; `ctx.q.arePhotosReviewed`.
  `ctx.notify.homeworkReviewed(studentId, numberId, assignmentId | null)` — «Учитель проверил ДЗ», right after `teacherMarked`.
- Fixtures: `FIXTURES_REVISION` was 11 for the whole sync. `fixtures/consents.ts` — a pupil for every state of the consent (table of
  100 §9); Лев is the pupil without the AI, Светлана (`teacher4@example.com`) has not accepted the rules. `createTestMock()` and `launch()` of the native
  tests give everybody a consent; `{ consents: "fixtures" }` — the demo data as they are.

### Navigation and session

- ★ `auth.terms` `/consent` (T · D), `legal.index` `/legal`, `legal.document { slug }` `/legal/[slug]` (everybody, signed in or not), `teacher.consents`
  `/teacher|developer/students/consents` (T · D). `navigateTo` / `routeFor` take `role: null`: the legal documents alone. `legalTarget(href)` — a link inside a document.
- `useSession()` → `legal`, `applyLegal(legal)`, `landing`; **`useOpenRole()`** — the role once its tree is open, null while signed out and while the rules
  wait: whatever starts with a role (bell, reminders, stream, call) asks it, not `user.role`. `sessionBottomRoute(role, gate)` puts `consent` where the
  tree would be. The cached user keeps `legal`; an older cache lets him in, the first `403` shows the rules.

### Kit, components, services

- **`useAiConsent(aiMode)`** (`@/components/ai-consent`) → `{ mode, ask, answered, sheet }`: a page that gives a solution to the AI calls `await ask()` while
  `mode` is `ask`, goes on after `on` and `off`, does nothing after `dismissed`; `sheet` is a sibling of `<Screen>`, or inside the window it lies over. A new
  place that gives a solution to the AI opens it too. Its words and both buttons are LEGAL TEXTS. An answer that was written and has not turned the AI on (the words of an old app no longer count, 100 R7) is no «on»:
  the window says `st.failed` and stays.
- `@/components/legal` — `LegalDocumentView`, `LegalDocumentSheet` (over another window; the consent from the app, every other document from the server alone), `LegalLinks` (the foot of the sign-in and of the rules), `LegalText`.
- `<AiByNoteOnly names?>` over the wish of an AI pick · `<ConsentCounterRow consents all>` over a list of pupils; it has the side padding of a row: in a panel it stands outside the padded header, a hairline under it.
- The screens: `src/screens/legal` (`legal.index`, `legal.document`) · `TermsScreen` and `<LanguageSwitch>` (RU / EN, the sign-in and the rules) in `src/screens/shell` · `useAiSetting()` (`shell/settings`) → `{ card, windows }`
  of the profile · `CreatedCredentials.parent?: { studentId, link }` — the second message of the window of a new pupil, kept in memory alone · `src/screens/teacher/consents` (`ConsentLine`, `ConsentDialogs`, `useSendConsent`).
- The pupil's homework without the AI (`student/work`): `HomeworkByTeacher` — the first lines of its photo card, before the hand-in alone (102) —, the step `add` of `handInStep`, `isSentInTime` (what the server cannot have said yet), `hasResultLine` and
  `isWithoutConsent` (what of a check is still told), `splitBatch` with the files the check has taken: with more photos than a check takes the oldest go first and the rest waits for the next one. `handedInSince`, `isReviewSaid`, `checkComesFirst`
  (round 10) — whose word stands at the top. `askForOverdue()` (`student/work/overdue-ask`) right before «дз» is opened: its first rows, the overdue ones, are lit for a moment. `board-answer` — what the lesson has said to a frame of the whiteboard after he had left it.
- `shareText(message)` / `canShareText()` (`@/services/share`) · `PhotoSourceSheet.note` · `Button.labelLines` (null — never cut) · `ListRow.titleRight` (a chip in
  the line of the name) · `MonthCalendar`: `calSentMark`, spoken «сдано, ждёт проверки» · `/dev-ui?open=ai-consent`.

## Sync of 24.12.2026 (99)

What the sync to the site at `f8b186bc` (`docs/spec/99-sync-contract.md`) added to the shared layers. Its themes: numbers are suggested
while one types, one definition of a student's last activity, a teacher's mark closes only the photos he has seen, one menu of a
lesson in every list.

### API: 12 members, 136 methods

- `shell.suggestNumbers(query)` → `NumberSuggestResponse { items, near, more }` instead of `findNumber` (gone with its two buckets; one
  bucket `api:number-suggest`, 240 / 60 s). Rubbish answers with empty lists, never with an error; `near` only when `items` is empty.
  Its answers stay in memory (`MEMORY_ONLY_METHODS`). A row opens `numberFindTarget(suggestion, role)`.
- `teacherStudents.getTeacherHome({ students: "all" })` — up to 40 rows of the pulse (`LIMITS.pulseRowsExpanded`); the key of the short
  answer stays `qk("teacherStudents", "getTeacherHome")`.
- `teacherStudents.setNumberStatus(studentId, numberId, status, seen?)`, `seen: HomeworkMarkSeen { assignmentId, photosSeenAt }` — the
  homework on whose card the mark was made and `photoGallery.newestAt` as drawn at the press. `HomeworkPhotoGallery` has `newestAt`
  and `reviewedAt` («Проверены учителем»); the gallery of a student has neither.
- `LessonManageAccess { canDelete, leave: "can" | "late" | null, primaryName, hasNumbers }` — what the one lesson menu may offer, the same
  on `LessonListItem.manage`, `LessonBoardModel.manage` and `ScheduleLessonDto.manage` (null: a student, or a teacher who does not lead
  it). `LessonListItem` has `boardPdfUntil` and no `canDelete`; `canLeave` is gone.
- `JournalQuery.outcome` and `JournalFeed.filters.outcome` are `JournalOutcome` (`"failed" | "broken"`); `onlyFailed` is gone.
- `StudentOverviewDto.current.lessons[].total` may be 0: the student was there, but got no numbers.

### Domain modules (imported by path)

- ★ `number-suggest` (`suggestNumbers`, `suggestNearNumbers`, `parseNumberQuery`), ★ `teacher-marks` (`teacherReviewOf`,
  `arePhotosReviewed`), ★ `teacher-home` — `pickNextLesson(lessons, now)` → `{ lesson, live, later }` over the rows of
  `planner.listLessons` and `laterLessonRows(later, { live, now, zone })` → `{ rows, today, hidden }`. `schedule-view` has another `pickNextLesson`.
- `journal-query` — `outcome: "broken"` is «Только сбои сайта»; `developer-alerts` — `ERRORS_JOURNAL`, the filters the notice «Ошибки на
  платформе» counts with and links to. `student-overview` — `current.lessonsWithNumbers` (what the AI portrait reads), inputs
  `lessonsWithoutNumbers`, `activityTimes`, `lastActivityAt`.

### Mock context additions

- **`q.lastActivityAt(studentId)`** — the only «when was he active last»: marks (not those a lesson makes by closing itself),
  homework checks and photos, hand-ins and presence at a lesson, and a mark without any history. Lists, the filter «Активность»,
  the overview, «Об ученике», calls and accounts read it (`q.filterFacts` too); no member counts it itself. The rows of a window —
  `activityRows` / `activityTimesOf` of `rules/student-activity.ts` (the statistics, the days with activity).
- `q.nextLessonAt(studentId, now?, ledBy?)` — `ledBy`: only lessons this teacher leads (his overview). `q.teacherMarks(studentId,
  numberIds)` — the teachers' marks, newest first.
- `ctx.notify.teacherMarked(studentId, homeworkNumberId, markedById)` — after the transaction and the emit of a teacher's mark: the
  bell rows of the homeworks with this number say «проверено учителем», the row of the one who marked goes read. It never makes or
  raises a row, and it is silent when nothing changed. `ProgressReferences.photosSeenAt` keeps what he saw.
- Fixtures: `FIXTURES_REVISION = 10` for the whole sync (do not bump again within it): Игорь's day `les_igor_day_1…5`, the photos of
  `hw_maria_legacy` checked by hand, a selection the model returned nothing for. `PERSIST_BUSTER` is `shbz-query-v4`.

### Navigation and kit

- `developer.journal { outcome?: "failed" | "broken" }`; an old link with `failed` keeps its meaning.
- `SheetAction.disabledLabel` (and of `SheetActionRow`): with `disabled`, a cause that names the action itself («Удалить может только Анна
  Петрова») stands IN PLACE of the label; `reason` is for a cause that does not name it, under the label. Each is one line; a screen
  reader says the label and the cause whole.
- `SearchField` is gone with `theme.sizes.search`: the number search (`screens/shell/number-search`) is a large line without a frame, the
  search of a list is `ListToolbar`.

### Pieces of the areas

- **The one lesson menu** — `screens/planner/shared/lesson-menu.ts` (pure: the rows, their order, the reason of a grey one, the question of
  «Отказаться»; `menuLessonOfListItem` / `OfSchedule` / `OfBoard` turn the three DTOs into one) and `use-lesson-menu.tsx` (what the rows do,
  their two dialogs and, since 102, the sheet of «Перенести»). `use-lesson-list-menu.tsx` adds the requests, refusals and cool-downs for «Занятия» and «Расписание»; the
  board puts its own rows on both sides of «Перенести» with `withBoardRows(rows, { homework, leaders }, handoutIsButton)`. A new action of a lesson goes there, not into one screen. Somebody else's lesson has
  no menu: `schedule/schedule-lead-sheet.tsx`.
- **The first star** — `withFirstStar(state, favorites)` of `teacher/students/list-state` and of `developer/accounts/accounts-logic`: while
  there are no favorites the list shows everybody, and the tab is named «все» at the press, or the first star would hide the rest.
- **The AI pick form** — `askAi(participantId, params)` of `use-lesson-board` / `use-draft-board` resolves to the words of a refusal or to
  null; `AiPickSheet` closes on null alone, so the wish is never lost.

All areas of this sync are built: no `SYNC-TODO`, no `notImplemented` call and no `<SyncPlaceholderScreen>` is left.

## Sync of 23.12.2026, evening (98)

What the sync to the site at `47513190` (`docs/spec/98-sync-contract.md`, behaviour in `docs/spec/97-sync-*.md`) added to the
shared layers. Its themes: nothing stands above a card, lists of drafts fold what is over, a teacher learns that photos of a
homework have come, a draft is edited like an issued homework.

### API: 12 members, 136 methods

- `teacherStudents` (24, ★ `getStudentHomeworkDrafts(studentId)` — the student's drafts for the block over his homework, at most
  `LIMITS.homeworkDraftsAtStudent`) · `planner` (31, ★ `setHomeworkPlanDeadline(planId, deadlineAt)`). The rest as in 96.
  `API_METHOD_COUNT = 136`.
- `LessonNaming { title; autoTitle; nameNearTime }` on every lesson DTO that a row or a header names (`LessonListItem`,
  `LessonBoardModel`, `ScheduleLessonDto`, `ActiveLessonDto`, `UpcomingLessonDto`, `TeacherStudentLesson`; the recent lessons of
  `StudentOverviewDto` have `nameNearTime` alone). `nameNearTime` is the name beside a date: an auto-title without its own day and
  time («Математика»), the teacher's title as it is. The server renders it in the reader's language.
- `planner.listHomeworkPlans({ drafts?, issued? })` answers `HomeworkPlanList` (`drafts`, `issued`, two totals), not an array:
  `issued` is [] until it is asked for (the fold «Выданные»). `HomeworkPlanBoardModel` has `topicIds`; a participant has
  `statuses`, `inHomeworkUntil`, `planRequestedAt`, `editedAfterPlan`; an item has neither `minutes` nor `comment`.
  `getHomeworkPlanNewForm` carries the topics of the picker (`ComposeTopic[]`, the same grid as «Новое занятие») and `aiAvailable`.
- `createHomeworkPlan` takes `numberIds` (a set picked by hand, no AI); `regenerateParticipant({ edit: true })` works for a draft
  (`editNotForDraft` is gone). New error `pickNumbers`. `TeacherHomeSummary.stats` is gone.
- Notification `homework-submitted` (params in `NotificationParamsByType`), realtime event `notifications-changed { userId }`.
- `AvailabilityCheckDto.sources` (`AvailabilitySourceDto`: check-host, Globalping).

### Domain modules

- ★ `lesson-when.ts` — how a lesson says WHEN: `formatLessonWhen` (headers and rows of a list: «сегодня, 17:00», «пт, 18 дек., 17:00»),
  `lessonRowDay` (the day of a schedule row), `formatPastMoment`. `days` is `dict.planner.common.days`. The year is written only when
  `yearMatters(date, now)` (`time-zone.ts`) says it is far.
- `dates.ts` — `formatDayMonth`, `formatDayMonthTime`, `shortDay`, `shortDateTime`: `(value, locale, zone, now)`, the year by the same
  rule. Every row, chip and caption uses these. `formatDate`, `formatShortDate`, `formatDateWithTime`, `zonedYear` and `groupByDay` are gone;
  `formatDateTime` (digits) is left for the journal's texts.
- `auto-title.ts` — `lessonNameNearTime` (the mock's), ★ `lessonRowName(lesson, studentName?)` (the screens': the student for an
  auto-titled individual lesson, else `nameNearTime`).
- `keep-together.ts` — ★ `keepEnd(text)`: the last short words of a line that wraps go down together («…к ДЗ» / «за раз»); ★
  `keepWhen(when)` for a text of `formatLessonWhen` («пт, 18 декабря, 18:30» breaks after the weekday only); `keepTimes` holds the
  preposition of a time too («26 декабря в 20:00»). `text.ts` — `capitalized`, ★ `uncapitalized`.
- ★ `join-counts.ts` — `joinCounts([[n, "верно {n}"], …])`: zeros are not written; [] of zeros is «».
- ★ `homework-solved.ts` — `isCountedAsSolved(status)`: GREEN and YELLOW, the one rule of «уже засчитан» (a homework takes no such
  number, by hand or by AI).
- ★ `folded-list.ts` — `foldedListRules(mainKey, foldedKey)` (portions of 30…300 for two sections, one of them folded) and
  `nextFoldedShow(show, total)`; `lesson-list.ts` and ★ `homework-plan-list.ts` are made of it.
- ★ `homework-submission-notice.ts` (what the hand-in notice says and whether it disturbs), ★ `homework-anchor.ts`
  (`#homework-{id}`: `homeworkReviewHref`, `homeworkIdFromHash`), ★ `topic-number-drafts.ts`, ★ `exam-kind.ts`,
  ★ `availability-sources.ts`; `open-lesson.scheduleListParts` («Мои занятия» / «Можно записаться» / «Можно вести»),
  `homework-deadline.homeworkDeadlineText`; `homework-plan.daysUntil` counts Moscow calendar days.

### Mock context additions

- `ctx.titles.naming(row)` — the two `LessonNaming` fields of a DTO, next to `ctx.titles.lesson(row)`; `ctx.titles.lessonNearTime(row)`.
- `ctx.notify.homeworkSubmitted(assignmentId, "sent" | "removed" | "checked")` — call it AFTER the write; it reads what is stored and
  decides itself (a row per homework and recipient, id `homework-submitted:{assignmentId}:{userId}`). A failed check is no news.
  `ctx.notify.pruneHomeworkSubmitted()` — after whatever deletes homework or its photos (cancel, a topic, a student). Both ring the
  bells they changed (`notifications-changed`); a member emits nothing itself. The text is `rules/homework-notice.ts`, which the
  fixtures use too, so a seeded row cannot disagree with its homework.
- `ctx.notify.list` returns the newest 20 and every older unread row (at most `LIMITS.olderUnreadNotificationsReturned`).
- `rules/homework-edit.ts` — `interpretSetEdit(ctx.q, { instruction, current, studentId, mainTopicId })` → `{ remove, add }`: the one
  mocked model of «Изменить с ИИ» for a homework, a draft and a lesson. It understands codes («номер 121», «№ 121»), «замени 121 на
  127», «добавь ещё две» and the words of a statement of the current set (stems of five letters); ★ `topicsMeantIn(text, topics)`
  finds the topic of «по логарифмам», ★ `problemCountIn(text)` the size of a new set («4 задачи» is more important than the
  minutes; a homework and a lesson). The caller decides what may be done.
- `cascade.deleteHomeworkAssignment` clears the stamp of the draft it was issued from: a cancelled homework is a draft again
  (`updatedAt` stays — it is the moment the set was asked of the AI).
- Control `availabilityOutcome: "oneSilent"` (one of the two sources does not answer). `rules/server-monitor.ts`: every check,
  periodic or manual, is `mockSourceResults` (check-host 20 nodes, Globalping 15) judged by the domain's `combineSources`.
- Fixtures: `FIXTURES_REVISION` was 9 for the whole sync; 11 drafts, 9 `homework-submitted` rows.

### Navigation additions

- `student.info { exam?: "oge" }` ↔ `/student/info?exam=oge` (`examParam`; ЕГЭ has no param).
- `/…/students/{id}/review#homework-{id}` (the bell) → `teacher.student.review { assignmentId }`; a broken anchor opens the page
  without the card.
- **The same screen asked for again** (`src/navigation/same-screen.ts`): a link whose screen and path params are those of the screen
  on top sets its query params instead of pushing a twin. So a screen that acts on a query param has to act on a CHANGE of it, and
  drops it when it is done: `nav.setParams({ assignmentId: undefined })` (new in `AppNavigation`; only while focused).
- `planner.drafts` is titled `m.shell.tabs.drafts` («Черновики ДЗ»).

### UI kit, components and services

- **Titles are inside the card** (98 §3.2). `SectionCard` draws its title as the first line of the card (no `bare` any more);
  a list has `<ListCardTitle first? inset? right?>` as the first child of `ListCard` (or as the header row of a virtualised list,
  then with `first`). `SectionCaption` stays only for a part subordinate to a title above it in the same surface. No counts in titles, but for «засчитано 10» of a student's «Мой прогресс» (102 · 7.16).
  A list without a visible title gives `ListCard` / `Panel` an `accessibilityLabel`.
- `Dialog` has no `kicker`.
- `<HeadingSwitch pages active onSelect testID />` (`@/screens/shell`) — the page title that switches pages; `titleNode` of
  `ShellAppBar` or ★ of `DetailAppBar`. When its pages have different subtitles, or one has none, the header also gets `subtitleRoom` (the
  longest of them): the line keeps that height on every page, so nothing moves under the finger (`student.info`). `SectionTitleSwitch` is made of it; `<SectionTitleSwitch active="planner.lessons" | "planner.drafts" />` is
  «Занятия · Черновики ДЗ» (`PlannerSegments` is gone).
- `<ScheduleRowTime inList? day? withDue? time until />` (`@/components/schedule-row-time`) — the left column of every schedule row, the student's
  and the staff's; the day stands in it instead of a heading over the rows of a day, at the first of them alone (102).
- `lesson-number-picker`: `PickerNumber.blockedReason` («уже засчитан») dims a card and stands instead of its footnote.
- `@/services/number-drafts` — `useNumberDrafts(topicId)`, `readNumberDraft`, `writeNumberDraft`, `keepNumberDrafts`,
  `clearNumberDrafts`: typed, unsaved statements and answers of a topic's numbers, in memory only; cleared by a sign-out and by a
  reset of the demo data.
- ★ `@/components/lesson-row` — `<LessonRow lesson now past? selected? inset? divider onPress />`: a lesson of `planner.listLessons` in a
  list of the staff («Занятия»), and `<LessonRowBase title caption attention? mark meta? … />`, the
  same look over another DTO (a student's summary). What a row says is `lessonRowView(lesson, { now, past, locale, t, until, zone })`
  (`lesson-row/logic`, pure; the card of the next lesson reads it too): the rule of 98 §3.5 is written once. Failed picks are `errors`, not a `mark`.
- `ScheduleRowTime` comes with `useTightScheduleRow()`: on a phone with a large OS font the seats of a row go from its right edge into
  the caption, in words («Занято 3 из 10»). `ShellAppBar` puts its title under the round buttons when its longest word has no room
  beside them (a 320-pt window, 360 pt with a large font).
- `ListCard` gives the `inset` of the card to a `ListCardTitle` inside it; an explicit `inset` or `first` wins.
- `Dialog tone="neutral"` — the dark confirm (98 R28).
- Between the areas: `TargetChooser` takes `searchPlaceholder` and `testID` («Новое занятие» and «Новое ДЗ»); `planner/shared/SetActions`
  («Изменить с ИИ» · «Добавить номер») and `PickedSummary` («Выбрано: 5 · тем: 2») are the same on the lesson board and on a draft;
  `student/study/note-footer` is the line under both note fields of a student; `shell/notification-row` has `newsKey` (a row is new by its
  id **and** its time) and `heldText`.
- Tests: `tests/section-captions.test.ts` keeps the list of files that may draw the caption of a part (`SectionCaption`, `variant="kicker"`),
  each with what stands above it; a new user is a heading above a card until shown otherwise.
- Realtime: `notifications-changed` re-reads the bell alone, `POLLING.bellSettleMs` after the first event of a burst; no page is read
  or marked stale.

## Sync of 23.12.2026 (96)

What the sync to the site of 23.12.2026 (`docs/spec/96-sync-contract.md`, behaviour in `docs/spec/95-sync-*.md`) added to the
shared layers. The video call of a lesson is the largest part of it; the word for it everywhere in the code is `lessonCall(s)` —
`calls` stays the parent calls.

### API: 12 members, 134 methods (136 since the evening sync)

- `ApiClient` = `shell` (11) · `studentStudy` (10) · `studentWork` (11) · `teacherStudents` (23) · `accounts` (4) · `planner`
  (30, ★ `getPlatformSchedule` — D only; `getSchedule` is T only, R26) · `calls` (3) · `stats` (3: `getPlatformStatistics`
  rewritten, ★ `listStatisticsStudents`, ★ `exportTeacherHours`) · `content` (19) · `developer` (7) · `board` (9, ★ `submitRegion`,
  ★ `downloadPdf`) · ★ `lessonCalls` (4: `getCall`, `issueCallToken`, `moderateCall`, `reportCallFailure`; `LessonCallsApi`, types in
  `src/api/types/lesson-calls.ts`). `API_METHOD_COUNT` was 134.
- `call: LessonCallView | null` on `ActiveLessonDto` and `LessonBoardModel` (null = calls are not enabled for the lesson; there is
  no `hasCall` field); `boardPdfUntil` on `ScheduleLessonDto` and `LessonBoardModel`; `LoginResponse.passwordWeak`;
  `StudentCardResponse.deletion` (D only).
- Portions: `planner.listLessons({ upcoming, past })`, `calls.getParentCallsOverview({ …, show, studentId })`,
  `stats.listStatisticsStudents({ q, topic, show })`. The argument is in the query key; the prefix still invalidates all.
- Error codes: 26 new, `alreadyClosed` gone (the table with status, method and text is 96 §3). `lessonCallLeaderOnly` is an
  endpoint 403 (never a sign-out). The retention question of the developer panel is **data** (`ok: false` + `retention`), not an error.
- `RATE_LIMITS` is one table for every deviation (96 §2.2); ★ `AI_PERSONAL_SCOPES`, `REQUEST_TIMEOUTS`.
- «Never auto-retry a mutation» has two sanctioned exceptions (R38): the outbox of the whiteboard (pauses 2, 4, 8, 15 s) and
  `studentWork.joinLesson` (3, 10, 30, then every 60 s while the tab is in front, `retryUntilDone`). `submitRegion` and the methods of
  the call are not exceptions; the call's rejoin loop is the engine's own.

### Domain modules

Exported from `@/domain`: `storable` (`storableText`, `isStorableDate` — its only home), `repeat-guard`, `homework-repeat`
(`MAX_HOMEWORK_NUMBERS`; `LIMITS.homeworkMaxNumbers` is a copy pinned by `tests/contract-drift.test.ts`), `latex-inline`
(`splitInlineLatex`, `shortenRecognizedAnswer` — cuts at 140 characters, never inside a formula). **Imported by path** (R41;
names of several clash with the barrel):

| Module | What it is for |
|---|---|
| `lesson-call` | window and phase of a call, roles, `lessonCallsEnabled(settings…)`, `LESSON_CALL_MAX_PARTICIPANTS`, `parseIdList` |
| `lesson-call-view` | main tile, speaker, quality plan, grid, zoom / clamp / rotate, floating box, `rejoinDelay`; four gesture functions carry the `"worklet"` directive (a test keeps it through a re-port) |
| `lesson-call-link` | `lessonCallPath(id)`, `safeCallNextPath(value)`; the shared link is `` `https://${SITE_HOST}${lessonCallPath(id)}` `` |
| `lesson-call-demo` [MOBILE] | `DemoCallBackend`: what the demo engine asks of the mock's room |
| `site-host` | `SITE_HOST` |
| `lesson-list` | portions of the lessons list: `nextLessonShow(show, total)`, `LESSON_LIST_STEP` 30, `LESSON_LIST_MAX` 300 |
| `schedule-address`, `stats-period` | days and spans of the developer's calendar and of the statistics |
| `lesson-starts-at`, `plan-items-limit`, `lesson-pending-marks`, `lesson-pdf-name` | start in the future, 40 numbers a part, own marks over an older page, names of handouts |
| `topic-conditions` | `topicConditionsFrom(payload, numbersCount)`: an empty answer for a topic with numbers is a failure |
| `dashboard-refresh` | `planRefresh`, `reconnectRefreshDelay`, `reconnectDelay` |
| `session-lifetime` | 30 days from the last visit |
| `ai-personal-limits`, `reference-answer-leak`, `retry-until-done` | personal daily shares, the filter of reference answers, repeats until done |
| `lesson-class-overview`, `lesson-live-panel` | the class rows, their one signal and the clock of the lesson board |
| `whiteboard-region`, `whiteboard-budget`, `whiteboard-sync` | the frame of «Сдать» and its scale, the volume budget of a board, the pauses of its outbox |
| `teacher-hours`, `teacher-hours-export`, `topic-progress`, `xlsx` | statistics: hours and what is not credited, the Excel file (really built, no library), levels of a topic |
| `photo-retention` | the question before a shorter photo term deletes solutions |
| `keep-together` [MOBILE] | where a caption may break: `keepTimes`, `keepTogether`, `keepNames`, `keepDashes` (non-breaking spaces) |

Changed rules every caller meets: `progress-policy` returns a cleared lesson result to the colour from **before** the lesson
(`statusBeforeLesson`, R16); `stable-list` keeps a seen row that the answer no longer holds (`keepSeenRows`);
`parent-call-state` has no `shouldCreateParentCallNotification` any more — `summarizeDueParentCalls`, `pickParentCallPage`,
`compareParentCallUrgency` instead; `password-policy` takes an `owner { name, login }` (a password made from the name is refused);
`homework-attention` adds `sortHomeworksForStudent` (the port; «дз» and «Обзор» put the overdue ones first since 102: `splitHomeworks` of `student/work/logic`); `student-list` adds `namesakeIds`; `lesson-live` adds `needsTeacherVerdict`,
`CHECK_SKIPPED`, `lastLessonMark`, `isLessonItemPassed`.

### Mock context additions

- `ctx.submissions` (`src/mock/rules/lesson-submission.ts`, R13) — the ONE acceptance of a lesson solution:
  `acceptLessonItemSubmission({ user, lessonId?, itemId, photos, beforeStore? })` → `{ submission, number, checked }`,
  `reopenResubmittedItem`, `wasMarkedAfterSubmission`, `wasMarkedNotSolved`, `failSubmission(id, error)`, `dropLostChecks({ lessonId,
  studentId? })`, `toStudentDto` (the only projection of a hand-in a student receives). **`checked: false` = no AI left today: the row is
  `DONE` with `error = CHECK_SKIPPED` and waits for the teacher — an answer, not an error.** Used by `submitLessonItem`,
  `board.submitRegion`, `setItemResult` and the panel's «Разморозить».
- `ctx.lessons.markPresence(studentId, lessonId)` → `"ok" | "not_found" | "not_active"` (the tab, a hand-in) and the silent
  `ctx.lessons.notePresence(userId, lessonId)` (whiteboard, a call pass; never the scripted people). R12.
- `ctx.limits` — personal daily AI shares (R14): `takeStudentAiSlot(kind, studentId)` / `releaseStudentAiSlot`,
  `takeTeacherPlanSlots(teacherId, count)` / `releaseTeacherPlanSlots` (a DEVELOPER always gets `"ok"`; plans, sets and the AI edit
  draw on it, portraits do not), `resetPersonalShares()`; `refundSliding(scope, identifier)`. The personal share is taken before the
  school's budget and given back when the budget refuses.
- `ctx.lessonCalls` (`src/mock/rules/lesson-call.ts`, owned by the lesson-call area) — `access`, `view(user, lesson)` for the DTOs,
  `page`, `issuePass`, `moderate`, `report`, `running()` for the panel, `emulate(event)`, and the hooks other members **already call**:
  `close(lessonId)` (finish, delete), `sync(lessonId?)` (another time, `closesAt`, the `callSweep` job every 60 s), `removeUser(userId)`
  (password change or reset, a deleted account).
- `ctx.board` — `forget(lessonId, "cancelled" | "moved")`, `recheck(lessonId)` (leaders changed, a sign-up cancelled), `region`,
  `snapshotRegion`, `pdfUntil(lessonId)`, `downloadPdf`; its deps gained `notify`, `notePresence` and `renderRegion`.
- `ctx.notify` — `parent_call_due` is ONE summary with at most one unread; `lessonCancelled(ids, lesson)` finds the variant `assigned`
  itself (`!lesson.isOpen`); ★ `whiteboardPdf(ids, lesson, until)`.
- `ctx.brokenFormulas(value): string[]` (R18) and `ctx.errors.pdfBusy()`. Device hooks of `createMockApiClient`:
  `findBrokenFormulas` (wired in `src/providers/services.ts`, because the check needs KaTeX) and `renderBoardRegion`.
- `src/mock/rules/login-limits.ts` (only failures count, by login and by address, `consumeLoginAttempt` / `clearLoginAttempts` /
  `forgetLoginAttempts`); `src/mock/storable-arguments.ts` cleans every plain argument of every call (`storableText`), so no member does it.
- `src/mock/rules/homework-issue.ts` recognises a repeat (60 s, the same student, deadline and set): `repeated: true`, no second
  notification, event or row. A member that needs `createRepeatGuard` creates it with the mock clock (`ctx.now`) and drops it with the
  dataset.
- Store: `boardPdfs`, `Lesson.goneAttendance`, `LessonParticipant.callRemovedAt`, job kind `callSweep`. Timings `boardSnapshotMs` 900,
  `boardIdentifyMs` 1500, `callSweepMs` 60 000.
- Controls: `videoServer` (`ok | down | off`), `callScript`, `callCrowd`, `callNextJoin`, `callDevices`, `controls.callEvent(event)`,
  `ForcedError` += `"pdfBusy"`.
- Fixtures: `FIXTURES_REVISION` was 8 for the whole sync (9 since the evening one); 18 personas, 19 users, 8 topics, 87 numbers.
  `defaultSiteSettings()` keeps the site's `lessonCallsMode: "off"`, `buildFixtures` seeds `"all"` (R8). Running lessons: `les_live`,
  `les_live_igor`. Ids of the second start with the letters of the first (`li_les_live_…`): never filter by an id prefix.

### The video call: engine, provider, host

- **The seam** — `src/services/call/types.ts`: `CallEngine` (what the screens call) and `CallSnapshot` (what they draw). Which engine
  stands behind it is one line of the composition root, `AppRuntime.createCallEngine({ lessonId, role, userId })` in
  `src/providers/services.ts`: the demo engine now (the own camera is real, the others are scripted by the mock), LiveKit together
  with the server (it needs native WebRTC, so not in Expo Go). Screens never import an engine.
- **What an engine is made of** — `base-engine.ts` (`BaseCallEngine`: the pass, joining, the rejoin loop, taking the call over, notices,
  the end; ported from the site, no React Native) over a `CallRoom` that only moves pictures; `demo/` is such a room:
  `DemoCallEngine` over the mock's script (`src/mock/rules/lesson-call-script.ts`), `OwnCamera` (`expo-camera`), `PosterSource` (the
  others are photos of `assets/mock-files/call-*.jpg`; `node scripts/build-mock-files.mjs --only call`). LiveKit replaces `demo/`, not the
  base. `createCallDeviceStore(storage)` keeps the tag of this device between calls and the switches of each person on it (102): who has touched none begins by his role, a pupil with both off, the staff with both on (`defaultCallPrefs(role)`).
- **`<LessonCallProvider>`** (`src/providers/call-provider.tsx`, mounted in `src/app/_layout.tsx` around the navigator, R4) and
  `useLessonCall()` → `{ call, live, resumable, left, open(lesson, options?), close, hangUp(inWindow), forget, setStage(lessonId | null), stageLessonId }`. One
  call at a time; its rules are pure (`src/services/call/call-session.ts`): `open` of the same lesson goes on with its call, a
  sign-out ends it, the camera leaves with the background and comes back after the lock, a call the app was closed in can be resumed
  for 20 minutes (`shbz-call`).
- **`<CallHost />`** (`@/screens/lesson-call`) after `</DockHost>` in the root layout: the only place the picture is drawn — full
  window while the call page has the stage (`setStage`), a floating window otherwise, a capsule when collapsed. No screen has a slot
  for the call (R1). One view of the own camera lives through all three, so it does not blink.
- **A value read from an engine or a store must be a snapshot.** The React Compiler memoises by reference: a component that reads a mutable
  field (a `Map`, an array) of an object it got as a prop is not drawn again when the field changes. `useSyncExternalStore` returns
  an immutable snapshot, and the screen draws the snapshot, never the engine or the board engine itself.
- **`useLessonHeaderActions({ board, call, trailing?, size?, testID? })`** (`@/components/lesson-call-button`) → the `aside` of a lesson's
  header, «Доска» · «Видеозвонок» (· a third action, on a tablet only), or `null`. The student's «Занятие» and the lesson board both
  use it. While «Вернуться в звонок» stands in that row (`rejoinShownOf`), the floating chip that offers the same is not shown; right after the red handset it says its one line there, without a button (round 10).
- **`src/services/call/beside-board.ts`** — the whiteboard and the window of a call for each other: `setBoardBar` / `useBoardBar` (the bar the window goes under, `roofAt`), `setCallWindow` / `callWindow()` (what a new card or picture keeps off).
- **The camera loan** — `@/services/camera`: the running call registers itself (`registerCameraHolder`), a solution photo borrows the
  camera (`withBorrowedCamera(run)` around the system camera; it goes back 150 ms after). A phone has one camera.
- **Room for the window** — `setFloatingInset(height)` (`@/ui`): `Screen` adds it under its scrolled content by itself. A pinned footer is
  not lifted: the window stands above it (`usePinnedFooterInset`), and above the footers of tablet panels (the marks of a number, the button of
  the lesson). The panels themselves do not shrink: over their content the window lies until it is dragged aside or folded.
  `useFloatingInset()` for a list that pads on its own (`useListPageStyle` does). Where the dock is: `useDockFrame()` → `{ shown, inset }` (`@/navigation`;
  `inset` is meaningful only while `shown`).
- `expo-camera` is the one new dependency (in Expo Go); one camera text in `app.json` and `locales/{ru,en}.json`, no microphone
  permission (`tests/app-config-camera.test.ts`). Strings: `dict.call` (site), `m.lessonCall` (mobile).
- Every state on demand: «Демо-данные» → «Video call» (12 people, a drop, muted or removed by the leader, a screen, a refused or lost
  entry, a camera that is denied or missing) and «Server monitor» → the video server.

### Navigation additions

- 40 screens (S 17, T 26, D 30): ★ `lessonCall.main` `/call/[lessonId]`, ★ `board.pdf` `/board/[lessonId]/pdf` (both S · T · D, root
  stack, no dock), ★ `stats.students` `/developer/panel/statistics/students` (open it from `stats.main` with `nav.push`, not
  `nav.open`, or the period of the statistics is lost; R33).
- The board, its PDF, the file viewer and the call are **cards** (`presentation: "card"`, `fade`), not iOS modals (R28): the window
  of a call could not be seen over a modal. `ModalRouteFrame` is left on the two sheets, `notifications` and `number-search`;
  `navigateTo`, `openSettings`, `openFiles` and `openDemoData` close such a sheet before they push a card.
- `nav.backTo(link)` — back, or `link` when a link opened this screen by itself (the board, its PDF, the call, a page of the
  statistics); the route file passes it to the screen as `onBack`.
- `linkAfterSignIn({ passwordWeak })` (`src/navigation/pending-link.ts`): a `/call/<id>` link followed signed out is kept in memory and
  opened after the sign-in; else a weak password opens the settings. Asked once by `ShellEffects`.
- Params: `calls.list { scope?: "all" }`, `stats.main { period?, from?, to?, sort? }` (`statsPeriodParams`), `shell.settings {
  passwordWeak? }`.

### Shared UI, components and services

- **«⋯»** — `<MoreButton name | label variant? busy? onPress />` (`variant="glass"` in the header of a screen, the outlined square in a
  card or a panel) + `<ActionSheet>` (`@/components/action-sheet`): `SheetAction.reason?` (a
  disabled row says why, does not close the sheet), a hairline before the first `danger` row. `IconButton loading`. A sheet that
  shows more than actions ends with the same rows: `<SheetActionRow>`, `<SheetActionSeparator>`.
- **A page that is one long list** — `LIST_PAGE`, `<ListPageHeader>`, `useListPageStyle()` (`@/components/list-page`): the header scrolls
  away with the rows and the rows run under the dock (`Screen scroll={false}` alone ends them in a straight cut above it).
- **A list in portions** — `useListPage(query, question)` (`@/components/list-portions`): `{ page, switching, growing, growFailure }` — the
  answer that is on the screen stays while the next portion is read, and when it did not come. Under a list of students
  `<ListFooter shown total nextShow loading failure? onMore />` (`src/screens/teacher/students`, by path): «Показано 30 из 120», «Показать
  ещё»; in the planner a part that did not come says so in its own place, `<PartFailure>` (`src/screens/planner/shared`). `DebouncedSearch` (`@/components/list-toolbar`) is the search of a list without filters.
- **`ListToolbar`** stands in two rows on a phone narrower than 375 pt, and with an `aside` also on any phone and in a tablet's window under 1000 pt. How many rows match is the number on its button; «Найдено: N»
  is only spoken.
- **`<DisclosureRow label expanded onToggle busy? meta? trailing? />`** (`@/components/disclosure-row`) — every fold.
- **`useSeenRows(freshRows, keyOf, resetKey)`** → `{ rows, put(row), drop(key) }` (`@/components/stable-list`) — a portioned list whose rows
  stay while they are looked at; `put` the row a write returned, `drop` one that is gone. `useStableGroups` stays; `useStableOrder` is gone.
- **`useDayPanelReveal()`** → `{ scrollRef, dayPanelRef, onDayPanelLayout, reveal, hold }` (`@/components/day-panel-reveal`) with
  `MonthCalendar`'s `dayPanelRef` / `onDayPanelLayout`: a tap on a day scrolls its panel into view — in the page of a phone, in the panel of a tablet (`inPanel`).
- **`<ScheduleDayHead dayKey relative testID />`**, `useScheduleDayNames` (`@/components/schedule-day-head`) — «Сегодня» / «16 декабря, среда» over
  the lessons of the picked day, the same for every role.
- **`refreshFailureOf(query)`** → `{ error } | null` (`@/components/load-failure`, R36) — every notice «не удалось обновить» over shown data
  reads it instead of `query.isError`: no connection and a `503` are silent and repeated in the background after 3, 6, 12, 30 s
  (`refreshQueries` and, for reads a screen starts itself, `retryBackgroundFailures`).
- **Math** — `<BoardCardMath text fontSize />` (a condition card of the whiteboard; `BoardMathText` and `whiteboard-text.ts` are gone),
  `<MathInlineText value variant? color? />` for every text the AI wrote (a recognised answer, a comment, an explanation; takes no
  touches, so the row around it stays pressable), `findBrokenFormulas(value)`. A formula KaTeX cannot read is shown as its source in a chip.
- **Number picker** — `LessonNumberPicker remaining?` (how many may still be picked: at 0 the unpicked cards are locked),
  `<TopicConditionsNotice onRetry retrying? />`.
- **Handouts** — `HandoutRequest` carries `kind`, `date`, `title`, `studentNames` (the file is named after them);
  `HandoutFailure.canRetry` (`503 pdfBusy`: «Повторить», never the HTML version); `useHandout(onOpenViewer?)` is told when the viewer
  really opens.
- **The picture of «Сдать»** — `renderBoardRegion` (`src/services/board-region`, a device hook of the mock): Skia on a phone, canvas on the
  web; jest replaces it (`native-tests/support/setup-env.ts`), because Skia is an ES module.
- **Photos** — `PickResult.unreadable?` (names of photos the device could not open; the others go on), `PhotoGridItem.failed`.
- **Files** — `downloadedFileUri(file)` (`@/services/files`): the local URI of a `DownloadedFile` for `shareFile` (an Excel file, a journal);
  `cacheFileName` transliterates Russian names.
- **UI kit** — the backdrop of every `BottomSheet` answers 400 ms after it has opened (the second tap of a double tap does not close it; a prop of `Dialog` alone until round 10), `ErrorState note?`,
  `SelectOption.shortLabel?` (what the closed field of a phone shows of a long option). A `Card` on a sheet has the card's colour, not the
  soft fill: that one is the glass's own and had no edge there. `ListRow right` stands on the middle of its row, a chip too. The round
  buttons of a header stand at one place on every phone screen, whatever the number of lines of its title.
- **Realtime** — `useRealtimeBridge(role, userId)`: `createRefreshScheduler` decides when (`planRefresh`), `invalidation.ts` what; no plan →
  the keys are only marked stale and read on focus.
- **Words of a failure** — `network` → `dict.connection.offlineAny`, `internalError` → `dict.connection.serverFailed` for every role;
  `m.common.errors.{network, internalError}` are gone (R23).
- **Shell** — `useSession().passwordWeak`; `RouteErrorBoundary`: «Попробовать снова» marks the cache stale, the second crash of a page
  within 60 s drops the cached answers no screen shows, offline it only says so; `RootErrorBoundary` has texts of its own.
- **Visual check** — `npm run test:visual` (`tests/visual/README.md`): a new screen or state is one line of `tests/visual/screens.mjs`;
  `--update` is run once, after the last area, by the one who has looked at the report (R44).

All areas of this sync are built: no `SYNC-TODO`, no `notImplemented` call and no `<SyncPlaceholderScreen>` is left (the placeholder and
the `501` are kept for the next sync). What waits for the server: LiveKit in place of `demo/`, and `HttpApiClient`.

## December sync (94)

### API: 11 members, 125 methods (12 and 136 since the syncs of 23.12)

- `ApiClient` = `shell` (11) · `studentStudy` (10, ★ `getProgressTopics`) · `studentWork` (11) · `teacherStudents`
  (23; the student card methods are T · D, 94 R4) · `accounts` (4) · `planner` (29) · `calls` (3) · `stats` (1,
  ★ `getPlatformStatistics(query?)`; the four old statistics methods are gone) · `content` (19) · `developer` (7,
  ★ `getServerMonitor`) · ★ `board` (7). `API_METHOD_COUNT = 125`; `API_MEMBERS` / `API_METHODS` follow
  `API_METHOD_TABLE` in `src/api/client.ts`. Interfaces: `ShellApi`, `StudentStudyApi`, `StudentHomeworkLessonApi`,
  `TeacherStudentsApi`, `DeveloperAccountsApi`, `TeacherPlannerApi`, `ParentCallsApi`, `StatisticsApi`,
  `ContentApi`, `DeveloperApi`, `BoardApi`.
- New query keys: `["studentStudy","getProgressTopics"]`, `["stats","getPlatformStatistics",query]`,
  `["developer","getServerMonitor"]`, `["board","getBoard",lessonId]`, `["board","readImage",lessonId,itemId]`.
- Lesson titles arrive **rendered** (94 R1): an auto-title («Математика, суббота 18:00») is built by the server
  in the session language and the device zone; no DTO carries `autoTitle` / `subject`.
- New type files: `src/api/types/board.ts` (re-exports the domain's whiteboard types: `WhiteboardItem`,
  `WhiteboardOp`, `WhiteboardState`, `WhiteboardLiveChunk`, `WhiteboardPresenceUpdate`, …; adds `BoardView`,
  `ApplyBoardOpsResult`, `BoardImageUpload`, `BoardImageFile`, `WhiteboardEvent`, `BoardStreamEvent`,
  `WhiteboardMember`, `WhiteboardConditionGroup`, `BoardSubscribeOptions`) and `src/api/types/server-monitor.ts`.
- Board error codes are prefixed `board*` (`boardNotOpenYet`, `boardUnscheduled`, `boardClosed`, `boardLocked`,
  `boardLeaderOnly`, `boardTooMany`, `boardBadPage`, `boardBadImage`, `boardIdTaken`, `boardImageNotFound`;
  94 §3). `boardImageNotFound` is in `NOT_FOUND_ERROR_CODES`. `boardLocked` / `boardLeaderOnly` are endpoint
  403s: they never sign out and never re-read `/me`.

### `board: BoardApi` and its stream

- `getBoard(lessonId)` → `BoardView { serverNow, lessonId, title, role: "leader" | "student", phase, opensAt,
  closesAt, snapshot, conditions }` — resolves in every phase; `snapshot` (state + items) only while `open`,
  `conditions` («Условие на доску») only for a leader. Also the resync read.
- Writes: `applyOps(lessonId, { clientId, ops })` → `{ skipped, taken }` (1 … 200 ops, all-or-nothing by
  `parseWhiteboardOps`); `sendLive(lessonId, { clientId, …chunk })` (the line being drawn, stored nowhere);
  `sendPresence(lessonId, { clientId, …presence })` (pointer, laser, visible box); `uploadImage(lessonId,
  BoardImageUpload)` (idempotent per id and author, asked before the lock and the caps; the photo is prepared with `maxSide 1600`, `jpegQuality
  0.85`, `flattenOnWhite`). These go through the **board's own outbox** — an idempotent op queue retried after
  2 s on `rateLimited` / `serviceUnavailable` / `network`, not a TanStack mutation (94 R6; the «never auto-retry
  a mutation» rule is about user actions).
- `readImage(lessonId, itemId)` → `BoardImageFile { uri, mimeType }` — a local file / object URL, never a server
  URL (`staleTime: Infinity`; a removed item is still served for undo).
- `subscribe(lessonId, clientId, listener, { onState? })` → unsubscribe; synchronous, never throws. It is a
  **separate per-lesson stream**, not multiplexed on `shell.subscribeRealtime`. First frame `{ type: "connected" }`
  (resync on each), then `WhiteboardEvent`s: `items` (created / updated / restored items and removed ids),
  `state`, `live`, `presence` (everyone on the board), `cursor`, `closed` (the window ended, the lesson was
  deleted or access was lost — the stream ends, no retry). A refused handshake (`429 tooManyConnections` — more
  than 4 board streams of one user, `429 rateLimited`, `503`) goes to `onState` and is retried after 5 s. An
  event is the caller's own echo only when both `clientId` and the actor id match the viewer.
- Screens: `board.main` (`/board/[lessonId]`, root stack, full screen, no dock). The student enters from the
  «Занятие» tab (a `Button` in the `ShellAppBar` aside, `GetLessonResponse.openBoardLessonId`, 94 R8 / R10),
  staff from the lesson board (`DetailAppBar` aside, 94 R9). `whiteboardPhase(lesson, now)` and the other pure
  rules are in `src/domain/whiteboard.ts`, `whiteboard-select.ts` (1:1 ports).

### Mock context additions

- `ctx.titles.lesson(row: Pick<Lesson, "title" | "autoTitle" | "subject" | "startsAt" | "kind">): string` —
  the only way a lesson title goes into a DTO: an auto-titled LESSON is rebuilt with `lessonDisplayTitle` from
  `dict.lessonTitle` in the session language and the device zone; a teacher's own title and a HOMEWORK draft
  come as stored (94 R1).
- `ctx.board: MockBoards` (`src/mock/rules/board.ts`, owned by the board area; created in `context.ts` by
  `createBoards(core, { q, limits, files, isOnline, title, materializeImage })` — the stream follows the
  device's connectivity like the shell stream, and a fixture image becomes a local file through the
  `boardImage` document kind of `src/mock/assets.ts`) — `subscribe(user, lessonId, clientId, listener, onState?)` (per-lesson listeners,
  members and per-user connection counts; delivery in a later microtask), `publish(lessonId, event)`,
  `members(lessonId)`, `forget(lessonId)` (the lesson is gone: board rows deleted, `closed` published, streams
  ended — `ctx.cascade.deleteLesson` calls it), `prune()` (drops boards whose phase is not `open` any more; run
  by every board call, by the `boardSweep` job every 10 mock minutes and once at start), `dispose()`. Store
  tables `boards` (unique by `lessonId`) and `boardItems` (indexed by `lessonId`, `authorId`; an author's
  deletion sets `authorId = null`). The mock member is `createBoard(ctx)` in `src/mock/members/board.ts`.
- `ctx.audit.write(input & { merge?: AuditMerge })` — the site's `writeOrMergeAuditLog`: with `merge: {
  windowMs, mergeParams? }` the newest row with the same actor, action and target inside the window is updated
  (and returned) instead of a new one (attendance merges within 2 min, the AI profile within 10 min).
  `ctx.audit.throttled(key, cooldownMs, write: (suppressed) => void): boolean` — runs `write` unless the key was
  written less than `cooldownMs` ago (mock time); `suppressed` = the swallowed repeats, for `meta.suppressed`;
  the state is in memory and reset with the dataset (`resetThrottle`). Built on them: `audit.aiRefused(kind,
  reason, actor, meta?)` (`ai.refused`, one per kind + reason in 10 min) and `audit.planFailed(participantId,
  planError, kind, actor?)` (`ai.plan_failed`). The client writes a throttled `server.error` row (5 min per
  `member.method`) for a thrown non-`ApiError`. No member writes its own merge (94 R17).
- `ctx.notify.lessonScheduled(studentIds, lesson, notice)` and `ctx.notify.lessonJoinDecided(studentId, lesson,
  decision)` — the two new notification types (a failure to notify never fails the write); homework
  notifications link to `/student/homeworks/{assignmentId}`.
- `ctx.q.filterFacts(studentId)` (`lastActiveAt`, `openHomeworkDueAt`), `ctx.q.nextLessonAt(studentId, now?)`,
  `ctx.q.callsFocusIds(viewer)`, `ctx.q.lessonLeaders(lesson)`.
- `ctx.errors.notImplemented(method)` — `501` for a contract method the mock does not implement yet (92 R19).
- Jobs `availabilityCheck` (the developer's manual availability check) and `boardSweep`; the persisted
  `monitor` slice (script markers, checks, Telegram routes) feeds `developer.getServerMonitor`.
- Controls (`MockControls`, Demo data screen): `boardScript` (scripted board participants, default on),
  `availabilityEnabled` / `availabilityOutcome`, `telegramConfigured` / `telegramOutcome`.
- Fixtures: revision 7 (8 since the sync of 23.12).

### New shared UI, components and services

- **Character counter** (94 R14) — `CharCounter({ length, max })` (`@/ui`, «287 / 300», muted, the error colour
  at the limit; pure `isCharCounterVisible` / `charCounterText` in `@/domain/char-counter`). `TextField` and
  `TextArea` render it **by themselves** in the label row when `maxLength` is set and less than 20 % is left; an
  explicit `labelAside` wins. Screens only pass `maxLength`.
- **`DateTimeField`** new props: `requireTime` (a lesson start: a picked day stays a day alone until a time is
  picked — value `YYYY-MM-DD`, never sent; past days off; minutes by 5; `labels.timeRequired` /
  `labels.timeInPast` show while that state holds), `disablePastDays` (homework deadlines; implied by
  `requireTime`), `mode: "datetime" | "date"` (`date`: value `YYYY-MM-DD`, no time control — «Другая дата» of a
  parent call), `minDay` / `maxDay` (inclusive `YYYY-MM-DD` bounds). Pass `today={() => zonedDayKey(Date.now(),
  zone)}`. Pure rules ported from the site in `src/domain/datetime-picker-value.ts` (`pickerTimeMissing`,
  `pickerValueInPast`, `pickPickerDay`, `pickerMinuteOptions`, …; a form refuses to save on the first two);
  the field's own parsing in `src/ui/internal/date-time.ts` (`parseFieldValue` accepts date-only values,
  `parseDateTimeValue` stays strict).
- **Stable lists** — `@/components/stable-list`: `useSeenRows` (a flat list, see 96 above) and
  `useStableGroups(items, keyOf, naturalGroup, resetKey)`: a row keeps the place / group it had when it first
  appeared until the screen goes away or `resetKey` (scope + query + filters joined with «|») changes (owner
  09.12.2026, the site's `lib/stable-list.ts`; pure rules in `@/domain/stable-list`). For the teacher's calls
  list and homework review.
- **Number picker** (94 R18) — `@/components/lesson-number-picker`: `<LessonNumberPicker topics selectedIds
  onToggle header? layout="list" | "inline" disabled? testID />` — a topic select (options say how many numbers
  each topic has and how many are picked) and the grid of `NumberSelectCard`s of the chosen topic; the selection
  survives a topic change; statements are read per topic (`content.getTopicConditions`). The shown topic is
  pinned (#318, #413): a bank refetch that reorders the topics keeps it, and once it is gone the fallback (the
  first remaining topic) becomes the pinned one. Pure `logic.ts`:
  `countSelectedTopics`, `countSelectedInTopic`, `numberFootnote`, `topicOptionLabel`, `pickerStatement`,
  `togglePickedId`. `NumberSelectCard` gains `status?` and `conditionLatex?`. Used by the lesson composer, the
  board's «+ Добавить номер» and the student card's «Занятия».
- **Schedule refresh** — `@/components/schedule-refresh`: `useScheduleChangeRefresh(lessons, serverNow, refetch)`
  arms one timer, while the screen is focused, at the next start or end of a lesson that is not FINISHED (server
  time via `correctedNow`), and refetches then; returning to the app re-arms it. For student.home,
  student.deadlines and the planner schedule, next to the `schedule-changed` invalidation.
- **List toolbar** (94 R15) — group props `multiple` (a comma list value in the options' order, check rows, one
  chip per value), `clears` (keys reset when an option of this group is chosen — applied as several
  `onSelect(key, value)` calls, so callers update their state functionally) and `noneActive`. Multi-value
  helpers in `@/components/list-toolbar/logic`: `splitMultiValue`, `toggleMultiValue`, `isMultiOptionActive`.
  The «что показано» trigger is the site's `.shbz-list-trigger`: icon, label, count; only the label gives way
  to an ellipsis, and beside the search it takes at most half the row. On a phone a toolbar with a search and
  an `aside` (the journal's download) puts the search on a row of its own.
- **Math** — `MathView` takes `vars` (CSS variables over the theme's); the whiteboard's condition card is `BoardCardMath`
  (96 above).
- **Photos** (94 R20) — `PickOptions` gain `maxSide` (default 2560), `jpegQuality` (0.88) and `flattenOnWhite`
  (false); the board passes 1600 / 0.85 / true.
- **Preferences owner** (shell §3.8) — `applyPrefsOwner(storage, userId)` / `resolvePrefsOwnerAction` in
  `@/services/preferences/prefs-owner` (key `shbz-prefs-owner`): when another user signs in on the device, the
  theme and hints go back to their defaults (the language and the device switches stay; who has put the hints away on this phone stays in `shbz-hints-refused`, 102). Called by the session
  provider before the first authenticated screen; `usePreferences().resetOwnedPreferences()` applies the
  defaults in memory.
- **Page entrance** — `Screen` cascades its top-level blocks in when real content first mounts (`enter`, default
  true; `false` for a screen that must appear at once). A direct child that positions itself absolutely or
  opens its own window without `BottomSheet` / `Dialog` / RN `Modal` is wrapped with `markNoEnter(Component)`
  (`@/ui`). `Enter` takes `onLayout` and is itself no-enter.
- **Brand** — `Logo` reads `dict.brand` (name, short, sub).
- **Zone change** — when `zoneEpoch` moves and the device offset changed, the whole query cache is invalidated
  (`useZoneEpoch` in `src/providers/app-providers.tsx`, 94 R1).
- **Parent-call reminders** — `planParentCallReminders(response, now, texts, locale)`: at most one reminder a Moscow day,
  at 10:00, with the number of students whose call becomes due that day.

### Navigation additions

- `board.main` (`/board/[lessonId]`, `SHARED_ROUTES`, placement `overlay`; `OVERLAY_SEGMENTS` has `board`;
  no dock). Back: student → `student.lesson` (of the call with its own `lesson`, 102), staff → `planner.lessonBoard { lessonId }`.
- The developer's student card: `/developer/students/[studentId]{,/review,/assign,/lessons}` (developer
  stack; `teacher.student.*` are T · D). The «аккаунты» dock item stays lit there.
- New params: `student.homeworks { gone?: true }` (`?gone=1`), `student.theory { topicId? }` (`?topic=`),
  `planner.lessonNew { studentId?; kind?: "open"; day? }` (`day` since 102), `stats.main { period?; sort? }` (96),
  `developer.journal { outcome?; days?; section?; actor? }` (`section` = «a,b»), `developer.accounts { activity?:
  "inactive" }`. Parsers in `routes.ts`: `statsPeriodParams`, `teacherSortParam`, `journalSectionParam`,
  `journalActorParam`, `lessonKindParam`, `goneParam`, `accountsActivityParam` (`statsViewParam` is gone).
  `NavTarget` gains `student.lesson` and `developer.accounts`.
- A screen not ported yet renders `<SyncPlaceholderScreen screen=… />` (`@/screens/shell`) with a
  `// SYNC-TODO(<area>)` comment. At the end of the sync no screen and no mock method uses either (no
  `SYNC-TODO`, no `notImplemented` call): the placeholder is kept for the next sync.
- A tab link whose root carries params (`student.homeworks { gone }`, `stats.main { period }`, …) lands with
  them: `navigateTo` replaces the tab's root after returning the stack to it, because the root that stays
  there keeps its own params (a list created as an anchor even carries its detail's). Only a tab selected on
  its root with the same params is left as it is.

### Added by the areas

Shared pieces the areas added while porting their screens (each small and additive):

- **`@/ui`** — `ListRow` `subtitleTone: "warning"` (the status yellow, only for the student's urgent deadline,
  94 R25) and `subtitleNode` (a caption that is a shape, e.g. a status bar; say it in the row's
  `accessibilityLabel`); `EmptyState` `icon?: IconName` (a muted 24-pt glyph above the title, everything in the middle — the board's
  not-open states pass `pen`).
- **`@/components`** — `ActionSheet` `note?: ReactNode` (a line under the actions, usually a `<Hint>`);
  `PhotoSourceSheet` `cameraAccessibilityLabel` / `libraryAccessibilityLabel`; `NumbersOverview` `asideTone:
  "warning"` and `caption` (one muted line under the status bar); `AllNumbersSheet` `title`; the progress
  history sheet says «не записано» only when the first entry has `notRecordedBefore`. ★ `@/components/stat-box`
  — `StatBox({ caption, value, valueSuffix?, hint?, attention?, compact?, accessibilityLabel? })`, the plain
  figure of the developer panel and of the statistics. ★ `@/components/photo-crop` — the crop sheet and queue
  of solution photos (`PhotoCropSheet`, `usePhotoCropQueue`, pure `queue.ts`); owned by the student area
  (94 R19), pure rules in `src/domain/photo-crop.ts`.
- **Domain** — `deadlineCaption(…)` returns `urgent` (a day or less left, `homeworkDaysLeft(…).urgent`;
  never when done or overdue; 93-sync-student §2.4): the student's screens draw it with the `warning` tone.
  Area-only ports (94 R27): `student-progress.ts` (`buildStudentProgressTopics`, `progressBarShares`),
  `student-starter.ts` (`showStudentStarter`), `photo-crop.ts` (student); `platform-statistics.ts` (stats:
  ranges, trends, teacher rows, risk list and its texts); `server-health.ts` (incidents, series buckets,
  availability slots; it declares the site's `ServerHealthValues` itself — a domain file never imports
  `@/api/types`) and `availability-check.ts` (`summarizeOutcomes`, `classifyAvailability`) (developer).
- **Mock rules** — `src/mock/rules/server-monitor.ts` (`buildServerMonitorView`, `mockAvailabilityCheck`,
  `withManualCheck`: the simulated monitor of `developer.getServerMonitor` and the manual availability check)
  and `src/mock/rules/board-script.ts` (the scripted board participant, client id `fake_<userId>`, switched by
  the `boardScript` control). `lesson-finalize.ts`: the lazy finalisation also emits one `lesson-activity` per
  participant (93-sync-student R-RT2). The teacher's and the student's homework PDFs are both named by
  `homeworkPdfFileNames` («ДЗ 2 · Тема — до 12 декабря.pdf», of the first one of a topic «ДЗ · Тема — …»; «Ответы — …»).
- **Services** — `@/services/photos` exports `encodeOnWhite(image, quality)` (the picker's flatten-over-white
  step, for a picture that was not picked: the board's condition picture). The handout print page is titled
  «Раздатка занятия». Realtime (`src/services/realtime/invalidation.ts`, 93-sync-student R-RT3):
  `student-progress-changed` also invalidates `studentStudy.getProgressTopics`, `lesson-activity` also
  `studentStudy.getSchedule` (the home's next-up card).
- **Native tests** — `native-tests/support/setup-env.ts` mocks `@/services/photos/encode-on-white` (Skia is an
  ES-module package jest does not load; the fake writes the manipulator's JPEG), as it mocks the glass light.
  `native-tests/support/fakes.ts` answers React Native's `ImageLoader` the way RN 0.88 calls it (`getSize`
  resolves; the photo crop measures every picked photo) and lets the Android date / time dialogs accept what
  they show (`device().dateDialogs = 'accept'`). Steps: `keepPickedPhotosWhole(app)` (`support/student.ts`) —
  «Готово» for every photo of the crop queue, after a pick, the photo whole; `pickLessonStartToday(app, '#…-starts-at')`
  (`support/planner.ts`) — every lesson start needs a time since the December sync.

## API contract and navigation registry

**`@/api`** (loads React) — re-exports everything below, plus:
- `ApiProvider({ client, children })` — mount once in the composition root with a ready `ApiClient`.
- **`useApi()` is the client of the session its page was opened in** (`SessionProvider`, a new one with every change of the status or the user — the pages that need nobody signed in have one too —, `apiOfSession` of `@/services/session`; 101 §9): after a sign-out a chain that has begun with it sends nothing more (`sessionExpired`, which signs nobody out), and is told of no answer that was still on its way — that one does not fail, it just does not go on. So
  nothing has to be asked before the second request of «upload, then submit», and no `await api…` may be waited for by something that outlives the session: that takes `getAppRuntime().api` and asks for its owner itself (the pending-writes queue, the unsent photos). `useFileService()` is the same. The callbacks of a
  `useMutation` are not called either once its session is over, whatever it has waited for (`createAppQueryClient({ endedSessions })`).
- `useApi(): ApiClient` — e.g. `const api = useApi(); useQuery({ queryKey: qk("studentWork", "getHomework", id), queryFn: () => api.studentWork.getHomework(id) })`.
- `qk(member)`, `qk(member, method)`, `qk(member, method, ...args)` — query key `[member, method, ...args]`. Arguments are type-checked against the method's parameters; trailing `undefined` is dropped; the shorter forms are prefixes for `invalidateQueries`.
- Types `ApiProviderProps`, `ApiMethodParams`, `ApiQueryKeyArgs`, `ApiQueryKey`.

**`@/api/client`** (no React — safe for mock code and tests):
- Interfaces `ApiClient`, `ShellApi`, `StudentStudyApi`, `StudentHomeworkLessonApi`, `TeacherStudentsApi`, `DeveloperAccountsApi`, `TeacherPlannerApi`, `ParentCallsApi`, `StatisticsApi`, `ContentApi`, `DeveloperApi`, `BoardApi`, `LessonCallsApi`, `ConsentApi`.
- `FileService`, `PreferencesStore`, `AppServices`.
- Helper types `Res<T>`, `Abortable`, `RealtimeSubscribeOptions`, `UploadFileOptions`, `DownloadableFile`, `ApiMember`, `ApiMethodName<M>`.
- Values `API_MEMBERS`, `API_METHODS` (method names per member, compiler-checked against the interfaces — use it for the mock's 147-name completeness test), `API_METHOD_COUNT` (147).

**`@/api/errors`** (no React):
- `class ApiError` — `new ApiError({ code, message, status, retryAfterSeconds?, params?, details? })`, `ApiError.fromBody(status, body)`, `ApiError.network(message)`, `.toBody()`.
- Guards `isApiError`, `isSessionExpired`, `isNetworkError`, `hasErrorCode(e, ...codes)`, `isRoleError`, `isNotFoundError`, `isRateLimited`.
- Reading an error on a screen: `errorText(error, fallback)` — the server's localised message, else the screen's fallback line; `retryAfterOf(error)` — seconds the server asked to wait (`429` and `503` alike), 0 when it named none. Both are also exported from `@/api`. No area keeps its own copy.
- Types `AnyApiErrorCode`, `ApiErrorInit`, and re-exports of the code unions.

**`@/api/types`** (no React) — the catalogue of 00 §1:
- `primitives.ts`: `IsoDateTime`, `DateKey`, `Locale`, `UserRole`, `HomeworkNumberStatus`, `DerivedLessonStatus`, `LessonStatus`, `AttendanceStatus`, `SolutionCheckStatus`, `SolutionVerdict`, `ErrorKind`, `PlanErrorCode`, `PlanErrorRaw`, `CheckErrorCode`, `CreatePlanOutcome`, `ProgressSource`, `NotificationType`, `ReportPeriod`, `ThemeMode`, and the rest of §1.1. Each enum also has a runtime value list (`USER_ROLES`, `ATTENDANCE_STATUSES`, `ERROR_KINDS`, `PLAN_ERROR_CODES`, `PLAN_ERROR_PREFIX`, `DEFAULT_LOCALE`, …) for validators.
- `entities.ts`: store rows — `User`, `StudentProfile`, `StudentGroup`, `ParentCallLog`, `StoredFile`, `Topic`, `TopicHomeworkNumber`, `StudentTopicNumberStatus`, `ProgressStatusEvent`, `HomeworkAssignment`, `HomeworkCheck`, `HomeworkCheckResult`, `Lesson`, `LessonParticipant`, `LessonAssignmentItem`, `LessonItemSubmission`, `Notification`, `AuditLog`, `SiteSettings`, `Session`, and the others of §1.2.
- `shared.ts`: `ApiErrorBody`, `ApiErrorCode`, `GlobalErrorCode`, `EndpointErrorCode`, `NotFoundErrorCode`, `UploadErrorCode`, `KnownApiErrorCode` (with `GLOBAL_ERROR_CODES`, `NOT_FOUND_ERROR_CODES`, `UPLOAD_ERROR_CODES`); `FileRef`, `StoredFileRef`, `PhotoRef`, `AttachedPhoto`, `DownloadedFile`, `FileUpload`, `PhotoUpload`, `UploadCallOptions`; `AuthenticatedUser`, `LoginRequest`, `LoginResponse`, `MeResponse`, `MetaResponse`; `InterfacePreferences`, `DEFAULT_INTERFACE_PREFERENCES`; `ScreenId`, `NavSection`, `NavTarget`, `DeveloperPanelTab`; `NotificationItem`, `NotificationsResponse`, `NotificationParamsByType`; `DashboardRealtimeEvent`, `RealtimeEvent`, `RealtimeConnectionState`; `StudentStreak`, `TimelineEntry`, `NumberSuggestion`, `NumberSuggestResponse`.
- `shell.ts`, `student-study.ts`, `student-homework-lesson.ts`, `teacher-students.ts`, `developer-accounts.ts`, `planner.ts`, `groups-calls-stats.ts`, `content.ts`, `developer.ts`: every view model, request and response of §1.4.1–§1.4.9 under the spec's names (e.g. `GetHomeworkResponse`, `LessonBoardModel`, `TeacherStudentHomeworks`, `GroupDetailResponse`, `TopicDetail`, `DeveloperPanelData`, `JournalPage`).
- `limits.ts`: `META_LIMITS` (exactly `MetaResponse["limits"]`), `LIMITS` (09 §1.7), `POLLING`, `REALTIME`, `AI_BUDGET_WINDOW_MS`, `AI_BUDGETS`, `AI_QUEUES`, `RETRY_AFTER_SECONDS`, `RATE_LIMITS` (per-scope limit, window and the methods sharing each bucket), `SERVER_TIME_ZONE`, `HIGHLIGHT_FLASH_MS`.

**`@/navigation/registry`** (pure):
- `SCREENS: Record<ScreenId, ScreenDefinition>` — `{ id, area, roles, deferredRoles, siteRoutes, owner }`.
- `SCREEN_IDS`, `isScreenId(value)`, `isScreenRegisteredFor(screen, role)`, `screensForRole(role)`.
- `SECTIONS`, `HOME`, `NAV_SECTIONS: Record<UserRole, NavSection[]>` (site order, gear last; `labelKey` such as `"nav.student.overview"`).
- `navSections(role, placement?)`, `findNavSection(role, screen)`, `SECTION_SEGMENTS`, `DEVELOPER_PANEL_TABS`.

**`@/navigation/targets`** (pure):
- `resolveHrefTarget(href: string | null, role): NavTarget | null` — the mock uses it to fill `NotificationItem.target`.
- `targetForRole(target, role)` — null when the screen is not registered for the role.
- `numberFindTarget(result, role)`, `historyReferenceTarget(reference, studentId, role)`.
- `parseDeveloperPanelTab(raw)`, `parseJournalDays(raw)`, `JOURNAL_DEFAULT_DAYS`.

### Decisions and deviations from the spec

- `ApiErrorCode` is `KnownApiErrorCode | (string & {})` instead of the spec's `GlobalErrorCode | string`. It accepts the same values (any string) but keeps autocomplete for the roughly 90 known codes. `EndpointErrorCode` is written out from the Errors columns of 00 §2, as 90-addendum-1 A.2 intends.
- `ApiError` has more than the five spec fields: a constructor taking an init object, `ApiError.fromBody`, `ApiError.network`, `toBody()`, and readonly fields. `message` is always supplied by the caller, so there are no hard-coded user-facing strings in the API layer.
- `ApiError`, `FileService` and `PreferencesStore` are not in the type catalogue files although 00 §1.3 lists them there; they live in `src/api/errors.ts` and `src/api/client.ts` as the task asked. The catalogue never imports those files, so there is no cycle. Their shapes match the spec.
- `ScreenId`, `NavSection` and `NavTarget` are declared once in `src/api/types/shared.ts` (00 §1.3 puts them there and `NotificationItem.target` needs them) and re-exported from `src/navigation/registry.ts` and `targets.ts`.
- A few inline element shapes got their own names so screens can type a row: `StudentCheckResultDto`, `StudentHomeworkNumberDto`, `LessonItemStateDto`, `TeacherHomeworkCheckResult`, `TeacherHomeworkNumber`, `ProgressHistoryReference`, `ProgressHistoryEntry`, `GroupAttendanceLesson`, `GroupAttendanceParticipant`, `DeveloperPanelTab`. The containing types are still strictly identical to the spec.
- Named types added for wire bodies the spec leaves anonymous: `ResetPasswordRequest`, `ScheduleLessonRequest`, `IssueHomeworkPlanRequest`, `SaveSettingsResult`, `BroadcastResult`, `RealtimeEvent`.
- Every enum is derived from an exported value list (`USER_ROLES`, `ATTENDANCE_STATUSES`, …) so validators can check membership at runtime; the resulting union types are identical to the spec's.
- `RATE_LIMITS` in `limits.ts` goes beyond what the task asked. It is keyed by the site's limiter scope names with the values of the 00 §2 Limit columns. One key is invented: `api:homework-plan#issue-delete`, because the site uses the single scope `api:homework-plan` with two limits (10 per 60 s for create, 30 per 60 s for issue and delete).
- `resolveHrefTarget` details the spec does not state: (a) `developer.journal` always carries `days`, defaulting to 7 as the site page does, so the `dev_errors` href yields exactly `{ outcome: "failed", days: 1 }`; (b) `/teacher/calls` without a non-empty `studentId` resolves to null, because `NavTarget` requires it; (c) `/teacher/lessons/new` is not treated as a lesson id; (d) `/teacher/students/{studentId}` without a `#homework-…` hash resolves to the review screen without `assignmentId`; (e) absolute and protocol-relative URLs resolve to null; (f) the href is parsed by hand, not with `URL`, to stay runtime-independent.
- Two builders were added next to `resolveHrefTarget` — `numberFindTarget` and `historyReferenceTarget` — because the number-search and history-reference rows of the 00 §3.3 table receive structured fields on mobile, not hrefs. Both apply the same role filter.
- `SCREENS[*].siteRoutes` writes staff routes with the `/teacher` prefix (the `/developer` path is the same route on the site), while `NAV_SECTIONS[*].webPath` uses the role's real path (`/developer/topics` for a developer). Each screen also has `deferredRoles` for the roles the site guard allows but v1 leaves out (planner and groups for a developer).
- `tests/nav-targets.test.ts` starts with three `/// <reference path="../node_modules/@types/node/…" />` lines for `assert`, `assert/strict` and `test`. This types the test runner without loading `@types/node` globally, which would change timer return types for every other file.

## Mock backend

**`@/mock`** (pure TS; composition root, mock FileService and tests only — never screens)
- `createMockApiClient(options): MockApiClient` — options: `storage` (pass AsyncStorage as is), `storagePrefix`, `saveDebounceMs`, `getLocale`, `isOnline`, `latency` (number or `{minMs,maxMs}`, default 200..600, 0 in tests), `now` / `clock`, `reseedAfterMs`, `materializeDocument`, `onFileUploaded`, `onFileRemoved`, `onDatasetReplaced` (fresh fixtures replaced the dataset — automatic re-seed, discarded / torn snapshot, nothing stored, demo reset; the composition root wires `forgetAllLocalFiles` + `clearFileCache`; not called when the storage could not be read), `readUploadBytes` (bytes of a picked file for the site's `validateUploadedBytes` check of uploads — size and magic bytes; default `readPickedFileBytes` reads web `blob:` / `data:` URLs only, null = content unknown and not checked; the composition root wires `readLocalFileBytes` of `@/services/files` — expo-file-system on a phone, `blob:` / `data:` on web — and `null` turns the check off).
- `MockApiClient` = `ApiClient` plus:
  - `ready()`, `flush()`, `dispose()`
  - `setSessionToken(token | null)`, `getSessionToken()` — `login` and `changePassword` return a token; the caller installs it
  - `realtimeState()`
  - `controls`: `get`, `set(key, value)`, `resetDemoData`, `clearLimiters`, `exhaust(scope, id, rule?)`, `rearmSoonLesson`, `listLimiters`, `datasetInfo`, `setAutoReseed`
  - `backend: MockContext`
- Clocks: `createSystemClock`, `createManualClock(start)` with `advance` / `set`.
- Fixtures: `buildFixtures(t0)`, `USER`, `TOPIC`, `numberId(label)`, `DEMO_PASSWORDS`, `DEMO_PERSONAS` (20 rows for the demo screen), `MOCK_COVERAGE`, `FIXTURES_REVISION` (13).
- Store: `MockStore`, `MockPersistence`, `createMemoryStorage`, `MockStorageAdapter`, row types (`MockUser`, `MockStoredFile`, `MockJob`, `MockRowScript`, `MockPlanScript`, `ScriptedResult`).
- Controls and samples: `MockControls`, `MockControlActions`, `LimiterPin`, `ForcedError`; `MockFileSample`, `MOCK_DOCUMENT_SAMPLES`, `mockSampleUrl`, `parseMockSampleUrl`.
- Rule V: `scriptVerdict`, `selectFoundNumbers`, `scriptHomeworkCheck`, `scriptLessonSubmission`, `scriptedResult`, `failedCheckError`, `failureRefundsBudget`, `MOCK_MODEL_NAME`.
- Misc: `MOCK_TIMINGS`, `retryAfterSeconds`, `shouldReceiveRealtimeEvent`.

**`@/mock/context`** — `MockContext`, passed to every `create<Member>(ctx)`:
- `store`, `clock`, `now()`, `nowIso()`, `nowDate()`, `locale()`, `dict()`, `m()`, `settings()`
- `errors`: `fail({status, code, message, params?, details?, retryAfterSeconds?})`, `make`, `sessionExpired`, `unauthorized`, `developerRightsRequired`, `invalidData`, `rateLimited`, `serviceUnavailable`, `notFound(code, text?)`, `internal`, `network`
- `auth`: `requireUser(roles?)`, `requireStudent`, `requireTeacher`, `requireStaff`, `requireDeveloper`, `currentUser`, `session`, `createSession`, `deleteSessionsOfUser`, `toAuthenticatedUser`
- `guard`: `student(viewer, id, code?)`, `group`, `lesson(viewer, id, kind)`, `lessonOrDraft`, `participant`, `lessonItem`, `homeworkOfVisibleStudent`, `ownHomework`, `ownLesson`, `topic`, `topicWithNumbers`, `number`, `canSeeStudent`
- `q`: about 45 ordered reads, e.g. `studentsOfTeacher`, `visibleStudents`, `groupMembers`, `numbersOfTopic`, `findNumberByLabel`, `status`, `statusMap`, `timelineRows`, `homeworksOfStudent`, `homeworkNumbers`, `latestHomeworkCheck`, `homeworkOrderInTopic`, `lessonsOfTeacher`, `participants`, `items`, `submissions`, `lessonStatus`, `isPlanPending`, `callsOfStudent`
- `limits`: `enforce(scope)`, `check`, `consumeFixed`, `releaseFixed`, `consumeSliding`, `reset`, `consumeBudget`, `releaseBudget`
- `progress`: `write({source, …, studentId, homeworkNumberId, actor?, references?})`, `ensureRow`, `cleanupEmptyRows`
- `notify`: `create`, `toItem`, `list`, `markRead`, `markParentCallRemindersRead`
- `audit.write(input & { merge? })`, `audit.throttled(key, cooldownMs, write)`, `audit.aiRefused`, `audit.planFailed`, `emit(event)`, `validate`, `throwIfAborted(signal)`
- `titles.lesson(row)` — the rendered lesson title of a DTO (94 R1); `board` — `MockBoards` (see «December sync (94)»)
- `cascade.*` — the delete cascades (`deleteStudent`, `deleteTeacher`, `deleteTopic`, `deleteNumber`, `deleteGroup`, `deleteHomework`, `deleteHomeworkCheck`, `deleteLesson`, `deleteParticipant`, `deleteLessonItem`, `deleteLessonSubmission`, `deleteUserSessions`). A cascade that removes file rows reports each removed id to the device layer (`onFileRemoved`), exactly like `files.removeIfUnreferenced` does for one file — a member never has to do it itself.
- `jobs`: `schedule(kind, refId, delayMs)`, `handle(kind, fn)`, `touch(refId)`, `cancel`, `pending`; timings in `ctx.timings`
- `files`: `ref`, `storedRef`, `createFromUpload`, `readUploadBytes`, `removeIfUnreferenced`, `canRead`, `resolveForRead`, `access` (the `lookup` of the mock `FileService`: metadata, `"sessionExpired"` without a valid session, null for a missing / foreign file), `lookup` (metadata or null)
- `homework`: `issue(input)`, `toError(failure)`, `recomputeDeadlines(studentId, numberIds)`
- `lessons`: `finalizeDue(scope)`, `finalize(lessonId)`
- `documents`: `download(kind, fileName)`, `url(kind, query)`
- `switches`: `takeNextCheckOutcome()`, `takeNextPlanOutcome()`, `current()`

**`@/mock/members/*`** — one file per `ApiClient` member: `createShell`, `createStudentStudy`, `createStudentHomeworkLesson`, `createTeacherStudents`, `createDeveloperAccounts`, `createPlanner`, `createCalls`, `createStats`, `createContent`, `createDeveloper`, `createBoard`, `createLessonCalls`, `createConsentMember`. A method the mock does not implement yet rejects `501 notImplemented` (`ctx.errors.notImplemented`, 92 R19) and carries a `// SYNC-TODO(<area>)`.

**`@/mock/testing`** — `createTestMock(options?)` returns `{ api, clock, storage, ctx, store, signIn(login, password?), signOut, setLocale, setOnline }` on a manual clock with zero latency; `TEST_T0`, `demoPasswordFor`.

### Decisions and deviations from the spec

- `shell.login` and `shell.changePassword` return a token but never install it; the caller must call `setSessionToken`. After a password change the old token is dead until the rotated one is installed.
- A call is authorised by the token installed when it was ISSUED (as an HTTP request carries its bearer header), not by the one installed when its latency ends: a call of a session deleted meanwhile answers `401 sessionExpired`, never acts for whoever signed in since. The scope covers the synchronous part of the member, so a member resolves its user (`ctx.auth.require…`) before its first await. The realtime stream follows the token installed now (`getLiveToken`).
- `shell.logout` without a valid session rejects with `401 sessionExpired` (90-addendum-5 B.6 rule 4) instead of resolving silently.
- Deferred work is stored as job rows and run lazily at the start of each API call, not by timer callbacks (90-addendum-6 §5 rule 1). A check uses two jobs (`*.begin` at 1 s, `*.finish` at 8 s). The timers of seeded in-flight rows start only when a member calls `ctx.jobs.touch(row.id)` on first read — the core cannot do that itself.
- Sessions of users that still exist survive both 'Reset demo data' and the automatic 24 h re-seed, so a tester stays signed in. The spec is silent on this.
- Additions beyond the task list: options `materializeDocument`, `onFileUploaded`, `onFileRemoved`, `reseedAfterMs`, `saveDebounceMs`, `storagePrefix`; `FIXTURES_REVISION` (a stored dataset from other fixtures is re-seeded at start; bump it with every change of a fixture row); `controls.listLimiters`, `datasetInfo`, `setAutoReseed`; `DEMO_PERSONAS`; `src/mock/testing.ts`.
- Rules added to the core although the task did not name them, because two or more members share them: the `issueHomework` port with the deadline mirror, lazy lesson finalisation, delete cascades, file read access, and rule V (`verdict-script.ts`).
- File rows carry a `sample` key (`pdfLong`, `pdfShort`, `docx`, `cheatsheet`, `photo1..8`) rather than a file name under `assets/mock-files/`, to match the mock FileService another agent already built. Declared name, MIME type and size keep the spec's variety (e.g. a PNG row backed by a JPEG sample). Handout URLs are `mock-sample://<sample>?…`.
- The `api:notifications` limit (60 / 60 s) applies to every role as 00 §2.2 says; the site applies it to students only.
- A realtime handshake while offline is reported as `refused / serviceUnavailable` with the normal backoff; the spec has no state for it.
- `forceNextError: "notFound"` picks the 404 code from a per-method table with a per-member default; the spec only says 'the entity code of that method'.
- `MockCoverageRow.control` also accepts `"exhaust"` and `"settings"`, since some control rows of 90-addendum-6 §10 are forced that way. Script rows are executed in tests only where the core can run them (login / password scripts, issue scripts at rule level, rule V as pure functions); scripts that need other members carry `steps` only.
- English texts of the mocked model ('Correct.', 'A calculation error — recheck your working carefully.') are constants in `verdict-script.ts`, not mobile-dictionary strings: I do not own `src/i18n/mobile`, and they are stored data, not UI copy.
- Fixture choices where the spec conflicts with itself or with site rules: (a) Kirill is PRESENT at `les_g4` with every item SKIPPED, so his last status change stays 9 days old; (b) Polina's 23 calls span 11 months although her account is 60 days old (spec followed literally); (c) one journal row, `lesson.finished_early` for `les_early`, is 28 days old, outside the '14 days'; (d) individual lessons and `les_g_unfinalized` have fewer than '5–7 main + 2 extra' items (derivative has only 6 numbers); (e) the (Ilya, 118) history meets its link counts as 'at least': three events point at a removed lesson, and one homework-linked event names a pruned check; (f) `les_ilya_tomorrow` has an explicit plan script so it resolves deterministically.
- Limiter buckets also record refused sliding attempts' pruned state and a `windowMs`, so the demo screen can show reset times; behaviour matches the site's two limiters.
- Persistence writes one key per table plus a manifest with a save sequence, instead of a single JSON blob, to stay under Android AsyncStorage's row size limit and to detect torn saves; a table larger than one row may be (the `numbers` table after a few imports) is split by `@/domain/chunked-storage` (its reads, writes and removals of one key run one after another, in call order; a new piece set's id is `<counter>-<length>-<content hash>`, so a write never alters the live value's pieces even when its header could not be read, and pieces whose id was lost are swept when the storage has `getAllKeys`). `MockPersistence.load()` answers `snapshot` / `empty` / `discarded` (with the stored id counter) / `failed`: a failed read never re-seeds over the stored dataset — the run works on fixtures in memory with saves suspended (`datasetInfo().storageReadFailed`) until a demo reset (shown on the Demo data screen). One table rejected with the same error on every attempt while the manifest reads (an over-sized single row of an older build) is `discarded`, not `failed`: it never becomes readable, and the next save replaces it with pieces. A second writer of the same storage (web tabs) is detected by the save sequence too: a save that finds a stored manifest newer than its own last load/save calls `MockPersistenceHooks.onExternalSave` instead of writing, the client reloads the stored copy (the stored copy wins) and re-applies demo-control changes that were not saved yet (`saveStarted` / `onSaved` mark them).

## App shell, providers, navigation and services

**`@/providers`**
- `AppProviders` — composition root, already mounted in `src/app/_layout.tsx`.
- `useSession()` → `{ status, user, restored, passwordWeak, notice, tokenNotRemoved, dismissNotice, dismissTokenNotice, signIn, signOut, applyUser, applyRotatedToken, refreshUser, retryRestore }`. `signOut()` keeps the unsent writes for the same user (as an expiry does: delivered at that user's next sign-in, dropped when another account signs in); only `signOut({ discardUnsentWrites: true })` deletes them — pass it only after the user confirmed (Settings). `tokenNotRemoved`: the last sign-out could not remove the stored token (every fallback failed); the login screen says so, `dismissTokenNotice` hides it (`dismissNotice` hides only the session-expired `notice`; the two are independent). Session-level side effects follow the session GENERATION (`getAppRuntime().sessionGeneration()`, bumped whenever the installed token changes): a `sessionExpired` / role refusal / `GET /me` answer / file 401 that belongs to an older generation is ignored by the provider (its caller still gets the rejection), so a stale request of the previous user never signs out or re-reads the next one.
- `useCurrentUser()` — the signed-in user; use on role-tree screens. `useRole()` — role or null.
- `usePreferences()` → `{ preferences, loaded, localePending, setThemeMode, setHints, setLocale, setBiometricLock, setReminder }`; `mayOfferHints`, `giveHints` are for `<NewcomerHints />` alone (102).
- `useHintsEnabled()`, `<Hint>…</Hint>` — wrap every explanatory line; renders only when hints are on.
- `IS_MOCK_BUILD`, `getQueryClient()`, `getAppRuntime()` (`api`, `files`, `preferences`, `storage`, `mock`).
- Pending writes: `saveStudentNote(homeworkNumberId, note)` → `{status:'sent',result}|{status:'queued'}|{status:'rejected',error}`; `usePendingStudentNote(id)` (the entry may carry `refusal` — the server refused it in the background; show it with a retry) / `getPendingStudentNote(id)` (the same entry read now, outside render); `discardStudentNote(id)`; `keepStudentNote(id, note, { overRefusal? })` / `releaseStudentNote(id)` (102: one that is still being written — the entry is `held`, on the disk and sent to nobody); `flushPendingWrites()`; `getPendingWrites().register(kind, handler, isPayload?)` (the guard drops stored entries of the wrong shape) / `.submit(kind, id, payload)` / `.dropOtherUsers(userId)`; `usePendingWrite(kind, id)`; `usePendingWriteSending(kind, id)`; `usePendingWritesCount()` (all unsent, refused included — the sign-out confirmation) / `usePendingWritesSummary()` → `{ waiting, refused }` (settings names them apart: a refused write is never re-sent by the queue); a `503 serviceUnavailable` is retried with backoff like no answer (`isPendingWriteRetryable` / `keepPendingWriteRefusal` in `@/services/query`); `STUDENT_NOTE_WRITE`; `setPendingWritesUser(id)` / `holdPendingWritesForExpiredSession()` (session provider only).
- Demo (mock builds): `getDemoBackend()`, `getDemoPersonas()`, `setLoginPrefill()`.

**`@/navigation`** (React) and `@/navigation/routes`, `@/navigation/tabs` (pure)
- `useAppNavigation()` → `{ canOpen, open, push, replace, back, backTo, goHome, openSettings, openNotifications, openNumberSearch, openFiles(files, {initialIndex,title}), openDemoData, openTeacherMore }`. `open(link)` follows the placement rule; `push` / `replace` act in the current stack. A screen never imports `expo-router`.
- `useNavTarget(target)` → `{ canOpen, open }`; when `canOpen` is false render plain text.
- `useScreenFocused()` — the calling screen is the focused one (tab scenes and screens under a pushed one stay mounted: polling, the lesson "join" call and keep-awake follow focus, not mounting).
- `useCurrentTab()` — the route name of the tab in front, null under an overlay or a pushed screen: a page that forgets a choice when the student goes to another section («Выполненные»), and keeps it over a glance at the bell.
- `useStillHere()` → `() => boolean`: the calling screen is still mounted and focused. Ask it before navigating (or setting screen state) in a mutation's hook-level `onSuccess` / `onError`, which TanStack runs even after the screen was left: an abandoned request must not open its result over whatever the user went to, nor make `navigateTo` pop an overlay they opened since (the number search uses it).
- `useScreenLive()` — focused AND the app is in the foreground (`AppState`): the condition of every interval poll (`enabled` / `refetchInterval`), since TanStack Query's focus manager does not follow `AppState` on React Native.
- `useRefetchOnFocus(queries, { always? })` — the app's "refetch on focus" (00 §2.3): refetches the stale queries of the list when the screen comes back into focus; `{ always: true }` refetches fresh ones too (screens without a realtime event that the site renders anew on every visit); `useRefetchOnFocus(() => refresh())` runs a custom refresh on every return. Never fires on the first mount.
- `navigateTo(link, role)`, `navigateHome(role)` (leaves the screen it was called from behind: the selected tab's stack is popped before switching to the home tab), `useTrackPosition()`, `useRootStackKeeper(role, mounted)` (root layout only: keeps the session's bottom route — the role tree, or `login` — at the bottom of the root stack; pure rule `normalizeRootStack` in `@/navigation/root-stack`).
- `@/navigation/viewer-handoff` (pure): `handOverViewerFiles(files, title?)`, `withHandedOverUris(files)`, `handedOverTitle(files)`, `clearViewerHandoff()` — how a downloaded document (`localUri`) and the viewer title reach the file-viewer route. Route params are untrusted (every route is a deep link), so the URL of the viewer carries file references only; see the decisions below.
- Types: `AppLink` (`{ screen } & params`, superset of `NavTarget`), `ScreenParams[ScreenId]` (use as screen props), `FileViewerFile`, `AppHref`, `NavigationPlan`.
- Pure helpers: `routeFor`, `hrefFor`, `hrefToPath`, `planNavigation`, `tabLandingHref`, `canOpen`, `homeHref`, `positionOf`, `parseAppLink`, `allRoutePatterns`, `EXTRA_ROUTES`, and the param readers `stringParam`, `requiredParam`, `panelTabParam`, `journalOutcomeParam`, `journalDaysParam`, `journalSectionParam`, `journalActorParam`, `statsPeriodParams` / `teacherSortParam` (`stats.main` takes `?period=&from=&to=&sort=` like the site), `callsScopeParam`, `passwordWeakParam`, `lessonKindParam`, `goneParam`, `accountsActivityParam`, `fileViewerFilesParam`, `indexParam`.
- Tabs: `RoleTabBar`, `tabsForRole(role)`, `moreSections(role)`, `navLabel`, `navItemOf`, `MORE_TAB_NAME`.
- The route table is the comment block at the top of `src/navigation/routes.ts`.

**`@/screens/shell`** (chrome for area screens)
- `ShellAppBar({ title? })` — tab roots: `<Screen header={<ShellAppBar title={m.shell.tabs.homeworks} />} bottomInset={false}>`; omit `title` on the home tab to show the logo. Below 360 pt of window width (scaled by the OS font size) the student's streak pill is left out so the section title stays readable.
- `DetailAppBar({ title, subtitle?, backTitle?, right?, aside?, asideMinWindow?, onBack? })` — pushed screens. `backTitle` names the section the link always leads to; a page that is opened over several leaves it out («Назад»). The icon buttons of `right` are `variant="glass"`. `asideMinWindow` — the least window of a tablet, at the default text size, where a wide `aside` stands beside the title; in a narrower one it takes a row under it.
- `NotFoundScreen({ description? })` — for a detail whose entity is gone.
- `RouteErrorBoundary` — already re-exported as `ErrorBoundary` by every route file. The root layout (`src/app/_layout.tsx`) instead uses `RootErrorBoundary({ retry, onHome })` (deep import from `@/screens/shell/RouteErrorBoundary`): expo-router renders that boundary outside `AppProviders`, so it uses no session or navigation hooks.
- `<SectionTitleSwitch active="planner.lessons" | "planner.drafts" />` in `titleNode` — the two pages of the staff's «занятия» section.
- `useStudentStreak()`, `useNotifications()`, `useStreakToday()` (the server-corrected Moscow day a cached streak is shown on: pass it to `streakForDay`). The streak is shown in the «За неделю» card of the student's «Обзор»; there is no app-bar pill.
- `screenTitle(screenId, m.shell.tabs)` — the capitalised section title of a screen for app bars.
- `ModalRouteFrame({ presentation: 'sheet' | 'fullScreen' })` — wraps the screen of a modal route of the root stack (`number-search`, `notifications`; the full-screen pages are cards since 96 R28 and need none): on iOS such a route is a window of its own, so it gets the device insets (0 at the top of a page sheet) and its own slot for the lock cover.
- The countdown helpers live in `@/components/retry-wait` (below).

**Page header rule.** The screen title is the header title (`ShellAppBar title={screenTitle(…)}` for a section root, `DetailAppBar title=… backTitle=…` for a pushed screen); the body never repeats it and there is no kicker. Screen-level controls (segments, the main «add» button) go into the header `aside`. `PageHeader` remains only for the two developer galleries (`/dev-ui`, `/dev-math`).

**Screens** (export name and props are fixed by the route file that renders them)
- `src/screens/student/`: `StudentHomeScreen`, `StudentLessonScreen({number?,lesson?})`, `StudentHomeworksScreen({gone?})`, `StudentHomeworkScreen({assignmentId})`, `StudentDeadlinesScreen`, `StudentTheoryScreen({topicId?})`, `StudentInfoScreen`, `StudentNumberScreen({number})`.
- `src/screens/teacher/`: `TeacherHomeScreen`, `TeacherStudentsScreen`, `TeacherStudentAboutScreen({studentId})`, `TeacherStudentScreen({studentId, segment:'review'|'assign'|'lessons', assignmentId?})`.
- `src/screens/planner/`: `PlannerScheduleScreen`, `PlannerLessonsScreen`, `PlannerDraftsScreen`, `PlannerLessonNewScreen({studentId?,kind?,day?})`, `PlannerLessonBoardScreen({lessonId})`, `PlannerDraftNewScreen({lessonId?,studentId?})`, `PlannerDraftBoardScreen({planId})`.
- `src/screens/calls/`: `CallsListScreen({studentId?,scope?})`.
- `src/screens/stats/`: `StatsMainScreen({period?,from?,to?,sort?})`, `StatsStudentsScreen({topic?,q?,onBack})`.
- `src/screens/content/`: `ContentTopicsScreen`, `ContentTopicScreen({topicId})`, `ContentTopicEditScreen({topicId})`, `ContentNumberScreen({topicId,number})`.
- `src/screens/developer/`: `DeveloperAccountsScreen({activity?})`, `DeveloperPanelScreen({tab})`, `DeveloperJournalScreen({outcome?,days?,section?,actor?})`.
- `src/screens/board/`: `BoardScreen({lessonId,onBack})`, `BoardPdfScreen({lessonId,onBack})`.
- `src/screens/lesson-call/`: `LessonCallScreen({lessonId,onBack})`, `CallHost` (mounted by the root layout).

**Services**
- `@/services/network`: `isOnline()`, `useIsOnline()`, `useOfflineSince()` (when the connection went in this run; null — it is there, or was not at the start), `subscribeOnline()`, `startNetworkMonitor()`, `OfflineBannerHost` (the strip lies OVER the app: no inset changes, `useWindowContentTop()` is 0; words and height — `offline-words.ts`), `setSimulatedOffline()`.
- `@/services/query`: `createPendingWritesQueue` (usage documented in the file header; a removal — clear, discard, dropOtherUsers, a delivery — that cannot reach the stored copy leaves tombstones, under `<key>::removed` when even an empty list cannot be written, which the next `hydrate` honours), `createAppQueryClient`, `createPersistOptions`, `isPersistableQueryKey`, `shouldRetryQuery`, `failQueriesWaitingWithoutData(client)` and `destroyOrphanedQueries(client)` (both installed by `createAppQueryClient`; the second destroys a query removed by `clear()` when its last observer leaves, so a cleared cache leaves no 24 h gc timer holding old data), `removePersistedQueries(storage)` (sign-out; removes every piece), `createQueryPersister` / `trimPersistedClient` (`query-persister.ts`: the cache is stored through `@/domain/chunked-storage` — rows of ≤ 512 KB, readable on Android — and capped at `PERSIST_MAX_BYTES`, dropping queries above `PERSIST_MAX_QUERY_BYTES` first, then the least recently updated; an unreadable cache restores nothing instead of throwing), and `mergeQueryData(queryClient, queryKey, merge)` — folds a mutation or poll answer into a cached GET response WITHOUT moving `dataUpdatedAt` (the server clock is derived from `serverNow` + `dataUpdatedAt`; a plain `setQueryData` would make it run behind). `refreshQueries(queryClient, { queryKey, exact? })` — a server-driven refresh (realtime event, a poll that saw a new signature, a schedule timer): never cancels a read in flight, follows it with exactly one more read instead (N refreshes during one read → one follow-up; only active queries are re-read, the rest marked stale); `cancelPendingRefreshes(queryClient)` drops the pending follow-ups (the realtime bridge calls it on sign-out / unmount). A user's own write keeps using `invalidateQueries` / `refetch()`, which cancel an older read on purpose.
- `@/services/clock`: `useNowTick(intervalMs = 30 000)` — the device clock as render data, for "overdue" / "N min ago" that move without a refetch: the real clock rounded down to the interval (every render reads it; never a tick count — Android timers stand still while the phone sleeps), re-rendering at each interval boundary and when the app returns to the foreground (`subscribeClock`, `clockSnapshot`); `useServerNow(offsetMs, tickMs)` — the server-corrected clock, with `offsetMs = serverClockOffset(response.serverNow, query.dataUpdatedAt)` from `@/domain/server-clock`.
- `@/services/notices`: one-shot notices between screens (the site's `?deleted=1` redirect params) — `noticeChannel<K>(name)`, `postOneShotNotice(channel, key)`, `useOneShotNotice(channel, onNotice)` (the receiving screen TAKES the key into its own state: shown once), `clearOneShotNotices()` (called on sign-out, so the next account never sees the previous one's banner). Used by the students list (`postStudentsListNotice`) and the topics list (`postTopicsFlash` / `postTopicDeleted`); pure store in `one-shot-store.ts`.
- `@/services/keep-awake`: `useKeepScreenAwake(active)` — keeps the screen on while `active` (pass a condition that is false when the screen is not focused); never throws, also on web (Screen Wake Lock where the browser has it).
- `@/services/realtime`: `useRealtimeBridge(role, userId)` (flushes through `refreshQueries`), `useRealtimeState()`, `invalidationPrefixesFor(event, role)`.
- `@/services/notifications`: `localNotifications` (`supported`, `getPermission` / `requestPermission` (three states: `granted`; `undetermined` = the OS prompt can still be shown — Android 13+ reports that as `denied` + `canAskAgain`, mapped by the pure `permissionStateOf`; `denied` = refused for good, only the device settings help), `ensureChannel`, `sync(reminders, keep?)`, `cancelAll`, `removeAll` (sign-out: also dismisses delivered reminders from the tray), `getExactTiming` / `requestExactTiming` (Android 12+ exact-alarm access; without it reminders arrive at an approximate time and settings say so; a change of the access — the in-app button, the system settings while the app is away (re-read on every return to the foreground), or an earlier run — re-arms what is already scheduled, see `remindersToRearm`), `listenForOpens`; `keep` names the categories whose data is not known yet — what is scheduled for them is left alone), the pure planners `planHomeworkReminders` / `planLessonReminders` / `planParentCallReminders` / `selectReminders` / `diffReminders`, and `registerRemotePush` / `unregisterRemotePush` (the single remote-push integration point, a no-op today).
- `@/services/biometrics`: `getBiometricAvailability()`, `authenticateWithBiometrics(prompt)`, `shouldLockOnResume`, `BIOMETRIC_GRACE_MS`.
- `@/services/preferences`: `createPreferencesStore(storage)` (implements `PreferencesStore` plus `loadAll`, `setBiometricLock`, `setReminder`), `PREFERENCE_KEYS`, defaults and parsers; `getInterfaceSnapshot()` / `noteInterfaceSnapshot(change)` — a provider-free copy of the language and theme mode the app shows (ru / system until loaded; `PreferencesProvider` updates it on load and on every change), read by the root error shell, which renders in place of the providers.
- `@/services/session`: `tokenStorage` (`clear()` → `false` only if a token may still be restored: removal falls back to overwriting with `""`, then to a signed-out marker — a fingerprint — that the next start honours for that token only), `guardApiClient(client, handlers, { generation? })` (with `generation`, an answer to a call issued in an older generation is not reported), `createSessionTokenSlot(install)` (the installed token, its `generation()`, and `ended()` — how many sessions are over; a rotated token ends none), `apiOfSession(client, isOver)` / `filesOfSession(files, isOver)` (once it is over they send nothing and tell of no answer; `AppRuntime.ofSession()` makes both for the session that is on), `createSessionCache`, `parseCachedUser`.

**`m.shell`** (ru + en): `tabs.*` (capitalised section titles), `nav.more`, `launch.*`, `login.*`, `settings.*`, `biometrics.*`, `reminders.*`, `demo.*`.

**Shared composites and hooks** (`src/components`) — what several areas need lives here, never in one area's folder:
- `@/components/retry-wait`: `useRetryWait()` → `{ seconds, waiting, note(error) }` — feed every mutation error to `note`; an answer that names `retryAfterSeconds` (`429` or `503`) keeps the control disabled until the wait is over (never retried on the user's behalf). `<RetryWaitLine wait={wait} />` (or `seconds={…}`) — «Повторить можно через 45 секунд.», nothing at 0: render it unconditionally next to the locked control, never inside a dismissible error notice / `error ? …` branch (the lock outlives the notice), once per locked group of controls. `useWaitText()` → `{ time(seconds), retryIn(seconds) }`, `useCountdown(untilMs)`, `formatWait(seconds, locale, forms)`, `secondsLeft(until, nowMs)`. A cool-down is a DURATION, not a wall-clock deadline: `useRetryWait` is built on `useDurationLock()` → `{ seconds, locked, start(seconds), clear() }` and `useWaitClock({ seconds, at } | null)` (pure core `wait-clock.ts`: wall-clock time between two readings is subtracted, a step back counts as nothing — a clock set back never lengthens a lock, time in the background still counts). Use them for every `retryAfterSeconds` lock (a lock built as `Date.now() + wait*1000` + `useCountdown` grows with a backward clock change); `useCountdown(untilMs)` stays for real moments on the clock (a lesson start). When a wait also gates an action (the note editor), show the gate's own clock (`NoteEditor.waitSeconds`), never a second clock derived from the moment: the shown «Повторить» and the real gate must agree.
- `@/components/load-failure`: `<LoadFailure query={query} home? testID />` (or `error` / `failedAt` / `onRetry` / `retrying` for a read that is not one query) — the first-load error shell of every section: site title, the server's text, «Попробовать снова», which comes back only after a named `retryAfterSeconds` has passed; `home` adds «На главную» (not on a screen of the dock or under a «‹» link: the way out is there already). Helpers: `isLoadFailed(query)`, `loadFailureOf(query)` → `{ error } | null`, `isWaitingForNetwork(query)`. Pattern: `data ? … : isLoadFailed(query) ? <LoadFailure query={query} /> : <LoadingState />`.
- `@/components/undo-toast`: `<UndoToast text undoLabel onUndo testID />` — the floating "done — Undo" card, spoken by a call on both phones.
- `@/components/date-time`: `useDateTimeLabels()` — the `labels` of `DateTimeField`.
- `@/components/action-sheet`: `<ActionSheet visible title actions={[{ key, label, icon, tone?, disabled?, disabledLabel?, reason?, onPress }]} onClose testID />` (opened by `<MoreButton>`) — a "⋯" menu as a sheet of rows; choosing a row closes the sheet, and the action runs only after the sheet has left the tree (an action usually opens a dialog, and on iOS a modal asked to appear while another is still presented is never shown).
- `@/components/lessons`: `useHandout()` + `<HandoutToast handout />` (the printable handout of a lesson; a failure is a floating card over the page, 8 s) or `<HandoutNotice handout />` (in the flow of the page: the draft), `handoutFileId` / `handoutFileName` / `handoutMimeType`, `notePlanRequested` / `planRequestedAtOf` (anchors of a plan regeneration) — shared by the planner boards and the «Занятия» tab of the student card.
- `@/components/progress-history`: `<ProgressHistorySheet studentId homeworkNumberId visible onClose />` — status history of a student's number (homework review, lesson board, developer journal).
- `@/components/number-select-card`: `<NumberSelectCard number status? selected conditionLatex? footnote? disabled? soft? onToggle />` (`soft` — it stands inside a card: the statement without a panel of its own) — the selectable number card (08 §5.4) of the «Выдать ДЗ» tab and of `LessonNumberPicker` (`@/components/lesson-number-picker`, the one number grid: composer, board, student card).
- `@/components/stable-list`, `@/components/schedule-refresh`, `@/components/lesson-number-picker`, `@/components/stat-box`, `@/components/photo-crop` (student-owned) — see «December sync (94)».
- `@/components/math`, `@/components/files` — see "Math, files and photos".

**Reusable area modules.** Two area barrels are public on purpose and may be imported from other areas; everything else inside an area folder is private to it.
- `@/screens/teacher/students`: the student-account sheets written against a `{ id, name }` target — `CreateStudentSheet`, `CredentialsSheet` (ends only through `onDone`, its «Готово»: leaving the screen just hides it, so the owner keeps the one-time password in its state until then), `ResetPasswordSheet`, `DeleteStudentDialog`, `StudentActionsSheet`, `StudentRow`; form helpers `PasswordSuggestion`, `PasswordFeedback`, `canSubmitPassword`, `canSubmitStudentForm`, `passwordFeedback`, `shouldSuggestPassword`, `suggestedPassword` (the suggestion of a form while the name is typed), `secureRandomInt`; `PasswordResetSheet` (the one reset-password sheet: `{ target, audience, reset, saveFailedText, isGone, … }`; `ResetPasswordSheet` and the developer's `ResetTeacherPasswordSheet` only bind it); `useLatched(value)` (keeps the last non-null value while a sheet closes), `useNoticeScroll`, `invalidateStudents`, `postStudentsListNotice` / `useStudentsListNotice`, `isStudentGone(error)`, `SITE_HOST`. The developer's accounts screen is built from them.
- `@/screens/shell`: the chrome listed above.

### Decisions and deviations from the spec

- Role folders are a route group with one real segment inside (`(student)/student/…`, `(teacher)/teacher/…`, `(developer)/developer/…`) instead of bare groups. Bare groups would give the three trees identical URLs (`/calls`, `/topics`, `/home`), which breaks web reloads; this way URLs equal the site's paths.
- `useNavTarget()` / `navigateTo()` live in `src/navigation/navigate.ts`, not in `routes.ts`. `routes.ts` stays free of expo-router so the unit tests can import it; both are exported from `@/navigation`.
- Settings, notifications, number search, file viewer and Demo data sit in the ROOT stack above the role group, not inside each role's stack. One route file each, same visible behaviour (they cover the tabs).
- `content.topicEdit` exists once, in the developer's stack above the tabs, rather than both in tab 1's stack and as a cross-tab screen. A screen cannot be mounted in two navigators under one URL; back still returns to the topic or to statistics.
- The student card is one screen component (`TeacherStudentScreen` with a `segment` prop) behind three route files (the site's three URLs), shown without a transition; switching segments is a `replace`.
- The teacher's «ещё» is not a screen: on a phone the dock's fifth item opens a sheet with темы, звонки and настройки (`dockOverflow`); on a tablet all six sections are in the dock. Topics and groups are tabs of their own with nested stacks, so one `push … withAnchor` rebuilds list → detail.
- While the stored session is being restored the root layout renders the launch screen INSTEAD of the navigator, so guards are first evaluated with the final role and a deep entry lands on its own screen.
- The launch route (`index`, the root anchor) never stays under other screens: `useRootStackKeeper` swaps it for the role tree (or `login`) as soon as something is above it, so after a sign-in the root stack is `[role tree]` (Android back on a tab root leaves the app, no iOS edge swipe), and an overlay opened as the first screen (deep link, reload) has the role tree under it. Each role's tab navigator sets `anchor` to the role home tab. The teacher's «занятия» stack has no anchor (either segment may be its only screen); `navigateTo` lands on the segment that is the bottom of that stack (`tabLandingHref`) and replaces it, never pushes a second list.
- Added a session state the spec does not have: `restoreFailed` (token present, no answer, nothing cached) with Retry / Sign in again. "Sign in again" gives the stored token up and opens the login screen; the restore is also tried again by itself when the connection returns or the app comes to the foreground. With a cached user the app opens that user's tree offline and re-validates on reconnect.
- Offline, a read with nothing cached ends in its error state, not in a skeleton: TanStack Query parks the retry of a failed first load until the device is online, so `createAppQueryClient` ends such a query with its network error (`failQueriesWaitingWithoutData`); it is fetched again by itself on reconnect. A refetch over cached data, and a query whose screen still shows placeholder data, keep waiting silently. The spec is silent on this.
- Pull-to-refresh: `usePullRefresh(queries)` (`@/services/query`) → `{ refreshing, refresh }` for `RefreshControl` / `Screen`. Never bind the spinner to the `refetch()` promise: offline that promise stays pending until reconnect (the refetch over cached data is parked), so the spinner would never stop. The hook ends the spinner as soon as a refetch is parked; falsy entries are skipped (`usePullRefresh([group, visited && statistics])`).
- After the persisted cache is restored, `markRestoredQueriesStale` (wired as `onSuccess` of the persist provider) marks every restored query stale: events missed while the app was closed have no replay, and a `staleTime: Infinity` query would otherwise never refetch. A language switch (`setLocale`) invalidates the whole cache: server-written texts in cached responses are in the old language and query keys carry no locale.
- Pending writes: one request per `kind + id` at a time (submit and flush alike); a payload superseded while it waited is not sent, its `submit` resolves with the answer of the request that carried the newer payload. Submit a draft when it is due, and one that is not finished yet hand over as well, by `queue.keep()` (102) — never hold it back in the caller ("newer" is the order in which the queue got them; two editors of one entry rely on it); whoever keeps an entry releases it. A `flush()` during a run makes the run do one more pass. A failed read of the stored queue is retried and the stored copy is never overwritten before a read succeeded. `queue.isSending(kind, id)` / `usePendingWriteSending(kind, id)`: a request for the entry is in flight; `noteStatus({ …, sending })` reads "saving" only then, any other waiting entry online is "retrying". Another account's drafts are dropped even from a stored copy not read yet; entries merged by a late successful read are flushed at once.
- The queue of unsent writes is loaded together with the stored token, before any role screen mounts, and the hooks show only the signed-in user's entries. Its states (waiting / refused / held) are written down in the header of `src/services/query/pending-writes.ts` (`held` — a text that is still being written; the session that may not send is the option `isHeld`, another thing): a write without an answer is re-sent with backoff (5/15/30/60 s) while online, a refused one stays with its `refusal` until the user re-sends or reverts it, and a forced session expiry keeps the drafts (also those flushed while the tree unmounts) for the same user's next sign-in — another account signing in drops them. Signing out always asks first and names the login (round 4 of the test people); with unsent writes it says how many are deleted with the session. «Освободить память» asks first while offline. Sign-out removes the persisted query cache from the device explicitly, one tick after the in-memory clear (the persister answers the first "query removed" event with an immediate write).
- The file-viewer route carries file references only. A `localUri` and the header title are handed to the viewer in memory by `openFiles` (`@/navigation/viewer-handoff`): every route is a deep link (`shbz://file-viewer?…`), and a URI or a title taken from the URL would let another app show arbitrary content inside the app's own viewer. The same goes for the file name, type and size: `openFiles` hands the whole reference over, and `viewerRouteFiles` / `withHandedOverUris` return it. A link that did not come from `openFiles` keeps only each file's id (`viewerRouteFiles(files).linkOnlyIds`); `FileViewer` (prop `describeIds`, hook `useDescribedFiles`) reads its stored name, type and size from `FileService.describe(fileId)` (access checked, `404 fileNotFound` → the not-found page; any other failure → an error page whose retry asks `describe` again, as does the connection coming back — `useDescribedFiles` returns `failedIds` and `retry`) and never uses the name or type the link wrote — so a reload of a file the app opened shows its real name, and a link cannot make a PDF render as a picture.
- The biometric lock cover is drawn by `LockGate` in the root window and published through `setOverlayCover` for every other native window, each of which renders an `<OverlayCoverSlot />`: every `BottomSheet` (so `Dialog`, `Select`, `DateTimeField` too), `FileViewerModal`, and the modal routes (`ModalRouteFrame`). A view of the root window cannot cover a `Modal` or an iOS modal route. Under the cover a sheet ignores "close" requests and the Android back button is consumed. Each window also removes its own content (never the slot) from the accessibility tree with `coveredAccessibilityProps(covered)` (`importantForAccessibility='no-hide-descendants'` for Android, `accessibilityElementsHidden` for iOS), and the Android date / time dialogs are dismissed. On iOS a privacy cover (no prompt) is drawn while the app is inactive / in the background for the app-switcher snapshot. Known limit: iOS system controllers the app presented itself (Quick Look, share sheet, pickers) stay above the cover — a hand-off that resolves after an await checks `isOverlayCovered()` before presenting. The in-app theme is passed to native UI with `Appearance.setColorScheme` (`SystemChrome`).
- The login error line and the session-expired notice are rendered from the dictionary by their code (`login-error.ts`), not from the stored server message, so they follow the language switch of the login screen.
- A 403 role refusal triggers at most one `GET /me` per 5 seconds (a burst of 403s is one refresh).
- Local reminders are a mobile decision throughout (the site has none): all categories default OFF and the OS prompt appears when one is switched on; lead times are 24 h and 2 h before a homework deadline, 10 minutes before and at lesson start, 10:00 Moscow time on the day a parent call becomes due; at most 24 scheduled.
- Parent-call reminders are scheduled only for calls that will BECOME due in the next 14 days; already due or overdue calls stay in the in-app bell only.
- `app.json` sets `enableRemoteNotifications: false` for expo-notifications because remote push does not exist yet; flip it when `registerRemotePush` is implemented.
- The persisted query cache excludes the `accounts` and `developer` members, parent-call overview and history (personal data), and polled statuses; everything else that succeeded is persisted for 7 days from its last read.
- Biometric lock: 60-second background grace period, switching it on requires a successful biometric confirmation, and it is ignored (never locks) when nothing is enrolled. None of this is in the spec.
- The streak pill is shown in the app bar on the student's non-home tab roots (next to the section title); the overview shows the logo and is expected to render the full widget.
- Login: the placeholder `teacher@example.com` is stored in `m.shell.login.loginPlaceholder`; a countdown line is shown under the rate-limit notice; tapping a demo account folds the list so the form is visible.
- Settings uses the app bar title + kicker instead of a page header and does not embed number search (decision N5 makes it a shell action on tab roots). The password form shows the specific policy problem when the new password is the cause, otherwise the site's combined text.
- Notifications sheet: 'mark all as read' is a row inside the sheet (the sheet primitive has only a title and close); no pull-to-refresh; the badge 'pop' animation is not implemented.
- Demo data screen: control labels are plain English literals (the spec says its texts are developer-facing); it adds a 'Simulate offline' switch and an auto-reseed switch beyond §9.3; verdict outcomes are presets rather than free input. An "All …" preset names its verdict for every index a check can find (one per photo, up to the photo limit), because `verdicts` is read by index.
- Tab bar labels use -0.2 letter spacing and `adjustsFontSizeToFit` (min 0.85) so «дев-панель» fits five tabs at 390 pt; the label size also steps down by item width (12 → 11 below 84 pt per item, → 10 below 68 pt), because the web build has no `adjustsFontSizeToFit` and five tabs at 320 pt leave 56 pt per label.
- `src/i18n/mobile/shell.ts` and `common.ts` hold only keys that a screen reads; a text the site dictionary already has for the same purpose comes from `dict.*` (e.g. the minute forms of a wait are `dict.login.minuteForms`, the «Звонки родителям» reminder row is `dict.planner.calls.title`). `demo.resetData` is asserted by `tests/i18n.test.ts`.
- `tests/shell-routes.test.ts` references `@types/node/fs.d.ts` by path to read `src/app`; it adds no global types.
- `src/providers/services.ts` imports `materialiseMockSample` from `@/services/files/mock-sample-store` directly because the barrel does not export it.

## Theme and UI kit

> **The look of the app was redesigned («Стекло над листом»).** `docs/design/glass-over-paper.md` is the
> current reference for colours, scales, the component table, the dock, the screen header and tablet
> panels. The lists below describe the same kit; where a detail differs (sizes, radii, the tab bar, the
> page header, Feather icons, Montserrat), the design document and the code win.

### `@/theme`

- `ThemeProvider` — `<ThemeProvider mode={'system' | 'light' | 'dark'}>`; `system` follows the OS live. Can be nested.
- `useTheme()` — returns `Theme`: `{ name, dark, colors, gradients, shadows, radii, borders, space, sizes, fonts, typography, motion, status, statusBarStyle }`. Outside a provider it is the light theme.
- `makeStyles((t) => ({ ... }))` — call at module scope; returns a `useStyles()` hook with a StyleSheet cached per theme.
- `useAppFonts()` — returns `{ loaded, error }`; loads the six Onest weights (icons are SVG, there is no icon font). `appFonts` is the raw map.
- Tokens: `lightTheme`, `darkTheme`, `resolveTheme(mode, scheme)`, `resolveThemeName`, `lightColors`, `darkColors`, `gradients`, `radii`, `borders`, `space`, `sizes`, `motion`, `fonts`, `typography`, `lightShadows`, `darkShadows`, `lightFlattenedOnCard`, `darkFlattenedOnCard`.
- Status: `statusPalette(colors)`, `statusTone(status | null)`, `lessonResultStatus`, `metricToneColor(tone, colors)`. `theme.status[GREEN | YELLOW | RED | none | neutral | idle]` gives `{ bg, text, border }`.
- Streak: `streakTiers`, `STREAK_TIER_ORDER`, `STREAK_COLOR_MILESTONES`, `streakColorMeta(n)`, `streakPalette(tier, colors)`, `mixHex`.
- `initialsOf(name)`.
- Types: `Theme`, `ThemeMode`, `ThemeName`, `ThemeColors`, `ColorToken`, `TextVariant`, `TextStyleToken`, `RadiusToken`, `SpaceToken`, `ShadowStyle`, `ShadowToken`, `EasingToken`, `StatusTone`, `StatusColors`, `MetricTone`, `StreakTier`, `StreakPalette`, `StreakColorMeta`. `HomeworkNumberStatus` and `LessonResultValue` are structural copies; import the canonical ones from the api types.

### `@/ui`

**Text and icons**
- `Text` — `<Text variant="sectionTitle" color="textMuted" tabular>`; variants are the keys of `typography`. OS font scaling is capped at `MAX_FONT_SCALE` (1.3) — in `Text` and in every `TextInput` wrapper (`TextField`, `TextArea`), so typed text and labels scale together inside fixed-height controls.
- `Icon` — `<Icon name="bell" size={20} color="kicker" />`; `tint` takes a raw colour. `IconName`, `ICON_NAMES`.
- `navIcons` — `navIcons.student.homeworks`, `navIcons.teacher.lessons`, `navIcons.developer.panel`, plus `settings`, `notifications`, `search`.
- `Logo` — `<Logo size={24} variant="default" | "onDark" | "mono" />`; the words and the accessible name come from `dict.brand`.

**Buttons**
- `Button` — `<Button label onPress variant="primary|outline|dark|danger|dangerSolid|tonal" size="sm|md|lg|field" loading disabled leftIcon rightIcon fullWidth wrapLabel />`. One line by default; `wrapLabel` lets a sentence-long label take a second line instead of «…». `Button` and `TextButton` ignore a second press until the first has been handled (the next macrotask — after TanStack's `isPending` notification, so the `loading` render has happened); when `onPress` returns a promise (`() => mutation.mutateAsync(v).catch(() => undefined)`) the lock lasts until it settles. Use the promise form when the handler awaits anything before `mutate`.
- `IconButton` — `<IconButton icon accessibilityLabel variant="circle|glass|ghost|danger|dangerRaised" active loading filled badge={n} />`. `glass` — every icon button of a screen header; `active` — a switch that is on: an ink outline on a `circle`, a fill of ink on `glass`. `filled` (also of `Icon`) — a filled shape: the star of a favourite, in every list of students.
- `TextButton` — `<TextButton label tone="accent|danger|soft|muted" accessibilityLabel expanded />` (`expanded` for a disclosure toggle).

**Form fields**
- `TextField` — `<TextField label value onChangeText error helper disabled left right />`; accepts all TextInput props. `left` takes a bare icon: the field insets it itself.
- `PasswordField` — TextField plus `showLabel` and `hideLabel` (visible), optional `showAccessibilityLabel` / `hideAccessibilityLabel` (spoken, e.g. `dict.login.showPasswordAria`).
- `TextArea` — `variant="default" | "note"`, `labelAside`. Grows with its text on every platform (on web the reported content height becomes the height). `TextField` and `TextArea` show the `CharCounter` by themselves when `maxLength` is set (94 R14).
- `Checkbox` — `<Checkbox checked onChange label />`. `CheckMark` is the non-interactive glyph.
- `CheckRow` — `<CheckRow label description checked onChange left />`; on a sheet it has the card's colour by itself (`useOnSheet()`).
  A checked row has the ink outline of a selected number card, never green; for a person pass `left={<Avatar name tone="neutral" />}`.
- `Switch` — `<Switch value onValueChange label description trailing />`.
- `Select` — `<Select options value onChange placeholder closeLabel label size="md|sm|xs" error />`; the menu is a sheet.
- `DateTimeField` — `<DateTimeField value onChange onCommit placeholder labels={{ clear, today, done, close, date, time, ok?, cancel? }} locale="ru|en" variant="field|compact" today? />`. `today` (optional; default: the current Moscow day) is resolved when it is used — «Сегодня», a time picked with no date, the preselected day, iOS «Готово» — not at the screen's render: a function (`today={mskToday}`) is called then, a day-key string moves on with the Moscow calendar from the render that passed it (`currentToday`), so a screen left open past Moscow midnight never gets yesterday; screens need no clock tick for it. Value is `YYYY-MM-DDTHH:mm` or `''` — Moscow wall clock: the native pickers are given the real Moscow instant with `timeZoneName="Europe/Moscow"` and read back in Moscow time (`partsToPickerDate` / `pickerDateToParts`), never through the device zone (its DST gap would move the time). `ok` / `cancel` label the Android system dialogs' buttons in the app language (`useDateTimeLabels()` fills them); the dialogs' month names stay in the device language. `labels.notSet` («не выбрано», also from `useDateTimeLabels()`) is the spoken value of an empty field — the placeholder is never read as a value.
- Date helpers: `formatDateTimeDisplay`, `formatDateTimeValue`, `parseDateTimeValue`, `todayDateTimeValue`.

**Containers and layout**
- `Card` — `<Card variant="card|surface|soft|panel|outline" padded dashed selected onPress accessibilityLabel accessibilityParts accessibilityHint />`. A pressable card is ONE element for screen readers (iOS hides all its descendants): never nest a control in it, and put every visible signal (status, badges, counts, meta) into `accessibilityParts` (joined after the label by `accessibilityLabelOf`). A card that also holds controls is a plain `Card` with `<CardPressArea onPress accessibilityLabel accessibilityParts accessibilityHint expanded selected>` around its main block and the controls as siblings.
- `SectionCard` — `<SectionCard title description action card={...} />`: the title is the first line inside the card. For a list — `ListCard` with a `ListCardTitle`.
- `NavCard` — `<NavCard kicker title stats={[{ label, value }]} meta footer onPress />`.
- `MetricPill` — `<MetricPill label value tone />`.
- `PageHeader` — `<PageHeader kicker title description backLabel onBack metrics aside gap />`. The title dot is tied to the last word and never wraps to a line of its own.
- `Screen` — `<Screen header={<AppBar />} footer scroll padded refreshing onRefresh keyboardAvoiding bottomInset glow="dashboard|login" enter />` (`enter`: the page entrance, default on; `markNoEnter(Component)` exempts a child).
- `AppBar` — `<AppBar title subtitle left right onBack backLabel border safeTop />`.
- `ListRow` — `<ListRow title subtitle meta left right chevron onPress divider inset emphasized />`.
- `Divider`, `Avatar` (`name`, `size`), `TitleDot`, `AccentGradient`, `PageGlow`.

**Selection controls**
- Font scale: `useTextScale()` → `{ scale, minimumFontScale, large }`, pure `effectiveFontScale(fontScale)`, `widthForText(widthAtDefaultSize, fontScale)`, `minimumFontScaleFor(fontScale)` (`ui/font-scale.ts`). Text is drawn up to 1.3×: a width threshold for a one-line layout is `widthForText(px, fontScale)`, never the bare px. One-line labels of `Button` (without `wrapLabel`), fixed-row `Segmented` segments and `Tabs fill` shrink back towards the default size (`adjustsFontSizeToFit`, native) instead of being cut; a row that puts a `Chip` or a button next to flexible text wraps (`flexWrap`) or stacks when `useTextScale().large`.
- `Segmented` — `<Segmented options={[{ value, label, shortLabel }]} value onChange fill plain compact scrollable role="radio|tab" />`. `scrollable` is for in-page tabs: looks like `fill` while the labels fit, never cuts a label, and scrolls sideways (selected segment kept in view from the first layout on — a deep link to a later tab opens with it visible; `ui/internal/scroll-into-view.ts`, also used by `Tabs`) on a narrow phone or with a large OS font.
- `Tabs` — `<Tabs options value onChange fill />`; ink-pill bar, `value={null}` fades the pill, scrolls the active tab into view.
- `StatusOptionGroup` — `<StatusOptionGroup options={[{ value, label, tone, accessibilityLabel? }]} value onChange accessibilityLabel size columns />`; tapping the active option clears it. An option's `accessibilityLabel` (default: `label`) names it out of context when every row has the same options (lesson board: «решил, № 215»); keep the visible label first.

**Status and feedback**
- `Chip` — `tone="green|yellow|red|muted"`, `size="sm|row"`, `icon`. `chipColors` helper. Never wider than its row: a long label ends in «…».
- `Badge` — `tone="GREEN|YELLOW|RED|none|neutral|count"`. Never wider than its row, like `Chip`.
- `StatusBadge` — `<StatusBadge status={GREEN|YELLOW|RED|null} label />`.
- `CountBadge` — `<CountBadge count max={9} />`.
- `Notice` — `<Notice tone="error|success|warning|neutral" text title action onDismiss dismissLabel announcement />`. Error, warning and neutral notices are announced (Android: live region; iOS: `useAnnounce`). With `announcement` the notice is NOT a live region and exactly that string is spoken on both platforms (`useStatusAnnouncement`): for a message in `children` or a success that must be heard; `null` silences it. Never put a ticking value (a countdown) into a notice's `text`: render it as a `RetryWaitLine` under the notice.
- Announcements: `useAnnounce(message, enabled?)` speaks a message on iOS when it appears or changes (VoiceOver has no live regions; on Android the element's live region speaks, so nothing is added there). Both announcement hooks speak only while their screen is the focused one (`useNavigationFocused()`: true outside a navigator) and no overlay cover (the biometric lock, the iOS privacy shield; `useOverlayCovered()`) is up; a message that appears on a background tab or a screen under a pushed one is held back and spoken when the user returns, if it is still shown. `useStatusAnnouncement(message, enabled?)` is THE recipe for a transient inline status / error `Text` that has no live region (`accessibilityRole="alert"` alone is silent in TalkBack, and a live region on a conditionally mounted `Text` may not be spoken): it announces once per appearance / change on iOS and Android; do not add `accessibilityLiveRegion` to that text, do not use it for a `Notice`, a field error or next to a direct `announceForAccessibility`, and never with a ticking value. Already used by `Notice`, field errors (`FieldShell`), `ErrorState` (`announcement` prop for a description that counts down), `UndoToast`, the offline strip and the file viewer's page messages. `useEventAnnouncement(active?)` → `announce(text)` speaks an EVENT of a screen (a check finished, «Фото добавлено») on iOS and Android with the same focus rule: away from the screen (or `active` false — the app in the background) the latest message is held and spoken on return; call the hook before the effects that announce. `announceOnIOS(text)` is the imperative form for a moment («Скопировано»; dropped while covered); call `AccessibilityInfo.announceForAccessibility` directly only where no live region speaks the event on Android either. A field's inline error is also its input's `accessibilityHint` (`withErrorHint`) in `TextField`, `TextArea`, `Select`, `DateTimeField`.
- `ProgressBar` — `<ProgressBar value size="sm|md|lg" accessibilityLabel />`. `completionPercent(done, total)`.
- `CopyRow` — `<CopyRow value copiedLabel copiedAnnouncement hint label variant="field|plain" mono />`. `useCopyFeedback(holdMs?)` → `{ copied, copy(id, text) }` — the one place that writes to the clipboard (`CopyRow` and every "copy" button use it).
- `Spinner`, `Skeleton` (`height`, `width`, `radius`, `index`).
- `LoadingState` — `variant="cards|list|spinner"`, `tabs`, `count`.
- `EmptyState` — `<EmptyState title hint action variant="panel|plain" inset icon />`; the look and the rule for its words: «The eighth walk», design doc §1a.
- `ErrorState` — `<ErrorState title description retryLabel onRetry secondaryLabel onSecondary numeral="404" icon? tone? />`; `tone="neutral"` — nothing is broken: a grey sign, an outline button.

**Overlays**
- `BottomSheet` — `<BottomSheet visible onClose closeLabel title dismissible scroll padded footer onClosed />`. Over a `footer` the body keeps 12 pt from the line by itself, so a sheet adds no bottom padding of its own (one with `scroll={false}` keeps the distance of its own list). While its screen is not the focused one the sheet's native `Modal` is hidden (and its content unmounted — keep state that must survive in the owner) and shown again on return; `mounted`, the animation and `onClosed` are not touched, so an owner that ignores a blur `onClose` (a pending request, a one-time password) gets its sheet back unchanged (`FileViewerModal` does the same). An open sheet asks its owner to close (`onClose`) when its screen loses focus — navigation started from outside the screen (reminder taps, notification rows) must not leave a modal window above the next screen (`useCloseOnBlur(open, onClose)`, also used by `FileViewerModal`; `Dialog`, `Select` and `DateTimeField` get it through `BottomSheet`). Outside a navigator it does nothing. With the keyboard open the sheet shrinks into the area between the status bar and the keyboard (title row stays, content scrolls). Opening a sheet dismisses the keyboard of the field behind it (`useDismissKeyboardWhen` in `ui/internal/keyboard.ts`; native only): screens keep `keyboardShouldPersistTaps="handled"`, so the tap that opens a `Select` / `DateTimeField` / `Dialog` is not swallowed but does not blur the field either, and on iOS the keyboard would stay over the transparent modal. While the iOS keyboard is up, the sheet's and `Screen`'s footer drop the home-indicator inset (`useKeyboardCoversHomeIndicator`). `onClosed` fires one tick after the sheet's modal is removed — open the next sheet or dialog from it, never in the tick that closes the first one (two modals must not overlap on iOS).
- `Dialog` — `<Dialog visible title description confirmLabel cancelLabel pendingLabel pending confirmDisabled tone="danger|neutral|default" onConfirm onCancel>`. `neutral` — the dark button of what cannot be undone at a tap but deletes nothing (step down from a lesson, give up a place, finish a lesson); `danger` only deletes.

**Windows**
- `OverlayCoverSlot`, `setOverlayCover(node | null)`, `useOverlayCovered()`, `isOverlayCovered()` (synchronous), `coveredAccessibilityProps(covered)` (spread on a window's content view, not on the slot's parent) — an app-wide cover (the biometric lock) that must be visible above every overlay. A `Modal` is a separate native window, so each one renders the slot as its top-most child; `BottomSheet` and `FileViewerModal` already do. A new `Modal` anywhere in the app must render `<OverlayCoverSlot />` too, and hide its content with `coveredAccessibilityProps(useOverlayCovered())`.
- `WindowFrameProvider`, `useWindowInsets()`, `useWindowContentTop()`, `<WindowInsetsScope top?>` — the device insets and the height of what the root draws above the content (nothing since round 5: the offline strip lies over it). Content in its own native window uses `useWindowInsets()` instead of `useSafeAreaInsets()`; `Screen` passes `useWindowContentTop()` to its `KeyboardAvoidingView` as the vertical offset.

**Motion and building blocks**
- `Enter` — `<Enter index={i} onLayout>` cascade entry animation (itself no-enter: the page entrance leaves it alone).
- `PressableScale` and `hitSlopFor(width, height)` — for custom pressables that need the system press feedback.

### Decisions and deviations from the spec

- Shadows are per-platform style objects (web boxShadow / iOS shadow* / Android elevation), as the task asked, rather than the CSS strings of spec 08 §8. Use `style={theme.shadows.card}`.
- Single-line control labels (buttons, tabs, chips) use a ~1.3 line box instead of the site's `line-height: 1`, to avoid clipping Cyrillic descenders on Android. Control heights are fixed, so geometry is unchanged.
- The logo suffix «Школа» is the flat brand colour #16c79f, not gradient-filled text: masked-view is not installed. This is the spec's own 'always safe' recipe (§7.1).
- DateTimeField uses the platform pickers inside a bottom sheet (iOS inline datetime, Android system dialogs, web date/time inputs) instead of the site's custom calendar grid, per the task. The site's rules are kept: a day with no time gets 23:59, Today = today 23:59, Clear empties and closes, onCommit fires once on close. On iOS, Done on an untouched empty picker commits the value it shows (today 23:59).
- BottomSheet has a grabber handle, which the site's sheet does not, to make drag-to-close discoverable. Only the header area is draggable, so it does not fight the content scroll. On windows wider than 640 it becomes a card (max 520, 960 with `size="wide"`; `place`) but still slides rather than scale-fading.
- Segmented and Tabs with `fill` grow equally from each label's own width instead of strictly equal widths. Equal thirds truncated «Проверка ДЗ · 3» at 390px.
- Notice: success has no visible hairline (`shbz-notice-success`); warning uses the bordered legacy look, since that is the only warning style on the site.
- ErrorState title is 24/32, the phone size, not the site's desktop 30. PageHeader keeps the site's 40 bottom gap by default (`gap` prop overrides).
- KeyboardAvoidingView uses `padding` on Android as well as iOS (in Screen and BottomSheet), assuming edge-to-edge windows do not resize for the keyboard. Unverified on a device.
- Every `Modal` passes all four `supportedOrientations` (iOS): the app is portrait on phones, but an iPad may hold it in any orientation (`supportsTablet`), and a portrait-only modal would be presented sideways.
- Tokens added beyond the §8 paste, all taken from spec values: colours headerBg, menuOverlay, skeletonShineClear, logoDarkBg, chartGreen (the attendance / statistics chart green, same in both themes); radii `mark` (3, the calendar's rotated deadline square, 08 §5.20) and `swatch` (5, the legend's "today" square); gradients.accentMid and gradients.glow; sizes.appBar, wideBreakpoint, dialogMaxWidth; extra typography roles (loginTitle, pageTitle, calendarMonth, errorTitle, bodyBold, smallMedium/Bold/Extra, buttonLgSoft, buttonSm, link, meta, badgeMuted/Strong, captionMedium/Strong/Bold, mono); a few motion durations.
- Tab icons are Feather where a matching glyph exists. Three proposals from 01 §1.3 that Feather lacks (calendar-check, id-card, users-group) are drawn as custom SVGs in the same stroke style, as is the site's filled flame.
- The splash image is a square of 208 pt with the launch mark in its middle, so `imageWidth` in app.json is 208 on both platforms (the tile's 104 pt fit inside Android 12's circular mask). `LaunchCurtain` (`src/providers/launch-curtain.tsx`) hides the native splash after its own first frame and leaves once the root navigator has called `markLaunchReady()`. `<GlassLens>` (`@/ui`) draws icons and labels under a carried glass lens; `tests/glass-optics.test.ts` compiles its shader with CanvasKit.
- Two test files were added under tests/, outside the listed ownership, because the task requires tests for changes to pass: `theme.test.ts` and `ui-date-time.test.ts`.
- Primitives beyond the task list: Logo, PageGlow, MetricPill, TitleDot, CountBadge, CheckMark, StatusOptionGroup (§5.7 ResultToggle), TextButton, Enter, Spinner, AccentGradient, PressableScale.
- Not built, as they are content composites rather than primitives: the file row / dropzone (§5.2, §5.15), streak hero and week panel (§5.19), calendar grid (§5.20). The tokens for them are in the theme.

## i18n and domain helpers

**i18n (React)** — `@/i18n`
- `useI18n()` → `{ locale, dict, m, setLocale }`. `dict` is the full site dictionary (same keys as the site); `m` is mobile-only strings, e.g. `m.common.actions.retry`, `m.common.states.loading`, `m.common.offline.banner`, `m.common.files.openInAnotherApp`, `m.common.photos.takePhoto`, `m.shell.tabs.overview`.
- `<I18nProvider locale={locale} onChangeLocale={fn}>` — controlled; the owner persists the choice.
- Re-exports: `format`, `plural`, `intlLocaleOf`, `isLocale`, `parseLocale`, `DEFAULT_LOCALE`, `LOCALES`, `LOCALE_STORAGE_KEY` (= "shbz-lang"), `getDictionary`, `getClientDictionary`, `getMobileDictionary`, `MOBILE_AREAS`; types `Locale`, `Dictionary`, `ClientDictionary`, `MobileDictionary`, `MobileArea`, `I18nValue`, `I18nProviderProps`.

**i18n (pure, for src/mock, src/domain, tests — do not import `@/i18n` there)**
- `@/i18n/get-dictionary`: `getDictionary(locale)`, `getClientDictionary(locale)`, `SERVER_ONLY_SECTIONS`.
- `@/i18n/mobile`: `getMobileDictionary(locale)`, `MobileDictionary`, `MOBILE_AREAS`.
- `@/lib/i18n/format`, `@/lib/i18n/locale`, `@/lib/i18n/dictionary`, `@/lib/i18n` — the verbatim site modules.
- Adding mobile strings: edit only your `src/i18n/mobile/<area>.ts` (`const ru = {…}; const en: typeof ru = {…}; export const <area> = { ru, en }`). Plural arrays must be named `*Forms` (3 in ru, 2 in en, each with `{n}`); `tests/i18n.test.ts` enforces parity.

**Domain** — `@/domain` (barrel) or `@/domain/<module>`
- `enums`: `UserRole`, `HomeworkNumberStatus`, `Subject`, `LessonStatus`, `AttendanceStatus`, `LessonKind`, `AssignmentReason`, `LessonItemResult`, `ParentCallOutcome`, `SolutionCheckStatus`, `SolutionVerdict`, `AuditCategory` — each a value object and a union type.
- `moscow-time`: `SCHOOL_TIME_ZONE`, `SCHOOL_UTC_OFFSET_MINUTES`, `DAY_MS`, `mskParts`, `mskDate({year,month,day,hour?,minute?})`, `mskDayKey`, `mskToday(now)`, `parseDayKey`, `isDayKey`, `dayKeyToDate`, `mskStartOfDay`, `mskAddDays`, `addDaysToDayKey`, `mskWeekdayIndex` (Mon = 0), `mskMonday`, `mskStartOfMonth`, `calendarDaysBetweenMsk`, `isSameMskDay`, `mskMonthGrid(year, month)` (42 day keys), `DEFAULT_PICKER_TIME` (23:59), `mskDateTimeOfDay(dayKey, time?)`, `parseMskDateTimeInput("YYYY-MM-DDTHH:mm")`, `toMskDateTimeInput(instant)`.
- `dates`: `formatDateTime`, `toIsoDateTimeString` (site signatures, `(value, locale)`); `formatMsk(value, style, locale)` with styles `shortDate | fullDate | dateTime | dateTimeSeconds | dayMonth | dayMonthPadded | dayMonthShort | dayMonthNumeric | dayMonthTime | monthYear | time`; `formatDayKey`, `formatClockTime`, `formatMonthLabel`, `formatRunDateTime`, `formatNotificationTime(value, dict.student.notifications, locale, now)`, `minutesSince`.
- `numbers`: `normalizeHomeworkNumber`, `compareHomeworkNumbers`, `findHomeworkNumberTwins`, `parseNumbersInput`, `MAX_NUMBERS_PER_INPUT`.
- `text`: `normalizeSingleLineText`, `normalizeMultilineText`, `normalizeLoginInput`, `matchesAccountSearch`, `MAX_USER_NAME_LENGTH`, `MAX_LOGIN_LENGTH`.
- `files`: `allowedUploadExtensions`, `allowedUploadMimeTypes`, `allowedPhotoExtensions`, `allowedPhotoMimeTypes`, `getFileExtension`, `getMimeTypeFromExtension`, `isPdfMime`, `isImageMime`, `isOfficeMime`, `sanitizeFileName`, `formatFileSize(size, locale)` (one decimal in the interface language's separator — «1,5 КБ» / «1.5 KB» — on purpose unlike the site's `toFixed(1)`, so a size reads like every other figure).
- `statuses`: `homeworkStatusMeta[status]` → `{ tone, isSolved, rank }` (no colours), `HOMEWORK_STATUS_ORDER`, `statusTone(status)`, `isSolvedStatus`, `homeworkStatusLabel(status, dict)`, `lessonResultMeta[result]` → `{ tone, status }`, `LESSON_RESULT_ORDER`, `getStatusCounts`, `completionPercent`, `isHomeworkOverdue`; type `StatusTone`.
- `utils`: the site's `lib/utils` surface re-exported under one path.
- `account-validation`: `validateLoginInput`, `normalizeUserName`, `validateNewAccountInput`, `validateDeveloperAccountInput`, `validatePasswordChangeInput`, `MIN_PASSWORD_LENGTH`.
- `password-policy`: `validatePasswordStrength(password, owner?)`, `isPasswordFromName`, `passwordProblemText(problem, dict.passwordPolicy)`, `MAX_PASSWORD_LENGTH`. `short-password` [MOBILE]: `shortPassword({ name, login }, randomInt)` → «beho6245», the only password the app proposes (102 · 8.1). `password-generate` — the port: `createPasswordSeed` and `transliterateRuToLatin` are used, its generators have no caller.
- `progress-policy`: `decideProgressChange(current, intent)`, `progressStatusLabel`, `progressSourceLabels`, `progressDecisionLabels`; types `ProgressIntent`, `ProgressDecision`.
- `solution-check-status`: `getStatusForAiVerdict`, `isStatusDowngrade`. `solution-check-student-view`: `toStudentFacingResult(s)`. `solution-check-parse`: `ERROR_KINDS`, `ERROR_KIND_GROUP`, `parseCheckResponse`, `extractJsonObject`, `normalizeCheckResultsByConfidence`, `CheckVerdict`. `solution-check-history`: `selectCompletedCheckIdsToPrune`.
- `solution-check-error-text`: `humanizeSolutionCheckError(raw, dict.student.checkErrors)`, `classifySolutionCheckError(raw)` → code, `checkErrorText(code, dict.student.checkErrors)`.
- `homework-attention`: `homeworkAttentionRank`, `sortHomeworksByAttention`, `isAttentionHomeworkCompleted`. `homework-label`: `homeworkAssignmentLabel({title, orderInTopic}, locale)` — the first one of a topic has no number, «ДЗ · Тема» (`auto-title`, 102 · 1.10). `homework-deadline-mirror`: `computeMirroredDeadlines`, `groupNumbersByDeadline`. `student-deadline-groups`: `groupStudentDeadlinesAsAssignments`, `mapStudentHomeworksToDeadlineItems`.
- `lesson-status`: `deriveLessonStatus(lesson, now)`, `lessonStartRefreshDelay`, `shouldRefreshForLessonStart`. `lesson-live`: `isLessonItemClosed`, `isExtraPartUnlocked`, `canSubmitLessonItem`, `computeIdleLevel`, `computeSpentMinutes`, `decideAutoLessonResult`, `decideEndOfLessonResult`, `LESSON_SUBMISSION_MAX_PHOTOS`.
- `lesson-plan`: limits (`MIN/MAX_DURATION_MINUTES`, `MIN/MAX_SPEED`, `MAX_GROUP_SIZE`, `MAX_PLAN_ITEMS`, `MAX_TITLE_LENGTH`, `MAX_TEACHER_NOTE_LENGTH`), `normalizePlanParams`, `normalizeSpeed`, `planLessonItemsUpdate`, `collectAvailableNumbers`, candidate builders and response parsers. `homework-plan`: `normalizeHomeworkParams`, `daysUntil`, `pickDominantTopicId` and limits; ★ `OFFERED_DAILY_MINUTES` = 30 [MOBILE], what the form offers beside the server's 60 (102 · 10.6). `plan-error`: `planErrorText(raw, dict.planner.planErrors)`, `planErrorValue(code)`.
- `attendance`: `nextAttendance`, `summarizeAttendance`, `decideEndOfLessonAttendance`, `formatAttendanceSummary(summary, dict.planner.attendance)`. `report-period`: `academicYearStart`, `reportPeriodStart`, `parseReportPeriod`. `week-buckets`: `mondayOf`, `buildWeekBuckets`, `countByWeek`, `getDayOfWeekIndex`. `group-statistics`: `buildGroupStatistics`, `compareByActivity`.
- `server-clock`: `serverClockOffset(serverNow, receivedAt)` — how far the server clock is ahead of the device, from a response's `serverNow` and the moment it arrived (`query.dataUpdatedAt`); `correctedNow(serverNow, receivedAt, deviceNow)`. The one implementation for the student, planner and teacher screens (09 §6.2 rule 6).
- `parent-call-state`: `resolveParentCallReminder`, `summarizeDueParentCalls`, `pickParentCallPage`, `compareParentCallUrgency`, `calendarDaysBetween`, `PARENT_CALL_DUE_DAYS`, `PARENT_CALL_OVERDUE_DAYS`, `PARENT_CALL_HISTORY_LIMIT`.
- `progress-timeline`: `buildProgressTimelineEntries(rows, days, now)`, `buildProgressTimelineView`, `buildTeacherProgressTimeline`, `buildTimelineChartGeometry`, `MAX_TIMELINE_DAYS`. `student-streak`: `buildStudentStreak(entries, locale)`, `computeStudentStreak(rows, now, locale)`, `streakForDay(streak, today)` (a cached streak moved on to a later Moscow day), `STREAK_WINDOW_DAYS`. `student-streak-colors`: `getStudentStreakColorMeta`, `STREAK_COLOR_MILESTONES`.
- `upload-validation`: `validateUploadMetadata(fileName, declaredMime, size, locale)`, `validateUploadedBytes`, `UploadValidationError`, `MAX_UPLOAD_SIZE_BYTES`, `MAX_ORIGINAL_FILE_NAME_LENGTH`. `upload-file-name`: `getSafeUploadFileName`. `file-access`: `canAccessStoredFile`.
- `topic-import`: `parseTopicImport`, `parseTopicImportText`, `buildImportPlan`, `buildImportUpdateData` and limits. `topic-import-prompt`: `TOPIC_IMPORT_PROMPT`. `topic-numbers-change`: `buildTopicNumbersChangePlan`, `describeNumberImpact`, `summarizeTopicImpact`, `describeTopicImpact`, `isRemovalConfirmationValid`, `parseConfirmedNumbers`. `teacher-topic-selection`: `getDefaultTeacherTopicId`, `filterTeacherTopicsByQuery`, `moveTopicByDirection`, `findTopicByHomeworkNumber`.
- `latex-line-items`: `splitLineIntoItems`, `splitMathIntoItems`, `mergeSoftWrappedLines`. `math-line-breaks`: `MATH_LINE_BREAKS_SCRIPT`, `MATH_LINE_BREAKS_GLOBAL`, `MATH_LINE_BREAKS_INLINE_SCRIPT`.
- `notification-text`: `renderNotificationText`, `notificationTextFor`, `legacyNotificationTitle`, `sanitizeNotificationParams`, `NOTIFICATION_TYPES`. `audit-text`: `renderAuditText`, `auditSummaryFor`, `resolveAuditText`, `withAuditText`, `auditActorNameFor`. `developer-alerts`: `resolveDeveloperAlerts(facts)`, `DEVELOPER_ALERT_TYPES`. `developer-panel-tabs`: `developerPanelTabs`, `parseDeveloperPanelTab`. `ai-pricing`: `resolveModelPrice`, `estimateModelCostRub`, `parseModelPrices`. `ai-output-language`: `aiOutputLanguageInstruction`. `check-queue-state`: `pickNextCheckIndex`. `exam-scores`: `getEgeProfileTasks`, `getOgeTasks`, `getOgeGrades`, `EGE_PROFILE_SCALE`.

**Script** — `node scripts/sync-site-i18n.mjs <path-to-site-repo> [--check]`.

### Decisions and deviations from the spec

- The site's pure barrel `lib/i18n/index.ts` is copied too, beyond the three helper files the task names, so ported code and tests keep their `@/lib/i18n` imports unchanged.
- Date formatters use month tables instead of `Intl` and always print Moscow time (the site mixes device zone and Moscow). A missing or unparsable date prints «Без даты» / "No date", where the site would throw a RangeError on an invalid date.
- `homeworkStatusMeta` maps a status to semantic keys `{ tone, isSolved, rank }` instead of CSS class names; `lessonResultMeta` likewise. Label helpers take the dictionary.
- Web-only parts of `lib/utils` are not ported: `cx`, `roleHome`, `roleSettingsPath`. `lib/utils` is split into `numbers`, `text`, `files`, `statuses`, `dates`, with `utils.ts` re-exporting the site surface.
- DB and server-state parts are dropped: `loadTopicNumberFacts`, `recomputeMirroredDeadlines`, `ensureDeveloperAlerts`, `trackCheck` / `untrackCheck` / `getTrackedCheckIds`, `getStudentStreakSnapshot`. `computeStudentStreak` now has the pure signature `(rows, now, locale)`.
- `upload-validation` decodes ZIP entry names with a local strict UTF-8 decoder instead of `TextDecoder`, which Expo's runtime polyfills do not provide; fatal-mode behaviour is covered by tests.
- `password-generate` falls back to `Math.random` when `globalThis.crypto.getRandomValues` is missing. That is acceptable for demo data only; real passwords must pass a `randomInt` built on expo-crypto.
- `ai-pricing` defaults `env` to `{}` instead of `process.env`.
- `mapStudentHomeworksToDeadlineItems` returns `assignmentId` instead of the site URL `href`; `StudentDeadline` is declared locally instead of being derived from a Prisma query.
- Ported files keep the site's Russian comments, against the repo's English-comments convention, so they stay diffable against the site. `eslint --fix` rewrote `Array<T>` to `T[]`. `enums.ts` disables `no-redeclare` for the intentional value + type pairs.
- Additions not on the site: `account-validation.ts`, `buildProgressTimelineEntries`, `classifySolutionCheckError` / `checkErrorText`, the picker and calendar helpers in `moscow-time`, `PARENT_CALL_HISTORY_LIMIT`, `MAX_NUMBERS_PER_INPUT`, and the photo extension / MIME lists.
- Ported tests were adapted where the port differs: local `new Date(y, m, d)` became `mskDate(...)` in report-period and week-buckets; `cx` / `roleHome` cases and the tracker and site-settings cases were removed; `Buffer` fixtures became typed arrays. The site's "client components must not import dictionaries" test is not ported, because the app bundles both languages on purpose.
- Mobile overlay keys are grouped one level deeper than a flat list, e.g. `m.common.actions.retry`, `m.common.offline.banner`.
- Not ported because they are server infrastructure outside 09 §1.6: `lib/rate-limit.ts`, `lib/site-settings.ts`, the aggregation in `lib/teacher-statistics.ts`, and the logger / telegram / AI-call modules.

## Math, files and photos

**`@/components/math`**
- `MathContent({ value, variant?: 'card' | 'bare', maxCollapsedLines?, testID? })` — the only way to show `conditionLatex` / `answerLatex`; renders nothing for an empty value. `<MathContent value={number.conditionLatex} />`
- `MathPreview({ value, debounceMs = 200, variant?, testID? })` — debounced live preview for editors.
- Native: at most `MATH_LIVE_CAP` (12) formula blocks hold a WebView at once (spec §4.3 step 7; `math-slots.ts` pure ranking, `use-math-slot.ts` registry). While more blocks are mounted they are measured in the window every 400 ms: blocks within ±1 screen win a slot (nearest first, so what is on screen always renders), live blocks keep theirs up to ±3 screens unless a nearer one needs it, blocks of an unfocused screen give theirs up first. A block without a slot keeps its cached height and shows the skeleton. Screens need nothing for this. `liveMathViews()` (from `use-math-slot.ts`) returns the number of blocks holding a slot, for tests.
- Pure: `parseMathContent(value): MathBlock[]`, `hasMath(blocks)`, `parseInlineLine(line)`, `buildMathDocument(value)` → `{ blocks, hasMath, html }`, `renderMathHtml(blocks)`; types `MathBlock`, `MathNode`, `MathInline`, `MathDocument`.

**`@/services/files`**
- `createMockFileService({ lookup?, locale?, latencyMs?, onSessionExpired?, ready? }): FileService` — put it in `AppServices.files`. `lookup(fileId)` returns `{ mimeType, originalName?, size?, sample? } | 'sessionExpired' | null` (wire `backend.files.access`); null means `404 fileNotFound`, `'sessionExpired'` means `401 sessionExpired`, which `download` / `describe` reject with and report to `onSessionExpired` (wire the same session handler as the API guard; `source` returns an empty uri and reports after the render). `ready` (`mock.ready`) holds lookups until the store is loaded. `FileService.describe(fileId): Promise<FileRef>` answers the stored metadata behind the same check (HTTP: the file response's headers).
- `readLocalFileBytes(uri): Promise<Uint8Array | null>` — content of a picked file (native: expo-file-system `File.bytes()`; web: `blob:` / `data:`); the mock's `readUploadBytes`.
- `FileServiceProvider({ service, children })`, `useFileService()` — mounted next to `ApiProvider`, by `SessionProvider`.
- Picked files: `registerLocalFile(fileId, { uri, mimeType, originalName, size })` (in memory), `importLocalFile(fileId, file)` (copies into the document directory, then registers), `resolveLocalFile(fileId)`, `forgetLocalFile(fileId)`, `getRegisteredLocalFile`, `unregisterLocalFile`, `clearLocalFileRegistry`; type `LocalFile`.
- Cache: `findCachedFile(file)`, `dropCachedFile(fileId)`, `clearFileCache()` (call on sign-out; it also removes the exports of `downloadedFileUri`), `trimFileCache(maxBytes?)`, `FILE_CACHE_MAX_BYTES`.
- Actions on a downloaded URI: `shareFile({ uri, mimeType, name })`, `openInAnotherApp(...)` → `{ ok: true } | { ok: false, reason: 'unavailable' | 'noApp' | 'failed' }`; `SHARE_IS_DOWNLOAD` (true on web).
- Helpers: `cacheFileName`, `extensionForMime`, `fileKindOf`, `hashFileId`, `safeFileId`, `utiForMime`, `pickMockSample`, `pickMockPhoto`, `MOCK_PHOTO_COUNT`; types `FileKind`, `MockFileMeta`, `MockSampleKey`, `MockFileLookup`, `MockFileServiceOptions`. Device-side sample keys also include `printHtml` (`text/html`, the HTML print version of a lesson handout, held as a string in `mock-print-html.ts`); `resolveDocumentUri` checks a backend key with `isMockSampleKey` and fails on one it has no bytes for.

**`@/components/files`**
- `ViewerFile = { id, originalName, mimeType, size?, localUri? }` — a stored file, a photo mapped as `{ id: photo.fileId, … }`, or a `DownloadedFile` passed with `localUri`. Open a viewer with `useAppNavigation().openFiles(files, { title })` or `<FileViewerModal />`; never build the `/file-viewer` URL by hand (a `localUri` or a title in the URL is ignored).
- `FileCard({ title, description?, file: ViewerFile | null, onOpen?, hideShare?, footer?, testID? })`. Its Open / Share buttons are named after the slot («Открыть: Теория», `m.common.files.actionOf`), so the two cards of a topic do not sound the same.
- `FileViewer({ files, initialIndex?, title?, note?, onClose, testID? })` — body of the `shared.fileViewer` route. `note` — one line under the picture (why there is no bin), heard with the name of the window, gone while it is zoomed; from the page that opens the viewer over itself only, never a route param.
- `FileViewerModal({ visible, ...FileViewerProps })` — the same, opened in place.
- `PhotoGrid({ photos: PhotoGridItem[], size?: 'tile' | 'reading', columns?, onOpen?, onRemove?, removingKey?, onAdd?, addLabel?, addDisabled?, addBusy? })`; `PhotoGridItem = { key, fileId, name, localUri?, uploading? }`.
- `PhotoThumb({ fileId, name?, position?, size?, localUri?, onPress?, onRemove?, removeLabel?, removing?, uploading? })`, `PHOTO_THUMB_SIZE`. `position={{ index, total }}` gives every tile of a set its own names («Открыть фото 2 из 3, IMG_2042.jpg», «Удалить фото 2 из 3, …»); `PhotoGrid` passes it. `photoPlaceLabel(template, index, total, name?)` builds the same words (`m.common.photos.photoOf` / `openPhotoOf` / `removePhotoOf`) for a confirmation dialog.
- `PhotoSourceSheet({ visible, onClose, onSelect: (source: 'camera' | 'library') => void, title? })`.
- Hooks: `useFileDownload(file, enabled?)` → `idle | loading{progress} | ready{uri} | error{message}` plus `retry`; `useFileActions()` → `{ share, openExternally, pending, error, dismissError }`.
- Helpers: `fileTypeLabel`, `fileIconName`, `viewerFileKind`, `toDownloadable`.

**`@/services/photos`**
- `pickFromCamera({ locale?, maxSide?, jpegQuality?, flattenOnWhite? })`, `pickFromLibrary({ multiple?, limit?, locale?, maxSide?, jpegQuality?, flattenOnWhite? })` → `PickResult<PhotoUpload>` (the board passes 1600 / 0.85 / true; native flatten-on-white uses Skia, web uses `extent`).
- `pickDocument({ locale? })` → `PickResult<FileUpload>` (PDF, DOCX, PNG, JPG).
- `pickJsonFile()` → `{ status: 'picked', name, text } | { status: 'cancelled' } | { status: 'failed' }` — one JSON / text file read on the device (the AI reply of a topic import).
- `PickResult<T>` = `picked{files, dropped?}` (`dropped`: photos chosen beyond `limit` and left out where the picker ignored the limit — tell the user) | `cancelled` | `denied{permission, canAskAgain}` | `unavailable` | `invalid{message}` | `failed`.
- `planPhotoResize`, `normalisedPhotoName`, `clampSelectionLimit`, `PHOTO_MAX_SIDE` (2560), `PHOTO_JPEG_QUALITY` (0.88), `PHOTO_MIME_TYPE`, `PHOTO_EXTENSION`, `DOCUMENT_PICKER_MIME_TYPES`.

**Strings added to `m.common`** (ru + en)
- `files.fileOf`, `previousFile`, `nextFile`, `openFailed`, `imageFailed`, `pdfExternalOnly`, `preparing`
- `photos.pickFailed`, `openPhoto`

**Scripts**
- `node scripts/build-katex-assets.mjs [--check]`
- `node scripts/build-mock-files.mjs` (needs Playwright)

### Decisions and deviations from the spec

- Renderer split is `math-view.tsx` (native) + `math-view.web.tsx`, not `math-view.native.tsx`: the Expo tsconfig has no `moduleSuffixes`, so TypeScript could not resolve a `.native`-only file. Same pattern for `pdf-view`, `file-cache`, `file-actions`, `local-file-store`, `mock-sample-store`, `file-size`.
- Generated math assets are two files plus a font, not one `katex-assets.ts`: `generated/katex-css.ts` (shared with web) and `generated/text-font.ts` (native shell only).
- The native shell also inlines a Onest Regular subset (Latin, Cyrillic, punctuation) so prose around formulas matches the app font; the spec only mentions KaTeX fonts. `build-katex-assets.mjs` rebuilds the subset only when `pyftsubset` is available and otherwise reuses the committed `onest-400-subset.woff2`.
- KaTeX is called with `strict: 'ignore'` instead of the default `warn`. The markup is identical; it only stops console warnings (LogBox on device) for Cyrillic in math mode.
- Every KaTeX failure becomes the error markup, not only `ParseError` / `TypeError` as on the site, so one bad formula cannot take a screen down.
- `maxCollapsedLines` clamps by height (`lines × 28 px × font scale`, overflow hidden). Only a single plain-text paragraph gets a real ellipsis.
- Gaps inside a math block scale with the OS font scale (capped at 1.3, like the `Text` primitive), mirroring the site's rem-based spacing.
- The site's own math test (`latex-line-items`) was already ported as `tests/domain-latex-line-items.test.ts`. My parse tests are new and use the §2.4 fixture statements.
- The DOCX sample ships as base64 in `src/services/files/generated/mock-docx.ts` because Metro has no asset loader for `.docx`; the file is also in `assets/mock-files/` as the source.
- Mock samples beyond the task list: 320 px thumbnails for the eight photos (served for `variant: 'thumb'`) and a typeset `cheatsheet.jpg` for image theory files.
- PDF sample selection uses the declared size first (≥ 512 KB → the 12-page file), then the id hash, so the fixture's 1.4 MB theory file maps to the long PDF. An explicit `sample` in the lookup wins over both.
- `source()` returns an empty `uri` for a file the lookup rejects, instead of throwing: it is synchronous and called during render. `download()` rejects with `ApiError 404 fileNotFound`. The on-disk lookup behind it (`resolveLocalFile`) remembers ids it did not find, so rendering a grid of fixture photos does no file-system access after the first pass.
- On web "open in another app" saves a file the browser cannot show (DOCX) through the download link, so it keeps its original name; PDF and images open in a new tab.
- `FileCard` shows a file row (type tile, name, type · size) with Open and Share/Download, not the site's inline multi-page preview, per 09 §5.2. Image files keep a fitted preview.
- PDF on Android is a hand-off page with "Открыть в другом приложении" (no in-app renderer in Expo Go). PDF on web follows the site: iframe on a fine pointer, hand-off (new tab) on touch or when the browser has no PDF viewer.
- iOS "open in another app" tries Quick Look through `File.preview()` from expo-file-system and falls back to the share sheet; Android uses `expo-intent-launcher` as specified.
- The viewer header uses icon buttons (share/download, close) with accessible labels instead of the site's text buttons, to fit a phone header. On web, pager arrows are also shown.
- The photo library picker asks for no permission up front (current iOS and Android pickers need none); `denied` is reported only if launching fails and the permission is not granted. The camera always requests permission first.
- All picked photos are re-encoded to JPEG, including PNG, per addendum 5 A.6 item 9.
- Added beyond the list: `PhotoSourceSheet`, `FileViewerModal`, `useFileDownload`, `useFileActions`, `FileServiceProvider` / `useFileService`, `importLocalFile` / `forgetLocalFile`, `trimFileCache` / `clearFileCache`.
- `src/app/dev-math.tsx` uses plain English captions and hard-coded sample data, as `dev-ui.tsx` does.
