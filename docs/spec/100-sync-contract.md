# 100 — Reconciled contract of the sync of 27.12.2026 (site `f8b186bc..353c6d2b`, 149 commits)

Three files were written separately against the same delta: `100-sync-consent.md` (consent to the AI, the teacher's side of it, the
legal documents), `100-sync-student.md` (the pupil's screens, the whiteboard, the call) and `100-sync-staff.md` (teacher, planner,
calls, topics, developer). This file settles every point where they disagree or ask. It is the **single source of truth of this sync
for decisions, names, shapes, codes, routes, the words of a state, the place of the consent window, fixtures and who does what**.

Precedence: `100-sync-contract` > `100-sync-{consent,student,staff}` > `99` > `98` > `97-*` > `96` > … Where this file is silent, the
area's 100 file rules; one that was wrong on a point carries a `CORRECTION (100 Rn)` note (list: §14). What the eight rounds of test
people decided (`docs/qa/round-01…08.md`, the CORRECTION notes of the design doc) stays unless it is named under «Superseded».
`102-owner-list.md` (the owner's list of 02.01.2027) goes before this file on the points it names; a row it cancels carries «CORRECTION (102 · item)».

**Superseded.** Of `99`: §3 the count of methods · R18 (`PERSIST_BUSTER`) · R19 (`FIXTURES_REVISION`). Of `96` and `95-sync-{student,
whiteboard}`: `503 checkDisabled` of a hand-in on a lesson and on the board, `BoardView.submitWindow: null` while the AI is off, the
order of checks of `submitRegion` (`95-sync-whiteboard` §3.5 item 1). Of `92`–`96`: `aiCheckAvailable`, `lessonCheckAvailable`. Of the
rounds: **round 8**, «у учителя» as the word of a *homework* and the grey diamond of a day that is all with the teacher; the wordings
the app had written because the site had none and now has (`100-sync-staff` §4.3 «go»). Everything else of the rounds holds: the one
pinned button, `leftToTeacher`, `unsentPhotos`, the lock, the question of the frame.

Markers: ★ new · ✎ changed · ✗ removed · = unchanged · **[MOBILE]** the app's own form. `st.*` = `consent.student.*`, `set.*` =
`consent.settings.*`, `tc.*` = `consent.teacher.*`, `lg.*` = `legal.*`. «File C / P / S» = `100-sync-consent / -student / -staff`.

---

## 1. Owner decisions (binding; the site's `CLAUDE.md` and commits)

| # | Date | Decision | Lands in |
|---|---|---|---|
| O1 | 27.12 | The AI is **open from the first day**. Nobody waits for a parent, no paper, no closed door: «не возвращай ни бумагу, ни закрытый вход, ни ожидание родителя» | §4 |
| O2 | 27.12 | The pupil himself (from 14) allows it **with one press when he first gives it a solution** — homework, lesson, whiteboard; what he began then goes on by itself; «Без нейросети» sends it to the teacher. Two **equal** buttons, neither stressed. A new place where a solution goes to the AI comes with the same window | §5 |
| O3 | 27.12 | Three answer: pupil, parent by a personal link, school. The AI works when the pupil **or** the parent has allowed it and **nobody is against**. A «no» of the parent or the school the pupil cannot lift, his own he changes himself | §4.1 |
| O4 | 27.12 | «Выключить нейросеть» is on the pupil's page: the parent is against, or not 14 yet; turned on again with a question. «Отменить ответ родителя» changes the link; the cancelled answer never was, the earlier one is back, and the window says so beforehand | §4.1, §6.2 |
| O5 | 27.12 | A refusal erases what the AI wrote about him (summary, notes to the sets, «похоже на списанное», the inner analysis); marks and comments stay. Of a parent, the school and a cancelled only permission — at once, his own — after a week | §4.3 |
| O6 | 27.12 | An AI pick and an edit of a set are open to the teacher **always**; without a consent the request holds not a word about the pupil, the field says so, and it is never empty | §6.5 |
| O7 | 26.12 | Without the AI a solution is **accepted** and waits for the teacher, everywhere. Up to 30 photos to a homework | §3, §5.6 |
| O8 | 26.12 | A homework sent in time is neither «просрочено» nor «не начато» — «Сдано, ждёт проверки», in no list, count or report anything else; its own colour in the calendar | §3 |
| O9 | 26.12 | The teacher's check comes to the pupil in the bell: one row a homework | §7.4 |
| O10 | 27.12 | The teacher has **one line** on the pupil's page, a ready message to the parent, the page «Согласия родителей» — first those it is time to write to —, a chip at the name. «Подготовила», not «отправила». The counter says whom it counts | §6 |
| O11 | 26–27.12 | Documents are data, four of them, open without sign-in; a missing requisite is not shown and not marked. The words of the pupil's window, of the parent's message and of the documents are legal texts | §8 |
| O12 | 26.12 | Teacher and developer accept the platform rules **once**; until then nothing of the platform is read or changed. The pupil accepts nothing | §8.1 |
| O13 | 26.12 | No name of a pupil goes to the AI; a homework sheet has no name, a handout «Илья С.». «Фотографируй только решение, без фамилии на листе» | §7.5, file S §2.10 |
| O14 | 26.12 | With a pupil go the drafts of his homework and what was written about him in lessons | file S §3.6 |
| O15 | 26.12 | A line that names a consequence is not a hint; new hints only where a newcomer was lost | R27 |

---

## 2. Decisions

| # | Topic | Decision | Settles |
|---|---|---|---|
| R1 | One word of a homework that waits for the teacher | The site's «сдано, ждёт проверки», on every page, list, calendar and bell of the pupil; «у учителя» leaves the state of a homework for good. «{n} у учителя» stays a count of **numbers**. Table: §3 | P Q1, S Q1 |
| R2 | When it is said | One pure function, ★ `src/domain/homework-wait.ts`, read by every screen (§3.2) | P §2.0 |
| R3 | English | The site's «Handed in, awaiting a check», lower-cased in a row. No private translation of one badge | P Q2 |
| R4 | A photo sent after the deadline without the AI [MOBILE] | The word, and that it was late. CORRECTION (round 9): «сдано, ждёт проверки», and where the page has room for the other fact «после срока» (`student.photos.gallery.late`), muted. It stood beside a red «просрочено 2 дня», which asks for what has been done; four people took it for an error. It is overdue in no count of the pupil until the teacher has looked and something is left unsolved | P Q5 |
| R5 | The day of a homework that is all with the teacher | A third colour of the diamond, ★ token `calSentMark` (`#1fae7b` / `#36e0a4`), no legend. A state colour the owner has decided, listed in design doc §2. A day **over** keeps it: his work is done, nothing is pale about it | P Q6 |
| R6 | Members and counts | ★ member `consent` (7), `shell` + 2: **13 members, 145 methods, 44 screens** | C Q1 |
| R7 | The version of what was read | `setAiConsent({ allow, version })`: the app sends `CONSENT_VERSION` of its own bundle — the words he has seen —, the server records **that**, not its current one. The answer is the fresh `StudentAiConsent`; when `allow` did not give `mode: "on"` (a text too old for `CONSENT_VALID_SINCE`), the window says `st.failed` and stays. So nobody is written down as agreed to words he has not seen, and nobody goes round in a circle | C Q2 |
| R8 | The full text in the window | From the **bundle** (`@/lib/legal`), not from the API: it must be the version that is sent, and it opens without a connection. `/legal` and `/legal/[slug]` show the **API**'s documents: the policy depends on the panel's settings, an old app must not show an old one. CORRECTION: so does a link of the window to the policy or the rules — read from the server alone, with `LoadFailure` without it; the bundle has the same date and default terms | C Q9 |
| R9 | Photos of a homework are on the server before the question | In the app a shot goes up **right after it is taken** (`unsentPhotos.add / settle`), the button starts the check. The window therefore stands between «Сдать на проверку» and the check; dismissed, the photos are **attached and not handed in to the AI** («фото не сдано», as today). Without the AI attached = handed in. CORRECTION (round 9): that stays true for the server, so **without the AI the app attaches at the press of «Сдать на проверку»**, not when the shot is taken: a wrong page went to the teacher before anybody had pressed anything. The shot waits on the phone (`unsentPhotos.add / settle`, `hold`), can be taken off there, and goes with that press | corrects C §2.4, P §2.2, P Q8 |
| R10 | Where the consent window may stand | A `BottomSheet`: §5.2. Dismissible, as on the site: ✕, a tap beside it after 400 ms, drag, back — each is «не ответил», nothing is sent | – |
| R11 | `409 noConsent` of a start, a check that ended `FAILED` / `noConsent` | The homework is read again and the text is said **once** over the button, as a `neutral` notice **without** «ДЗ не сдано…» and without «Повторить»: the photos are with the teacher, nothing has failed. He has pressed, and must hear what became of it. The code is not repeatable (`canSendAgain`) | P over C; the look is ★ here |
| R12 | `aiMode` on the wire | In every answer that needs it, not in `/me`: it depends on the kind of work and is as fresh as the data it explains. `AiMode`, `AiOff` are declared once, `types/primitives.ts` | P Q3, Q4 |
| R13 | Place of the teacher's line | «Сводка» **only**, first on the page; the actions are in the «⋯» of the header, on all four tabs. The other tabs are worked in every day, and whom to write to is said by the counter and the page. CORRECTION (round 9): while nobody lets the AI look at his work the header of the card says so on every tab, «без нейросети · проверяете вы» (`m.teacher.consents.head`): a teacher waited for a check that never came. The line with who and when stays on «Сводка» | C Q3 over S §2.3 |
| R14 | Two rows of the «⋯» | Both **always** there (99 §6.1: a menu is set by the place, not by the state): «Выключить нейросеть» / «Включить нейросеть» and «Отменить ответ родителя», grey with their reason (§6.2; CORRECTION of round 9 there: where they stand, and the name of the first over the pupil's own «no») | corrects C §2.7, C Q4 |
| R15 | The button of the line | Opens the system's share sheet (`send` / `remind`); only where there is none (web) it copies and is called so (`copyLink` / `copyReminder`). The link is marked as sent **after** it was shared or copied, never on a dismissed sheet. CORRECTION (round 9): that is the button of the **window**. The one of the line on «Сводка» is «Сообщение родителю» and opens that window: who only wanted to read the letter had «подготовила» it | C over S |
| R16 | The message to the parent | Whole and selectable, never cut or folded: a legal text. Its button is pinned, so it is seen without scrolling. CORRECTION (round 9): of a parent who **has answered** the message and its button stand under the fold «Отправить ссылку ещё раз», closed each time; opened, it is whole | C over S §2.7 |
| R17 | The counter | One row of one card, `counterScope` **visible** as its caption when it applies (O10: «5 из 7» was read as «all»). CORRECTION (round 9): it is called what it opens, «Согласия родителей», with the figure «5/9» on the right; «Родители ответили: 5 из 9» did not say to what, and is its spoken name. CORRECTION (round 10): the caption is «Ответили 5 из 9, всего учеников 15» (`m.common.consents`), no figure on the right; `counterScope` is spoken | S over C §2.8 |
| R18 | A row of «Согласия родителей» | No button of its own (design §1.2); it opens a panel with the message and the button. The chip stands in the line of the **name**, the caption runs under both: beside it a state of 60 letters would be five lines on a phone. ★ `ListRow.titleRight` | C Q5; adds the kit |
| R19 | «с нейросетью» / «без нейросети» | Both chips `muted`: green is «решено». `ask` has none | C Q6 |
| R20 | `AiByNoteOnly` | One place everywhere: right **over** the wish field, page and sheet alike — under it the keyboard covers it, and it says what not to write. Never a hint. Not together with `aiUnavailable` | C over S §2.4 |
| R21 | An empty wish | The button names the step: ★ `m.common.actions.writeWish` «Написать просьбу», a press puts the caret into the field | S |
| R22 | Sent in time is overdue nowhere [MOBILE] | Also not in «Об ученике» and in the risk list of the statistics, which the site has forgotten. `ctx.q.isHandedIn` is the only judge | S Q2 |
| R23 | Consent on DTOs | A flag at the pupil: `aiByNoteOnly` (picks), `aiConsent` («Сводка», «Проверка ДЗ»). The full state only by `consent.getStudentConsent`, whose answer never goes to the disk | S Q4, Q5; C |
| R24 | A new pupil | The API gives the **link** (`parentLink: string \| null`), the message is built on the device in its language (`parentMessage`) | C over S §3.1 |
| R25 | A model of another vendor | Settings **are saved**, a `server.error` row `legal.ai_vendor_mismatch` is written — by the mock too. Nothing on the screen | C; S §2.11 was wrong |
| R26 | `noName` | One muted line under the title of `PhotoSourceSheet` (★ prop `note`), homework and lesson, hints off too; not repeated on the page | P Q7 |
| R27 | The site's new hints | Taken: `canSignUpHint`, `frameHint` (always visible), `expandHint`, `aiMarksHint`. Not: `canLeadHint`, `beforeStart`, `attendanceOrder`, the hotkeys, `photos.subtitle` — the app says each in its own place already | P §2.4, §2.6; S Q10 |
| R28 | Import into an existing topic | Stays; its five texts move to `m.content.importPanel.*` | S Q3 |
| R29 | Fields the site no longer sends (`weekStarts`, `speed`, `minutes`, `checkedAt`, a number's `id` …) | Stay in the types with `// [MOBILE] not sent by the site since 353c6d2b`: the app draws them. A re-port of `student-overview`, `student-progress`, `student-streak-colors` keeps them | S Q9, C, P |
| R30 | Seats of a call in «Открытое занятие» | ★ `callsEnabled: boolean` on `LessonTargetChooser` (the viewer as leader) and on `AccountTeacherRow` (a leader the developer picks). Never from the settings on a screen | S Q7 |
| R31 | Realtime | No new event. A changed answer publishes `student-deadlines-changed`; `STUDENT_KEYS` of it + `consent`, `studentWork.getLiveLesson`; `STAFF_MEMBERS` + `consent`. **An open whiteboard is not read again**: the server decides at the hand-in, a stale mode there costs nothing (§5.5) | C, corrects P §3.5 |
| R32 | Disk | `PERSIST_BUSTER` → `"shbz-query-v5"`, once. Member `consent` memory-only. `PERSIST_MAX_AGE_MS` (7 days) is a promise of the policy now: not raised. CORRECTION: it is asked of **every answer** by its own age (`isPastItsTime`), not of the snapshot alone, whose time each write renews: an answer nobody asked for again was copied for ever | C, P |
| R33 | Fixtures | One author, one bump 10 → **11**, in SHARED (§9). One walking pupil without the AI: Лев | C §3.6 with P §3.7, S §3.7 |
| R34 | Old tests | `createTestMock({ consents })`: `"all"` by default — a parent has allowed the AI for everybody, as the site's `demoConsentRow` —, `"fixtures"` where this area is tested. The same option in `native-tests/support/launch.ts`, whose personas gain `lev@`, `nikita@`, `teacher4@` | C Q8 |
| R35 | The rules screen | A fifth member of staff, `teacher4@example.com` «Светлана Громова», has not accepted them; Анна, Игорь, Ольга and the developer have | C Q7 |
| R36 | `nav.*.settings` is gone | `labelKey: "settings.title"` in the three roles of `registry.ts` | P §4.3 |
| R37 | Version of the acceptance | `acceptTerms()` has no version: the text it stands under is the API's own | – |
| R38 | «Коротко от ИИ» without a consent | As on the site: `aiAvailable` = the switch **and** the consent. An old summary stays readable, «Обновить» is grey with `portrait.noConsent` under it; no summary yet → **no card** and no `waiting` line | C over S §2.3 |

---

## 3. One word for one state

### 3.1 The table (every list, page, calendar and bell of every role)

| State | Pupil | Teacher, developer |
|---|---|---|
| Homework sent, waits for the teacher | **«сдано, ждёт проверки»** (`student.deadlineList.handedInBadge`, small first letter in a row and at the figures; whole as spoken text and in `schedule.calendar.legendHandedIn`) | **«на проверку · N номеров»** (`m.teacher.review.toReviewForms`), N = total − solved, the same figure on the overview, in the tab and on the card. Never red, never «просрочено» |
| Some *numbers* of a homework or a lesson wait for him, the rest is the pupil's | «{n} у учителя» (`m.studentWork.lesson.withTeacher`), the outlined tile, `WaitingGlyph` — the legend of outlined tiles: where none is, it is not drawn (CORRECTION) | the same chip with its own N |
| One number | «Проверит учитель» on its card | «не запускалась, отметьте номер сами» (`planner.lessonBoard.review.skipped`) on a lesson |
| Its photos | card title «Решение проверит учитель» (`student.check.byTeacher`) — CORRECTION (102 · 10.8): before the hand-in alone | «Ждут проверки» (`student.photos.gallery.pending`) |
| The teacher has looked | «Учитель проверил решение» (`byTeacherDone`), bell «Учитель проверил ДЗ», in the row «новый результат» while unread (CORRECTION, round 9: «проверено» went after one look, and the row read as if it had been un-checked), «перерешать» while a red number is left; an overdue one some numbers of which are counted is «можно досдать», an untouched one «можно сдать» | «Проверены учителем · …» (`gallery.reviewed`) |
| Photo on the phone alone, or attached and not given to the AI that would check it — but not one the teacher has marked, nor one sent while the AI was not allowed (CORRECTION, §3.2) | «фото не сдано» | nothing |
| The AI is at it | «Проверяется…» | as now |
| Calendar of the pupil | red — something is his to do; `calSentMark` — all that is open is with the teacher; grey — done | the staff's calendar has no homework |
| Report for the parent (PDF) | – | «Сдано, ждёт проверки», drawn by the server |

`rg "list\.withTeacher"` finds nothing afterwards; `m.studentWork.lesson.withTeacher` stays.

CORRECTION (the review of 27.12.2026). **Order of the words in a row** (`homeworkRowState`): the check runs → a photo on the phone alone → «сдано, ждёт проверки» of what was sent → «фото не
сдано» of attached photos the AI would check, **unless a teacher has marked them all** (`photosReviewed`) → new → changed → «сдано, ждёт проверки» of what the AI left to him → «перерешать» → «проверено» → «можно сдать». Without the exception a pupil with
the AI on read «фото не сдано» right after the bell «Учитель проверил ДЗ». («проверено» of this order is «новый результат» since round 9; and after «сдано, ждёт проверки» of what the AI left to him comes «ошибка в условии», muted: every number that is left has the mistake in its statement, by the check the phone
remembers — it stands with those that wait, and is overdue nowhere.) **The teacher's words stand on every list**: the panel beside «Ученики» (tablet) says «до 26 декабря, 20:00 · на проверку · 3 номера» too.

### 3.2 ★ `src/domain/homework-wait.ts` (pure, tested; SHARED)

```ts
/** null — nothing of it waits as a whole. `deadline`: what may stand beside the word. */
homeworkWait(h: { completed: boolean; handedIn: boolean; photosCount: number; photosReviewed: boolean; sentWithoutAi?: boolean; deadlineAt: IsoDateTime | null },
  known: { aiChecks: boolean; allLeftToTeacher: boolean; onPhone: boolean; running: boolean }, now: number):
  { deadline: "none" | "muted" | "late" } | null
```

| First that applies | Result |
|---|---|
| completed · a check runs · a photo on the phone alone | null |
| every unsolved number was left to the teacher by the AI (`leftToTeacher.all`) | `none` |
| CORRECTION (102 · 9.13), owner 02.01.2027: only a part is sent — more numbers are open than ten to a photo (`isPartSent`; `h` gains `totalNumbers?`, `solvedCount?`) | null: «1 фото у учителя» (`isPartWithTeacher`), the deadline in its own colour |
| `showsHandedIn(h, aiChecks, now)`, the deadline has passed | `none` |
| `showsHandedIn(…)`, ahead or without a deadline (only with the AI off: more photos may still go by it) | `muted` («сдано, ждёт проверки · до пятницы, 20:00») |
| the AI is off, `photosCount > 0`, not reviewed, not `handedIn` = sent late (R4) | `late` (CORRECTION, round 9; it was `red`) |
| … the same with the deadline ahead or none: a list that was read before the hand-in (round 9) | `muted` |
| else | null |

CORRECTION (the review of 27.12.2026). ★ `HomeworkSummaryDto.sentWithoutAi` [MOBILE]: every attached photo was there while somebody was against the AI (`lastRefusedAt`, by the answers; the switches of the panel have no history). In this table
such a homework is one «without the AI», **whatever is allowed now**: allowed in the profile, by a parent or by the school, the AI took a homework back that the pupil had read as handed in — «сдано, ждёт проверки» became «фото не сдано» in every list, and
the teacher had the photos all the while. One more photo attached with the AI on ends it: that one is his to hand in. The site drops its badge there until the deadline has passed.

`aiChecks = aiMode !== "off"`. The word is muted and never bold: bold is what waits for the pupil. A homework with the word, late or not (CORRECTION, round 9),
is overdue in no count («Просрочено: N» of «дз», «Обзор», «Ближайшее»). Staff: `handedIn` alone is asked, of any pupil. CORRECTION (102 · 9.13): one of which only a part was sent does not have the word and is overdue as ever, for the pupil alone.

---

## 4. Consent: the machine

### 4.1 States

Every side has at most one open answer; a new one closes the old one of the **same** side; a withdrawal is an open «no». A permission
counts from version `CONSENT_VALID_SINCE` on, a refusal never gets old. `aiMode(rows)`: any open «no» → `off`; else any open «yes» →
`on`; else `ask`. Whose «no» is named: school > parent > pupil. The words of the two text columns are `studentConsentText` and
`consentStateText`, ported 1:1; no screen builds its own.

| # | pupil | parent | school | mode | pupil's settings (`set.*`) · button | menu of the teacher: «Выключить / Включить» · «Отменить ответ родителя» |
|---|---|---|---|---|---|---|
| 1 | – | – | – | **ask** | `ask` · turn on | off · grey |
| 2 | yes | – | – | **on** | `ownYes` · turn off | off · grey |
| 3 | no | – | – | **off** | `ownNo` · turn on | off (makes it firm) · grey |
| 4 | – | yes | – | **on** | `parentYes` · turn off | off · cancel (**erases**) |
| 5 | yes | yes | – | **on** | `ownYes` · turn off | off · cancel |
| 6 | no | yes | – | **off** | `ownNo` · turn on | off · cancel |
| 7 | any | no | – | **off** | `parentNo` · – | grey «Родитель против» · cancel |
| 8 | any | withdrawn | – | **off** | `parentNo` · – | grey «Родитель против» · cancel |
| 9 | any | – | parent-asked | **off** | `parentNo` · – | on · grey |
| 10 | –/no | – | under-age | **off** | `underAge` · – | on · grey |
| 11 | any | yes | any | **off** | by the school's reason · – | on · cancel |
| 12 | any | no / withdrawn | any | **off** | by the school's reason · – | on (stays off) · cancel |

Under-age **cancels** a «yes» the pupil has given: turned on again, he is asked anew. A pupil never gets a name of a parent or a
teacher in any DTO. What each screen shows per mode: file C §0.3; what each request answers: file C §0.4 with §7.2 here.

### 4.2 What an AI call asks

| Who | Asks | Reads |
|---|---|---|
| a check, a hand-in on a lesson and on the board, every screen of the pupil | ★ `ctx.ai.mode(studentId, "homework" \| "lesson")`, `ctx.ai.off(studentId)` | the switches of the panel first (`aiEnabled`, `lessonCheckEnabled`), then the answers |
| a pick, an edit, the summary | ★ `ctx.ai.hasConsent(studentId)` | the answers alone; whether the AI is on at all is `aiUnavailable` / `503`, as now |

No member reads a row of an answer, nor `settings.aiEnabled` for a pupil. Asked twice: before the slot of a limit is taken, and again
when the job runs; on the board also after the picture is drawn, and a picture drawn whole for the teacher never goes to the AI though it is allowed meanwhile (`acceptLessonItemSubmission({ aiCheck })`, CORRECTION) — a job waits for minutes. Gone meanwhile: a homework check ends `FAILED` / `noConsent` and its photos stay attached;
a lesson hand-in becomes `DONE` / `checkSkipped`; a pick starts anew without a word about him; the summary is dropped. Shares go back only when
the model was not called.

### 4.3 Erasing and time

File C §0.5 rules: at once for the parent, the school and the cancelled only «yes»; after 6 days off + the daily sweep for the pupil's own «no»
and for a «no» from a browser he has signed in in; a text of the AI that comes after its permission has gone is erased as it is written. The mock's `sweep()`
runs once a Moscow day on the first read. **What a phone keeps goes with it**: the overview, the review and the lessons are read again by R31, and no answer on the disk outlives 7 days from the day it was read (R32).

### 4.4 The parent in the mock

The mock imitates **the answer, not the page**: rows with `givenBy: "parent"` through the same `ctx.consent.record`, so blocking, replacing,
erasing and events are real. A demo user sees «родитель ответил» in three ways:

1. **By himself.** Анна presses «Отправить ссылку» at Кирилл. 45 s of the mock clock later his parent answers once (`ctx.jobs`), and the open card says it
   without a touch: «Согласие: Наталья Зайцева, 27 дек. Нейросеть: можно». ★ `controls.parentAnswer: "withAi" | "withoutAi" | "silent"`, default
   `withAi`. Only a parent who has not answered, and only by the link that was sent.
2. **Demo data** (`/demo`), ★ section «Consent to the AI»: pupil · answer (with AI / without AI / withdraw) · switch «from the pupil's own browser» ·
   «Answer as the parent» — the result is shown (`saved`, `missing`, `blocked`; a withdrawal without an answer in force is `missing` and cannot be chosen, as the site has nobody to write it down to); the state row of §4.1 the pupil is in, by its number; «A week later» (runs the sweep with
   now + 7 days for him); what the next parent will say (`parentAnswer`); «Forget the rules this teacher has accepted».
3. **Fixtures**: every row of the table but 11 and 12 from the first start (§9).

The link of a demo pupil leads to the real site and opens «Ссылка не открылась» there; the message of the demo build is not for a real parent (the same is true of the demo login today).

---

## 5. The pupil's window

### 5.1 ★ `src/components/ai-consent/` — `useAiConsent(serverMode)`, `AiConsentSheet` (SHARED)

`useAiConsent` → `{ mode, ask(): Promise<"on" | "off" | "dismissed">, answered(mode), sheet }`; the page's own answer holds until the server sends a new value
(`syncPageAiMode`). After an answer: `consent`, `listHomeworks`, `getHomework`, `getLiveLesson`, `getHomeworkDeadlines`, `getNumberDetail` are invalidated by the hook.

| Part | |
|---|---|
| Title | `st.title`, ✕ with `st.close` |
| Body | `st.what` · `st.data` · `st.pledge`, three paragraphs of `body`, whole; `{operator}` = `operatorInPledge(…)`; `{fullText}` is a link → `LegalDocumentSheet slug="consent"` in the sheet's own window (R8), closed back to here |
| Pinned foot | the refusal (`Notice error`), then **two buttons one under the other: `st.allow`, `st.decline` — the same variant (`outline`), size (`lg`), width and height, no icon, no accent**, labels never cut (★ `Button.labelLines={null}`; `wrapLabel` cuts after two). `holdHeight`, so the refusal moves nothing |
| Sent with it | `CONSENT_VERSION` (R7) |

Nothing of it is a `<Hint>`, shortened, or set smaller for the look: on a low phone the text scrolls, and both buttons are in sight on 320 × 568 and with a large OS font.

### 5.2 Where it stands

| Place | Phone | Tablet |
|---|---|---|
| everywhere | a sheet from the bottom edge, at most 97 % of the window (CORRECTION, round 9: at 88 % its last line was cut in half by the buttons on 375 × 667; on a higher phone it is as high as its text, and what still does not fit is cut by a shadow over the buttons) | the usual card of 520 in the middle; a turn or a split keeps it open (the state is the page's) |
| homework | sibling of `<Screen>`; never while another sheet of the page is open | the same over the two panels |
| lesson | **inside** the open «Решение № 402» (`LessonSubmitSheet.overlay`; iOS presents a modal only from the window on top), else — «Отправить ещё раз» — beside the page | the same |
| whiteboard | over the board; the frame stays drawn under it. Asked at the first press of «Сдать» **or** «Выбрать номер», before the sheet of numbers: two sheets never meet | the same |
| profile | from the button «Включить проверку нейросетью» | over the right panel's page, 520 |
| during a video call | the sheet covers the floating window, as every sheet does; the call goes on, nobody hangs up, and the window is back when it closes. On the page of the call itself nothing is handed in, so it never opens there | the same |
| the app lock | `BottomSheet` draws the lock cover over it | |

Rules: a press in the first 400 ms does nothing, on a button or beside the sheet (the backdrop of every sheet, since round 10): the second tap of a double tap must not answer for him. While it is being
sent: a spinner in the pressed button, both locked, `dismissible={false}`. A screen reader starts at the title. No other way to answer exists: no default, no timer, no «запомнить».

### 5.3 What the press then does

| Mode at the press | Homework, «Сдать на проверку · 2 фото» | Lesson, the same words · «Отправить ещё раз» | Board, «Сдать» |
|---|---|---|---|
| `on` | as now: what is on the phone goes up, then the check | as now | as now |
| `ask` → `on` | goes on by itself: upload of what is left → check | the hand-in goes, checked | the frame goes |
| `ask` → `off` | upload of what is left; the page is read again and says who will check | the hand-in goes, waits for the teacher at once | goes; the number is not known and more than one is open → the sheet of numbers |
| `ask` → dismissed | nothing starts, attached photos stay attached, «фото не сдано» | the window with the shots stays | the frame stays |
| `off` | uploads what is left on the phone, starts nothing (§5.6) | goes, `DONE` / `checkSkipped`, no «Проверяется…» | the same; the numbers are asked before anything is sent |

### 5.4 Unsent photos, no connection, a closed app

| Case | What happens |
|---|---|
| No internet at the press, mode `ask` | the window does **not** open: the press answers as today («ДЗ не сдано, фото на месте», `useHomeworkCheck`; «Нет связи» of a hand-in). He is asked when it can be sent |
| The connection goes with the window open | `failedActionText(error, st.failed)` over the buttons, the window stays; pressed again — safe, the same press within 60 s writes nothing |
| Only the answer was lost | after a `network` failure the hook reads `consent.getAiConsent`; when it says what he pressed, the window closes as answered and what he began goes on |
| The app is closed with the window open | nothing was answered; next time he is asked at the press. The shots are where they were: attached (homework), in `unsentPhotos` (lesson; homework shots that had no connection) |
| Closed after «Разрешаю», before the check began | the answer is saved, the check is not; the button stands there, **nothing starts by itself** (96 R38, round 5) |
| «Без нейросети» with shots still on the phone | they are not handed in until they have gone up: «фото не сдано», «Загрузить» and the button as today |
| Sign-out | empties `unsentPhotos` as now; an answer is on the server |
| Allowed with 25 photos attached | a check takes at most `maxPhotosPerAssignment`, the oldest first; the button counts what goes («· 10 фото»), the fraction is not drawn while there are more than the limit, the line of the limit is |

### 5.5 A stale mode

The page says `on`, the server knows `off` or `ask`: a lesson and the board accept without a check and answer `checkSkipped` — the toast and the tile say so; a homework answers `409 noConsent` (R11). The page says `ask`, the
server `on`: he is asked once more, which harms nothing. So no page needs a poll for it; a homework page keeps its `refetchInterval` only for `off` with `aiOff === null` (a switch may come back by itself).

### 5.6 A homework without the AI — file P §2.2 with this

`HandInStep` + `"add"`:

| | `on` / `ask` | `off` |
|---|---|---|
| no photo | «Сдать фото» | «Сдать фото» |
| photos on the phone alone | «Сдать на проверку · 2 фото» | the same words → upload only, then spoken «Сдано». CORRECTION (round 9): with the AI off every new shot is such a one, until this press (R9) |
| photos attached | «Сдать на проверку · 2 фото»; CORRECTION: while the page says «сдано, ждёт проверки» — `outline` «Проверить решение» (`student.check.start`, `sparkles`), and when it does not start `student.check.startFailed`, never «ДЗ не сдано» | `outline` «Добавить фото»; CORRECTION (102 · 9.13): mint while only a part is sent |
| reviewed, red or unmarked numbers left | «Сдать на проверку …»; CORRECTION (round 9): «Сдать фото» here too — the photos that lie there are those the teacher has judged | «Сдать фото», mint |

First lines of the photo card with `off` (`bodyStrong` + `small` muted, never hints but the first): `byTeacher` + `<Hint>` `byTeacherHint` (nothing attached) · `byTeacher` + `byTeacherSent` · `byTeacherDone`. Under them why, only when `aiOff` is not
null: `whyOwn` + `TextButton` `turnOn` · `whyParent` · `whyUnderAge`. CORRECTION: `turnOn` → «Разрешаю» starts the check of the photos that lie there and nobody has marked — it is what he has pressed it for (O2); with none there, or from the profile, nothing starts. `previousCheck` has no reader: an old verdict stands on its number as «Прошлая проверка: …».
CORRECTION (round 9). **One line in every state**: handed in — `byTeacher` alone (`byTeacherSent` is spoken; the headline and «Сдано сегодня, 16:42» say it). Why there is no AI is said only while nothing is handed in; over work that is with the teacher it
read as a reproach. `byTeacherDone` stands **with the AI on as well**, and under it what is left, in the words of a check — «Перерешать: 211», «Ещё сдать: 161002» (`reviewLines`), pressed: the number comes into sight and its card is lit for a moment. The hint
`byTeacherDoneHint` is gone: it spoke of mistakes where nothing was red. **His own «no»** has no sentence; the link stands only over photos nobody has looked at and names what it does, «Включить и проверить нейросетью · 2 фото» (`turnOnForms`) — and not while a
shot waits beside photos that were sent: two numbers of photos stood one over the other. Over photos that lay there unsent when the AI was switched off stands «Приложено 26 декабря» (`attachedAt`, `wereLeftUnsent`), not «Сдано».
CORRECTION (102 · 10.8). Once a photo is with the teacher the block is not drawn at all; `byTeacherSent` is spoken with «Сдано сегодня, 16:42».

### 5.7 Profile (`SettingsScreen.tsx`)

A card under the list of links (tablet: the same column): the sentence `set.<state>` with `{date}` = `formatDayMonth`, and one `outline` button when `canChange`: `on` → `st.turnOff` → `Dialog` neutral (`turnOffTitle`; `turnOffEffect` ⏎ `turnOffErased` ⏎ `turnOffSent`; `turnOff` / `turnOffKeep`); else
`st.turnOn` → the window. No caption: the sentence begins with its name. Not read → no card and no error. A demo pupil of each kind: §9.

---

## 6. The teacher

### 6.1 The line — first on «Сводка» (`TeacherStudentScreen`, `card/about-tab.tsx`; ★ `src/screens/teacher/consents/consent-line.tsx`)

| | Phone = tablet (over the columns, full width) |
|---|---|
| The parent has answered | one muted `small` line, no card, no button: «Согласие: Ольга Смирнова, 17 сент. Нейросеть: можно» |
| He has not | a `Card`: the line (`small`, `label`), under it one `outline` button at its own width — CORRECTION (round 9): «Сообщение родителю» (`tc.messageTitle`), which opens the window of §6.4 with the message and its button; `tc.send` / `tc.remind` / `tc.copyLink` / `tc.copyReminder` are the button of that window |

The text is `consentStateText(…, chip: false)`, at most three lines at 390. Pressed: `shareText(parentMessage(…))` → `markConsentLinkSent` → the line changes for every teacher. Not marked → `tc.markFailed` under it. A summary, a newcomer's page and the page of a pupil without facts have
the same first block. Its place is kept while it is read; not read → no line.

### 6.2 The «⋯» of the header — after «Звонок родителям», on every tab

| Row | Enabled | Grey, reason **under** the label |
|---|---|---|
| `tc.turnOff` (`close`); while the school has it off — `tc.turnOn` (`sparkles`) | rows 1–6; 9–12 | 7, 8: `tc.offReasons["parent-asked"]` «Родитель против» |
| `tc.cancel` (`undo`) | a parent's answer is open | else `tc.states.notSent` «Родитель ещё не ответил» |

Until the state is read both are grey without a reason; the opened menu asks again. The three dialogs (`Dialog` neutral, file C §2.7) open after the menu has gone. **Turn off**: `StatusOptionGroup` of one column, neutral, **nothing chosen**, the button off until one is; `eraseNote` + `offNote`. **Turn on**:
`turnOnNotes[reason]`. **Cancel**: `cancelNote` · `cancelRestores[…]` · `eraseNote` only when `cancelErases`. The pupil's name stands first in each. Done → the banner of the card with the new line. `409 consentChanged` → read again, ★ `m.teacher.consents.changed`.

CORRECTION (round 9). «Отменить ответ родителя» stands apart from the other row about the AI, last but the deletion: two alike in the middle of the menu were one miss apart. Over the pupil's **own** «no» the first
row and its question are called «Запретить нейросеть» (`m.teacher.consents.forbid`): it is off already, and what is done is that he cannot turn it on. The question of «Выключить» has «Почему?» over its two reasons, rows with a
circle, and its button is never grey: pressed without a reason it says «Выберите причину».

### 6.3 The counter — «Ученики», «Аккаунты» → pupils

First under the toolbar one `ListCard` with one row (★ `ConsentCounterRow`, `src/components/consent-counter`): `tc.title`, `tc.counter` «Родители ответили: 5 из 9» spoken (CORRECTION, round 9), caption `m.common.consents` «Ответили 5 из 9, всего учеников 15» with `tc.counterScope` spoken (CORRECTION, round 10), the second part when there are more pupils than are counted (`counts.all`, of the accounts `counts.students`), chevron → `teacher.consents`. Counted: the viewer's favourites and the pupils of his lessons of the week,
without any — everybody (`ctx.q.callsFocusIds`). Not drawn when everybody has answered, during a search, with a filter; an empty «★ Избранные» keeps it (CORRECTION). A tablet: the top of the list panel.

### 6.4 ★ «Согласия родителей» — `teacher.consents`, `/teacher|developer/students/consents`

`DetailAppBar`: `tc.title`, subtitle `tc.counter`; `counterScope` is the one muted line right under it, over the search (CORRECTION: over the list it said «это избранные» of whoever a search had found). **A search changes neither**: they count the list that is open without it — «1 из 1» of the one who was found
read as «everybody has answered», and with nobody found the field jumped under the finger. The site counts what was found. Search and «★ Избранные и занятия недели / Все ученики» as in «Звонки» (`useListPage`, portions of 30), no filter, no sort: `sortByParentState` — remind → not sent → waiting → answered, by name; a row stays where it was until the page is left (`useSeenRows`).

CORRECTION (round 9), a school that is a year old. **The order inside a state is by time** (`sortConsentRows`): whose parent has been silent longest comes first, those nobody has written to go by name, and the newest answer stands first of the
answered, right under those who have not — who has answered since yesterday is looked for first. A date of today or yesterday is «сегодня» / «вчера» in every sentence of the staff; the pupil's own keeps its date. «Без нейросети» is a filter
of the page (`ConsentListQuery.ai = "off"`, its figure `counts.aiOff`), the list of those whose work the teacher checks himself. The line `counterScope` is gone from the page — the button over the list says whose it is, with the same figure — and is spoken with the counter. A developer begins with «Все ученики».

| Row | |
|---|---|
| left | avatar |
| title | the name; ★ `titleRight`: `Chip` `muted` `tc.chips.ai` / `noAi`. A namesake's login stands before the caption |
| caption | `consentStateText(…, chip: true)`, ≤ 3 lines; `label` when it waits for the teacher (remind, not sent), else muted |
| press | phone: `BottomSheet`; tablet: the panel beside the list — ★ `ConsentPanel` |

`ConsentPanel`: the name as its title · the whole line · the part `tc.messageTitle` and the message in a soft panel, whole, selectable · pinned: the button of §6.1 — `primary` for remind and not sent, else `outline`; it is there after an answer too — and the row `students.detail.tabAboutShort` › the card, where the rare actions are. Empty school: `tc.empty`.

### 6.5 Picks without a consent

Five places (file S §2.4): `AiByNoteOnly` over the field (R20), the speed is gone, an empty wish names itself (R21) — but a draft from a lesson (`sourceLessonId`) and «добавить ещё» need none. The placeholder never promises «Пусто — темы выберет ИИ». Several pupils: `byNoteOnlyFor` with the names it is true for. Mock rules: file S §3.4.

### 6.6 The window of a new pupil (`credentials-sheet.tsx`; A)

`CreatedCredentials` + `parent?: { studentId; link }`, memory only. With it:

| | |
|---|---|
| Body, block 1 | as now — title, «пароль больше не показать», the three lines; right under them in one row «Скопировать» `primary` · «Поделиться» `outline` |
| Body, block 2 | the part `tc.messageTitle` · the message, whole, selectable · «Поделиться» as a `TextButton` · `tc.underAgeNote`, muted, not a hint |
| Pinned foot, two rows | `tc.copyMessage` «Скопировать для родителя» `outline` · «Готово» `outline` |

CORRECTION (round 9): the first button is «Скопировать вход», the bare «Скопировать» was taken for the one of the letter; and under `tc.underAgeNote` stands the button that does what the note says: the AI is turned off for a pupil
under fourteen right here, before he has signed in.

Both copies are in sight on 375 × 667 without scrolling. They never merge: the password is the pupil's, the message the parent's. Copying and sharing the message mark the link as sent. A teacher's account and a new password: the sheet as it is.

### 6.7 Calls

`consentPending` → `tc.callsNote` «согласия ещё нет» is the **last** part of the row's caption, muted, `subtitleLines={2}` so nothing is cut; alone when there is no other caption. Not a chip, not in the history, not in the form.

---

## 7. API

### 7.1 Members and signatures — 13 members, **145** methods

`API_METHOD_COUNT = 145`, sum «13 + 10 + 11 + 24 + 4 + 31 + 3 + 3 + 19 + 7 + 9 + 4 + 7 = 145».

```ts
// ── 1. shell (13) ──
/** ★ `GET /legal` · no session · the four documents as they are today, the operator. Errors: — */
getLegalDocuments(): Promise<LegalDocumentsResponse>;
/** ★ `POST /legal/terms` · T D · a repeat is a success. Errors: `500 saveFailed` (`legal.gate.failed`). */
acceptTerms(): Promise<LegalStatus>;

// ── 13. consent (7) ★ — memory only ──
/** `GET /student/ai-consent` · S. Errors: — */
getAiConsent(): Promise<StudentAiConsent>;
/**
 * `POST /student/ai-consent` · S · `version` = the `CONSENT_VERSION` of the words he was shown; it is recorded. `allow: false` is never refused; his open «no» again writes nothing.
 * Errors: `400 invalidData` · `409 aiConsentBlocked` · `429 rateLimited` (`allow: true` only, `apiStudent.aiConsent.tooOften`) · `500 saveFailed`.
 */
setAiConsent(input: { allow: boolean; version: string }): Promise<StudentAiConsent>;
/** `GET /teacher/consents?scope=&q=&show=` · T D · sorted by the parent's state. Errors: — */
listStudentConsents(query?: ConsentListQuery): Promise<StudentConsentsPage>;
/** `GET /teacher/students/{id}/consent` · T D · makes the personal link when there is none. Errors: `404 studentNotFound`. */
getStudentConsent(studentId: string): Promise<StudentConsentView>;
/** `POST …/consent/link-sent` body `{ kind }` · T D. Errors: `404 studentNotFound` · `500 saveFailed` (`consent.teacher.markFailed`). */
markConsentLinkSent(studentId: string, kind: "link" | "reminder"): Promise<StudentConsentView>;
/** `POST …/consent/ai-off` body `{ reason }` · T D. Errors: `404 studentNotFound` · `500 saveFailed` (`consent.teacher.failed`). */
turnStudentAiOff(studentId: string, reason: SchoolOffReason): Promise<StudentConsentView>;
/** `DELETE …/consent/answers/{answerId}` · T D · the parent's answer or the school's «no». Errors: `404 studentNotFound` · `409 consentChanged` · `500 saveFailed`. */
cancelConsentAnswer(studentId: string, answerId: string): Promise<StudentConsentView>;
```

Keys: `["consent","getAiConsent"]`, `["consent","listStudentConsents",query]`, `["consent","getStudentConsent",id]`, `["shell","getLegalDocuments"]` (may be kept on the disk).

### 7.2 Existing methods

| Method | ✎ |
|---|---|
| `studentWork.startHomeworkCheck` | order `queueFull` → hourly limit → `checkDisabled` → **`409 noConsent`** → the rest |
| `studentWork.submitLessonItem`, `board.submitRegion` | no `checkDisabled`; without the AI accepted: `DONE`, `checkSkipped`, no slot, no `queueFull`. Board: `boardNothingToSubmit` → without the AI and > 1 open number `needsChoice` → picture → number |
| `studentWork.uploadHomeworkPhotos` | `400 photoLimit`, `params.max` = `homeworkPhotoLimit(settings, aiChecks)` |
| `teacherStudents.requestStudentPortrait` | `503` first; without a consent: `force` → `409 noConsent`, else `{ pending: false }` |
| every method of T and D, files and PDFs, but those of §8.1 | ★ `403 legalRequired` |

### 7.3 Types

`types/consent.ts` (`ConsentGivenBy`, `SchoolOffReason`, `ParentState`, `StudentAiConsent`, `ConsentAnswerView`, `StudentConsentRow`, `StudentConsentView`, `StudentConsentsPage`, `ConsentActions`, `ConsentListQuery = { scope?; q?; show? }`), `types/legal.ts` (`LegalStatus`, `LegalDocumentsResponse`): file C §3.2 as it stands. `AiMode`, `AiOff` in `primitives.ts`. Entities `ConsentAnswer`, `ConsentLink`, `LegalAcceptance` = the three Prisma models.

| DTO | ✎ |
|---|---|
| `LoginResponse`, `MeResponse` | + `legal: LegalStatus` |
| `GetHomeworksResponse`, `HomeworkDeadlinesResponse`, `StudentNumberDetailResponse` | + `aiMode` (homework) |
| `HomeworkSummaryDto` | + `handedIn`, `photosReviewed`, ★ `sentWithoutAi` [MOBILE] (§3.2) · `HomeworkDeadlineSummary` + `handedIn` |
| `GetHomeworkResponse` | − `aiCheckAvailable`, + `aiMode`, `aiOff` |
| `GetLessonResponse` | − `lessonCheckAvailable`, + `aiMode` (lesson) · `BoardView` + `aiMode` (`off` for staff) |
| `ScheduleLessonDto` | + `callSeatsShort` |
| `TeacherHomeworkAssignment` | + `handedIn` · `TeacherStudentHomeworks`, `StudentOverviewResponse` + `aiConsent` (✎ `aiAvailable` of the overview: R38) |
| `LessonNewFormModel`, `HomeworkPlanNewModel.members[]`, `LessonBoardParticipant`, `HomeworkPlanParticipant` | + `aiByNoteOnly` («Изменить с ИИ» of an issued homework reads `!aiConsent`) |
| `TeacherStudentsPage`, `AccountListPage` | + `consents: { answered: number; total: number } \| null` (null: the tab of teachers) |
| `CreatedStudent`, `CreatedAccount` | + `parentLink: string \| null` |
| `ParentCallStudentOverview` | + `consentPending` · `LessonTargetChooser`, `AccountTeacherRow` + `callsEnabled` |

### 7.4 Codes, limits, notifications

| | |
|---|---|
| Global codes | ★ `legalRequired` 403: not a role error (`isRoleError` stays), never signs out, and no refusal of a typed note: the pending-writes queue holds it and sends it once the rules are accepted (`isPendingWriteHeld`, CORRECTION); ★ `isLegalRequired`, `onLegalRequired` in `guard-api-client.ts` and the file service. Forced errors of `/demo` + `legalRequired` |
| Endpoint codes | ★ `noConsent` 409 · `aiConsentBlocked` 409 · `consentChanged` 409. `CHECK_ERROR_CODES` + `noConsent` |
| Limits | ★ `RATE_LIMITS["consent:answer-daily"]` 30 / 86 400 s, sliding, per user, `consent.setAiConsent`; ★ `MAX_HOMEWORK_PHOTOS = 30`. Constants of the ported module: remind 3 days, erase 6 days, writing 10 min, same press 60 s, proof 3 years |
| `NOTIFICATION_TYPES` | ★ `"homework-reviewed"`, params `{ title: string \| null; order: number; topics: string; solved: number; mistakes: number; unsolved: number }`; one row a homework, id `homework-reviewed:<assignmentId>`, opens `student.homework`; rules: file S §3.5 (= file P §3.5), called right after `ctx.notify.teacherMarked`. No reminder and no push of its own: it is a result, like `homework-checked` |
| Journal | no new rows: the consent record is its own journal. One exception, R25 |

### 7.5 Domain and copied modules (SHARED)

`src/lib/legal/**` is copied **verbatim by the sync script** with the dictionaries (`documents/*`, `operator`, `text`, `types`, `index`), out of lint; `facts.ts` is a hand port at the same path. ★ `src/domain/{consent,consent-text,legal-acceptance,homework-wait,homework-photo-limit,availability-errors}.ts`; ✎ the ports of file P §3.6 and file S §3.3,
each once. `personal-text`, `planner-student` are the server's; the mock copies their visible effect (file S §3.4).

---

## 8. Documents and the rules of the platform

### 8.1 ★ `auth.terms` — `/consent`, T · D

| | |
|---|---|
| When | `me.legal.gate === "accept"`: the screen stands **instead of** the role's tree — no dock, no bell, no profile, no search, no board, no call. After a sign-in, at a cold start, and in the middle of work on any `403 legalRequired` (what `kept-forms` holds is there afterwards). A pupil never sees it |
| What | file C §2.2: `Logo` · `gate.title` · one card (lead, four points, note with the link) · the check row, **off at the start**, its link does not tick it · «Продолжить», off until ticked (CORRECTION, round 9: never grey — pressed without the tick it sends nothing, says the site's `gate.missing` in a place kept for it, and the box has a ring and the focus) · «Выйти» · RU / EN · `LegalLinks short` (©, «Документы», the phrase word for word; CORRECTION, round 9: the text above has its own links to the other two). Tablet: the same column of 520, as the sign-in: an exception of «never half empty» |
| Open before it | `getMeta`, `login`, `logout`, `getMe`, `getLegalDocuments`, `acceptTerms`, `suggestNumbers`, `subscribeRealtime`. A new method has to be put on one side in `tests/mock-legal-gate.test.ts` |
| After it | the tree is mounted, `SignInLanding` runs — also for a restored session —: a call he had come for by a link, else the weak password. The keeper of a call link (`use-pending-link`) keeps it while the gate is up, as while signed out |
| Unknown | an older cache or no connection: let in; the first `403` shows the screen. `session-cache` keeps `legal` beside the user |

### 8.2 The documents

| Who | Finds them |
|---|---|
| nobody signed in | the sign-in, last in the column: ★ `LegalLinks` — «© 2026 ООО «Инновации в образовании»», the policy, the rules, all documents, and the phrase `RECOMMENDATION_NOTICE`, **in Russian in both languages**. They open over the form, what was typed stays |
| a pupil | profile → row «Документы» (`file`); the full consent also from the window |
| teacher, developer | profile → the same row, where the rules say `termsAcceptedAt`; and from `auth.terms` |

`legal.index`, `legal.document`: file C §2.3. A requisite that is `null` has no row and no mark. Text ≤ 720 wide, selectable, `accessibilityLanguage="ru"`, no `<Hint>`, no cut. CORRECTION (round 9, nine people): **the header of a document stands** and the text scrolls under it, so «‹ Назад» is always in sight, and a button beside the title opens
«Разделы», the document's own sections; in the window over the consent «‹ Назад» is in the fixed head, and every document keeps its place while another lies over it. A label stands beside its text only where the document itself is ≥ 560 wide. Lines break as on paper (`legalTypography`: «г. Москва»,
«152-ФЗ», the phone), only while drawn. In the list one date of all four is said once, under it; the row of the rules says «приняты 28 декабря», the whole sentence is spoken; «ШБЗ Школа» is the subtitle of «Документы». Without a connection and never read — `LoadFailure`; the consent alone opens from the bundle (R8).

### 8.3 Routes

| `ScreenId` ★ | Pattern | Placement | Roles |
|---|---|---|---|
| `auth.terms` | `/consent` | `auth` | T D |
| `legal.index` | `/legal` | `overlay` | S T D and signed out |
| `legal.document` | `/legal/[slug]` (`parent-consent` → `consent`, `parent-terms` → `terms`; unknown → `NotFoundScreen`) | `overlay` | the same |
| `teacher.consents` | `/teacher/students/consents`, `/developer/students/consents` (a file beside `[studentId]/`) | `stack` | T D |

`ScreenParams`: `"legal.document": { slug: LegalDocumentSlug }`, the others `undefined`. `NavTarget` + `{ screen: "legal.document"; slug }`: a link inside a document text `/legal/…` goes through it, `mailto:`, `tel:`, `https:` through `Linking.openURL`. `OVERLAY_SEGMENTS` + `"legal"`; `SIGNED_OUT_ROUTES` + `"legal/index"`, `"legal/[slug]"`; `"consent"` is a bottom route like `login` (`normalizeRootStack`, its `others`);
`sessionBottomRoute(role, gate)` → `"consent"` while the gate is up; `index.tsx` redirects by it. Guards: the role trees, `settings`, `notifications`, `number-search`, `file-viewer`, `board/*`, `call/*` only with `gate === "ok"`; `legal/*` outside every `Stack.Protected`. The dock needs no change: `consent` and `legal` are not in `DOCK_SEGMENTS`. The app must
never claim `/s/*` as its link: a parent's page is the web's. Shared 12, pupil 8, staff 24.

---

## 9. Fixtures, revision 11 (SHARED, one author)

`fixtures/consents.ts`; every row carries the current `CONSENT_VERSION` (`TERMS_VERSION`), whatever its day; at the seed `eraseIfDue` runs for everybody. A permission is older than the first check of its pupil, but Кирилл's (he was checked before consents existed). The journal's check of Кирилл (−9 d) goes to somebody else.

| Pupil | Answers and link | Row · what one sees |
|---|---|---|
| Илья | parent no −70 d → **yes** −60 d «Ольга Смирнова» | 4 · AI on, everything as before; a cancel would bring the «no» back and erase |
| Мария | own **yes** −40 d; link −5 d by Анна | 2 · «Напомнить» |
| Артём | own **yes** −34 d; parent **yes** −6 d «Дмитрий Кузнецов», pupil's device | 5 |
| Полина | parent **yes** −50 d «Елена Морозова» | 4 |
| Кирилл | nothing; link −1 d by Игорь | **1, asked for**: the window in his overdue homeworks, on the lesson that runs and on its board |
| Даша | own **yes** −4 d; link −1 d by Анна | 2 · waiting |
| Тимур | nothing | 1 · not sent; brand new, every empty page |
| Софья | parent yes −39 d → **no** at minute 12 of the running lesson «Анна Орлова» | **7, off by the parent**: a live lesson without the AI — its two unchecked hand-ins are of minutes 14 and 25 already |
| Саша | own yes −50 d → **no** −1 h; parent **yes** −18 d «Марина Ким» | **6, off by himself**: `whyOwn`, traces still there |
| Лев | school **under-age** −3 d by Игорь | **10, off by the school** · the walking pupil without the AI, below |
| Захар | own yes −60 d; school **parent-asked** −25 d by Анна | 9 |
| Егор | parent yes −35 d → **withdrawn** −10 d «Ирина Лебедева» | 8 |
| Никита | own **no** −8 d; link −4 d by Анна, reminded −1 d | 3 · his homework not begun: `whyOwn` with nothing attached |
| Вера | nothing; link −2 d by «Саша Ли», a teacher who has left | 1 · `sentUnknown` |
| Егор 2 | own **yes** −9 d; parent yes −5 d, **cancelled** by Анна −4 d | 2 · history, a new link |

Анна counts 9 pupils, 5 parents answered; Игорь the same figures; Ольга everybody, 6 of 15 (measured by the focus of revision 10; the author writes what he gets into `coverage.ts`).

| ★ Homework | Rows | Shows |
|---|---|---|
| `hw_orphan_sent` (Лев, by Игорь) | deadline +3 d 20:00, **25 photos** −1 d | sent without the AI, deadline ahead: «сдано, ждёт проверки · до …», the counter «25 из 30» |
| `hw_orphan_late` | deadline −1 d 20:00, one photo this morning at 08:30 (before he came to the lesson: his last activity stays) | R4; Игорь: overdue |
| `hw_orphan_checked` | deadline +2 d, photos −2 d 18:00, Игорь's marks −1 d 19:00 (one green, one red, `photosSeenAt`), its unread `homework-reviewed` | reviewed, red left; the bell |
| `hw_orphan_1` = | nothing attached | the fourth state |
| `hw_artem_sent` (Артём, by Анна) | deadline −1 d 20:00, two photos −1 d 17:30, no check | AI **on**, sent in time, deadline over: not red with the pupil, «на проверку · N номеров» in Анна's «Требует внимания» |

`people.ts`: ★ `USER.svetlana` `teacher4@example.com` «Светлана Громова», created today, no acceptance; the other staff accepted on the day they were created. `les_open_avail` or another coming open lesson of Анна: capacity 30 → `callSeatsShort`. `PARENT_NAMES` for those who have not answered yet (§4.4).
`personas.ts`: notes of Кирилл, Софья, Саша, Лев («the pupil without the AI: his homeworks in every state»), Светлана. `coverage.ts`: a row for each row of §4.1 (11, 12 — `control`), each homework above, the gate, `photos.25of30`, `notification.homeworkReviewed`, `lesson.withoutAi`. Then recount what tests pin: users 19 → 20, teachers, Игорь's overview, the risk list
(Лев: one overdue), Лев's homeworks.

---

## 10. Texts

`npm run sync:i18n -- /home/user/web_shetya` (★ the script also copies `lib/legal`) — then 36–37 type errors and 22 failing tests (measured twice), all from removed or changed texts. Every one has its way out; the two files agree but where this table decides:

| Removed key | Instead |
|---|---|
| `students.list.loginLabel` | `students.credentials.login` |
| `students.list.viewProgress` | nothing: the row is a button with a name |
| `students.list.notices.studentDelete{,Missing}` | `students.accounts.notices.*` |
| `students.detail.deleteStudent` | ★ `m.teacher.students.deleteStudent` «Удалить ученика» / “Delete student” |
| `students.scope.{tabsAria, tabWithCount}` | `students.toolbar.panelTitle` · `m.common.statuses.groupCount` (it exists; no new string) |
| `students.directory.search*` | `students.toolbar.searchPlaceholder` |
| `planner.common.removeNumber` · `lessonForms` · `nothingFound` | `planner.homeworkPlans.board.removeNumber` · `planner.statistics.hours.lessonsForms` · ★ `m.common.nothingFound` «Ничего не нашлось» / “Nothing found” |
| `schedule.calendar.dayAria` · `whiteboard.conditions.put` · `call.leader` · `nav.*.settings` | the date itself · `whiteboard.conditions.title` · `schedule.form.teacherLabel` · `settings.title` |
| `topics.importPanel.{done, doneSkipped, overwriteLabel, overwriteWarning, apply}` | ★ `m.content.importPanel.*`, old words verbatim, ru and en |
| `apiStudent.lessonSubmissions.disabled` | nothing: the refusal is gone |
| `common.noDate`, `fileSize`, `students.accounts.notices.rateLimited`, statistics `risk.created*`, monitor `incidents.at` | file C §4.3, file S §2.11, §4.2 |

★ `m.*`, ru and en: `common.actions.writeWish` · `common.nothingFound` · `content.importPanel.*` · `teacher.students.deleteStudent` · `teacher.consents.{changed, open}` (file C §4.2) · `studentWork.homework.oldMarksTeacher` (file P §4.4; `byTeacherDoneHint` of that file is gone since round 9, §5.6).
✗ `m.*`: `studentWork.list.withTeacher` · `studentWork.lesson.skippedToday` · `teacher.home.notSolvedForms` · `teacher.cancelHomework.keep` · `planner.lessonBoard.checkSkipped` · `calls.list.rule` · `calls.form.attemptHint` · `content.number.latexHint`. English of `m.*` follows the site's (file P §2.10, file S §4.4): «problem», «Sign out», «Join», straight apostrophes.

**Legal texts** come only from `dict.consent.*`, `dict.legal.*` and `@/lib/legal`: no `m.*` string repeats, shortens or explains one. The text diet (design §1a) does not apply to them.

---

## 11. Who does what

An area that needs a shared file writes it in its report. Gate of every package on its own files while the others work: the commands of `99` §10, with own ports and labels; `tests/visual` never with `--update`. Nobody touches `src/ui/glass/**`, `src/navigation/dock*`, `src/ui/launch-art.tsx`, `src/providers/launch-*`,
`src/screens/shell/LaunchScreen.tsx`, `tests/visual/accepted`, `tests/people/**`, `CLAUDE.md`. No new dependencies, no commits.

**SHARED** (first; one agent, or S1–S5 and S6–S9 one after the other): `src/{api,domain,lib,navigation,providers,services,theme,ui,components}/**`, `src/app/**`, `src/mock/**` except the members and rules given to an area below, `scripts/sync-site-i18n.mjs`, `docs/foundation.md`.

| Step | |
|---|---|
| S1 | script + resync, §10 table in the smallest compile fixes; `eslint.config.js` ignores `src/lib/legal/**` |
| S2 | §7.1–7.4 types, client, codes, limits, `contract-drift`; buster, disk, realtime keys (R31, R32) |
| S3 | domain ports with the site's tests: `consent`, `consent-text`, `legal-acceptance`, file P §3.6, file S §3.3; ★ `homework-wait`; `homeworkRowState` / `useHomeworkRowWords` in their new shape (`waits: "alone" \| "beside" \| null`, `useWaitingHomeworks(homeworks, aiMode)`), because B and D both read them |
| S4 | mock: `ctx.ai`, `ctx.consent`, `ctx.legal`, `rules/consent.ts`, `rules/notifications.ts` (`homeworkReviewed`), `rules/student-delete.ts`, `q.isHandedIn`, member `consent`, `shell.{getLegalDocuments, acceptTerms}`, `legal` of login and `/me`, `parentLink`, the parent's script, `controls`, `createTestMock({ consents })` |
| S5 | fixtures 11, personas, coverage, the recount |
| S6 | §8.3 registry, routes, guards, session, `session-cache`, pending link, `SignInLanding`, `onLegalRequired`; thin route files that render `SyncPlaceholderScreen` where the area has no screen yet |
| S7 | components: `ai-consent`, `ai-by-note-only`, `legal` (`LegalDocumentView`, `LegalDocumentSheet`, `LegalLinks`), `consent-counter`; service `share` (`shareText`, out of `credentials-sheet`); `PhotoSourceSheet.note`; `month-calendar` (`calSentMark`, `dayAria`) |
| S8 | kit: `ListRow.titleRight`, `Button.labelLines`; `/dev-ui?open=ai-consent` draws the window with a dead answer: the visual check opens addresses only |
| S9 | `foundation.md`, section «Sync of 27.12.2026 (100)» |

| Package | Files | Work |
|---|---|---|
| **A** shell · legal · accounts · new pupil | `src/screens/{shell,legal}/**`, `DeveloperAccountsScreen.tsx`, `src/screens/developer/accounts/**`, `src/screens/teacher/students/{create-student-sheet,credentials-*,account-form,password-*,use-held-credentials}*`; `members/{shell,developer-accounts}.ts`; `i18n/mobile/{shell,accounts}.ts` | §5.7, §6.3 (accounts), §6.6, §8.1, §8.2, sign-in, the bell row, Demo data §4.4 |
| **B** pupil's work · board · call | `src/screens/student/work/**`, `Student{Homeworks,Homework,Lesson}Screen.tsx`, `src/screens/{board,lesson-call}/**`; `members/{student-homework-lesson,board,lesson-calls}.ts`, `rules/{board*,lesson-submission,lesson-call*}.ts`; `i18n/mobile/{student-work,board,lesson-call}.ts` | §3 in «дз» and the homework, §5.3–5.6, file P §2.1, §2.2, §2.5–2.7, §3.4 |
| **C** teacher · calls · planner | `src/screens/{teacher,calls,planner}/**` but A's files; `members/{teacher-students,calls,planner}.ts`; `i18n/mobile/{teacher,calls,planner}.ts` | §6.1, §6.2, §6.3 (pupils), §6.4, §6.5, §6.7; file S §2.1–2.6, §2.8, §3.4; `callsEnabled` of the open lesson |
| **D** pupil's study · developer · content · stats | `src/screens/student/study/**`, the other `Student*Screen.tsx`, `src/screens/{developer,content,stats}/**` but accounts; `members/{student-study,developer,content,stats}.ts`, `rules/{statistics,server-monitor}.ts`; `i18n/mobile/{student,developer,content,stats}.ts` | §3 on «Обзор», in «Расписание», at a number; file P §2.3, §2.4, §2.8, §2.10; file S §2.9, §2.11; R22 in the statistics, R25 |

**FINISH**: SYNC-TODOs, `m` strings nobody reads, `rg` checks of §13, the whole `npm run test` and `test:native`, `npm run test:visual`, look, then `-- --update` once (96 R44).

`tests/visual/screens.mjs`, one line each by the area that owns the screen: `legal`, `legal-privacy`, `consent-window` (`/dev-ui?open=ai-consent`) · `terms-gate` (new account `teacher4`) · new account `lev@example.com`: `no-ai-homeworks`, `no-ai-homework`, `-sent`, `-late`, `-checked`, `no-ai-schedule`, `no-ai-settings` · `parent-no-homework`
(`hw_sofia_1`), `own-no-homework` (`hw_sasha_open`), `ask-homework` (`hw_kirill_overdue1`) · `teacher-consents`, `teacher-student-ask` (`usr_kirill`), `teacher-student-no-ai` (`usr_orphan`), `teacher-review-no-ai`, `lesson-new-by-note` (`?studentId=usr_kirill`), `draft-new-by-note` · `dev-consents`.

---

## 12. Tests

| File | What |
|---|---|
| ★ `consent`, `legal`, `legal-documents` | the site's, without its parent's page; **the fingerprint of the window `50556666eb420bad`**, the copied documents equal the site's, no «[указать» |
| ★ `domain-homework-wait` | every row of §3.2; no «просрочено» beside `none` |
| ★ `mock-consent` | the twelve rows; blocked; under-age; the same press; cancel and what comes back; link sent, reminder; the queued check and hand-in; erasure at once, after a week, of a late answer; a deleted pupil; `version` as it was sent, an old one stays `ask` (R7); the scripted parent, silent, cancelled link |
| ★ `mock-legal-gate` | every method of `ApiClient` by Светлана: `403 legalRequired` or in the list of §8.1, held by hand |
| ★ `mock-homework-reviewed`, `mock-teacher-handed-in`, `mock-planner-no-consent`, `mock-lesson-hand-in-without-ai` | file S §6, file P §6; one figure on the overview, in the tab, on the card, in «Об ученике» and in the statistics |
| ✎ `contract-drift`, `nav-targets`, `shell-routes`, `navigation-root-stack`, `nav-overlays`, `mock-fixtures`, `section-captions` (`credentials-sheet`, `consent-panel`), `windows-beside-screen`, `shell-query-client` (nothing of `consent`, no `/s/` on the disk) | 13 / 145 / 44, the new routes, the gate |
| ★ native `ai-consent` | the window in the homework, over the open sheet of a lesson, over the board; two equal heights; double tap; dismissed; offline at the press; a lost answer that was saved; killed and started again; the end: check / wait |
| ★ native `terms-gate`, `consent-line`, `consents-page`, `credentials-parent` | §8.1, §6 |
| changed by the word or a new dictionary only | the 22 of file S §6; of `people-round*` those that look for «у учителя» as the state of a homework. Nothing else in them changes |

---

## 13. Checklist

- [ ] Кирилл: homework, lesson, «Отправить ещё раз», board — asked before anything goes to the AI; after either answer what he began goes on without a second press; ✕, the tap beside, drag, back, a turn of the iPad lose nothing
- [ ] the two buttons: same look and size, whole words, in sight on 320 × 568, 360 × 640 and with OS font × 2, ru and en, light and dark; the full text opens over the window and closes back to it, offline too
- [ ] in a call: the sheet over the floating window, the call goes on, the window is back
- [ ] offline at the press → no window; lost in the window → the words, and the saved answer is found
- [ ] «сдано, ждёт проверки» reads the same in «дз», «Обзор», the day, «Ближайшее», the page, spoken in the calendar; Артём's homework is red nowhere, with him or with Анна; Лев's late one has the word and the red deadline
- [ ] «на проверку · N номеров» is one N on the overview, in the tab and on the card; «просрочено» counts it nowhere, statistics and «Об ученике» included
- [ ] profile: six sentences by fixtures, the button absent in rows 7–12
- [ ] a teacher turns it off at Полина: her check ends without a red word, the summary and «похоже на списанное» are gone, marks and comments are not; under-age and on again → she is asked anew
- [ ] cancel at Софья: «можно» comes back, said beforehand; the old link is dead
- [ ] the line stands on «Сводка» alone, once; both menu rows on every tab, grey with a reason where they cannot be used
- [ ] share sheet dismissed → the line has not changed; sent → it has, for Игорь too; 45 s later the parent has answered on the open card
- [ ] «Согласия родителей»: Мария first, no jump after a press, the whole message, phone, both tablet positions; the counter's figure is the page's
- [ ] new pupil: both copies in sight on 375 × 667; the link is in no log, no journal row, no key of AsyncStorage
- [ ] by-note-only: five places, hints off; no summary or comment speaks of the pupil; a draft from a lesson starts with an empty wish
- [ ] Светлана: the rules, not a flash of the overview; documents and back with the tick; «Продолжить» → overview; next start without it; Анна, Игорь, Ольга, the developer see nothing new
- [ ] forced `legalRequired` in the middle of a form → the rules, no sign-out, the form is there afterwards
- [ ] `/legal`, `/legal/privacy` signed out, by a link, from the sign-in; the phrase on recommendations is Russian in English
- [ ] the teacher marks → one bell row, a second mark renews it, the same mark does not, none left → gone; it opens the homework
- [ ] nothing new is a `<Hint>` but `byTeacherHint`, `canSignUpHint`, `expandHint`, `aiMarksHint`
- [ ] `rg "aiCheckAvailable|lessonCheckAvailable|skippedToday|list\.withTeacher"` finds nothing in `src`

---

## 14. Corrections written into the three files

| File | Note |
|---|---|
| `100-sync-consent.md` | R9: photos of a homework are up before the question (§0.3, §2.4) · R8: the full text from the bundle · R11: `409 noConsent` is said once, neutral · R14: both menu rows always (§2.7, Q4) · R17: `counterScope` visible (§2.8) · R18: the chip in the line of the name (§2.9) · R33: homework fixtures, Лев (§3.6) · §10: replacements (§4.3) |
| `100-sync-student.md` | R9: nothing waits on the phone for the press (§2.2, Q8) · R11: the notice is neutral, without «ДЗ не сдано» (§2.2) · R2: `homeworkWait` is in the domain, SHARED · R31: event and keys, the board is not read again (§3.5) · R33: fixtures (§3.7) · R36: `nav.*.settings` · §5.3: the window on the board before the sheet of numbers |
| `100-sync-staff.md` | R13, R15: «Сводка» alone, share before copy (§2.3) · R20: the line over the field (§2.4) · R16: the message whole, two pinned rows (§2.7) · R25: a foreign model is saved (§2.11) · R38: no card without a summary (§2.3) · R17, R23, R24: `consents`, `parentLink`, no `consent` in `getStudentCard` (§3.1) · R30: `callsEnabled` (Q7) · R33: fixtures (§3.7) · `m.planner.targets.withCount` is not needed (§2.7, §4.3) |

---

## 15. Not ported, and what the app has instead

| Site | App |
|---|---|
| `/s/[token]`, its form, preview card, limits by address, «отвечает другой человек» | nothing: a parent has no app, he opens a web page. The app sends the link and shows the answer; the mock plays the answer (§4.4) |
| the cookie `studentDevice` | an input flag of the mock; the app cannot see it (§16, 2) |
| `LegalFooter` under every page, «подвал всегда у нижнего края» | sign-in, `auth.terms`, «Документы» |
| `/open-source-licenses.txt` | nothing yet: the app has other packages, its own list is a task of the first release |
| `beforeSend`, `store: false`, `studentRequestJson`, `personal-text`, `clear-ai-without-consent`, `reportLegalReadiness`, `prune*`, migrations, middleware, nginx, Telegram, backups, snapshots | the server's. The mock copies what is seen |
| Names on printed sheets | the server's; the mock's papers are samples |
| Page-snapshot texts `consent.{form,page,done,withdraw,unknown,errors}` | come with the resync; read: `form.{fullText, operatorWithInn}` |
| Hotkeys, Esc of «Условие», focus trap, `::selection`, the old palette | – |

**Same trouble in the app** as in the clean-up commits (files C, P, S §8), to be fixed by its owner: board — a failure counted without a timer set, an old retry timer after a success, a view sent with the page before (`66ab6fd8`, `465cffcd`; B) · an emoji cut in half in a file name and in stored texts (`2828030e`, `0272bb36`; SHARED) · drafts and lesson titles of a deleted
pupil (`0e986c2e`; SHARED) · the refusal of a hand-in without the AI (`3b03a57d`; B) · a homework sent in time that is overdue (`dd82dc01`, `e378d117`; all) · «лимит ИИ» named where it was not the cause (`0cc490ba`; C). Has it not: the three races of `863a49fd` (checked in each place), the second filter (`6c46b557`: state, not an address), the four of `be2a4beb`, the toast of
`e7de0658`, the page of a call without devices (`b018f951`), the repeated parameter (`b5d1b19a`; a test with an array is added in `shell-routes`).

---

## 16. Owner questions (nothing waits for them; the default is taken)

1. **The policy and the consent speak of `shbz-edu.ru` and its cookies, not of the app** — the sign-in kept on the phone, photos kept until they are sent, notifications. Before the stores they need a line and a new date. *Default: the site's text, word for word.*
2. A pupil who uses only the app opens the parent's link in the browser of his own phone: the site does not know that browser as his, and his press counts as the parent's — it could lift a real «no». *Default: as the site is; for the server's author.*
3. The phrase on recommendation technologies stands on every page of the site. *Default: the sign-in, the rules screen, «Документы».*
4. The import of problems into an existing topic is gone from the site's panel. *Default: the app keeps it — it has no other way to fill a topic from a file.*

What he will meet on his phone, in case he wants it otherwise: the line about consent is on «Сводка» only (R13) · «с нейросетью» is grey, not green (R19) · a photo sent late without the AI waits for the teacher and is no debt (R4, round 9) · «Сдано» is counted out of «просрочено» in two places where the site still counts it in (R22).

---

## 17. For `CLAUDE.md`, the server and the site

**`CLAUDE.md`** (the orchestrator): precedence `100-sync-contract` first, item 0 = this file («the sync to the site of 27.12.2026, `f8b186bc..353c6d2b`: consent to the AI, work without it, the teacher's side of the consent, legal documents»); 12 → 13 members, 136 → 145 methods, 40 → 44 screens; `FIXTURES_REVISION` 11 · mock: `ctx.ai` is the only «may the AI» of a pupil, `ctx.consent` the only writer of
answers, `ctx.q.isHandedIn` the only «сдано» · a new place that gives a solution to the AI opens `useAiConsent` · legal texts are never shortened, hinted or repeated in `m.*` · the parent's link is never logged, never on the disk · `legalRequired` never signs out · generated: + `src/lib/legal/**`.

**The server**: `POST /student/ai-consent` takes `version` and answers `StudentAiConsent` (R7); the six other methods of `consent`, `GET /legal`, `POST /legal/terms`, `legal` in the sign-in and `/me` do not exist as requests yet; the fields of R29 have to be sent; `sentWithoutAi` of a homework (§3.2) — without it the app does what the site does; question 2. ★ Of round 9, each [MOBILE] and read as optional: `StudentAttentionItem.lessonReview {lessonId, count} | null` (solutions of a lesson wait, also beside a homework; `reviewLessonId` keeps its rule) ·
`namesakeLogin: string | null` of `StudentAttentionItem`, `StudentPulseRow` and the student of `GET /teacher/students/{id}`, `isNamesake` of the rows of «Ученики», «Аккаунты» and «Звонки»: another pupil of the **school** has the same name (`personNameKey`), not only of the portion · `StudentPulseRow.nextLessonAt` also when the last
activity is more than 7 days ago · `StudentConsentRow.answeredBefore`: an earlier answer of the parent is over · `GET /teacher/consents?ai=off`, `counts.aiOff` of the scope without the search, and the order of `sortConsentRows`.

**The site**: `buildStudentOverview` and `loadOverdueHomework` still count a homework sent in time as overdue; a pupil's page may show the consent recorded with the version of a text he has not seen (R7);
a homework that was handed in loses «Сдано, ждёт проверки» the moment the AI is allowed (§3.2); the head of «Согласия родителей» counts what a search has found (§6.4).

---

## 18. As built — where the app stands differently from the text above

| § | In the app | Why |
|---|---|---|
| R25 | the journal row `legal.ai_vendor_mismatch` has no author, like every error of the server without a person | `reportAiVendorMismatch` logs with an empty context |
| 5.2, B | the word «сдано, ждёт проверки» stands under the bar of a homework also while its deadline is shown on the right | §3.1 asks for the word on the page too |
| 5.6 | without the AI, with nothing attached, the numbers the AI had left to the teacher keep their outline and «1 у учителя»; with photos attached there is none | what was handed in is of the whole homework |
| 5.5, R11 | `503 checkDisabled` of a homework check is said like `noConsent`: once, neutral | «ДЗ не сдано» would be as untrue there |
| 5.7 | «Выключить проверку нейросетью?» is a `BottomSheet` with its two buttons one under the other; the card keeps its place with a skeleton while it is read | the half-width buttons of `Dialog` cut a legal text |
| 6.2 | the buttons of the three dialogs are short, `m.teacher.consents.confirm.*` («Выключить», «Включить», «Отменить ответ»), the title says the rest. On «Сводка» there is no banner: the page scrolls to the changed line and it is spoken | the same width; the line said twice |
| 6.1, 6.4 | after a copy (web) the text and the button stay those that were copied until the window closes | a copied reminder turned into the first message under «Сообщение скопировано» |
| 6.4 | the open page is read again when somebody's answer changes (`dashboard-refresh`, [MOBILE]) | the site takes `/students/consents` for a student of that name, and no event reached it |
| 6.6 | «Скопировать» and «Поделиться» are 44 high | both in one row at 375; one under the other at 320 |
| 8.1 | on a phone the tick and «Продолжить» are pinned, «Выйти», RU / EN and the links end the scrolling text | design §1a: the text scrolls, the buttons stay |
| 8.2 | a tablet shows the chosen document beside the list; its header is the Russian name in English too | «never half empty» |
| R30 | the seats of a call are also in the sheet of somebody else's lesson in the staff's schedule | the site says it in every row of a schedule |
| §3.1 | a number of a homework that was sent in time says «Уже в ДЗ до …, ждёт проверки» in the bank and on «Выдать» | O8: overdue nowhere |
| R9, 5.6 | without the AI a shot is attached by «Сдать на проверку», not when it is taken (round 9) | attached is handed in there: a wrong page was with the teacher before anything was pressed |
| 3.2 | «late» in place of «red» (round 9) | nothing of it is the pupil's to do until the teacher has looked |
| 6.4 | the order inside a state is by time, the page has the filter «Без нейросети» (round 9) | thirty rows by name: who has answered since yesterday could not be found |
| 8.2 | the header of a document stands, «Разделы» lead into it (round 9) | the way back was gone for nine screens |
