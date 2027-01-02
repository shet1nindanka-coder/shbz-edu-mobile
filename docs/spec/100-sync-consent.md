# 100 — Sync with the site: consent to the AI, the teacher's side of it, the legal documents (site 25–27.12.2026, `f8b186bc..353c6d2b`)

Baseline: site `f8b186bc` (the app after `99`) → site `353c6d2b`. Area: themes 1, 3, 4 of the delta — who may allow the AI for a
pupil, what a teacher sees and does about it, the message to the parent, the platform rules, the four documents. The pupil's screens
**without** the AI are ruled by `100-sync-student.md`, the staff's lists, picks and prints by `100-sync-staff.md`; here they are
named only where the answer decides. Where the three differ — §7. The reconciled contract of the sync wins over this file. Visual
rules: `docs/design/glass-over-paper.md`.

Markers: ★ new · ✎ changed · ✗ removed · **[MOBILE]** only in the app · **[Qn]** see §7. Dictionary keys are shortened: `st.*` =
`consent.student.*`, `set.*` = `consent.settings.*`, `tc.*` = `consent.teacher.*`, `lg.*` = `legal.*`. Texts are quoted in ru; en
comes with the same resync.

> **`100-sync-contract.md` wins over this file.** Corrected there, and marked at the place: CORRECTION (100 R8) the full text in the window is
> the bundle's · CORRECTION (100 R9) photos of a homework are on the server before the question · CORRECTION (100 R11) `409 noConsent` is said
> once · CORRECTION (100 R14) both menu rows always stand · CORRECTION (100 R17) `counterScope` is visible · CORRECTION (100 R18) the chip in the
> line of the name · CORRECTION (100 R33) homeworks of the fixtures · replacements of removed keys: 100-contract §10. The questions of §7 are decided there (§2).

**Legal texts.** `st.title · what · data · pledge · allow · decline`, `tc.message`, `tc.reminder`, `lg.gate.*` and the four
documents are shown **whole and word for word**, in the language the site has them in (documents: Russian in both interfaces), with
their version and date. Design §1a (the text diet) does not apply to them; nothing of them is ever a `<Hint>`, cut to a number of
lines, or shortened for a small phone.

---

## 0. The model

### 0.1 Who answers

| Side | How | May say | Changes its word |
|---|---|---|---|
| pupil (`student`), from 14 | the window at his first hand-in to the AI; his settings | yes · no | himself, any day |
| parent (`parent`) | personal link `/s/<token>`, a web page without sign-in; **not in the app** | yes · no · withdraws | by the same link; the teacher cancels the answer |
| school (`school`) | a teacher or the developer, on the pupil's page | only no: `parent-asked` · `under-age` | a teacher turns it on again, with a question |

One **open** answer of each side; a new one closes the old one of the same side (`endedReason: replaced · withdrawn · cancelled ·
account-deleted`). A withdrawal is an open «no». A permission counts only from the version `CONSENT_VALID_SINCE` (2026-12-25) on, a
refusal never gets old. The AI works when the pupil **or** the parent has allowed it and nobody is against.

### 0.2 The state machine

`aiMode(rows)`: any open «no» → `off`; else any open «yes» → `on`; else `ask`. Whose «no» is named: school > parent > pupil
(`aiRefusal`).

| # | pupil | parent | school | mode | against | pupil may switch | settings (`set.*`) | teacher's line, chip off | teacher may |
|---|---|---|---|---|---|---|---|---|---|
| 1 | – | – | – | **ask** | – | allow | `ask` | `ask*` + P | turn off |
| 2 | yes | – | – | **on** | – | turn off | `ownYes` | `ownYes*` + P | turn off |
| 3 | no | – | – | **off** | pupil | allow | `ownNo` | `ownNo*` + P | turn off (makes it firm) |
| 4 | – | yes | – | **on** | – | turn off | `parentYes` | `parent` + `aiYes` | turn off · cancel the answer (**erases**) |
| 5 | yes | yes | – | **on** | – | turn off | `ownYes` | `parent` + `aiYes` | turn off · cancel |
| 6 | no | yes | – | **off** | pupil | allow | `ownNo` | `ownNo*` + `parent` without the AI word | turn off · cancel |
| 7 | any | no | – | **off** | parent | – | `parentNo` | `parent` + `aiNo` | cancel |
| 8 | any | withdrawn | – | **off** | parent | – | `parentNo` | `withdrawn` | cancel |
| 9 | any | – | parent-asked | **off** | school | – | `parentNo` | `school*` `parentAsked` + P (not sent: `notSentByLink`) | turn on |
| 10 | –/no | – | under-age | **off** | school | – | `underAge` | `school*` `underAge*` + P | turn on |
| 11 | any | yes | any | **off** | school | – | by its reason | `school*` + `parent` without the AI word | turn on · cancel |
| 12 | any | no / withdrawn | any | **off** | school | – | by its reason | `school*` + `parent` + `aiNo` / `withdrawn` | turn on (stays off) · cancel |

P = the parent has not answered: `notSent` · `sentFemale/Male/Unknown` · `reminded`. `*` = the gender is guessed from the name
(`guessNameGender`; not guessed → male, of a teacher → `schoolUnknown` / `sentUnknown`). Under-age **cancels** a «yes» the pupil had
given, so 10 has no «yes»; turned on again, he is asked anew. The line is always `consentStateText`; the screens do not build their
own.

Parent state (`parentState`): `not-sent` · `waiting` · `remind` (3 days without an answer and no reminder yet; one reminder only) ·
`answered`. A link sent before the last answer ended counts as not sent.

### 0.3 Mode → screens

«Off for all» = `aiEnabled` (on a lesson also `lessonCheckEnabled`) is off: a pupil's screens read as `off` with nobody to name. The
settings and the teacher's line do not depend on the switch: they show the answers.

| Screen | `on` | `ask` | `off` |
|---|---|---|---|
| Homework, button | «Сдать на проверку» starts the check | the same button; the press asks first (§2.4) | photos are uploaded, no check: `student.check.byTeacher*`; under it why: own → `whyOwn` + `turnOn`, parent or school `parent-asked` → `whyParent`, under-age → `whyUnderAge`, off for all → nothing |
| Homework, photos | `maxPhotosPerAssignment` | same | 30 (`MAX_HOMEWORK_PHOTOS`), `upToTeacher`, `limitReachedTeacher` |
| Homework, a check that has ended | as now | as now | folded: `previousCheck`; a failed one says nothing |
| Homework all marked | as now | as now | only the past check, if it found something |
| Lesson, hand-in | checked | asks first, then checked or not | accepted at once, «посмотрит учитель» (`student.notCheckedComment`); the line over the numbers is `summaryTeacher` |
| Whiteboard, «Сдать решение» | as now | asks first | the tool is there; more than one number → he picks it himself, without `chooseHint`; toast `submit.doneUnchecked` |
| Number, home, calendar, streak | as now | as now | `student.numberCard.statusHintTeacher` (CORRECTION (102 · 9.12): only before his first hand-in), `student.weekly.igniteTeacher`, `keepAliveTeacher`; `showsHandedIn(…, aiChecks = mode ≠ off)` |
| Pupil's settings | sentence + `st.turnOff` | sentence + `st.turnOn` | sentence; `st.turnOn` only when the «no» is his own |
| Teacher: AI picks and edits | with the pupil's file | **by the wish alone**: `byNoteOnly` stands at the field, no speed, an empty wish cannot be sent | same as `ask` |
| Teacher: «Коротко от ИИ» | as now | an old summary stays readable, «Обновить» is off with `portrait.noConsent`; without one no card | same as `ask` |
| Teacher: note about the pupil | `notes.visibility` | `notes.visibilityNoAi` | same |

### 0.4 Mode → requests

| Request | `on` | `ask` | `off` | off for all |
|---|---|---|---|---|
| `consent.setAiConsent({ allow: true })` | saved (a repeat within 60 s writes nothing) | saved → `on` | own no: saved · parent, school: `409 aiConsentBlocked` | answers do not depend on the switch |
| `consent.setAiConsent({ allow: false })` | saved → `off` | saved → `off` | saved; his own open «no» repeated writes nothing. Never refused, over the daily limit too | same |
| `studentWork.uploadHomeworkPhotos` | limit from the settings | same | 30 | 30 |
| `studentWork.startHomeworkCheck` | as now | `409 noConsent` | `409 noConsent` | `503 checkDisabled` |
| a check already in the queue | – | FAILED, class `noConsent`; both AI slots go back | same | as now |
| `studentWork.submitLessonItem` | as now | ✎ accepted: `DONE`, `checkSkipped`, no slot, no `queueFull` | same | ✎ same (was `503 checkDisabled`) |
| `board.submitRegion` | ✎ the picture is without the items of pupils the AI is closed for and without the leader's photos | ✎ > 1 number → `needsChoice` **before** the picture; accepted without a check | same | ✎ same |
| `planner.createLesson` · `createHomeworkPlan` · `regenerateParticipant` · `teacherStudents.requestHomeworkAiEdit` | with the file | done without a word about him | same | as now |
| `teacherStudents.requestStudentPortrait(force)` | as now | `409 noConsent` | `409 noConsent` | `503 plannerUnavailable` (checked first) |
| … without `force` | as now | `{ pending: false }` | same | same as above |

Order in `startHomeworkCheck`: `queueFull` → hourly limit → `checkDisabled` → **`noConsent`** → the rest. All staff requests before
the rules are accepted: `403 legalRequired` (§3.4).

### 0.5 What a change erases

| Change | Erased |
|---|---|
| parent no / withdraws; school turns off | at once, in the same step |
| the same from a browser the pupil has signed in in (`studentDevice`) | when the AI has been off for 6 days, by the night sweep (≤ a week) |
| the pupil turns it off | same: 6 days + the sweep; on again before that — nothing |
| a teacher cancels the only «yes» (4 → 1), or an earlier parent's «no» comes back with it | at once, the dialog says so (`cancelErases`) |
| … and the pupil's own «yes» stays (5 → 2) | nothing |
| a teacher cancels the parent's «no», the school turns on again | nothing |
| the model answers after its permission has gone | the record is saved, then erased at once when the erasure is due by the lines above **or the mode is `ask`** (`eraseAiTracesWithoutConsent`) |

**Erased:** `StudentProfile.aiPortrait` + `portraitUpdatedAt` · of a homework check `copySuspected` → false, `copyReason`,
`errorNote`, `injectionNote` · of a lesson hand-in `errorNote`, `injectionNote` · `planSummary` and item `comment` of the sets that
were picked **while the AI knew him** (`wasWrittenWithConsent`, 10 min of grace) · `aiEdit.summary` by the same rule. **Stays:**
marks, verdicts, `errorKind`, recognised answers, comments, `injectionSuspected`, texts of the sets picked by the wish alone.

---

## 1. Removed

| Removed on the site | In the app now | Action |
|---|---|---|
| Refusal of a lesson hand-in while the AI is off | `members/student-homework-lesson.ts:1106`, `members/board.ts:192` (`checkDisabled`), `rules/lesson-submission.ts` `begin` → `RAW_ERRORS.disabled` | accept without a check. `checkDisabled` stays only on `startHomeworkCheck` |
| The warning over the lesson «проверка отключена» | `lesson-live.tsx:275` `lesson-check-disabled` | delete; `summaryTeacher` says it |
| `submitWindow: null` while the AI is off | `rules/board.ts:953` | depends on the lesson alone |
| Boolean `aiCheckAvailable` / `lessonCheckAvailable` on the wire | `student-homework-lesson.ts:92`, `client.ts`, `logic.ts:623` | → `aiMode`, `aiOff` (§3.2) |
| `passwordHint` as a hint | `PasswordSection.tsx:223` | a consequence: it stays with the hints off. (`interface.hints.hint` too on the site; the app does not draw it — the file on hints) |

**Web only, not ported** — what the app has instead:

| Site | In the app |
|---|---|
| `/s/[token]`, its actions, preview card, «someone else answers», `isStudentBrowser` | nothing: a parent opens a web page. The app sends the link and shows the answer. It must **not** claim `/s/*` as an app link when it gets associated domains |
| `LegalFooter` under every page | sign-in, the rules screen, «Документы» in the profile (§2.1 – §2.3) |
| `/open-source-licenses.txt` | nothing. The app has other packages; its own list is a task of the first release |
| `scripts/clear-ai-without-consent.ts`, `reportLegalReadiness`, `store: false`, `studentRequestJson`, `plannerStudent`, Telegram, migrations | server only. The mock copies the visible effect of `plannerStudent` (§3.5) |
| Snapshot texts `consent.form · page · done · withdraw · unknown · errors` | come with the resync, no reader |

---

## 2. Changed, per screen

### 2.0 Shared parts ★

| Part | Where | What |
|---|---|---|
| `AiConsentSheet` + `useAiConsent(serverMode)` | `src/components/ai-consent/` (student work, board, shell) | `useAiConsent` → `{ mode, ask(): Promise<"on" \| "off" \| "dismissed">, answered(mode), sheet }`; the page's answer holds until the server sends a new value (`syncPageAiMode`). `sheet` is a **sibling** of `<Screen>`; from the lesson's window it goes into the window's `overlay` |
| `AiByNoteOnly` | `src/components/ai-by-note-only.tsx` (planner, teacher) | `planner.lessonCompose.byNoteOnly`; with names `byNoteOnlyFor`. `small`, muted, **not** a `<Hint>`; right **over** the field it is about |
| `LegalDocumentView`, `LegalDocumentSheet`, `LegalLinks` | `src/components/legal/` | the text of a document; the same in a window over another window; the links of §2.1 |
| `shareText(message)` | `src/services/share/` | ← `credentials-sheet.tsx`: `Share.share`, never while the lock cover is on (`isOverlayCovered`); `"shared" \| "copied" \| null` (dismissed). Without a share sheet (web) it copies |
| `ConsentLine`, `ConsentPanel` | `src/screens/teacher/consents/` | §2.7, §2.9 |

**`AiConsentSheet`** (site `student-ai-consent.tsx`). `BottomSheet`, title `st.title`, ✕ = `st.close`. Body, `body` text: `st.what`
· `st.data` · `st.pledge` with `{operator}` = `operatorInPledge(…)` and `{fullText}` as a link → `LegalDocumentSheet slug="consent"`
**inside** this sheet, so nothing begun is lost (CORRECTION (100 R8): the document of the bundle, the version that is sent with the answer; it opens offline). Pinned `footer`: the refusal (`Notice error`; the sheet's `holdHeight`, so it does
not jump) and two buttons one under the other — `st.allow`, `st.decline` — **`variant="outline" size="lg" fullWidth wrapLabel`, the
same height, no icon, no primary**. Both are in sight on 320 × 568 and with a large OS font; the text scrolls over them. `wrapLabel`
cuts a label after two lines (`button.tsx:191`): of these two nothing may be cut.

- A press in the first 400 ms does nothing, on a button or on the backdrop (`scrimGuardMs`): the second tap of a double tap must not
  answer for him.
- While it is being sent: the spinner on the pressed one, both locked, the sheet is not dismissible. Refused → the server's text; no
  answer → `failedActionText(error, st.failed)`.
- ✕, backdrop, back, a page left → `dismissed`: nothing is sent, nothing is lost, he is asked at the next press.
- Focus of a screen reader starts at the title. On a tablet it is the usual card, 520.
- It sends the version of the text it has shown (`CONSENT_VERSION` of the bundle) — **[Q2]**.

### 2.1 Sign-in — `LoginScreen.tsx`

Now: form, `TeacherContact`, demo accounts, RU / EN. ★ Last in the column, after RU / EN, `LegalLinks`: «© 2026 ООО «Инновации в
образовании»» (`OPERATOR.shortName`), `lg.footer.privacy`, `lg.footer.terms`, `lg.footer.documents` and the phrase
`RECOMMENDATION_NOTICE` — **always in Russian**, word for word, a link to its rules. `caption`, muted, centred, each link ≥ 44 pt
high in touch. Phone and tablet alike. The links open `/legal…` over the form; what was typed stays.

### 2.2 ★ The platform rules — `auth.terms`, `/consent` (T · D, once)

Shown **instead of** the role's tree while `me.legal.gate === "accept"`; no dock, no bell, no settings over it. A pupil never sees
it.

| Block | Text |
|---|---|
| title | `lg.gate.title` «Прежде чем начать», `screenTitle`, no header buttons; `Logo` over it, RU / EN under everything |
| card | `lead` (strong) · four `points` as a list · `policyNote` + link `lg.footer.privacy` |
| check row | `acceptTerms` + link `termsLink` + `pledge`; **off at the start**; the link does not tick it |
| button | `submit` «Продолжить», primary, off until ticked; `submitting`; failed → `failedActionText(error, lg.gate.failed)` |
| under the card | `logout` «Выйти», outline: `signOut()` without a question, there is nothing to lose |
| last | `LegalLinks` |

Tablet: the same column, 520 wide, in the middle. After the acceptance the role's tree is mounted; then `SignInLanding` opens what
was waited for (a call by a link, else the weak password), as after a sign-in. The rules open in `legal.document`, back returns with
the tick in place. `403 legalRequired` from any call raises the same screen (never a sign-out, `apiCommon.legalRequired` is not
drawn).

### 2.3 Profile — `SettingsScreen.tsx`

| Who | Now | Target |
|---|---|---|
| all | list «Имя и пароль …» | ★ row `lg.settings.title` «Документы», icon `file`, chevron → `legal.index`; before the demo data |
| pupil | – | ★ card under the list (tablet: same column): the sentence `set.<state>` with `{date}` = `formatDayMonth`; under it one `outline` button, when `canChange`: `on` → `st.turnOff`, else `st.turnOn`. No title: the sentence begins with it. Could not be read → no card, no error |
| pupil, turn off | – | ★ `Dialog` neutral: `turnOffTitle`; `turnOffEffect` ⏎ `turnOffErased` ⏎ `turnOffSent`; `turnOff` / `turnOffKeep`, `turningOff`. Refused → the text under the card |
| pupil, turn on | – | ★ `AiConsentSheet` |

★ **`legal.index`** (`/legal`, everybody, also signed out): header `lg.title`; en: `languageNote` once, muted. `ListCard` of four
rows: the name (`lg.documents.*`), caption `lg.version` with the date; the one-line `summary` is spoken. Of a teacher and the
developer the row of the rules says `lg.settings.termsAcceptedAt` instead. Then a card `lg.operator.title`: `OPERATOR.fullName`,
then only the requisites that are filled in (today: `privacyEmail` label → the common mail, `contacts`) — mail and phone are pressed
(`mailto:`, `tel:`). Last the phrase `RECOMMENDATION_NOTICE` as a link. A requisite that is `null` has no row and no mark.

★ **`legal.document`** (`/legal/[slug]`): header = `short`, subtitle = version. Body = `LegalDocumentView`: sections «1.»,
paragraphs «1.1.», lists, cards; `[text](url)`: `/legal/…` → the screen, `mailto:` → mail, `https:` → `Linking.openURL`. A card:
title, then «label over text» on a phone, label in a column of 140 on a tablet. Text ≤ 720 wide, selectable,
`accessibilityLanguage="ru"`. Unknown slug → `NotFoundScreen`; `parent-consent` → `consent`, `parent-terms` → `terms`
(`movedLegalSlug`). Not read → `LoadFailure`.

### 2.4 Pupil's homework — `homework-detail.tsx`, `homework-check-block.tsx`, `use-homework-check.ts`

`data.aiCheckAvailable` → `useAiConsent(data.aiMode)`. One press still means everything he sees:

| Mode at the press | What happens |
|---|---|
| `on` | as now: photos of the phone → check |
| `ask` | `ask()` **first**. `on` → photos → check, by itself. `off` → photos only; the page is read again and says who will check. `dismissed` → nothing. CORRECTION (100 R9): in the app a shot goes up right after it is taken, so at the press the photos are **attached** already; they stay attached and «не сдано». Only a shot that had no connection is still in `unsentPhotos` |
| `off` | the button sends the photos (texts: the file on work without the AI) |

`409 noConsent` (somebody has just turned it off) → the homework is read again, the photos are with it; no red notice. CORRECTION (100 R11): the server's text is said once, as a neutral notice without «ДЗ не сдано». Under the
block of an `off` pupil: `whyOwn` + outline `turnOn` (→ `ask()`), or `whyParent` / `whyUnderAge` — `small`, muted, not a hint.

### 2.5 Pupil's lesson — `lesson-live.tsx`, `lesson-submit-sheet.tsx`

`onSend`: mode `ask` → the sheet as the window's `overlay` (iOS: a modal over a modal) → on or off the hand-in goes; dismissed → the
window with the shots stays. The answer `checkSkipped` is drawn at once, there is no «Проверяется…».

### 2.6 Whiteboard — `board-room.tsx`, `use-board-submit.ts`

`view.aiMode`. «Сдать» and «Выбрать номер»: mode `ask` → the sheet beside the board, then the send; dismissed → the frame stays.
`chooseHint` only when `mode === "on"`. The toast is chosen by `checkSkipped` already.

### 2.7 The pupil's card — `TeacherStudentScreen.tsx`

★ `ConsentLine` — the **first** thing of «Сводка» (phone and tablet: full width over the cards) **[Q3]**:

- the parent has answered → one muted line, no card, no button;
- not answered → a `Card` with the line and one `outline` button: `tc.send` / `tc.remind` (icon `send`); web without a share sheet:
  `tc.copyLink` / `tc.copyReminder` (icon `copy`), after it `tc.copied`.

Press → `shareText(parentMessage(…))`, then `markConsentLinkSent`; the share sheet dismissed → no mark. The line changes to
«Сообщение родителю подготовила …» — every teacher sees it. Not marked → `tc.markFailed` under it. The place of the line is kept
while it is being read; not read → no line, the page works.

✎ `StudentMenuSheet` («⋯» of the header; no second «⋯» in the line), after «Звонок родителям» **[Q4]**:

| Row | When | Opens |
|---|---|---|
| `tc.turnOff`, icon `close` | the school has not turned it off; in 7, 8 disabled with the reason `offReasons["parent-asked"]` | `Dialog` neutral `turnOffTitle`: the pupil's name · `StatusOptionGroup` of one column, tones neutral, **nothing chosen**: `offReasons.*` · `eraseNote` + `offNote` muted; the button `turnOff` is off until one is chosen; `keep`, `saving` |
| `tc.turnOn`, icon `sparkles` | the school has turned it off | `turnOnTitle`: the name · `turnOnNotes[reason]` |
| `tc.cancel`, icon `undo` | there is a parent's answer | `cancelTitle`: the name · `cancelNote` · `cancelRestores[…]` when an earlier answer comes back · `eraseNote` when it erases |

CORRECTION (100 R14): the first two are one row with two names, and it and `tc.cancel` **always** stand there; what cannot be done is grey with its reason
under the label — `offReasons["parent-asked"]` in 7 and 8, `states.notSent` «Родитель ещё не ответил» without a parent's answer.

The dialogs open after the menu has gone (`queued`). Done → the card's banner with the new line; everything of this pupil is read
again (`teacherStudents`, `planner`, `calls`, `consent`): what the AI wrote may be gone. `409 consentChanged` → the line is read
again, the banner says `m.teacher.consents.changed`.

### 2.8 «Ученики», «Аккаунты» — `TeacherStudentsScreen.tsx`, `DeveloperAccountsScreen.tsx`

★ Under the toolbar, over the rows, one pressed line with a chevron: `tc.counter` «Родители ответили: 2 из 4» → `teacher.consents`.
Not a card, no button (design §1b: a line that says something new). Everybody has answered or nobody is counted → no line. Counted:
the viewer's favourites and the pupils of his lessons of the week, without any — all; when that is not all, `counterScope` goes into
the `accessibilityLabel`. Of the developer — on the tab of pupils only. CORRECTION (100 R17): one `ListCard` of one row, `counterScope` **seen** as its
caption (the site's testers read «5 из 7» as «all»); not drawn during a search and with a filter.

### 2.9 ★ «Согласия родителей» — `teacher.consents`, `/teacher|developer/students/consents` (T · D)

Header: back, `tc.title`, subtitle `tc.counter` (none for an empty list); `counterScope`, when it applies, is the one muted line
over the list. Toolbar: search + «★ Избранные и занятия недели» / «Все ученики», no filters, no sort — the list state of «Звонки».

| | Phone | Tablet |
|---|---|---|
| rows | `ListRow`: avatar, name (namesakes: login in front of the caption), caption `consentStateText(…, chip: true)` ≤ 3 lines, right `Chip` `chips.ai` / `chips.noAi`, both `muted` **[Q6]**; `ask` has none | the list panel, as on «Звонки» |
| press | `BottomSheet` `ConsentPanel` | the panel beside |

CORRECTION (100 R18): the chip stands in the line of the name (`ListRow.titleRight`), not at the right edge of the row: beside it the caption would be five lines on a phone.

Order: `sortByParentState` (remind → not sent → waiting → answered, by name inside); a row stays where it is until the page is left
(`useSeenRows`). A row that waits for the teacher has its caption in `label`, the others muted.

`ConsentPanel`: the name · the whole line (`chip: false`) · `tc.messageTitle` and the text of the message in a soft box, selectable
· the button of §2.7, **primary** for remind / not sent, else outline — it is here also after an answer ·
`students.detail.tabAboutShort` → the card (`useSummaryLink`). Portions, empty states and failures as on «Звонки»; empty school:
`tc.empty`.

### 2.10 New pupil — `credentials-sheet.tsx`, `create-student-sheet.tsx`, `create-account-*`

`CreatedCredentials` gets `parent?: { studentId, link }` (memory only, as the password). With it the sheet has two blocks:

1. login and password as now; «Скопировать» (primary) and «Поделиться» right under it;
2. `tc.messageTitle` (`SectionCaption`; a line in `tests/section-captions.test.ts`), the message, «Поделиться», `tc.underAgeNote`
   muted (not a hint).

Pinned footer: `tc.copyMessage` `outline`, under it «Готово» — the parent's button is in sight without scrolling (site `8fe9cdbe`).
Copying and sharing the message mark the link as sent; the two copies never merge: the password is the pupil's, the message the
parent's.

A teacher's account and a new password: the sheet as it is.

### 2.11 «Звонки» — `call-row.tsx`, `logic.ts`

★ `consentPending` (the parent has not answered): `tc.callsNote` «согласия ещё нет» is the last part of the row's caption, muted,
spoken with it, never a badge — as on the site (`metaFor`). Not in the history and not in the form of a call (`100-sync-staff.md`
§2.8).

### 2.12 AI picks

| Form | ✎ when the pupil is not `on` |
|---|---|
| `solo-lesson-form.tsx` | `AiByNoteOnly` over the wish; the speed select goes; an empty wish: the button says what is missing — `m.common.actions.writeWish`, a press puts the cursor into the field |
| `draft-form.tsx` | `AiByNoteOnly`, with `names` when there are several pupils; of the ticked ones only. Empty wish not sent — except after a lesson (`sourceLessonId`): its topics are known |
| `ai-pick-sheet.tsx` (board, draft) | `AiByNoteOnly`; pick and replace need a wish, append does not |
| `homework-ai-edit-sheet.tsx` | `AiByNoteOnly` |
| all | the placeholder must not promise «Пусто — темы выберет ИИ» (`m.common.aiWish`): `…notePlaceholder` of the site |

### 2.13 «Сводка» — `about-content.tsx`, `about-portrait.tsx`, `about-profile-editor.tsx`

`data.aiConsent === false`: «Обновить» disabled, under it `portrait.noConsent`; no `waiting` line; `notes.visibilityNoAi`. `409
noConsent` from «Обновить» → the same text.

### 2.14 Developer

`aiModel` of another vendor (`isNamedVendorModel`): the settings **are saved**, and the site writes `legal.ai_vendor_mismatch` as a
`server.error` row (`actions/developer.ts:110`); so does the mock. Nothing on the screen. Demo data: §3.6.

---

## 3. Added

### 3.1 API — ★ member `consent` (7), `shell` + 2 → **13 members, 145 methods** **[Q1]**

| Method | HTTP | Role | Errors |
|---|---|---|---|
| `shell.getLegalDocuments()` | `GET /legal` | none | – |
| `shell.acceptTerms()` | `POST /legal/terms` → `{ termsAcceptedAt }` | T D | `500 saveFailed` (`lg.gate.failed`); a repeat is a success |
| `consent.getAiConsent()` | `GET /student/ai-consent` | S | – |
| `consent.setAiConsent({ allow, version })` | `POST /student/ai-consent` | S | `400 invalidData` · `409 aiConsentBlocked` · `429 rateLimited` (only `allow: true`, 30 a day, `apiStudent.aiConsent.tooOften`) · `500 saveFailed` |
| `consent.listStudentConsents(query)` | `GET /teacher/consents?scope=&q=&show=` | T D | – |
| `consent.getStudentConsent(studentId)` | `GET /teacher/students/{id}/consent` | T D | `404 studentNotFound` |
| `consent.markConsentLinkSent(studentId, kind)` | `POST …/consent/link-sent` | T D | `404 studentNotFound` · `500 saveFailed` (`tc.markFailed`) |
| `consent.turnStudentAiOff(studentId, reason)` | `POST …/consent/ai-off` | T D | `404 studentNotFound` · `500 saveFailed` (`tc.failed`) |
| `consent.cancelConsentAnswer(studentId, answerId)` | `DELETE …/consent/answers/{answerId}` | T D | `404` · `409 consentChanged` · `500 saveFailed` |

The last three resolve to the fresh `StudentConsentView`. As a request the site has only `setAiConsent` today (without `version`);
the rest are its server actions and pages — a task for the server.

### 3.2 Types — ★ `types/consent.ts`, `types/legal.ts` (`AiMode`, `AiOff` in `types/primitives.ts`)

```ts
type AiMode = "on" | "ask" | "off";
type ConsentGivenBy = "student" | "parent" | "school";
type SchoolOffReason = "parent-asked" | "under-age";
/** Why the pupil has no AI (his homework). null: it is on, or off for everybody. «parent» is also the school's `parent-asked`. */
type AiOff = { by: "student" | "parent" | "underAge" } | null;
/** To a pupil: never a name of a parent or a teacher. The mode is of the answers alone, without the school's switch. */
type StudentAiConsent = {
  mode: AiMode;
  canChange: boolean;
  state: "ask" | "ownYes" | "parentYes" | "ownNo" | "parentNo" | "underAge"; // key of dict.consent.settings
  decidedAt: IsoDateTime | null;
};
type ConsentAnswerView = { id: string; givenBy: ConsentGivenBy; signerName: string; aiAllowed: boolean; withdrawal: boolean;
  reason: SchoolOffReason | null; version: string; studentDevice: boolean; createdAt: IsoDateTime };
type StudentConsentRow = { id: string; name: string; login: string | null; ai: AiMode; parent: ParentState;
  answers: ConsentAnswerView[];                                    // the open ones, ≤ 3
  link: { sentAt: IsoDateTime | null; sentByName: string | null; remindedAt: IsoDateTime | null } | null };
type StudentConsentView = StudentConsentRow & { actions: ConsentActions; parentLink: string };
type StudentConsentsPage = { scope: StudentListScope; counts: StudentScopeCounts; query: string; total: number; answered: number;
  students: StudentConsentRow[]; nextShow: number | null };
type LegalStatus = { gate: "ok" | "accept"; termsAcceptedAt: IsoDateTime | null }; // STUDENT: ok, null
type LegalDocumentsResponse = { documents: LegalDocument[]; operator: Operator };
```

`ConsentActions` is computed on the server: it needs the history. The message is built on the device: `parentMessage(tc, name,
parentLink, kind)`.

✎ `MeResponse`, `LoginResponse` + `legal: LegalStatus` · `CreatedStudent`, `CreatedAccount` (a pupil) + `parentLink` ·
`TeacherStudentsPage`, `AccountListPage` + `consents: { answered; total } | null` · `ParentCallStudentOverview` + `consentPending` ·
`StudentOverviewResponse` + `aiConsent: boolean` (`aiAvailable` = the switch **and** the consent) · `TeacherStudentHomeworks`,
`LessonNewFormModel`, members of `HomeworkPlanNewModel`, participants of the lesson and the draft board + `aiByNoteOnly: boolean` ·
the pupil's answers get `aiMode` (homework: `aiOff` too) by `100-sync-student.md` §3.1 — there the mode is of the answers **and**
the school's switch.

Entities: ★ `ConsentAnswer`, `ConsentLink`, `LegalAcceptance` — the three Prisma models field by field.

### 3.3 Codes and limits

- Global: ★ `legalRequired` 403. It is not a role error (`isRoleError` stays), never signs out; ★ `isLegalRequired`, handler
  `onLegalRequired` in `guard-api-client.ts` (and for files).
- Endpoint: ★ `noConsent` 409 · `aiConsentBlocked` 409 · `consentChanged` 409. `CHECK_ERROR_CODES` + ★ `noConsent` (raw «нет
  согласия», `student.checkErrors.noConsent`).
- ★ `RATE_LIMITS["consent:answer-daily"]` 30 / 24 h, sliding, per user; `MAX_HOMEWORK_PHOTOS` 30. The rest are constants of the
  ported module: remind 3 days, erase 6 days, writing 10 min, same press 60 s, proof 3 years.

### 3.4 Navigation, session, cache

| | |
|---|---|
| `ScreenId` ★ 4 → **44** | `auth.terms` `/consent` (auth) · `legal.index` `/legal` · `legal.document` `/legal/[slug]` (overlay cards, S T D **and signed out**) · `teacher.consents` `/teacher/students/consents`, `/developer/students/consents` (stack; a file beside `[studentId]/`). Shared 12, pupil 8, staff 24 |
| Guards | role trees, settings, bell, search, board, call: only with `gate === "ok"`; `legal/*` outside `Stack.Protected`. `sessionBottomRoute`, `SIGNED_OUT_ROUTES`, `OVERLAY_SEGMENTS` learn both. Back of a document opened by a link: home of the role, or the sign-in |
| Session | `status: "signedIn"` + `legal`; kept beside the user in `session-cache`. Unknown (an older cache, no connection) → let in; the first `403 legalRequired` shows the screen. `ShellEffects` (bridge, reminders) do not run before the acceptance |
| Open before it, as on the site | `getMeta`, `login`, `logout`, `getMe`, `getLegalDocuments`, `acceptTerms`, `suggestNumbers`, `subscribeRealtime`. Everything else of T and D, files and PDFs included, is `403` |
| Disk | member `consent` is memory-only (names of parents; **the link is the right to answer for a parent**: never logged, never on the disk, never in a journal row). `shell.getLegalDocuments` may be kept. `PERSIST_BUSTER` up. `PERSIST_MAX_AGE_MS` (7 days) is now a promise of the policy: a summary erased on the server must not live longer on a phone — do not raise it |
| Realtime | no new event: every change of answers publishes `student-deadlines-changed`. `STUDENT_KEYS` of it + `consent`, `studentWork.getLiveLesson`; `STAFF_MEMBERS` + `consent`. The consents page is not re-read by events of single pupils (site): on focus and pull |

### 3.5 Domain and mock rules

| Module | From | Note |
|---|---|---|
| ★ `src/lib/legal/**` | `lib/legal/{documents/*,operator,text,types,index}.ts` | copied **verbatim by the sync script** together with the dictionaries, excluded from lint: window text and `CONSENT_VERSION` can then never part. `facts.ts` imports server modules → a hand port at the same path (`400` days of the cookie, `90` of a copy as literals) |
| ★ `src/domain/consent.ts`, `consent-text.ts`, `legal-acceptance.ts` | same names in `lib/legal` | 1:1; not `parseSignerName`, `hideConsentToken`, `consent-screen.ts`. `consentUrl` on `SITE_HOST` |
| ✎ `src/domain/person-name.ts` | `lib/person-name.ts` | + `splitPersonName`, `shortPersonName(s)` |
| ✎ `src/domain/solution-check-error-text.ts` | same | class `noConsent` first |
| `lib/new-account.ts` | – | the app has it: `account-validation.ts` |

★ `src/mock/rules/consent.ts`. Reading, for every member → `ctx.ai`: `mode(id, "homework" | "lesson")` (switches first, then the
answers) · `off(id)` → `AiOff` · `hasConsent(id)` (the answers alone: picks, edits, the portrait). No member reads a row of an
answer or, for a pupil, `settings.aiEnabled` itself. Writing → `ctx.consent`: `record(input)` → `saved | missing | blocked` (site
`recordConsentAnswer`: token, blocked, same press, replaced, under-age cancels the pupil's «yes») · `cancel(id, answerId, byName)`
(earlier parent's answer back, **new link**, sending forgotten) · `markSent` · `eraseIfDue(id)` after every change and after every
record of the AI · `sweep()` once a Moscow day, on the first read (6 days, 3 years) · `newLink()` in the transaction that creates a
pupil · `endOfDeleted(id)`: answers closed `account-deleted`, `studentId` → null, name and login stay, the link goes. ★
`ctx.legal.gate(user)`; `auth.requireUser` and its relatives throw `legalRequired`, with `{ legal: false }` for the open methods.

- **No journal rows and no notifications**: the site keeps the record itself as the journal (`logInfoEvent` only).
- Picks and edits without consent: rules of `100-sync-staff.md` §3.4 (every item `NEW`, no comment, the summary is `newOnly` of
  `members/planner.ts`; what he has worked on stays: `planner.common.keptWorked`). Neither in `ask` nor in `off` may a text speak of
  the pupil.
- `student-delete.ts` ✎ (site `0e986c2e`): his homework drafts (kind HOMEWORK, his alone) go; of the lessons that stay, not open and
  his alone — own title → auto-title «Математика», `autoTitle: true`, `planParams` → null.

### 3.6 The parent's side in the mock — exactly this much

The mock imitates **the answer, not the page**: rows of `ConsentAnswer` with `givenBy: "parent"` through the same
`ctx.consent.record`, so blocking, replacing, erasing and events are real. Not imitated: the page and its texts, the form and the
name check, «смотрит учитель», limits by address, the device cookie (it is an input flag).

1. **Fixtures** (below) hold every state from the first start.
2. **A parent who answers.** 45 s of the mock clock after the signed-in teacher has sent or copied a link, the parent of this pupil
   answers once (`ctx.jobs`), «Имя Фамилия» from the fixtures. ★ `controls.parentAnswer: "withAi" | "withoutAi" | "silent"`, default
   `withAi`. So a teacher sees «Сообщение родителю подготовила …» turn into «Согласие: …».
3. **Demo data, section «Consents»**: pupil · answer (with AI / without AI / withdraw) · switch «in the pupil's browser» →
   `controls.answerAsParent(…)`, the result is shown (`blocked` too) · «Forget the accepted rules of the signed-in teacher» · «A
   week later for the erasure» (runs `sweep` with now + 7 days for the chosen pupil).

The link of a demo pupil leads to the real site and opens «Ссылка не открылась» there; the same is true of the demo login today.

**Fixtures** (`fixtures/consents.ts`, a bump of `FIXTURES_REVISION`). At the seed the builder runs `eraseIfDue` for everybody, so
rows never contradict the answers. A permission is older than the first check of its pupil; the journal's check of Кирилл (−9 d)
goes to somebody else. CORRECTION (100 R33): the homeworks that go with these answers — Лев's three, Артём's one — and what Анна and Игорь count
are in 100-contract §9; a photo is of the day after the AI was turned off.

| Pupil | Answers and link | Row of §0.2 · shows |
|---|---|---|
| Илья | parent no −70 d → **yes** −60 d «Ольга Смирнова» | 4 · cancel: `refused` comes back + erases |
| Мария | own **yes** −40 d; link −5 d by Анна | 2 · `remind`, `sentFemale` |
| Артём | own **yes** −34 d; parent **yes** −6 d «Дмитрий Кузнецов», pupil's device | 5 · `viaDevice` |
| Полина | parent **yes** −50 d «Елена Морозова» | 4 · cancel erases, nothing comes back |
| Кирилл | nothing; link −1 d by Игорь | 1 · **the window in a homework, on the live lesson and on its board**; `sentMale` |
| Даша | own **yes** −4 d; link −1 d by Анна | 2 · waiting |
| Тимур | nothing | 1 · `not-sent` |
| Софья | parent yes −39 d → **no** at minute 12 of the running lesson «Анна Орлова» | 7 · hand-ins of today without the AI, `whyParent`; cancel: `allowed` comes back |
| Саша | own yes −50 d → **no** −1 h; parent **yes** −18 d «Марина Ким» | 6 · `whyOwn` + `turnOn`; traces still there |
| Лев | school **under-age** −3 d by Игорь | 10 · `whyUnderAge` |
| Захар | own yes −60 d; school **parent-asked** −25 d by Анна | 9 · `notSentByLink` |
| Егор | parent yes −35 d → **withdrawn** −10 d «Ирина Лебедева» | 8 |
| Никита | own **no** −8 d; link −4 d by Анна, reminded −1 d | 3 · `whyOwn`, `reminded` |
| Вера | nothing; link −2 d by «Саша Ли», a teacher who has left | 1 · `sentUnknown` (no gender in the name) |
| Егор 2 | own **yes** −9 d; parent yes −5 d **cancelled** by Анна −4 d | 2 · history, new link |

Rows 11, 12: by the Demo section, a line of `coverage.ts` each (`control`). Rules: Анна, Игорь, Ольга and the developer have
accepted; ★ `teacher4@example.com` «Светлана Громова», created today, has not — the persona of `auth.terms` **[Q7]**.

---

## 4. Texts

### 4.1 New keys with a reader in the app

`consent.student.*` (16) · `consent.settings.*` (6) · `consent.teacher.*`, all but `changedMeanwhile` (§4.2) and `copyHint` (the
site's one line over the list of a computer) · `consent.form.fullText`, `operatorWithInn` · `legal.*`, all but `signIn`,
`toCabinet`, `allDocuments`, `gate.missing` (the button is off) and `settings.requests` (there is no mail of its own yet; the common
one stands on `legal.index`); `footer.navLabel` is the `accessibilityLabel` of `LegalLinks` · `apiStudent.aiConsent.*` ·
`apiStudent.homeworkChecks.noConsent` · `student.checkErrors.noConsent` · `student.check.{whyOwn, whyParent, whyUnderAge, turnOn}` ·
`students.about.portrait.noConsent`, `about.notes.visibilityNoAi` · `planner.lessonCompose.{byNoteOnly, byNoteOnlyFor}` ·
`planner.common.keptWorked`. Not in a dictionary, from `@/lib/legal`: the documents, `RECOMMENDATION_NOTICE`, `OPERATOR`.

Changed under the app: `settings.passwordHint` «На других устройствах придётся войти заново.», `settings.nameHint` «Это имя видно в
занятиях, ДЗ и отчётах.», `student.notCheckedComment` (says nothing of limits any more).

### 4.2 Mobile-only

| Key | ru / en | Why |
|---|---|---|
| ★ `m.common.actions.writeWish` | «Написать просьбу» / “Write a request” | the button names what is missing, as `pickNumbers`, `deadline.set` |
| ★ `m.teacher.consents.changed` | «Ответ уже изменился.» / “The answer has already changed.” | the site's `changedMeanwhile` says «обновите страницу»; the app has done it |
| ★ `m.teacher.consents.open` | «Согласия родителей. {counter}» spoken | the line of §2.8 |
| `m.common.aiWish` | stays, not for a pupil without consent | «Пусто — темы выберет ИИ» would be false |

Words the app has named itself that now have a site text **in this area**: none is dropped.

### 4.3 Keys the site's clean-up took from under the app (checked: a resync of a copy + `tsc` → 36 errors, `npm test` → 22 failing tests, all of them pins of changed texts)

For the author of the contract, whoever owns the file; replacements that exist (where this table and 100-contract §10 differ, that one rules:
`viewProgress` has no successor, `whiteboard.conditions.title`, `schedule.form.teacherLabel`, `settings.title` for `nav.*.settings`):

| Gone | Used in | Instead |
|---|---|---|
| `students.list.loginLabel` | `call-row`, `parent-call-line`, `student-menu-sheet`, `student-actions-sheet`, `teacher/students/student-row` | `students.credentials.login` |
| `students.list.viewProgress` | both `student-row` | `m.*` (a spoken hint) |
| `students.list.notices.{studentDelete, studentDeleteMissing}` | `delete-student-dialog`, `members/teacher-students` | `students.accounts.notices.*`, same names |
| `students.detail.deleteStudent` | `student-menu-sheet` | `m.*` «Удалить ученика» |
| `students.scope.{tabsAria, tabWithCount}` | `target-chooser` | `students.toolbar.panelTitle`, `m.common.statuses.groupCount` |
| `students.directory.{searchTeachers, searchStudents}` | `DeveloperAccountsScreen` | `students.toolbar.searchPlaceholder` |
| `apiStudent.lessonSubmissions.disabled` | `members/board`, `members/student-homework-lesson`, `lesson-live` | nothing: §1 |
| `planner.common.{removeNumber, lessonForms, nothingFound}` | `board-item-card`, `schedule-lessons`, `StudentTheoryScreen` ×2 | `students.lessons.removeAria`; the other two `m.*` |
| `schedule.calendar.dayAria` («{date}») | `month-calendar` | the date itself |
| `whiteboard.conditions.put` | `board-conditions-sheet` | `m.*` |
| `topics.importPanel.{done, doneSkipped, overwriteLabel, overwriteWarning, apply}` | `import-panel` | the import into an existing topic is gone on the site: keep it as `m.content.*` or drop it |
| `planner.statistics.risk.{createdToday, createdForms}` · monitor `incidents.at` · `call.leader` · `common.noDate`, `students.accounts.notices.rateLimited` (tests only) | `domain/platform-statistics` · `server-monitor-logic` · `call-tile` · tests | re-port · the time itself · `m.*` · `students.actions.createAccount.rateLimited` |

---

## 5. Checklist

1. A pupil of row 1 presses «Сдать на проверку»: the window; `allow` → the check runs without another press; `decline` → the photos
   are with the teacher, the page says so.
2. The same on a lesson and on the whiteboard; the shots and the frame survive ✕, the backdrop, back and a turn of the iPad.
3. The two buttons are one size, one look; both in sight on 320 × 568, 360 × 640 and with OS font × 2, in ru and en.
4. A double tap on «Сдать» neither answers nor closes the window.
5. The full text opens over the window and closes back to it.
6. No name of a parent or a teacher comes to a pupil in any DTO.
7. Settings: each of the six sentences by its fixture; the button is absent in 7 – 12; off → on → off shows the right button at once
   each time.
8. Every row of §0.2: mode, sentence, line, actions (fixtures + Demo section).
9. A teacher turns it off on the card: another phone of the pupil loses the check within 2 s (realtime), the summary, «похоже на
   списанное», the notes about mistakes are gone, marks and comments are not.
10. Under-age then on again: the pupil is asked anew.
11. Cancel: the dialog says what comes back and what is erased; the old link is dead; Софья gets «можно» back.
12. The share sheet dismissed → the line has not changed. Sent → it has, for another teacher too; after 45 s the parent answers.
13. «Согласия родителей»: Мария first; rows do not jump after a press; tablet: list and panel, both orientations; a namesake has his
    login.
14. The counter is the same number on «Ученики» and on the page it opens; it is not drawn when everybody has answered.
15. New pupil: both messages, the first name alone in the parent's one, `underAgeNote`; the link is in no log, no journal row, no
    key of AsyncStorage (searched by the token).
16. By-note-only: the speed is gone, the empty wish names itself, no summary or comment speaks of the pupil; for three pupils only
    the ones it is about are named.
17. Светлана signs in: the rules, not a flash of the overview; the documents open and come back with the tick; «Продолжить» → the
    overview; next start without it. A link to a call opens after it.
18. `forceNextError legalRequired` in the middle of work → the rules, no sign-out, nothing typed is lost from `kept-forms`.
19. `/legal`, `/legal/privacy` open signed out, from the sign-in and by a link; back leads where one came from; the phrase on
    recommendations is Russian in English too.
20. The documents equal the site's: the test compares the copied files, the fingerprint of the window is `50556666eb420bad`.
21. Delete a pupil: his drafts are gone, his past lessons have lost their own titles, his answers stay without him.
22. Nothing new is a `<Hint>`: the whole area reads the same with the hints off.

---

## 6. Tests

| File | What |
|---|---|
| ★ `tests/consent.test.ts` | port of the site's: mode, refusal, age of a permission, erase dates, parent state, order, same press, the pupil's browser, cancel, `wasWrittenWithConsent`, `syncPageAiMode`, lines, actions, settings, messages, **the fingerprint**. Not: middleware, `consentScreenProps`, `parseSignerName`, reads of the site's sources |
| ★ `tests/legal.test.ts`, `tests/legal-documents.test.ts` | gate; four documents, links, no «[указать», requisites, both phrases of the order, slugs that moved, receivers, numbers. Not: the footer's CSS, cookies, licences |
| ★ `tests/mock-consent.test.ts` | from `consent.integration.ts`: the twelve rows; blocked; under-age; repeated «no»; cancel; link sent, reminder; the queued check and the queued hand-in; picks without a word; erasure at once, after a week, of a late answer; deleted pupil; three years |
| ★ `tests/mock-legal-gate.test.ts` | every method of `ApiClient` by Светлана: `403 legalRequired` or in the list of §3.4 — the list is held by hand, a new method must be put on one side |
| ✎ `domain-person-name`, `contract-drift`, `nav-targets`, `shell-routes`, `mock-fixtures`, `section-captions`, `domain-dashboard-refresh` (event → keys), `shell-query-client` (nothing of `consent` on the disk) | 13 members / 145 methods / 44 screens, coverage rows, keys |
| ✎ hand-in tests | `createTestMock({ consents })`: `"all"` by default — every pupil allowed by a parent, as the site's `demoConsentRow` —, `"fixtures"` for the tests of this area. Without it each old test of a check would first have to ask **[Q8]** |
| ★ native | `ai-consent-sheet`: three places, dismissed, double tap, refusal, equal heights; `terms-gate`; `credentials-sheet` with two messages; `consent-line` |
| `tests/visual/screens.mjs` | `legal`, `legal-privacy`, `teacher-consents`, `dev-consents`, `terms-gate`, `homework-ask` (Кирилл), `homework-parent-no` (Софья), `homework-own-no` (Саша), `homework-under-age` (Лев), `settings-under-age` |

---

## 7. Questions for the contract author

| # | Question | Proposal |
|---|---|---|
| Q1 | A new member or methods in four old ones | Member `consent`: one owner, one mock file, one line «memory only» |
| Q2 | The site records **its** `CONSENT_VERSION`, whatever the client has shown. An app that is not updated shows the old words and would be written down as agreed to the new ones | `version` in the body; the server records it and refuses one older than `CONSENT_VALID_SINCE`. To be told to the server's author; until then the mock does it |
| Q3 | The site has the line on all four tabs of a pupil | «Сводка» only: the other three are worked in every day, and whom to write to is said by the counter and the list. The actions are in «⋯» of every tab |
| Q4 | Menu rows that depend on the state (99 §6: a menu is set by the place) | «Выключить / Включить» is always there, disabled with a reason in 7 and 8; «Отменить ответ родителя» only when there is an answer: without one there is nothing it could be disabled about |
| Q5 | The site's rows have a button each | No: design §1.2. The row opens the panel with the message, the button is there. Price: one press more; gain: the teacher sees what he sends |
| Q6 | «с нейросетью» is a green chip on the site (owner: «плашка у имени») | The chip stays, its colour does not: green is «решено». Both `muted` |
| Q7 | Who shows the rules screen | A fifth member of staff costs the counts in ~10 tests. Ольга cannot: three pages of the visual check and the test people sign in as her. Cheaper but not walkable from the sign-in: only the Demo switch |
| Q8 | Old tests | `consents: "all"` by default (§6) |
| Q9 | Documents by the API, in the bundle, or in a browser | API: the policy depends on the panel's settings, and an old app must not show an old policy. The bundle's copy serves the mock and the version of the window. A browser (`expo-web-browser`) would be a page with another header and a footer; keep it as the fallback of the first release if the server is late |
| Q10 | «у учителя» (round 8) and «Сдано, ждёт проверки» | `100-sync-student.md` §2.0: a **homework** — the site's, a count of **numbers** — «у учителя». Agreed |
| Q11 | A pupil who uses only the app opens the parent's link in the browser of his own phone: the site's protection (`studentDevice`) lives in a cookie of its sign-in and does not see him. His press counts as the parent's: it can lift a real parent's «no» | The app cannot see it. For the server's author and the owner |

**Where the three files of this sync differ** (read on 27.12.2026, all three may still move):

| Point | Here | There | Proposal |
|---|---|---|---|
| Place of the consent line | «Сводка» alone (§2.7) | staff §2.3: over every tab | here, by Q3 |
| The message to the parent in the window of a new pupil | whole | staff §2.7: six lines, unfolded by a tap | here: a legal text is not folded; its button is in the pinned footer in both |
| Button on the line | the share sheet, `send` / `remind` | staff §2.3: copies, `copyLink` / `copyReminder` | here: on a phone the site itself opens the share sheet |
| `409 noConsent` of a start | read again, no notice | student §2.2: said once | the student file |
| A foreign AI model in the settings | saved, a row in the journal | staff: «refuses», not played | here: checked in `actions/developer.ts` |
| Fixtures | §3.6, one table of answers | student §3.7 names states by Вера, Никита, Захар, Лев — the same rows here; and wants everybody else `on` | the answers from here, their homeworks from there. Кирилл (`ask`) looks as `on` until he presses. Саша and Софья do change three or four pictures: the price of rows 6 and 7 |

**For the owner** (defaults taken meanwhile):

1. The policy speaks of `shbz-edu.ru` and its cookies, not of the app: the token in the phone's storage, photos kept until they are
   sent, notifications. Before the stores it needs a line and a new date. Default: the site's text, word for word.
2. Q11: is the hole acceptable. Default: as the site.
3. The phrase on recommendations stands on every page of the site. Default in the app: the sign-in, the rules, «Документы».

---

## 8. Clean-up commits that change behaviour

«has it» = the app has the same defect; «has not» = it does not.

| Commit | What was wrong or changed | The app |
|---|---|---|
| `863a49fd` | the poll of the AI summary went on for 3½ min after the page was left | has not: `about-portrait.tsx` checks `cancelled` in the `catch` |
| `863a49fd` | topic import: another file picked while the first was being checked → its preview | has not: picking and pasting are locked while `busy`; a typed text is `disabled` |
| `863a49fd` | files of a new topic: a cancelled upload reset the next one | for the content file of this sync |
| `be2a4beb` | removing a photo twice: 500 → 404 | has not: `404 photoNotFound` |
| `be2a4beb` | realtime slot leaked, orphan file, log text | does not apply (server) |
| `6c46b557` | a filter pressed before the answer to the first removed it | has not: the filters are state, not an address |
| `6c46b557` | PDF went on loading after leaving | does not apply |
| `62ae8640` | cancel of a parent's answer: the earlier one comes back; a replacement of a number that stays is not added | new here (§3.5); the second for the lessons file |
| `0e986c2e` | drafts of a deleted pupil, titles and wishes of his lessons go | **has it**: `rules/student-delete.ts` keeps them (§3.5) |
| `686e01f4` | two parsers of a new account | has not: one, `account-validation.ts` |
| `0272bb36`, `2828030e` | an emoji cut in half broke the saving of a summary, a check, a PDF name | the mock writes no such text; the PDF name — for the homework file |
| `e528d844` | homework sheet without a name, handout «Илья С.» | the mock's papers are ready samples; `shortPersonNames` comes with §3.5 |
| `1cebf6a5` | `initialsOf` → `nameInitials`, one cache of formatters | no change seen |
| `2c5549b6` | «Аккаунты», «Ученики» read only the codes of a deletion and a password | does not apply: no codes in an address |
| `30e06552` | `buildStudentOverview` without `speed` and `weekStarts` | the app **reads `weekStarts`** (`about-logic.ts` `weeksAtSchool`): a re-port of `student-overview.ts` keeps it as [MOBILE] |
| `6a954443`, `d4cd3186`, `99aa180c`, `cc58e3ec`, `14c9d236`, `877df40b` | dead code, scripts, dictionaries | texts: §4.3; the rest does not apply |
