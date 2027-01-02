# 101 — Reconciled contract of the sync of 01.01.2027 (site `353c6d2b..83601d6b`, 18 commits)

Two files were written separately against the same delta: `101-sync-board.md` (the whiteboard: A4 sheets, named sheets, who follows whom)
and `101-sync-rest.md` (the AI question at the entry, the documents of 1 January 2027, a mark pressed twice, the small fixes, the
animations). This file settles every point where they ask or disagree. It is the **single source of truth of this sync for decisions,
names, shapes, codes, limits, the two state machines, where a thing stands on the board, fixtures and who does what**.

Precedence: `101-sync-contract` > `101-sync-{board,rest}` > `100-sync-contract` > `100-sync-*` > `99` > `98` > `97-*` > `96` > … Where this
file is silent, the area's 101 file rules; one that was wrong on a point carries a `CORRECTION (101 Rn)` note (list: §15).
`102-owner-list.md` (the owner's list of 02.01.2027) goes before this file on the points it names; a row it cancels carries «CORRECTION (102 · item)».

**CORRECTION** in this file — what the review of the finished sync found wrong in it; the list is §18. **CORRECTION 2** — what the second look at it found (§18.2); **CORRECTION 3** — the third (§18.3).

Markers: ★ new · ✎ changed · ✗ removed · = unchanged · **[MOBILE]** the app's own form. `wb.*` = `dict.whiteboard.*`, `ac.*` =
`dict.apiCommon.whiteboard.*`, `st.*` = `dict.consent.student.*`. «File B / R» = `101-sync-board / -rest`. «Leader» = a teacher of the lesson or the
developer, as in the code.

**Measured, not guessed**: the places and widths of §6 come from the present build on 320, 360, 375, 430, 768, 1024 and 1180 pt (pupil and leader, one to one and
open lesson) and from the site's words set in Onest 600 / 13. Nothing of this contract is built yet.

---

## 1. Owner decisions of 01.01.2027 (binding)

| # | Decision | Lands in |
|---|---|---|
| O1 | **«Строгость экзамена»**: a page of the whiteboard is one portrait A4 sheet with a 5 mm grid, not an endless field. Do not bring the field back | §3 |
| O2 | It opens at **full width from its first line**; the percent button is «Лист целиком / Во всю ширину» | §3.3 |
| O3 | Up to **30 sheets** at any lesson; a pupil adds them too, ten each, the last five are the leader's; the server gives the number | §4.1 |
| O4 | At a lesson of several pupils the sheets have **names**: sheet 1 is shared, then one for each pupil. On another pupil's sheet a pupil only watches. Cancels «рисуют все» of 15.12.2026. One to one everything is as before | §4 |
| O5 | The name is never in the picture that goes to the AI; **only short names leave the server** | §4.1, §8.4 |
| O6 | The teacher, turning sheets, **does not carry away** a pupil who has chosen a sheet or begun to work on one | §5 |
| O7 | The pupil is asked about the AI **at once when he comes in**, over any page: the same window, the same two equal buttons, closed only by an answer; a cross comes only when the answer could not be recorded — «запирать кабинет окно не должно». Who has answered is not asked again | §7 |
| O8 | The question at a hand-in stays for the rest: the board opened by a link, an answer that was not recorded, an only permission that was cancelled | §7.3 |
| O9 | What opens with a motion closes with one, and what is leaving takes no press; a press is `0.97` in 60 ms; «уменьшить движение» turns movement off | §10.3 |

Two older answers of the owner stand: a tool button of a phone's board may be 36 pt wide, and there is no «Страница из PDF».

### 1.1 What this supersedes

| Where | What falls |
|---|---|
| `93-sync-whiteboard` §3.8.3, §3.8.4, §3.8.6 | the white sheet that fills the window, the 32 grid, «Показать всё», following as it was |
| `94` R6 | only where it names `pageCount` of the `state` op |
| `95-sync-whiteboard` A1.5, C2 | the grid of the picture of «Сдать»; the limit «seats + 1» and `BoardView.pageLimit` |
| `100` O2 | «when he first gives it a solution» as the **first** place of the question (§5.2–5.5 there hold for the hand-in) |
| `100` R6 · R32 · R33 | 145 methods · `shbz-query-v5` · `FIXTURES_REVISION` 11 |
| `100` §9 | Тимур and Вера have said nothing: they have allowed the AI now (R20) |
| round 3 | on a phone the followed sheet at a readable scale, moved only for a line or the laser → O2, R6 · «Открыта до …, потом PDF …» → the site says it itself now |
| round 3 | «К учителю» under the top islands → over the tools (R10) · the first touch of a tool ends following → work done ends it (§5) |
| round 6 | `viewAfterResize` (the middle of what was seen stays) → the first line stays (R5); its aim — what was seen is seen — holds |
| round 8 | the words «Доска общая: …» → R9; that it is said once holds |
| round 10, «Так нарочно» | after a condition the selection is in the hand, «как на сайте» → the pen stays, as on the site since 01.01.2027 (what Игорь had asked for) |

Everything else of the ten rounds holds: a card never lands on what is drawn or under the window of a call; «Сдать» names the number first; the line that goes by itself is at
the top; a shot, a line, a form that is not sent is never lost; no window over the tools of a board.

---

## 2. Decisions

| # | Topic | Decision | Settles |
|---|---|---|---|
| R1 | One word | **«Лист»** (en “sheet”) in every text, name for a screen reader and toast of the whiteboard, `m.*` included. In code `page` stays (`pageCount`, `teacherPage`, `board-prev-page`): it is the wire. «Доска» is the whole | – |
| R2 | The desk | The app's own kit, not the site's blue-grey: ★ `BOARD_DESK` = light `lightColors.soft2` `#eceef0`, dark `darkColors.pageBg` `#0b0c0e`. On the site's `#1b1f27` the app's dark islands (`glass`, `rgba(30,33,38,.6)`) have the colour of the desk | corrects B §2.1 |
| R3 | The paper | White in both themes, square corners; 1 px ring `rgba(15,23,42,.10)` and `theme.shadows.card` in the light theme, neither in the dark: there the edge is the white itself. Grid `#e3e8ef`, 5 mm; the line is 1 pt from a cell of 12 pt on, below it a hairline — at 7 pt a cell on 320 a full line turns the sheet grey [MOBILE]. **CORRECTION (102 · 6.3)**: in the dark theme one flat shade of 12 % lies over the sheet and everything on it (`SheetShade`), under the laser and the cursors; data and light theme unchanged | corrects B §2.1 |
| R4 | The clock over a white sheet | A strip of the desk as high as the safe area lies over the paper, under the islands, no touches: zoomed in, the white goes under the clock, and in the dark theme its light digits were on white [MOBILE] | – |
| R5 | A turned or split tablet | File B §2.2: always from what the viewer has last **done**, never from the view of the window between; then the newest thing that was in sight is scrolled back into view. A frame of «Сдать» that was in sight counts as the newest thing. **CORRECTION**: work counts as «done» as well as a view (`BoardViewStore.see`): what was written or framed since the last turn was out of sight after the next | B §2.2 |
| R6 | 6 pt text on a phone | The owner's rule «во всю ширину» as it is. A tap on a condition card opens it large (`BoardCardSheet`): with «Двигать» for both roles, with «Выбрать» for a pupil, as today (a leader selects it with that). On another's sheet the hand is the only tool, so there every tap does. Two fingers enlarge the sheet. Owner question 1, answered 02.01.2027 (102 · A4): it stays so. **CORRECTION**: also a tap of a **finger** with «Перо» and «Маркер», both roles — the board opens with the pen, and the tap left a dot on the formula. A line led on from there draws, a stylus always does | B Q1 |
| R7 | The size of a card | The site's: text **14 / 28**, paragraphs 16 apart, padding 12, 560 wide, all × `size / 16`. The app had 16 / 24: the same statement breaks into other lines and is 4 to 20 units higher or lower than on the site, so what a pupil writes right under it lies on the statement on the teacher's laptop and in the PDF. One place for the numbers, ★ `src/domain/whiteboard-card.ts`; the screen, the estimate, the picture of «Сдать» and the hit test read it — all at once, in SHARED | B Q2 |
| R8 | Where a sheet opens | Where it was left in this run of the app; the first time and after a restart — at full width from the first line | B Q3 |
| R9 | What is said as the board opens | «Все видят, что ты пишешь» · staff before the lesson «Кто войдёт, увидит всё». Once, only with a connection (round 10). «Доска общая» is gone: «Общий лист» is the name of one sheet now | B §4.3 |
| R10 | The notes | One wrapping row over the tools and colours (§6.3): «Здесь можно только смотреть», «Мой лист →», where the teacher is, «К учителю». At most **two** rows, under 350 pt the teacher's note is always the short one. Never a `<Hint>`: a state and the way out of it | B Q4, §2.5 |
| R11 | The window of a call | The row is a block of the floor (`FooterBlock`), published by `beside-board`; `BOARD_WAY_BACK` goes. One author writes both sides: **A2** has `lesson-call/{window-logic,use-call-area}.ts` in this sync | B Q4 |
| R12 | The top row under 350 pt | «Назад», «Отменить», «Вернуть» are 36 wide there (44 high, `hitSlop` to 44), the owner's answer for the tools. **Today the two islands of a 320 phone lie on each other by 14 pt** and cover a part of «Вернуть» | adds to B §2.4 |
| R13 | A name that does not fit | The name shrinks, its « · 2» never does: cut at the end, «Общий лист · 2» and «Общий лист» were one button | adds to B §2.4 |
| R14 | `wb.keptUntilFull` | Two sentences, whole, in «⋯»: the one place that says where the PDF will be. The title island of a tablet from 1100 pt has the short one | B Q5 |
| R15 | The demo teacher | In a group he sends everybody to their sheets once and calls them back once a visit, and turns the sheets; otherwise the toasts, «Мой лист» and the notes are never seen on one device. «Участник на доске» in Demo data turns him off | B Q6 |
| R16 | The PDF | A sample of its own: two portrait sheets with the grid, «Лист 1 · Общий лист», «Лист 4 · Полина М.» | B Q7 |
| R17 | «Новый лист» and the two calls | Requests, not ops: never queued, never repeated by themselves. No answer → `failedActionText` with what was not done, and after `addPage` the board is read — the sheet may be there. Not an exception of 96 R38 | – |
| R18 | Who is asked at the entry | Known from ★ `StudentAiConsent.asksAtEntry`, one read of `getAiConsent`; nothing in `/me` | R Q1 |
| R19 | Where the entry window stands | Over every page of his and the settings; **not** over the whiteboard, its PDF, a call, a file, `/legal` — when he has left them. The site's layout does not reach the board either; a call and a file are full screens here, with a camera or a pen in the hand | R Q2 |
| R20 | Who is asked in the demo | **Кирилл alone**, and every pupil a teacher creates. Тимур and Вера have allowed the AI themselves, as everybody does who has been in once: the newcomers' pages of the visual check and the walks of the test people stay as they are. **`tests/visual/check.mjs` is not changed** (R21 makes its picture steady); `ask-homework` of Кирилл is now the picture of the window over his homework | corrects R §2.1.4, §3.4, Q5 |
| R21 | When the launch picture has gone | `useLaunchReady()` and the curtain's own time since the start of the bundle: 1460 ms, with reduced motion 540 ms (`SHOW_MS + LEAVE_MS`, `LEAVE_MS × 1.5` of `launch-curtain.tsx`, which is not touched). Two constants in `entry-logic.ts` with a comment that names the file; a late «ready» is covered by the 400 ms of §7.2, longer than the curtain takes to leave. So the window is up before the visual check looks: it waits for 660 ms of stillness after the curtain. Should FINISH find the picture unsteady, its line gets `{ still: false }` | R Q4, corrected |
| R22 | ✕ after a failure | Until the next start of the app or sign-in, or until the mode has left `ask`. Not at a return from the background | R Q3 |
| R23 | The last press on a mark | One rule, three places: a homework, «Занятия» of the card, the board of a lesson (§10.1). The site has it in the homework alone; the app lost the second press in all three | R Q6 |
| R24 | «Выдать всем» and a running pick | `failed[].code: "planRunning"`, in the list «Не удалось выдать:» as on the site: it is why one of five has no homework | R Q10 |
| R25 | «…когда он зайдёт **на сайт**» | The site's words of the teacher's line, word for word: a private text would be a second truth about a consent | R Q7 |
| R26 | Android «назад» on a window that cannot close | Nothing happens; the home button works | R Q8 |
| R27 | Folds and forms in place | No motion of their own, as today: both ways are at once, and the owner's rule is about what **opens with one** | R Q9 |
| R28 | Enter in the recipients of a broadcast | Taken: one found, or a login typed whole → ticked, never unticked | R Q11 |
| R29 | Counts | 13 members, **147** methods, 44 screens · `PERSIST_BUSTER` `"shbz-query-v6"` · `FIXTURES_REVISION` **12**, each bumped once, in SHARED | B Q8 |
| R30 | Old exports | `fitView`, `whiteboardPageLimit`, `WHITEBOARD_MIN_SCALE`, `WHITEBOARD_MAX_SCALE`, `BoardView.pageLimit` stay in SHARED's step with `// SYNC-TODO(A1)`, so that the app compiles between the packages; A1 deletes them, and their tests | – |

---

## 3. The sheet

### 3.1 Geometry (domain, 1:1 from `lib/whiteboard-sheet.ts`)

`SHEET` 840 × 1188, origin at its upper left corner, four units to a millimetre · `SHEET_CELL` 20 · `SHEET_BLEED` 40 · scale 0.1 … 6. A stored line may run 40 units over the edge and is
cut by the paper; a picture, a shape, a card, a frame, whatever is selected lies on it whole. The server clamps all of it again while parsing.

### 3.2 What is drawn, from below

desk (R2) · paper (R3) · grid, switched by «Клетка» · **name**, named boards only: right 16, top 6 units, 14 / 600, `#868e96`, board data: no font scale, never pressed · pictures · cards · lines · drafts of the others · own line ·
laser · — *not cut by the paper:* frames and cursors · the strip of R4 · islands. **No number on the sheet**: «2 / 5» and the list have it, the PDF prints it. Clipping as in file B §2.1: one view of the sheet **cut to the
window**, no `Svg` or view of the sheet's own size
(at 600 % it would be 5040 × 7128 pt). The loading page is the desk with an empty sheet.

### 3.3 The view

`BoardViewStore.setView` passes every view through `clampSheetView`; there is no other way to set one. Insets by the app's own islands (`ViewportSize.insets`, the one line changed in the ported file), safe area included:

| | top | bottom | side |
|---|---|---|---|
| phone | safe + 68 | safe + 120 (tools and **one** row of colours, whatever tool is in the hand) | 8 |
| phone, window ≤ 480 high without the safe area | safe + 68 | safe + 68 | 8 |
| tablet | safe + 76 | safe + 128 | 12 |

| Window | whole | full width | of 1188 units in the room | text of a card at full width |
|---|---|---|---|---|
| 320 × 568 | 30 % | 36 % | 995 | 5 pt |
| 360 × 480, low | 27 % | 41 % | 781 | 6 pt |
| 375 × 667 | 39 % | 43 % | 1074 | 6 pt |
| 402 × 874 · 430 × 932 | 46 · 49 % | the same view | all | 6.4 · 6.9 pt |
| 768 × 1024 · 820 × 1180 | 65 · 78 % | 89 · 95 % | 876 · 984 | 12 · 13 pt |
| 1024 × 768 · 1180 × 820 | 44 · 48 % | 100 % | 520 · 572 | 14 pt |

`below` = what the column over the tools takes more than that (notes, a second and third row of shapes and widths), measured: the sheet can be scrolled past it and never moves because of it. Opening,
percent, turn: file B §2.2 with R5 and R8.

**CORRECTION**: `below` is the notes and the rows beyond the first **whatever tool is in the hand** (as on the site), not the column as it is drawn now: with the hand there are no colours, the sheet stopped 52
lower, and then the pen's note lay on its last lines. It counts on a tall phone too, where the whole sheet is in sight. ★ `above` — the same at the top, for what stands there in the middle (the bar of a selection, the
question of «Сдать», whom he watches, a banner): the sheet can be pulled down out from under it. Opening and the percent button do not know it. By itself the sheet goes down only as far as is needed for what the bar is about
(`pullOut`), for what is seen of whom he follows, and for the first line of a sheet he only looks at (watching, locked, closed); when that bar goes the sheet goes back (`settle`). Nothing of it under a finger, and a banner over a
sheet he writes on moves nothing.
**CORRECTION 2**: when the bar goes and a banner stays, the sheet goes back all the way at once, as if the banner were not there; the banner moves nothing when it goes. The first line of a sheet he only looks at comes out from under the
banner on **every** sheet that is opened under it. What the board moves by itself (`BoardViewStore.pull`) is «what he has last done» only in the window he has last done something in, never in one between two turns of the tablet. A
sheet left scrolled past a note is opened there although the note comes a moment later (`openAt` takes the larger `below`). The line that goes by itself (the toast) takes no touch.
**CORRECTION 3**: nothing moves **under a finger**, whatever it does: a bar or a banner that comes or goes while one scrolls, zooms or rests moves the sheet once it is lifted (★ `BoardFollow.whenStill`), and a photo that is put then waits for it as well. A
sheet that is opened under a banner is opened right under it, in one step, and does not go there a moment later. And if the sheet has been moved by anybody else all the same — the teacher whom he follows, a call —, the fingers go on from where it is now,
not from where it was as they came down.

### 3.4 The hand

File B §2.3, all of it. In one line: a pen, a finger or a mouse put down **beside** the sheet moves it, whatever drawing tool is chosen; a shape stops growing at the edge; «Крупнее» at the edge does
nothing and leaves no entry for «Отменить»; what counts as **work done** is decided when the
finger is lifted (`leavesWork`), not when it lands. «Отменить» and «Вернуть» are of the open sheet alone.

### 3.5 A condition, a picture

A condition card is put at `x` 40, at the first free place from the first visible line down, then from the top of the sheet; taken are everything drawn there and the window of a call. The sheet
scrolls to it. **The tool in the hand stays and nothing is selected.** «Условие на доску» begins with the numbers
of the pupil whose sheet is open. A picture lies on the sheet on which «Фото» was pressed, also when the teacher has called him away meanwhile: he comes back to it with the picture.

---

## 4. Sheets with names

### 4.1 Rules (server and mock alike)

| | |
|---|---|
| A group | an open lesson, or more than one participant. One to one: no owners, no names, `2 / 5` and the arrows |
| A new board | sheet 1 shared, then one for each pupil by name |
| A latecomer | gets his at the end when he signs up, is let in, or opens the board; once. A cancelled sign-up takes nothing away |
| New sheet of a pupil | his («Полина З. · 2»), leads nobody · of a leader — shared («Общий лист · 2»), becomes `teacherPage` |
| Who writes | on his own and on the shared ones; on another's he watches: no line, no live piece, no picture, no hand-in. Leaders — everywhere. Asked at the server each time, and in the app before anything is drawn |
| How many | `whiteboardPagesFor`: 30, or pupils + 11 if that is more, 60 at most; a pupil five less, and ten new ones of his own in 12 hours |
| Names | the store has the full ones, and everything that leaves it `shortSheetOwners` of them; the first name recorded stays, so nobody can rename himself into a neighbour |

### 4.2 The list of sheets — ★ `board-sheets-sheet.tsx`

File B §2.4. On a phone a sheet from below, on a tablet under its button (`place="topRight"`). Rows of 48: number, muted · name · the rounds of those who are there now, three, then «+N». The open one
is filled and in sight. **The list scrolls, its actions never do**: «Новый лист»; for a leader «Все ко мне»,
«Все по своим листам». A person stands once, by the device on which he turned last; the viewer does not stand there himself.

### 4.3 The seam between A1 and A2 — ★ `src/screens/board/use-board-sheets.ts`

```ts
/** Everything the islands, the list and the notes need to know of the sheets. A1 writes it, A2 draws it; nothing in A2 reads the engine for it. */
export type BoardSheets = {
  /** null — one to one: numbers do. */
  names: readonly string[] | null;
  page: number;
  pageCount: number;
  /** Another pupil's sheet is open. */
  foreign: boolean;
  /** «Мой лист»: where it leads (the last of his he was on, else the first); null — he has none, or staff. */
  mine: number | null;
  onMine: boolean;
  /** A pupil who does not follow, and a leader is on the board: on which sheet he is, and whether it is this one. */
  teacher: { page: number; here: boolean } | null;
  follows: boolean;
  /** The limit for this viewer, for its words; `canAdd` is false at it, while locked, closed, or while one is on its way. */
  limit: number;
  canAdd: boolean;
  adding: boolean;
  /** Everybody but the viewer, once each, with the sheet he is on; null — he has not said. */
  people: readonly (BoardPerson & { page: number | null })[];
  go(page: number): void;
  goMine(): void;
  /** Follow again, at once at his place. Also the press on the lit eye, which ends it. */
  toggleTeacher(): void;
  /** `island` — «+» of the top row, deaf for 600 ms after a turn; a row of the list or of «⋯» is pressed on purpose. */
  add(from: 'island' | 'list'): void;
  /** Leaders. */
  call(to: WhiteboardCall): void;
};
```

---

## 5. Who follows whom

A pupil is in one of four states. `following`: `"leaders" | userId | null`; `stays`: he has chosen a sheet or done something on one.

| State | Means | `following` / `stays` | Seen |
|---|---|---|---|
| **F** | follows the teacher; everybody begins so | leaders / no | lit eye with the teacher's round |
| **S** | has scrolled or zoomed: his own view, but he goes along to the next sheet | null / no | «К учителю» |
| **O** | is at his own sheet | null / yes | «Учитель на листе …», when he is on another |
| **M** | watches a member he has pressed | userId / yes once it has changed his sheet | the pill «Ты смотришь: …» |

| Event | F | S | O | M |
|---|---|---|---|---|
| he turns, takes a row of the list, «Мой лист», his new sheet | → O there | → O there | O there | → O there |
| he has written, rubbed out, moved, scaled, framed, copied; «Фото» pressed; «Сдать» taken | → O here | → O here | O | → O here |
| he scrolls, pinches, zooms, presses the percent | → S | S | O | follows nobody, `stays` as it was |
| an empty tap, the laser, a gesture the system has cut | = | = | = | = |
| the teacher turns | goes along | **goes along** | stays, is told where he is | stays |
| … in the middle of his stroke | finishes it → O here | finishes it → O here | O | M |
| his own turn, the answer to «Новый лист», the sheet he waited for, a picture that has come — in the middle of his stroke (**CORRECTION**) | waits for the hand to be lifted | the same | the same | the same |
| the teacher scrolls, same sheet | goes along, never while he writes | – | – | – |
| the **guide's** view comes from another sheet | goes there | – | – | – (only of his member; a leader who writes at that moment goes after him once the hand is off, **CORRECTION 2**) |
| «Все ко мне» | F, there | → F | → F | → F |
| «Все по своим листам» | → O at his last own sheet; he has none — nothing | the same | the same | the same |
| he presses the eye, or the note of the teacher | → O here | → F at once at his place | → F | → F |
| he presses a person | → M; a leader → F (round 3) | the same | the same | the same one: nobody |
| the one he watches leaves | F | – | – | nobody, the sheet stays |
| the leader locks the students | the state stays; nothing can be drawn | | | |

1. **Guide** — the device of a leader that has turned or called last. Sheets are changed only after it; unknown or gone — after any. So two leaders, or the laptop and the iPad of one, do not pull
   pupils to and fro. Views are kept by device, not by person. **CORRECTION**: unknown or gone, and several devices of leaders are there — only to the sheet the board itself names
   (`teacherPage`): the app opens a leader where he had left, the site at `teacherPage`, so the view of a second teacher took away whoever had come after the last turn. **CORRECTION 2**: unknown or gone — only to that sheet, **however many** devices
   are there: by rule 6 every turn is named by the board, and a silent device (the phone beside the iPad) led the class to its own sheet while the one who leads was away for a moment. A turn a pupil learns of from a read of the board, not from an event,
   makes the guide unknown: the device that had led before took him alone back to its sheet.
2. **A call in the middle of a stroke** waits for the finger to be lifted and is then answered; a newer one replaces it; it never fires after a later gesture. An open window of «Сдать» is not closed
   by it: what it hands in is the frame of its own sheet. **CORRECTION**: a stroke is what `working` says — a finger that rests on the sheet, a scroll, a pinch, the laser keep nobody, he is there at once and the
   fingers go on with the new sheet. That the teacher is there is known at once (`teacherAt`, the guide); the one who was writing goes to where the teacher is **by then**.
3. Moved to another sheet by a call, he is told (`wb.sheets.calledToTeacher / calledToOwn`, the toast at the top); already there — nothing is said.
4. **A frame of «Сдать» belongs to its sheet**: turning, following and a call hide it and do not clear it. **CORRECTION**: on the sheet he was led to «Сдать» is the hand meanwhile (`toolInForce` `led`); on one he has chosen himself
   the earlier frame goes only for a new one that is really drawn.
5. The own echo of `state` is applied too, in the order of the server; `pageCount` and the longer `owners` never shrink. **CORRECTION**: an answer of `getBoard` may be older than what has come or has been saved while it was on
   its way — the last `state` event, the own lines, removals, moves and pictures lie over it. What a leader has pressed and the server has not confirmed stays. **CORRECTION 2**: until its own echo has come: what another leader says after
   that is newer. Of a save of which something was skipped the rest lies over the answer, too (the line whose first answer was lost); what the server really has not says the next read, which begins after it. An answer asked for on an earlier visit of the page is no answer. **CORRECTION 3**: an event lies under what he has done himself and nobody has confirmed, as a read does: a thing he
   had just rubbed out was back on his sheet, or stood where the other one had left it a moment before. Which of the two was the later one the board says: it is read once his own is saved, or when his own echo comes behind such an event — also of one that had come during a read —, and after
   everything he brings back: the server brings back its own version. What is in doubt until that read is held against his sheet as it is just before it, not as it was when the doubt arose: what the teacher has rubbed out since holds no «Сдать» back. A read that was on its way when the doubt arose decides nothing of it and leaves the thing as it stands here: it took a refused line off, the one after it saw no difference, and «Сдать» went on without the line.
6. A leader announces every change of his sheet, also one made by following a pupil, and reports no view before the first state of the server. **CORRECTION**: and once more after «Новый лист»; a turn and a lock do not outlive the
   page (`park`): pressed without a connection they went out after he had left, and led the class from a device nobody held. **CORRECTION 2**: with a connection they do go out, behind the line whose answer they wait for: he had seen the lock closed as he left.
7. A leader is led by nobody; he goes on watching a pupil while he marks on his sheet. **CORRECTION**: any row of the list, the open sheet's too, ends the watching. **CORRECTION 2**: a photo put on the open sheet does not.

**Where a board opens**, first that applies: a frame whose answer came after he had left → its sheet, O · left in this run as O → that sheet, O; as S → the teacher's, S · the own sheet of this device
(§9) → O; not known to the kept answer yet → the board waits for the newer answer that is on its way, and without a connection its sheet waits for the first state of the server · else the
teacher's sheet, F. A leader: the sheet he has left, else `teacherPage`. «К учителю» erases the remembered own sheet; «Все ко мне» does not.
**CORRECTION**: left as O **on another pupil's sheet**, or as S, he comes back to the own sheet of this device when he has one — as on the site, and as after a restart; the teacher's, S, only without one. The wait for the newer
answer is 2 s at most, and the empty sheet has «Назад» meanwhile. A leader whose **other device** is on the board opens at `teacherPage`, silent; he announces the sheet he had left only when no device of a leader is there but this
one — asked once the list of those who are there has come.

---

## 6. Where everything stands

Heights 44 in islands of 52 (4 of padding), gaps 2 inside, 8 between islands; safe areas not counted. Glass of the kit for islands and notes, as today.

### 6.1 The top, phones

Title island: back · undo · redo. Right island: sheets · «⋯».

| | 320 | 360 (also low, 480 high) | 375 | 430 |
|---|---|---|---|---|
| title island | 120 (buttons **36**, R12) | 144 | 144 | 144 |
| one to one: `‹` 36 · `2 / 5` 44 · `›` or `+` 36 · `⋯` 44 | 174, 2 left | 174 | 174 | 174 |
| group: `Полина З. ▾` · `⋯` 44 | button 122 | 138 | 153 | 190, the most |

- One to one on the last sheet **«+» stands in the place of «›»**, for both roles; a tap on it within 600 ms after a turn does nothing (in the list and in «⋯» it does). A group has no arrows on a phone: the list turns, «Новый лист» is in it and in «⋯».
- `boardTitleButton(available) = available < 334 ? 36 : 44`, beside `toolButtonWidth`.
- In the button: 8 · name (`captionStrong`) · 4 · `chevronDown` 16 · 8. «Общий лист · 2» is 96 wide, «Александра М. · 2» 114: R13.
- In «⋯» of a phone: the head with the two sentences of R14 · «Мои номера» · people · follow · «Новый лист» (both roles) · a leader: lock · zoom with the percent · whole / full width · grid · last a
  leader's «Очистить лист». People are 28-pt rounds in rows of 48, as now.

### 6.2 The top, tablets

| | 768 … 899 | 900 … 1023 | 1024 … 1179 | ≥ 1180 |
|---|---|---|---|---|
| title island (**CORRECTION**: back · undo · redo · title, as on a phone — with the title before them they moved by 60 pt whenever the teacher went to another sheet, and «Вернуть» came under the finger that pressed «Отменить») | back · title · undo · redo | the same | the same | + `keptUntil` from 1100 |
| people (four rounds, then +N: 132) · pupil's eye (68 with the teacher in it) | yes, the eye without words | yes | yes | yes |
| «Мой лист» (pupil, group) | in the notes | button 76 | button 76 | button 76 |
| `‹` · sheets · `›` | name ≤ 150; one to one «+» for «›» on the last | ≤ 150, both arrows | ≤ 190 | ≤ 190 |
| `+` · lock · bin | in «⋯» | buttons (lock, bin: leader) | buttons | buttons |
| the eye when the teacher is on another sheet | eye; the words are in the notes | `goShort` and an arrow | `goShort`; one to one «Учитель на листе 3 →» | the full words |
| right island, pupil / leader | ≤ 495 / 425 | ≤ 654 / 574 | ≤ 694 / 614 | ≤ 850 / 614 |
| left for the title island, pupil / leader | ≥ 241 / 311 | ≥ 214 / 294 | ≥ 298 / 378 | ≥ 298 / 534 |

The sums are of the fullest case: more than four people and the longest name. The title gives way first, as on the site. The lit eye and the lit «Мой лист» are both filled only when the teacher stands
on the pupil's own sheet.

### 6.3 The bottom, from below

| | phone | tablet |
|---|---|---|
| tools | 8 … 60; nine, 36 wide at 375–430, 35 at 360, 32 at 320 (94 R26, as today) | 12 … 64, in the middle |
| colours **or** «Обведи решение рамкой» | 68 … 112; at 320 two rows, … 146 | 72 … 116 |
| **notes** | over them: 120 … 164 (320: 154 … 198); on another's sheet there are no colours: 68 … 112 | 124 … 168 |
| the name of a pressed tool, 3 s | over all of it | the same |
| zoom | in «⋯» | left, in the row of the tools from about 780 on; narrower one row higher, 76 … 128 |

★ `board-notes.tsx`, glass islands 44 high, gap 8, wrapping, in the middle:

| Note | When | On |
|---|---|---|
| `wb.sheets.watchOnly`; in the same island «Мой лист →» (317 together; under 350 pt two islands) | another pupil's sheet is open | every width |
| «Мой лист →» (104) | he has one, a shared one is open | under 900 |
| «Учитель на листе 3 →» · «Учитель на листе «Полина З.» →» (≤ 267) | O and the teacher is on another sheet | 350 … 899 |
| `wb.follow.goShort` with the eye (111) | the same under 350 pt; and everywhere under 900 when he follows nobody and the teacher is on **this** sheet [MOBILE] | under 900 |

- Two rows at most, by these widths. On a tablet whose zoom stands one row higher the notes are at most `available − 2 × (zoom + 8)` wide, or they lie on it.
- The two that lead to the teacher go while there is no stream; «Мой лист» works offline. `watchOnly` is announced once.
- On another's sheet the drawing tools, «Сдать», «Отменить», «Вернуть» are grey, the hand moves the sheet, the chosen tool is back on his own.

**At the top in the middle** nothing moves: banner · the pill of whom one watches · the bar of a selection or the question of «Сдать» · the line that goes by itself.

### 6.4 Beside the window of a call

| Window | It stands |
|---|---|
| phone, folded (216 × 44, the default over a board) | on the floor of today, 168 over the edge (204 under 375): over one row of colours and one row of notes it stands 2–4 pt higher; it goes up by a row only when a second one comes. The top edge is 52 pt higher than today: the row of «К учителю» is gone |
| phone, open | the same floor and roof; under the bar of «Сдать» (`roofAt`, =) |
| tablet, a pupil's 280, a teacher's 320, right | 136 over the edge, from 1100 on 68; the notes of 768–899 reach under it, so it goes up by 40 and comes back. From 900 on the two do not meet |

★ `setBoardNotes(rect | null)`, `useBoardNotes()` in `src/services/call/beside-board.ts`. `freeArea`: on a board `blocks` = the notes as one `FooterBlock` (`top` less the edge of 8); `floorAt` does
the rest. The window changes **no inset** of the sheet: it floats, and what is put on the sheet keeps off it.

---

## 7. The question at the entry

### 7.1 States — ★ `src/components/ai-consent/{ai-consent-entry.tsx, entry-logic.ts}`

Drawn once, in `src/app/_layout.tsx` inside `LockGate`, after `<CallHost />`.

| State | When | Seen |
|---|---|---|
| **quiet** | not a pupil, signed out, `asksAtEntry` false or not read | nothing |
| **waiting** | `asksAtEntry`, but not all of §7.2 has been true for 400 ms | nothing |
| **up** | the window stands, latched: a lock, a turn, a split, another page under it do not take it down | no ✕, no handle; a tap beside, a drag, Android back, Esc do nothing |
| **sending** | pressed | spinner in the pressed button, both locked |
| **failed** | the answer could not be recorded | the refusal over the buttons, **✕ and the handle**; everything closes it. Nothing has moved: their room was kept |
| **passed** | ✕ after a failure | nothing until R22; a hand-in asks |

| Event | quiet | waiting | up | sending | failed | passed |
|---|---|---|---|---|---|---|
| `asksAtEntry` true | → waiting | | | | | after the mode had left `ask`: → waiting |
| all of §7.2 for 400 ms | | → up | | | | |
| one of them is lost | | starts anew | stays | stays | stays | |
| a button (the first 400 ms are deaf) | | | → sending | | → sending | |
| recorded, or only the answer was lost and the server has it | | | | → quiet, the page is read again | | |
| no connection, `429`, `500` | | | | → failed | | |
| `409 aiConsentBlocked` | | | | → failed, and the state is read again → quiet | | |
| he, a parent, a teacher has answered elsewhere; the AI is off for everybody | | → quiet | → quiet | his own answer decides | → quiet | → quiet |
| sign-out, «Войти с паролем», another account | | → quiet | → quiet | → quiet | → quiet | → quiet; one's ✕ is not another's |
| the app is closed | | nothing is answered: asked at the next start | | | | asked again |

The window, its words, the 97 %, the link to the full text: `AiConsentSheet` of 100 §5.1, ★ `atEntry`. `send` is taken out of the hook as ★ `useSendAiAnswer()`, used by both. On success the answer is
written into `qk('consent','getAiConsent')` **at once**, and `ask()` of a page looks there first: who pressed «Разрешаю» and then «Сдать» is not asked twice.
**Nothing starts by itself after an answer at the entry** (96 R38).

### 7.2 All of it, for 400 ms

1. role STUDENT, signed in, `asksAtEntry`;
2. the launch picture has gone (R21);
3. no lock cover;
4. the front route is a page of his: first segment `(student)` or `settings` (R19);
5. no other native window is open — ★ `useNativeWindows()`, whether an `<OverlayCoverSlot />` is mounted — and no picker or camera of the system is in front: iOS refuses a modal over another one,
   and it would never be seen.

The cases one by one (deep link, reminder, lock, call, sign-in with an easy password, offline start, `503`): file R §2.1.2. A pupil whose app starts without a connection meets **no window**: nobody knows whether he was asked.

### 7.3 The rest

The question at a hand-in, 100 §5.2–§5.6, is unchanged and now rare. After an only permission is cancelled while a page is open, the window comes on that page by itself (`student-deadlines-changed`),
behind an open sheet when it has closed. The teacher's line reads «О нейросети спросим ученика, когда он зайдёт на сайт.» (R25).

### 7.4 Documents

`npm run sync:i18n` brings `consent`, `privacy`, `terms` of **1 January 2027** (one sentence changed in each) and keeps `recommendations` of 27 December. Nobody is asked again: `CONSENT_VALID_SINCE`,
`TERMS_REQUIRED_SINCE` stay. The words of the pupil's window and of the parent's message have not changed by a letter. `setAiConsent` sends the new version by itself.

---

## 8. API

### 8.1 Members and signatures — 13 members, **147** methods

`API_METHOD_COUNT = 147`, sum «13 + 10 + 11 + 24 + 4 + 31 + 3 + 3 + 19 + 7 + **11** + 4 + 7 = 147». No new screen, route or `NavTarget`: 44.

```ts
// ── 11. board (9 → 11) ──
/**
 * ★ `POST /board/{lessonId}/pages` · S T D · a new sheet; its number is given by the server, so two who press at once have two. A pupil's is his own on a
 * named board, a leader's is shared and becomes `teacherPage`. Scope `api:whiteboard-page`. Publishes `state`. Not an op: never queued, never repeated by itself.
 * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` · `403 boardLocked` · `403 boardPagesLimit` (a leader) ·
 * `403 boardStudentPagesLimit` (a pupil: the last five, or his ten) · `429 rateLimited`.
 */
addPage(lessonId: string, input: { clientId: string }): Promise<{ page: number; owners: SheetOwners }>;
/**
 * ★ `POST /board/{lessonId}/call` · leaders · «Все ко мне» (`teacher`) / «Все по своим листам» (`own`); reaches who is on the board now, stored nowhere. `page` — the
 * caller's sheet. Scope `api:whiteboard-call`. Publishes `call`.
 * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` · `403 boardLeaderOnly` · `400 invalidData` · `429 rateLimited`.
 */
callStudents(lessonId: string, input: { clientId: string; to: WhiteboardCall; page: number }): Promise<void>;
```

### 8.2 Existing methods

| Method | ✎ |
|---|---|
| `board.getBoard` | gives a latecomer his sheet before the snapshot; ✗ `pageLimit` |
| `board.applyOps` | pages are parsed against 60 and applied against `pageCount`; a create on another's sheet is **skipped** and not in `taken`; a `state` op has no `pageCount` |
| `board.sendLive` | + `403 boardForeignSheet`, not for a `cancel`; order locked → sheet → foreign |
| `board.uploadImage` | + `403 boardForeignSheet` |
| `board.sendPresence` | the server remembers the sheet of the member |
| `board.submitRegion` | + `403 boardForeignSheet`, after `lessonNotActive`, before the numbers |
| `consent.getAiConsent`, `setAiConsent` | answer + `asksAtEntry` |
| `planner.issueHomeworkPlan` | `failed[].code` + `"planRunning"`, asked before `emptySet` |
| `studentStudy.signUpForLesson`, `planner.decideJoinRequest` (approve) | the one who came gets his sheet at once when the board is open |

### 8.3 Types, codes, limits, events

| | |
|---|---|
| `SheetOwner`, `SheetOwners`, `WhiteboardCall` | ★ re-exported from the domain: `{ id; name }` with a **short** name · `ReadonlyArray<SheetOwner \| null>` · `"teacher" \| "own"` |
| `WhiteboardState` | ★ `owners: SheetOwners`, `[]` — no named sheets |
| `WhiteboardMember` | ★ `page?: number`; absent — he has not said |
| `WhiteboardConditionGroup` | ★ `studentId` |
| `BoardView` | ✗ `pageLimit` → `whiteboardPagesFor(role, owners)` |
| `StudentAiConsent` | ★ `asksAtEntry: boolean` = the mode is `ask` and the AI checks homework in this school |
| `IssueFailureCode` | ★ `"planRunning"`, a field of a `200` |
| Codes, 403 of an endpoint (no sign-out, no `/me`: 94 R7) | ★ `boardForeignSheet` (`ac.foreignSheet`; of `submitRegion` `dict.apiStudent.lessonSubmissions.boardForeignSheet`) · ★ `boardPagesLimit` (`ac.pagesLimit`) · ★ `boardStudentPagesLimit` (`ac.studentPagesLimit`) |
| `RATE_LIMITS` | ★ `api:whiteboard-page` 40 in 600 s · ★ `api:whiteboard-call` 60 in 60 s; per user, `board.addPage`, `board.callStudents`. ★ `whiteboard:student-pages` 10 in 43 200 s by lesson and pupil, over it is `boardStudentPagesLimit`, not a `429` |
| Limits of the board | `WHITEBOARD_MAX_PAGES` 30 · ★ `_MAX_PAGES_PER_STUDENT` 10 · ★ `_LEADER_PAGE_RESERVE` 5 · ★ `_PAGE_CEILING` 60 · ✗ `_REGION_MAX` |
| Stream of a board | ★ `{ type: "call"; to: WhiteboardCall; guide: string; page: number }` · `state` with an empty `clientId` when a latecomer got his sheet |
| Shell events, notifications, journal | none new |

### 8.4 What the server sends of a name

`getBoard`, every `state`, `addPage`, the PDF: `shortSheetOwners`. The picture of «Сдать»: no name at all. `tests/mock-board-sheets.test.ts` looks for a surname in every answer and event.
**CORRECTION**: the list of those who are there (`presence`) as well: it sent `user.name` whole to every pupil, and the test had taken it out before it looked. `WhiteboardMember.name` is the name of his sheet, of a teacher the same
short form. **The site still sends the whole one** (§17).

---

## 9. What is kept on the device

| What | Where | Life |
|---|---|---|
| ★ the own sheet `{ lessonId, userId, page }` | AsyncStorage `shbz-board-page`, one record, the last board | written at each → O on a sheet that is not foreign; erased by «К учителю», a sign-out, new demo data (`forgetParkedBoards`) |
| places of the sheets, state F · S · O, what can be undone | `board-memory` | this run of the app, until the board closes |
| lines that have not gone | `boardParking`, `boardDisk` | as now. ✎ No `state` op is kept any more (**CORRECTION**: nor in `boardParking`); one an older app has left is dropped **alone**, the lines beside it are sent. ✎ A line whose sheet has become somebody else's is not sent, and that is **said** (`ac.foreignSheet`): file B §2.8 |
| a photo that has not gone (**CORRECTION 2**) | `BoardEngine`, `boardParking` | without a connection it stays on the sheet and goes by itself, as a line does (95 C8 took it off after the first failure; the site still does), while the app runs; not on the disk. Refused because drawing is off → `board-memory` `photos`, put once it is allowed again. **CORRECTION 3**: with the **id** it has been on its way under, so that a repeat is a repeat: the server may have had it since an attempt whose answer was lost. After such an attempt, and after every refusal, the board is read: where the picture stands now, and whether it is there, is the server's word; one that stands on his sheet by then is sent again from where it stands, not from a free place. One whose sheet is another pupil's by the time it is allowed cannot be put, and that is said |
| an answer of `getBoard` | the query cache | 7 days; **buster v6**, or a kept answer without `owners` reached the screen |
| ✕ of the entry window | memory | R22 |
| `getAiConsent` | memory, as every answer of `consent` | – |
| the place of the call's window over a board | `shbz-call-window:<user>` | = |
| news that came with the bell closed (R §2.9 row 5) | memory, ★ a store beside `use-shell-data` | until the bell opens, or a sign-out |
| the demo school | revision 12: stored schools are seeded anew, `tests/people/year.ts` is run again | |

**CORRECTION 3 — what one user has begun neither speaks nor acts once he has signed out**, also when it is he himself who signs in again. A sign-out empties the memory of the answers, but what was on its way lived on: «Сдать» of a board
waited for the last photo and then left with the token of the next pupil, and its answer was written under a key that has no user in it. It is closed in one place for the whole app, not at each button:
- a request belongs to the session in which its chain was begun: `useApi()` and `useFileService()` are clients of that session (★ `apiOfSession`, `filesOfSession`, given by `SessionProvider`). Once it is over they send nothing — what is asked of them then is refused as the server refuses who has no session, and nobody is signed out for it —, and an answer still on its way is told to nobody. Who is not signed in has a client as well, and a new one at every step of the start: a stored session may end before its user was shown, and the page of the sign-in still reads the contact of the school and the legal documents;
- the callbacks of a mutation go with its session, whatever it has waited for (`createAppQueryClient({ endedSessions })`);
- a changed password is the same session. What outlives the sessions on purpose — the unsent notes, the photos of a solution — has an owner and asks for him itself (`PendingWriteContext.isOver`, `UnsentPhotosStore.session`); `BoardEngine.dispose` says «has not arrived» to whoever waits for it.

---

## 10. The teacher, the rest, the motion

### 10.1 ★ `src/domain/last-press.ts` (pure) — a mark is never switched off while it is being saved

One request per number at a time. A press during it is shown at once and **waits**; the last one wins; it goes when the first is done, unless it says what has just been saved (value, and `seen` of a
homework). Refused → nothing more is sent, the number goes back to what the **server has taken last**, and `keepLostMark` keeps the **last** press. The loop lives in the `mutationFn`, so a page that
is left does not drop it. Places: file R §2.4. `StatusOptionGroup` ★ `busy` → `accessibilityState.busy`, no paling.
**CORRECTION**: the queue lives outside the page, one for each (★ `useLastPress(scope, same)` of `@/services/lost-marks`: `homework:<student>`, `card-lessons:<student>`, `lesson:<id>`): opened again while an answer was slow, the page
knew nothing of the press that waited — the number stood without a mark, and the older press reached the server after the new one. What is on its way is drawn from there.
**CORRECTION 2**: two keepers, not three: `homework:<student>` and `lesson:<id>`. «Занятия» of the card and the board of the lesson are one queue for each lesson (★ `lesson-marks` of `@/components/lessons`, `useLastPresses`): a mark on its way on the card was
unknown to the board of the same lesson, and two requests ran at once. And the second tap of a double tap on a mark is not «take it off»: the same button is deaf for 400 ms after a press of its own; another mark goes at once.
**CORRECTION 3**: what belongs to the queue lives with the queue, and both pages read it from there; neither keeps a copy. The request of one page carries the press of the other, so the one the teacher looked at
knew neither why the last press was refused nor for how long marks wait, and the board laid a mark it had saved itself over the newer one of the card.
- What was **saved last** — `saved()` of the queue, by number, with `savedAt` of the server: the board draws it over a read that is not later than that. A press does not empty it, it lies over it; the next one that is taken replaces it.
- **Why** the last press was refused — `LostMark.refusal`, beside the mark that is lost: it goes with it (saved after all, pressed again, ✕). Closed on the card, or the card is left, or the teacher does something else in that lesson there — the words have been read, the mark is lost all the same.
  A number another leader has taken out (`404`) has no row to say so at: the page in front says it, once, whoever sent the mark — the board at its top, the card in that lesson.
- **How long** marks wait — one wait for the marks of all lessons, one for those of all homeworks (`useMarksWait('lesson' | 'homework')`), as the server counts them: `api:lesson-item-result`, `api:teacher-number-status`. It outlives the
  mark, its ✕ and the page.
- A sign-out and new demo data empty all three, as they empty the queue; a refusal that comes after it is nobody's.
- The **cache** of a page holds only what the server has taken. What is on its way lies over it, and nothing has to be put back: a mark that was never saved does not go to the disk as if it were.
- The 400 ms belong to **what is marked**: the item of a lesson, the number of a homework. Rows and the foot of a number are mounted anew for each; the bar of a lesson (`ItemResultBar`) stays when another number is picked, so its group of marks has the
  `key` of the item: «решила», the next number, «решила» within 400 ms marks both.
Both pages press with `pressLessonMark` and send with `sendLessonMark` (`lesson-marks` of `@/components/lessons`); a page adds only what it reads again.

### 10.2 The small ones

`planRunning` (R24) · Enter of the broadcast (R28; **CORRECTION**: it empties the field for the next name; **CORRECTION 2**: it decides among **everybody found**, not among those who are not ticked yet: after one of two namesakes had been tapped it ticked the other) · a picked number of «Добавить номер» that has reached the set is not picked any more
(**CORRECTION**, ★ `stillPicked`: it came back ticked when it was taken out again with the sheet open) · `MAX_TIMELINE_DAYS` 366, `STREAK_WINDOW_DAYS` its own 112 · the rest of file R §2.6 the app has right already or does not have. «Раздел временно
недоступен» for a broken base: has it right.

### 10.3 Motion — what changes (file R §2.9 has all fourteen rows)

| | Do | Who |
|---|---|---|
| The stamp of a mark | plays only after the own press, 160 ms, not on every mark that stands | SHARED |
| A leaving window | `BottomSheet`: `pointerEvents: 'none'` while `!visible` — the second tap on «Удалить» was taken | SHARED |
| News with the bell closed | lit when it opens, once | B |
| The counter of the bell | jumps when it grows, also 0 → 1, never at a start, never with reduced motion (`bumpCounts`) | SHARED, B |
| The file viewer | no slide with reduced motion | C |
| The pupils of «Новое занятие», «Новое ДЗ» | pale while a search is on its way, as the other lists | C |
| The board | its toast and notes appear at once (R27); its sheets have the kit's motion | – |

---

## 11. Fixtures, revision 12 (SHARED, one author)

**Boards** (`fixtures/boards.ts`). `les_live`, in the middle of an open lesson: Артём, Кирилл (has not come), Полина; `teacherPage: 0`, six sheets, everything `fitsSheet`, nothing touches. Coordinates: file B §3.5.

| Sheet | Owner | On it |
|---|---|---|
| 1 | shared | card 010203, Анна's derivation in a rectangle, the photo |
| 2 | Артём К. | ★ card 010213, his line |
| 3 | Кирилл З. | empty |
| 4 | Полина М. | card 010205, her two lines — what she can hand in |
| 5 | Полина М. · 2 | ★ one line |
| 6 | Общий лист · 2 | Игорь's two lines |

| Asked for | How it is seen |
|---|---|
| a pupil on his own sheet, the teacher on another | Анна opens it: Артём's round stands at sheet 2, she is on 1. Полина: «Мой лист» → sheet 4 and at once the note «Учитель на листе «Общий лист» →» |
| another's sheet | Полина, row 2 of the list |
| a latecomer | let Мария in: sheet 7 «Мария В.» while the board is open |
| a group board made on its first opening | `les_live_igor` |
| one to one | `les_dasha_soon`: made on the first opening with one sheet, `1 / 1` and «+»; **not seeded**: many tests begin there |
| thirty sheets | by a test; for the eye `/dev-ui?open=board-sheets` |
| asked at the entry | Кирилл |
| the answer fails | `forceNextError` of `consent.setAiConsent` in Demo data; for the eye `/dev-ui?open=ai-consent` (=) |

**Consents** (`fixtures/consents.ts`): ★ Тимур own **yes** today, an hour before the seed or, if his account is younger, the minute it was made; ★ Вера own **yes** −2 d. Row 1 of 100 §4.1 is Кирилл
alone; the parents' states and both counters do not change. Every row takes the new `CONSENT_VERSION` by itself.

`personas.ts`: Кирилл «is asked about the AI as he comes in»; Тимур «has allowed the AI»; Полина, Артём «a sheet of his own on the running board». `coverage.ts`: ✎ `board.open.twoPages` →
`board.sheets.named`; ★ `board.sheets.secondOfOne`; ★ `consent.entry.asked`; ✎ the one of row 1. PDF sample: ★ `assets/mock-files/board-pdf.pdf` (R16), for
`les_open_past` and `les_g_unfinalized`; the script gets `--only <file>`, so that the other samples keep their bytes.

---

## 12. Texts

All site texts by `npm run sync:i18n -- /home/user/web_shetya`. New keys and where they stand: file B §4.1, file R §4.1. Afterwards `rg -i "страниц" src/i18n/mobile/board.ts
src/lib/i18n/dictionaries/whiteboard.ts` finds only «Страница обновится сама» of a board that is not open yet — a page of the app, not a sheet.

`src/i18n/mobile/board.ts`:

| | ru | en |
|---|---|---|
| ✗ `a11y.page`, `a11y.canvas`, `toTeacher`, `openUntil`, `openUntilShort`, `menu.fit` | → `wb.actions.pageLabel` / `wb.sheets.pageLabel`, `wb.follow.goShort`, `wb.keptUntilFull`, `wb.keptUntil`, `{percent} %. ` + `wb.actions.fit` / `fitWidth` | |
| ✎ `menu.clear` | Очистить лист | Clear sheet |
| ✎ `shared.student` | Все видят, что ты пишешь | Everyone sees what you write |
| ✎ `shared.staff` | Кто войдёт, увидит всё | Whoever comes in sees everything |
| ★ `menu.wholeAlready` | Лист уже виден целиком | The whole sheet is in view |
| ★ `notDone.addPage` | Новый лист не добавлен | The sheet was not added |
| ★ `notDone.call` | Ученики не позваны | The students were not called |
| ★ `notDone.handIn` | Решение не отправилось | The solution wasn't sent |

Said by nobody, because the screen shows it: that a sheet is A4, that the pen does not write beside it, that somebody has a sheet of his own, that he is asked at the entry. Not shown, as before:
`wb.follow.on`, `wb.follow.hint`, `wb.help.*`.

---

## 13. Who does what

An area that needs a shared file writes it in its report. Every package runs the checks of its own files, with ports and labels of its own; `tests/visual` never with `--update`. Nobody touches
`src/ui/glass/**`, `src/navigation/dock*`, `src/ui/launch-art.tsx`, `src/providers/launch-*`, `src/screens/shell/LaunchScreen.tsx`, `tests/visual/accepted`, `tests/visual/check.mjs`,
`tests/people/**`, `CLAUDE.md`. No new dependencies, no commits.

**SHARED** first (one agent, or S1–S3 and S4–S7 one after the other); at its end `tsc`, `eslint` and the unit tests are clean and the board works as before on the new data:

| Step | |
|---|---|
| S1 | `sync:i18n` with the legal documents; the smallest compile fixes |
| S2 | domain: ★ `whiteboard-sheet`, `whiteboard-owners`, `whiteboard-undo`, `whiteboard-own-page`, `whiteboard-card` (R7); ✎ `whiteboard`, `whiteboard-budget`; ★ `plan-state`, `last-press`, `count-bump`; ✎ `progress-timeline`, `student-streak`. With the site's tests. Old exports: R30 |
| S3 | §8: types, `client.ts`, codes, limits, `contract-drift`; the buster |
| S4 | mock: `rules/board.ts` (owners, `addPage`, `callStudents`, ★ `ctx.board.giveSheets`, short names), `members/board.ts`, `store/schema.ts`, the two lines in `signUpForLesson` and `decideJoinRequest`, `asksAtEntry` |
| S5 | §11: fixtures 12, coverage, personas, the PDF sample, the recount |
| S6 | kit and services: `BottomSheet` (★ `grabber`, `pointerEvents`, the backdrop out of the accessibility tree while it cannot close), `StatusOptionGroup.busy` and the stamp, `CountBadge.armed`, `useNativeWindows()`, the counter of pickers in `@/services/photos`, `beside-board` (`setBoardNotes`), `BoardCardMath` and `services/board-region` (R7; grid 20, `#e3e8ef`, one unit wide) |
| S7 | `docs/foundation.md`, section «Sync of 01.01.2027 (101)» |

| Package | Files | Work |
|---|---|---|
| **A1** board: paper, view, gestures, engine, outbox, follow | `src/screens/board/**` and `src/i18n/mobile/board.ts` while it runs (the strings it needs); `src/services/board-outbox/**`; `src/mock/rules/board-script.ts`; the leftovers of R30 | §3, §4.3, §5, §9; the scripted participant (file B §3.5). The islands keep their look and call the new functions; the sheets can be turned, added and followed at the end |
| **A2** board: islands, list, menus, conditions, hand-in, PDF page — **after A1** | `src/screens/board/**`; `src/screens/lesson-call/{window-logic,use-call-area}.ts`; `src/i18n/mobile/board.ts`; `src/app/dev-ui.tsx` (two addresses) | §4.2, §6, §12, file B §2.7; R12, R13; `/dev-ui?open=board-sheets`, `?open=board-notes` |
| **B** shell, consent, legal, developer | `src/screens/{shell,legal,developer}/**`; `src/components/{ai-consent,consent-counter,legal}/**`; the one line in `src/app/_layout.tsx`; `native-tests/support` | §7, §10.3 (bell), R28; ★ `passEntry(userId)` for the native tests that need Кирилл unasked: it marks the store of the entry as passed |
| **C** teacher, planner, pupil's homework and lesson, call, motion | `src/screens/{teacher,planner,calls,content,stats,student}/**`; `src/screens/lesson-call/**` but A2's two; `src/components/files/file-viewer-modal.tsx`; `src/mock/members/planner.ts` | §10.1, R24, §10.3 |

**Built in SHARED already**: the scripted participant (`rules/board-script.ts`, with its tests: turns, both calls, quiet members; the script keeps two lines of its own on a sheet, not four), `planRunning` in
`issueHomeworkPlan`, `board-disk` without `state` ops, `BoardEngine.addSheet` (the answer to «Новый лист»), `screens/board/board-insets.ts` (the insets of §3.3). Of R30 `whiteboardPageLimit` and `WHITEBOARD_MIN_SCALE` are gone: nothing read them. What is left for
an area is marked `// SYNC-TODO(A1 | A2 | B | C)`. New in the kit beside S6: `BottomSheet showClose="room"` — without it the title of the entry window would break anew when ✕ comes —, `IconButton badgeArmed`, `useSystemPicker()` of `@/services/photos`.

A1, B and C run side by side. **FINISH** (the orchestrator): SYNC-TODOs, `m` strings nobody reads, the whole `npm run test`, `test:native` and `test:visual`, a look at every new picture, then the
layout accepted once (96 R44), `tests/people/year.ts` run again, `CLAUDE.md` (§17).

`tests/visual/screens.mjs`, one line each: A2 — account `dasha@example.com` `['solo-board', '/board/les_dasha_soon', { still: false }]`, and `['board-sheets', '/dev-ui?open=board-sheets']`,
`['board-notes', '/dev-ui?open=board-notes']` beside `consent-window`. B — none: `ask-homework` changes its picture. To be accepted anew: both `*-board`, `ask-homework`, `legal`, `legal-privacy`,
`teacher-consents`, `dev-consents`, `teacher-student-ask`.

---

## 14. Checklist and tests

### 14.1 Seen with the eye

Phones 320, 375, 430, a low window of 480, a tablet upright and on its side, half of a tablet; light and dark.

- [ ] the sheet never leaves the window: pinch, throw, turn, split, half and back — and turned back it stands as it stood
- [ ] it opens at full width, first line under the islands; whole ↔ full width; on a tall phone the row is grey with its reason
- [ ] dark: a dark desk, a white sheet, islands that can be told from the desk, the clock readable when zoomed in
- [ ] a pen put down beside the sheet moves it; a line led over the edge ends there; nothing selected, copied, put or scaled leaves it
- [ ] a card on free paper, not under a call; the pen is still in the hand; written under it here, it is under it at 14 / 28 (R7)
- [ ] 320: no island lies on another (today two do); nine tools, two rows of notes, a strip of a call — nothing covered
- [ ] group: names, rounds, both calls, a second sheet told from the first on every width; one to one: nothing of it
- [ ] two who add a sheet at once have two; a double tap adds one; a tap right after a turn none; ten and the last five refused, each in its words
- [ ] every cell of §5; two leaders; a call in the middle of a stroke, of a pinch, twice; a leader who watches a pupil
- [ ] another's sheet: nothing can be drawn, put or handed in, in the app and at the server; a tap opens a card
- [ ] the own sheet after «К занятию» and back, after a restart; another pupil signed in — nothing
- [ ] a frame of «Сдать» survives a turn, a call and an iPad that is turned; no name in the picture, no surname in any answer
- [ ] lines drawn offline, the app closed, the sheet locked or gone: each is sent or its loss is said
- [ ] Кирилл: cold start, sign-in, a link to a homework, a reminder, with the app lock → the window once, after the launch picture; both buttons in sight on 320 × 568 and with a large font; «Без
  нейросети» lets him in the same way; restart → nothing
- [ ] no connection at the press → the refusal, ✕, nothing has moved; at the start → no window, later one, never over a sheet
- [ ] every pupil but Кирилл → no window; `/board` and `/call` by a link → none until he is back
- [ ] «с ошибками» then «решено» faster than the answer, in all three places; the second refused; the page left between the two
- [ ] «Подобрать заново» for one of two, «Выдать всем»: one issued, one named
- [ ] a double tap on the confirming button acts once; a mark that stands does not jump; news with the bell closed is lit once

### 14.2 Tests

Files B §6 and R §6 with these on top:

| File | What | By |
|---|---|---|
| ★ `tests/whiteboard-sheet`, `-owners`, `-own-page`, `plan-state`, `count-bump` | the site's, 1:1; `-sheet` also the two tables of §3.3 | SHARED |
| ★ `tests/whiteboard-card` | one line, two lines, a formula: 14 / 28 in the estimate, on the screen's props and in the picture alike | SHARED |
| ★ `tests/mock-board-sheets` | §4.1, §8.2, §8.4: owners, latecomer once, an old board, the limits, `call`, foreign ops · live · image · hand-in, no surname anywhere | SHARED |
| ✎ `contract-drift`, `mock-shell`, `mock-consent`, `mock-fixtures`, `shell-query-client`, `teacher-consents`, `legal-documents` | 147, `asksAtEntry`, six sheets, v6, the new words | SHARED |
| ★ `tests/board-follow` · ✎ `board-pointer`, `-places`, `-engine`, `-disk`, `-memory`, `-logic`, `-presence`, `mock-board-script` | §5 cell by cell, guide, a waiting call, opening; file B §6 | A1 |
| ✎ `tests/call-window` | the block of the notes; no row at the top; on a phone one row of notes moves the strip by 4, two by a row | A2 |
| ★ `tests/board-layout` | the sums of §6.1–6.3 for each width: nothing overlaps, `boardTitleButton`, two rows of notes at most | A2 |
| ★ `native-tests/board-sheets` | both platforms: list on a phone and a tablet, thirty rows with the footer in sight, the notes of each state, one to one without any of it | A2 |
| ★ `tests/ai-consent-entry` · ★ `native-tests/ai-consent-entry` | every cell of §7.1; the timing of R21 by a clock | B |
| ★ `tests/last-press` · one native test in each of the three places · ✎ `teacher-fixes-round4` «#317», which pins the bug | §10.1 | SHARED, C |

---

## 15. Corrections written into the two files

| File | Note |
|---|---|
| `101-sync-board.md` | R2, R3: desk, ring, shadow, grid line (§2.1) · R4: the strip under the clock (§2.1) · R6: a tap opens a card for both roles (§2.3) · R7: the card is 14 / 28 (§2.3, §7 Q2) · R12, R13: 320 pt and the number of a second sheet (§2.4) · R10: two rows of notes, widths (§2.5) · R11: who writes `window-logic.ts` (§2.5) · R16: the sample PDF is made (§3.5) · §11: `les_dasha_soon` is not seeded (=), the order of the visual lines (§6) |
| `101-sync-rest.md` | R20: who is asked, `check.mjs` (§2.1.4, §3.4, §5, §7 Q5) · R21: 1460 / 540 ms (§2.1.1, §7 Q4) · R29: 147 methods (§3.1) · §13: the component is B's, the kit SHARED's (§2.1) · `passEntry` marks the store (§2.1.4) |

---

## 16. Not ported, and what the app has instead

| Site | App |
|---|---|
| keys, `Ctrl+C / V`, paste and drop of a picture, the wheel, «?», titles on hover, the focus ring and `Tab` of the list | two fingers, «Дублировать», «Фото»; the names are spoken, a pressed tool says its own for 3 s |
| «Назад» of a browser with an old page | a kept answer of `getBoard` is the same case: §5, «waits for the first state» |
| `navigator.visibilityState` | the app in front (`useAppActive`), as now |
| the layout that draws `StudentAiEntry` and reads the page again | `AiConsentEntry` in the root layout; the keys of `AFTER_ANSWER` |
| View Transitions, `inert`, hover, panels that grow from the corner of their button, the phone menu of the header, `<details>` | sheets and the dock; R27 |
| `requestJsonAnswer`, marks of jobs without a base, HTTPS of the staging, the print script, Chromium, Prisma, `globals.css` | the server's; the mock copies what is seen |
| the year's report, the PDF of a board | samples; the real ones are the server's |

---

## 17. Owner question, and for `CLAUDE.md` and the server

**Owner** (nothing waits for it):

1. On a phone the whole width of A4 makes the text of a condition 5–7 pt, here and on the site. *Default: your rule, «во всю ширину»; a press on the condition opens it large — since the review with the pen as well (R6) —, two
   fingers enlarge the sheet.* If a pupil on a phone should see it larger at once, that is a decision of its own — and then the sheet no longer fits the width. **Answered 02.01.2027 (102 · A4): it stays so.**

What he will meet on his phone, in case he wants it otherwise: the desk is the app's own grey, in the dark almost black, not the site's blue-grey (R2) · the window about the AI does not stand over a
whiteboard or a call, only after them (R19) · condition cards are set a little smaller and airier, as on the site (R7) · the demo teacher calls everybody to him and sends them back once a visit (R15).

**`CLAUDE.md`** (the orchestrator): precedence `101-sync-contract` first, item «the sync to the site of 01.01.2027 (`353c6d2b..83601d6b`): A4 sheets of the whiteboard, named sheets, the AI question at
the entry» · 147 methods · `FIXTURES_REVISION` 12 · the whiteboard is A4 sheets: every view through `clampSheetView`, every put thing through the functions of `whiteboard-sheet`, «лист» and never
«страница» · who writes on a sheet is `canDrawOnSheet`, asked in the app and in the mock; names leave the mock short · the pupil allows the AI **when he comes in** (`AiConsentEntry`); a new place that gives a
solution to the AI still opens `useAiConsent` · a mark is never switched off while it is saved (`last-press`) · a window that leaves takes no press.

**The server**: `POST /board/{id}/pages`, `/call` and the sheet of `presence` exist on the site as they are described here; the app needs `asksAtEntry` in `GET` / `POST /student/ai-consent` and `code:
"planRunning"` in `failed[]` of the issue. **CORRECTION**: and the short name in `joinWhiteboard` (`app/api/lesson-boards/[lessonId]/events/route.ts` joins with `resolved.user.name`): by the owner's rule of 01.01.2027 no surname of another
pupil leaves the server. Three races of the site's own board were found with it (they are mended in the app, §18: 4, 5, 8). **CORRECTION 3**: `POST /board/{id}/images` looks for the author's own picture of this id **before** it asks for the lock, the sheet and the
room, and answers with it as it is (`addWhiteboardImage` asks for the lock first): the app sends a picture again when its answer was lost, and a teacher who has switched the drawing off since says nothing about the one that is there.

---

## 18. Corrections after the review

What four reviewers found in the finished sync, each repeated, mended and held by a test. «Site» — the site has it too.

| | Was | Now | Held by |
|---|---|---|---|
| 1 | The teacher opens the board on his iPad again, and the class goes from the sheet of his laptop to the one the iPad was left at | §5 «Where a board opens», rule 1 | `board-follow` |
| 2 | «Все ко мне» waited for any finger, and led to the sheet of the call when the teacher had gone on | rule 2 | `board-follow`, `board-pointer` |
| 3 | After «К занятию» the board opened at another pupil's sheet, or at the teacher's, not at his own | §5 | `board-follow` |
| 4 | An answer of `getBoard` that was late took back a newer turn and lock (site) | rule 5 | `board-engine` |
| 5 | … and a line, a picture, «Отменить» saved meanwhile: drawn twice (site) | rule 5 | `board-engine` |
| 6 | A late answer turned the sheet under a hand that wrote: a stroke across the whole of it | the table of §5, `BoardFollow.whenFree` | `board-follow`, native `board-follow` |
| 7 | A turn or a lock pressed without a connection went out after he had left | rule 6 | `board-engine` |
| 8 | «Сдано» without the last lines: they were still on their way (site) | `BoardEngine.saved(page)` before `submitRegion`, 10 s at most, then «Решение не отправилось» and the frame stays | `board-engine`, native `board-follow` |
| 9 | A turn behind a line went out after «Новый лист» | rule 6 | `board-engine` |
| 10 | The first touch on the teacher's sheet threw the framed solution away | rule 4 | `board-pointer`, native `board-follow` |
| 11 | A photo that came back to a locked board went without a word (site) | it is kept, said (`m.board.photo.held`) and put once drawing is allowed again, also after «К занятию» | native `board-follow` |
| 12 | The empty sheet for 20 s on a slow line, without «Назад» | §5, 2 s | native `board-follow` |
| 13 | Full names in the list of those who are there (site) | §8.4 | `mock-board-sheets` |
| 14 | An iPad turned back: what was written since was out of sight | R5 | `board-places` |
| 15 | The last lines under the note over the pen, the first under the bar at the top | §3.3 `below`, `above` | `board-places` |
| 16 | A tap on a condition with the pen left a dot | R6 | `board-pointer`, native `board-follow` |
| 17 | «Отменить» and «Вернуть» of a tablet moved | §6.2 | native `board-sheets` |
| 18 | A new press overtaken by an older one after the page was opened again | §10.1 | `lost-marks`, native `staff-sync-101` |
| 19 | Enter among ticked recipients; a picked number that came back | §10.2 | `developer-panel-logic`, native `developer-sync-101`; `lesson-number-picker-logic`, native `staff-sync-101` |

### 18.2 The second look

Four people looked at those repairs; what was still wrong or broken by them. «Site» — the site has it too.

| | Was | Now | Held by |
|---|---|---|---|
| 1 | A finger rests on a condition with the pen, the drawing is switched off or the eraser taken, the finger moves: an endless call (made by 16) | it moves the sheet | `board-pointer`, native `board-follow` |
| 2 | «Сдать» waited for every line of the sheet, those drawn after it too: with a slow save never | `saved(page)` waits for what stood there at the press | `board-engine`, native `board-follow` |
| 3 | … and took a line that was refused for one that had arrived | false; of what was skipped the next read of the board says it | the same |
| 4 | A lock or a turn pressed with a connection was thrown away when he left while a line was being saved (made by 7) | rule 6 | `board-engine` |
| 5 | A photo whose lock fell while it was on its way, or was not known yet (Android: the camera), was lost (site) | §9 | the same, native `board-follow` |
| 6 | A photo whose connection was lost was taken off; after «К занятию» without a word (site) | §9 | the same |
| 7 | A photo taken off while it was on its way stayed with everybody else: the `remove` was before it at the server (site) | `remove` once more when it has arrived | `board-engine` |
| 8 | Lines gone from the sheet, for seconds or for good: a save with a repeat in it, a line brought back while it was being saved, a board left and opened within one read | rule 5; what is unsent is read from the outbox itself, not kept beside it | `board-engine` |
| 9 | Two leaders within one round trip: the first kept seeing his own press | rule 5 | `board-engine` |
| 10 | A pupil who had missed a turn was led by the old device; a silent device led while the guide was away | rule 1 | `board-follow` |
| 11 | A leader who was writing when his pupil turned stayed behind under «Вы следите»; a photo ended the watching | the table of §5, rule 7 | `board-follow`, native `board-follow` |
| 12 | The sheet hung low after a bar beside a banner; another sheet opened under the banner; the last line under the note after a return; a split iPad did not come back; the toast took the touches | §3.3 | `board-places`, native `board-follow` |
| 13 | One mark, two pages, two queues; a double tap took the mark off | §10.1 | `lost-marks`, native `staff-sync-101` |
| 14 | Enter ticked the other namesake (made by 19) | §10.2 | `developer-panel-logic`, native `developer-sync-101` |

### 18.3 The third look

Three reviewers looked at those; the numbers are theirs. a – d: what was wrong in these very repairs, or beside them, found by who checked them.

| | Was | Now | Held by |
|---|---|---|---|
| 1 | Полина pressed «Сдать» and signed out; Артём, signed in on the same phone, read that «his» solution was not handed in, and had her frame with the button before him | §9: what one user has begun goes with his session | `session-isolation-round4`, native `board-follow` |
| 2 | … and with a photo on its way her frame was handed in **as his**. The same hole elsewhere: the check of a homework, a call to a parent, a note about a pupil went out in the next name; the name, the changed password and the answer about the AI of the former user were laid over the new one | the same; `saved` ends with the engine, and with false | the same, `board-engine`, `shell-pending-writes`, native `session-isolation-round4` |
| 3, 6 | A photo whose answer was lost, and then the drawing was switched off: put a second time once it was allowed (made by 6 of §18.2) | §9: it keeps its id; `addImage` recognises its own before it asks for the lock (§17) | `mock-board-images`, `board-engine`, native `board-follow` |
| 4 | «Нет связи с сервером» over a board that was all right, until the next press: the echo of a lock had come and its answer was lost, or the server had refused what it had not heard before; a lock pressed then as he left was thrown away (made by 9 of §18.2) | an echo is as good as an answer, and a refusal is one: nothing waits, the banner goes | `board-engine` |
| 5 | A photo the teacher had moved or rubbed out while its answer was lost stood for its author as he had put it; one moved and then taken off came back to another place for everybody else | the board is read after a repeat; the move goes before the removal | `board-engine` |
| 7 | The sheet went down under a finger that scrolled, by the height of the banner, and leapt back with the next point (made by 12 of §18.2) | §3.3 | `board-pointer`, `board-follow`, native `board-follow` |
| 8 | A held photo whose sheet was another pupil's by then: dropped without a word | §9: it is said | native `board-follow` |
| – | Found by the randomized run of both engines against the rules of the server: a thing came back to the sheet, or stood in another place than at the server, until the board was read again — an event of somebody else that was older than his own hand, a thing brought back that somebody had moved before, a picture given up although an attempt had been taken; and «Сдать» was held back by a line the teacher had rubbed out himself (older than all of this) | §5, rule 5; §9 | `board-engine` |
| 9 | «Решила», the next number, «решила» within 400 ms: the second mark was lost without a word (made by row 13 of §18.2) | the group of marks has the `key` of what is marked | native `staff-sync-101` |
| 10 | A mark refused in the request of the other page: no reason, no countdown, and the next press ran into the same refusal (made by the same row); of a number that had been taken out the board said nothing. The same in a homework that was left and opened again | §10.1, CORRECTION 3: the reason is kept with the lost mark, the wait for all marks of the kind | `lost-marks`, `last-press`, native `staff-sync-101` |
| 11 | The board drew the mark it had saved itself over the newer one of the card until it was read again, without a connection for good (made by the same row) | the same: one «saved last» for each number of a lesson, beside its queue | the same |
| a | After a start with a token the server no longer knows, or «Войти заново» after a start without a connection, the page of the sign-in asked nothing of the server: no contact of the school, «не загрузилось» in place of the legal documents (made by 1, 2) | §9: the client goes by the step of the start, too, not by the user alone | native `session-isolation-round4` |
| b | A line refused by the lock while the board was being read: «Сдать» waited, was told that all had arrived, and the solution went without the line (made by the row «–») | §5, rule 5 | `board-engine` |
| c | A photo that was on the sheet already — its answer lost, the repeat refused by the lock — went to a free place once the drawing was allowed, and came back when the board had been read (made by 3, with the order the site's server has, §17) | §9: it is sent again from where it stands | native `board-follow` |
| d | A stylus came down beside a palm that was framing, while a solution was being handed in: nothing began, and nobody said that no finger was left — what waited for the hand waited for the next touch (older; with 7 more waits for it) | §3.3 | `board-pointer` |

Not changed, for the owner: in a **video call** a pupil still reads the whole names of the others («В звонке: Анна Петрова, Артём Кузнецов»), here and on the site, where the whiteboard of the same lesson says «Артём К.». CORRECTION (102 · call-names): closed in the app — a pupil reads the other pupils of a call by the names of the whiteboard —, open on the site.
