# 101 · rest — everything of the sync to 01.01.2027 that is not the whiteboard (site `353c6d2b..83601d6b`)

What this file rules: the AI question at the entry of a pupil, the documents of the edition of 1 January 2027, the last press on a mark, picks that run while a
draft is issued, the small fixes of `b657bc1a`, the animations. What it does **not** rule: sheets, named sheets, who follows whom, hand-ins from the board, the PDF
of the board, their texts and codes → **board file** of this sync. A place that touches it is marked so.

Precedence inside the sync: the contract of the sync > this file > `100-sync-contract` > … Visual: `docs/design/glass-over-paper.md`. What the ten rounds of test people
decided stays: nothing of this delta overrides it here.

Markers: ★ new · ✎ changed · ✗ removed · = unchanged · **[MOBILE]** the app's own form. `st.*` = `consent.student.*`, `set.*` = `consent.settings.*`, `tc.*` = `consent.teacher.*`.

**Checked in the running app** (web export, walker): the window as it is now on 375 × 667 and on an upright iPad in the dark; a press on it without a connection; the lost second
press in «ДЗ» and on the board of a lesson (§2.4). Everything else is read from the code.

## 0. Owner decisions

| # | Date | Decision | Lands in |
|---|---|---|---|
| O1 | 01.01.2027 | The pupil allows the AI with one press **at once when he comes in**: it is on for everybody from the first day, nobody goes to the settings for it. Same window, same two equal buttons, over any page of his. Without an answer it does not close, «Без нейросети» lets him in just the same; only when the answer could not be recorded a cross appears: **the window must not lock him out**. Who has answered is not asked again. **Supersedes** 100 O2 («when he first gives it a solution») | §2.1 |
| O2 | 01.01.2027 | The question at a hand-in stays, for who has not answered at the entry: the board opened by a link, an answer that was not recorded | §2.2 |
| O3 | 01.01.2027 | The only permission is cancelled while a page is open: the window stands up on that page by itself | §2.1.2 |
| O4 | 01.01.2027 | Whatever opens with a motion closes with one; the press is `0.97` in 60 ms; «уменьшить движение» turns movement off | §2.9 |

---

## 1. Removed

| What | Where in the app |
|---|---|
| ✗ «asked when he first hands in» as the first place of the question | words only: comments of `src/domain/consent.ts`, `src/domain/legal-acceptance.ts`, `src/api/types/primitives.ts:101`, `lesson-live.tsx:74`, notes of `fixtures/personas.ts`; the question there stays (O2) |
| ✗ The lock of the three (four) marks while one of them is being saved | `review-number-row.tsx`, `review-number-footer.tsx`, `lesson-item-row.tsx`, `item-result-bar.tsx` through `lesson-board-view.tsx:632` (§2.4) |
| ✗ The «stamp» of a mark that was there when the buttons came | `src/ui/internal/status-option-button.tsx` (§2.9 row 2) |

No screen, route, method, notification or fixture goes.

---

## 2. Changed

### 2.1 ★ The question at the entry — `AiConsentEntry` (SHARED: component and host; one author)

**CORRECTION (101 §13)**: component, host line and the hook are package B's; `BottomSheet.grabber`, `useNativeWindows()` and the counter of pickers are SHARED's. The states and events as one machine: 101-sync-contract §7.1.

**Now**: nothing stands at the entry; the window is asked for by `useAiConsent().ask()` of a page (`src/components/ai-consent/use-ai-consent.tsx`) and always has ✕.

**Target**: `src/components/ai-consent/ai-consent-entry.tsx`, drawn once by `src/app/_layout.tsx` inside `LockGate`, right after `<CallHost />`. Draws nothing but the window. It is the
`AiConsentSheet` of today with ★ `atEntry`:

| | Entry, before an answer failed | Entry, after an answer failed | At a hand-in, in the profile (=) |
|---|---|---|---|
| ✕ | not drawn (`showClose={false}`), its row keeps 44, so nothing moves when it comes | there, `st.close` | there |
| tap beside · drag · Android «back» · Esc | nothing | close | close |
| the handle on top | not drawn (★ `BottomSheet.grabber`, default on; its height stays): it does not move | drawn | drawn |
| the two buttons | = equal, `outline` `lg`, 400 ms deaf, spinner in the pressed one, both locked | = | = |
| text | = `st.title / what / data / pledge`, verbatim, whole (`maxHeightRatio` 0.97) | = with the refusal over the buttons, `holdHeight` | = |
| `testID` | `ai-consent-entry` | | `ai-consent` |

The backdrop leaves the accessibility tree while there is no way to close: today it is a button «Закрыть» that would do nothing. A screen reader starts at the title. Phone: from the
bottom edge; tablet: the card of 520 in the middle, in both positions, a turn or a split keeps it. Light and dark = today's window.

Sending is the `send` of `useAiConsent`, taken out as ★ `useSendAiAnswer()` and used by both (version, the lost answer read again, `AFTER_ANSWER`). On success the host writes the answer into
`qk('consent','getAiConsent')` **at once**, then closes. ★ `ask()` of a page first looks there: an answer that is known is given without a window — he pressed «Разрешаю» and then «Сдать» before the page had been read again.
**Nothing starts by itself after an answer at the entry**: no check of photos that lie in a homework (round 5, 96 R38).

#### 2.1.1 Where it may stand

Pure ★ `src/components/ai-consent/entry-logic.ts`, tested. The window **stands up** when all of it has been true for 400 ms:

1. role STUDENT, signed in (`useOpenRole()`), and `asksAtEntry` of `consent.getAiConsent` is true (§3.1);
2. the launch picture has gone: `useLaunchReady()` and 1500 ms since the bundle began (`SHOW_MS + LEAVE_MS` of `launch-curtain.tsx`, which is not touched);
   **CORRECTION (101 R21)**: 1460 ms, with reduced motion 540 ms — the curtain's own times. With one number for both the window came after the visual check had looked;
3. no lock cover (`useOverlayCovered()`);
4. the front route of the root stack is a page of his: first segment `(student)` or `settings`;
5. no other native window is open — ★ `useNativeWindows()` in `src/ui/overlay-cover.tsx`, whether an `<OverlayCoverSlot />` is mounted (each sheet, dialog, menu, select, viewer, the crop, the bell, the number search draws one) —, and no system picker or camera is in front (★ a counter around the pickers of `@/services/photos`). Reason: iOS refuses a modal while another one is presented, and it would never be seen.

Once up it is **latched**: a lock cover, a turn, a page that changes under it do not take it down. It goes when he has answered, when ✕ is pressed after a failure, when `asksAtEntry` turns false (the parent or another
device has answered, somebody is against, the AI is off for everybody) unless his own answer is on its way, and with the session.
✕ → `dismissed`, kept in memory for this account until the next start of the app, sign-in, or until the mode has left `ask`; then he is asked anew (the site: until the layout is mounted again). From ✕ on the hand-in asks (§2.2).

#### 2.1.2 When it stands

| Case | What happens |
|---|---|
| Cold start, restored session | page → launch picture leaves → the window. Never over the launch picture |
| Sign-in | over the home; with an easy password over the settings that `SignInLanding` opens, whose request waits under it |
| Deep link to a page of his | the page opens, the window over it |
| … to the whiteboard, its PDF, the page of a call, a file | **not there** (the site: `/board` is outside the cabinet; a pen or a camera is in the hand). It stands when he comes back to a page of his; the board asks at «Сдать» |
| … to `/legal/…` | not there: public pages on the site too |
| A tap on a local reminder, app closed or open | the target opens, the window over it. If it stands already, the page changes under it |
| App lock | after the lock is opened. Locked while it stands: the cover lies over it, the window is there again after it |
| «Войти с паролем» in the lock cover, sign-out, expired session | the window goes with the session; nothing is written |
| Another account on the same device | asked for itself; the `dismissed` of one is not of another |
| No connection at the start | nobody knows whether he was asked: **no window**, the cached pages open as today. The connection is back → the read goes through → the window, by the rules of §2.1.1 |
| `503`, a broken base, a refused read | no window and no word; read again with everything else |
| The AI is off for everybody | no window; switched on → at the next read |
| The only permission is cancelled while a page is open (a teacher cancels the parent's «yes» or turns an under-age pupil on again) | `student-deadlines-changed` → `consent` is read again (`invalidation.ts:49`, is there) → the window on that page; if a sheet is open, when it has closed |
| He answers on the site, a parent answers | the same event: an open window goes by itself |
| A video call runs in its floating window | the window covers it as every sheet does (100 §5.2), the call goes on. On the page of the call: after he has left it |
| The bell, the number search, a sheet, a menu is open | when it has closed |
| The app is closed with the window open | nothing is answered; asked at the next start |
| The app was in the background for days | no «entry»: an open window is still there, an answered one is not asked again. The foreground read keeps it true |
| Something is being typed | the keyboard goes, the text stays in the field (the field is the page's) |

**Covers**: the page, the dock, the floating call, the offline strip (dimmed). **Lets through**: `st.pledge` → «полном тексте согласия» in `LegalDocumentSheet` inside this window — from the bundle, without a connection too —, from there the
privacy policy and the rules (server alone), «‹ Назад» back to the question. Nothing else: no «Выйти», no «позже», as on the site.

#### 2.1.3 The press without a connection

Spinner → `failedActionText(error, st.failed)` = «Ответ не записался. Попробуй ещё раз.» over the two buttons, and ✕ has come. Pressed again — safe (the same press within 60 s writes nothing). Only the answer was lost → `getAiConsent` says what he pressed → closed
as answered. ✕ → the page; the hand-in asks later. `429` of «Разрешаю» (`apiStudent.aiConsent.tooOften`) and `409 aiConsentBlocked` say their own text, ✕ comes as well; after `409` the state is read again and the window goes. The site says `connection.offlineStudent` for no connection; the app keeps its rule «what was not done» (`failedActionText`).

#### 2.1.4 Who is asked in the demo, and what it does to the tools

**CORRECTION (101 R20)**: in the fixtures **Кирилл alone** is asked. Тимур and Вера have allowed the AI themselves (Тимур today, Вера two days ago), so the four `newcomer-*` and the walks of the test people stay as they are. `tests/visual/check.mjs` is **not** changed and there is no `consent-entry` line: `ask-homework` is the
picture of a link to a homework with the window over it. `passEntry(userId)` marks the store of the entry as passed, without a forced failure.

| | |
|---|---|
| Asked | **Кирилл** `kirill@`, **Тимур** `timur@`, **Вера** `vera.g@` (row 1 of 100 §4.1), and every pupil a teacher creates — unless the AI was turned off for under 14 in the window of the new pupil (`under-age.tsx`, 100 §6.6): then never. Полина, if a teacher cancels the answer of her parent |
| Not asked | everybody else. `createTestMock()` and `launch.ts` give everybody a consent by default: no test of another area sees the window |
| Visual check | every screen is a cold start, so the window lies over **all four** `newcomer-*` of Тимур and over `ask-homework` of Кирилл. `tests/visual/check.mjs` needs one step after the sign-in: an account with `answer: 'allow'` gets the window answered once (the mock remembers it). Тимур gets it, his four pictures stay as accepted. Кирилл stays unanswered: ★ `['consent-entry', '/student']`, and `ask-homework` becomes the picture of a deep link with the window over it. For an unanswered account `check.mjs` waits for `[data-testid="ai-consent-entry"]` before it measures. `dev-ui?open=ai-consent` stays (the window after a failure: NO_ANSWER) |
| Test people (`tests/people`, not touched) | `start --as kirill@… / timur@… / vera.g@…` and each newcomer meets the window as the first thing; it waits for the dock, which is in the DOM under it, so `start` works. Their first answer is a part of the walk: nobody answers for them. A school saved earlier is thrown away by a new `FIXTURES_REVISION`; `year.ts` is run again |
| Native tests with `consents: 'fixtures'` and Кирилл | `work-without-ai` (97, 114, 145, 157, 431–476), `people-round10-work` 224, `settings-consent` 64 and 149, `legal-sheet` 26 and 52: ★ helper `passEntry(app)` in `native-tests/support` — one forced failure of `consent.setAiConsent`, press, ✕ — puts them where they were: not answered, asked at the hand-in |

### 2.2 The question at a hand-in and in the profile

`homework-detail.tsx`, `lesson-live.tsx`, `board-room.tsx`, `use-ai-setting.tsx`: = with the entry passed by. 100 §5.2–§5.5 hold word for word. The profile of one who has not answered: ✎ `set.ask` «Проверка нейросетью: разрешения ещё нет.» over «Включить проверку нейросетью» (=).

### 2.3 The teacher's side

`consentStateText` (`src/domain/consent-text.ts:144`) reads the new `tc.states.askMale / askFemale`: «О нейросети спросим ученика, когда он зайдёт на сайт. Родитель ещё не ответил». Seen in: the line on «Сводка», its sheet, «Согласия родителей». Shorter than
before: nothing wraps anew. No other change; the button of `under-age.tsx` in the window of a new pupil now also saves him the question.

### 2.4 The last press on a mark is queued — «ДЗ», «Занятия» of a card, the board of a lesson

**The site's bug**: the marks of a row were switched off while one was being saved; a correction pressed at once («С ошибками» → «Решено») was lost without a word. **The app has it in all three places** (seen in the walker: «с ошибками» then «решено» → «с ошибками» stays; «не решила» then «решила» → «не решила» stays):

| Place | Hook | What locks |
|---|---|---|
| Review of a homework: row, number's sheet, foot under a photo | `card/use-review.ts` `mark` | `saving \|\| blocked` in `review-number-row.tsx:121`, `review-number-footer.tsx:46` |
| «Занятия» of the student's card | `card/use-student-lessons.ts` `result` | `busy \|\| saving \|\| resultsBlocked` in `lesson-item-row.tsx:106` |
| Board of a lesson: sheet, panel, «Решение и ответ» | `planner/lessons/use-lesson-board.ts` `markResult` | `saving` in `lesson-board-view.tsx:632` |

On the site only the homework had it: a lesson's toggle is never switched off there, but two answers may come in the wrong order. One rule for the three **[MOBILE]**, ★ `src/domain/last-press.ts` (pure):

1. A press is shown at once, whatever is on its way. One request per number at a time.
2. A press during a save replaces the one that waits. The save is done → the waiting one goes, unless it says what has just been saved (value and, of a homework, `seen`).
3. Refused → nothing more is sent; the number goes back to the last value the **server has taken**, not to the one before the first press; `keepLostMark` keeps the **last** press with its own `seen` / `answers` («Повторить» sends that one).
4. The loop lives inside the `mutationFn`: a page that is left does not drop the press that waits. **CORRECTION (101 §10.1)**: and the queue outside the page, or the one opened again does not know of it; **CORRECTION 2**: one for each lesson, whichever of the two pages a mark is pressed on. `invalidate…`, `savedAt` of `pendingMarks` and «Отметка снята · Вернуть» follow the last answer, not each.
5. «Повторить» of a lost mark goes the same way. The cool-down after `429` (`blocked`, `resultWait`), a set that is being changed (`busy`) still lock.

`StatusOptionGroup`: ★ `busy` → `accessibilityState.busy`; `saving` leaves `disabled`, so the buttons no longer pale for the time of a request. «Снимаем…» (`ClearedMark pending`) =.

### 2.5 «Выдать всем» passes over a pupil whose pick is running

**The app has it**: `issueHomeworkPlan` of the mock (`members/planner.ts:2187`) issues whatever set lies there; a pupil for whom «Подобрать заново» was pressed gets the old numbers. The button counts right already (`countIssuable`, `drafts-logic.ts:390`: pending is not counted).

Target: before the empty set is asked about — `isPlanRunning({ …participant, requestedAt: participant.updatedAt }, now)` → `failed[]` with ★ `code: "planRunning"`, `message` = `apiPlanner.homeworkPlanIssue.planRunning` «ИИ ещё подбирает номера — выдайте, когда закончит.» A first pick that still runs says this too, not «Набор пуст». Older than 15 min → lost,
issued as before. Screen: the list «Не удалось выдать:» of `draft-board-notices.tsx` shows it with the name; nothing to draw. No new state of the board, no fixture: «Подобрать заново» for one of two, then «Выдать всем».

### 2.6 The other fixes of `b657bc1a`, `672dc2b3`

| Site | In the app | Do |
|---|---|---|
| The picks of «+ Добавить номер» stay until the server has taken them; a number that has joined the set is unpicked for good | **Has it right**: the three sheets wait for the answer, keep the choice with the refusal over it, close by themselves when only the answer was lost (`lesson-add-sheet.tsx`, `manual-add-sheet.tsx`, `draft-add-sheet.tsx`, round 5). A number removed again cannot come back picked: the choice dies with the sheet. **CORRECTION (101 §18, 19)**: while the sheet is open it did — the picks were only hidden; `stillPicked` drops them | – |
| Page of a number with a broken base: «Раздел временно недоступен», not «не найдено» | **Has it right**: `StudentNumberScreen.tsx:117` asks for the code `numberNotFound / invalidNumber`, `ContentNumberScreen.tsx:71` for a 404; `503` → `LoadFailure` with `shells.errorTitle` | – |
| A homework that is cancelled already answers no error when a photo could not be deleted | does not apply: in the mock the photo goes in memory. A cancelled homework pressed once more is `404` and is shown as gone | – |
| A lesson with picked numbers is created in one write | **has it right**: `createLesson` in one `store.transaction`, ids checked before | – |
| A deleted pupil or teacher leaves a running call at once | **has it right**: `lessonCalls.removeUser` in `teacher-students.ts:1100`, `developer-accounts.ts:226` | – |
| PDF for the school year: activity of the whole year, not of 112 days | does not show: the report is a sample file, the real one is the server's. But `MAX_TIMELINE_DAYS = 112` of `src/domain/progress-timeline.ts` is also the window of the streak | ✎ 366 there, and `STREAK_WINDOW_DAYS` of `student-streak.ts:17` becomes 112 by itself (the site's `TIMELINE_DAYS`): today it is an alias |
| Enter in the search of the broadcast sent it | **has not**: the recipients are a sheet of their own, the return key closes the keyboard (`recipients-sheet.tsx`) | small: the site's new meaning of Enter — one found, or the login typed whole → he is ticked (never unticked), the field keeps the focus (`onSubmitEditing`) |
| «Ещё не было» and «база не ответила» of the background jobs; a mark the base did not take is remembered | does not apply: jobs of the server | – |
| HTTPS of the staging | does not apply | – |

### 2.7 Calls of the model in one function (`lib/ai-json-answer.ts`)

Behaves byte for byte as before; no model is called in the app. Its guard — every call about a pupil asks for the consent before each sending — is `ctx.ai` of the mock (100 §4.2), unchanged.

### 2.8 Documents and texts of the edition of 1 January 2027

`src/lib/legal/documents/{consent,privacy,terms}.ts`: `CONSENT_VERSION`, `PRIVACY_VERSION`, `TERMS_VERSION` → `"2027-01-01"`; one sentence changed in each (the preamble of the consent, «Нейросеть» of the policy, «Проверка решений» of the rules). `recommendations.ts` keeps 27.12.2026. By `npm run sync:i18n -- /home/user/web_shetya`, never by hand.
**Nobody is asked again**: `CONSENT_VALID_SINCE` and `TERMS_REQUIRED_SINCE` stay 2026-12-25; who has answered stays answered, a teacher meets no gate. The words of the window (`st.*`), of the parent's page and of the message to a parent are **unchanged**. `setAiConsent` sends the new version by itself.

### 2.9 Animations — what of the rules concerns a native app

| # | Rule of the site | The app today | Do |
|---|---|---|---|
| 1 | What opens with a motion closes with one, on every way of closing | **has**: every sheet, dialog, menu «⋯», select, date picker, filter, the bell are one `BottomSheet` (260 in, 160 out, `mounted` held to the end); number search and full-screen pages by their route; viewer, crop by `Modal`. Cards and pills that come by `Enter` and go at once (`UndoToast`, offline strip, «Скопировано») = the site's `.shbz-toast`, which has no exit either | – |
| 2 | The «stamp» plays once, on the mark that was just set by this press | **wrong**: `StatusOptionButton` plays it on mount for every mark that stands, so at each number opened in a sheet and at each «Дальше», and when the AI or somebody else has marked | only after an own press (`ref` set in `onPress`, spent by the effect); `statusStamp` 220 → **160** |
| 3 | A leaving window takes nothing: a second Enter would repeat the action | **has the trouble**: for 160 ms the buttons of a closing sheet still work; `createPressGuard` is released by the next macrotask | `BottomSheet`: `pointerEvents: 'none'` on its root while `!visible`. Covers all of row 1 |
| 4 | No double entry of a sent photo | **right**: one key from the shot to the photo of the server (`attachedPhotoKey`), and a thumbnail has no entrance | – |
| 5 | News that came while the bell was closed is lit when it is opened | **missing**: `known` of `NotificationsScreen.tsx` is filled with the rows of the cache, so only what comes into the open sheet is lit | ★ module store beside `use-shell-data.ts`: a `newsKey` that appears in `listNotifications` after the first answer of this run, with the sheet closed, is kept; the sheet takes them as `fresh` at its first rows (`freshMark` 1400) and empties the store. Emptied by a sign-out. First load and cached rows: not lit |
| 6 | The counter jumps when it grows, not at a first load | **half**: `IconButton` mounts `CountBadge` only from 1 on — 0 → N of a start does not jump, but the first piece of news (0 → 1) does not either. Under reduced motion it jumps | port `bumpCounts(previous, value, wasArmed)`; the badge stays mounted at 0; `armed` = the list has been read; no jump under reduced motion |
| 7 | Rows of «Показать ещё» are seen at once | **right**: the cascade is of the direct children of `Screen` alone, rows lie inside one card, long lists are FlashLists | keep: no `Enter` on a row |
| 8 | A list is dimmed while a search is on its way | **right** (0.55): «Ученики», «Аккаунты», «Звонки», «Согласия». The pupils of «Новое занятие» / «Новое ДЗ» (`target-chooser.tsx`) are not — the very list the site has added | ✎ the same style on `portion.switching` |
| 9 | Press = `scale(0.97)` in 60 ms | **has**: `motion.pressScale`, `duration.press` in `PressableScale`, the base of every button, tab, segment cell and button of a call. Rows go pale instead (`scaleTo={1}`), glass has its lens, dock 0.94: owner decisions of the redesign, stay | – |
| 10 | The thumb of a segment travels only when a person has changed it | **has**: `useSlidingIndicator` places without motion at first and on a resize. A page that corrects a choice after its first frame was not found | – |
| 11 | «Уменьшить движение»: windows, cascade, menus stand at once; change of colour and fading stay | **has** in `BottomSheet`, `Enter`, `PressableScale`, thumbs, dock, scrolling. Not: `FileViewerModal` (`animationType="slide"`), the jump of row 6 | viewer: `'none'` under `useReducedMotion()`. The crop fades: stays |
| 12 | Folds, `<details>`, forms in place appear with 6 pt of travel | none: a `DisclosureRow` opens and closes at once, both ways alike | not ported (§7 Q9) |
| 13 | Theme changes in one movement | right: one render of the JS theme, no transitions to lag behind | – |
| 14 | Hover, `inert`, View Transitions, menu from the corner of its button, the phone menu of the header | web only: a sheet, the dock | – |

Components the delta changed for their motion alone, each under a row above: `account-create-form`, `developer-panel`, `developer-server-monitor`, `interface-settings-panel`, `lesson-board-ai-pick-form`, `locale-switch`, `solo-lesson-compose-form`, `teacher-attention-list`, `teacher-homework-plan-create-form`, `teacher-parent-calls-list`,
`topic-create-switch` (10) · `action-menu`, `lesson-item-menu`, `list-toolbar`, `shbz-select`, `shbz-datetime-picker`, `password-suggest-menu`, `confirm-dialog`, `photo-retention-dialog`, `dashboard-nav`, `header-number-search` (1, 3) · `camera-capture-dialog`, `photo-crop-dialog`, `file-fullscreen-preview` (1, 11) ·
`homework-ai-edit`, the move panel of `teacher-lesson-board`, the deadline panel of `teacher-homework-plan-board` (12: sheets in the app) · `lesson-call-panel`, `lesson-call.css` (9, 11). `pdf-renderer.ts`, `lesson-print-html.ts` → board file.

---

## 3. Added

### 3.1 API and types — no new method (13 members, 145 methods)

**CORRECTION (101 R29)**: of this scope none; with the two of the whiteboard the app has 147.

| | |
|---|---|
| ★ `StudentAiConsent.asksAtEntry: boolean` (`types/consent.ts`) | `GET /student/ai-consent` and the answer of the `POST`: `mode === "ask"` **and** the AI checks homeworks in this school (the site's `isHomeworkAiCheckOn`). The type says «the answers alone, without the switches»: the comment of `getAiConsent` in `client.ts:1202` changes with it. Mock: `ctx.ai.mode(studentId, "homework") === "ask"` in `consent.ofStudent` or the member. Not in `/me` (100 R12) |
| ✎ `IssueFailureCode` + `"planRunning"` (`types/planner.ts:562`) | a field value of a `200`, not an envelope code |
| Limits, rate-limit buckets, envelope codes, journal rows, notifications, realtime events | none of this scope. `api:whiteboard-page`, `api:whiteboard-call`, `pagesLimit`, `studentPagesLimit`, `foreignSheet`, `boardForeignSheet` → board file |
| Places of the server that give a latecomer his sheet (`lesson-signups`, `join-requests/[id]`) | → board file |

### 3.2 Domain

| Module | How |
|---|---|
| ★ `src/domain/plan-state.ts` | 1:1 from `lib/plan-state.ts` (`STALE_PLAN_MS`, `isPlanRunning`) with `tests/plan-state.test.ts`. Equal to `LIMITS.stalePlanMs`, pinned in `contract-drift`. `src/components/lost-picks/plan-state.ts` stays: it also knows the anchor of a retry |
| ★ `src/domain/last-press.ts` **[MOBILE]** | the queue of §2.4 |
| ★ `src/domain/count-bump.ts` | `bumpCounts` of `lib/animation-hooks.ts` with its three tests. `presenceState`, `segIndicatorSlides` are not ported: rows 1 and 10 of §2.9 |
| ✎ `progress-timeline.ts`, `student-streak.ts` | §2.6 |
| ✎ `consent.ts`, `legal-acceptance.ts` | comments of the site only |

`lib/ai-json-answer.ts`, `use-number-selection.ts`, `site-settings.ts` (internal marks), `action-menu-position.ts`, `seg-indicator.tsx`: nothing in the app needs them.

### 3.3 UI kit and services

`BottomSheet`: ★ `grabber?: boolean`; the backdrop out of the accessibility tree while it cannot close for good; `pointerEvents` while leaving · `StatusOptionGroup.busy` · `CountBadge.armed` · `useNativeWindows()` · the picker counter of `@/services/photos` · the store of §2.9 row 5.

### 3.4 Fixtures

**CORRECTION (101 R20)**: two of this scope, the own «yes» of Тимур and of Вера.

None of this scope: the three who are asked exist, a failed answer is `forceNextError` of `consent.setAiConsent`, a cancelled only permission is `consent.cancel` in a test. The version in every row follows the constant. `FIXTURES_REVISION` 11 → 12 once for the whole sync (the board needs it). `personas.ts`: notes of Кирилл, Тимур, Вера «is asked about the AI at once».

---

## 4. Texts

### 4.1 Changed keys (come with `sync:i18n`, both languages)

| Key | ru | en |
|---|---|---|
| ✎ `consent.settings.ask` | Проверка нейросетью: разрешения ещё нет. | AI checking: no permission yet. |
| ✎ `consent.teacher.states.askMale` | О нейросети спросим ученика, когда он зайдёт на сайт. | We will ask the student about AI when they open the site. |
| ✎ `consent.teacher.states.askFemale` | О нейросети спросим ученицу, когда она зайдёт на сайт. | the same |
| ★ `apiPlanner.homeworkPlanIssue.planRunning` | ИИ ещё подбирает номера — выдайте, когда закончит. | AI is still selecting problems — assign once it finishes. |
| `apiCommon.whiteboard.*`, `apiStudent.lessonSubmissions.boardForeignSheet`, `whiteboard.*` | → board file | |

Removed keys of this scope: none. `consent.student.*` and the message of a parent: not a letter.

### 4.2 Mobile-only

Nothing new, nothing that now has a site text. Said by nobody: that he is asked at the entry; the window is its own explanation (a legal text, no `<Hint>`).

### 4.3 Pins of old words in tests

`tests/consent.test.ts` 364, 365, 435 · `tests/legal-documents.test.ts` 305 (`/ученик с 14 лет.*(при входе|когда входит) в свой кабинет/i`) · `tests/teacher-consents.test.ts` 116 · `native-tests/consent-line.test.tsx` 26 · `tests/contract-drift.test.ts` 263 (`streakWindowDays` ↔ `STREAK_WINDOW_DAYS`).

---

## 5. Checklist

**CORRECTION (101 R20)** to items 1 and 28: read Кирилл for Тимур; no `consent-entry` picture.

1. [ ] Cold start of Тимур: the launch picture leaves, the page is there, then the window; no frame of the window over the picture.
2. [ ] No ✕, no handle; a tap beside, a drag, Android «back», Esc do nothing; both buttons alike and wholly in sight on 320 × 568, 375 × 667 and with a large font.
3. [ ] «Разрешаю, мне есть 14 лет» → the page, `aiAllowed: true` with version `2027-01-01`; restart → no window; profile «разрешение от …».
4. [ ] «Без нейросети, проверит учитель» lets him in the same way; restart → no window; the homework says the teacher checks.
5. [ ] No connection at the press: «Ответ не записался. Попробуй ещё раз.», ✕ has come, nothing has moved; ✕ → the page; hand-in asks, with ✕; restart → the entry asks.
6. [ ] No connection at the start: no window; connection back → the window, not over an open sheet.
7. [ ] Only the answer was lost: closed as answered.
8. [ ] `/board/…` and `/call/…` by a link: no window; back to «Занятие» → the window.
9. [ ] A reminder, a deep link to a homework: the page under the window is the one that was asked for.
10. [ ] With the biometric lock: the lock first, then the window; locked again over it, unlocked, it is there.
11. [ ] Sign-out of one and sign-in of another pupil: each his own question.
12. [ ] A teacher cancels the only permission while a homework is open: the window comes on it; with a sheet open — after it.
13. [ ] The parent answers while the window stands: it goes by itself.
14. [ ] «полном тексте согласия» opens without a connection; policy → «‹ Назад» → consent → the question, unanswered.
15. [ ] iPad in both positions, light and dark; a turn and a split keep the window and an error in it.
16. [ ] `aiEnabled` off: nobody is asked.
17. [ ] Entry answered, «Сдать на проверку» pressed at once: no second question.
18. [ ] «С ошибками» then «решено» faster than the answer: «решено» stays after a reload — in a homework (row, sheet, under a photo), in «Занятия» of a card, on the board of a lesson; the buttons never pale for a save.
19. [ ] The same with the second request refused: the number shows the first mark, the toast names the second, «Повторить» sends the second.
20. [ ] Page left between the two requests: the second arrives.
21. [ ] «Подобрать заново» for one of two, «Выдать всем»: one homework issued, the other named with «ИИ ещё подбирает номера — выдайте, когда закончит.»
22. [ ] `/legal`: three documents «Редакция от 1 января 2027 г.», the fourth of 27 December; a teacher who accepted in December meets no gate.
23. [ ] A marked number opened in a sheet does not jump; a mark just set does, once.
24. [ ] A double tap on the confirming button of a dialog acts once, also when the second tap falls into the closing.
25. [ ] A notification that came with the bell closed: the counter jumps (also from nothing to 1), the row is lit when the bell opens, once. After a start: neither.
26. [ ] «Уменьшить движение»: viewer and counter stand still.
27. [ ] «Новое занятие», search of a pupil: the old rows are pale until the new ones are there.
28. [ ] Visual check: `newcomer-*` as accepted; `consent-entry`, `ask-homework`, `legal`, `legal-privacy`, `teacher-consents`, `dev-consents`, `teacher-student-ask`, `dev-student` accepted anew; none of the forbidden kinds.

---

## 6. Tests

| File | What |
|---|---|
| ★ `tests/plan-state.test.ts` | the site's, 1:1 |
| ★ `tests/last-press.test.ts` | §2.4 rules 1–3 and 5: two and three presses, the same value, a refusal of the first / of the second, `seen` of the last press |
| ★ `tests/count-bump.test.ts` | the site's three |
| ★ `tests/ai-consent-entry.test.ts` | `entry-logic`: each condition of §2.1.1, latched, dismissed only after a failure, a new `ask` after another mode, never with an answer on its way |
| ✎ `tests/consent.test.ts`, `legal-documents`, `teacher-consents`, `contract-drift` | §4.3; of the site's new test in `consent.test.ts` its meaning goes to the native test below (it reads web sources) |
| ✎ `tests/mock-consent.test.ts` | `asksAtEntry`: ask → true; AI off for everybody → false; after each answer, a cancel, an under-age «no» |
| ✎ `tests/mock-planner-drafts.test.ts` | `planRunning` before `emptySet`; issued after 15 min; issued when the pick has failed |
| ★ `native-tests/ai-consent-entry.test.tsx` | checklist 1, 3–9, 11–13, 16, 17; default `consents` → never there |
| ✎ `native-tests/ai-consent.test.tsx` | the page's window as before; `ask()` with a known answer opens nothing |
| ✎ `native-tests/teacher-fixes-round4.test.tsx` «#317 … locks the number» | pins the bug: becomes «keeps the colour and takes a second press» |
| ✎ one test each in the native tests of the card's «Занятия» and of the lesson board | checklist 18 |
| ✎ tests of §2.1.4 | `passEntry` |
| ✎ `native-tests` of `BottomSheet`, `StatusOptionGroup`, the bell | §2.9 rows 2, 3, 5, 6, 11 |

---

## 7. Questions for the contract author

**Answers** (101 §2): Q1 → R18 · Q2 → R19 · Q3 → R22 · Q4 → R21, with the curtain's own two times · Q5 → **no**, R20: the fixtures change, not the check · Q6 → R23 · Q7 → R25 · Q8 → R26 · Q9 → R27 · Q10 → R24 · Q11 → R28 · Q12 → 101 §17.

| # | Question | Proposal |
|---|---|---|
| Q1 | Where «the AI is on in this school» comes from for the entry | `asksAtEntry` of `getAiConsent` (§3.1): one read, one truth, nothing in `/me` |
| Q2 | Over the whiteboard, its PDF, a call, a file | not there, after he has left (the site's layout does not reach `/board`; a call and a file are pages of the cabinet there, but a full screen of the app) |
| Q3 | ✕ after a failure: until when | the next start or sign-in. Not at the return from the background: the hand-in asks anyway |
| Q4 | `launch-*` may not be touched, and nothing says that the picture has gone | 1500 ms from the start of the bundle **and** `useLaunchReady()`, a constant with a comment. Cleaner, if allowed: one export `markLaunchGone` in `launch-ready.ts` |
| Q5 | `tests/visual/check.mjs` has to press once | yes, ten lines: `answer` of an account and the wait for the window. Without it five accepted pictures are of the same window |
| Q6 | The queue of marks on the board of a lesson and in «Занятия» — wider than the site | yes: the same hand, the same bug, one pure module |
| Q7 | «когда он зайдёт **на сайт**» in an app | the site's words: the line is read by teachers, and the pupil may come by either. An own text would be a second truth about a consent |
| Q8 | Android «back» on a window that cannot close | nothing happens; the home button always works |
| Q9 | Motion of folds and forms in place (§2.9 row 12) | not ported: both ways are at once today, ten rounds of test people have not missed it, and a fold in a FlashList would have to be measured |
| Q10 | The red list «Не удалось выдать:» for a pick that still runs | as on the site. It is no failure, but it is why one of five has no homework |
| Q11 | Enter in the recipients of the broadcast (§2.6) | take it: five lines, for a tablet with a keyboard |
| Q12 | `CLAUDE.md` / `foundation.md` | CLAUDE: «the pupil allows it himself **when he comes in** (`AiConsentEntry`); a new place that gives a solution to the AI still opens `useAiConsent`» · «a mark is never switched off while it is being saved: the last press waits (`last-press`)» · «a window that leaves takes no press». Foundation: `useNativeWindows`, `asksAtEntry`, `BottomSheet.grabber` |

For the owner there is nothing to decide here. For the **server**: `asksAtEntry` in `GET` / `POST /student/ai-consent`; `code: "planRunning"` in `failed[]`.

---

## 8. Clean-up commits that change behaviour

| Commit | Change | The app |
|---|---|---|
| `c1a0bc40` | one call of the model with a JSON answer | does not apply |
| `b657bc1a` | Enter of the broadcast | has not (§2.6) |
| | number page with a broken base | has it right |
| | year's report | sample file; domain constant ✎ |
| | internal marks of jobs, base without an answer | does not apply |
| | «Выдать всем» during a pick | **has it too** (§2.5) |
| | picks of «+ Добавить номер» | has it right |
| | cancelled homework, photo not deleted | does not apply |
| | lesson created whole | has it right |
| | staging HTTPS | does not apply |
| | deleted person in a call | has it right |
| `672dc2b3` | a number marked does not return after a lost answer | has not: the choice dies with the sheet |
| `11b0613f` | question at the entry, documents | §2.1, §2.8 |
| `fb97fad1` | «печать» never played | has the opposite: plays too often (§2.9 row 2) |
| | confirm window gone with a jerk after «Подтвердить» | has it right: one exit |
| | panels open from the wrong side | does not apply: sheets |
| | a sent photo enters twice | has it right |
| | lists not dimmed during a search | **has it too** in `target-chooser.tsx` |
| | highlight of a notice gone before the bell is opened; counter jumps at a load | **has it too** (never lit) · counter has its own half (§2.9 rows 5, 6) |
| | rows of «Показать ещё» invisible for a moment | has it right |
| | windows without fading under «уменьшить движение», theme in ripples, viewer at the top of a phone | viewer slides (§2.9 row 11); the others do not apply |
| `61ab506c`, `ac8f445d` | a leaving window takes presses | **has it too** (§2.9 row 3) |
| | crop: the page flashed between two photos | has it right: one window for the queue |
| | thumb travels at each opening of the settings · the block of the deadline blinks · `<details>` | does not apply |
| | window of the photo term gone with a jerk after «Отмена» | has it right: `photo-retention-dialog.tsx` keeps the last question while the sheet leaves |
| `4fb03452` | theme changed twice in a row | does not apply |
| | the last press on a mark | **has it too**, in three places (§2.4) |
| `c711a928`, `83601d6b` | merges | – |
| `fd889cee`, `3d41f014`, `22f4593b`, `51a2d4bb`, `0f9a6038`, `7e5218df`, `7d603889` | whiteboard | → board file |
