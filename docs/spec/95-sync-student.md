# 95 — Sync with the site: student (site changes 2026-12-21 … 2026-12-23)

> CORRECTION (96 R1, R2): the call has a page of its own (`/call/[lessonId]`): nothing unfolds under the header (§2.5.1), and «Доска» · «Видеозвонок» are not two equal halves; the row is `useLessonHeaderActions` (`@/components/lesson-call-button`).
>
> CORRECTION (96 R5): `ActiveLessonDto` also gains `call: LessonCallView | null` (§3.1).
>
> CORRECTION (96 R13): the acceptance, the reopening and the projection of a hand-in are `ctx.submissions` (`rules/lesson-submission.ts`): `acceptLessonItemSubmission({ user, lessonId?, itemId, photos, beforeStore? })` without `locale`, `toStudentDto`.
>
> CORRECTION (96 R19): `parseInlineLine` stays exported and is built on `splitInlineMath` (§2.8 item 2).
>
> CORRECTION (96 R23, R25): `connection.serverFailed` is used (`internalError`, §3.6); `getClientDictionary` returns `clientRu` / `clientEn`.
>
> CORRECTION (96 R27, R43): the board PDFs of the fixtures are `les_open_past` and `les_g_unfinalized` (F7, not `les_d2`); F6 is not needed: number 220 already has a broken formula.

This file adds to `93-sync-student.md` and `94-sync-contract.md`. It covers what changed on the site for the
STUDENT role between **`af41b25` (2026-12-21)** and **`437cbe8` (2026-12-23)**, 192 commits. Every delta is stated
against what the app has **now** (`src/api/client.ts`: 11 members, 125 methods; `FIXTURES_REVISION` 7). A line that
starts with **CORRECTION to `<file>`** replaces a statement there.

The layout follows `docs/design/glass-over-paper.md`. This file rules behaviour, data, texts, limits and error
codes; where the site's layout and the design doc disagree, the design doc wins, and the case is a **[DECISION]**.

Markers:
- **[CODE]** — read from the site code. Paths are relative to the site repo root (read-only); a commit sha follows.
- **[DECISION]** — a choice. Each names who made it: *the owner* (with the date the site's `CLAUDE.md` gives), *the
  site* (a fix the site's `CLAUDE.md` describes without calling it the owner's), or *this spec* (open for review).
- **[MOBILE]** — exists only in the app or the mock.

**Baseline** `af41b25` → `437cbe8`. Read:
- pages `app/(dashboard)/student/**`; routes `app/api/student/**`;
- components `student-homework-photos`, `student-homework-check`, `student-homework-submissions`,
  `student-lesson-view`, `student-single-number-card`, `upcoming-deadlines-card`, `deadline-list`,
  `deadlines-calendar`, `schedule-lesson-list`, `photo-crop-dialog`, `camera-capture-dialog`, `lesson-photo-picker`,
  `latex-answer-preview`, `latex-inline-text`, `click-shield`, `student-notifications-bell`;
- libs `homework-attention`, `lesson-live`, `lesson-submission-accept`, `lesson-item-check`, `lesson-item-reopen`,
  `lesson-finalize`, `lesson-presence`, `ai-personal-limits`, `ai-student-budget`, `solution-check-student-view`,
  `reference-answer-leak`, `reference-answers-data`, `solution-check-parse`, `solution-photo-format`,
  `solution-photo-convert`, `photo-metadata`, `latex-inline`, `latex-line-items`, `retry-until-done`, `repeat-guard`,
  `open-lessons-data`, `check-queue-state`, `client-request`.

**Commits that matter here:** `2284e8a` (homework order) · `73eae8b`, `7c3230e`, `bcccff8` (hand-ins without the AI,
reopening) · `b0c9844`, `c264337`, `cde292d`, `a6b1fb5`, `f8564a6` (solution photos) · `16446ad`, `4731bb8` (personal AI
share, reference answers, photo inscriptions, cancelled sign-up with work) · `a8e943b`, `00ef2f4` (presence, note) ·
`a05dccf`, `5444590`, `7253678`, `d436654`, `df80f35` (formulas) · `7c8f439` (cancelled lesson) · `9f331cb`, `875fb96`
(check queue) · `6d50b4e` (busy PDF) · `c8892a7` (day panel) · `a2f04f3` («⋯», one «Скачать задания») · `02a13fa`
(board PDF in the schedule).

### Decisions that frame this file

| # | Decision | Who, when | Where |
|---|---|---|---|
| D1 | The daily AI limit ran out in the middle of a lesson → the solution is **accepted without a check** and waits for the teacher. The number itself gets no result, not even at the end of the lesson | owner, 22.12.2026 | §2.3, M5–M9 |
| D2 | A new hand-in after «не решил» that the site could not judge itself (no AI, «не распознано», a failed check) takes «не решил» off: the number waits for the teacher again | the site, 22.12.2026 | M7 |
| D3 | A personal daily share of the AI: 30 homework checks and 80 lesson checks per student (at the default limits) | the site (security review), 23.12.2026 | §2.4, M5 |
| D4 | On the home and in «Мои ДЗ» first what is to be handed in next, the overdue ones after it. The teacher's order stays. CANCELLED by 102 · 1.8 (owner 02.01.2027): overdue first | the site, 22.12.2026 | §2.1 |
| D5 | One bad photo does not cancel the others of a homework batch; unsent photos stay on the page with «Повторить». At a lesson it is all or nothing | the site, 22.12.2026 | §2.2 |
| D6 | The board's PDF can be downloaded for 7 days by the students of the lesson: from the past lesson in «Расписание» and from the notification | owner, 18.12.2026 | §2.6, §3.6 |
| D7 | «Сдать решение» from the whiteboard, the same hand-in as a photo | owner, 19.12.2026 | M17 (the board area owns the tool) |
| D8 | «Видеозвонок» stands next to «Доска» in the header of «Занятие»; there is no separate call card | owner, 22.12.2026 | §2.5 (the calls area owns the call) |
| D9 | Rare actions (cancel a sign-up, withdraw a request, step down) are under «⋯», never a button in a row | owner, 22.12.2026 | §2.6 |
| D10 | A model's text reaches the student only after it is compared with the reference answers; a photo with an inscription for the AI never gives an automatic «верно» | the site (security review), 23.12.2026 | M11, M12 |

**Not a student screen.** `d2cfc04` «Занятия **ученика**: прошедшие спрятаны под кнопкой» (owner, 23.12.2026) is the
«Занятия» tab of the student card that **staff** open (`components/teacher-student-lessons.tsx`), and `437cbe8` is the
staff section «Занятия». The student's own «Расписание» never listed past lessons: they are only in the calendar, and
the app already does so (`splitStudentSchedule`). The teacher-students and lessons files own both commits.

---

## 1. Removed

| # | What is gone on the site | Evidence [CODE] | Mobile consequence |
|---|---|---|---|
| R1 | `dict.schedule.card.cancelling`, `.withdrawingRequest`, `.releasing` | `lib/i18n/dictionaries/schedule.ts` @ `a2f04f3` | **Compile break**: `src/screens/student/study/schedule-lesson-sheet.tsx:28–33, 164` (`BUSY`, the dialog's `pendingLabel`). See §2.6 item 2 |
| R2 | `429` of the school's daily lesson budget on a hand-in | `lib/lesson-submission-accept.ts` @ `73eae8b` | `submitLessonItem` no longer deletes the submission and throws; §2.3 |
| R3 | «All stored or none» of a homework photo batch | `app/api/student/homework-submissions/route.ts` @ `b0c9844` | §2.2 |
| R4 | The error chip «ParseError» instead of a broken formula | `components/latex-answer-preview.tsx` @ `a05dccf` | §2.8 |
| R5 | The second «Скачать задания» button over the numbers of a homework | `app/(dashboard)/student/homeworks/[assignmentId]/page.tsx` @ `a2f04f3` | already so: one `download` button in the header |
| R6 | The last «Урок» in student texts: `notifications.lessonJoinDecided.bodyApproved`, `apiStudent.lessonSubmissions.boardSnapshotFailed`, `whiteboard.submit.done` | `d85d94c` | arrives with `sync:i18n` (the app has only the first one today) |

**CORRECTION to `src/api/client.ts` / 93 §3.2:** the doc line of `uploadHomeworkPhotos` «all stored or none» and the
`429` line of `submitLessonItem` «hourly limit OR daily budget» are no longer true (§3.2).

---

## 2. Changed

### 2.1 Homework order: what to hand in next, first **[CODE]** `lib/homework-attention.ts` (`sortHomeworksForStudent`), `components/upcoming-deadlines-card.tsx`, `components/student-homework-submissions.tsx` @ `2284e8a`

> CORRECTION (102 · 1.8), owner 02.01.2027 [MOBILE]: in «дз» all overdue ones that are his to do stand first, the freshest on top, then the order below; «Обзор» shows at most two of them while something else of his is ahead. The ported
> `sortHomeworksForStudent` is unchanged, the new order is in `splitHomeworks`.

The rule: (1) homeworks whose deadline is still ahead, nearest first (a deadline exactly now is still ahead);
(2) homeworks without a deadline; (3) overdue ones, the freshest first. Ties keep the input order. It is applied
**when shown**, with the current minute, to the homeworks that are not done.

Today the app shows the opposite: `selectUpcoming` sorts by deadline ascending, so four old overdue homeworks push the
one due the day after tomorrow off the home; «ДЗ» shows the server's attention order (overdue first, oldest first).

1. **Home** (`study/deadline-model.ts`).
   - `selectUpcoming(items, now, limit)` = `sortHomeworksForStudent(items not DONE, now).slice(0, limit)`; `now` is a
     new, required argument. `UPCOMING_LIMIT` stays 4.
   - When more than `limit` homeworks are not done, the site adds under the list «Просрочено: N» (red) and the button
     «Все ДЗ». **[DECISION — this spec]** In the app this is one last row of the same card: title
     `dict.student.upcoming.all`, on the right `format(dict.student.upcoming.overdueCount, {n})` in `redText`, only
     when `n > 0`; a press opens `student.homeworks`. `n` counts **all** overdue homeworks that are not done, not only
     the hidden ones. Nothing is added when every homework fits.
   - `dict.student.upcoming.overdueTitle` («Просроченные ДЗ») is not used: the app's card has no title, and an overdue
     row already says so in red.
2. **«ДЗ»** (`StudentHomeworksScreen.tsx`, `work/logic.ts` `splitHomeworks`).
   - `active` is sorted with `sortHomeworksForStudent(active, nowMs)`; `archived` keeps the server order.
   - `nowMs` is the server-corrected minute of `useServerNow`, so a homework moves down when its deadline passes while
     the list is open. The tablet's left panel uses the same order, and with it the homework selected by default.
   - `listHomeworks` still returns the attention order: `attentionRank` and the server sort are shared with staff.
3. The deadline half of «Расписание» (`pickNextDeadline`) is **already so**: the nearest deadline ahead, else the
   freshest missed one.

### 2.2 Solution photos **[CODE]** `app/api/student/homework-submissions/route.ts`, `components/student-homework-photos.tsx`, `lib/solution-photo-format.ts` @ `b0c9844`, `c264337`, `cde292d`, `a6b1fb5`, `f8564a6`

1. **Partial acceptance (homework).** A file that does not fit is skipped and named; the others are attached. The
   response carries `rejected: string[]` — ready sentences with the file names (§3.1). Only when **every** file is
   refused the call fails with `400` and the joined sentences.
   - Screen: the accepted photos appear; a `Notice` (tone `warning`, dismissible) shows `rejected.join(" ")`.
2. **All or nothing (lesson).** A bad file refuses the whole hand-in, but the error now names the file. The check
   starts at once, and without the missing page the solution would be incomplete.
3. **Unsent photos stay.** Today `HomeworkPhotosBlock` clears `pending` in `onSettled`, so a shot taken with the camera
   is lost after a broken connection. New rule: a photo being sent is either attached (it leaves the pending list) or
   becomes `failed`.
   - Failed photos stay in the grid with a red edge and their own ✕ (`dict.student.photos.removeFailedAria`), which
     removes them at once, without the confirm dialog.
   - One `Notice` (tone `error`): title `plural(locale, n, dict.student.photos.notSentForms)`, text = the reason,
     action `dict.student.photos.retryUpload` «Повторить». **[DECISION — this spec]** The site draws a button and a
     line under the grid next to a separate error box; the app has one notice. It cannot be dismissed while failed
     photos exist, otherwise the only «Повторить» would go with it. The action is off while an upload runs or
     `limit.waiting`.
   - Files that can never be sent (`rejected` of a part that did go through, `unreadable` of the picker) are named in the
     same notice: they will not be in the repeated batch.
   - Failed photos take places: `free = max − photos − pending` (sending and failed).
   - After **any** failed upload the detail is re-read in the background: only the answer may have been lost, and the
     photos may already be attached.
   - ~~The list lives while the screen is mounted, as on the site. Leaving the homework drops unsent photos.~~
     **CORRECTION (round 5 of the test people, 26.12.2026):** that was a decision of this spec, not of the owner. A shot is written down on the
     phone the moment it is taken, before the crop window, and stays until the server has it or the student takes it off: a look at «обзор» or
     a closed app loses nothing (`src/services/unsent-photos`, `useUnsentPhotos` of `@/providers`). It goes up once by itself right after it is taken;
     without an answer it waits («{n} фото не загружено») for his next press — «Загрузить» or the big button. Nothing is sent again because the
     connection is back (96 R38). `failed` is a refusal of the server alone.
4. **Parts of up to 15 MB.** Several photos heavier than 15 MB together are sent as several requests, one after
   another, in order (`splitBySize`). Today both the picker (`preparePhotos` → `photosTooLarge`) and the block refuse
   them. A single photo over 15 MB still gets `dict.student.lessonView.photosTooLarge` and becomes `failed`.
   - `src/services/photos/photo-picker.ts` drops its own batch check. Both callers check for themselves: the homework
     block by parts, the lesson in `use-live-lesson.ts` (exists; one hand-in is one request).
5. **One unreadable photo does not cancel the pick.** Today one asset that `ImageManipulator` cannot decode (an iCloud
   photo that did not download) turns the whole pick into `failed`. `PickResult.picked` gains `unreadable?: string[]`
   (file names); the others go on. Text: `format(dict.student.solutionFiles.fileUnreadable, {names})`. When nothing is
   left, the result is `invalid` with that text. The site's own preparation already worked this way
   (`lib/solution-photo-prepare.ts`).
6. **Lesson: shots survive a failed hand-in.** On the site the staged photos stay under the number until a hand-in
   succeeds. The app throws the draft away when «Отправить» is pressed (`lesson-live.tsx` `send`), so after a failure
   the student has to shoot again. **[DECISION — this spec]** `use-live-lesson.ts` keeps the files of a failed hand-in
   per item. The card's error notice gets the action `dict.student.photos.retryUpload`, which sends the same files
   again. No action for refusals that a repeat cannot fix (`lessonNotActive`, `alreadyAccepted`, `itemNotFound`,
   `extraPartLocked`, `checkDisabled`, `uploadUnsupportedType`, `uploadRejected`). «Сдать фото» starts a new draft and
   drops the kept files; so do a success and leaving the lesson. While «Повторить» is offered the notice has no ✕: it
   would throw away the only copy of the shots. When only the answer was lost, the number shows a newer hand-in at the
   next read of the lesson, and the notice goes by itself. A refusal with a wait (`rateLimited`, `queueFull`) says
   «Повторить можно через …» under the button it locks, on the card of every number — not above the whole tab.
   **CORRECTION (round 5, 26.12.2026):** the shots of a number are kept on the phone as those of a homework are (item 3), through leaving the
   lesson and a restart. They go when the lesson has taken them, or when the lesson or the number is closed; they are not sent by themselves.
7. **Format by content.** The server recognises PNG, JPEG, WEBP, GIF, TIFF, HEIC, AVIF and PDF by the first 64 bytes
   (`extensionByContent`, `withRealFormat`): «Скриншот.jpg» that is a PNG is accepted. Bytes that are none of these
   are refused with `convertFailed` and the name. The app is **already safe** on its side (every picked photo is
   re-encoded to JPEG and named `.jpg`), so only the mock's server rule changes (M4).
8. **No place, no phone model.** The site cuts EXIF out of stored JPEG / PNG (`lib/photo-metadata.ts`). **Already so**
   in the app: the picker asks for `exif: false`, and `expo-image-manipulator` writes a new JPEG from the decoded picture
   (`UIImage.jpegData`, `Bitmap.compress`), without the original's metadata.
   «Без обрезки» returns that re-encoded copy, not the original. Nothing to port; §6 pins it.
9. **A double tap in the crop window.** The second tap of a double tap on «Без обрезки» landed on the page below, or
   decided the next photo of the queue (`components/click-shield.tsx`, 350 ms, @ `bbec2b2`). **[MOBILE]** In
   `PhotoCropSheet` the three deciding controls («Готово», «Без обрезки», ✕) ignore presses for `CLICK_SHIELD_MS = 350`
   after a new `photoKey` is shown, and after the last photo the window keeps swallowing touches until 350 ms have
   passed or its exit animation has ended, whichever is later.

### 2.3 A hand-in at the lesson without the AI **[DECISION — owner, 22.12.2026]** **[CODE]** `lib/lesson-submission-accept.ts`, `lib/lesson-live.ts`, `app/api/student/lesson-submissions/route.ts` @ `73eae8b`, `7c3230e`

- When the student's or the school's daily AI limit is over, the photos are stored and the submission is **DONE** at
  once: verdict UNCERTAIN, the mark `CHECK_SKIPPED = "check-skipped:aiBudget"` in `error`, no job. The student reads
  `dict.student.notCheckedComment` «Решение отправлено. Автопроверки на сегодня закончились, поэтому его посмотрит
  учитель.»
- Such a number is **passed** (`isLessonItemPassed`): it does not hold the extra part, because the student did all
  that depended on them. It is not **closed**: it is not counted in «Закрыто 1 из 3» and may be handed in again.
- «Ещё N номеров — и…» of the locked extra part counts the numbers that are not passed.
- «Не решил» put by the teacher on such a number does not lock the extra part again: it would slam shut in the middle
  of a solution. The number stays passed.

App:
1. `LessonItemDto.passed` and `LessonSubmissionDto.checkSkipped` (§3.1). `passed` is computed by the server from the
   latest **DONE** submission, as the submit route does. On the client the latest submission may be a newer one that
   is still being checked, and the extra part would close for those seconds.
2. `work/logic.ts` `lessonParts`: `extraUnlocked = main.every((item) => item.passed)`, `remainingMain` = main items not
   passed, `closedMain` unchanged. `applyLessonState` merges `passed`; `sameSubmission` compares `checkSkipped`.
3. The card (`lesson-item-card.tsx`) needs no new layout: caption `lessonView.verdicts.UNCERTAIN` «Проверит учитель»,
   the remark is the comment from the server, the button «Пересдать». The tile stays without a mark.
4. The answer of `submitLessonItem` may already be DONE. `applySubmission` writes it, and the hook then reads
   `getLiveLessonState` once: `canSubmit`, `passed` and the lock of the extra part come from the server. The outcome is
   announced at once («Проверит учитель. Решение отправлено…»), because the item was never seen «checking».
5. **[DECISION — this spec]** `pickLessonItemId` prefers a number that is really waiting for the student
   (`openLessonWork`), then one that can be submitted, then one that is not closed. Otherwise a reopened tab lands on
   the first number that was handed in without a check, although the student has nothing to do there. This is the choice
   of an opening tab only: from then on the card stays — through «Проверяется…», the outcome, a mark of the teacher —
   until the student taps another number. The one thing that turns the tab to another number by itself is a hand-in made
   while it was not in front («Сдать» on the whiteboard): he comes back to the check of that number.

### 2.4 The homework check: a personal daily limit, a longer queue **[CODE]** `app/api/student/homework-checks/route.ts`, `lib/ai-personal-limits.ts` @ `16446ad`; `lib/solution-check-queue.ts` @ `875fb96`; `lib/check-queue-state.ts` @ `9f331cb`

- New refusal `429 dailyLimit` «На сегодня твои автопроверки закончились. Фото сохранены — учитель их видит…»
  (`apiStudent.homeworkChecks.dailyLimit`). The photos stay attached. It has **no** wait: the button is not locked, the
  text is shown in the existing start-error notice.
- The order: the personal share, then the school's budget (`429 rateLimited`, as today). When the second refuses, the
  first is given back.
- At most **200** checks wait (was 60) before `503 queueFull`.
- A check nobody works on is dropped after **2 minutes** (was 15 and 45): the student does not wait a whole lesson to
  hand a number in again.
- A check started before a server restart goes back into the queue by itself, once. Server only; the mock's jobs
  already survive a restart of the app.

### 2.5 «Занятие» tab

1. **Header** **[DECISION — owner, 22.12.2026]**. While a lesson is active and calls are on, `ShellAppBar aside` holds
   «Доска» and the call button side by side; on a phone they share the row equally (`flex: 1`). The call itself unfolds
   under the header and takes no place until it is opened. The button, its states and texts, the slot and its place
   under the header belong to the **calls** file; this area only renders them and passes `active.lessonId` and
   `active.title`. «Доска» keeps the rule of 94 R8.
2. **«Я в классе» is repeated until it arrives** **[CODE]** `lib/retry-until-done.ts`, `components/student-lesson-view.tsx` @ `00ef2f4`.
   - Attendance and the teacher's hours depend on this call. `use-live-lesson.ts` repeats it today only when the tab is
     entered again.
   - New: after no answer, `429` or `5xx` it is repeated after 3, 10, 30, then every 60 seconds, and at once when the
     connection returns (`useIsOnline`). Any other refusal ends it (`409 lessonNotActive` and `404 lessonNotFound` also
     re-read the lesson, as today). With `retryAfterSeconds` the pause is not shorter than it.
   - Runs while the tab is in front (`live`); the next entry starts it again if it has not arrived.
   - **[DECISION — this spec]** A second sanctioned exception to «never auto-retry a mutation» (the first is 94 R6):
     `joinLesson` is idempotent and invisible to the student. The rule in `CLAUDE.md` gets this line.
3. **Presence comes from the board and the call too** (M13). For the student nothing changes on the screen.
4. **A lesson finished or deleted while a photo was on its way.** The hand-in is refused with `409 lessonNotActive`
   and nothing is stored; the tab re-reads itself. Already handled by the code list in `use-live-lesson.ts`.
5. **Texts of the AI with formulas** are drawn (§2.8 item 3).

### 2.6 «Расписание» **[CODE]** `components/schedule-lesson-list.tsx`, `components/deadlines-calendar.tsx`, `lib/open-lessons-data.ts` @ `a2f04f3`, `02a13fa`, `df80f35`, `c8892a7`, `16446ad`

1. **PDF of the board.** A finished lesson of the student's own shows «PDF доски» while `boardPdfUntil` is not null.
   - The past lesson is opened from the calendar's day panel; its sheet has no action today.
   - App: an `outline` button in the sheet's footer, icon `fileDown`, label `dict.whiteboard.pdf`; the date
     (`dict.whiteboard.pdfUntil`) goes into its `accessibilityLabel`. A press closes the sheet and opens `board.pdf
     {lessonId}`. The screen, the method and the error codes are the **whiteboard** file's (95-sync-whiteboard A2).
2. **«⋯» for rare actions** **[DECISION — owner, 22.12.2026]**: on the site «Отменить запись» and «Отозвать просьбу»
   moved from the row into «⋯». **[DECISION — this spec]** In the app a row has no buttons at all; the lesson sheet is
   what «⋯» is on the site. So nothing moves into a second menu: the sheet keeps the main action as the primary button
   and cancel / withdraw below it as the quiet `outline` button. No red button. `dict.common.moreActionsFor` is not
   used here.
   - The removed «Отменяем…» / «Отзываем…» have no replacement: the button and the dialog show a spinner over
     `t.cancel` / `t.withdrawRequest`. `BUSY` keeps `signUp` and `requestJoin` only.
3. **Cancelling a sign-up with work in it is refused**: `409 cancelHasWork` «На этом занятии уже есть твои решения —
   отменить запись нельзя.» The lesson opens 5 minutes before its start, and cancelling wiped the verdict and the
   photos. The dialog shows the text (its error slot exists).
4. CORRECTION (test people, round 4): «Осталось мест: N» is not shown at all, `fewSeatsLeft` is gone — the seats are always «3/10», how many of how
   many are taken. **«Осталось мест: N» is not shown for a finished lesson.** `fewSeatsLeft` gains `status` in its input and returns
   null for `FINISHED`; the row falls back to «Занято N из M».
5. **A tap on a day brings its panel into view.** On a phone the panel is under the grid, and the tap looked as if
   nothing had happened. After a day is chosen by a tap (or by «Ближайшее — …»), the page scrolls by the smallest
   distance that shows the panel above the dock; nothing moves when it is already visible, and nothing animates with
   «Уменьшить движение». Only when the panel is below the grid — never on a tablet, where the panel scrolls itself.
   **[DECISION — this spec]** Implemented once for the shared `MonthCalendar` (`onDayPanelLayout` plus the screen's
   `scrollRef`), so the staff schedule gets it too.
6. **Rows of the staff schedule** (counts by day, portions, `platform`) are not the student's: `getSchedule` for a
   student keeps its window (45 days back, 150 past, 300 upcoming).

### 2.7 The note on a number **[CODE]** `components/student-single-number-card.tsx` @ `00ef2f4`

- The site now saves the note when the page is hidden or closed, and repeats after 10 seconds without a connection.
- The app already keeps the draft in the persisted queue, sends it on blur and when the screen goes away, and says
  when it waits. One gap: the 650 ms typing pause is lost when the app goes to the background right after typing.
- New: `use-note-editor.ts` listens to `AppState` and calls `flush()` when the state leaves `active`. CORRECTION (102 · 5.7): a question is finished, and sent, by `background` alone; at iOS `inactive` it is only kept on the phone.
- `dict.student.numberCard.noteOffline` is **not** used: it asks not to close the page, which is not true for the app
  (`m.student.note.*` stays).

### 2.8 Formulas **[CODE]** `components/latex-answer-preview.tsx`, `lib/latex-line-items.ts`, `lib/latex-inline.ts`, `components/latex-inline-text.tsx` @ `a05dccf`, `df80f35`, `5444590`, `7253678`, `d436654`

The student sees these; the code is the shared `src/components/math/**`.

1. **A formula with a typo is shown as its source text**, in a neutral monospaced chip (site background
   `--shbz-tab-hover` → `soft2`, normal text colour, wraps), inline or as a block. Today the app prints «ParseError» in
   red. The source has no dollar signs. For an item of a labelled display formula the source is the item without
   `\displaystyle`.
   - `renderTex(tex, displayMode, source = tex)` returns the chip; `errorName` / `errorMessage` go away.
     `.mc-error` takes the neutral colours; the board's own `.mc-board .mc-error` is the whiteboard file's matter.
2. **A punctuation mark does not leave its formula.** `splitInlineMath` attaches `. , ; : ! ? )` right after `$…$` to
   the formula, `withMark` puts it inside as `\hbox{\footnotesize\textsf{,}}`. `MathInline` becomes `{type: 'math';
   tex: string; mark: string}`; `parseInlineLine` is replaced by `splitInlineMath`. If the formula with the mark cannot
   be read, it is rendered without the mark and the mark follows as text.
3. **Texts of the AI are drawn, not shown as code.** «Распознано: $\frac{3}{4}$» and comments may contain `$…$`,
   `$$…$$`, `\(…\)`, `\[…\]`. A lone `$` («цена 5$ и 10$ за штуку») stays text.
   - New shared component `MathInlineText` (`src/components/math/`): `{ value: string; variant?: TextVariant; color?:
     ColorToken; accessibilityLabel?: string; testID?: string }`. No formula → native `Text` (the fast path, the usual
     case). Otherwise one KaTeX document in one `MathView` slot, built from `splitInlineLatex`, as `BoardMathText` does.
   - Used in `check-result-row.tsx` (answer, comment) and `lesson-item-card.tsx` (remark); staff screens use it too.
   - `shortenRecognizedAnswer` moves from `work/logic.ts` to the ported `src/domain/latex-inline.ts`: it never cuts a
     formula in half, and a `;` inside a formula does not split the answer. The tap that unfolds a long answer stays.

### 2.9 The homework PDF **[CODE]** `app/(dashboard)/student/homeworks/[assignmentId]/pdf/route.ts`, `lib/pdf-busy-response.ts` @ `6d50b4e`

- New refusal `503 pdfBusy` (`retryAfterSeconds: 60`) «Сервер занят: сейчас собирается слишком много PDF…». The screen
  shows the text in its existing error notice. The HTML version is **not** tried: it is for `pdfRendererUnavailable`.
- **CORRECTION to `src/api/types/limits.ts`:** the student's limit of `homework-pdf` is **20** a minute, staff have 30
  (true on the site at `af41b25` too). The app has 30 for both.

### 2.10 Notifications the student receives (the shell area renders them)

| Type | Delta | When | Target |
|---|---|---|---|
| `lesson-cancelled` | `variant?: "assigned"` → body `notifications.lessonCancelled.bodyAssigned` «Оно было назначено на {date}.», without the call to pick another lesson | an **individual** lesson was deleted before its start. Until now only sign-ups of an open lesson were told (`7c8f439`) | `student.deadlines` |
| `whiteboard-pdf` ★ | params `LessonTitleParams & { startsAt?; until: IsoDateTime }` | the board closed and its PDF was saved (`02a13fa`) | `board.pdf {lessonId}` (whiteboard file) |
| `lesson-join-decided` | text only: «Задания — на вкладке «Занятие».» | — | — |

A lesson that has started is not rescheduled any more (`canRescheduleLesson`, planner), so a student no longer gets
`variant: "moved"` for a lesson that is on.

### 2.11 «Пусто, потому что…» is never a hint **[DECISION — the site, 22.12.2026]** (`1631768`)

Texts that say why a section is empty stay visible with hints off. Checked in the student area: «ДЗ», «Теория»,
«Расписание», «Занятие», «Мой прогресс» already show their empty line outside `<Hint>`. Already so.

### 2.12 The network text

`m.common.errors.network` («Проверьте подключение и попробуйте снова») addresses a student with «вы».
**[DECISION — this spec, shared]** The client-side `network` error takes the site's neutral
`dict.connection.offlineAny` «Нет связи с сервером — нужно проверить интернет и повторить.» in both languages.
`lessonView.networkError` (hand-in) and `schedule.card.networkError` stay where they are used today.

### 2.13 What a deletion does to a student

| What was deleted | What the student sees | App |
|---|---|---|
| Their own sign-up, with a result or a hand-in in it | refused, `cancelHasWork` | §2.6 item 3 |
| A lesson before its start | it leaves «Расписание»; the bell says so — now for an individual lesson too | §2.10, M19 |
| A lesson that is on, or the nearest one | «Занятие» goes back to waiting by itself (`lesson-activity` to every participant), the board and the call close with a reason; no notification once it has started | M20; the reasons are the whiteboard and calls files' |
| A homework | the card leaves for the list with `homeworks.gone` | already so (93 §2.5) |
| Photos past their storage term | the batch disappears from «Уже отправлены на проверку» | already so; the question before a manual cleaning is the developer area's |
| Read notifications older than 60 days | they are gone from the bell (it shows 20) | shell area |

---

## 3. Added

### 3.1 Types

```ts
// src/api/types/student-homework-lesson.ts
export type UploadHomeworkPhotosResult = {
  /** The photos this call attached (not those recognised as already attached by an earlier call). */
  photos: AttachedPhoto[];
  photosCount: number;
  /** Files of the request that were not attached: ready sentences with the file names; [] when all fitted. */
  rejected: string[];
};

export type LessonSubmissionDto = {
  /* …existing… */
  /** Accepted without an AI check: a daily limit was over (site `isCheckSkipped`). DONE, verdict UNCERTAIN. */
  checkSkipped: boolean;
};

export type LessonItemDto = {
  /* …existing… */
  /**
   * Required, server-computed (site `isLessonItemPassed`): closed, or its latest DONE submission was accepted without
   * an AI check. The extra part opens when every main item is passed.
   */
  passed: boolean;
};

export type LessonItemStateDto = Pick<LessonItemDto, "id" | "result" | "submission" | "closed" | "canSubmit" | "passed">;

/** `submission.status` is "PENDING", or "DONE" with `checkSkipped: true`. */
export type SubmitLessonItemResult = { submission: LessonSubmissionDto };

// src/api/types/student-study.ts
export type ScheduleLessonDto = {
  /* …existing… */
  /**
   * Until when the board's PDF of a FINISHED lesson is kept; null = no PDF, or the viewer may not download it.
   * STUDENT: own lessons only. (Staff: defined by the lessons / whiteboard files.)
   */
  boardPdfUntil: IsoDateTime | null;
};

// src/api/types/shared.ts
"lesson-cancelled": LessonTitleParams & { startsAt: IsoDateTime; variant?: "assigned" };
"whiteboard-pdf": LessonTitleParams & { startsAt?: IsoDateTime; until: IsoDateTime }; // + NOTIFICATION_TYPES

// src/services/photos/pick-result.ts
| { status: "picked"; files: T[]; dropped?: number; unreadable?: string[] }

// src/components/files/photo-grid.tsx
export type PhotoGridItem = { /* …existing… */ failed?: boolean };
```

The stored row does not change: the mark of an unchecked submission is `LessonItemSubmission.error ===
CHECK_SKIPPED` with `status: "DONE"`. `error` never leaves the member; the client sees `checkSkipped`.

### 3.2 ApiClient deltas (relative to `src/api/client.ts` today)

No method is added or removed by this area.

```ts
// studentStudy
✎ getSchedule(opts?: Abortable): Promise<ScheduleResponse>;                       // rows + boardPdfUntil
✎ cancelLessonSignup(lessonId: string): Promise<void>;                            // + 409 cancelHasWork

// studentWork
✎ uploadHomeworkPhotos(assignmentId: string, files: PhotoUpload[], opts?: UploadCallOptions): Promise<UploadHomeworkPhotosResult>;
   // + result.rejected; a bad file no longer refuses the others; + 503 serverBusy · 429 uploadsInProgress
✎ startHomeworkCheck(assignmentId: string): Promise<StartHomeworkCheckResult>;    // + 429 dailyLimit
✎ getHomework(assignmentId: string, opts?: Abortable): Promise<GetHomeworkResponse>;                  // check texts, M12
✎ getLatestHomeworkCheck(assignmentId: string, opts?: Abortable): Promise<LatestHomeworkCheckResponse>; // check texts, M12
✎ getLiveLesson(opts?: Abortable): Promise<GetLessonResponse>;                    // items + passed, submission + checkSkipped; CORRECTION (102 · 4.14): opts also { lessonId? }
✎ getLiveLessonState(lessonId: string, opts?: Abortable): Promise<LessonStateResponse>;                // same
✎ joinLesson(lessonId: string): Promise<JoinLessonResult>;                        // same shape; repeated by the screen (§2.5)
✎ submitLessonItem(lessonId: string, itemId: string, files: PhotoUpload[], opts?: UploadCallOptions): Promise<SubmitLessonItemResult>;
   // a daily limit no longer refuses: DONE + checkSkipped; 429 rateLimited = the hourly limit only; + 503 serverBusy
✎ downloadHomeworkPdf(assignmentId: string, opts?: { format?: "pdf" | "html" }): Promise<DownloadedFile>; // + 503 pdfBusy
```

`listHomeworks` has no change of shape or order; its doc line gains «the student screens re-sort the active ones with
`sortHomeworksForStudent`».

### 3.3 Error codes

| Code | HTTP | `retryAfterSeconds` | Methods | Dictionary leaf |
|---|---|---|---|---|
| ★ `dailyLimit` | 429 | — | `startHomeworkCheck` | `apiStudent.homeworkChecks.dailyLimit` |
| ★ `cancelHasWork` | 409 | — | `cancelLessonSignup` | `apiStudent.lessonSignup.cancelHasWork` |
| ★ `serverBusy` | 503 | 60 | `uploadHomeworkPhotos`, `submitLessonItem` | `apiStudent.upload.serverBusy` |
| ★ `uploadsInProgress` | 429 | 15 | `uploadHomeworkPhotos` | `apiStudent.upload.uploadsInProgress` |
| ★ `pdfBusy` | 503 | 60 | `downloadHomeworkPdf` (also the staff PDFs) | `apiCommon.pdfBusy` |
| ✎ `uploadRejected` | 400 | — | both photo methods | content that is no known format → `apiStudent.upload.convertFailed` (`params.name`) |
| ✎ `rateLimited` | 429 | yes | `submitLessonItem` | the hourly limit only |

- The names are **[MOBILE]**: the site answers with a text and a status only.
- `serverBusy` and `uploadsInProgress` lock the control through the existing `useRetryWait`; after them the failed
  photos stay with «Повторить». A `503 serverBusy` may come although some photos of the batch were attached: hence the
  background re-read of §2.2 item 3.
- When all files of a homework batch are refused: the code of the first refusal, `message` = the sentences joined by a
  space, `params.name` only for a single file.
- `dict.apiCommon.documentRefusal` (a page instead of a file) is for browser tabs. Not used.

### 3.4 Mock rules

M-numbers are used by the other sections. Files: `src/mock/members/student-homework-lesson.ts` («SHL»),
`student-study.ts` («SS»), `src/mock/rules/*`.

| # | Rule | Where |
|---|---|---|
| M1 | **Upload, in the site's order.** Hourly bucket → `uploadInvalid` → more files than `maxPhotosPerAssignment` → `photoLimit`, before any file is read → sum > 15 MB → `413 uploadTooLarge` → each file by M4; refusals go into `rejected` → none left → `400` → `404 homeworkNotFound` → M2 → attached + new > max → `photoLimit` → frame and content checks per file, refusals again into `rejected` → store the rest in one transaction → event | SHL `uploadHomeworkPhotos` |
| M2 | **A repeated photo is not doubled.** For 10 minutes the server remembers «homework + SHA-256 of the sent bytes → stored file». A file remembered and still attached is skipped silently; everything skipped → success with `photos: []`. A deleted photo may be sent again. Port `createRecentMemory` with the mock clock; **[MOBILE]** the key uses any hash of the bytes, and a file whose bytes cannot be read is not deduplicated. The client drops the part's pending tiles, and re-reads the detail when `photos.length + rejected.length < files sent` | SHL |
| M3 | **Lesson photos: all or nothing**, the first refusal names the file | SHL `validatePhotos(files, lessonMax)` |
| M4 | **Format by content.** `realFormatOf(name, mimeType, first 64 bytes)` before `classifySolutionFile`. Unknown content → `convertFailed`. A photo whose bytes cannot be read is judged by its name, as today | SHL `validatePhotos` |
| M5 | **Personal daily share.** Two fixed 24-hour buckets per student, `api:homework-checks:student-day` and `api:lesson-checks:student-day`, limits from `studentHomeworkDailyLimit(settings)` / `studentLessonDailyLimit(settings)` (30 and 80 at the defaults). Taken after the row is created and before the school's budget; a refusal takes no slot; given back when the school's budget refuses, when the check fails before the model, and when a PENDING one is dropped as lost. They appear in the «Limits» list of the demo screen and can be exhausted there | `rules/rate-limit.ts` (`takeStudentAiSlot(kind, studentId): "ok" \| "limit"`, `releaseStudentAiSlot`), SHL |
| M6 | **Hand-in with no AI left.** Personal limit, or the school's lesson budget, is over → the submission becomes `{status: "DONE", activeSlot: null, verdict: "UNCERTAIN", error: CHECK_SKIPPED, checkedAt: now}`, no jobs, then M7 with `unchecked: true`, one `lesson-activity`. For the school's budget the journal keeps its `ai.refused` row; the personal limit writes none | SHL `submitLessonItem` |
| M7 | **Reopening** (`reopenResubmittedItem({itemId, submittedAt, unchecked?})`): the item's result `NOT_SOLVED` → null, when the leader has not marked it after this hand-in (a `lesson_teacher` progress event of the item with `createdAt > submittedAt`), and — unless `unchecked` — while the lesson is not finished. The colour in the progress does not change. Called by: M6; a finished check with verdict UNCERTAIN; **every** way a submission becomes FAILED (before the model, no verdict, model failure, lost check, the developer's «Разморозить», `members/developer.ts` `unfreezeChecks`) | new `rules/lesson-submission.ts` |
| M8 | **A finished check.** `hadIncorrectBefore` = an earlier INCORRECT submission, or — when the item has no result now — the last mark of the item was `NOT_SOLVED` (`lastLessonMark`). `markedMeanwhile` = the item has a result and the leader set it later than `submittedAt + 10 s` → the verdict is stored, the result and the progress are not touched. A mark that was taken off again does not count | SHL `finishSubmission` |
| M9 | **End of a lesson.** `needsTeacher` = the latest submission is `needsTeacherVerdict` (without an AI check, or UNCERTAIN with `injectionSuspected`) → no result. **CORRECTION to `rules/lesson-finalize.ts`:** `Lesson.status = "FINISHED"` is stored only when no item without a result has a running check; today the mock stores it at once, and an item whose check then ends UNCERTAIN stays without a result for good. The next lazy call (48-hour window) closes the rest | `rules/lesson-finalize.ts` |
| M10 | **Lost checks**: `LOST_CHECK_AFTER_MS = 2 min` for PENDING and CHECKING, homework and lesson, only when no job is left | SHL sweeps |
| M11 | **An inscription for the AI.** After the confidence rule: any `injectionSuspected` among the results of one check turns every CORRECT of that check into UNCERTAIN (`holdVerdictsOnInjection`). INCORRECT stays | SHL `settleResult` (over the whole list) |
| M12 | **What the student reads** (`toStudentFacingResults(results, locale, references)`): one inscription hides answer and comment of **every** number of the check, the verdicts stay; UNCERTAIN → `uncertainComment`, or `notCheckedComment` for an unchecked submission; a comment that gives a reference answer away → `hiddenComment` (INCORRECT) or null, and no recognised answer; a recognised answer equal to the reference → null. `references` = all numbers of the homework in order, with `answerLatex` and `solved` = GREEN / YELLOW; at a lesson — the one number, `solved` = SOLVED / PARTIAL. **CORRECTION:** `checkDto` and `submissionDto` pass neither `injectionSuspected` nor references today, although the domain helper takes the first | SHL |
| M13 | **Presence.** `markLessonPresence(studentId, lessonId): "ok" \| "not_found" \| "not_active"`: `joinedAt` when null, UNKNOWN → PRESENT, one `lesson-activity` on the first mark; a teacher's mark is never overwritten. It does **not** move `LessonParticipant.updatedAt` — that is the time of the AI selection request (`planner.ts:287`); today `stampPresence` moves it. Called by `joinLesson`, a hand-in, and — silently, at most once in 5 minutes per student and lesson — by the board member (opening, writing) and the call member (joining) | `ctx.lessons.markPresence(studentId, lessonId)` and the silent `ctx.lessons.notePresence(userId, lessonId)` in `rules/lesson-finalize.ts` |
| M14 | **Cancelling a sign-up**: after `cancelClosed`, any item of the student's set with a result or a submission → `409 cancelHasWork`; nothing is deleted. After a successful cancel the board re-checks its people (`ctx.board.recheck`, whiteboard file) | SS |
| M15 | `homework-pdf`: 20 a minute for a student (`"homework-pdf#student"`, as `api:homework-plan#issue-delete`). `pdfBusy`, `serverBusy`, `uploadsInProgress` need parallel requests: the in-process mock never produces them by itself; they are types for the server and for `forceNextError`-style tests | `types/limits.ts` |
| M16 | `AI_QUEUES.checkQueueMax` 60 → 200 | `types/limits.ts` |
| M17 | **One acceptance for photo and board.** The rights, «lesson is open», closed / locked, storage, M5–M7 and the jobs move from the member into `rules/lesson-submission.ts`: `acceptLessonItemSubmission({user, lessonId?, itemId, photos, locale}): { submission: LessonItemSubmission; number: string; checked: boolean }` (`checked: false` = M6). The board member's «Сдать» calls it with its snapshot | shared with the board area (95-sync-whiteboard A1.5–A1.6) |
| M18 | `boardPdfUntil` on `scheduleRow`: FINISHED, the student is enrolled, a stored board PDF is not expired | SS (the store row is the board area's) |
| M19 | `planner.deleteLesson` before the scheduled start notifies the participants of an individual lesson too, with `variant: "assigned"` | planner member, `rules/notifications.ts` `lessonCancelled` |
| M20 | **CORRECTION:** `planner.deleteLesson` emits only `schedule-changed` today, and an open «Занятие» tab of a student stays on the deleted lesson. As the site's `announceScheduleChange({studentIds})`, it also emits `lesson-activity` for the leaders and for every participant (`studentId`) | planner member |

Realtime needs no new event: M6 and M7 end in `lesson-activity` with the student's id, which already re-reads the
live lesson, its state and the schedule.

### 3.5 Pure helpers to port into `src/domain` (1:1, with the site tests)

| Site file | Mobile file | Exports |
|---|---|---|
| `lib/homework-attention.ts` | `src/domain/homework-attention.ts` (+) | `sortHomeworksForStudent<T extends { deadlineAt: DateLike \| null }>(homeworks: readonly T[], now?: number): T[]` |
| `lib/lesson-live.ts` | `src/domain/lesson-live.ts` (✎) | `LiveItemState.checkSkipped?: boolean`; `isLessonItemPassed(item): boolean`; `isExtraPartUnlocked` by `isLessonItemPassed`; `openLessonWork<T extends LiveItemState & { submissionStatus: string \| null }>(items: readonly T[]): T[]`; `decideAutoLessonResult(input: { …; markedMeanwhile?: boolean })`; `lastLessonMark(eventsNewestFirst: readonly { source: string; context: unknown }[]): string \| null`; `CHECK_SKIPPED`; `UNMARKED_SUBMISSION_MS`; `isCheckSkipped(submission: { status: string; error: string \| null }): boolean`; `needsTeacherVerdict(submission: { status: string; error: string \| null; verdict: string \| null; injectionSuspected: boolean }): boolean`; `decideEndOfLessonResult(input: { …; needsTeacher?: boolean })` |
| `lib/ai-personal-limits.ts` | `src/domain/ai-personal-limits.ts` (new) | `studentHomeworkDailyLimit(settings: Pick<SiteSettings, "aiDailyLimit" \| "aiPerStudentHourlyLimit">): number`; `studentLessonDailyLimit(settings: Pick<SiteSettings, "lessonCheckDailyLimit" \| "lessonCheckPerStudentHourlyLimit">): number`; `teacherPlanDailyLimit(dailyLimit: number): number` |
| `lib/reference-answer-leak.ts` | `src/domain/reference-answer-leak.ts` (new) | `type ReferenceAnswer = { number: string; answerLatex: string \| null; solved?: boolean }`; `createAnswerLeakGuard(references: ReferenceAnswer[]): (text: string \| null, ownNumber: string, field: "comment" \| "recognizedAnswer") => boolean`. Its regexes (`\p{L}`, look-behind) compile with the app's Hermes |
| `lib/solution-check-student-view.ts` | same name (✎) | `toStudentFacingResult(result, locale?, references?: ReferenceAnswer[])`, `toStudentFacingResults(results, locale?, references?)`; the input gains `checkSkipped?: boolean` |
| `lib/solution-check-parse.ts` | same name (+) | `holdVerdictsOnInjection(results: ParsedCheckResult[]): ParsedCheckResult[]` |
| `lib/solution-check-error-text.ts` | same name (✎) | `humanizeSolutionCheckError` returns a ready message as it is |
| `lib/solution-photo-format.ts` | same name (✎) | `extensionByContent(bytes: Uint8Array): string \| null`; `splitBySize<T extends { file: { size: number } }>(entries: T[], maxBytes: number): T[][]`; the stricter `readImageSize`. **[MOBILE]** `realFormatOf(name: string, mimeType: string, head: Uint8Array): { name: string; mimeType: string; recognized: boolean }` in place of `withRealFormat(file: File)`: React Native has no usable `File` |
| `lib/check-queue-state.ts` | same name (+) | `LOST_CHECK_AFTER_MS` (the resume functions are server only) |
| `lib/retry-until-done.ts` | `src/domain/retry-until-done.ts` (new) | `retryUntilDone(attempt: () => Promise<boolean>, deps?: { setTimer?; clearTimer? }): { retryNow: () => void; stop: () => void }`. **[MOBILE]** `attempt` may resolve to `{ waitMs: number }`: the next pause is not shorter (§2.5 item 2) |
| `lib/repeat-guard.ts` | `src/domain/repeat-guard.ts` (new, shared with «создать ученика») | `createRecentMemory<Value>(windowMs: number, now?: () => number)`; `createRepeatGuard<Result>(windowMs: number, isDone: (result: Result) => boolean, now?: () => number)` |
| `lib/latex-inline.ts` | `src/domain/latex-inline.ts` (new) | `type InlineLatexSegment = { type: "text" \| "math"; value: string }`; `splitInlineLatex(text: string): InlineLatexSegment[]`; `shortenRecognizedAnswer(answer: string): string` |
| `lib/latex-line-items.ts` | `src/domain/latex-line-items.ts` (+) | `type InlineMathSegment`; `splitInlineMath(line: string): InlineMathSegment[]`; `withMark(math: string, mark: string): string` |
| `lib/notification-text.ts` | same name (✎) | `lessonCancelled` by `variant`, `whiteboardPdf` (shell area) |

`CLICK_SHIELD_MS = 350` lives next to the crop sheet. `lib/latex-formulas.ts` (`findBrokenFormulas`) is the content
area's: it warns the developer, the student never sees it.

**[MOBILE]** The photo batch of §2.2 is a pure reducer with tests, `src/screens/student/work/photo-batch.ts`.
**CORRECTION (round 5 of the test people, 26.12.2026): the reducer is gone.** The shots lie in `src/services/unsent-photos` (the store and the
sender), the pure helpers in `src/domain/photo-batch.ts`; what follows is history:

```ts
export type BatchPhoto = { key: string; file: PhotoUpload; status: "sending" | "failed" };
export type PhotoBatchEvent =
  | { type: "added"; photos: { key: string; file: PhotoUpload }[] }
  | { type: "partSent"; keys: string[] }        // attached, rejected or already there: they leave the list
  | { type: "partFailed"; keys: string[] }
  | { type: "retried" }                         // every failed photo → sending
  | { type: "removed"; key: string };           // a failed photo only
export function photoBatchReducer(state: BatchPhoto[], event: PhotoBatchEvent): BatchPhoto[];
export function batchParts(photos: readonly BatchPhoto[]): BatchPhoto[][];   // splitBySize, 15 MB
```

### 3.6 Dictionaries

`npm run sync:i18n -- /home/user/web_shetya` copies the new files `call.ts`, `client-ru.ts`, `client-en.ts` by itself
(it lists the folder); `Dictionary`, `ServerOnlySection` and `ClientDictionary` keep their meaning, so
`src/i18n/get-dictionary.ts` compiles unchanged.

**Removed keys that student code uses** (compile breaks): `schedule.card.cancelling`,
`schedule.card.withdrawingRequest` — only in `study/schedule-lesson-sheet.tsx`. No other removed or renamed key is used
in `src/screens/student`, `src/components/photo-crop` or the two student members. Keys removed for other areas
(`planner.*`, `students.*`, `topics.list.activeMeta`, `whiteboard.*`) are listed in their files.

**New keys the student screens use:**

| Path | Use |
|---|---|
| `student.upcoming.{overdueCount, all}` | §2.1 |
| `student.photos.{retryUpload, removeFailedAria, notSentForms}` | §2.2 |
| `student.solutionFiles.fileUnreadable` (exists) | §2.2 item 5 |
| `student.{notCheckedComment, hiddenComment}` | the mock (M6, M12); the screens show the comment they receive |
| `apiStudent.upload.{serverBusy, uploadsInProgress}`, `apiStudent.homeworkChecks.dailyLimit`, `apiStudent.lessonSignup.cancelHasWork`, `apiCommon.pdfBusy` | §3.3 |
| `whiteboard.{pdf, pdfUntil}` | §2.6 |
| `connection.offlineAny` | §2.12 (shared) |
| `notifications.lessonCancelled.bodyAssigned`, `notifications.whiteboardPdf.*` | §2.10 (shell) |
| `call.*` | the calls area |

Changed texts that arrive by themselves: `student.fileCard.openShort`, `notifications.lessonJoinDecided.bodyApproved`.
Not used: `student.upcoming.overdueTitle`, `student.numberCard.noteOffline`, `connection.{updatedTitle, updatedText,
reload, serverFailed}`, `common.moreActionsFor`.

**Mobile strings.** No new key in `m.student` / `m.studentWork`. `m.common.errors.network` goes (§2.12).

### 3.7 Fixtures (`FIXTURES_REVISION` 7 → 8, once for the whole sync)

| # | Row(s) | Persona | Shows |
|---|---|---|---|
| F1 | none: Ilya already has one overdue homework and more than four active ones | ilya | the home starts with today's deadline, the last row is «Все ДЗ · Просрочено: 1»; «ДЗ» ends with the overdue one (CORRECTION (102 · 1.8): both begin with it) |
| F2 | `les_live`, Polina, `010209`: a submission `{status: "DONE", verdict: "UNCERTAIN", error: CHECK_SKIPPED, at: 15}` | polina | «Проверит учитель», the comment «Решение отправлено…», «Пересдать»; the teacher's «без проверки ИИ» |
| F3 | `les_live`, Artem, `010206`: the verdict becomes UNCERTAIN (`injectionSuspected` stays), result `SOLVED` set by the teacher (a `lesson_teacher` event after the hand-in). CORRECT with an inscription cannot arise any more (M11). `coverage.ts` `lesson.submission.injection` follows | artem | staff: the teacher accepted it by hand |
| F4 | `hw_ilya_overdue`, `118`: `recognizedAnswer: "$x = \\dfrac{12}{5}$"`, a comment with a formula | ilya | §2.8 item 3 |
| F5 | `hw_dasha_first`: a DONE check, 1 photo, `113` INCORRECT, the comment names the answer of one point («В пункте в) ошибка: правильный ответ — 8.») | dasha | `hiddenComment`; the teacher sees the original |
| F6 | One number of a topic with a typo in its formula (`\\frac{1}{`) that is in no homework of the coverage list | — | §2.8 item 1: number search → the source text |
| F7 | none here: the board area's `boardPdfs` rows for `les_d2` (Ilya, 4 days ago) and `les_g_unfinalized` (Artem, Polina, Kirill) | ilya, polina | «PDF доски» in the sheet of a past lesson |
| F8 | A notification `lesson-cancelled` with `variant: "assigned"` (an auto-titled individual lesson); `whiteboard-pdf` is the board area's row | ilya | the new body. With both rows Ilya has 17 (the cap is 20) |

Rows F2 and F3 are in `les_live`, which the lessons, teacher-students and whiteboard files use too: one author merges
them. F2 leaves `010209` open for another hand-in, so the board file's «four numbers Polina can hand in» still holds. `fixtures/builder.ts` keeps `submission.error` for FAILED rows only; it must keep `CHECK_SKIPPED` of a DONE row too.
`coverage.ts` pins Ilya's 15 notifications and the injection rows; the persona notes follow. `hw_ilya_uncertain` already has an inscription in one number; with M12 its other three numbers show verdicts
without texts, which is the state to look at.

### 3.8 Screens and navigation

No new `ScreenId`, route or dock item in this area; no route parameter changes.

| ScreenId | Route | Change |
|---|---|---|
| `student.home` | `/student` | §2.1 item 1 |
| `student.homeworks` | `/student/homeworks` | §2.1 item 2 |
| `student.homework` | `/student/homeworks/[assignmentId]` | §2.2, §2.4, §2.8, §2.9 |
| `student.lesson` | `/student/lesson` | §2.2 item 6, §2.3, §2.5, §2.8; the call button and slot (calls area) |
| `student.deadlines` | `/student/deadlines` | §2.6 |
| `student.number` | `/student/numbers/[number]` | §2.7, §2.8 |
| `student.theory`, `student.info` | — | none |

**S1 — Photo block of a homework, top to bottom:** title and «3/10» · the notice (not sent / partly added) · the grid:
attached photos, photos being sent (dimmed), failed photos (red edge, ✕), the add tile · the progress line while a part
is being sent. The percentage is of the current part.
- `PhotoThumb` with `failed`: border `redSolid`, `removeLabel = photos.removeFailedAria`; it opens as any other (round 5: whether it is the
  right one to take off is seen in the viewer). A photo being
  sent has no ✕ (as today).
- A screen reader hears `notSentForms` once when a part fails (`useEventAnnouncement`).

**S2 — Lesson card after a failed hand-in:** the existing notice with the text and one action «Повторить». Nothing else
is added; the preview sheet is not opened again.

**S3 — Schedule sheet of a finished own lesson:** when, leaders, «Прошло», and «PDF доски» as the only button.

Everything runs in Expo Go: no new native module. On web the KaTeX parts use the existing `.web` variant, and the
scroll to the day panel uses `measureLayout`, as «Теория» does.

---

## 4. Not ported

| What | Why |
|---|---|
| Next.js caches and revalidation, `AppLink`, prefetching, the React patches, `/api/ping`, «Сайт обновился», `useBackgroundRefresh`, `navigateInPlace`, `app/error.tsx`, `global-error.tsx` (`f986adf`, `252782a`, `28c01d0`, `7a9b393`, `1cf8061`, `da5b90d` …) | web delivery. The app has query caches, its own error states and `LoadFailure` |
| Row locks instead of serializable transactions, the Prisma pool, retries on a database outage, keeping a paid model answer (`2d893e0`, `0c83628`, `87d0a99`, `8b3b7d6`, `9f331cb`, `de697ea`) | server concurrency. The mock is single-threaded; what the student sees of it is M8, M9 |
| HEIC worker, decoding queues and their fair shares, `sharp` limits, S3 timeouts, thumbnails `?preview=1`, cutting EXIF from stored files (`5981b88`, `16446ad`, `886bc24`, `5abc9fb`, `3f52f6f`) | server work on files. The visible part is `serverBusy` and M4 |
| nginx, releases, backups, monitor alerts, fonts, dictionary bundles, Chromium sandbox and render queue internals, visual snapshots `npm run test:visual` | operations and tooling. The visible part is `pdfBusy` |
| `apiFetch` / `uploadForm` timeouts (20 s; 120 s of silence for files), `retryUntilDone` on `online` of the browser | the app has no HTTP client yet. For the future `HttpApiClient`: 20 s for a request, 120 s **without a sent byte** for uploads, both as `network` |
| `ClickShield` over the camera page, focus traps, Tab order of the bell, `role="dialog"`, `formatDateText` for Safari | web input. The system camera is a separate window; the app's dates come from its own tables (`src/domain/dates.ts`) |
| Contrast fixes (`400e6a7`), 320 px layouts (`df80f35`, `6b45c46`), one flame drawing (`0c077a6`), `role="img"` of the week cells | already so: the app's tokens give at least 4.58 : 1 for every small text on `pageBg`, `cardBg`, `softBg` and `soft2` in both themes (computed from `src/theme/colors.ts`), one `flame` icon, `accessibilityRole="image"` on the cells |
| `packProgressNumbers` and drawing a topic's numbers on expansion (`40153e7`) | already so: the numbers open in a sheet |
| Resuming interrupted checks, `decideCheckResume`, the check model and prompt cache (`0f4c57d`, `659e181`) | server; the settings are the developer area's |
| Session of 30 days from the last visit, login limits, known device, a name equal to a teacher's (`settings.notices.infoNameTaken`, `infoRateLimited`), number search telling a failure from «не найдено» (`4063434`) | shell area |
| Handout date and file name (`b69bdc9`), reports, namesakes, «Требует внимания», the teacher's «без проверки ИИ», taking a colour back after a reopened number (`lib/lesson-item-result.ts`) | teacher-students and lessons areas |
| The video call, «Сдать» on the board, the board's PDF itself, deleting a student and its effects on lessons | calls, whiteboard and teacher-students areas |

---

## 5. Checklist — mobile files

| File | Owner | Change |
|---|---|---|
| `src/lib/i18n/**` | shared (generated) | `npm run sync:i18n -- /home/user/web_shetya` |
| `src/api/types/student-homework-lesson.ts` | shared | `rejected`, `checkSkipped`, `passed` |
| `src/api/types/student-study.ts` | shared | `boardPdfUntil` |
| `src/api/types/shared.ts`, `primitives.ts` | shared | 5 codes (§3.3); `lesson-cancelled.variant`, `whiteboard-pdf` |
| `src/api/types/limits.ts` | shared | `checkQueueMax: 200`; `homework-pdf#student` 20 / 60 s; `RETRY_AFTER_SECONDS.{serverBusy: 60, uploadsInProgress: 15, pdfBusy: 60}`; the two personal scopes |
| `src/api/client.ts` | shared | doc lines (§3.2); no signature of a method changes its parameters |
| `src/domain/*` | shared | §3.5 |
| `src/components/math/{math-html,parse-math-content,math-styles,index}.ts`, `math-inline-text.tsx` (new) | shared | §2.8 |
| `src/components/files/{photo-grid,photo-thumb}.tsx` | shared | `failed` |
| `src/components/month-calendar.tsx` | shared | §2.6 item 5 |
| `src/components/photo-crop/{photo-crop-sheet,use-photo-crop-queue}.tsx` | student | §2.2 item 9 |
| `src/services/photos/{photo-picker,pick-result}.ts` | shared | no batch refusal; `unreadable` |
| `src/i18n/mobile/common.ts`, `src/mock/rules/errors.ts` | shared | §2.12 |
| `src/mock/rules/lesson-submission.ts` (new) | shared (student ↔ board) | M5–M8, M10, M17 |
| `src/mock/rules/{lesson-finalize,rate-limit,notifications}.ts`, `context.ts` | shared | M9, M13, M5, M19 |
| `src/mock/fixtures/{lessons,homeworks,content,notifications,coverage,personas,index}.ts` | shared | F2–F8, revision 8 |
| `src/mock/members/student-homework-lesson.ts` | student | M1–M4, M6, M8, M10–M12, M15 |
| `src/mock/members/student-study.ts` | student | M14, M18 |
| `src/screens/student/StudentHomeScreen.tsx`, `study/deadline-model.ts` | student | §2.1 item 1 |
| `src/screens/student/StudentHomeworksScreen.tsx`, `work/logic.ts` | student | §2.1 item 2; `lessonParts`, `pickLessonItemId`, `applyLessonState`; `shortenRecognizedAnswer` moves out |
| `src/screens/student/work/{homework-photos-block,use-photo-source}.tsx`, `photo-batch.ts` (new; since round 5 `src/services/unsent-photos`, `src/domain/photo-batch.ts`) | student | §2.2 |
| `src/screens/student/work/{use-live-lesson.ts,lesson-live.tsx,lesson-item-card.tsx}` | student | §2.2 item 6, §2.3, §2.5 item 2, §2.8 |
| `src/screens/student/work/check-result-row.tsx` | student | `MathInlineText` |
| `src/screens/student/StudentLessonScreen.tsx` | student (slot), calls (content) | §2.5 item 1 |
| `src/screens/student/study/{schedule-lesson-sheet.tsx,schedule-model.ts}`, `StudentDeadlinesScreen.tsx` | student | §2.6 |
| `src/mock/members/planner.ts` | planner | M19, M20 |
| `src/mock/members/developer.ts` (`unfreezeChecks`) | developer | drops hand-ins through M7 |
| `src/screens/student/study/use-note-editor.ts` | student | §2.7 |
| `src/i18n/mobile/{student,student-work}.ts` | student | no change |
| `CLAUDE.md` | shared | the `joinLesson` line in «Never auto-retry a mutation» |

---

## 6. Tests

Site tests to port 1:1 (from `/home/user/web_shetya/tests/`, pure logic):

| Site test | Mobile test | Cases |
|---|---|---|
| `homework-attention.test.ts` | `tests/domain-homework-attention.test.ts` (+) | three `sortHomeworksForStudent` cases: order, four old overdue ones, a deadline exactly now |
| `lesson-live.test.ts` | `tests/domain-lesson-live.test.ts` (✎) | passed numbers and the extra part, `openLessonWork`, `lastLessonMark`, `markedMeanwhile`, the unchecked hand-in at the end, `needsTeacherVerdict` |
| `ai-personal-limits.test.ts` | `tests/domain-ai-personal-limits.test.ts` (new) | defaults 30 / 80, never above the school's limit, never below the hourly one |
| `reference-answer-leak.test.ts` | `tests/domain-reference-answer-leak.test.ts` (new) | all |
| `solution-check-student-view.test.ts` | `tests/domain-solution-check-student-view.test.ts` (✎) | one inscription hides all texts, `notCheckedComment`, references, solved numbers |
| `solution-check-parse.test.ts` | `tests/domain-solution-check-parse.test.ts` (+) | `holdVerdictsOnInjection` |
| `solution-check-error-text.test.ts` | `tests/domain-solution-check-error-text.test.ts` (+) | a ready text is returned as it is |
| `solution-photo-format.test.ts` | `tests/domain-solution-photo-format.test.ts` (+) | `extensionByContent`, `realFormatOf` (from the `withRealFormat` cases), `splitBySize`, the stricter `readImageSize`. Cases that build files with `sharp` use fixed byte arrays |
| `latex-inline.test.ts` | `tests/domain-latex-inline.test.ts` (new) | all |
| `latex-line-items.test.ts` | `tests/domain-latex-line-items.test.ts` (+) | `splitInlineMath`, `withMark` |
| `retry-until-done.test.ts` | `tests/domain-retry-until-done.test.ts` (new) | all, plus `{waitMs}` |
| `repeat-guard.test.ts` | `tests/domain-repeat-guard.test.ts` (new) | all |
| `record-text.test.ts` | `tests/domain-record-text.test.ts` (+, shell) | «отмена занятия: на другое зовём только того, кто записывался сам» |
| `lesson-submissions.integration.ts`, `lesson-presence.test.ts` | `tests/mock-student-work-lesson.test.ts` (+), scenarios re-written on the mock | see below |

Mock tests:
- `tests/mock-student-work-lesson.test.ts` (+):
  - the personal limit is over → DONE, `checkSkipped`, `passed`, the extra part opens, no result after the end of the
    lesson, no job left;
  - the same with the school's budget; the journal has an `ai.refused` row only then;
  - «не решил» → a hand-in without a check → the result is null, the colour is still RED;
  - «не решил» → a check that fails → null; without a mark the end of the lesson gives NOT_SOLVED again;
  - «не решил» set **after** the hand-in is not taken off; a check that fails after the lesson leaves «не решил»;
  - a mark set more than 10 s after the hand-in beats the verdict; one within 10 s does not;
  - finalisation with a running check does not store FINISHED; the next read after the check does;
  - a lost check is dropped after 2 minutes and gives both slots back;
  - `joinLesson` and a hand-in do not move `LessonParticipant.updatedAt`; the board marks presence;
  - a bad file refuses the whole hand-in and names the file.
- `tests/mock-student-work-homework.test.ts` (+):
  - one bad file of three: two attached, `rejected` has one sentence with the name; all bad → 400;
  - PNG bytes under `.jpg` are accepted; text bytes under `.jpg` → `uploadRejected` with the name;
  - the same bytes twice within 10 minutes → one photo, `photos: []`; after deleting it, it attaches again;
  - more files than the limit are refused before anything else is judged;
  - `429 dailyLimit` leaves no check row and takes nothing from the school's budget;
  - an inscription: no automatic CORRECT, no texts for any number; a leaking comment → `hiddenComment`; the teacher's
    DTO keeps the original.
- `tests/mock-student-schedule.test.ts` (+): `cancelHasWork` with a result and with a submission; `boardPdfUntil` only
  for own finished lessons and only until it expires.
- `tests/mock-planner-lessons.test.ts` (+): deleting an individual lesson before its start notifies with
  `variant: "assigned"`; after the start nobody is notified; either way every participant gets `lesson-activity`.

Screen logic tests:
- `tests/student-work-logic.test.ts` (✎): `lessonParts` by `passed`, `pickLessonItemId` prefers open work,
  `applyLessonState` carries `passed` / `checkSkipped`; the `shortenRecognizedAnswer` cases move to the domain test.
- `tests/student-photo-batch.test.ts` (new; since round 5 `tests/unsent-photos.test.ts`, `tests/domain-photo-batch.test.ts`): the reducer and the parts of §3.5.
- `tests/student-study-models.test.ts` (✎): `selectUpcoming(items, now)` and the overdue count.
- `tests/student-schedule-model.test.ts` (+): `fewSeatsLeft` of a finished lesson is null.
- `tests/math-parse.test.ts`, `tests/math-html.test.ts` (✎): a mark stays with its formula; a broken formula renders its
  escaped source, inline, as a block, with a mark, and inside a labelled item; no «ParseError» anywhere.
- `tests/photo-encoding.test.ts` (+): the picker asks for `exif: false` (guards §2.2 item 8).
- `tests/student-i18n.test.ts`: no change; `npm run typecheck` catches the removed keys.

---

## 7. Added by the completeness pass

1. **`ActiveLessonDto.call: LessonCallView | null`** belongs to §3.1 and to the doc line of `getLiveLesson` in §3.2 as
   well: it is declared in `95-sync-lesson-call.md` §3.1 (C4) and written into the same file of types.
2. **The raw text of a failed check never leaves the server** [CODE `16446ad`, the three student routes]: `error` in
   the answers is the ready sentence of `humanizeSolutionCheckError`. **Already so**: the app's contract sends a code
   (`CheckErrorCode`, [MOBILE] note in `src/domain/solution-check-error-text.ts`), so the «ready message as it is»
   branch of §3.5 has no caller; port it only to stay 1 : 1.
3. **Nothing else** of this area was found uncovered. Re-checked against the commits: `40153e7`, `d85d94c`, `400e6a7`,
   `df80f35`, `0c077a6`, `6b45c46`, `44f0d17`, `bbec2b2`, `cde292d`, `4731bb8`.
