# 95 — Sync with the site: whiteboard (site changes 2026-12-21 … 2026-12-23)

> CORRECTION (96 R12): presence is `ctx.lessons.notePresence(userId, lessonId)` of `rules/lesson-finalize.ts` (at most one write in 5 minutes), not `markLessonPresence` (§3.5.6).
>
> CORRECTION (96 R13): `submitRegion` calls `ctx.submissions.acceptLessonItemSubmission(…)`, not `accept(…)` (A1.5 step 7); its answer goes through `toStudentDto`.
>
> CORRECTION (96 R20): `BoardCardMath` and the removal of `BoardMathText` / `whiteboard-text.ts` are done in the shared layer (WP-7).
>
> CORRECTION (96 R28): `board/[lessonId]/pdf` and `board/[lessonId]` are `presentation: "card"` (§3.8).
>
> CORRECTION (96 R29): Q1 is answered: «Открыть PDF» and «Картинку на доску» stay (§7).
>
> CORRECTION (test people, round 3): a student follows the teacher until he moves the board himself — with his page arrows, a pan or a zoom, or with the first touch of a tool: the sheet never goes from under a hand that writes or frames. «К учителю» on the sheet follows again and shows the teacher's page and place at once (`board-follow.ts`; replaces «switches to the leader's page» of 93 §3.8.6 for him). There is one kind of following the teacher: a tap on him is «Следить за учителем».
>
> CORRECTION (test people, round 3): «Условие на доску» is ONE list of the lesson's numbers, each once and with its statement, whoever has it in his set; a press puts it on the board at once, as wide as the window shows and on clean paper, and selected. The homework files are of the topics: a row for each under the numbers («Открыть PDF», «Картинку на доску»); a number without a statement opens the file of its topic.
>
> CORRECTION (test people, round 3): on a phone a followed view and the first picture of a page are never smaller than a condition card needs to fill the width (`readableScale`: 0.7, less on a narrow phone), and the sheet moves only for what the teacher writes (kept in the middle 80 % of the window) and for a thing he points at with the laser (shown whole); his mouse and a laser over empty paper move nothing. What is drawn is the limit, not all he sees; a statement of which he sees nine tenths is not left cut at the edge while it and what he shows both fit (`board-places.ts`). «Выбрать» on a card a student cannot move opens its text. Where one was — the page, the places, the following, the own lines that can be undone — is kept while the app lives (`board-memory.ts`), and the cached answer of the board is what it was at leaving, so a page that has just been added is there at once.
>
> CORRECTION (test people, round 3): the question of «Сдать» names the number before anything is sent (A1.4).

Baseline: site commit **af41b25** (2026-12-21), the one `93-sync-whiteboard.md` and `94-sync-contract.md` were
written against. Site now: **437cbe8** (2026-12-23). Some board commits carry dates of 18–19.12: they were made on a
branch and reached `main` inside this window. Every delta below is stated **against what the app does today**
(`src/api/client.ts` — 11 members, 125 methods; `src/screens/board/**`; `src/domain/whiteboard*.ts`;
`src/mock/members/board.ts`; `src/mock/rules/board*.ts`; `FIXTURES_REVISION` 7). Where this file is silent,
`94` and `93-sync-whiteboard.md` keep ruling. The reconciled contract of this sync wins over this file.

Markers: **[CODE]** — read from the site's code (path relative to the site repo + commit); **[DECISION]** — a choice,
with who made it (the owner, dated as the site's `CLAUDE.md` dates it, or *here*, i.e. by this sync);
**[MOBILE]** — exists only in the app / the mock. «Board» = the lesson whiteboard; the teacher's lesson page
(`planner.lessonBoard`) is another thing and belongs to the lessons area.

Owner decisions of this window (site `CLAUDE.md`, «Доска занятия»):

| Date | Decision | Here |
|---|---|---|
| 18.12.2026 | **The «Текст» tool is gone, do not bring it back.** Text on the board is only the card of a number's condition; formulas are drawn only in cards; only a leader puts or edits a card | R1, C1 |
| 18.12.2026 | **PDF of the board, kept 7 days** after the board closes; leaders, the developer and the lesson's students download it; students get a notification | A2 |
| 18.12.2026 | **Pages: one per student seat + 1 for the teacher** | C2 |
| 19.12.2026 | **«Сдать решение»**: the student frames a part of the board, the server takes a picture of everything seen in the frame, the AI finds the number; the usual check follows | A1 |
| 19.12.2026 | What the selection rectangle touches is **outlined while it is being dragged** | C3 |
| 19.12.2026 | **The laser trail stays while the touch is held** and fades after the release | C4 |
| 19.12.2026 | **«Условие» is only a card with the condition text**; «Страница из PDF» is gone, do not bring it back | R2, §7 Q1 |
| 22.12.2026 | The daily AI limit ran out → a solution is still accepted, the teacher looks at it | A1.6 |

The limit of the board's volume (C5) is not an owner decision: it came from the security review of 23.12.2026.

Site sources read: `lib/whiteboard.ts`,
`lib/whiteboard-{select,sync,budget,traffic,data,realtime,api,archive,print-html,cleanup-job}.ts`,
`lib/lesson-board-identify.ts`, `lib/lesson-submission-accept.ts`, `lib/lesson-presence.ts`, `lib/lesson-live.ts`,
`lib/ai-student-budget.ts`, `lib/solution-photo-format.ts`, `app/api/lesson-boards/**`,
`app/api/student/lesson-board-submissions/route.ts`, `app/board/[lessonId]/{page.tsx,pdf/route.ts}`,
`components/lesson-whiteboard.tsx`, `components/use-whiteboard-presence.ts`, `components/schedule-lesson-list.tsx`,
`components/teacher-lesson-board.tsx`, `lib/open-lessons-data.ts`, `lib/notification-text.ts`, `app/globals.css`
(`.wb-*`), dictionaries `whiteboard.ts`, `api-common.ts`, `api-student.ts`, `records.ts`; tests listed in §6.

---

## 1. Removed

### R1. The «Текст» tool — [DECISION] owner 18.12.2026, [CODE] 1cc3d21, 02a13fa

What the app deletes, file by file:

| File | What goes |
|---|---|
| `src/screens/board/board-text-sheet.tsx` | **the whole file** (`BoardTextSheet`, `BoardTextValue`): text field, colours, 4 sizes, preview |
| `src/screens/board/board-text-width.ts` | **the whole file** (`texWidthEm`, `boardTextWidth`): it only sized a free text with a formula. A card has its own width |
| `src/screens/board/board-pointer.ts` | `'text'` in `BoardTool`; the `text` gesture kind; its branches in `down` and `finish`; `BoardPointerHost.openText` |
| `src/screens/board/board-room.tsx` | `TextDialog`, `textDialog` / `textState` / `editingItem` / `singleText`, `submitText`, `<BoardTextSheet>`, the import of `WHITEBOARD_TEXT_SIZES`. `addText` stays under the name `addCard` (only «Условие» calls it) |
| `src/screens/board/board-selection-bar.tsx` | the prop `onEdit` and the «Изменить» button. A card is moved, resized, duplicated and deleted, never edited |
| `src/screens/board/board-islands.tsx` | the `type` button; `toolCount`: leader 10 → **9**, student 9 → **8**, or 9 while «Сдать» is shown (A1.4) |
| `src/domain/whiteboard.ts` | `WHITEBOARD_TEXT_SIZES` (the 1:1 re-port drops it) |
| `src/domain/whiteboard-text.ts`, its export in `src/domain/index.ts`, `tests/whiteboard-text.test.ts` | **all** — see the card renderer below |
| `src/components/math/board-math-text.tsx`; `renderBoardTextHtml`, `buildBoardTextDocument`, `BoardTextDocument` in `math-html.ts`; `.mc-board*` in `math-styles.ts`; their exports; `tests/math-board-text.test.ts` | replaced by `BoardCardMath` (below) |
| `src/i18n/mobile/board.ts` | `a11y.textSize` (ru + en) |
| `src/mock/rules/board-script.ts` | the `text` scene and `BOARD_SCRIPT_TEXT` → a `card` scene (§3.6) |
| `src/mock/fixtures/boards.ts` | `wb_live_formula` (a free text) → a second condition card (§3.7) |

**The card renderer** — [DECISION] here. The site draws a card with the statement renderer
(`LatexAnswerPreview`, [CODE] `components/lesson-whiteboard.tsx`); the app drew cards with the board text mode, which
had been made for free texts. With free texts gone that mode has no user, so a card gets the statement's own parse:
★ `src/components/math/board-card-math.tsx`

```ts
/** A condition card of the whiteboard: the statement pipeline (`buildMathDocument`, as `MathContent`) at the card's size. */
export type BoardCardMathProps = { text: string; fontSize: number; accessibilityLabel?: string; testID?: string };
export function BoardCardMath(props: BoardCardMathProps): React.JSX.Element | null;
```

It passes `MathView` the same `vars` as `BoardMathText` did (`--mc-text` = the card's `#1f2328`, the light palette's
danger colours, `--mc-scale: 1`, no OS font scale: the sheet is white in both themes), line height **1.5**, and the
no-formula fast path uses the same colour and size. Changes of the statement parse in this window (a formula with a
typo is shown as its source; «5$ и 10$» is not a formula) then reach the cards without a second copy.

### R2. «Страница из PDF» — [DECISION] owner 19.12.2026, [CODE] 41e5c4b

`components/whiteboard-pdf-page-picker.tsx`, `lib/whiteboard-pdf.ts` (`pageWithNumber`) and `tests/whiteboard-pdf.test.ts`
are **deleted on the site**; nothing replaced them. The app never had the picker (94 R29), so nothing is deleted there.
`homeworkFile` left the site's `getWhiteboardConditions` too. In the app it feeds «Открыть PDF» and «Картинку на
доску», which the owner accepted for the app on 22.12.2026 (94 §9.2). **They stay**, and
`WhiteboardConditionItem.homeworkFile` becomes a **[MOBILE]** field. See §7 Q1.

### R3. Dictionary keys that are gone and that the app uses (they break the compile)

| Removed key of `dict.whiteboard` | Used in | Now |
|---|---|---|
| `tools.text` | `board-islands.tsx` | button deleted |
| `selection.edit` | `board-selection-bar.tsx` | button deleted |
| `textDialog.*` | `board-text-sheet.tsx`, `board-room.tsx` | sheet deleted. **`board-room.tsx` also used `textDialog.cancel` for the «Очистить страницу» dialog** → `dict.topics.widgets.confirm.cancel` (the site's `ConfirmDialog` default) |
| `banners.closedNow` | `board-logic.ts`, `board-room.tsx`, `tests/board-logic.test.ts` | `banners.closed[reason]` (C6) |
| `conditions.noSource` | `board-conditions-sheet.tsx` | `conditions.noCondition` |

Removed but not used by the app: `selection.{text,image,hint}`, `conditions.{fromPdf,pdf*}`.

---

## 2. Changed

### C1. Text items are condition cards only — [CODE] `lib/whiteboard.ts` (1cc3d21), `lib/whiteboard-data.ts` (02a13fa)

- `parseTextData` returns `null` without `card: true`. So a `create` of a free text refuses the whole batch
  (`400 invalidData`), and an `update` that carries one is skipped.
- `whiteboardOpHasCard(op)` (new): a student's batch that creates or edits a card → `403 boardLeaderOnly`, whole batch.
  The check sits next to the `state` op check, before anything is read or written.

**What happens to old free texts.** The site did not migrate them: a board lives for hours and is deleted. While one
is still there it is **shown as typed, without formulas** (`white-space: pre-wrap`, weight 500, line height 1.4,
`max-width: w ?? 900`), it can be selected and **deleted**, and any other change of it (move, scale, recolour) is
skipped by the server and undone by the resync that follows. The app does the same: `BoardText` in
`board-canvas.tsx` draws a TEXT without `card` with a plain RN `Text` (no math, no width estimate). In the mock no
free text survives: revision 8 re-seeds the dataset.

### C2. Pages: seats + 1 — [CODE] `whiteboardPageLimit`, `lessonPageLimit` (02a13fa)

`min(30, max(1, seats) + 1)`, `seats` = `capacity` of an open lesson that has one, else the number of participants.
`WHITEBOARD_MAX_PAGES = 30` stays the ceiling of the request parsing. Pages that already exist above the limit stay.

- `BoardView.pageLimit` ★ = `max(pageCount, limit)` (§3.1). `board-room.tsx`, `board-islands.tsx` and
  `board-menu-sheet.tsx` use it in place of `WHITEBOARD_MAX_PAGES` (the button, the row, the `pagesLimit {n}` text).
- Mock: a `state` op grows `pageCount` up to the lesson's limit, not to 30.

### C3. The selection rectangle outlines what it touches — [CODE] 41e5c4b, `.wb-marquee-hit`

While the rectangle is dragged, every item it would select has an outline (2 px on screen, `#1e66f5`, fill
`rgba(30, 102, 245, .06)`, radius 4), recomputed **at most once per frame**; on release they become the selection.
Mobile: `BoardEngine.marqueeHits: readonly string[]` + `setMarqueeHits(ids)` (skips when the joined ids are equal);
`BoardPointer.move` schedules the computation through the timers' `requestFrame`; `LiveLayer` draws the boxes
(`boundsOf`). Colours go to `board-palette.ts` (`BOARD_HIT_FILL`), the stroke is `BOARD_SELECT`.

### C4. The laser trail stays while held — [CODE] `components/use-whiteboard-presence.ts` (41e5c4b)

`board-presence.ts` today fades each point 700 ms after it was added (`LASER_TRAIL_MS`). Now:

- `LASER_RELEASE_MS = 900`, `LASER_HOLD_MAX_MS = 15_000`, `LASER_MAX_POINTS = 600`; `LASER_TRAIL_MS` is deleted.
- `TrailPoint = LaserPoint & { expiresAt: number; stroke: string }`, `expiresAt = Infinity` while held;
  `LaserTrail.lastInputAt`.
- Release: the held points expire one after another, from the start of the trail to its end, over 900 ms
  (`expiresAt = now + 900 × (i + 1) / count`).
- A new touch releases the previous one (a lost «released» message). No new point for 15 s → released. Above 600
  points the oldest go and the first one left gets `brk: true`.
- New `BoardPresence.releaseLaser(page)`: fades the own trail and sends the pointer with `laser: false` (the pending
  trail and view are kept). `BoardPointer` calls it when a laser touch ends **and** when it is dropped (second
  finger, palm). A `cursor` event with `laser !== true` releases that member's trail.

### C5. The volume budget — [CODE] `lib/whiteboard-budget.ts`, `lib/whiteboard-data.ts` (16446ad, 23.12.2026)

Weight = points of a line, or characters of a card. The caps count removed items too (undo brings them back):

| | Board | Kept for the leader | One student |
|---|---|---|---|
| items | 8000 | 1000 | 3000 |
| weight | 1 600 000 | 400 000 | 600 000 |
| pictures | 60 | 15 | 15 |
| picture bytes | 48 MiB | 16 MiB | 16 MiB |
| cards / characters in cards | 300 / 200 000 | — | — |

Differences from the mock today (`src/mock/rules/board.ts`):

1. A batch is first played in memory (`planWhiteboardOps`), then checked, then written. The caps count what the
   batch **really adds**: a repeated create adds nothing, and moving or erasing passes on a full board.
2. No room → rows **erased more than 2 minutes ago** are deleted for good (a leader frees the whole board, a student
   only his own; ids of the batch are kept) and the check runs once more; then `413 boardTooMany`.
3. `uploadImage`: an existing id is looked at **before** the caps (order: locked → page → own retry / `boardIdTaken`
   → room). Today the mock checks the caps first.
4. `readImage`: a **removed** picture is served only to a leader and to its author; for the others it is
   `404 boardImageNotFound`.
5. `parseWhiteboardOps` also refuses a batch with more than `WHITEBOARD_MAX_IDS_PER_REQUEST` (16 000) ids in its
   removes and restores.
6. `parseLiveChunk`: a `cancel` chunk carries no points, whatever was sent (it passes while drawing is locked).

### C6. Why the board closed; «moved» — [CODE] 830f373, `lib/whiteboard-realtime.ts`, `events/route.ts`

- `{ type: "closed" }` gains `reason: "expired" | "cancelled" | "noAccess"`; the banner is
  `dict.whiteboard.banners.closed[reason]`. **The first reason stays** (a later 404 must not turn «Занятие отменено» into
  «нет доступа»). Sources: the closing timer, `410`, a closed phase → `expired`; the lesson deleted → `cancelled`;
  `404` on a read, access lost at a re-check → `noAccess`.
- ★ `{ type: "moved" }`: the lesson got another time. The screen reads the page again. The board goes on with the new
  `closesAt`, or — when it is no longer open — gives way to «Доска ещё не открыта».
- Leaders or sign-ups changed (`setLessonLeaders`, `takeLessonLead`, `releaseLessonLead`, `cancelLessonSignup`) → the
  server re-checks every stream **at once**, not within a minute (`recheckWhiteboardAccess`).
- After closing: the status says `dict.whiteboard.closedTitle` with a grey dot, and «Хранится до …» is not shown
  (title island and «⋯» sheet).

### C7. A failed read of the board is repeated — [CODE] 830f373, `lib/whiteboard-sync.ts`

Today `BoardEngine.resync()` drops a failure and waits for the next `connected`. Now `createSnapshotLoader` repeats with
a growing pause (1.5 s × 2ⁿ, at most 15 s, spread ×0.7 … ×1.3) until it succeeds; requests made during a read merge
into one more read after it. While it fails and the connection is not offline, the banner is
`banners.snapshotFailed`. Banner order: closed › snapshotFailed › locked (student) › offline. **[MOBILE]** «locked» is in the
colours of the page (nothing is wrong), the others are red. While the board may not be drawn on, a chosen drawing tool moves
the sheet, so the lit tool is the hand (`toolInForce`); the chosen one comes back with the drawing.

### C8. Pauses and time limits — [CODE] d436654, ac310e8, 4731bb8

- A failed save is repeated after `min(15 000, 2 000 × 2ⁿ)` ms, `n` = failures in a row (today: always 2 s); a success
  resets it. This changes the «after 2 s» of 94 R6.
- A hung request no longer stops the outbox. Limits: save 10 s + 1 ms per point in the batch, live chunk 5 s,
  presence 5 s, read of the board 30 s, picture upload and «Сдать» 120 s. A timeout counts as «no connection».
- A picture refused because the board is busy (`429 rateLimited` with `details.reason === "busy"`) is sent again up to
  3 times, 5 s apart, before it is taken off the sheet. `CORRECTION (101 §9)`: without a connection (`network`, `503`, a
  timeout) it is not taken off: it waits and goes by itself, as a save does.

### C9. Pictures: 60 megapixels — [CODE] 0fe917a, `inspectWhiteboardImage`

PNG or JPEG whose frame size **is readable in the header** and is at most `MAX_DECODED_PIXELS` (60 000 000). A larger one →
★ `400 boardTooManyPixels`; an unreadable size → `400 boardBadImage`. `readImageSize`
(`src/domain/solution-photo-format.ts`) is stricter now (IHDR checked, JPEG markers without a length skipped, a
second SOI / EOI / SOS before the size refused): re-port it; the file is shared with the student area.
The app's own photos are ≤ 1600 px and re-encoded, so a user does not meet this (metadata: already so).

### C10. Being on the board counts as attendance — [CODE] a8e943b, `lib/lesson-presence.ts`

Any board request of a student and his open stream (every 20 s) mark `joinedAt` and «был» once the lesson is open for
work (`deriveLessonStatus === "ACTIVE"`). A mark made by the teacher is never changed. Mock: §3.5.6.

### C11. `BoardView` gains two fields

`pageLimit` (C2) and `submitWindow` (A1). See §3.1.

---

## 3. Added

### A1. «Сдать решение» — a solution from the board

#### A1.1 What the site does — [CODE] 41e5c4b, 5916d71, 73eae8b

The student picks the tool «Сдать решение» (paper plane), drags a frame around his work, and sees «Сдать обведённое?»
with «Сдать» and «Отмена». The browser sends **only the frame** — `{ lessonId, page, box }`. The server draws a picture
of **everything seen inside it** (lines of anyone, cards, photos, grid) in its own Chromium, so a picture from
elsewhere cannot be slipped in. If exactly one number can be handed in now, it is that one. If there are several, the
AI picks the number from the picture; when it is not sure the answer is `needsChoice`, the student picks the number,
and the same frame goes again with `itemId`. From there it is the ordinary lesson submission: one photo, the usual AI
check, the usual result.

#### A1.2 Types and method

```ts
// src/api/types/board.ts
/** ★ The frame of «Сдать»: a page of the board and an area in world units (sides 16 … 6000, `parseBoardRegion`). */
export type BoardRegionInput = {
  page: number;
  box: WhiteboardBox;
  /** `LessonAssignmentItem` id: the number picked by hand after `needsChoice`. */
  itemId?: string;
};
/** ★ */
export type SubmitBoardRegionResult =
  | {
      status: "submitted";
      /** `submission.checkSkipped` (95-sync-student) is the site's `checked: false`: no AI check, the teacher will look at it. */
      submission: LessonSubmissionDto;
      number: string;
      /** The number was found by the server (no `itemId` was sent). */
      identified: boolean;
    }
  /** Not sure which number it is: the ones that can be handed in now, main part first. Nothing was stored. */
  | { status: "needsChoice"; items: { id: string; number: string; isExtra: boolean }[] };

// src/api/client.ts — BoardApi, after readImage
  /**
   * ★ `POST /board/{lessonId}/submissions` · S only (T, D → `403 unauthorized`) · hands in a framed part of the board: the
   * server draws the picture, finds the number (or answers `needsChoice`) and submits it like
   * `studentWork.submitLessonItem`. Scope `api:lesson-checks`, shared with that method; every call counts, the one with
   * `itemId` too.
   * Errors: `503 queueFull` (`retryAfterSeconds: 120`) · `429 rateLimited` · `503 checkDisabled` · `400 invalidData` ·
   * `404 itemNotFound` (not his lesson, not his number) · `409 lessonNotActive` · `400 boardEmptyArea` ·
   * `503 boardBusy` (`retryAfterSeconds: 60`) · `503 boardSnapshotFailed` · `409 boardNothingToSubmit` ·
   * `409 alreadyAccepted` (`params.number`) · `409 extraPartLocked` · `409 alreadyRunning` · `409 concurrentChange`.
   */
  submitRegion(lessonId: string, input: BoardRegionInput, opts?: Abortable): Promise<SubmitBoardRegionResult>;
```

**[DECISION] here**: the method lives in `board`, although the site's route is `/api/student/lesson-board-submissions`: its input,
its screen and its picture are the board's, and only the last step (one shared function, A1.5 step 7) belongs to
lesson submissions.

#### A1.3 When the tool is there

★ `BoardView.submitWindow: { opensAt; closesAt } | null` — null unless the caller is a **student**, the AI and the lesson
check are on (the mock's `lessonCheckAvailable`) and the lesson has a start; else `lessonOpensAt(startsAt)` and
`lessonClosesAt(lesson)` (5 min before … 20 min after, or `finishedAt`). The tool is shown while
`opensAt ≤ now < closesAt`, `now` = `correctedNow(serverNow, receivedAt, Date.now())`, re-evaluated every 30 s. The server
checks everything itself. It also works while the students are locked: it leaves nothing on the board.

#### A1.4 The interface

- **Tool**: the last button of the tool island (after a divider on a tablet), icon `send`,
  `accessibilityLabel` = `dict.whiteboard.submit.toolHint`, `testID="board-tool-submit"`. The student's island is 8
  tools, 9 with it, so 94 R26 (36 pt wide on a phone when the row does not fit) still applies.
- **Frame**: a drag of more than 3 px on screen; a dashed 2-px line `#2f9e44`, fill `rgba(47, 158, 68, .06)`, radius 6
  (`.wb-submit-area`; `BOARD_SUBMIT`, `BOARD_SUBMIT_FILL` in `board-palette.ts`). Under 16 × 16 world units nothing
  happens. The frame stays after the release. A new drag, another page or another tool removes it. A second finger or
  the palm drops the gesture. After a stylus was seen a finger pans, as with every tool.
- **Question**: a glass control island (`BoardIsland`) in the top-centre column, where the selection bar stands:
  `submit.confirm`, `Button` `primary` (`send`, `submit.send`; busy: `submit.sending` with the spinner) and `Button`
  `outline` `submit.cancel`. The site uses its dark button here; the app's main action is the mint accent —
  **[DECISION] here**.
- **CORRECTION (test people, round 3)**: the question names the number the frame is of — `m.board.submit.as` «Сдать как № 010206?» — or says why
  it cannot be handed in («№ 010206 уже принят», «уже проверяется», «не из твоих номеров», «откроется после основных»), and the main button is
  then «Выбрать номер». `submit.confirm` stays for a number that is not known. On a phone the question stands above the buttons.
  In the choice below every number has its statement and what has come of it, those not handed in yet are first.
- **Choice**: a `BottomSheet` titled `submit.chooseTitle`, `submit.chooseHint` inside `<Hint>`, one `ListRow` per number
  (`dict.common.numberSign`; `submit.extra` on the right for the extra part). A tap sends the same frame with
  `itemId`; rows are disabled while it runs. Closing the sheet keeps the frame.
- **Result**: the board's toast — `submit.done {number}`, or `submit.doneUnchecked {number}` when `submission.checkSkipped`. The
  frame and the sheet go. `["studentWork","getLiveLesson"]` and `["studentWork","getLiveLessonState", lessonId]` are
  invalidated. A failure → `submit.failed {error}` with the server's message; the frame stays, so «Сдать» can be pressed
  again. Never retried by itself (`useMutation`, no retry).
- The window closed while the tool was on → the tool falls back to `pen` (**[DECISION] here**: otherwise a finger
  would draw frames with no tool lit).

#### A1.5 How it works in the mock

The real server draws the picture, so **the screen never makes one**: it sends the frame, and an `HttpApiClient` will do
exactly that. The drawing belongs to the mock's device layer. Compared:

| Way | Verdict |
|---|---|
| `react-native-svg` `toDataURL` | no: needs a mounted `<Svg>` on a screen, races the loading of pictures, and it would make the client the author of the picture |
| no picture (a bundled sample photo) | no: the teacher would open the solution and see somebody else's photo |
| **Skia off screen on the phone, canvas 2D on web** | **[DECISION] here.** The same pair as `encode-on-white.ts` / `.web.ts`, which already runs Skia in Expo Go without a view |

`submitRegion` in `src/mock/members/board.ts`, in the site's order:

1. `requireStudent` → `queueFull` → rate limit → `checkDisabled` → `parseBoardRegion(page, box)` or `400 invalidData`.
2. The caller's participation in a `LESSON` lesson → else `404 itemNotFound`; `deriveLessonStatus` ACTIVE → else
   `409 lessonNotActive`.
3. `ctx.board.region(lessonId, page, box)`: the page's visible items whose `itemBounds` meet the frame, plus **every** TEXT
   of the page (its real size is not known; the frame cuts the rest off). Nothing meets the frame → `400 boardEmptyArea`.
4. `ctx.board.snapshotRegion(…)` → the device hook `renderBoardRegion` (below) → a local PNG, named `board.png`. `null` →
   `503 boardSnapshotFailed`. `503 boardBusy` is a code of the real server: the mock never sends
   it, the screen shows its text like any other failure.
5. Candidates: items with `canSubmitLessonItem`, not being checked, and not of a locked extra part. `itemId` given →
   it is used as is, and step 7 validates it. None → `409 boardNothingToSubmit`. One → that one, no AI.
6. Several → **the scripted recognition**. One AI slot is taken (the student's daily share first, then the school's
   lesson budget, as for a check); a refusal → `needsChoice`, not an error. Otherwise
   `identifyBoardNumber(items, box, candidates)`: it finds a number when **exactly one** candidate has its condition card
   inside the frame (the card's first line is `numberSign` of that number, in Russian or English). No card, or two →
   null → `needsChoice`. So both paths can be shown on purpose: frame the card together with the solution, or the
   handwriting alone. No randomness, no reading of the picture.
7. `accept({ user, lessonId, itemId, photos })` of ★ `src/mock/rules/lesson-submission.ts` — the body of today's
   `submitLessonItem` after the photo checks, extracted so that both ways of handing in call it (95-sync-student M17; site
   `lib/lesson-submission-accept.ts`): ownership, sweep of dead checks, `alreadyAccepted`, `extraPartLocked`,
   `alreadyRunning`, the row with its photo, the presence stamp, the AI slots, the two jobs (1 s → CHECKING, 8 s →
   verdict by rule V-L), `lesson-activity`. The picture is stored with `ctx.files.createFromUpload`, so the teacher
   opens it on the lesson page like any solution photo.

Timings: `MOCK_TIMINGS.boardSnapshotMs = 900`, `boardIdentifyMs = 1500` (`ctx.clock.sleep`; skipped when the simulated latency
is 0, as `uploadImage` does).

The hook — ★ `MockApiClientOptions.renderBoardRegion?: (request: MockBoardRegionRequest) => Promise<{ uri: string; size: number } | null>`:

```ts
/** Everything needed to draw the area; built by the pure `boardRegionRequest(items, box, imageUri)`. */
export type MockBoardRegionRequest = {
  width: number; height: number; scale: number;       // whiteboardRegionLayout(box): ×2 at most, long side ≤ 1600
  box: Box;
  images: { uri: string; x: number; y: number; w: number; h: number }[];
  texts: { text: string; x: number; y: number; w: number; size: number; color: string; card: boolean }[];
  strokes: { d: string; color: string; width: number; opacity: number }[];
};
```

Layers as on the sheet: white, the 32-unit grid (`#eef1f5`), pictures, texts, lines; each layer by `createdAt`. A card is
a white rounded box with its text; **formulas inside a card are written as their LaTeX source** ([MOBILE]: there is no
KaTeX off screen, and the picture is only looked at). Without the hook (tests) the answer is
`{ uri: mockSampleUrl("photo3"), size: 1 }`.

#### A1.6 No AI left

When the daily limit ran out the solution is accepted without a check (`CHECK_SKIPPED`, verdict UNCERTAIN; the student's own
daily share comes first). The rule is the same for photos and is specified by `95-sync-student.md` (M5–M7, M17); the
board only words the toast.

### A2. PDF of the board — [CODE] 02a13fa, 07a2421, `lib/whiteboard-archive.ts`, `app/board/[lessonId]/pdf/route.ts`

**What the user gets.** When a board closes (an hour after the lesson) the server prints it before deleting: one
landscape A4 sheet per page that has something on it, everything fitted, with the lesson's title, date and «1 / 3».
An empty board gives nothing. The file is kept for **7 days from the closing** (`whiteboardPdfExpiresAt`). Its name is
«Доска занятия 2026-12-21.pdf» (the Moscow day of the lesson).

**Who and where.** The lesson's leaders, the developer and its students; for anyone else and after 7 days it is
«занятие не найдено».

| Place (site) | In the app |
|---|---|
| «⋯» of the lesson page: «PDF доски» | `planner.lessonBoard`: a `SheetAction` of the «⋯» (icon `fileDown`, `dict.whiteboard.pdf`), after «Ответы», when `LessonBoardModel.boardPdfUntil` is set |
| a past lesson in the schedule (a button for a student, in «⋯» when there are other actions) | the sheet of that lesson — student (`schedule-lesson-sheet.tsx`) and staff (`staffActions` += `boardPdf`): `Button` `outline`, icon `fileDown`, when `boardPdfUntil` is set. **Rows do not change** |
| notification «Доска занятия «…» сохранена» → the file | the same, opens `board.pdf` |

The date («хранится до …», `whiteboard.pdfUntil`) is the site's hover text; in the app it goes into the
`accessibilityLabel` (design doc §1a).

```ts
// src/api/client.ts — BoardApi
  /**
   * ★ `GET /board/{lessonId}/pdf` · S T D · the PDF of the closed board, kept 7 days after the closing; the same people as
   * the board itself, in any phase. Scope `whiteboard-pdf` (30 / 60 s).
   * Errors: `404 lessonNotFound` (no access, no PDF, or it has expired) · `429 rateLimited`.
   */
  downloadPdf(lessonId: string): Promise<DownloadedFile>;
```

`ScheduleLessonDto.boardPdfUntil: IsoDateTime | null` ★ — set only for a lesson FINISHED by the schedule and a viewer who may
download it: the developer, an enrolled student, a teacher with `canOpenBoard`.
`LessonBoardModel.boardPdfUntil: IsoDateTime | null` ★.

### 3.1 Types — `src/api/types/board.ts` (plus the two of A1.2)

```ts
export type { Box as WhiteboardBox, WhiteboardCloseReason } from "@/domain/whiteboard";   // ★ re-exports

export type WhiteboardEvent =
  // items, state, live, presence, cursor — unchanged
  /** ✎ + reason. */
  | { type: "closed"; reason: WhiteboardCloseReason }
  /** ★ The lesson has another time: read the board page again. */
  | { type: "moved" };

export type WhiteboardConditionItem = { /* … */ /** ✎ [MOBILE] the site no longer sends it (R2). */ homeworkFile: FileRef | null };

export type BoardView = {
  // …existing fields unchanged…
  /** ★ How many pages the board may have: seats + 1, never less than it has (C2). */
  pageLimit: number;
  /** ★ A student: when solutions can be handed in from the board; null — not a student, or the check is off (A1.3). */
  submitWindow: { opensAt: IsoDateTime; closesAt: IsoDateTime } | null;
};
```

The site's internal `access` event never reaches a client and is not typed.

### 3.2 ApiClient delta

| Member | Method | |
|---|---|---|
| `board` | `submitRegion(lessonId, input, opts?)` | ★ S only |
| `board` | `downloadPdf(lessonId)` | ★ (with `submitRegion`: 7 → 9) |
| `board` | `getBoard` | ✎ `BoardView` + `pageLimit`, `submitWindow` |
| `board` | `subscribe` | ✎ `closed.reason`, `moved` |
| `board` | `applyOps` | ✎ + `403 boardLeaderOnly` for a student's card; budget caps (C5) |
| `board` | `uploadImage` | ✎ + `400 boardTooManyPixels` |
| `board` | `readImage` | ✎ a removed picture only for a leader or its author |

`API_METHOD_COUNT` + **2** from this area; `API_METHOD_TABLE` and the `qk` keys accordingly. `RATE_LIMITS`: ★
`"whiteboard-pdf": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["board.downloadPdf"] }`;
`"api:lesson-checks".methods` += `"board.submitRegion"`.

### 3.3 Error codes (`EndpointErrorCode`)

| Code ★ | HTTP | Method | Message (dict leaf) |
|---|---|---|---|
| `boardTooManyPixels` | 400 | `board.uploadImage` | `apiCommon.whiteboard.tooManyPixels` |
| `boardEmptyArea` | 400 | `board.submitRegion` | `apiStudent.lessonSubmissions.boardEmptyArea` |
| `boardNothingToSubmit` | 409 | same | `apiStudent.lessonSubmissions.boardNothingToSubmit` |
| `boardBusy` | 503, `retryAfterSeconds: 60` | same | `apiStudent.lessonSubmissions.boardBusy` |
| `boardSnapshotFailed` | 503 | same | `apiStudent.lessonSubmissions.boardSnapshotFailed` |

The site's «busy» of the board itself (too much written or read in a minute, the write queue full) is `429` with the
usual text and `reason: "busy"` → `rateLimited` with `details: { reason: "busy" }`; the mock never sends it (§4), the engine
handles it (C8).

### 3.4 Domain ports (`src/domain/`, 1:1, no React / RN)

| Site | Mobile | Exports |
|---|---|---|
| `lib/whiteboard.ts` | ✎ `whiteboard.ts` — re-port whole | ★ `WHITEBOARD_PDF_KEEP_MS`, `whiteboardPdfExpiresAt(closesAt: Date): Date`, `whiteboardPageLimit(lesson: { isOpen: boolean; capacity: number \| null; participantCount: number }): number`, `WHITEBOARD_MAX_IDS_PER_REQUEST`, `WhiteboardCloseReason`, `WHITEBOARD_REGION_MIN` (16), `WHITEBOARD_REGION_MAX` (6000), `parseBoardRegion(rawPage: unknown, rawBox: unknown): { page: number; box: Box } \| null`, `whiteboardOpHasCard(op: WhiteboardOp): boolean`, `inspectWhiteboardImage(bytes: Uint8Array): { ok: true; mime } \| { ok: false; reason: "badImage" \| "tooManyPixels" }`; ✎ `parseTextData`, `parseWhiteboardOps`, `parseLiveChunk`; ✗ `WHITEBOARD_TEXT_SIZES`. Imports `readImageSize`, `MAX_DECODED_PIXELS` from `./solution-photo-format` |
| `lib/whiteboard-budget.ts` | ★ `whiteboard-budget.ts` | the constants of C5, `WhiteboardUsage`, `EMPTY_WHITEBOARD_USAGE`, `growsWhiteboard(added)`, `fitsWhiteboardBudget(role, total, own, added)`, `whiteboardItemWeight(kind, data)`, `WhiteboardRow`, `WhiteboardPlannedCreate`, `WhiteboardPlan`, `whiteboardOpIds(ops)`, `planWhiteboardOps({ ops, rows, lessonId, role, userId, state, maxPages })` |
| `lib/whiteboard-sync.ts` | ★ `whiteboard-sync.ts` | `SnapshotOutcome`, `snapshotRetryDelay(failures, random?)`, `SnapshotLoader`, `createSnapshotLoader({ load, onFailing, setTimer?, clearTimer? })` |
| `lib/whiteboard-print-html.ts` (two pure functions) | ★ `whiteboard-region.ts` | `WHITEBOARD_REGION_MAX_SIDE` (1600), `whiteboardRegionLayout(box): { scale; width; height }`, `whiteboardPrintPages(items): number[]`; [MOBILE] `whiteboardRegionItems(items, page, box): WhiteboardItem[] \| "empty"` (the filter of the site's `renderRegion`), `whiteboardPdfFileName(startsAt: string \| null): string` (`mskDayKey`) |
| `lib/solution-photo-format.ts` | ✎ `readImageSize` | shared with the student area |
| `lib/whiteboard-select.ts` | already so | unchanged on the site |

### 3.5 Mock rules

**3.5.1 Ops** (`rules/board.ts` `applyOps`). A student's `state` op or card → `boardLeaderOnly`; `locked` only when the batch
creates something; then `planWhiteboardOps` with the rows of `whiteboardOpIds(ops)` and `maxPages` = the lesson's page limit;
then room (C5); then one transaction writes the plan. `skipped` / `taken` come from the plan. Published: items that are
visible after the batch, and `plan.removedIds`.

**3.5.2 Usage.** Counted over the lesson's rows: weight by `whiteboardItemWeight` (no stored column needed), picture bytes from
a new column `boardItems.imageBytes: number` (0 for the rest).

**3.5.3 `MockBoards` interface.**

```ts
forget(lessonId: string, change: "cancelled" | "moved"): void;              // ✎ see below
recheck(lessonId: string): void;                                            // ★ access and phase of every stream, now
region(lessonId: string, page: number, box: Box): WhiteboardItem[] | "empty";                      // ★
snapshotRegion(lessonId: string, page: number, box: Box): Promise<FileUpload | null>;              // ★
pdfUntil(lessonId: string): IsoDateTime | null;                             // ★ null when absent or expired
downloadPdf(user: MockUser, lessonId: string): Promise<DownloadedFile>;     // ★
```

- `forget(id, "cancelled")` — as today (rows deleted, streams ended) with `reason: "cancelled"`; called by
  `cascade.deleteLesson`, which also deletes the lesson's `boardPdfs` row.
- `forget(id, "moved")` — called by `planner.scheduleLesson` after the write. Rows stay. Every stream gets `moved` and is
  re-checked: still open → it goes on with the new closing time; not open → it ends with the state `closed` and **no**
  `closed` event.
- `recheck(id)` — called after `setLessonLeaders`, `takeLessonLead`, `releaseLessonLead`, `cancelLessonSignup`.
- End reasons: `closesAt` or a closed phase → `expired`; no access at the handshake or a re-check → `noAccess`. A handshake
  that finds the board upcoming or without a time → `moved`, then the state `closed`.

**3.5.4 Prune and archive.** Before a board whose phase is `closed` is deleted, and when it has at least one visible item:
upsert `boardPdfs { id: lessonId, lessonId, pageCount: whiteboardPrintPages(items).length, createdAt, expiresAt }` and create
`whiteboard-pdf` for every participant. A board that was moved ahead goes without a PDF. The same pass deletes expired
PDF rows; reads check `expiresAt > now` by themselves. `createBoards` gets `notify` in its deps.

**3.5.5 The file.** `MOCK_DOCUMENT_SAMPLES.boardPdf = { sample: "pdfShort", mimeType: "application/pdf" }`: the bundled PDF stands in for the
printed sheets ([MOBILE]: the app has no PDF writer), under the real file name.

**3.5.6 Attendance (C10).** The shared `markLessonPresence(studentId, lessonId)` (95-sync-student M13; today's `stampPresence`):
no-op unless the lesson is ACTIVE and `joinedAt` is null; one `lesson-activity` on the first mark. Called by the **member**
`board.ts` after every successful call of a student, and by a real student's stream at the handshake and every 20 s.
**Not** for the scripted participant: a fake must not mark attendance.

### 3.6 The scripted participant (`rules/board-script.ts`)

- **`text` → `card`**: a leader fake, once per board, puts the condition card of the first number of the set (order of
  `getWhiteboardConditions`) that has a condition and no card on the board yet: `{ card: true, w: 560, size: 16, color: "#1f2328" }`,
  below the page's content (its left edge, 48 units under its bottom), so that it covers nothing. No such number → a
  `walk`. `BoardScriptHost` gains `conditions(lessonId)`.
- **Laser**: after the **second** touch it must send a cursor with `laser: false` (it already does after the first). Without it
  the trail would hang until the next scene, 4–8 s later (C4).
- Its student version never creates cards. Everything else is unchanged.

### 3.7 Fixtures — `FIXTURES_REVISION` 7 → 8 (once for the whole sync)

- `boards.ts`: ✗ `wb_live_formula`. ★ `wb_live_card_010205` (Анна, page 0, at 80 × 480, «№ 010205» with its condition) and ★ two pen
  lines of **Полина** under it (`wb_live_polina_work1`, `wb_live_polina_work2`). Полина has four numbers she can hand in
  (010205, 010206, 010207, 010209): framing the card with her lines finds № 010205, framing the lines alone asks. For
  **Артём** only 010213 is left, so any frame goes there without the AI.
- ★ `boardPdfs`: `les_open_past` (3 days ago, 1 page; the student file's F7) and `les_g_unfinalized` (yesterday, 2 pages),
  `expiresAt` = the board's closing + 7 days.
- `notifications.ts`: ★ `whiteboard-pdf` for Илья and Полина (`les_open_past`, read) and for Артём, Полина, Кирилл
  (`les_g_unfinalized`), `href: "/board/{id}/pdf"`.
- `coverage.ts`: ✎ `board.open.twoPages` (no free text); ★ «a student with several numbers and a card on the board», «a PDF within
  its 7 days for a student and for a teacher».

### 3.8 Screens and navigation

| ScreenId | Roles | Route | Placement |
|---|---|---|---|
| `board.main` ✎ | S · T · D | `/board/[lessonId]` | unchanged |
| `board.pdf` ★ | S · T · D | `/board/[lessonId]/pdf` — `src/app/board/[lessonId]/pdf.tsx` | `overlay` (root stack, full screen, no dock; the edge swipe is allowed) |

- **`BoardPdfScreen`** (`src/screens/board/BoardPdfScreen.tsx`): `useQuery(["board","downloadPdf",lessonId])`, not kept after the
  screen closes. Loading → `DetailAppBar` with `dict.whiteboard.pdf` and a `Skeleton`; `404` → the 404 state of `BoardScreen`;
  another failure → `LoadFailure`; loaded → the shared `<FileViewer>` with the local file, titled `dict.whiteboard.pdf`.
  **[DECISION] here**: a screen of its own, not `openFiles` from three places, because the notification must be a link
  (the site's path is the same) and a document's local URI never travels in a URL. The two schedules and the lesson page
  navigate to the same screen.
- `NavTarget` += `{ screen: "board.pdf"; lessonId: string }`; `resolveHrefTarget("/board/{id}/pdf")` gives it for every role.
  `/board/{id}` still has no target. Back → the history, else `student.deadlines` for a student and
  `planner.lessonBoard` for staff.
- `NOTIFICATION_TYPES` += `"whiteboard-pdf"`; `NotificationParamsByType["whiteboard-pdf"] = LessonTitleParams & { startsAt?: IsoDateTime; until: IsoDateTime }`; text
  `dict.notifications.whiteboardPdf` through `notificationTextFor` (shell area).
- **`BoardScreen`** ✎: an open board stays on screen after later reads, **except** when a read says `upcoming` or
  `unscheduled` (the lesson was moved): then the waiting state replaces it. `closedByRead` becomes
  `WhiteboardCloseReason | null` (`closed` → `expired`, `404` → `noAccess`).
- **`BoardEngine`** ✎: `closed: boolean` stays, plus `closeReason: WhiteboardCloseReason | null` (first one wins) and
  `snapshotFailing: boolean`. `resync()` → `requestSnapshot()` over `createSnapshotLoader` with the injected timers. The outcome of a read:
  open → `ok`; closed or `410` → close `expired`, stop; upcoming / unscheduled → `onMoved`, stop; `404` → close `noAccess`,
  stop; `sessionExpired` → stop; anything else → retry. A refused stream (`onState` `refused`) also requests a snapshot — it
  tells why. `onMoved` → invalidate `["board","getBoard",lessonId]`.
- Time limits (C8): `withTimeout(timers, promise, ms)` in the engine and the presence model, rejecting with an error that has no
  text (the toast then falls back to `errors.generic`).

### 3.9 Texts

Dictionaries come from `npm run sync:i18n -- /home/user/web_shetya`. New leaves the app shows:
`whiteboard.{pdf,pdfUntil}`, `whiteboard.banners.{closed.expired,closed.cancelled,closed.noAccess,snapshotFailed}`,
`whiteboard.submit.{tool,toolHint,confirm,send,sending,done,doneUnchecked,chooseTitle,chooseHint,extra,cancel,failed}`,
`apiCommon.whiteboard.tooManyPixels`, `apiStudent.lessonSubmissions.board{NothingToSubmit,EmptyArea,SnapshotFailed,Busy}`,
`notifications.whiteboardPdf.{title,body}`. No new mobile strings; `m.board.a11y.textSize` is deleted.

---

## 4. Not ported

| What (site) | Why |
|---|---|
| Session cache of 30 s for live chunks and pointers (3a5ed94); access cache; write queues per board and per person; `FOR UPDATE`; `createMany` on the first open (c9a5bdf); a stream frame encoded once; the 4 MB queue of a stream; body readers and size caps (8853f39, 9f4ad4e); response compression (8ff723e) | server internals; the mock is in-process and single-threaded |
| Points per minute written / read and per 10 s live (`lib/whiteboard-traffic.ts`) | protects the server from scripts, nobody reaches it by hand. The answer (`rateLimited`, `busy`) is handled (C8) |
| Building the PDF and the area's picture in Chromium, the render queue, `pdfAttempts`, 24 hours of retries, the size caps of the PDF (`whiteboard-archive.ts`, `whiteboard-print-html.ts`, 6d50b4e, 07a2421) | server work; the mock uses a sample PDF and draws the area on the device |
| The prompt and the parsing of the model's answer (`buildIdentifyPrompt`, `parseIdentifyResponse`) | server only; the mock recognises by the card (A1.5) |
| Removing the camera's coordinates from board pictures (5abc9fb) | server; the app re-encodes every picture, so there are none |
| The `.wb-overlay` layer and `--wb-inv` (97fc1c7), view once per frame, `ResizeObserver` | a CSS problem of the site. The app draws frames and cursors in their own layers, memoises the lines and joins view changes to one frame already |
| Hover styles only for a mouse; keys, «?» and clipboard changes (`T` is gone) | no keyboard or hover on touch (93 §4) |
| «Доска не теряет номера и отметки» (c5b7c12) and `?preview=1` photos (f986adf) | these are about the **teacher's lesson page**, not the whiteboard → lessons area |
| Realtime refresh rules (`lib/dashboard-refresh.ts`) | the shell stream → shell area |

---

## 5. Checklist of mobile files

| File | Change |
|---|---|
| `src/lib/i18n/**` | `npm run sync:i18n` (§3.9; breaks R3 until the screens change) |
| `src/domain/whiteboard.ts` | re-port |
| `src/domain/whiteboard-budget.ts`, `whiteboard-sync.ts`, `whiteboard-region.ts` | ★ |
| `src/domain/whiteboard-text.ts` | ✗ |
| `src/domain/solution-photo-format.ts` | re-port `readImageSize` (shared) |
| `src/domain/notification-text.ts` | `whiteboardPdf` (shell) |
| `src/domain/index.ts` | exports |
| `src/api/types/board.ts` | §3.1, `BoardRegionInput`, `SubmitBoardRegionResult` |
| `src/api/types/student-study.ts`, `planner.ts` | `boardPdfUntil` on `ScheduleLessonDto`, `LessonBoardModel` |
| `src/api/types/shared.ts`, `primitives.ts`, `limits.ts` | codes §3.3, `NavTarget`, notification type and params, rate scopes |
| `src/api/client.ts` | §3.2 |
| `src/mock/members/board.ts` | `submitRegion`, `downloadPdf`; `inspectWhiteboardImage`; `markLessonPresence` |
| `src/mock/rules/lesson-submission.ts` | ★ shared with the student area, which writes it (`accept`, `markLessonPresence`, the AI slots) |
| `src/mock/members/planner.ts`, `student-study.ts` | `boardPdfUntil`; `ctx.board.forget(id, "moved")`, `ctx.board.recheck(id)` |
| `src/mock/rules/board.ts` | §3.5 |
| `src/mock/rules/board-identify.ts` | ★ `identifyBoardNumber`, `boardRegionRequest` (pure) |
| `src/mock/rules/board-script.ts` | §3.6 |
| `src/mock/rules/notifications.ts` | `whiteboardPdf(studentIds, lesson, until)` |
| `src/mock/rules/jobs.ts` | `boardSnapshotMs`, `boardIdentifyMs` |
| `src/mock/store/schema.ts`, `store.ts`, `cascade.ts` | table `boardPdfs` (unique `lessonId`), column `boardItems.imageBytes` |
| `src/mock/context.ts`, `MockApiClient.ts`, `assets.ts` | `forget(…, "cancelled")`, board deps, option `renderBoardRegion`, sample `boardPdf` |
| `src/mock/fixtures/{boards,notifications,coverage,index}.ts` | §3.7 |
| `src/services/board-region/render-board-region.ts`, `.web.ts` | ★ Skia off screen / canvas 2D; wired in `src/providers/services.ts` |
| `src/components/math/board-card-math.tsx` | ★; `board-math-text.tsx` ✗; `math-html.ts`, `math-styles.ts`, `index.ts` trimmed |
| `src/navigation/routes.ts`, `registry.ts`, `targets.ts` | `board.pdf` |
| `src/app/board/[lessonId]/pdf.tsx`, `src/app/_layout.tsx` | ★ route and its screen options |
| `src/screens/board/BoardScreen.tsx`, `BoardPdfScreen.tsx` ★ | §3.8 |
| `src/screens/board/board-room.tsx` | no text; «Сдать»; page limit; reasons; `onMoved` |
| `src/screens/board/board-pointer.ts` | tool `submit`, gesture `submitArea`; ✗ text; `releaseLaser`; hits per frame |
| `src/screens/board/board-engine.ts`, `use-board-sync.ts` | loader, growing pause, time limits, busy pictures, reason, `moved`, `marqueeHits`, `submitFrame` |
| `src/screens/board/board-presence.ts` | C4, 5 s limit |
| `src/screens/board/board-logic.ts` | `boardBanner` → `{ kind: "closed"; reason } \| "snapshotFailed" \| "locked" \| "offline"`; `saveRetryDelay(failures)`; `submitWindowOpen(window, now)`; time constants; ✗ `RETRY_MS` |
| `src/screens/board/board-canvas.tsx`, `board-palette.ts` | hit boxes, the frame, plain old text, `BoardCardMath` |
| `src/screens/board/board-islands.tsx`, `board-menu-sheet.tsx`, `board-selection-bar.tsx`, `board-conditions-sheet.tsx` | tools, page limit, closed state, no edit, `noCondition` |
| `src/screens/board/board-submit-bar.tsx`, `board-submit-sheet.tsx`, `use-board-submit.ts` | ★ the question, the choice, the mutation |
| `src/screens/board/board-text-sheet.tsx`, `board-text-width.ts` | ✗ |
| `src/screens/student/study/schedule-lesson-sheet.tsx`, `src/screens/planner/schedule/schedule-logic.ts` and its sheet, `src/screens/planner/PlannerLessonBoardScreen.tsx` | «PDF доски» (student, planner) |
| `src/i18n/mobile/board.ts` | ✗ `a11y.textSize` |
| `docs/design/glass-over-paper.md` | §5 / §7: no `type` tool, `send` («Сдать»), nine tools instead of ten |
| `docs/foundation.md`, `CLAUDE.md` | `BoardMathText` → `BoardCardMath`; `whiteboard-text` gone; methods, `board.pdf`, the board's retry pause 2 → 15 s, revision 8 |

---

## 6. Tests to write

Ported from the site (`/home/user/web_shetya/tests`):

| Site test | Mobile |
|---|---|
| `whiteboard.test.ts` | `tests/whiteboard.test.ts` ✎: text only as a card, `whiteboardOpHasCard`, a cancel without points, `inspectWhiteboardImage` (60 Mpx, hidden sizes) |
| `whiteboard-select.test.ts` | ✎ the text sample is a card |
| `whiteboard-budget.test.ts` | ★ `tests/whiteboard-budget.test.ts`, all 8 cases |
| `whiteboard-sync.test.ts` | ★ `tests/whiteboard-sync.test.ts`, all 5 cases |
| `lesson-board-submit.test.ts` | ★ `tests/whiteboard-region.test.ts`: `whiteboardRegionLayout`, `parseBoardRegion` (not the prompt, not the HTML) |
| `whiteboard-print-html.test.ts` | into the same file: `whiteboardPrintPages`, `whiteboardPdfExpiresAt`, `whiteboardPageLimit` |
| `lesson-presence.test.ts` | the board's part (calls and the stream mark presence, a fake does not) in `tests/mock-board-access.test.ts` |
| `whiteboard.integration.ts` | the rules, not the locks → `tests/mock-board-ops.test.ts` |
| `whiteboard-overlay`, `-realtime`, `-traffic` | not ported (§4) |

New or changed in the app:

- ★ `tests/mock-board-submit.test.ts`: one number → no AI slot spent; several with the card in the frame → that number; the
  handwriting alone or two cards → `needsChoice`, nothing stored; then `itemId` → submitted; the budget exhausted →
  `needsChoice`; an empty frame, a frame under 16 or over 6000, a foreign lesson, a lesson that is not on, AI off,
  nothing left; the extra part locked; works while locked; a teacher → 403; the hourly limit is shared with `submitLessonItem`; the photo is
  readable by the teacher; the check ends by rule V-L; the hook answers null → `boardSnapshotFailed`.
- `tests/mock-board-ops.test.ts` ✎: a student's card → `boardLeaderOnly`; a free text → `invalidData`; an old one is deleted
  but not moved; the page limit (9 on `les_live`); moving on a full board passes; erased rows older than 2 minutes make
  room; a repeated create costs nothing.
- `tests/mock-board-images.test.ts` ✎: **the samples need a real header** (a bare signature is now `boardBadImage`);
  `boardTooManyPixels`; a retry on a full board resolves; a removed picture for its author, a leader and another student.
- `tests/mock-board-stream.test.ts` ✎: the three reasons; `moved` with the board still open and no longer open; `recheck` ends the
  stream of a co-leader who left at once.
- ★ `tests/mock-board-pdf.test.ts`: closing makes the row and the notifications; an empty board does not; a moved board does not;
  404 for strangers and after 7 days; `boardPdfUntil` in both schedules and on the lesson page; deleting the lesson
  deletes it.
- `tests/mock-board-script.test.ts` ✎: one card per board, never by a student; every laser touch is released; the fake marks no
  attendance.
- `tests/board-engine.test.ts` ✎: pauses 2, 4, 8, 15 s and the reset; a hung save times out and is sent again; a read that fails
  repeats and raises the banner; 404 → `noAccess`, `cancelled` is not overwritten; a busy picture is sent again 3 times.
- `tests/board-presence.test.ts` ✎: a held trail does not fade; the release fades from the start; 15 s without points; 600 points; a new
  touch releases the old one.
- `tests/board-logic.test.ts` ✎: banner order; `submitWindowOpen`; `toolButtonWidth` for 8 and 9 tools at 375 and 390; ✗
  `boardTextWidth`.
- `tests/shell-routes.test.ts`, `tests/contract-drift.test.ts` ✎: `board.pdf`, the target of `/board/{id}/pdf`, the counts.
- On the web export, light and dark, at 375 and 1024: the frame with the question; the choice; the selection with outlined
  items; each closed banner; the PDF screen.

---

## 7. Open question for the owner

**Q1. «Открыть PDF» and «Картинку на доску» in «Условие».** On the site (19.12.2026) «Условие» only puts the card with the text.
On 22.12.2026 the owner kept these two actions in the app as the replacement of «Страница из PDF» (94 §9.2) — a feature the
site has dropped since. This file **keeps them**: that answer is the later one and is about the app. To follow the
site instead: delete `homeworkFile` from `WhiteboardConditionItem` and `conditions()`, `conditionFileKind`, `prepareBoardImage`,
`putConditionImage`, `openConditionPdf`, `m.board.conditions.*`; a row of the sheet then puts the card with one tap.

## 8. What this file supersedes

`93-sync-whiteboard.md`: §3.6.2 (caps, «capped 30»), §3.6.3 (the order in `uploadImage`; `readImage` of removed pictures), §3.6.4 (prune
without a PDF; `forget`), §3.6.6 scene 4, §3.8.5 (retry after 2 s, closing), §3.8.8 whole, the `text` tool in §3.8.3, `openPdf` as a
stand-in in §4. `94-sync-contract.md`: R6 («after 2 s» → 2 … 15 s), R26 («ten tools» → nine; the 36-pt rule stays), R29 (the
site has no «Страница из PDF» either), §3 (codes added), §4 («`/board/{id}` has no `NavTarget`» stays; `/board/{id}/pdf` has
one).

---

## 9. Added by the completeness pass (the number 7 is taken)

1. **A closed session closes the board too** [CODE `16446ad`, `c8d74f6`;
   `app/api/lesson-boards/[lessonId]/events/route.ts` `isSessionAlive`]. The re-check of a stream (every minute and
   after `recheck`) looks at **that very sign-in** as well as at the access: signed out, or the password changed or
   reset elsewhere → `closed` with the reason `noAccess`. C6 names only the lost access. Mock: `recheck(lessonId)` and
   the minute sweep treat a stream whose session is gone as «no access». In the app the person normally does not see
   the banner: the next call answers `401 sessionExpired`, which signs out centrally. Test in
   `mock-board-stream.test.ts`: the session row of an open stream is deleted → after a minute of mock time the stream
   ends with `noAccess`.
2. **Nothing else** of this area was found uncovered. Re-checked against `02a13fa`, `1cc3d21`, `41e5c4b`, `5916d71`,
   `0fe917a`, `830f373`, `a8e943b`, `ac310e8`, `97fc1c7`, `d436654`, `16446ad`, `4731bb8`.
