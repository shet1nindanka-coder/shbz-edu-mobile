# 100 — sync, the pupil's side (site `f8b186bc..353c6d2b`)

Scope: themes 2, 5, 7 of the delta as a STUDENT meets them — «дз», one homework, «обзор», «расписание», «занятие», the
whiteboard, the video call, theory, one number, the bell, hints, English — and the site modules `lib/homework-*`,
`lesson-*`, `whiteboard*`, `student-*`, `teacher-marks`. Names of the consent itself (the window, its texts, the answer
of a parent, the settings row) belong to the consent spec; here only what the pupil's screens need of it, marked
**[consent]**. Site paths are relative to the site repo at `353c6d2b`, app paths to this repo.

> **`100-sync-contract.md` wins over this file.** Corrected there, and marked at the place: CORRECTION (100 R2) `homeworkWait` is a domain module,
> written in the shared package · CORRECTION (100 R9) a homework photo goes up right after it is taken, nothing waits on the phone for the press ·
> CORRECTION (100 R11) the look of `noConsent` · CORRECTION (100 R26) `PhotoSourceSheet` is changed in the shared package · CORRECTION (100 R31) which
> event and which keys · CORRECTION (100 R33) fixtures · CORRECTION (100 R36) `nav.*.settings`. The questions of §7 are decided there (§2).

One sentence of the delta: **a pupil without the AI is no longer an exception but an ordinary mode.** A solution is
always taken; when no AI may look at it, it is with the teacher, and every screen says so in one word, does not call it
overdue, and the bell brings the teacher's answer.

Three modes, everywhere the same (`AiMode` of `lib/legal/consent.ts`), always *for this kind of work*: the switch of the
developer panel first, then the consent.

| `aiMode` | when | homework | lesson, board |
|---|---|---|---|
| `on` | switch on, allowed | as today | as today |
| `ask` | switch on, nobody has answered | the consent window before the first check | … before the first «Сдать» |
| `off` | switch off for all, or refused by the pupil / the parent, or under 14 | no check: photos go to the teacher | taken, no check, waits for the teacher |

`aiChecks = aiMode !== "off"` (so `ask` counts as «the AI will check»).

---

## 1. Removed

| What | Where in the app | In its place |
|---|---|---|
| `503 checkDisabled` of `studentWork.submitLessonItem` and `board.submitRegion` | `src/mock/members/student-homework-lesson.ts` l.1105, `src/mock/members/board.ts` l.190 | accepted without a check (§3.4) |
| the warning and the locked button of a lesson without the check | `lesson-live.tsx` l.212, 275; `dict.apiStudent.lessonSubmissions.disabled` | nothing: the button works |
| the recheck timer for a lesson with the check off | `StudentLessonScreen.tsx` l.99 | — (an empty set and a request to join keep theirs) |
| `submitWindow = null` when the check is off | `src/mock/rules/board.ts` `submitWindowOf` | the window depends on the lesson alone |
| flags `aiCheckAvailable`, `lessonCheckAvailable` | `src/api/types/student-homework-lesson.ts` l.92, 205 | `aiMode` (§3.1) |
| «у учителя» as the state of a **homework** | `m.studentWork.list.withTeacher`, `month-calendar.tsx`, the aside of `homework-detail.tsx` | «сдано, ждёт проверки» (§2.0) |
| «Автопроверки на занятиях на сегодня закончились…» | `m.studentWork.lesson.skippedToday` | «Проверит учитель» alone: the reason may be any of three now |
| `m.studentWork.homework.oldMarks` as the only variant | `sync-model.ts` `homeworkHints` | two, by the mode (§2.2) |
| dead domain code of the site's clean-up | §3.6 | — |
| dictionary keys | §4.3 | — |

Not removed: `503 checkDisabled` of `startHomeworkCheck` (its text changes, §4.2) and `lessonCheckEnabled` itself.

---

## 2. Changed

### 2.0 One word for one state

The site: «Сдано, ждёт проверки» (`student.deadlineList.handedInBadge`), at the homework, the overview, the schedule and
the teacher. The app of round 8: «у учителя». **Taken: the site's word, in a row with a small first letter
(«сдано, ждёт проверки»), for the state of a homework on every screen.** «{n} у учителя»
(`m.studentWork.lesson.withTeacher`) stays only as a count of *numbers* where some of them are the pupil's own work
(«Осталось 2 из 3 · 1 у учителя»; the bar of a lesson). The two never stand for the same thing.

When (one pure function, `homeworkWait(...)` in `src/screens/student/work/logic.ts`, used by every screen below — CORRECTION (100 R2):
★ `src/domain/homework-wait.ts`, its signature and its table are 100-contract §3.2):

| Case | Word | Deadline beside it |
|---|---|---|
| everything unsolved was left to the teacher by the AI (`leftToTeacher.all`, round 8) | yes | none |
| `showsHandedIn(homework, aiChecks, now)`, the deadline has passed | yes | none, no red |
| `showsHandedIn(…)`, AI off, deadline ahead or none | yes | stays, muted: «сдано, ждёт проверки · до пятницы, 20:00» — more photos may still go by it (site `0931381e`) |
| AI off, photos attached **after** the deadline and not reviewed (`photosCount > 0 && !photosReviewed`, `handedIn` false) | yes | stays, red: «сдано, ждёт проверки · просрочено 2 дня». [MOBILE] the site shows «Просрочено» alone; without the word the pupil sends it again |
| AI on or `ask`, deadline ahead, photos attached | **no** — «фото не сдано» as today: he still has to start the check | as today |
| photo on this phone alone, any mode | **no** — «фото не сдано» | as today |

A homework with this word and no red deadline is never counted as overdue and never asks for anything. The word is
**muted, not bold**, alone and beside a deadline: bold is what waits for the pupil (design doc §1a). `HomeworkStateCaption`
gets a prop for it (`calm`), today it is always `smallStrong`.

### 2.1 «дз» — `StudentHomeworksScreen.tsx`

| Now | Target |
|---|---|
| `homeworkRowState` (`work/logic.ts` l.88): running → unsent → new → changed → teacher → redo / checked → stillOpen | running → **unsent only for a photo on this phone** → **handedIn (§2.0)** → unsent for attached photos (only `aiChecks`, and not when the teacher has marked them all — CORRECTION, 100 §3.1) → new → changed → handedIn by `leftToTeacher.all` → redo / checked → stillOpen |
| `redo` needs `latestCheckStatus === "DONE"` | … or `photosReviewed`: the teacher has marked «не решено» after seeing all photos. There `isMarkOfOtherWork` is not asked |
| `checked` by an unread `homework-checked` | … or an unread `homework-reviewed` (§3.5) |
| words from `useHomeworkRowWords` (`use-homework-row-state.ts`); `withTeacher` = in place of the deadline | field `withTeacher` → `waits: "alone" \| "beside" \| null`; `text` from `dict.student.deadlineList.handedInBadge`, first letter lowered |
| `hiddenOverdue(active, now, withTeacher)` | the set is every homework with the word **and** no red deadline |
| `useLeftToTeacher` | → `useWaitingHomeworks(homeworks, aiMode)`, same shape (`ReadonlySet`), for «дз» and «Обзор» |
| order `sortHomeworksForStudent` | unchanged (the site too) |

Phone and tablet: the row only; no new element. `accessibilityLabel` keeps the deadline in every case.

### 2.2 One homework — `work/homework-detail.tsx`, `homework-check-block.tsx`, `homework-photos-block.tsx`

Order of the page does not change. With `aiMode === "on"` nothing changes but the lines marked •.

**Card of the numbers**

| Element | `on` / `ask` | `off` |
|---|---|---|
| line under the numbers (`homeworkHints`) | `student.homework.statusHint`. CORRECTION (102 · 9.12): only until his first hand-in, while something here is his to hand in | `student.homework.statusHintTeacher` «Отметки ставит учитель.» CORRECTION (102 · 9.12): nothing, the card below says who checks |
| marks of earlier work, nothing handed in | `m…oldMarks` | ★ `m…oldMarksTeacher` «Отметки — с прошлых работ. Новые поставит учитель.» |
| photos attached, not reviewed | `m…oldMarksUnsent` | the same |
| `photosReviewed` | — | `marksOrigin` → null: `statusHintTeacher` |
| aside on the right | deadline / running / • the word of §2.0 | the word when the deadline is out, else the deadline |
| outline and `WaitingGlyph` of single tiles | `leftToTeacher.ids` | none: photos are of the whole homework, nobody knows of which number. The glyph stands before the word — CORRECTION (100 §3.1): only where a tile is outlined; before «сдано, ждёт проверки» it read as a box nobody had ticked |
| «Ещё не сдан» / «на фото не нашли» on a number's card (`missingKind`) | as today | never |
| red overdue line `m…overdue` | not over §2.0 | the same |

**Card of the photos.** With `off` attached photos *are* handed in. Their ✕ stays (site: may be taken back while
attached; `DELETE` twice → 404, the photo just goes). No group caption. First lines of the card, `bodyStrong` + `small`
muted, **no hints** (they say what happens to his work):

| State | Title | Text |
|---|---|---|
| nothing attached | `student.check.byTeacher` | `byTeacherHint` — inside `<Hint>`: the button says «Сдать фото» |
| attached — CORRECTION (102 · 10.8): no lines at all, `byTeacherSent` is spoken with the line over the photos | `byTeacher` | `byTeacherSent` |
| `photosReviewed` | `byTeacherDone` | CORRECTION (round 9): what is left, «Перерешать: 211», «Ещё сдать: 161002» — 100 §5.6; it was ★ `m…byTeacherDoneHint` «Исправишь ошибки — сдай новые фото». The site's «Отметки — у номеров ниже»: in the app they stand above |

Under it, `small` muted, why there is no quick check — only when the switch is on and it is this pupil's answer that makes the mode `off`:
`aiOff.by`: `student` → `whyOwn` + `TextButton` `turnOn` (opens the consent window **[consent]**; allowed, it checks the photos that lie there — CORRECTION, 100 §5.6); `parent` →
`whyParent`; `underAge` → `whyUnderAge`; `null` (off for everybody) → nothing.

**The pinned button** (`handInStep`, `check-model.ts`)

| | `on` / `ask` | `off` |
|---|---|---|
| no photo | «Сдать фото» | «Сдать фото» |
| photos on the phone alone | «Сдать на проверку · 2 фото» → upload, then the check | the same words → **upload only**; after it is spoken «Сдано» |
| photos attached, none on the phone | «Сдать на проверку · 2 фото» — CORRECTION (100 §5.6): «Проверить решение», quiet, while the page says «сдано, ждёт проверки» | `outline` «Добавить фото» (`m.common.photos.add`) |
| `photosReviewed`, red or unmarked left | as «photos attached»: the AI has not seen them | «Сдать фото», mint |
| under it | «Можно уйти…» while running | nothing |

New step `"add"` of `HandInStep`; `optional` and `quiet` keep their meaning. «Сначала прикрепи фото решения» /
`needNewPhotos` are not needed: the app's button is never grey without a photo. On a tablet the same block is the footer
of the right panel.

CORRECTION (100 R9): a shot goes up **by itself** right after the camera or the crop, in every mode; «photos on the phone alone» are those that had no connection or were
refused. So with `off` a photo is handed in the moment it is up, and the button with the count is seen only while something has not gone.

**`ask`**: the press on «Сдать на проверку» opens the consent window *before* the upload; `on` → upload and check start
by themselves; `off` → upload only, the page is read again; dismissed → nothing is sent, photos stay on the phone.
CORRECTION (100 R9): «upload» is of what has not gone yet; the attached photos stay attached. Offline the window does not open at all (100-contract §5.4).
One window at a time: the window opens only when no sheet of the page is open.

**Result of a past check** (`CheckResultNotice`, verdicts on cards) with `off`: the line over the numbers is shown only
to one who came for it from the bell; `FAILED` and «ни одного номера» never; verdicts stand as earlier ones («Прошлая
проверка: перерешай», `isEarlierVerdict` = true). The site folds them under `student.check.previousCheck`; the app has
no such block, the key stays unused. `student.check.redoHint` is unused too.

**Limits**: `limits.maxPhotosPerAssignment` from the server is 30 with `off`. The counter from 80 % on; at the limit with
`off` — `student.photos.limitReachedTeacher` instead of `m…photos.limit`. `upTo` / `upToTeacher`, `photos.subtitle`
are not shown (the picker of a phone has no format question; «Отдельно сдавать не нужно» would argue with the button).

• **`student.solutionFiles.noName`** «Фотографируй только решение, без фамилии на листе.» — in every mode, hints off
too: a muted `small` line under the title of `PhotoSourceSheet` (new prop `note`, CORRECTION (100 R26): added in the shared package), for a homework and for a lesson. One
place, before the shot; the site has it at the photos and over the lesson.

**Lost consent**: `409 noConsent` of the start, and a poll that ends `FAILED` / `noConsent` → the homework is read again,
the photos stay, `check.failure` shows `apiStudent.homeworkChecks.noConsent` (from `message`) once (CORRECTION (100 R11): as a `neutral` notice, without the title «ДЗ не сдано, фото на месте» — it is handed in); add the code to the
list of `use-homework-check.ts` l.140 and to `canSendAgain` (`sync-model.ts` l.370) as *not* repeatable.

`refetchInterval` (l.133): only while `aiMode === "off" && aiOff === null` — a switch may come back by itself, a refusal
does not. The page is also re-read when the consent changes elsewhere (§3.5).

### 2.3 «Обзор» — `StudentHomeScreen.tsx`

| Element | Target |
|---|---|
| homework rows, «Просрочено: N» (`study/home-model.ts` `upcomingHomeworks`) | words and count of §2.0 (site: `UpcomingDeadlinesCard`, `isHomeworkOverdue(deadline, item.handedIn)`) |
| week card, flame out / in danger (`week-card.tsx`, `streak-model.ts`, `ignite-card.tsx`) | with homework `aiMode: "off"` — `student.weekly.igniteTeacher` / `keepAliveTeacher`, also in place of `m.student.home.igniteAtLesson` / `keepAliveAtLesson`: the mark comes from the teacher either way |
| next lesson | unchanged |

### 2.4 «Расписание» — `StudentDeadlinesScreen.tsx`

| Element | Now | Target |
|---|---|---|
| homework rows of a day (`day-homeworks.tsx`) | words of `useHomeworkRowWords` | §2.0 |
| tone (`deadline-model.ts` `markToneOf`, `alsoPending`) | late / due / done | a homework of §2.0 without a red deadline is never late |
| diamond (`month-calendar.tsx`, `schedule-model.ts` `buildScheduleWeeks`) | red — something open; grey — done **or** with the teacher | a third colour when every open one of the day is with the teacher: new token `calSentMark` `#1fae7b` / dark `#36e0a4` (site `--shbz-cal-sent-mark`); `testID` `calendar-mark-sent`. Picked day: white as the others. No legend (design doc §7); spoken `schedule.calendar.legendHandedIn` |
| «Ближайшее» (`schedule-next-up.tsx`, domain `pickNextDeadline`) | leaves out `withTeacher` | leaves out a handed-in one only **after** its deadline; before it «ДЗ … · сдано, ждёт проверки» with the deadline. One left to the teacher by the AI stays out, as now |
| part «Можно записаться» (`ListCardTitle`) | title | under it, in `<Hint>`, `schedule.sections.canSignUpHint` (`ScheduleListParts.otherHint`); `canLeadHint` — staff spec |
| sheet of an open lesson (`schedule-lesson-sheet.tsx`) | facts | one more fact, not a hint, while `callSeatsShort` and the lesson is not over: `plural(schedule.card.callSeatsForms, 11)` «В видеозвонок помещаются 11 учеников, место занимает тот, кто вошёл раньше». Not in the row (98 §3.5: one fact); it goes into the row's `accessibilityLabel` |

Tablet: same rows in the left panel, same month on the right.

### 2.5 «Занятие» — `StudentLessonScreen.tsx`, `work/lesson-live.tsx`, `lesson-item-card.tsx`, `lesson-submit-sheet.tsx`

| Element | Target |
|---|---|
| «Сдать фото» | always works while the lesson is open (rate limit and preparing aside) |
| `ask` | the window opens at the press on «Сдать на проверку · N фото» in the preview — in the `overlay` slot of `LessonSubmitSheet` — and at «Отправить ещё раз». Dismissed: photos stay, nothing is sent. «Без нейросети»: sent, waits for the teacher. An answer changes every number at once (read `getLiveLesson` again) |
| `off` | the same button; the answer is `DONE` / `checkSkipped` at once: no «Проверяется…», the tile outlined, «Проверит учитель». No second line (`use-lesson-outcome-texts.ts`) |
| the press label with `off` | stays «Сдать на проверку · N фото»: the teacher checks |
| `student.lessonView.summaryTeacher`, `extraLockedHint` | not shown: the bar has no sentence, the lock has the app's words (`m…extraLocked`, `lockHolds`; rounds 5–8) |
| solved in the homework, AI off | `m…countedInHomework` as today |
| consent lost while the solution was queued | comes back `DONE` / `checkSkipped`, not `FAILED` (§3.4) |

### 2.6 Whiteboard — `src/screens/board/*`

| Element | Target |
|---|---|
| «Сдать» with the check off | there (`submitWindowOpen` no longer null) |
| line over the tools while nothing is framed (`board-room.tsx` l.938) | `whiteboard.submit.frameHint` «Обведи решение рамкой» in place of `submit.toolHint` (which stays the button's accessible name, `board-islands.tsx` l.402). Not a hint in the app: the tool answers nothing else |
| which number (`board-hand-in.ts` `handInQuestion`) | kind `any` with `off` and more than one open number → the sheet of numbers at once, no request. The server asks as well (`needsChoice`) |
| `chooseHint` «Номер не получилось определить сам…» (`board-submit-sheet.tsx` l.48) | only with `on`: otherwise nobody tried |
| `m.board.submit.finding` «Ищем номер…» | only with `on`; else `whiteboard.submit.sending` |
| `ask` | the window at the press on «Сдать», the frame stays; dismissed → frame stays, nothing sent. The same at «Выбрать номер», before the sheet of numbers (100-contract §5.2) |
| toast | `doneUnchecked` when `checkSkipped` — there already |
| boardNothingToSubmit | now comes before the empty frame and before the snapshot |
| retry timer (`board-engine.ts` l.518–549) | two fixes, site `66ab6fd8`, `465cffcd`: `saveFailures += 1` only when a timer is really set; after a success a waiting `retryTimer` is cleared. Now a line drawn offline makes the next pause longer, and a success leaves an old 15 s timer behind |
| view of another page (`board-presence.ts` l.289 `sendView`) | join the outgoing update only if `previous.page === page`; the trail is taken along only from the same page. Now a view chosen right after a page turn goes out with the old page and pulls the followers back |
| closed board | nothing: `presence.disconnected()` already stops it |

### 2.7 Video call — `src/screens/lesson-call/*`

| Element | Target |
|---|---|
| texts | `call.help.busy` «…с камерой или микрофоном…»; en `Join the call`, `Join without a camera`, `mutedByLeader`, `screenStopped`, `tile.pin` — by the resync. `m.lessonCall` en `withoutMic`, `withoutBoth`: «Enter…» → «Join without a microphone», «Join without camera or microphone» |
| seats | the line of §2.4. In the call itself unchanged (12 with a leader) |
| floating window in the dark theme | the site drew a hairline `#34373c` round it. The app's window is dark in both themes; add a hairline with the token of the call's own borders when the theme is dark, or the window melts into the page |
| problem card on a low screen | the site centres it so that its top can be scrolled to. App: check `call-setup.tsx` / `call-problem.tsx` at 667 × 320 (split view) and with a large font |
| `call.unscheduled` | gone; the app does not read it (phase text from `m`) |
| clean-up end reason `left` | the app has no such reason on the page; nothing |

### 2.8 One number — `StudentNumberScreen.tsx`, `study/number-card.tsx`

`t.statusHint` → `aiMode === "off" ? numberCard.statusHintTeacher : numberCard.statusHint` (l.126). CORRECTION (102 · 9.12): either only before his first hand-in, at a number that is still to be handed in. The rows of its
homework carry the word of §2.0 as caption where they carried «у учителя»; `use-number-verdict.ts` treats a verdict as
earlier with `off`. `m.student.number.waitsAfterLesson` and `unclear` stay.

### 2.9 The bell — `src/screens/shell/notification-row.ts`

New type `homework-reviewed`. Title and body are the site's (`notifications.homeworkReviewed`): «Учитель проверил ДЗ» /
«ДЗ 2 · Логарифмы: решено — 2, не решено — 1» (zero parts are left out by the renderer). Leads to
`student.homework` without `checked` (there is no check line). `homeworkNews(…).isChecked` is true for an unread one;
opening the homework reads it (`useReadHomeworkNews`), as `homework-checked`. The site's «Сдать ДЗ»-side rows do not
change. Notification-centre filters and icons: the icon of `homework-checked`.

### 2.10 Theory, info, settings, English, dark

- «Теория», «Инфа»: only texts (`student.info.egeMeta`, `ogeMeta` en).
- `student.fileCard.docxHint` is no hint any more on the site («Предпросмотра для DOCX нет»): take the `<Hint>` off
  `m.common.files.docxHint` in `src/components/files/file-card.tsx` l.110 (`document-page.tsx` shows it always already). The
  app's own words stay: they are true for a phone.
- Settings row about the AI, the banner, the documents — **[consent]**.
- English: «closed» → «done», «Log out» → «Sign out» (`nav.logout`; follow in `m.shell.settings.signOut*` en l.385–393),
  straight apostrophes in `m.*` (`planner` 1, `shell` 3, `student-work` 1, `student` 2, `teacher` 1).
- Dark theme: the site removed an old palette and coloured `::selection`; nothing of it is in the app. The app's colours
  are its own (design doc §2).

### 2.11 Kept from the QA rounds (no owner decision of the delta touches them)

`leftToTeacher` and its memory on the phone; the pinned button; «Сданное не убрать» for what a check has taken; the
question about the number of the frame; the words of the lock; the crop and `unsentPhotos` (nothing goes by itself);
`IgniteCard`; red overdue rows stand last — cancelled by 102 · 1.8: they stand first.

---

## 3. Added

### 3.1 Types — `src/api/types/`

```ts
type AiMode = "on" | "ask" | "off";                         // [consent] owns the declaration
type AiOff = { by: "student" | "parent" | "underAge" } | null; // null: mode is not off, or off for everybody
```

| DTO | Change |
|---|---|
| `GetHomeworksResponse` | + `aiMode` (homework) |
| `HomeworkSummaryDto` | + `handedIn: boolean` (raw `awaitsTeacherCheck`, not `showsHandedIn`: the clock is the screen's) · + `photosReviewed: boolean` |
| `GetHomeworkResponse` | − `aiCheckAvailable` · + `aiMode`, `aiOff` |
| `HomeworkDeadlineSummary` | + `handedIn`; `HomeworkDeadlinesResponse` + `aiMode` |
| `GetLessonResponse` | − `lessonCheckAvailable` · + `aiMode` (lesson) |
| `BoardView` | + `aiMode` (lesson; `off` for staff and outside `submitWindow`); the comment of `submitWindow` |
| `StudentNumberDetailResponse` | + `aiMode` (homework) |
| `ScheduleLessonDto` | + `callSeatsShort: boolean` |
| `CHECK_ERROR_CODES` | + `"noConsent"` |
| `NOTIFICATION_TYPES` | + `"homework-reviewed"`; params `{ title: string \| null; order: number; topics: string; solved: number; mistakes: number; unsolved: number }` (naming fields as in `homework-submitted`) |

New persisted fields → `PERSIST_BUSTER` `shbz-query-v4` → `v5`. `src/api/types/limits.ts` header: the two flags go.

### 3.2 Methods, error codes, limits

No new `ApiClient` method here (the consent spec brings its own). `src/api/client.ts` docs of the three hand-ins:

| Method | Errors now |
|---|---|
| `studentWork.startHomeworkCheck` | order: `503 queueFull` → `429` → `503 checkDisabled` → **`409 noConsent`** → `409 editInProgress` → the rest as is |
| `studentWork.submitLessonItem` | `503 queueFull` only when the AI will check; no `checkDisabled` |
| `board.submitRegion` | the same; order after the lesson checks: `409 boardNothingToSubmit` → without AI and > 1 open number `needsChoice` → snapshot (`boardEmptyArea`, `boardSnapshotFailed`) → number |
| `studentWork.uploadHomeworkPhotos` | `400 photoLimit` with `params.max` = `homeworkPhotoLimit` |

`MAX_HOMEWORK_PHOTOS = 30` (`LIMITS.maxPhotosPerAssignment.max` is it already); `homeworkPhotoLimit(settings, aiChecks)`
→ `src/domain/homework-photo-limit.ts`. The AI day limits and budgets are not touched without the AI.

### 3.3 Mock: where the mode comes from

One reader for every member: `ctx.ai.mode(studentId, "homework" | "lesson")` and `ctx.ai.off(studentId)`
(`src/mock/rules/…` of **[consent]**): `aiEnabled` (and `lessonCheckEnabled`) first, then the consent. Members below never
read `settings.aiEnabled` for a pupil themselves.

### 3.4 Mock rules

| File | Rule (site) |
|---|---|
| `members/student-homework-lesson.ts` `homeworkView`, `listHomeworks`, `attentionInput` | `handedIn`, `photosReviewed` from `q.teacherMarks` → `teacherReviewOf` (`lib/platform-data.ts` l.757–785); attention rank gets `handedIn` |
| … `startHomeworkCheck`, begin, finish | `noConsent` before the row; the consent is read again before the model and between attempts → `FAILED`, raw «Проверка не запущена: нет согласия на нейросеть. Решение проверит учитель.» (`NO_AI_CONSENT_ERROR`), photos stay attached; both shares are given back only if the model was not called yet |
| … the snapshot of a check | takes at most `settings.maxPhotosPerAssignment` photos, the oldest first; the rest stay attached for the next one. New case: 25 photos were attached without the AI, then it was allowed (`lib/solution-check.ts` l.744). The button then counts what goes: «Сдать на проверку · 10 фото» |
| … `deleteHomeworkPhoto` | gone meanwhile → `404`, as now |
| `rules/lesson-submission.ts` | new input `aiCheck: boolean`; `false` → no slot taken, `CHECK_SKIPPED`; `begin` with a lost consent → accepted without a check, slots given back (`acceptWithoutCheck`). A **switch** turned off while a solution waits stays `FAILED` (`RAW_ERRORS.disabled`), as on the site; the pupil sends it once more and it is taken |
| `members/board.ts` `submitRegion` | §3.2; `identifyBoardNumber` gets `itemsForAi(items, { leaders, students })`: only pupils who allow the AI, leaders' strokes and cards, no leader photos, no unknown author. The picture for the teacher is whole |
| `rules/board.ts` `submitWindowOf` | without the settings |
| `members/student-study.ts` | `getHomeworkDeadlines` `handedIn`, `aiMode`; `scheduleRow.callSeatsShort` = open lesson && `seatsExceedCall(capacity ?? Infinity, lessonCallsEnabled(settings, leaderIds))` |

### 3.5 Notifications, realtime, journal

`rules/notifications.ts` + `homeworkReviewed(studentId, numberId, markedIn: string | null)` — port of
`lib/homework-reviewed-notify.ts`:

- id `homework-reviewed:<assignmentId>`, `href` `/student/homeworks/<id>`; one row per homework;
- `markedIn` — the homework the mark was made on (`seen.assignmentId` of `setNumberStatus`), else every homework of the
  pupil with that number;
- counts = `marksOnSentWork(marks, assignmentId, numberIds, attachedAt, referred)`; `referred` = last verdict
  `UNCERTAIN` → its `checkedAt`;
- no marks → the row goes; same body → nothing; else insert / update with `readAt: null`, new `createdAt`;
- rings only the pupil's bell; called after `ctx.notify.teacherMarked` in `members/teacher-students.ts` l.1408; never
  throws. A mark on a lesson board does not come here.
- `pruneHomeworkSubmitted` removes the rows of gone homeworks of this type as well.

Realtime: when an answer about the AI changes (pupil, parent, teacher), the pupil's `listHomeworks`, `getHomework`,
`getHomeworkDeadlines`, `getLiveLesson`, `getBoard`, `getNumberDetail` are read again — event and name **[consent]**.
CORRECTION (100 R31): the event is `student-deadlines-changed`; `getBoard` is **not** read again under a drawing hand, the server decides at the hand-in.

Journal: nothing new on the pupil's side (the answers about the AI are journal rows of the consent spec).

### 3.6 Domain: port 1:1, with the site's tests

| App file | From the site |
|---|---|
| `homework-attention.ts` | `AttentionHomework.handedIn`, rank 1 when handed in after the deadline, ★ `showsHandedIn` · `homework-attention.test.ts` |
| `teacher-marks.ts` | `keptMarks`, ★ `marksOnSentWork`, ★ `awaitsTeacherCheck` · `teacher-marks.test.ts` |
| `student-deadline-groups.ts` | `handedIn` of an item; ✗ `groupStudentDeadlinesAsAssignments` · its test |
| `schedule-view.ts` | `pickNextDeadline` (`handedIn`); the arrow keys of the grid through `datetime-picker-value` — no change of output |
| `open-lesson.ts` | ★ `callSeatsShort`, `ScheduleListParts.otherHint`; caller `schedule-logic.ts` l.250 (staff) passes `canLeadHint` |
| `lesson-call.ts` | ★ `seatsExceedCall` · `lesson-call-view.ts`: `nextCameraStep` without `wanted` |
| `whiteboard.ts` | ★ `itemsForAi`; export `round1`, `coord`, `parsePage`; `TextData.card: true`; `whiteboardOpHasCard` = any text |
| `whiteboard-select.ts` | `topStrokeAt(strokes, x, y, radius)` (caller `board-pointer.ts` l.270); ✗ `strokeBoxWithWidth` |
| `solution-check-error-text.ts` | class `noConsent`, `/нет согласия/i`, first in the table |
| `homework-pdf-name.ts`, `storable.ts` | `safeFileTitle` does not cut an emoji in half; ★ `clippedText` (mock: the two `.slice(0, 500)` of errors) |
| `time-zone.ts`, `lesson-when.ts` | ★ `formatDay` — no change of output |
| `lesson-live.ts` | `isExtraPartUnlocked` one line — no change of output |
| `lesson-schedule-notice.ts` | signature — with the staff spec |
| `notification-text.ts` | `homeworkReviewed` renderer |
| `student-streak-colors.ts` | ✗ `STREAK_COLOR_MILESTONES`, `currentThreshold`, `daysToNextThreshold` on the site. **Keep** in the app: `src/theme/status.ts` and `StudentStreakColorMeta` (`shared.ts` l.620) use them [MOBILE] |
| `student-progress.ts` | the site dropped a number's `id`. **Keep** [MOBILE]: the app opens the number by it |
| `solution-check-student-view.ts` | ✗ `UNCERTAIN_STUDENT_COMMENT` (its test reads the dictionary) |
| `title-tail` (double surname breaks at the hyphen) | web layout only; the app's `keepNames` — check «Константинопольская-Преображенская» at 320 pt |

### 3.7 Fixtures (one shared `FIXTURES_REVISION` 10 → 11, all areas together)

CORRECTION (100 R33): the states are these, the pupils are those of 100-contract §9 — `ask` Кирилл, own «no» Саша and Никита, parent Софья, under 14 and all
homeworks without the AI Лев, «AI on, sent in time» Артём; Никита stays «не начинал», Захар stays «пропал».

| State to be seen | Proposal |
|---|---|
| `on` | everybody not named below: today's screens and tests stay |
| `ask` | Вера (`usr_vera`): new, one homework with nothing attached |
| `off`, own | Никита (`usr_nikita`) |
| `off`, parent | Захар (`usr_zakhar`) |
| `off`, under 14 | Лев |
| `off` for everybody | the existing switches of «Демо-данные» |
| handed in, deadline ahead, AI off | Никита: homework with 2 photos |
| handed in, deadline passed, not reviewed; and one with a photo after the deadline | Захар: two homeworks |
| handed in, deadline passed, AI **on** | Илья: photo attached before the deadline, no check since |
| reviewed by the teacher, red left, with its `homework-reviewed` row, unread | Никита: second homework |
| 25 of 30 photos | Захар |
| lesson and board without AI, several open numbers | a live lesson of Никита, or `les_live` with him as a participant |
| calendar day whose only open homework is handed in | follows from the above |
| open lesson with 30 seats, calls on | `les_open_free` (no limit, `lessonCallsMode: "all"`) shows it already; give one coming open lesson of Анна `capacity: 30` as well |

Coverage keys in `fixtures/coverage.ts` for each row. A live lesson with all-consented pupils must stay for the visual
baselines.

---

## 4. Texts

### 4.1 New keys of the scope

`student.homework.statusHintTeacher` · `student.numberCard.statusHintTeacher` · `student.deadlineList.handedInBadge` ·
`student.check.{byTeacher, byTeacherHint, byTeacherSent, byTeacherDone, byTeacherDoneHint°, whyOwn, whyParent,
whyUnderAge, turnOn, previousCheck°, needNewPhotos°}` · `student.checkErrors.noConsent` ·
`student.solutionFiles.noName` · `student.photos.{limitReachedTeacher, upToTeacher°}` ·
`student.lessonView.summaryTeacher°` · `student.weekly.{igniteTeacher, keepAliveTeacher}` ·
`schedule.sections.{canSignUpHint, canLeadHint (staff)}` · `schedule.card.callSeatsForms`,
`schedule.form.callSeatsForms (staff)` · `schedule.calendar.legendHandedIn` · `whiteboard.submit.frameHint` ·
`apiStudent.homeworkChecks.noConsent` · `apiStudent.aiConsent.{blocked, tooOften, failed} [consent]` ·
`notifications.homeworkReviewed.{title, body, solved, mistakes, unsolved}`.
° — in the dictionary, not shown by the app (§2.2, §2.5).

### 4.2 Changed, seen by a pupil in both languages

`student.notCheckedComment` «Решение отправлено без автопроверки, его посмотрит учитель.» ·
`apiStudent.homeworkChecks.disabled` «Автопроверка сейчас отключена. Фото сохранены — решение проверит учитель.» ·
`student.photos.subtitle`, `student.check.redoHint`, `student.lessonView.extraLockedHint` (not shown) ·
`student.fileCard.docxHint` · `call.help.busy` · `interface.{hints,theme}.hint`, `settings.{nameHint, passwordHint}`
(shell). English only: about 45 keys of the scope — by the resync, nothing by hand.

### 4.3 Removed keys and who reads them in the app

| Key | Reader | Do |
|---|---|---|
| `schedule.calendar.dayAria` | `src/components/month-calendar.tsx` l.90 | it was `{date}`: use the date itself |
| `apiStudent.lessonSubmissions.disabled` | §1 | gone with the refusal |
| `whiteboard.conditions.put` | `board-conditions-sheet.tsx` l.60 (hint of a row) | `whiteboard.conditions.title` |
| `nav.{student,teacher,developer}.settings` | `src/navigation/registry.ts` l.173, 181, 189 (`labelKey`) | another key for the gear's entry (its title is `m.shell.tabs`): shell. CORRECTION (100 R36): `settings.title` |
| `common.noDate` | `tests/domain-dates.test.ts` l.112; `formatDateTime(null)` | the port of `lib/utils` decides; [MOBILE] text or drop |
| `fileSize.*` | `tests/i18n.test.ts` l.202 (list of sections) | drop from the list; `src/domain/files.ts` has its own table |
| `schedule.form.dateRequired`, `common.go`, `student.deadlineList.emptyDefault`, `student.numberCard.{condition,note}`, `student.fileCard.previewHidden`, `schedule.card.when`, `call.{unscheduled,leader}` | nobody | — |

### 4.4 Mobile-only strings

| `m.` | Now | |
|---|---|---|
| `studentWork.list.withTeacher` | «у учителя» | ✗ → `student.deadlineList.handedInBadge` |
| `studentWork.lesson.skippedToday` | | ✗ |
| `studentWork.homework.oldMarksTeacher` | | ★ «Отметки — с прошлых работ. Новые поставит учитель.» / «The marks are from earlier work. Your teacher will set the new ones.» |
| `studentWork.homework.byTeacherDoneHint` | | ★ «Исправишь ошибки — сдай новые фото» / «Once you fix the mistakes, submit new photos» |
| `student.home.{igniteAtLesson, keepAliveAtLesson}` | | stay, only with the AI |
| `lessonCall.setup.{withoutMic, withoutBoth}`, `shell.settings.signOut*` | | en only (§2.7, §2.10) |

---

## 5. Checklist

1. A lesson with `lessonCheckEnabled: false`: «Сдать фото» works, the number is outlined, «Проверит учитель», no error.
2. The same on the board with one open number: the toast `doneUnchecked`; with several — the sheet of numbers without a
   request, without `chooseHint`.
3. `ask`: homework, lesson preview, «Отправить ещё раз», board — the window comes before anything is sent; dismissed
   leaves photos and the frame; after an answer the hand-in goes on by itself; no second window over a sheet on iOS.
4. AI off: homework with photos on the phone → «Сдать на проверку · 2 фото» uploads and asks for nothing more; then
   «Добавить фото»; 30 photos fit, the 31st gives `limitReachedTeacher`.
5. AI off, the four states of §2.2 (nothing, attached, reviewed, reviewed with red) — phone, tablet, hints off.
6. `whyOwn` + button, `whyParent`, `whyUnderAge`; nothing for a switch that is off for all.
7. «сдано, ждёт проверки» reads the same in «дз», on «Обзор», in the day of «Расписание», in the calendar (spoken), on
   the page and in «Ближайшее»; «у учителя» is found nowhere as the state of a homework
   (`grep "list.withTeacher"` is empty).
8. Handed in on time, deadline over: no red anywhere, not in «Просрочено: N», not a red diamond; rank 1 in the teacher's
   order.
9. AI on, photos attached, deadline ahead: still «фото не сдано» and the mint button.
10. A photo on the phone alone is never «сдано».
11. The teacher marks → one bell row «Учитель проверил ДЗ»; a second mark updates it and makes it unread; the same mark
    again does not; marks taken off remove it; the cancelled homework takes it along; it opens the homework and is read.
12. The homework then says «Учитель проверил решение», the row «перерешать» or nothing, never «сдано, ждёт проверки».
13. The consent is taken back while a check runs: homework — photos stay, the word of the refusal once; lesson — waits
    for the teacher.
14. «без фамилии на листе» is in the sheet «камера или галерея», hints off, homework and lesson.
15. Calendar: three colours of the diamond in both themes.
16. An open lesson with 30 seats: the line about 11 places in its sheet; none when calls are off, seats ≤ 11, or over.
17. Flame texts of a pupil without the AI.
18. Board: offline, ten lines, back online → next failure waits 2 s; page turn + zoom at once keeps the followers.
19. An old persisted cache does not crash the new screens (`PERSIST_BUSTER`).
20. No sentence of §1 is left (`grep skippedToday\|lessonCheckAvailable\|aiCheckAvailable` is empty).

---

## 6. Tests

| File | Cases |
|---|---|
| ported 1:1 | `domain-homework-attention`, `domain-teacher-marks`, `domain-student-deadline-groups`, `domain-schedule-view`, `domain-open-lesson`, `lesson-call`, `lesson-call-view`, `whiteboard`, `whiteboard-select`, `domain-solution-check-error-text`, homework pdf name, storable |
| `student-work-logic.test.ts` | `homeworkRowState` / `homeworkWait`: every row of §2.0; `hiddenOverdue`; `redo` after a teacher |
| `student-check-model.test.ts` | `handInStep` with `off` (`photo`, `check`, `add`, `null`), `isEarlierVerdict` |
| `student-work-sync.test.ts` | `homeworkHints` by mode; `canSendAgain("noConsent")`; `checkDisabled` leaves the list of a lesson |
| `student-study-models.test.ts`, `student-schedule-model.test.ts` | overdue count, day cell `sent`, next-up before / after the deadline |
| `mock-student-work-homework.test.ts` | l.228, 326 → `aiMode`; `noConsent` order; limit 30; consent lost at begin (shares given back) and between attempts (not); 25 attached photos with a limit of 10; `handedIn` / `photosReviewed` over upload → mark → new upload |
| `mock-student-work-lesson.test.ts` | l.110, 292–296, 724–727 turn round: accepted, `checkSkipped`, no slot taken, full queue does not matter |
| `mock-board-submit.test.ts` | l.238 turns round; `needsChoice` before the snapshot; `boardNothingToSubmit` before `boardEmptyArea`; the AI does not see a refusing pupil's card, the teacher's picture has it |
| ★ `mock-homework-reviewed.test.ts` | the rules of §3.5, from the site's `homework-submission-notify.integration.ts` |
| `board-engine.test.ts`, `board-presence.test.ts` | the two retry cases; a view after a page turn |
| `mock-student-schedule.test.ts` | `callSeatsShort`: 11, 12, no limit, calls off, one leader without calls |
| `student-i18n.test.ts`, `i18n.test.ts`, `domain-mobile-additions.test.ts` | removed keys and functions |
| native: ★ one file of this area | homework `off` / `ask`; lesson `ask` dismissed |
| native: `people-round3-work`, `people-round5-shared`, `people-round8-work` | only those that look for «у учителя» as the state of a homework get the new word; nothing else in them changes |
| `tests/visual/screens.mjs` | + homework `off` waiting, `off` reviewed, `ask`; list of Никита; lesson of a pupil without the AI |

---

## 7. Questions for the contract author

1. **The word.** Taken: «сдано, ждёт проверки» for a homework, «{n} у учителя» for a count of numbers. Alternative: drop
   «у учителя» altogether («1 ждёт проверки»). Proposal: as taken — beside a running AI check «ждёт проверки» of one
   number would not say whose.
2. **English of it.** Site «Handed in, awaiting a check»; the app says «submit» on every button. Proposal: leave the
   site's text; no private translation of one badge.
3. **Names**: `aiMode`, `aiOff.by`, `ctx.ai.mode / off`, `409 noConsent`, `homework-reviewed`, `calSentMark`,
   `callSeatsShort`. Proposal: as in §3; the consent spec declares `AiMode` once, in `types/primitives.ts`.
4. **`aiMode` per answer or once** (in `/me` or a query of its own)? Proposal: per answer — it depends on the kind of
   work, is as fresh as the data it explains, and a stale one could not contradict it.
5. **A photo sent after the deadline without the AI**: the word *and* the red deadline ([MOBILE], §2.0). Proposal: yes.
6. **The third colour of the calendar** against round 8 («grey: nothing for you») and the rule «one accent». Proposal:
   take it; it is a state colour and the site has it.
7. **`noName` in the sheet before the shot** rather than on the page (site). Proposal: yes; a second place only repeats.
8. **`photos.subtitle`** «Отдельно сдавать не нужно…» is not shown: the app keeps photos on the phone until the press.
   Proposal: keep the app's way. CORRECTION (100 R9): it does not keep them; the line is left out because `byTeacherSent` says the same after the photo, and with
   the AI it would argue with the button.
9. **Who does the staff half** of `schedule-logic.ts` (`canLeadHint`), `form.callSeatsForms`, `month-calendar.tsx`
   (shared) and `PhotoSourceSheet` (shared)? Proposal: the calendar and the sheet with this area, the rest staff.
10. **Order of work**: resync of dictionaries + types + domain first, then `ctx.ai` of the consent, then mock members,
    then screens.

---

## 8. Clean-up commits that change behaviour

| Commit | What | The app |
|---|---|---|
| `389f0ec7` | polling of a check went on after leaving the homework | has not (`use-poller.ts` stops by `cancelled`; the app-wide follower is meant) |
| `be2a4beb` | second delete of a photo → 404, not 500 | has not; other three points: server |
| `66ab6fd8` | retries multiply · closed board sends the pointer · view with the old page | one timer only, but the pause grows too fast: **has it in part** · has not · **has it** |
| `465cffcd` | an old retry timer survives a success | **has it** |
| `6c46b557` | second filter drops the first · PDF is loaded to its end after leaving | staff spec · has it in principle: `FileService` has no cancel; nothing to see with the mock, note for the HTTP client |
| `2828030e`, `0272bb36` | an emoji cut in half breaks a file name / a stored text | **has it** in `homework-pdf-name.ts`; the texts — §3.6 |
| `b018f951` | call page crashes without `mediaDevices` · screen stays awake after an early leave | has not (`demo/camera-port.ts` l.28) · has not (`use-keep-screen-awake.ts` waits for the activation) |
| `de016cab` | PDF worker is closed for a broken file | does not apply (no pdf.js in the photo path) |
| `3b03a57d` | lessons take solutions without the AI | **has the old refusal** — §1 |
| `1d5ee1a0` | 30 photos without the AI | has not → §3.2 |
| `1d1d9575` | the AI's picture of the board leaves out who refuses | has not → §3.4 |
| `0cc490ba` | the board is drawn once without the AI | §3.2 |
| `dd82dc01`, `0931381e`, `e378d117` | handed in on time is not overdue; the deadline stays till its end | round 8 had a part → §2.0 |
| `ccf8722b`, `4cc372d9`, `0e1ac96a` | bell row of the teacher's check, its counts, its end | has not → §3.5 |
| `4366c10b`, `f9711227` | seats of a call at an open lesson | has not → §2.4 |
| `8a9d6a25` | eight new hints | pupil: `canSignUpHint`, `frameHint`; the rest staff; `photos.subtitle` not taken |
| `ab2d5089`, `3a23877c`, `5f9cceba` | narrow phone, long names | app has its own layout; one name to check (§3.6) |
| `e7de0658` | a toast's timer puts out the next one | staff spec (the set of a lesson) |
| `aab16be8` | Esc closes «Условие» | does not apply |
| `5bb6527e`, `fe40e2d8`, `a57c1749` | note, lesson title, name and login do not go to the AI | server; the mock sends nothing. The pupil's note is still for the teacher |
| `b5d1b19a`, `2c5549b6` | repeated / odd address parameters | route params are parsed as untrusted already; journal — developer spec |
