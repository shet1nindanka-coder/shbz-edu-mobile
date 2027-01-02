# 101 — sync, the lesson whiteboard (site `353c6d2b..83601d6b`)

Scope: themes 1, 2 and 3 of the delta — A4 sheets, named sheets, who follows whom — and nothing else. Site paths are relative to the
site repo at `83601d6b`, app paths to this repo. «wb.*» = `dict.whiteboard.*`, «ac.*» = `dict.apiCommon.whiteboard.*`, «m.*» = `m.board.*`.

Markers: ★ new · ✎ changed · ✗ removed · = unchanged · **[MOBILE]** the app's own form.

Site commits of the scope: `fd889cee` `3d41f014` (A4), `22f4593b` `51a2d4bb` (who follows, undo by sheet, free place for a card), `0f9a6038`
`7e5218df` (named sheets), `7d603889` (a focus ring, web only). Of the app this replaces 93-sync-whiteboard §3.8.3 (grid, pages), §3.8.4
(pan and zoom), §3.8.6 (follow); 95-sync-whiteboard A1.5 (grid of the picture), C2 (page limit); 94 R6 only where it names `pageCount`.

**CORRECTIONS of the contract** (`101-sync-contract.md` rules where the two differ) stand in the sections below as «CORRECTION (101 Rn)».

**In one paragraph.** A page of the board is one portrait A4 sheet, 840 × 1188 units (4 to a millimetre), 5 mm grid, white, on a grey desk.
Nothing is drawn, moved or looked at beside it. It opens at full width from its first line. Up to 30 sheets, a pupil adds them too; the server
gives the number. In a group every pupil has a sheet with his name; on another pupil's one he only watches. The teacher who turns sheets takes
along those who have not chosen a sheet or begun to work on one; the others are told where he is.

**Owner decisions of the delta** (01.01.2027; binding):

| # | Decision | Lands in |
|---|---|---|
| O1 | «Строгость экзамена»: an A4 sheet, not an endless field; do not bring the endless one back | §2.1, §2.2 |
| O2 | It opens at full width from the first line; the percent button is «Лист целиком / Во всю ширину» | §2.2 |
| O3 | Up to 30 sheets at any lesson; a pupil adds them too (10 each, the last five are the leader's) | §2.4, §3.5 |
| O4 | At a lesson of several pupils the sheets have names; only he and the leaders write on his. Cancels «рисуют все» of 15.12.2026 | §2.4 – §2.6, §3.5 |
| O5 | The app's two answers stand: tool buttons of a phone may be 36 pt wide; no «Страница из PDF» | — |

**What the test people had decided** (`docs/qa`), against this delta:

| Round | Decision | Now |
|---|---|---|
| 3 | While a pupil writes the sheet stands; «К учителю» brings him back | holds, §2.6; the button moves over the tools, §2.5 |
| 3 | «Буквы меньше муравья»: on a phone the followed sheet is shown at a readable scale and moves only for a line or the laser | **superseded by O2**: a pupil follows from the first second, so a readable scale for him would mean that it never opens at full width. The whole width of A4 is in the window, so it stands still by itself. What is small is opened by a tap, §2.3 and Q1 |
| 3 | Back on the board: the same page, place, scale; «Отменить» works | holds, by sheet, §2.8 |
| 3 | A leader's new or empty page puts the pen in the hand | holds, for a pupil's new sheet as well |
| 3, 10 | «Открыта до 18:10, потом PDF в расписании» instead of «Хранится до» | the site says it itself now: its words, §4 |
| 6 | The tablet is turned: what was seen is seen, turned back it stands as it stood | holds in another form, §2.2 |
| 3, 10 | A card goes on clean paper, never under the window of a call | holds, §2.3 |
| 10 | After a card: selected, «Выбрать» in the hand («как на сайте») | the site keeps the pen now, so does the app — what Игорь had asked for |
| 8 | A pressed tool says its name for 3 s; «все видят, что ты пишешь» once | hold; the words of the second change, §4.3 |

---

## 1. Removed

| What | Where in the app | In its place |
|---|---|---|
| Endless page: `EMPTY_PAGE_VIEW`, `GRID_STEP` 32, `CARD_MIN_WIDTH` and the narrow card | `board-logic.ts` l.26, 70; `board-places.ts`; `board-canvas.tsx` l.71 | `SHEET`, `SHEET_CELL` 20; a card is always 560 wide |
| `whiteboardPageLimit`, `fitView`, `WHITEBOARD_MIN_SCALE`, `WHITEBOARD_MAX_SCALE`, `WHITEBOARD_REGION_MAX` | `src/domain/whiteboard.ts` | §3.1 |
| `BoardView.pageLimit`; `pageCount` in the `state` op, in `BoardEngine.sendState`, in `ClientOp` | `src/api/types/board.ts` l.104, `board-logic.ts` l.90, `board-engine.ts` l.737 | `whiteboardPagesFor(role, owners)`; `board.addPage` |
| `maxPages` of `planWhiteboardOps`, `pageLimitOf` | `whiteboard-budget.ts`, `rules/board.ts` l.364 | the plan only skips what is past the sheets there are |
| Readable follow of a phone: `readableScale`, `readableView`, `followedView`, `firstView`, `Focus`, `along`, `wholeCard`, `shownBy` | `board-places.ts` l.15 – 158 | `followSheetView`, `wideSheetView` (1:1) |
| `SheetPlace` with its middle, `seenPlace`, `wholeView`, `viewAfterResize`, `conditionCardWidth`, `freeCardPlace` | `board-places.ts` | §2.2, §2.3 |
| `BoardFollow.onPoint`, `LastPoint`, the two subscriptions to lasers and lines in `use-board-presence.ts` | `board-follow.ts` | nothing: the sheet does not go after a pen |
| «Показать всё»: `fitToContent`, `allTop`, `writtenOn` as a view | `board-room.tsx` l.487 | `toggleWholeSheet` |
| «К учителю» under the islands and the row kept free for it on a phone (`roomTop + 44 + gap`) | `board-islands.tsx` `BoardToTeacher`, `board-room.tsx` l.340; `BOARD_WAY_BACK` in `lesson-call/window-logic.ts` l.99 | the notes over the tools, §2.5 |
| A student's fallback to the teacher when the one he followed has left | `followAfterMembers` | follows nobody, the sheet stays |
| «The first touch of a tool stops following» | `board-pointer.ts` l.317 | work done stops it, §2.3 |

Not removed: «Картинку на доску», «Открыть PDF» (96 R29), «Мои номера», the named question of «Сдать», the outcome on the board, the tap that
says whose a thing is.

---

## 2. Changed

### 2.1 The sheet — `board-canvas.tsx`, `board-palette.ts`, `BoardScreen.tsx`

**CORRECTION (101 R2, R3, R4)** to the table: the desk is of the app's own kit, light `lightColors.soft2` `#eceef0`, dark `darkColors.pageBg` `#0b0c0e` — on `#1b1f27` the dark islands cannot be told from it. Ring and shadow (`theme.shadows.card`) in the light theme
alone. A line of the grid is 1 pt from a cell of 12 pt on, below it a hairline. ★ A strip of the desk as high as the safe area lies over the paper, under the islands.

| Layer, from below | Target |
|---|---|
| desk | the whole window, ★ `BOARD_DESK` `#e4e8ee` / dark `#1b1f27` (site `--wb-desk`). `BoardRoom` root and `LoadingSheet` too (today white) |
| paper | `BOARD_SHEET` white in both themes, 1 px ring `rgba(15,23,42,.10)`, shadow `0 10 30 rgba(15,23,42,.14)` |
| grid | 5 mm = `SHEET_CELL × scale`, 1 px at any scale, `#e3e8ef`, only on the paper; «Клетка» switches it |
| ★ name | named boards only: right 16, top 6 board units, 14 / 600, `#868e96` (board data, no font scaling); never pressed |
| pictures · cards · lines · drafts of the others · own line · laser | in this order, as today |
| frames (selection, marquee, hits, «Сдать»), cursors | over everything, **not** cut by the paper |

**Clipping.** One `<View overflow: hidden>` whose rectangle is the sheet **intersected with the window**, holding grid … laser; inside it each
`<Svg>` stays window-sized and is shifted back by the corner of that view. Never a view or an `Svg` of the sheet's own size: at 600 % it
would be 5040 × 7128 pt, and `react-native-svg` draws into a bitmap of its own size. The paper is a plain view, its rectangle cut to
the window + 48. `worldTransform` is unchanged.

Accessible name of the sheet: `wb.sheets.pageLabel` when named, else `wb.actions.pageLabel` (today «Лист доски»).

### 2.2 The view — `board-view.ts`, `board-room.tsx`

`BoardViewStore.setView` passes every view through `clampSheetView`; no other way to set one (the site: «мимо него вид не ставь»).

**Insets.** The site's are constants for its own islands; the app gives its own: `ViewportSize` gets ★ `insets?: { top, bottom, side }`
([MOBILE], the one change in the ported file: `insetsOf = (size) => size.insets ?? …`). `safe` = safe area, `gap` = 8 on a phone, 12 on a
tablet; islands 52 high, a row of colours 44.

| | phone | tablet |
|---|---|---|
| `top` | `safe.top + gap + 52 + gap` | the same |
| `bottom` | `safe.bottom + gap + 52 + 8 + 44 + gap` (tools and ONE row of colours, whatever tool is in the hand: the sheet does not jump with the tool) | the same |
| `bottom`, **low** window (`height − safe ≤ 480`: a small Android window) | `safe.bottom + gap + 52 + gap` | — |
| `side` | `gap` — the edge of the islands | the same |
| `below` | measured: what the column over the tools takes **more** than `bottom` (notes, a second row of shapes, widths in a third row under 375 pt) | the same |

Checked with the ported functions:

| Window (safe top / bottom) | `top` / `bottom` | whole | full width | units in the room at full width |
|---|---|---|---|---|
| 402 × 874 (62 / 34) | 130 / 154 | 0.46 | 0.46 — the same view | the whole sheet |
| 375 × 667 (20 / 0) | 88 / 120 | 0.39 | 0.43 | 1074 |
| 320 × 568 (20 / 0) | 88 / 120 | 0.30 | 0.36 | 995 |
| 405 × 1180, half an iPad | 92 / 140 | 0.46 | 0.46 — the same | the whole sheet |
| 820 × 1180 (24 / 20) | 100 / 148 | 0.78 | 0.95 | 984 |
| 1180 × 820 | 100 / 148 | 0.48 | 1.00 | 572 |
| 1376 × 1032 | 100 / 148 | 0.66 | 1.00 | 784 |
| 405 × 470, low | 92 / 68 | 0.26 | 0.46 | 669 |

- **CORRECTION (101 §3.3)**: `below` is the notes and the rows beyond the first whatever tool is in the hand, and the sheet has an `above` as well.
- `below` only lets the sheet scroll further; when it grows or shrinks the sheet does not move by itself. Measured with `onLayout` of the bottom
  column; the name of a tool (3 s) is not part of it.
- **The window of a call changes no inset.** It floats; it keeps off the islands and off the notes (§2.5), and what is put on the sheet keeps off it (§2.3).
- **Opens** (`showPage`): what the one he follows sees → the place this sheet was left at in this run of the app (round 3) → `wideSheetView`.
- **Percent button** (`BoardZoomPercent`, the row in «⋯»): `isWholeSheet(view) ? wideSheetView : wholeSheetView`, stops following. Its words:
  `wb.actions.fitWidth` while the sheet is whole and full width is another view, else `wb.actions.fit`. Where both are one view (tall phones)
  and the sheet already stands so, the row is disabled with `m.menu.wholeAlready`: «нажал — ничего» was a complaint of round 3.
- **Turned or split** (`setSize`): `resizeSheetView(seen.view, seen.size, now)` — full width stays full width, whole stays whole, an own scale stays, the
  top line stays. Always from what the viewer has last **done** (`seen = { view, size }`), never from the view of the window between: a sheet at full
  width is «whole» in half an iPad, and a chain of two resizes brought it back whole (tried). So turned back it stands as it stood. [MOBILE] then the
  newest thing that was wholly in sight is brought back with `showSheetPart` if it is not (`newestInSight`, §3.2): at full width an iPad on its side shows
  572 units of 984, and a solution in the lower half was «gone» (round 6). Who follows — `follow.viewOn(page)` first. While a finger is on
  the sheet only the clamp is applied, as today.

### 2.3 The hand — `board-pointer.ts`

`world` = point on the sheet; «beside» = `!isOnSheet(world)`. A mouse counts as a pen. «Following» — the column for a **student**; a leader is led by nobody.

| Input | On the sheet | Beside it | Following |
|---|---|---|---|
| Pen, marker | draws; every point `clampToSheet(…, SHEET_BLEED)`, the paper cuts the line | **moves the sheet** (pan), nothing is written | on release: stays here. Beside: as a pan |
| Shape | the far corner `clampToSheet`; taken only while `fitsSheet(strokeBounds(points))` | moves the sheet | on release: stays here |
| Eraser | rubs out | rubs out too (ends of lines lie in the bleed) | stays if it has rubbed something out |
| «Выбрать», his own item or inside the selection | moves it, `clampShift(box at the start, dx, dy)` | the same | stays if it has moved |
| «Выбрать», the corner | scale from the upper left, `min(pulled, maxSheetScale(box))`, never under 0.05 | the same | stays if it has moved |
| «Выбрать», empty paper | marquee | marquee | stays if it was drawn; an empty tap does not count |
| «Сдать» | frame round the whole way of the finger (round 3), shown and sent as `sheetPart(box)` | may begin there | taking the tool already stays; `submitBusy` as today |
| Laser | points | points | never |
| «Двигать», a finger after a stylus was seen | pan | pan | stops following the view, the sheet may still change with the teacher |
| Two fingers | pinch and pan round their middle, clamped | the same | the same |
| Percent, +, − | — | — | the same |
| «Фото» pressed, a copy made | — | — | stays here |

- **A pinch in the middle of a stroke**: a finger's line, a shape, a marquee, a frame is dropped (the others get `cancel`); an erase, a move and a scale are
  finished; then the pinch. A line of a **stylus** goes on, the second touch is a palm. Nothing counts as work done.
- **Cut by the system**: as today, and it does not count as work.
- ★ `BoardPointer.working` — a gesture other than pan, pinch and laser. While it is true the sheet under the hand is never changed or moved (§2.6).
  ★ `host.workDone()` on release when `leavesWork(gesture) && !cancelled` (port both functions 1:1); ★ `host.released()` after every gesture — the call waits for it.
- `toolInForce(chosen, { submit, draw, foreign })`: on another pupil's sheet a drawing tool **and «Сдать»** are the hand; the chosen one is back on
  his own sheet. «Сдать» stays in the row there, grey (today it only comes and goes with the lesson).
- **A new sheet right after a turn** does nothing for 600 ms (`PAGE_TAP_GUARD_MS`): «+» comes to stand where «›» was, and a sheet cannot be deleted.
- [MOBILE] A tap that did not move on a condition card opens it large (`BoardCardSheet`) with «Двигать» too, not with «Выбрать» alone: on a phone the text
  of a card is 7 pt at full width, and on a sheet that may only be watched the hand is the only tool (Q1).
  **CORRECTION (101 R6, R7)**: with «Двигать» for both roles — a leader on a phone cannot read it either —, with «Выбрать» for a pupil as today; the text is 5–7 pt, since a card is set in 14 / 28 as on the site (Q2 is taken).

Selection bar: «Крупнее» = `min(1.25, maxSheetScale(box))`, 1 → nothing; a change that changes nothing (a card's size is whole) makes no undo entry. Copy:
`copyShift(union of boundsOf, 24)`, so `BoardEngine.cloneItems` takes `{ dx, dy }`.

**What is put on the sheet**

| | Target |
|---|---|
| Condition card | `{ x: 40, y: 20, w: 560, size: 16 }` → `placeCardOnSheet(card, box, taken, sheetTopLine(view))` → the page scrolls by `showSheetPart`. Placed at once by the **estimated** height (`estimateMathHeight`, as today) and once more when it is measured (`viewStore.textSize`), as the site does after its layout; a second place is an `update`, not an undo entry |
| `taken` [MOBILE] | everything on the sheet by `boundsOf` **and** the window of a call or its strip in board units (`callWindow()`) |
| Zoomed in so far that 560 + 2 cells do not fit across [MOBILE] | the sheet goes to full width first |
| In the hand afterwards | the tool he had; nothing is selected (✎ today «Выбрать» with the card selected) |
| Picture | ★ `placeImageOnSheet`, §3.2: 70 % of the visible part of the sheet; its middle when nothing is there, else the first free band, else the middle; then `fitImageOnSheet`, `showSheetPart` |
| Which sheet | the one «Фото» was pressed on (`photoPage`): called away meanwhile, he comes back to it with the picture. The visible part is read after that sheet is shown. The same for «Картинку на доску», which downloads first. `canDrawOnSheet(…, photoPage)` is asked again |
| «Условие на доску» | the numbers of the pupil whose sheet is open come first: `lessonConditions(groups, owners[page]?.id)`; each number once, as today |

### 2.4 The top islands — `board-islands.tsx`, `board-menu-sheet.tsx`

`named = sheetNames(owners, pageCount, wb.sheets.common) !== null` — a board of a group. Every width below was added up with the kit's sizes.

| | One to one | Group |
|---|---|---|
| **Phone, tablet < 900** | `‹` `2 / 5` `›` `⋯`; on the last sheet **«+» stands in the place of «›»** for both roles | `Полина З. ▾` `⋯`; no arrows on a phone (a tablet keeps them) |
| … a tablet < 900 has before them | people · the eye, lit or not, without words (the notes of §2.5 say the rest) | the same |
| **Tablet ≥ 900** | people · follow · `‹ 2 / 5 ›` · `+` · leader: lock, bin · `⋯` | people · «Мой лист» (student) · follow · `‹ Полина З. ▾ ›` · `+` · leader: lock, bin · `⋯` |

**CORRECTION (101 R12, R13)**: under 350 pt back, undo and redo are 36 wide — today the two islands of a 320 phone lie on each other by 14 pt —, so the sheet button has 122 there, not 98. Of a name that does not fit the « · 2» is never cut. All sums: 101-sync-contract §6.

- The sheet button: name in `captionStrong`, one line, `chevronDown`; `flexShrink: 1`, at most 190 pt, 150 under 1024, and on a phone what is left of the row
  (153 at 375 pt, 98 at 320); spoken `wb.sheets.pageLabel`; ★ `testID="board-sheets"`.
- «Мой лист» (`wb.sheets.mine`, `testID="board-mine"`): lit while he is on one; leads to the **last** of his sheets he was on, else the first; disabled when he has none.
- Follow on a tablet ≥ 900, student (today the eye with the round of the teacher in it, lit — stays so while he follows):

| State (§2.6) | Button |
|---|---|
| follows | lit eye + round of the teacher, name `wb.follow.off` + his name (round 8) |
| does not, teacher on **this** sheet | eye + `wb.follow.goShort` |
| does not, teacher on **another** sheet (`teacherAway`: follows nobody, `teacherPage ≠ page`, a leader is on the board) | `wb.follow.teacherAt` / named `wb.sheets.teacherAt`, `forward` after it, filled `segBg`; named and under 1180 pt `wb.follow.goShort`. Spoken «{where}. {wb.follow.go}» |
| no leader on the board | eye alone |

- `+`: `canAdd = !closed && canDrawOnWhiteboard(role, state) && !adding && pageCount < whiteboardPagesFor(role, owners)`; a spinner while it is on its way; at the limit its
  name is `wb.actions.pagesLimit` with that limit (30, a pupil 25).
- «⋯» of a compact layout: «Новый лист» for **both** roles; a leader also lock and «Очистить лист». People, follow, «Мои номера», the grid stay.
- Title island: `wb.keptUntil` from 1100 pt on. Head of «⋯»: `wb.keptUntilFull` (✎ m.openUntil*).
- Undo and redo are grey by the **open sheet** (`snapshot.undo` / `.redo` count it alone).
- Question of the bin: `wb.sheets.clearTitle` with the name, else `wb.actions.clearTitle`.

**The list of sheets** — ★ `board-sheets-sheet.tsx`, one component: on a phone a sheet from below, on a tablet `place="topRight"`.

| Part | Content |
|---|---|
| title | `wb.sheets.title` |
| rows (scroll; 48 pt, the look of a row of «⋯») | number, muted, tabular, in a column of 28 · name · on the right the rounds of who is there now, 3 at most, then `+N` · the open one is filled |
| footer (never scrolls) | «Новый лист» (`wb.actions.addPage`); ─; leader, not closed: «Все ко мне» (`wb.sheets.callToMe`, `eye`), «Все по своим листам» (`wb.sheets.callToOwn`, `pen`) |

Rounds: everybody but the viewer, a person once — by the device on which he turned a page last (`pageAt`); one who has not told his sheet stands nowhere. A row speaks
`wb.sheets.pageLabel` and, if somebody is there, `. ` + `wb.sheets.here`. It opens with the current row in sight and closes with a choice. «Новый лист» that cannot be
pressed has the limit as its reason; a locked board has its banner. testIDs `board-sheet-<n>`, `board-add-page`, `board-call-me`, `board-call-own`.

### 2.5 The notes over the tools — ★ `board-notes.tsx`

One wrapping row over the colours, in the middle; glass islands 44 high, gap 8. Bottom column from below: tools · colours **or** «Обведи решение рамкой» · notes · the name of
a pressed tool. On the site it is the place of these lines; in the app it also frees the first line of the sheet, on which «К учителю» lay.

| Note | When | Layout |
|---|---|---|
| `wb.sheets.watchOnly` and in the same island «Мой лист →» | another pupil's sheet is open | every one |
| «Мой лист →» | he has a sheet and another one, not a foreign one, is open | compact |
| «Учитель на листе 3 →» / «Учитель на листе «Полина З.» →» | `teacherAway` | compact |
| `wb.follow.goShort`, `eye` | he follows nobody, the teacher is on the board and on this sheet ([MOBILE], round 3: one press back) | compact |

`wb.sheets.watchOnly` is the state, never a `<Hint>`, and is announced. The two that lead to the teacher go while there is no stream (as today); «Мой лист» works offline.
The rules «not while something is selected or framed» fall: they were for the one row at the top.

**CORRECTION (101 R10)**: two rows at most. «Здесь можно только смотреть» with its button is 317 wide: under 350 pt it is two islands, and the note of the teacher is `goShort` there. On a tablet whose zoom stands one row higher the notes are at most `available − 2 × (zoom + 8)` wide.

**The window of a call.** The row is published beside `setBoardBar`: ★ `setBoardNotes(rect | null)` / `useBoardNotes()` in `src/services/call/beside-board.ts`. `freeArea` of
`lesson-call/window-logic.ts` takes it as a `FooterBlock` (`blocks: onBoard ? notes : footers`, `floorAt` does the rest): the window or its strip goes up by the row where the two meet and
comes back. `BOARD_WAY_BACK` goes, so at the top a phone has 52 pt more.
**CORRECTION (101 R11)**: both sides are written by A2; `setBoardNotes` / `useBoardNotes` by SHARED.

### 2.6 Who follows whom — `board-follow.ts`

A student is in one of four states. `following`: `"leaders" | userId | null`; ★ `stays`: he has chosen a sheet or done something on it.

| | F — follows | S — has scrolled | O — at his own sheet | M — watches a member |
|---|---|---|---|---|
| `following` / `stays` | leaders / no | null / no | null / yes | userId / yes once it has changed his sheet |
| he turns, takes a row, «Мой лист», his new sheet | → O there | → O there | O there | → O there |
| work done, «Фото», «Сдать» taken, copy (§2.3) | → O here | → O here | O | → O here |
| pan, pinch, zoom, percent | → S | S | O | follows nobody, `stays` as it was |
| the teacher turns (`state`, `teacherPage` changed) | goes along | **goes along** | stays; the note says where he is | stays |
| … while he draws | finishes → O here | finishes → O here | O | M |
| a leader's view, this sheet | the same part, `followSheetView(sheetPart(view))`; not while he draws | — | — | only of his member |
| the **guide's** view, another sheet | goes there | — | — | only of his member |
| «Все ко мне» | F, there; toast `calledToTeacher` if it was another sheet | → F | → F | → F |
| «Все по своим листам» | → O at his last own sheet, toast `calledToOwn` if it was another; he has none — nothing | the same | the same | the same |
| presses follow or «К учителю» | → O here | → F at once at his place | → F | → F |
| taps a person | → M, at once what he sees; a leader → F (round 3) | the same | the same | the same one: nobody |
| the one he watches leaves | (F stays F) | — | — | nobody; the sheet stays |

- **Guide** — the device of a leader that turned or called last (`clientId` of the `state` / `guide` of the `call`). Sheets are changed only after it; unknown or gone — any leader. Two
  leaders, or the laptop and the iPad of one, do not pull pupils to and fro. `lastViews` is therefore keyed by `clientId` with the `userId` inside (today by person).
- **A call in the middle of a stroke** waits for `host.released()` and is then answered; a newer one replaces it; it never fires after a later gesture. A pinch is no stroke: the call
  is answered at its end. **CORRECTION (101 §18, 1 – 7)**: a pinch, a scroll, a resting finger are not waited for at all (the site's `isWorking`); what is asked of the sheet in the middle of a stroke — not a call alone —
  waits for its end; the sheet a board opens at, two devices of one teacher, a late answer of `getBoard`: `101-sync-contract` §5. **CORRECTION 2**: unknown or gone — only to the sheet the board names (rule 1 there).
- `state` events are applied in the order of the server, **the own echo too**; `pageCount` and the longer `owners` never shrink (an event that has overtaken the answer to «Новый лист»).
  Today `handleEvent` drops the own echo of every type.
- «Учитель на листе …» reads `state.teacherPage`. So a **leader** announces each change of his sheet, also one made by following a pupil, and reports no view before the first
  state of the server (a kept answer would lead the class to an old sheet). He follows on while he marks on the sheet of the pupil he watches.
- «Все ко мне» first announces his sheet if the board knows another one, then `callStudents`.
- `BoardFollow` stays a store without React. Host: `page`, `pageCount`, `owners`, `working`, `setPage`, `announce`, `remember(own | null)`, `say("toTeacher" | "toOwn")`, `viewOf(part)`.

**Which sheet a board opens at** (`openingPage`), first that applies:

| Student | Leader |
|---|---|
| a frame whose answer came after he had left (`board-answer`): its sheet, O | — |
| left in this run of the app as O: that sheet, O; as F, S or M: `teacherPage`, as F or S | the sheet he left |
| ★ own sheet on this device (`whiteboard-own-page`): that sheet, O | — |
| `teacherPage`, F | `teacherPage` (today sheet 1); a newer one of the first server state moves him |

An own sheet the kept answer does not know yet (`page ≥ pageCount`) waits for the first state of the server; not there either — F. Written at each → O with a sheet that is not foreign,
erased by «К учителю», **not** by «Все ко мне». One record for the last board; a sign-out erases it (`forgetParkedBoards`). The storage of the app is asynchronous: `BoardScreen` reads it
beside `getBoard` and shows `LoadingSheet` until both are there.

### 2.7 «Сдать» — `use-board-submit.ts`, `use-board-hand-in.ts`

Already as on the site: the line «Обведи решение рамкой» is a step, the pen comes back. ✎ The box sent is `sheetPart(frame)`. ✎ A frame belongs to its sheet: turning,
following and a call hide it (shown again there) and do not clear it — `changePage` calls `clearSubmit()` today, and a teacher's call would throw a framed solution
away; `useBoardHandIn` gets the texts of `area.page`. ★ `403 boardForeignSheet`: the server's words in `wb.submit.failed`, the frame stays. The name of a sheet is never in the picture.

### 2.8 What is kept — engine, outbox, disk, parking, memory

| Keeper | By sheet | Change |
|---|---|---|
| outbox (`BoardEngine.queue`) | every created item has its `page` | ✗ `pageCount`. «Новый лист» and the calls are requests, not ops: not queued, not repeated |
| undo, redo | one history of 100, each entry with the `page` **of its items**; taken with `takeLastOnPage`, counted with `countOnPage`, a new action drops «Вернуть» of its own sheet alone (`dropPage`) | ★ `engine.showPage(page)` tells the open one; `canDraw()` and `undo()` ask it |
| disk (`board-disk.ts`) | as in the ops | no `state` op is kept any more (`lasting` → none). One an older app has left is dropped alone, the lines beside it stay — today `parseBoards` would throw the whole board away |
| parked engine | everything | = |
| memory (`board-memory.ts`) | `places: Map<page, { view, size }>`, `added` (the sheet is read from the items) | `following` → `state: "F" \| "S" \| "O"`; ★ `ownSheet` |
| device (`shbz-board-page`) | the one own sheet | ★ |

**A line that has not gone yet.** A sheet never changes hands: owners are only added. It can be somebody else's for an unsent line only when the board was deleted and begun anew (the lesson moved
and its board swept, the demo data reset).

| Meanwhile | Server | The app |
|---|---|---|
| the leader has locked the board | a batch with a create: `403 boardLocked`, all of it | toast `wb.errors.saveFailed` with the server's words, the board is read, the line is gone — as today |
| the sheet is another pupil's | skipped, **not** in `taken` (so the line is not made again under a new id) | the board is read; ★ [MOBILE] toast `ac.foreignSheet`: with «Отправим, когда появится связь» a line was lost without a word (round 10). Known here: `skipped > 0` and a create of the batch stands on `isForeignSheet` |
| there is no such sheet | skipped | the same with `ac.badPage` |
| the board has closed, no access | as today | as today |

A parked engine has nobody to say it to (as today with the lock): he sees the board as it is when he is back.

---

## 3. Added

### 3.1 Domain — port 1:1 with the tests

| App file | From | Note |
|---|---|---|
| ★ `src/domain/whiteboard-sheet.ts` | `lib/whiteboard-sheet.ts`, all 26 exports | one [MOBILE] line: `insets` of `ViewportSize` (§2.2) |
| ★ `src/domain/whiteboard-owners.ts` | `lib/whiteboard-owners.ts` | `shortPersonNames` is in `src/domain/person-name.ts` already |
| ★ `src/domain/whiteboard-undo.ts` | `lib/whiteboard-undo.ts` | — |
| ★ `src/domain/whiteboard-own-page.ts` | `lib/whiteboard-own-page.ts` | [MOBILE] the storage is asynchronous and injected; key, record and checks 1:1 |
| ✎ `src/domain/whiteboard.ts` | `lib/whiteboard.ts` | re-port: `owners` in `WhiteboardState`, `WhiteboardCall`, `canDrawOnSheet`, `whiteboardPagesFor`, `WHITEBOARD_PAGE_CEILING` 60, `…_PER_STUDENT` 10, `…_LEADER_PAGE_RESERVE` 5; the parsers keep lines (bleed 40), pictures, cards and frames on the sheet |
| ✎ `src/domain/whiteboard-budget.ts` | `lib/whiteboard-budget.ts` | a create on a foreign sheet is `skipped` and not `taken` |
| = `whiteboard-select.ts`, `whiteboard-sync.ts` | no change on the site | — |

### 3.2 The app's own pure rules — `src/screens/board/board-places.ts` (shrinks from 311 lines to about 60)

| ★ | Rule |
|---|---|
| `newestInSight(items, seen, boundsOf)` | the newest item (`createdAt`, then id) that lies wholly in the room of `seen`; null — none |
| `placeImageOnSheet({ size, part, taken, topLine })` | the middle of `part`, free with 8 units around → else the first free line from `topLine` down, then from the top, `x = 40`, by cells (the search of `placeCardOnSheet`), then the same at 75 % and 50 % of its size (FINISH: on a phone the whole sheet is in sight and a photo of 70 % of it lay on his line) → else the middle |
| `callBox(rect, view)` | the window of a call in board units |

### 3.3 API — `src/api/types/board.ts`, `client.ts`, `limits.ts`, `shared.ts`

`BoardApi` 9 → **11** methods (the contract author has the sum of the sync).

| Method | HTTP | Result | Errors |
|---|---|---|---|
| ★ `addPage(lessonId, { clientId })` · S T D | `POST /board/{id}/pages` | `{ page: number; owners: SheetOwners }` | the phase codes, `404 lessonNotFound`, `403 boardLocked`, `403 boardPagesLimit`, `403 boardStudentPagesLimit`, `429 rateLimited` |
| ★ `callStudents(lessonId, { clientId, to: WhiteboardCall, page })` · leaders | `POST /board/{id}/call` | `void` | the same phase codes, `403 boardLeaderOnly`, `400 invalidData`, `429` |

Neither is repeated by itself. No answer: `failedActionText(error, m.notDone.addPage / .call)`; after `addPage` the board is read — the sheet may be there.

| Type | Change |
|---|---|
| `WhiteboardState` | ★ `owners: SheetOwners` — **short** names; `[]` = no named sheets |
| `WhiteboardMember` | ★ `page?: number` |
| `WhiteboardEvent` | ★ `{ type: "call"; to: WhiteboardCall; guide: string; page: number }` |
| `WhiteboardConditionGroup` | ★ `studentId` |
| `BoardView` | ✗ `pageLimit` |
| re-exports | ★ `SheetOwner`, `SheetOwners`, `WhiteboardCall` |

| Code | Status | Text | From |
|---|---|---|---|
| ★ `boardForeignSheet` | 403 | `ac.foreignSheet`; of `submitRegion` `dict.apiStudent.lessonSubmissions.boardForeignSheet` | `sendLive` (not a `cancel`), `uploadImage`, `submitRegion` |
| ★ `boardPagesLimit` / ★ `boardStudentPagesLimit` | 403 | `ac.pagesLimit` / `ac.studentPagesLimit` | `addPage` |

All three are refusals of an endpoint: no sign-out, no `/me` (94 R7). `writeFailureKind` has them in `other`.

| Scope | Limit |
|---|---|
| ★ `api:whiteboard-page` | 40 in 10 min |
| ★ `api:whiteboard-call` | 60 in 1 min |
| ★ `whiteboard:student-pages` | 10 in 12 h by `${lessonId}:${userId}`; over it is `boardStudentPagesLimit`, not a 429 |

`getBoard` is on the disk of the phone, and an answer without `owners` must not reach the screen: **`PERSIST_BUSTER` goes up**.

### 3.4 Screen parts

★ `board-sheets-sheet.tsx`, ★ `board-notes.tsx`. ✎ `BoardPresence`: `page` / `pageAt` of a member — from the list, then from each `cursor` of another sheet; a new `members` array only then. ✎ `BoardEngine`: `showPage`, `onCall`,
`onState(next, previous, clientId)`, `stateReceived`, `addSheet({ page, owners })`. ✎ `boardLayout`: `named` breakpoints 1024 and 1180.

### 3.5 Mock — `src/mock/rules/board.ts`, `members/board.ts`, `store/schema.ts`

| Rule | |
|---|---|
| `MockBoard.sheetOwners` | `(SheetOwner \| null)[]`, **full** names; they leave the mock only through ★ `publicState` (`shortSheetOwners`): `view`, every `state` event, `addPage` |
| who has a sheet | `isOpen` or more than one participant, by `q.participants` (name, `ru`); else nobody |
| `ensureBoard` | `startingSheets(…)`: 1 + the pupils; one to one — one shared sheet, `sheetOwners: []` |
| ★ `ctx.board.giveSheets(lessonId)` | no board → nothing; who has none gets one at the end; one `state` event with empty ids. Called by `view` (before the snapshot), `recheck`, `studentStudy.signUpForLesson`, `planner.decideJoinRequest` (approve). Nobody's sheet is taken away. A board without owners from before keeps its sheets shared; of a deleted pupil his stays, with the name, until the board closes (as on the site) |
| `addPage` | access → locked → `pageCount ≥ whiteboardPagesFor` → the pupil's ten → number = `pageCount`. A pupil's is his when the board is named; a leader's is shared and becomes `teacherPage` |
| `applyOps`, `sendLive`, `addImage` | `canDrawOnSheet`; the order of `sendLive` is locked → page → foreign. Pages are parsed against 60 |
| `sendPresence` | writes `member.page` |
| `submitRegion` | the foreign sheet is asked after `lessonNotActive`, before the numbers |
| `callStudents` | publishes `call`, stores nothing |

Notifications: none new. Journal: no row (the site writes none). `MockBoardPdf` unchanged; the PDF stays a bundled sample — ★ if the contract author agrees a sample of its own, `board-pdf.pdf` (two
portrait A4 pages with the grid, «Лист 1 · Общий лист», «Лист 4 · Полина М.»), by `scripts/build-mock-files.mjs`; today `homework-1-page.pdf` stands for it.
**CORRECTION (101 R16)**: it is made, with ★ `--only <file>` of the script, so that the other samples keep their bytes.

The picture of «Сдать» (`src/services/board-region`): `region-layout.ts` `GRID_STEP` 32 → `SHEET_CELL`, line `#eef1f5` → `#e3e8ef` one **board unit** wide (scaled with the picture), from the sheet's corner. Both twins draw it in the world layer.

**The scripted participant** (`rules/board-script.ts`; ✎ «never changes the state», ✎ «always on the leader's page»):

| | |
|---|---|
| where it works | inside the sheet: origins `x` 60 … 560, `y` 100 … 1080; the card by `placeCardOnSheet`, of the pupil whose sheet is open first |
| its visible part | the full width, 900 units high, **still**; it moves only when the next place is not in it. The slow sway of today would shift the sheet of every follower |
| leader (a student looks) | ★ after each round of scenes it turns (`teacherPage` by the real op): group — shared, then sheet by sheet; one to one — the next one, if there is one. ★ In a group once a run each: «Все по своим листам» after the second round, «Все ко мне» after the fourth |
| student (a leader looks) | on **his own** sheet in a group, else the leader's; ★ hears `call` and goes |
| ★ quiet members | up to three more participants who have come: in the list, on their own sheets, a pointer now and then, they hear `call`; they draw nothing. Without them the list of sheets has one round |
| = | goes through the real rules, one PRNG by lesson, marks nobody present |

**Fixtures** (`fixtures/boards.ts`; one `FIXTURES_REVISION` for the sync). `les_live` is open, Артём, Кирилл (has not come), Полина → named. All old coordinates move by (−40, −20), the photo and the
pupils' things get new ones; nothing touches (`itemBounds`, photo 360 × 480 as before):

| Sheet | Owner | Items |
|---|---|---|
| 1 | — | card 010203 (40, 20) · highlight, derivation, underline, arrow, rectangle 50…640 × 120…310 · photo (240, 360) |
| 2 | Артём К. | ★ card 010213 (40, 20), his only open number · his line (60…120, 140…160) |
| 3 | Кирилл З. | empty |
| 4 | Полина М. | card 010205 (40, 20) · her two lines from (70, 140) and (70, 186) |
| 5 | Полина М. · 2 | ★ one line |
| 6 | Общий лист · 2 | Игорь's two lines, as they are |

States to be seen: shared, own, foreign, second of one owner, second shared, empty · a latecomer (let Мария in: sheet 7 «Мария В.») · a group made on the first opening (`les_live_igor`) · one to one (`les_dasha_soon`). Coverage ✎ `board.open.twoPages`
→ `board.sheets.named` (six, owners as above, every item `fitsSheet`), ✎ `board.submitRegion…` (her work on the sheet of the card), ★ `board.sheets.secondOfOne`.

---

## 4. Texts

### 4.1 Site keys

| Key (ru · en by `sync:i18n`) | |
|---|---|
| ★ `wb.sheets.*`: `common` «Общий лист» · `title` «Листы» · `pageLabel` · `clearTitle` · `teacherAt` «Учитель на листе «{name}»» · `mine` «Мой лист» · `watchOnly` «Здесь можно только смотреть» · `here` «Сейчас здесь: {names}» · `callToMe` «Все ко мне» · `callToOwn` «Все по своим листам» · `calledToTeacher` «Учитель зовёт всех на свой лист.» · `calledToOwn` «Учитель отправил всех по своим листам.» | §2.4 – §2.6 |
| ★ `wb.follow.teacherAt` «Учитель на листе {n}» · `go` · `goShort` «К учителю» | §2.4, §2.5 |
| ★ `wb.actions.fitWidth` «Во всю ширину» · ✎ `fit` «Лист целиком» | §2.2 |
| ★ `wb.keptUntilFull` · ✎ `keptUntil` «До {time}, потом в PDF» | §2.4 |
| ✎ «страница» → «лист»: `actions.pageLabel, prevPage, nextPage, addPage, pagesLimit, clearTitle, clearDescription`; `closed`, `banners.locked`, `banners.closed.expired` | used as they are |
| ★ `ac.pagesLimit, studentPagesLimit, foreignSheet` · ✎ `ac.locked, tooMany, badPage` | §3.3 |
| ★ `dict.apiStudent.lessonSubmissions.boardForeignSheet` | §3.3 |

No key of the board is removed. Not shown in the app, as before: `wb.follow.on`, `wb.follow.hint` (✎), `wb.help.*` (✎ `keys.move`).

### 4.2 The app's own strings that now have a site text — remove from `src/i18n/mobile/board.ts`

| ✗ | Now |
|---|---|
| `toTeacher` | `wb.follow.goShort` |
| `openUntil`, `openUntilShort` | `wb.keptUntilFull`, `wb.keptUntil` |
| `a11y.page`, `a11y.canvas` | `wb.actions.pageLabel`, `wb.sheets.pageLabel` |
| `menu.fit` | `{percent} %. ` + `wb.actions.fit` / `fitWidth` |

### 4.3 Changed and new

| Key | ru | en |
|---|---|---|
| ✎ `menu.clear` | Очистить лист | Clear sheet |
| ✎ `shared.student` | Все видят, что ты пишешь | Everyone sees what you write |
| ✎ `shared.staff` | Кто войдёт, увидит всё | Whoever comes in sees everything |
| ★ `menu.wholeAlready` | Лист уже виден целиком | The whole sheet is in view |
| ★ `notDone.addPage` | Новый лист не добавлен | The sheet was not added |
| ★ `notDone.call` | Ученики не позваны | The students were not called |

«Доска общая:» goes: «Общий лист» is the name of one sheet now, and a pupil with his own sheet read it as «my sheet is not seen» (the rest is the consequence round 8 wanted).

---

## 5. Checklist

1. No view of the board can be set past `clampSheetView`; the sheet never leaves the window, at any scale, after a turn, a split, a pinch.
2. No `Svg` or image layer is larger than the window; a line led over the edge ends at the paper, its frame does not.
3. Dark theme: dark desk, white sheet; the status bar reads in both; the loading page is the desk with a sheet, not a white window.
4. A sheet opens at full width, first line under the islands, on 320, 375, 402, 405 (split), 820, 1180, 1376.
5. Percent: whole ↔ full width; on a tall phone the row is grey once the sheet is whole, and says why.
6. Turn 820 → 1180 → 820 and split in half and back: the same view as before; what was written last is in sight in between.
7. A pen, a finger and a mouse put down beside the sheet move it with pen, marker and shape.
8. A selection, a copy, a picture, a card, a shape stay on the sheet; «Крупнее» at the edge does nothing and leaves no undo entry.
9. A card lands on free paper, not under the window of a call or its strip; the pen stays in the hand.
10. Two that add a sheet at once have two sheets; a double tap adds one; a tap right after a turn adds none.
11. A pupil cannot take more than ten, nor the last five; each refusal has its own words.
12. Undo and redo touch the open sheet alone, and are grey when it has nothing.
13. Group: names, rounds, «Мой лист», both calls; one to one: nothing of it, `2 / 5` and arrows.
14. Full names never leave the mock (**CORRECTION (101 §8.4)**: nor in `presence`, which had them); «Полина За.» and «Полина Зу.» are told apart.
15. On a foreign sheet: no line, draft, picture, hand-in — in the app **and** at the server; tools grey, the note is there, the hand moves the sheet, a tap opens a card.
16. Each cell of §2.6, and: two leaders; a leader who watches a pupil; a call during a stroke, during a pinch, twice.
17. The own sheet after: «К занятию» and back, a restart of the app, a sign-in of somebody else (nothing), a board with fewer sheets in the kept answer.
18. A frame of «Сдать» survives a turn, a follow, a call; the question comes back with it.
19. The unsent line: §2.8, all rows; what an older app left on the disk with a `state` op is still sent.
20. «Мой лист», the note of the teacher and the strip of a call do not lie on each other, on 320 too.
21. 30 sheets: the list scrolls, its three actions do not, the open one is in sight.
22. VoiceOver: the sheet, the row of the list, the notes; targets ≥ 44 (tools of a phone 36 wide).
23. «Учитель на листе …» is true also when he came to it after a pupil.
24. In the picture for the AI there is no name.
25. Docs: design doc §2 (the sheet), §7 (the board: sheets, notes, readable follow gone); `CLAUDE.md` methods; `docs/foundation.md` (`board-outbox`, `beside-board`, `ctx.board.giveSheets`, the script).

---

## 6. Tests

| File | |
|---|---|
| ★ `tests/whiteboard-sheet.test.ts` | port, 14 tests; + [MOBILE] the table of §2.2 by the app's insets: in every window `wholeSheetView` and `wideSheetView` stay between the islands |
| ★ `tests/whiteboard-owners.test.ts` | port, 6 |
| ★ `tests/whiteboard-own-page.test.ts` | port, 4, with an asynchronous storage |
| ✎ `tests/whiteboard.test.ts`, `whiteboard-budget.test.ts`, `whiteboard-region.test.ts` | re-port: ✗ `fitView`, `whiteboardPageLimit`; ceiling 60; frames cut by the sheet; foreign sheets |
| ✎ `tests/board-places.test.ts` | rewritten: turned and back from `seen`, newest in sight, a place for a picture, the box of a call |
| ✎ `tests/board-pointer.test.ts` | every row of §2.3: beside the sheet, the bleed, clamp of move and scale, `working`, `workDone`, a pinch in the middle of each gesture; ✗ «whatever he does on the sheet, it no longer follows» |
| ★ `tests/board-follow.test.ts` | the table of §2.6 cell by cell; guide; a waiting call; opening. The follow tests move here from `board-presence.test.ts`, the one of the part where he writes goes |
| ✎ `tests/board-engine.test.ts` | undo by sheet, own echo of `state`, owners never shrink, a skipped line on a foreign sheet is said, `takeUp` without `state` |
| ✎ `tests/board-disk.test.ts` | a `state` op of an older app is dropped alone |
| ✎ `tests/board-memory.test.ts`, `board-logic.test.ts`, `board-region.test.ts`, `board-hand-in.test.ts`, `board-presence.test.ts` | the new shapes; `lessonConditions` with the first pupil; `pageAt` |
| ★ `tests/mock-board-sheets.test.ts` | by `tests/whiteboard.integration.ts` «новый лист», «именные листы», «один на один»: at once, limits, latecomer once, an old board, sign-up and approval, short names, `call` |
| ✎ `tests/mock-board-ops.test.ts` l.237 – 270, `-access` l.85, 123, 255, `-images`, `-stream`, `-submit` l.248, `-script` (`follows the leader's page`, `one fake per lesson`), `mock-fixtures`, `mock-audit-merge` l.247 | six sheets, `sheetOwners`, 403 on a foreign sheet |
| ★ `native-tests/board-sheets.test.tsx` | both platforms: the list on a phone and a tablet, thirty rows with the footer; the notes of each state; a foreign sheet; one to one without any of it |
| ✎ `tests/call-window.test.ts` | the block of the notes on a phone; no row at the top |
| ✎ `tests/visual/screens.mjs` | ★ `dasha@example.com` `/board/les_dasha_soon` (one to one; a group is there twice already) |

**CORRECTION (101 §13)**: and ★ `/dev-ui?open=board-sheets`, `/dev-ui?open=board-notes` — the list with thirty names and the notes of every state, still pictures.

Walk with `tests/people/phone.mjs`: Полина on `iphone` and `small`, Анна on `ipad` and `ipad-wide`, both themes, `turn`, `split half`, `split full`, `restart`, `net off`.

---

## 7. Questions for the contract author

**All taken as proposed** (101 R5–R8, R10, R14–R16, R29): Q1 → R6 and the one owner question · Q2 → R7, 14 / 28 at once in the component, the estimate and the picture of «Сдать», by SHARED · Q3 → R8 · Q4 → R10, R11 · Q5 → R14 · Q6 → R15 · Q7 → R16 · Q8 → 147 methods, `shbz-query-v6`, revision 12.

| # | Question | Proposal (taken as the default above) |
|---|---|---|
| Q1 | At full width the text of a condition is 7 pt on a phone (the site has the same). Round 3 had it at 11 pt, with the sheet cut at the side | The owner's rule. A tap opens the card large, with «Двигать» too; two fingers enlarge the sheet. Worth one line to the owner |
| Q2 | The app draws a card at 16 / 24, the site at 14 / 28 (`LatexAnswerPreview`), the same box otherwise: what is written under a card on one device lies on it on another. Older than this delta; the delta makes the PDF of the site follow its 14 / 28 | Take 14 / 28 in `BoardCardMath`, `textMetrics`, the estimate and `itemBounds`' users at once. If not — leave all three as they are; never one alone |
| Q3 | Does a sheet open where it was left, or always from its first line (the site)? | Where it was left within one run of the app (round 3); the first time and after a restart from the first line |
| Q4 | The notes stand over the tools, so `lesson-call/window-logic.ts` changes (`FooterBlock`, no `BOARD_WAY_BACK`) | The board writes `beside-board.ts`; the lesson-call area takes the two lines in `freeArea` and its test |
| Q5 | `wb.keptUntilFull` is two sentences | Whole in «⋯», where nothing else says where the PDF will be; the island has the short one |
| Q6 | The teacher of the demo sends everybody to their sheets and calls them back once a visit | Yes: otherwise the toasts and «Мой лист» are never seen on one device. The switch «Участник на доске» turns it off |
| Q7 | A sample PDF of a board | Yes, if the sizes of the bundle allow it (≈ 60 KB); else nothing changes |
| Q8 | Numbers of the sync: methods + 2, `PERSIST_BUSTER`, `FIXTURES_REVISION` | One bump of each for all three files of the sync |

---

## 8. Clean-up commits that change behaviour

| Commit | What | The app |
|---|---|---|
| `3d41f014` | Who has only scrolled still goes along with the teacher to his new sheet | has not: any pan stopped it for good → §2.6 S |
| `3d41f014` | «Следить» leads to the teacher's sheet though he does not move | «К учителю» has it (`toTeacher`), the row of «⋯» and the eye of a tablet (`toggleLeaders`) have not → one way for all three |
| `3d41f014` | The last five sheets are the leader's; a double press adds one | has not → §3.5, §2.3 |
| `3d41f014` | The lock shows the truth when a pupil takes a sheet in the same second (own echo of `state`) | has not → §2.6 |
| `3d41f014` | Followed: the first line is not under the islands | has not for a tablet → `followSheetView` with the insets |
| `22f4593b` | The teacher does not carry a pupil away | has it in part (the first touch) → the site's rule: work done |
| `22f4593b` | Undo of the open sheet only | has not → §2.8 |
| `22f4593b` | «Обведи решение рамкой» without `ui-hint`; the pen after a hand-in | has both |
| `22f4593b` | A card is as high in the picture as on the board; it lands on free paper from the top | has both in its own way; number and statement in one paragraph too. See Q2 |
| `22f4593b` | «До 22:51, потом в PDF» | had its own words → the site's |
| `51a2d4bb` | A pinch and an empty tap of «Выбрать» do not end following; a leader's own sheet is known also when he came after a pupil; the picture goes where it was chosen | has not → §2.3, §2.6 |
| `51a2d4bb` | «Назад» of a browser opens the own sheet though it was added later | no browser; the same with a kept answer of `getBoard` → §2.6 |
| `51a2d4bb` | After a hand-in the pen only if the tool was not changed meanwhile | has it (`afterHandIn`) |
| `51a2d4bb`, `22f4593b` | Line breaks of formulas in the picture and the PDF | the picture has the source of a formula ([MOBILE]), the PDF is the server's: does not apply |
| `7e5218df` | Two devices of a leader; a call in the middle of a stroke; «Мой лист» → the last; who signs up gets a sheet at once; short names; a changed name does not sign a neighbour's sheet | has not → §2.4, §2.6, §3.5 |
| `7e5218df` | The actions of the list are in sight with thirty pupils | → the footer of §2.4 |
| `7d603889` | Focus ring inside the row; Tab stays in the list | does not apply |
| `61ab506c`, `fb97fad1`, `ac8f445d` | Menus, windows and the toast of the board fade in | sheets do; the toast and the notes appear at once — the rules are in the file on animations |
| `b657bc1a` | A deleted person leaves a running call | not the board; his board stream ends at the next check (`checkStream`), as today |

Web only, nothing in its place: keys, paste and drop of a picture, the wheel, «?», the titles of buttons, `Ctrl+C / V`.
