# 96 — Reconciled contract of the sync of 23.12.2026 (site changes 2026-12-21 … 2026-12-23, video calls included)

The seven `95-sync-*.md` files (shell, student, teacher-students, lessons, whiteboard, developer, lesson-call) were
written separately, against site commits `af41b25..437cbe8` (192 commits). This file settles every point where they
disagree. It is the **single source of truth for names, shapes, member keys, error codes, ScreenIds, routes and the
dock** of this sync, and it hands the work out (§6, §7).

Precedence: `96` > `95-*` > `94` > `93-*` > `92` > `91-*` > `90-*` > `00`–`09`. Behaviour, texts, layouts, fixtures and
tests stay in the `95-*` file of the area, its last section («Added by the completeness pass») included. Where this
file is silent, that file rules; where both are silent, `94` and the `93-*` files stay binding. The code
(`src/api/client.ts`, `src/api/types/**`, `src/navigation/**`) is the executable form of this file. A `95` file that was
wrong on a name or a shape carries a one-line `CORRECTION (96 Rn)` note at its top (list in §8).

Superseded items of `94`: R6 (the outbox pause is 2 … 15 s, not a flat 2 s) · R23 (statistics, once more) · R26 (nine
tools, not ten; the 36-pt rule stays) · R29 (the site dropped «Страница из PDF» too; what the app has instead stays,
R29 here) · §2 counts · §4.1 registry counts · «`/board/{id}` has no `NavTarget`» stays true, `/board/{id}/pdf` has one.

Markers: ★ new · ✎ changed · ✗ removed · = unchanged.

## Owner decisions (binding)

Carried over, still binding: data stays mock (`MockApiClient`, no `HttpApiClient`); dates are shown and entered in the
device zone, the rules stay Moscow; no groups; the dock equals the site's sections; the look is «Стекло над листом».

**This app, 23.12.2026** (asked and answered in the app's own session):

| Decision | Where it lands |
|---|---|
| **Calls: «Экраны сейчас, связь потом».** The whole call as on the site; the user's own camera is real, the other participants are demo. LiveKit needs native WebRTC, does not run in Expo Go, and comes later together with the server | R1–R10, area lesson-call |
| **«Звонки и всё остальное»**: the whole site delta is ported, not only the calls | every area |
| The owner's phone is an **iPhone with iOS 26 or newer** (system glass); a phone stays upright | lesson-call §3.9, R28 |
| The launch screen and the lens that blurs what lies under it: done outside this contract (commit `526c5ac`) | not in §7; files listed there |
| Every screen is looked at again so that nothing drifts, by a check that takes the screenshots itself | `tests/visual/**`, `npm run test:visual` exist; R44 |

**The site** (its `CLAUDE.md`, dates as written there):

| Date | Decision | Where |
|---|---|---|
| 18.12.2026 | The board has no «Текст» tool; text there is only a condition card, and only a leader puts it | whiteboard R1, C1 |
| 18.12.2026 | PDF of the board, kept 7 days after it closes; pages = student seats + 1 | whiteboard A2, C2; R27 |
| 18.12.2026 | A past start is refused; ≤ 40 numbers per part, nothing is cut silently; the handout is inactive without numbers | lessons §2.2, §2.6 |
| 19.12.2026 | «Сдать решение» from the board: the student sends a frame, the server takes the picture; hits are outlined while selecting; the laser trail holds until release | whiteboard A1, C3, C4 |
| 21.12.2026 | Statistics, third version: teacher hours with Excel → progress by topic → teacher work → one AI and bank line. A lesson counts when its time is over and somebody was present or late; every leader gets the full hours, the platform total counts the lesson once | developer D1–D5; R32, R33 |
| 21–22.12.2026 | Every timed lesson has its own call, ≤ 12 people; switched in the panel: off / picked teachers / all; no «Видеозвонок» card, a button next to «Доска» | lesson-call; R1–R3, R8 |
| 22.12.2026 | A session lives 30 days **from the last visit** | shell §2.1 |
| 22.12.2026 (place: 23.12) | Rare actions under «⋯» at the right edge, deletion last under a line; an unavailable action is a disabled item with its reason | shell §2.11; R21 |
| 22.12.2026 | The daily AI limit is over → a lesson solution is accepted without a check and waits for the teacher, also after the lesson | student §2.3; R13 |
| 22.12.2026 | Live panel: one phrase «осталось 67 из 90 мин» with a bar, the student's own topic under his name, one signal only when the teacher is needed | lessons §2.4 |
| 22.12.2026 | Solution checks have their own model and effort (`gpt-6.2-sol`, medium) | developer D6 |
| 09.12 (enforced on the server 22.12) | A lesson does not move after its start | lessons §1.3 |
| 23.12.2026 | Past lessons are hidden behind «Прошедшие занятия (N)» | lessons §2.1, teacher-students §2.9 |

Rules the site set itself (its `CLAUDE.md` names no owner's word): one summary parent-call reminder; the student's
homework order; partly accepted homework photos; «здесь пусто, потому что…» is not a hint; 60 new students per 10
minutes; what a deleted student leaves behind (22.12). From the security review of 23.12: personal daily AI shares, the
filter of reference answers, no automatic «верно» for a photo with an inscription, the board's volume budget.

---

## 1. Decisions (R = reconciliation)

| # | Topic | Decision | Settles / corrects |
|---|---|---|---|
| R1 | Where the call lives | **Its own route** `lessonCall.main` = `/call/[lessonId]`; the picture is drawn by **one** `CallHost` overlay in the root layout: full when the route is focused, a floating window otherwise. **No screen has a slot for the call**: nothing unfolds on «Занятие» or on the lesson board | lesson-call §3.8.2 wins over student §2.5.1 («unfolds under the header») and lessons §2.3.1 / §3.9.1 («slot under the join requests») |
| R2 | Row «Доска» + «Видеозвонок» on a phone | «Доска» takes its own width, the call button the rest (`flex: 1`, `minWidth: 0`), in two rows with a large OS font; one button alone fills the row. **One implementation for both screens**: ★ `useLessonHeaderActions` (`src/components/lesson-call-button/`, §7 WP-8); it returns `null` when neither button is there, so the header gets no empty row. Student: `size="sm"`; lesson board: 44. A tablet draws them inline and adds the lesson board's state action | lesson-call §3.10.1 wins over the equal halves (`flex: 1` each) of student §2.5.1 and lessons §2.3.1. `LessonBoardActions` of the planner is a thin wrapper of the hook |
| R3 | Look of the call button | Always `outline`, icon `video`, also when it stands alone: one accent per screen | lesson-call §3.10.1 over lessons §2.3.1 («may be primary») |
| R4 | Mounting the call without touching the lens files | `<LessonCallProvider>` wraps `<RootNavigator />` in `src/app/_layout.tsx` (inside `AppProviders`, hence inside `SessionProvider`), not in `app-providers.tsx`. The dock's place comes from ★ `src/navigation/dock-frame.ts` (`dockFrame(input)` pure + `useDockFrame()`), not from an export of `dock.tsx` | lesson-call §3.8.3, §5 (`app-providers.tsx`, `dock.tsx`) |
| R5 | `call` on the lesson DTOs | `ActiveLessonDto.call` and `LessonBoardModel.call: LessonCallView \| null` (null = calls not enabled for this lesson). There is **no** `hasCall` field: `finishDialogLines(marks, { clockLeft, hasCall })` gets `hasCall = lesson.call !== null && lessonCallPhase(…, "leader", now) === "open"` from the screen. The board has **one** clock: `useNowTick(15_000)` | lessons §2.4.7 / §3.9.1, lesson-call C3 («30 s clock»); adds the field to student §3.1 and lessons §3.1 |
| R6 | Name of the call's member | 12th member **`lessonCalls`** (4 methods). `calls` stays parent calls. Everything of the call is `lessonCall(s)`: `lessonCall.main`, `src/screens/lesson-call`, `m.lessonCall`, codes `lessonCall*`; the site dictionary is `dict.call`. `getCall` answers `enabled: false` as data; there is no 409 on the read | adopts lesson-call §3.1–§3.3 |
| R7 | Call error codes | 10 codes, prefix `lessonCall*` (§3). `lessonCallLeaderOnly` is an endpoint 403: no sign-out, no `/me` re-read (`guardApiClient` reacts to `unauthorized` and `developerRightsRequired` only) | adopts lesson-call §3.3 |
| R8 | Default of `lessonCallsMode` | `defaultSiteSettings()` returns the **site's** default `"off"` (and `lessonCallTeacherIds: ""`); `buildFixtures` seeds `{ ...defaultSiteSettings(), lessonCallsMode: "all" }`. So the fallback of an unknown value in `saveSettings` is `"off"` by itself | developer §3.4 (had `"all"` inside `defaultSiteSettings`) |
| R9 | The video server in the mock | One persisted control `videoServer: "ok" \| "down" \| "off"` (default `"ok"`): `"off"` → calls not enabled, `callsConfigured: false`, `ServerMonitorView.video: null`; `"down"` → `503 lessonCallServerDown` from `issueCallToken` / `moderateCall`, `getCall` resolves with `people: []`, `video.ok: false`. `callNextJoin` has **no** `"server"` value. Latency of the tile: 30–60 ms from the seeded noise | the last paragraph of developer §3.3.2 («the reconciler decides»; it quotes an older lesson-call) |
| R10 | Who is in the demo room | The rule of lesson-call §3.5.7, plus: a co-leader who is the **primary leader of another lesson running now** is not in the room (Игорь leads `les_live_igor` while he co-leads `les_live`). `les_live`: Анна, Артём, Полина, Кирилл — four, five when Игорь himself opens it; twelve with `callCrowd`. CORRECTION (test people, round 3): once the lesson has begun a student is cast only if he is in the class (`joinedAt`, PRESENT or LATE), so in `les_live` Кирилл comes with the teacher's mark; who was in the room when it began stays. `callCrowd` is not touched | lesson-call §3.11 («a group of five») |
| R11 | `les_live_igor` | **Three** students, because nobody else is free today: Софья — two unchecked submissions of two topics (the older past the alert threshold) and the number that was marked «не решил», handed in again and taken off; Лев Без-Учителя — in class, no numbers; Захар — attendance `EXCUSED`, not entered. `les_dev_lead`: Софья signed up. The fixtures author recounts «Требуют внимания», the lesson history of Лев and the running lessons (2) | lessons §3.6 («four students who have no other lesson today») |
| R12 | Presence | `ctx.lessons.markPresence(studentId, lessonId): "ok" \| "not_found" \| "not_active"` (the tab, a hand-in) and the silent `ctx.lessons.notePresence(userId, lessonId): void` (students only, ACTIVE only, at most one write per student and lesson in 5 minutes, as the site's `REMEMBER_MS`). Home: `src/mock/rules/lesson-finalize.ts`. `LessonParticipant.updatedAt` never moves. The board calls `notePresence` after each successful call of a student, at his stream's handshake and every 20 s; the call calls it when a pass is issued; scripted people never do | student M13 over whiteboard §3.5.6 (`markLessonPresence` in `rules/lesson-submission.ts`) |
| R13 | One acceptance of a solution | ★ `src/mock/rules/lesson-submission.ts` → `ctx.submissions` (§7 WP-4): `acceptLessonItemSubmission`, `reopenResubmittedItem`, `wasMarkedAfterSubmission`, `wasMarkedNotSolved`, `failSubmission`, `toStudentDto`. The student member, the board's `submitRegion`, the planner's `setItemResult` and the developer's `unfreeze-checks` call it. There is no `rules/lesson-item-reopen.ts` and no `accept(…)` | student M5–M8, M10, M17; lessons §3.5 rule 5 (own file); whiteboard A1.5 step 7 (`accept`) |
| R14 | Personal daily AI shares | One mechanism in the limiter: `takeStudentAiSlot` / `releaseStudentAiSlot`, `takeTeacherPlanSlots` / `releaseTeacherPlanSlots`, `resetPersonalShares`; fixed 24-hour window (`AI_BUDGET_WINDOW_MS`); scopes in `AI_PERSONAL_SCOPES` (§2.2); limits from `src/domain/ai-personal-limits.ts`. Plans, sets and the AI edit of a homework draw on the teacher's share, portraits do not; a DEVELOPER has none | student M5, lessons §3.9.8, teacher-students §3.5.12, developer §3.3.2 |
| R15 | Closing a finished lesson | `rules/lesson-finalize.ts` is corrected **once** (WP-4): `needsTeacher`, and `status = "FINISHED"` only when no unmarked item has a check in flight | student M9 = lessons K4 |
| R16 | Clearing a lesson result | `progress-policy.ts` is re-ported (it was stale since 02.12): a cleared result, or «не успел», returns the number to the colour it had before the lesson. Tests of every area that clear results are re-read in WP-3 | lessons K1 |
| R17 | Homes of pure helpers | `storableText`, `isStorableDate` → ★ `src/domain/storable.ts` only (`lesson-starts-at.ts` imports it and does not re-export). `MAX_HOMEWORK_NUMBERS = 100` → `src/domain/homework-repeat.ts`; `LIMITS.homeworkMaxNumbers` is its pinned copy (`contract-drift.test.ts`), like `MAX_PLAN_ITEMS`. `SITE_HOST` → ★ `src/domain/site-host.ts`. Helpers listed by several files (`repeat-guard`, `homework-repeat`, `latex-inline`, `retry-until-done`, `parent-call-state`, `stable-list`, `password-policy`, `text`, `notification-text`) are ported once, in WP-3 | lessons §3.4, teacher-students §3.3 / §3.4, shell §2.18 |
| R18 | `findBrokenFormulas` | ★ `src/components/math/latex-formulas.ts`, `katex` imported as in `math-html.ts`. The mock gets it as a **device hook**: `MockApiClientOptions.findBrokenFormulas?: (value: string) => string[]` (default `() => []`), wired in `src/providers/services.ts`, read as `ctx.brokenFormulas(value)`. Neither purity test changes (`src/domain` imports no package, `src/mock` no component) | shell §2.13.4 over developer §3.7 / §3.8 (`src/domain/latex-formulas.ts`) |
| R19 | Formulas in AI texts | One component, `MathInlineText` (`@/components/math`), built in WP-7; there is no `LatexInlineText`. `parseInlineLine` stays exported and is built on `splitInlineMath` | lessons §2.4.6; student §2.8.2 («replaced») |
| R20 | Condition cards on the board | `BoardCardMath` replaces `BoardMathText`; `src/domain/whiteboard-text.ts` goes. Done in WP-7, because both live in `src/components/math` | whiteboard R1 |
| R21 | «⋯» | `ActionSheet` + `SheetAction.reason?` + a hairline before the first `danger` row, `<MoreButton>`, `IconButton loading` (WP-7). A list row has no «⋯». **A student's sign-up gets no second menu**: the lesson sheet is the «⋯», cancel / withdraw stay there as a quiet `outline` button. No screen has a red delete button: the tablet panel of «Занятия», the topic editor and the topic-file sheet are the last three | student §2.6.2 over shell §2.11 (which lists the sign-up); developer §7 item 1 |
| R22 | Empty places | The line that says a section is empty is never inside `<Hint>`, on every screen; the second lines (`emptyHint`, `emptyFilteredHint`) stay hints. The site's text is used where it gives a reason (`students.lessons.emptyOwn`, `teacherHome.pulse.empty`); otherwise the short line stays: the lessons list keeps `m.planner.lessonsList.empty` «Занятий пока нет» (design §1a: one short line, and the button is in the header) | lessons §1.6 over shell §2.12 for `planner.lessonsList.empty`; answers teacher-students' question («platform-wide?»: yes) |
| R23 | Words of a failure | `network` → `dict.connection.offlineAny`, `internalError` → `dict.connection.serverFailed`, for every role. `m.common.errors.{network, internalError}` go. `m.shell.launch.failedBody` **stays**, its value becomes the text of `connection.offlineAny` (ru, en; a test compares them), so `LaunchScreen.tsx` is not touched | shell §2.5; corrects student §3.6 («`serverFailed` not used») |
| R24 | Icons for the call | Ten names: `video`, `videoOff`, `mic`, `micOff`, `flipCamera` (`switch-camera`), `phoneOff`, `pin`, `monitor`, `minimize`, `userX` (`user-x`). No `screenShare`, no `smallWindow`. `type` goes with the board's text tool | lesson-call §5 over shell §3.8 |
| R25 | `getClientDictionary` | Returns `clientRu` / `clientEn` directly; `SERVER_ONLY_SECTIONS` stays for the test that compares the two | shell §2.17 over student §3.6 («unchanged» — it would compile, but the types now exist) |
| R26 | The developer's schedule | ★ `planner.getPlatformSchedule` (D); `planner.getSchedule` is **T only** (D → `403 unauthorized`). `planner.schedule` picks the source by role in `use-staff-schedule.ts` | adopts lessons §2.8.1 |
| R27 | PDF of the board | `boardPdfUntil: IsoDateTime \| null` is declared once, on `ScheduleLessonDto` and `LessonBoardModel`; filled through `ctx.board.pdfUntil(lessonId)`. **Every** entry (notification, both schedules, the lesson page) opens the screen `board.pdf`; nobody calls `openFiles` for it. Fixtures: `les_open_past` (Илья, Полина) and `les_g_unfinalized` (Артём, Полина, Кирилл) | whiteboard A2 / §3.7; corrects student F7 (`les_d2`) |
| R28 | Cards instead of iOS modals | `board/[lessonId]`, `board/[lessonId]/pdf`, `file-viewer` and `call/[lessonId]` are `presentation: "card"`, `animation: "fade"`; `gestureEnabled: false` except `board/[lessonId]/pdf` (edge swipe allowed). Reason: a view of the root window cannot be seen over an iOS modal. ★ Consequence nobody listed: a **card must never be pushed over a `transparentModal` route** (`notifications`, `number-search`), or it lands under it and «back» ends on an empty sheet. `navigateTo`, case `overlay`: when the current route is one of these two, `router.back()` first, as case `stack` does | lesson-call C8; adds to whiteboard §3.8 and shell §2.7 |
| R29 | «Условие» on the board | «Открыть PDF» and «Картинку на доску» **stay** ([MOBILE], `WhiteboardConditionItem.homeworkFile`). The owner kept them for the app on 22.12.2026, after the site had dropped its page picker (19.12) | whiteboard §7 Q1 is answered |
| R30 | Deleting a student | The facts ride on `StudentCardResponse.deletion` (D; null for T); the rule is `src/mock/rules/student-delete.ts` (teacher-students). The accounts list gets no delete action (94 R5) | settles teacher-students vs developer |
| R31 | Limits of numbers | A lesson set: `tooManyNumbers` (create), `tooManyMain` / `tooManyExtra` (edit), `params.max = 40`. A homework: `tooManyHomeworkNumbers`, `params.max = 100` | keeps the four names apart |
| R32 | Statistics | `stats`: 1 → 3 methods; period and sort of developer §3.1.1. The retention question is **data** (`ok: false` + `retention`), no error code. The Excel file is really built by the mock | adopts developer |
| R33 | `stats.students` | Its tab root is the panel, not the statistics: `RouteDefinition` gains `segment?: string`; the route is `{ placement: "tabDetail", root: "/developer/panel", segment: "/developer/panel/statistics" }` and `planNavigation` answers `{ kind: "tab", root, replaceRoot: segment, detail }`, or a link would push the statistics over the panel. From `stats.main` the screen is opened with `nav.push(…)`, never `nav.open(…)`: `open` navigates to the segment without its params and the period would be lost. Back without history → `nav.replace({ screen: "stats.main" })` | corrects developer §3.6 (root `/developer/panel/statistics`) |
| R34 | `calls.list` | Param and `NavTarget` `scope?: "all"`; `"favorites"` is the default and has no param | shell over teacher-students §3.7 (`StudentListScope`) |
| R35 | Realtime | `planRefresh` decides **whether and when**, the table of `invalidation.ts` **what**; `stats` stays in `STAFF_MEMBERS` (the plan is null there). The path under an overlay comes from `OVERLAY_SEGMENTS` itself, `demo` and `call` included | shell §2.8 / §7.1; closes developer §3.8 |
| R36 | Background failures | Refresh notices read `refreshFailureOf(query)`, not `query.isError`, in every area | shell §2.6 |
| R37 | Rate limits | One table (§2.2), the app's older deviations included: `planner.regenerateParticipant` no longer shares the 10 / 60 s of `createLesson`; the lead and leaders scopes are split; `homework-pdf` is 20 for a student and 30 for staff | lessons §7.1, student §2.9, teacher-students §3.3, shell §3.4 |
| R38 | «Never auto-retry a mutation» | Two sanctioned exceptions: the board's outbox (94 R6; the pause now grows 2, 4, 8, 15 s) and `studentWork.joinLesson` (3, 10, 30, then every 60 s, while the tab is in front). `submitRegion` and every call method are **not** exceptions; the call's own rejoin loop is the engine's business, not a mutation | student §2.5.2, whiteboard C8 |
| R39 | A deleted lesson | `ctx.notify.lessonCancelled(studentIds, lesson)` keeps its signature and adds `variant: "assigned"` itself when `!lesson.isOpen`. `planner.deleteLesson` emits `schedule-changed` **and** `lesson-activity` for the leaders and for each participant | lessons §3.5.4 over shell §2.7 (third argument); student M20 (missing in lessons) |
| R40 | Query cache on disk | Response shapes gain required fields: `PERSIST_BUSTER` → `"shbz-query-v2"`. `MEMORY_ONLY_MEMBERS` += `"lessonCalls"`; `MEMORY_ONLY_METHODS` += `"board.downloadPdf"`. No 95 file says it | ★ here |
| R41 | Domain ports | Shared ones in WP-3, area-only ones by the area (§7). A re-port that changes a signature carries its callers in the same package. New modules are imported by path; `src/domain/index.ts` re-exports only what §7 WP-3 marks «index» | developer §3.7 (name clashes `parseDayKey`, `TimeRange`, `HoursTotals`) |
| R42 | Fixtures | One author, one package (WP-5), one bump `FIXTURES_REVISION` 7 → **8**. The list of WP-5 is the merged one | all seven files |
| R43 | Broken formula in the fixtures | Number 220 already has one (`$\frac{1}{x$`): no new number | developer §3.4 over student F6 |
| R44 | Visual check | It exists (`tests/visual/`, sizes and rules in its README). Areas add a line per new screen or state to `tests/visual/screens.mjs` and do **not** run `--update`: the accepted layout is renewed once, after the last area, by the one who has looked at the report | shell §3.9 (a plan written before the check was built) |
| R45 | Import texts | `topics.lib.import.tooMany` and `apiContent.topicImport.fileTooBig` stay the site's, also for the import into an existing topic | developer §7.3 |
| R46 | Hermes | Both regular expressions of `normalizePersonName` compile with the repo's `hermesc`; no spelled-out ranges | shell §2.4 over developer §3.8 («check it») |
| R47 | `boardBusy`, `serverBusy`, `uploadsInProgress`, `pdfBusy` | Declared and handled on the screens; the in-process mock never produces them by itself. Only `pdfBusy` has a switch: `ForcedError` += `"pdfBusy"` | student M15, whiteboard A1.5, shell §3.5.6 |
| R48 | Not ported | Everything in the §4 lists of the 95 files. LiveKit, sharing one's own screen, device lists, a microphone level, a landscape phone layout; server security, caches, database, deployment; Telegram; keyboard and hover | §4 of each file |

---

## 2. `ApiClient` — 12 members, 134 methods (was 11 members, 125)

| Member key | Interface | Methods before → after | Delta |
|---|---|---|---|
| `shell` | `ShellApi` | 11 → 11 | ✎ `passwordWeak`, sliding session, profile name rules, notifications, reconnect pauses |
| `studentStudy` | `StudentStudyApi` | 10 → 10 | ✎ `boardPdfUntil`, `cancelHasWork` |
| `studentWork` | `StudentHomeworkLessonApi` | 11 → 11 | ✎ partial photo batches, hand-in without the AI, `call` |
| `teacherStudents` | `TeacherStudentsApi` | 23 → 23 | ✎ `deletion`, 100 numbers, repeats, limits |
| `accounts` | `DeveloperAccountsApi` | 4 → 4 | ✎ a password made from the name → `400 invalidData` |
| `planner` | `TeacherPlannerApi` | 29 → **30** | ★ `getPlatformSchedule`; ✎ portions, limits, move rule, signature |
| `calls` | `ParentCallsApi` | 3 → 3 | ✎ portions, fresh row in the answer |
| `stats` | `StatisticsApi` | 1 → **3** | ★ `listStatisticsStudents`, `exportTeacherHours`; ✎ `getPlatformStatistics` |
| `content` | `ContentApi` | 19 → 19 | ✎ `getTopicConditions` rejects, `brokenFormulas` |
| `developer` | `DeveloperApi` | 7 → 7 | ✎ optional confirmation argument, shapes |
| `board` | `BoardApi` | 7 → **9** | ★ `submitRegion`, `downloadPdf`; ✎ events, view, caps |
| `lessonCalls` ★ | `LessonCallsApi` | — → **4** | ★ `getCall`, `issueCallToken`, `moderateCall`, `reportCallFailure` |
| | | **125 → 134** | +1 +2 +2 +4 |

`API_METHOD_TABLE`: `planner.getPlatformSchedule: true`; `stats: { getPlatformStatistics, listStatisticsStudents,
exportTeacherHours }`; `board` += `submitRegion`, `downloadPdf`; `lessonCalls: { getCall, issueCallToken, moderateCall,
reportCallFailure }`. `API_METHOD_COUNT = 134`, sum comment «11 + 10 + 11 + 23 + 4 + 30 + 3 + 3 + 19 + 7 + 9 + 4 = 134»;
`ApiMember` gains `"lessonCalls"` (last in composition order). `ApiClient` doc lines: `05 — … (30)`, `stats — platform
statistics, students, hours export (3)`, `93 / 95 — lesson whiteboard (9)`, `95 — lesson video call (4)`.

New query keys: `["planner","listLessons",show]` (the bare key stays for the teacher home), `["planner",
"getPlatformSchedule",query]`, `["stats","getPlatformStatistics",{period,from,to,sort}]`, `["stats",
"listStatisticsStudents",{q,topic,show}]`, `["board","downloadPdf",lessonId]`, `["lessonCalls","getCall",lessonId]`,
`["calls","getParentCallsOverview",{q,scope,activity,hw,show,studentId}]`.

### 2.1 New and changed signatures

```ts
// ── 12. lessonCalls (4) ★ — src/api/client.ts ──
/** The lesson video call (site `app/api/lesson-calls/**`, `app/call/[lessonId]`). Not `calls` — those are parent calls. */
export interface LessonCallsApi {
  /**
   * ★ `GET /lesson-calls/{lessonId}` · S T D · the state of the call: role, window, who is inside; resolves in every
   * phase and with `enabled: false`. Polled every 10 s while the call is open and its button or page is on screen.
   * Scope `api:lesson-call-state` (60 / 60 s). Errors: `404 lessonNotFound` (no such lesson, kind ≠ LESSON, or the caller
   * neither leads it, nor takes part, nor is a DEVELOPER) · `429 rateLimited`.
   */
  getCall(lessonId: string, opts?: Abortable): Promise<LessonCallPage>;
  /**
   * ★ `POST /lesson-calls/{lessonId}/token` · S T D · a pass into the room, valid 90 s, for entering only. `device` =
   * `^[A-Za-z0-9_-]{4,40}$`; `takeover: true` moves the call here from the caller's other device. Marks a student present
   * (R12). Called by the engine, never by a screen, never retried by TanStack. Scope `api:lesson-call-token` (30 / 60 s).
   * Errors: `404 lessonNotFound` · `409 lessonCallDisabled` · `409 lessonCallNotOpenYet` · `409 lessonCallUnscheduled` ·
   * `410 lessonCallClosed` · `400 invalidData` · `409 lessonCallRemoved` · `409 lessonCallElsewhere` ·
   * `409 lessonCallFull` · `503 lessonCallServerDown` · `429 rateLimited`.
   */
  issueCallToken(lessonId: string, input: { device: string; takeover?: boolean }): Promise<LessonCallPass>;
  /**
   * ★ `POST /lesson-calls/{lessonId}/moderate` · T D (leader) · acts on a STUDENT of the lesson. `remove` works also when
   * he is not in the call now; `allow` lets him back. Scope `api:lesson-call-moderate` (60 / 60 s).
   * Errors: `404 lessonNotFound` · `409 lessonCallDisabled` · `403 lessonCallLeaderOnly` · phase codes as above ·
   * `400 invalidData` · `409 lessonCallNotInCall` · `503 lessonCallServerDown` · `429 rateLimited`.
   */
  moderateCall(lessonId: string, input: { userId: string; action: LessonCallModeration }): Promise<void>;
  /**
   * ★ `POST /lesson-calls/{lessonId}/report` · S T D · «could not join», for the developer's journal: at most one row per
   * person, lesson and reason in 5 min. Fire and forget. Scope `api:lesson-call-report` (20 / 60 s).
   * Errors: `404 lessonNotFound` · `409 lessonCallDisabled` · `429 rateLimited`.
   */
  reportCallFailure(lessonId: string, input: LessonCallFailureReport): Promise<void>;
}
// ApiClient:  /** 95 — lesson video call (4). */  lessonCalls: LessonCallsApi;

// ── 6. planner (30) ──
/**
 * ✎ `GET /teacher/lessons?upcoming=&past=` · T own · D any · runs lazy finalisation first. Untimed (not finished) and
 * today's lessons in full, the nearest `upcoming` (default 30), past ones only when `past` is given; both 30…300,
 * clamped. Errors: —
 */
listLessons(query?: LessonListQuery): Promise<LessonListResponse>;
/**
 * ★ `GET /developer/schedule?day=&month=&show=` · D (T → `403 developerRightsRequired`) · counts per day of the month,
 * every lesson of the day, the nearest lessons in portions. Rubbish in the query means today. Errors: —
 */
getPlatformSchedule(query: PlatformScheduleQuery, opts?: Abortable): Promise<PlatformScheduleResponse>;
/** ✎ `GET /teacher/schedule` · **T only** (D → `403 unauthorized`) · rows + `boardPdfUntil` · Errors: — */
getSchedule(opts?: Abortable): Promise<ScheduleResponse>;
/**
 * ✎ `PATCH …/participants/{participantId}/items` · `known` = every number the sender saw in the set: numbers another
 * leader has added since are kept (without `known` the lists replace the set). A part over 40 that GREW is refused.
 * Errors: `400 numbersRequired` · `400 tooManyMain` · `400 tooManyExtra` (`params.max`) · `404 participantNotFound` ·
 * `409 homeworkAlreadyIssued` · `409 blockedNumbers` (a submission, or a result other than «не успел»).
 */
saveLessonItems(lessonOrPlanId: string, participantId: string, main: string[], extra?: string[], known?: string[]): Promise<LessonBoardItem[]>;
/**
 * ✎ `PATCH /teacher/lessons/{lessonId}` · only before the start by schedule; an untimed lesson until it is finished. The
 * whiteboard learns about it (`moved`), the call is checked against the new time.
 * Errors: `400 invalidStartsAt` · `400 startsAtInPast` · `404 lessonNotFound` · `409 alreadyFinished` ·
 * `409 alreadyStarted` · `500 scheduleFailed`.
 */
scheduleLesson(lessonId: string, startsAt: IsoDateTime): Promise<Res<ScheduleLessonResponse>>;

// ── 8. stats (3) — role D on every method, else `403 developerRightsRequired` ──
/**
 * ✎ `GET /developer/statistics?period=week|prev-week|month|prev-month|custom&from=&to=&sort=homework|checked|calls|
 * students|active` · unknown values fall back to month / homework; dates are clamped (`parseStatsSelection`). Errors: —
 */
getPlatformStatistics(query?: PlatformStatisticsQuery): Promise<PlatformStatisticsResponse>;
/** ★ `GET /developer/statistics/students?q=&topic=&show=` · portions of 20, ≤ 1000; `q` wins over `topic`. Errors: — */
listStatisticsStudents(query?: StatisticsStudentsQuery): Promise<StatisticsStudentsPage>;
/** ★ `GET /developer/statistics/hours?period=&from=&to=` → .xlsx · Errors: `429 rateLimited` (10 / 60 s). */
exportTeacherHours(query?: StatsPeriodQuery): Promise<DownloadedFile>;

// ── 10. developer (7) ──
/** ✎ `retention` in the answer = nothing was saved: ask, then call again with the term the person confirmed. */
saveSettings(values: Partial<SiteSettings>, confirmation?: RetentionConfirmation): Promise<SaveSettingsResult>;
/** ✎ the same question for "run-retention"; `ok: false` stays a 200. */
runAction(action: PanelAction, confirmation?: RetentionConfirmation): Promise<PanelActionResult>;

// ── 11. board (9) ──
/**
 * ★ `POST /board/{lessonId}/submissions` · S only (T, D → `403 unauthorized`) · hands in a framed part of the board: the
 * server draws the picture, finds the number (or answers `needsChoice`) and submits it like `studentWork.submitLessonItem`
 * (`ctx.submissions`, R13). Scope `api:lesson-checks`, shared with that method. Never retried by itself.
 * Errors: `503 queueFull` (`retryAfterSeconds: 120`) · `429 rateLimited` · `503 checkDisabled` · `400 invalidData` ·
 * `404 itemNotFound` · `409 lessonNotActive` · `400 boardEmptyArea` · `503 boardBusy` (`retryAfterSeconds: 60`) ·
 * `503 boardSnapshotFailed` · `409 boardNothingToSubmit` · `409 alreadyAccepted` (`params.number`) ·
 * `409 extraPartLocked` · `409 alreadyRunning` · `409 concurrentChange`.
 */
submitRegion(lessonId: string, input: BoardRegionInput, opts?: Abortable): Promise<SubmitBoardRegionResult>;
/**
 * ★ `GET /board/{lessonId}/pdf` · S T D (the same people as the board) in any phase · the PDF of the closed board, kept 7
 * days. Scope `whiteboard-pdf` (30 / 60 s). Errors: `404 lessonNotFound` (no access, no PDF, expired) · `429 rateLimited`.
 */
downloadPdf(lessonId: string): Promise<DownloadedFile>;
```

Methods whose signature stays and whose doc comment or answer changes (replace the comments in `src/api/client.ts`):

```ts
// Conventions block, two new paragraphs:
//  - time limits (`REQUEST_TIMEOUTS`): 20 s without an answer → `network`; 120 s for the slow ones (topic import,
//    broadcast and service actions, deletions with files, board image and submission); for uploads 120 s of silence;
//  - three actions are safe to repeat by hand after a lost answer: `teacherStudents.createStudent` (2 min),
//    `studentWork.uploadHomeworkPhotos` (10 min, the same bytes), `teacherStudents.issueHomework` and the issue of a
//    draft (60 s, the same student, deadline and set) — the repeat answers with the first result.

// shell
// login            ✎ + `passwordWeak`; address 60 / 10 min counting failures only, + day limits; unknown logins are masked
//                    in the journal; Errors unchanged.
// getMe            ✎ any authenticated call extends the session to now + 30 days, at most once a day; ≤ 20 sessions a user.
// updateProfile    ✎ Errors: `400 infoInvalid` · ★ `409 infoNameTaken` (a student takes a staff name) · `429 rateLimited`.
// changePassword   ✎ `details.problem: "common"` also for a password made from the name or the login.
// listNotifications ✎ + "whiteboard-pdf"; "parent_call_due" is one summary; "lesson-cancelled" + `variant: "assigned"`.
// subscribeRealtime ✎ retry pause = max(`retryAfterSeconds`, `reconnectDelay(n)`): base min(60 s, 4 s · 2^min(n, 4)) × 0.6…1.4.

// studentStudy
// getSchedule      ✎ rows + `boardPdfUntil` (own FINISHED lessons).
// cancelLessonSignup ✎ + `409 cancelHasWork` (a result or a hand-in is in it; nothing is deleted).

// studentWork
// listHomeworks    ✎ comment: the student screens re-sort the active ones with `sortHomeworksForStudent`.
// uploadHomeworkPhotos ✎ a bad file no longer refuses the others: `rejected`; all refused → 400; + `503 serverBusy` (60 s) ·
//                    `429 uploadsInProgress` (15 s).
// startHomeworkCheck ✎ + `429 dailyLimit` (the personal share; WITHOUT `retryAfterSeconds`).
// getLiveLesson    ✎ `active.call`; items + `passed`, submissions + `checkSkipped`.  getLiveLessonState ✎ the same.
// joinLesson       ✎ repeated by the screen until it arrives (R38).
// submitLessonItem ✎ no daily AI left → DONE + `checkSkipped`, not an error; `429 rateLimited` = the hourly limit; +
//                    `503 serverBusy` (60 s). Photos: all or nothing, the first refusal names the file.
// downloadHomeworkPdf ✎ + `503 pdfBusy` (60 s; the HTML version is NOT offered for it).

// teacherStudents
// getTeacherHome   ✎ attention also carries submissions that need the teacher (14 days, every student of his lessons).
// createStudent    ✎ 60 / 10 min; + `400 invalidData` for a password made from the name.
// deleteStudent    ✎ deletes his upcoming one-to-one lessons; marks of held ones move to `Lesson.goneAttendance`.
// resetStudentPassword ✎ + `400 invalidData` (made from the student's name or login).
// getStudentCard   ✎ + `deletion` (D; null for T).   getStudentOverview ✎ every homework, average over fully marked lessons.
// issueHomework    ✎ + `400 tooManyHomeworkNumbers` (`params.max = 100`); a deadline outside 2000–2100 → `400 invalidData`.
// downloadHomeworkPdf ✎ + `503 pdfBusy`.   downloadStudentReport ✎ 40 / 5 min.

// planner
// createLesson     ✎ + `400 startsAtInPast` · `400 tooManyNumbers` (`params.max = 40`); nothing is cut.
// createHomeworkPlan, createOpenLesson ✎ a date outside 2000–2100 → `topicAndDeadlineRequired` / `startsAtRequired`.
// getLessonBoard   ✎ + `signature`, `boardPdfUntil`, `call`; items + `createdAt`, `markedAt`, `studentStatus` = the colour
//                    before the lesson; submission + `checkSkipped`; `leaderControl.leaders[]` + `isTeacher`.
// getLessonLive    ✎ + `serverNow`; the signature is comparable with the board's.
// getLessonTargets, getLessonNewForm ✎ + `login` (namesakes only).
// finishLesson     ✎ `409 lessonNotActive` also in the 5 minutes before the start; unchecked submissions stay open; ends the call.
// deleteLesson     ✎ notifies the student of an assigned lesson too; closes the board («cancelled») and the call.
// setItemResult    ✎ + `savedAt`; clearing returns the colour from before the lesson (R16).
// setLessonLeaders ✎ a developer who already leads the lesson is a valid id.
// getHandoutUrl    ✎ the request may answer `503 pdfBusy`.

// calls
// getParentCallsOverview ✎ `?show=&studentId=`: a portion of 30…300, the most urgent of the whole selection first; `counts`
//                    over the selection; `nextShow`; the linked student is always in the portion.
// recordParentCall ✎ answers `{ call, student }`.

// content
// getTopicConditions ✎ a failed read rejects `503 serviceUnavailable` (an unknown or empty id still answers `{}`).
// previewImport    ✎ + `brokenFormulas`.

// developer
// getPanel ✎ students + `login`, ★ `teachers`, ★ `callsConfigured`.   getServerMonitor ✎ ★ `video`, `eventLoopMaxMs`.

// board
// getBoard         ✎ + `pageLimit`, `submitWindow`.
// applyOps         ✎ `403 boardLeaderOnly` also for a student's condition card; a TEXT without `card` → `400 invalidData`; pages
//                    up to `pageLimit`; `413 boardTooMany` by items, weight, pictures, bytes and cards.
// uploadImage      ✎ + `400 boardTooManyPixels`; an existing id is looked at before the caps.
// readImage        ✎ a removed picture is served to a leader or its author only.
// subscribe        ✎ `closed.reason`, `moved`.
// Any board write may answer `429 rateLimited` with `details: { reason: "busy" }` (the server only, C8).
```

### 2.2 Types (where they live)

«verbatim» means the shape of the named `95` section is adopted unchanged.

| File | Change |
|---|---|
| ★ `lesson-calls.ts` | verbatim lesson-call §3.1: `LessonCallView`, `LessonCallParticipant`, `LessonCallPage`, `LessonCallPass`, `LessonCallModeration`, `LessonCallFailureReport`; re-exports `LessonCallFailure`, `LessonCallPhase`, `LessonCallRole`, `LessonCallsMode` of `@/domain/lesson-call` |
| `primitives.ts` | `NOTIFICATION_TYPES` += `"whiteboard-pdf"` (after `"lesson-join-decided"`) |
| `shared.ts` | `LoginResponse.passwordWeak?: true`; `NotificationParamsByType` and `NavTarget` (below, §4.4); `ScreenId` + 3 (40); `EndpointErrorCode` + 26, − `alreadyClosed` (§3); comment of `RealtimeConnectionState` |
| `entities.ts` | `SiteSettings` 25 → 29 keys; `Lesson.goneAttendance: AttendanceStatus[]`; `LessonParticipant.callRemovedAt: IsoDateTime \| null` (both never on the wire); «TTL 30 days» of `Session` slides |
| `student-study.ts` | `ScheduleLessonDto.boardPdfUntil` (below) |
| `student-homework-lesson.ts` | verbatim student §3.1 (`UploadHomeworkPhotosResult.rejected`, `LessonSubmissionDto.checkSkipped`, `LessonItemDto.passed`, `LessonItemStateDto`, `SubmitLessonItemResult`) + `ActiveLessonDto.call` |
| `teacher-students.ts` | ★ `StudentDeletionFacts`; `StudentCardResponse.deletion` (verbatim teacher-students §3.1) |
| `calls.ts` | `ParentCallStudentOverview.studentLogin`; `ParentCallsQuery.show?`, `.studentId?`; `ParentCallsOverviewResponse.nextShow`; `RecordCallResponse = { call; student: ParentCallStudentOverview \| null }`, ✗ `reminder` (verbatim teacher-students §3.1) |
| `planner.ts` | verbatim lessons §3.1 (`LessonListQuery`, `LessonListResponse`, `LessonTargetChooser`, `LessonFormMember`, `LessonBoardSubmission`, `LessonBoardItem`, `LessonLeaderControl`, `LessonLiveSnapshot`, `ScheduleLessonResponse`, `SaveSetRequest`, `SetItemResultResponse`, `PlatformScheduleQuery`, `PlatformScheduleResponse`) + `LessonBoardModel` (below) |
| `stats.ts` | replaced wholesale, verbatim developer §3.1.1. ✗ `StatsPeriod`, `STATS_PERIODS`, `StatsLiveLesson`, `RiskLevel`, `RiskRow`, `RiskNewcomer`, `RiskList` |
| `developer.ts` | ★ `PhotoRetentionQuestion`, `RetentionConfirmation`; ✎ `PanelActionResult`, `SaveSettingsResult`, `DeveloperPanelData` (verbatim developer §3.1.3) |
| `server-monitor.ts` | ★ `VideoServerStatus`; `ServerHealthValues.eventLoopMaxMs`; `ServerMonitorView.video` (verbatim developer §3.1.4) |
| `content.ts` | ★ `ImportBrokenFormula`; `ImportPreview.brokenFormulas` (verbatim developer §3.1.5) |
| `board.ts` | verbatim whiteboard §3.1 and A1.2: re-exports `Box as WhiteboardBox`, `WhiteboardCloseReason`; `WhiteboardEvent` (`closed.reason`, `moved`); `BoardView.pageLimit`, `.submitWindow`; ★ `BoardRegionInput`, `SubmitBoardRegionResult`; `homeworkFile` is [MOBILE] (R29) |
| `limits.ts` | below |
| `index.ts` | `export * from "./lesson-calls";` and the header comment |

Shapes that several files describe, or that no file writes in full:

```ts
// shared.ts
export type LoginResponse = { token: string; expiresAt: IsoDateTime; user: AuthenticatedUser; passwordWeak?: true };
// NotificationParamsByType:
"lesson-cancelled": LessonTitleParams & { startsAt: IsoDateTime; variant?: "assigned" };            // ✎
"whiteboard-pdf": LessonTitleParams & { startsAt?: IsoDateTime; until: IsoDateTime };                // ★
"parent_call_due":                                                                                   // ✎
  | { count: number; overdue: number }
  /** Rows before 22.12.2026, one per student; nothing creates them now. */
  | { state: "due" | "overdue"; name: string; days: number; hasReachedCall: boolean };

// student-study.ts — one row for every role
export type ScheduleLessonDto = {
  /* …existing fields unchanged… */
  /**
   * ★ Until when the PDF of a FINISHED lesson's whiteboard is kept; null = no PDF, or the viewer may not download it.
   * STUDENT: his own lessons; TEACHER: rows with `canOpenBoard`; DEVELOPER: every row.
   */
  boardPdfUntil: IsoDateTime | null;
};

// student-homework-lesson.ts
export type ActiveLessonDto = {
  /* …existing fields unchanged… */
  /** ★ The lesson's video call for this viewer; null = calls are not enabled for the lesson. */
  call: LessonCallView | null;
};

// planner.ts
export type LessonBoardModel = {
  /* …existing fields unchanged… */
  /** ★ Opaque fingerprint of everything the board shows; compared with `getLessonLive().signature`. */
  signature: string;
  /** ★ Until when the whiteboard's PDF is kept; null = no PDF. */
  boardPdfUntil: IsoDateTime | null;
  /** ★ null = calls are not enabled for the lesson. */
  call: LessonCallView | null;
};
```

`limits.ts`:

```ts
// LIMITS: ★ homeworkMaxNumbers: 100, ★ maxSessionsPerUser: 20; the comment of sessionTtlDays: from the last visit.
/** ★ Client-side time limits of an HTTP client; the mock never times out. */
export const REQUEST_TIMEOUTS = { defaultMs: 20_000, longMs: 120_000 } as const;
// REALTIME: ✗ reconnectBackoffSeconds (src/domain/dashboard-refresh.ts `reconnectDelay`).
// AI_QUEUES: checkQueueMax 60 → 200; ★ planQueueMaxPerTeacher: 90.
// RETRY_AFTER_SECONDS: ★ serverBusy: 60, uploadsInProgress: 15, pdfBusy: 60, boardBusy: 60.
/** ★ Personal daily shares of the AI (R14): fixed window `AI_BUDGET_WINDOW_MS`, limits in `src/domain/ai-personal-limits.ts`. */
export const AI_PERSONAL_SCOPES = {
  homework: "api:homework-checks:student-day",
  lesson: "api:lesson-checks:student-day",
  plans: "api:ai-plans:teacher-day",
} as const;
```

`RATE_LIMITS` (every row that changes; window `fixed`, per `user` unless said):

| Scope | Limit / seconds | Methods |
|---|---|---|
| `login:ip` ✎ | 25 → **60** / 600, sliding, per address; failures only | `shell.login` |
| `login:address-day` ★ | 40 / 86 400, per address + login | `shell.login` |
| `login:login-day` ★ | 400 / 86 400, per login | `shell.login` |
| `login:success` ★ | 20 / 600, sliding; never refuses | `shell.login` |
| `profile:name-update` ★ | 10 / 600, sliding | `shell.updateProfile` |
| `create-student` ✎ | 20 → **60** / 600 | `teacherStudents.createStudent` |
| `api:pdf-export` ✎ | 5 → **40** / 300 | `teacherStudents.downloadStudentReport` |
| `api:student-portrait` ✎ | 30 → **20** / 60 | `teacherStudents.requestStudentPortrait` |
| `api:homework-ai-edit` ✎ | 10 → **20** / 60 | `teacherStudents.requestHomeworkAiEdit` |
| `homework-pdf` ✎ | 30 / 60 | `teacherStudents.downloadHomeworkPdf` only |
| `homework-pdf#student` ★ | 20 / 60 | `studentWork.downloadHomeworkPdf` |
| `api:lesson-checks` ✎ | unchanged | + `board.submitRegion` |
| `api:lesson-plan` ✎ | 10 / 60 | `planner.createLesson` only |
| `api:lesson-plan-participant` ★ | 40 / 60 | `planner.regenerateParticipant` |
| `api:open-lessons` ✗ → `api:open-lesson-create` ★ | 30 → **20** / 60 | `planner.createOpenLesson` |
| `api:lesson-lead` ✗ → `api:open-lesson-lead` ★ | 60 → **30** / 60 | `planner.takeLessonLead`, `releaseLessonLead` |
| `api:lesson-teacher` ★ | 60 / 60 | `planner.setLessonLeaders` |
| `whiteboard-pdf` ★ | 30 / 60 | `board.downloadPdf` |
| `statistics-hours-export` ★ | 10 / 60 | `stats.exportTeacherHours` |
| `api:lesson-call-state` ★ | 60 / 60 | `lessonCalls.getCall` |
| `api:lesson-call-token` ★ | 30 / 60 | `lessonCalls.issueCallToken` |
| `api:lesson-call-moderate` ★ | 60 / 60 | `lessonCalls.moderateCall` |
| `api:lesson-call-report` ★ | 20 / 60 | `lessonCalls.reportCallFailure` |

---

## 3. Error codes

`EndpointErrorCode` gains 26 codes and loses one. `NOT_FOUND_ERROR_CODES` is unchanged.

| Code | HTTP | Method(s) | Dictionary leaf | Note |
|---|---|---|---|---|
| `infoNameTaken` ★ | 409 | `shell.updateProfile` | `settings.notices.infoNameTaken` | |
| `pdfBusy` ★ | 503 | both `downloadHomeworkPdf`, the request of `planner.getHandoutUrl` | `apiCommon.pdfBusy` | `retryAfterSeconds: 60`; «Повторить», never the HTML version; the report keeps `reportsBusy` |
| `dailyLimit` ★ | 429 | `studentWork.startHomeworkCheck` | `apiStudent.homeworkChecks.dailyLimit` | no `retryAfterSeconds`: the control is not locked |
| `cancelHasWork` ★ | 409 | `studentStudy.cancelLessonSignup` | `apiStudent.lessonSignup.cancelHasWork` | |
| `serverBusy` ★ | 503 | `studentWork.uploadHomeworkPhotos`, `submitLessonItem` | `apiStudent.upload.serverBusy` | `retryAfterSeconds: 60` |
| `uploadsInProgress` ★ | 429 | `studentWork.uploadHomeworkPhotos` | `apiStudent.upload.uploadsInProgress` | `retryAfterSeconds: 15` |
| `tooManyHomeworkNumbers` ★ | 400 | `teacherStudents.issueHomework` | `apiPlanner.homeworkIssue.tooManyNumbers` | `params.max = 100` |
| `alreadyStarted` ★ | 409 | `planner.scheduleLesson` | `apiPlanner.lesson.alreadyStarted` | replaces `alreadyClosed` |
| `tooManyNumbers` ★ | 400 | `planner.createLesson` | `apiPlanner.lessons.tooManyNumbers` | `params.max = 40` |
| `tooManyMain` ★ / `tooManyExtra` ★ | 400 | `planner.saveLessonItems` | `apiPlanner.lessonItems.tooManyMain` / `.tooManyExtra` | `params.max = 40` |
| `boardTooManyPixels` ★ | 400 | `board.uploadImage` | `apiCommon.whiteboard.tooManyPixels` | |
| `boardEmptyArea` ★ | 400 | `board.submitRegion` | `apiStudent.lessonSubmissions.boardEmptyArea` | |
| `boardNothingToSubmit` ★ | 409 | same | `apiStudent.lessonSubmissions.boardNothingToSubmit` | |
| `boardBusy` ★ | 503 | same | `apiStudent.lessonSubmissions.boardBusy` | `retryAfterSeconds: 60` |
| `boardSnapshotFailed` ★ | 503 | same | `apiStudent.lessonSubmissions.boardSnapshotFailed` | |
| `lessonCallDisabled` ★ | 409 | `issueCallToken`, `moderateCall`, `reportCallFailure` | `apiCommon.lessonCall.disabled` | |
| `lessonCallLeaderOnly` ★ | 403 | `moderateCall` | `apiCommon.lessonCall.leaderOnly` | an endpoint 403 (R7) |
| `lessonCallNotOpenYet` ★ | 409 | `issueCallToken`, `moderateCall` | `apiCommon.lessonCall.notOpenYet` | |
| `lessonCallUnscheduled` ★ | 409 | same | `apiCommon.lessonCall.unscheduled` | |
| `lessonCallClosed` ★ | 410 | same | `apiCommon.lessonCall.closed` | |
| `lessonCallFull` ★ | 409 | `issueCallToken` | `apiCommon.lessonCall.full` | |
| `lessonCallRemoved` ★ | 409 | `issueCallToken` | `apiCommon.lessonCall.removed` | |
| `lessonCallElsewhere` ★ | 409 | `issueCallToken` | `apiCommon.lessonCall.elsewhere` | |
| `lessonCallNotInCall` ★ | 409 | `moderateCall` | `apiCommon.lessonCall.notInCall` | |
| `lessonCallServerDown` ★ | 503 | `issueCallToken`, `moderateCall` | `apiCommon.lessonCall.serverDown` | no `retryAfterSeconds` |
| `alreadyClosed` ✗ | 409 | — | removed | |

Existing codes in new places: `startsAtInPast` 400 (`createLesson`, `scheduleLesson`, leaf `apiPlanner.lessons.startsAtInPast`);
`rateLimited` 429 (`shell.updateProfile` with `settings.notices.infoRateLimited`, `stats.exportTeacherHours`, all call
methods); `serviceUnavailable` 503 (`content.getTopicConditions`); `uploadRejected` 400 (content of no known format:
`apiStudent.upload.convertFailed`, `params.name`); `invalidData` 400 (a password made from the owner's name).
Changed text only: `internalError` → `connection.serverFailed`, `network` → `connection.offlineAny` (R23).
`rateLimited` of a board write may carry `details.reason: "busy"`.

---

## 4. Screens, routes, dock

### 4.1 Registry (`src/navigation/registry.ts`) — 37 → 40 screens (9 shared, 8 student, 23 staff)

| ScreenId | Roles | Area | Placement | Site route | Change |
|---|---|---|---|---|---|
| `lessonCall.main` ★ | S · T · D | `shared` | `overlay` | `/call/{lessonId}` | new; owner `95-lesson-call §3.8` |
| `board.pdf` ★ | S · T · D | `shared` | `overlay` | `/board/{lessonId}/pdf` | new; owner `95-whiteboard §3.8` |
| `stats.students` ★ | D | `staff` | `tabDetail` of dev-panel (R33) | `/teacher/panel/statistics` | new; owner `95-developer §3.6.2` |
| `board.main` | = | = | = | = | presentation only (R28) |
| everything else | = | = | = | = | params only (§4.3) |

Screens per role: S 17 (9 + 8), T 26 (9 + 17), D 30 (9 + 21). `SECTIONS`, `HOME`, `NAV_SECTIONS`, `SECTION_SEGMENTS`,
`DEVELOPER_PANEL_TABS` are unchanged. `screen-titles.ts` gets the three screens.

### 4.2 Routes

| ScreenId | URL | Lives in | Route file |
|---|---|---|---|
| `lessonCall.main` ★ | `/call/[lessonId]` | root stack, `presentation: "card"`, `animation: "fade"`, `gestureEnabled: false`, inside the `signedIn` guard | ★ `src/app/call/[lessonId].tsx` |
| `board.pdf` ★ | `/board/[lessonId]/pdf` | root stack, `presentation: "card"`, `animation: "fade"` (edge swipe on) | ★ `src/app/board/[lessonId]/pdf.tsx` (next to `board/[lessonId].tsx`) |
| `board.main` ✎ | `/board/[lessonId]` | root stack, `card`, `fade`, `gestureEnabled: false`; no `ModalRouteFrame` | = |
| `shared.fileViewer` ✎ | `/file-viewer` | the same as `board.main` | = |
| `stats.students` ★ | `/developer/panel/statistics/students ?topic ?q` | the panel tab's stack, over `statistics`; the dock stays | ★ `src/app/(developer)/developer/(tabs)/panel/statistics/students.tsx`; in `panel/_layout.tsx` `<Stack.Screen name="statistics/students" options={{ animation: 'default' }} />` |
| `stats.main` ✎ | `/developer/panel/statistics ?period ?from ?to ?sort` | = | reads the new params |
| `shell.settings` ✎ | `/settings ?passwordWeak=1` | = | reads `passwordWeak` |
| `calls.list` ✎ | `/teacher/calls`, `/developer/calls ?studentId ?scope=all` | = | both files read `scope` |

- `SHARED_ROUTES` += `"lessonCall.main": { pattern: "/call/[lessonId]", placement: "overlay" }`, `"board.pdf": { pattern:
  "/board/[lessonId]/pdf", placement: "overlay" }`. `OVERLAY_SEGMENTS` += `"call"`. The dock hides itself on both (neither is
  in `DOCK_SEGMENTS`).
- `DEVELOPER_ROUTES["stats.students"] = { pattern: "/developer/panel/statistics/students", placement: "tabDetail", root:
  "/developer/panel", segment: "/developer/panel/statistics" }` (R33).
- Root layout, inside `LockGate`: `<DockHost>…</DockHost>` then `<CallHost />` then `<ReminderOpener />`.
- Back. Call: history, else `student.lesson` / `planner.lessonBoard`; in a live call «back» minimises, it never hangs up.
  Board PDF: history, else `student.deadlines` / `planner.lessonBoard`. Board: as 94 §4.2.

### 4.3 `ScreenParams` changes

```ts
"lessonCall.main": { lessonId: string };                                              // ★ any non-empty id; the API 404s
"board.pdf": { lessonId: string };                                                    // ★
"stats.students": { topic?: string; q?: string };                                     // ★ neither = «Требуют внимания»
"stats.main": { period?: "week" | "prev-week" | "prev-month" | "custom"; from?: string; to?: string;
                sort?: "checked" | "calls" | "students" | "active" };                 // ✎ month / homework have no param
"calls.list": { studentId?: string; scope?: "all" };                                  // ✎
"shell.settings": { passwordWeak?: true } | undefined;                                // ✎
```

Parsers in `routes.ts`: ✗ `statsPeriodParam`; ★ `statsPeriodParams({ period, from, to })` (a known non-default preset;
`from` / `to` only with `custom` and only valid day keys; `30d` and rubbish → no params); ✎ `teacherSortParam` (unknown,
`lessons`, `homework` → undefined); ★ `callsScopeParam` (`"all"` or undefined); ★ `passwordWeakParam` (`"1"` → true).
`parseAppLink` accepts `calls.list { scope }`, `board.pdf`, `lessonCall.main`, `stats.main` with the new params,
`stats.students`.

★ `src/navigation/pending-link.ts`: the path of a `/call/<id>` link that opened the app while signed out, in memory only,
through `safeCallNextPath`; opened after sign-in, and it wins over the weak-password settings (shell §2.3).

### 4.4 `NavTarget` (`src/api/types/shared.ts`)

```ts
export type NavTarget =
  /* …the targets of today, with these changes… */
  | { screen: "calls.list"; studentId: string }
  | { screen: "calls.list"; scope: "all" }                                             // ★ the summary reminder
  | { screen: "board.pdf"; lessonId: string }                                          // ★ whiteboard-pdf
  | { screen: "lessonCall.main"; lessonId: string }                                    // ★ a call link
  | { screen: "stats.main"; period?: "week" | "prev-week" | "prev-month" | "custom"; from?: string; to?: string;
      sort?: "checked" | "calls" | "students" | "active" }                             // ✎
  | { screen: "stats.students"; topic?: string; q?: string };                          // ★
```

### 4.5 `resolveHrefTarget` (`src/navigation/targets.ts`)

| Site path | Target |
|---|---|
| `/{teacher\|developer}/calls?studentId=…` | `calls.list { studentId }` (as now; wins over `scope`) |
| `/{teacher\|developer}/calls?scope=all` ★ | `calls.list { scope: "all" }`; a bare `/calls` stays null |
| `/board/{id}/pdf` ★ | `board.pdf { lessonId }`, every role; `/board/{id}` stays null |
| `/call/{id}` ★ | `lessonCall.main { lessonId }`, every role |
| `/{teacher\|developer}/panel/statistics?period=&from=&to=&sort=` ✎ | `stats.main` with the parsed params |
| the same with `q`, `topic` or `filter=attention` ★ | `stats.students { q? , topic? }`; precedence `q` > `topic` > `filter` |
| `/developer/statistics` (legacy) | `stats.main` without params |

The first segment of a path selects the resolver: `student`, `teacher` / `developer`, ★ `board`, ★ `call`.

### 4.6 Dock

Unchanged for every role (94 §4.6). No dock on `/board/…`, `/call/…`. The floating call window stands above the dock and
uses `useDockFrame()` (R4). While it is open and not collapsed, `Screen` gets its height + 8 of extra bottom room
(`setFloatingInset`), except on the board, on a tablet page of panels (`scroll={false}`) and under a pinned footer: there
the window is dragged aside or folded (lesson-call §3.9.3).

---

## 5. Realtime, notifications, polling

- **Shell stream**: no new `DashboardRealtimeEvent` kind; none for calls. `planRefresh` (R35): `null` → the keys are only
  marked stale; a plan → one refresh after `max(now + delayMs, lastRefresh + minGapMs)`. After a gap everything the role
  shows is read once after `reconnectRefreshDelay(pathname)`; 300 ms after the return to the app. The student's bell:
  1.5 s after every event; the staff bell: only after a gap and on the return. A background read that fails with
  `network` / `503` over shown data is silent and repeated after 3, 6, 12, 30 s (shell §2.6).
- **New emissions**: `deleteLesson` → + `lesson-activity` for leaders and participants (R39); `deleteStudent` → one
  `lesson-activity` per leader of a deleted lesson, `schedule-changed`, `students-changed`; the first presence mark, a
  hand-in without a check and a reopened number → `lesson-activity`. `STAFF_SCHEDULE_KEYS` += `planner.getPlatformSchedule`.
- **Board stream**: `closed { reason }` (the first reason stays), ★ `moved`; `ctx.board.recheck(lessonId)` after
  `setLessonLeaders`, `takeLessonLead`, `releaseLessonLead`, `cancelLessonSignup`; a stream whose session is gone →
  `noAccess`. The retry of a refused handshake stays 5 s.
- **The call has no stream**: `getCall` is polled every 10 s while the button or the page is on screen and the phase is
  open; a timer re-reads at `opensAt` / `closesAt`. After leaving, `people` loses the viewer at once and the key is read
  again 4 s later. Media events (someone joins, speaks, shares the screen) come from the engine, in the mock from the
  scripted room on the mock clock (lesson-call §3.5.7).
- **Call hooks** (`ctx.lessonCalls`): `close(lessonId)` from `finishLesson` and `ctx.cascade.deleteLesson`;
  `sync(lessonId)` from `scheduleLesson`, at `closesAt` and by the `callSweep` job (60 s of mock time while a room has
  people); `removeUser(userId)` from a password change, a reset and an account deletion.
- **Notifications**: `whiteboard-pdf` (href `/board/{lessonId}/pdf`) when a closed board's PDF is saved;
  `lesson-cancelled` `variant: "assigned"` (href `/student/deadlines`); `parent_call_due` as one summary (href
  `/developer/calls?scope=all`, params `{ count, overdue }`), at most one unread. The phone's own parent-call reminder is
  one per Moscow day at 10:00 (`calls:<day>:due`). A call sends no notification.
- **Journal**: new actions `lesson.call_failed` / `.call_remove` / `.call_allow` (lesson-call §3.5.5),
  `profile.name_change`, `student.deleted_with_lessons`; unknown logins are written masked.

---

## 6. Area ownership (implementation map)

| Area | Screens and components | Mock | i18n (`m.*`) | Tests |
|---|---|---|---|---|
| shell (WP-9) | `src/screens/shell/**` | `members/shell.ts` | `common.ts`, `shell.ts` | `mock-shell`, `shell-*`, `nav-*` |
| student | `src/screens/student/**`, `src/components/photo-crop/**` | `members/student-study.ts`, `members/student-homework-lesson.ts` | `student.ts`, `student-work.ts` | `student-*`, `mock-student-*` |
| teacher-students + calls | `src/screens/teacher/**`, `src/screens/calls/**` | `members/teacher-students.ts`, `members/calls.ts`, ★ `rules/student-delete.ts` | `teacher.ts`, `calls.ts` | `teacher-*`, `calls-*`, `mock-teacher-*`, `mock-calls`, ★ `mock-student-delete` |
| planner | `src/screens/planner/**` | `members/planner.ts`, ★ `rules/lesson-signature.ts` | `planner.ts` | `planner-*`, `mock-planner-*` |
| board | `src/screens/board/**`, ★ `src/services/board-region/**` | `members/board.ts`, `rules/board.ts`, `rules/board-script.ts`, ★ `rules/board-identify.ts` | `board.ts` | `board-*`, `whiteboard-*`, `mock-board-*` |
| developer + stats + content | `src/screens/{developer,stats,content}/**` | `members/{developer,developer-accounts,stats,content}.ts`, `rules/server-monitor.ts`, ★ `rules/statistics.ts` | `developer.ts`, `accounts.ts`, `stats.ts`, `content.ts` | `developer-*`, `stats-*`, `content-*`, `mock-{accounts,developer,stats,content}*` |
| **lesson-call** ★ | ★ `src/screens/lesson-call/**`, ★ `src/services/call/**`, ★ `src/components/lesson-call-button/**`, ★ `src/providers/call-provider.tsx`, the «Video call» section of `DemoDataScreen.tsx` | ★ `members/lesson-calls.ts`, ★ `rules/lesson-call.ts`, ★ `rules/lesson-call-script.ts` | ★ `lesson-call.ts` | ★ `lesson-call*`, `call-*`, `camera-loan`, `mock-lesson-call*` |

Shared (changed only in §7, not forked by an area): `src/api/**`, `src/domain/**` except the area-only files of §7 WP-3,
`src/mock/{store,fixtures}/**`, `src/mock/{context,MockApiClient,controls,testing,assets}.ts`, the other `src/mock/rules/**`
(`lesson-submission.ts`, `lesson-finalize.ts`, `rate-limit.ts`, `notifications.ts`, `homework-issue.ts` …),
`src/navigation/**`, `src/app/**`, `src/ui/**`, `src/components/**` except the folders above, `src/services/**` except the two
above, `scripts/**`, `docs/**`, `CLAUDE.md`.

The rows with «Доска» and the call are placed by the **student** and **planner** areas (their own screens); the
lesson-call area owns what `useLessonHeaderActions` draws for the call. `members/developer.ts` gives the panel
`ctx.lessonCalls.running()`; the settings form and the tile are the developer area's.

---

## 7. Work packages (dependency order)

**Not in any package** (the lens and the launch screen, commit `526c5ac`, and the visual check are the orchestrator's):
`src/ui/glass/**`, `src/navigation/dock.tsx`, `src/ui/segmented.tsx`, `src/ui/switch.tsx`,
`src/screens/shell/LaunchScreen.tsx`, `src/providers/app-providers.tsx`, the splash block of `app.json`,
`scripts/build-icons.mjs`, `tests/visual/**` (except a line per new screen in `screens.mjs`, R44).

Order: WP-1 + WP-2 (one gate) → WP-3 → WP-4 → WP-5 → WP-6 → WP-7 → WP-8 → WP-9 → WP-10 → areas in parallel. WP-6 and WP-7
may run next to WP-4 / WP-5 (different folders). Every gate: `npm run typecheck`, `npm run lint`, `TZ=Europe/Moscow npm run
test`; after WP-8 also `npm run export:web`. Placeholders as in 94: `<SyncPlaceholderScreen screen=… />` with
`// SYNC-TODO(<area>)`; a method not written yet rejects `notImplemented` 501; a required DTO field without its rule gets a
neutral value (`null`, `false`, `[]`, `0`) with the same comment.

### WP-1 — Dictionaries resync and compile breaks

- `npm run sync:i18n -- /home/user/web_shetya` (20 files, 17 changed, 3 new: `call.ts`, `client-ru.ts`, `client-en.ts`); the
  script needs no change. `src/i18n/get-dictionary.ts`: R25.
- Smallest change per break:

| Where | Change | List |
|---|---|---|
| `members/planner.ts`, `tests/mock-planner-lessons.test.ts` | `alreadyClosed` → `alreadyStarted` (the rule itself: planner area) | lessons §1.6 |
| `src/screens/planner/**` (`PlannerLessonsScreen`, `PlannerLessonBoardScreen`, `lessons/leaders-sheet`, `use-participant-caption`; the draft's delete label in `PlannerDraftBoardScreen`) | the replacement keys; layouts stay | lessons §1.6 |
| `src/screens/board/**` | delete the text tool: `board-text-sheet.tsx`, `board-text-width.ts`, the `text` branches of `board-pointer`, `board-room`, `board-selection-bar`, `board-islands`; `banners.closedNow` → `banners.closed.expired` until the reason exists; `conditions.noSource` → `noCondition`; the clear dialog's cancel → `topics.widgets.confirm.cancel` | whiteboard R1, R3 |
| `src/screens/teacher/card/{homework-head,lessons-tab}.tsx`, `students/delete-student-dialog.tsx` | `pdfTasks` / `pdfAnswers`, `composeHint`, `studentsManager.*` | teacher-students §1 |
| `src/screens/student/study/schedule-lesson-sheet.tsx` | `BUSY` keeps `signUp`, `requestJoin` | student §2.6.2 |
| `src/screens/content/browse/topic-row.tsx` | `plural(locale, n, topics.list.studentsForms)` | developer §1 |
| `src/screens/developer/panel/settings-form.ts` | `SettingsText` = the keys whose value is a string | developer §1 |

- `src/i18n/mobile/common.ts`: ✗ `errors.network`, `errors.internalError` with their users (shell §2.5 list, without
  `LaunchScreen.tsx`); `shell.ts` `launch.failedBody` = the text of `connection.offlineAny` (R23); `teacher.ts` ✗
  `assign.conditionsFailed`; `board.ts` ✗ `a11y.textSize`. `src/mock/rules/errors.ts`: `network()`, `internal()`.
- Expectations that change with the texts: shell §6.3.

### WP-2 — API contract (same gate as WP-1)

- `src/domain/lesson-call.ts` ★ and the re-ports of `src/domain/solution-photo-format.ts` and `src/domain/whiteboard.ts` come
  first: the API types re-export from them, and `whiteboard.ts` imports `readImageSize`. The scripted participant's `text` scene
  becomes a `walk` (`// SYNC-TODO(board)`: the card scene), because a free text is no longer a valid op; the samples in
  `tests/{whiteboard,whiteboard-select,mock-board-*}.test.ts` follow.
- `src/api/types/**`, `src/api/client.ts`: §2, §3. `ScreenId` and `NavTarget` (§4) wait for WP-6: `Record<ScreenId, …>` needs the
  registry. New limiter scope names are used at once in `members/planner.ts` (`api:open-lesson-create`,
  `api:open-lesson-lead`, `api:lesson-teacher`, `api:lesson-plan-participant`; `tests/mock-planner-lessons.test.ts:583` asserts
  the old rule) and in `members/student-homework-lesson.ts` (`homework-pdf#student`).
- Statistics go in one step, because the old page compiles against neither the dictionary nor the types: ★
  `src/domain/stats-period.ts`, re-port of `src/domain/platform-statistics.ts` (developer §3.7) with their tests;
  `members/stats.ts` → three `notImplemented` methods; `StatsMainScreen.tsx` → placeholder; delete `src/screens/stats/{logic.ts,
  parts/**}`, `tests/{stats-logic,mock-stats}.test.ts` (the developer area writes them anew); the default sort in `routes.ts` and
  `targets.ts` is `homework`.
- `tests/contract-drift.test.ts`: 12 members, 134 methods.

### WP-3 — Shared domain ports (`src/domain/**`, pure, 1:1, with the site's tests)

New. «index» = re-exported from `src/domain/index.ts`; the others are imported by path.

| File | Exports in | index |
|---|---|---|
| ★ `storable.ts` | shell §2.18 | yes |
| ★ `session-lifetime.ts`, `dashboard-refresh.ts`, `topic-conditions.ts` | shell §2.1, §2.8, §2.9 | — |
| ★ `latex-inline.ts` | shell §2.13.3 (replaces the two copies in `student/work/logic.ts`, `teacher/card/review-logic.ts`) | yes |
| ★ `repeat-guard.ts`, ★ `homework-repeat.ts` (+ `MAX_HOMEWORK_NUMBERS`, pinned to `LIMITS.homeworkMaxNumbers` in `contract-drift.test.ts`) | teacher-students §3.4 | yes |
| ★ `retry-until-done.ts` | student §3.5 (with `{ waitMs }`) | — |
| ★ `ai-personal-limits.ts`, ★ `reference-answer-leak.ts` | student §3.5 | — |
| ★ `lesson-list.ts`, `schedule-address.ts`, `plan-items-limit.ts`, `lesson-starts-at.ts`, `lesson-pending-marks.ts`, `lesson-pdf-name.ts` | lessons §3.4 (`isStorableDate` from `./storable`, R17) | — |
| ★ `lesson-call-view.ts`, `lesson-call-link.ts`, `lesson-call-demo.ts` [MOBILE] | lesson-call §3.7, §3.5.7 | — |
| ★ `site-host.ts` | `SITE_HOST`, moved from `src/screens/teacher/students/` | — |

Re-ports and additions (each with the callers its new signature breaks, R41):

| File | Change (section) |
|---|---|
| `password-policy.ts`, `text.ts`, `account-validation.ts` | owner of a password, `normalizePersonName`, `personNameKey` (shell §2.3, §2.4) |
| `notification-text.ts` | summary, assigned lesson, `whiteboard-pdf` (shell §2.7) |
| `parent-call-state.ts` | `compareParentCallUrgency`, `pickParentCallPage`, `summarizeDueParentCalls`, `PARENT_CALL_NOTIFICATION_TYPE`; ✗ `shouldCreateParentCallNotification`; Moscow midnights |
| `stable-list.ts` | `keepSeenRows`, `keepFirstSeenGroup` keeps the place; ✗ `keepFirstSeenOrder`, `rememberOrder` — together with `useSeenRows` of WP-7 and the one call in `CallsListScreen.tsx` |
| `latex-line-items.ts` | `splitInlineMath`, `withMark` (shell §2.13.2) |
| `lesson-live.ts` | one port for student, lessons, teacher-students and the mock (student §3.5 = lessons §3.4) |
| `lesson-status.ts` | `canRescheduleLesson` |
| `lesson-plan.ts` | `keepUnseenNumbers`, `PlannedItemFact`, `plannedItemEffect` |
| `homework-plan.ts` | `normalizeHomeworkParams` refuses years outside 2000–2100 (lessons §7.2) |
| `progress-policy.ts` | `statusBeforeLesson` (R16); `tests/domain-progress-policy.test.ts`, `mock-rules`, every test that clears a result |
| `homework-attention.ts` | `sortHomeworksForStudent` |
| `solution-check-{student-view,parse,error-text}.ts`, `check-queue-state.ts` | student §3.5 |
| `solution-photo-format.ts` | `extensionByContent`, `splitBySize`, `realFormatOf` [MOBILE], the stricter `readImageSize` (student, whiteboard C9) |
| `student-list.ts`, `student-overview.ts`, `student-row-details.ts`, `teacher-attention.ts` | teacher-students §3.4 |

Area-only (created or re-ported by the area): planner — `lesson-class-overview.ts`, `lesson-live-panel.ts`; board —
`whiteboard-budget.ts`, `whiteboard-sync.ts`, `whiteboard-region.ts`; developer — `teacher-hours.ts`, `teacher-hours-export.ts`,
`topic-progress.ts`, `xlsx.ts`, `photo-retention.ts`, `topic-import.ts`, `journal-export.ts`, `ai-pricing.ts`, `server-health.ts`.

### WP-4 — Mock core (`src/mock/**` except fixtures and area members)

- `store/{schema,store,cascade}.ts`: `Lesson.goneAttendance`, `LessonParticipant.callRemovedAt`, `boardItems.imageBytes`, ★
  table `boardPdfs` (unique `lessonId`; `deleteLesson` deletes its row), `MockJobKind` += `"callSweep"`.
- `rules/auth.ts` (sliding term, 20 sessions, own expired ones), `rules/errors.ts` (★ `pdfBusy()`),
  `rules/realtime.ts` (`reconnectDelay`, `random = () => 0.5`), `rules/jobs.ts` (`callSweepMs: 60_000`, `boardSnapshotMs: 900`,
  `boardIdentifyMs: 1500`, `CALL_SWEEP_REF`).
- `rules/rate-limit.ts`:

  ```ts
  refundSliding(scope: string, identifier: string): void;
  takeStudentAiSlot(kind: "homework" | "lesson", studentId: string): "ok" | "limit";
  releaseStudentAiSlot(kind: "homework" | "lesson", studentId: string): void;
  takeTeacherPlanSlots(teacherId: string, count: number): "ok" | "limit";
  releaseTeacherPlanSlots(teacherId: string, count: number): void;
  resetPersonalShares(): void;                                    // the panel's «Сбросить лимиты ИИ»
  ```
- `rules/lesson-finalize.ts`: `markPresence`, `notePresence` (R12), R15.
- ★ `rules/lesson-submission.ts` (R13; the body of today's `submitLessonItem` after the photo checks, plus student M5–M8,
  M10, M12, M17):

  ```ts
  export interface MockLessonSubmissions {
    acceptLessonItemSubmission(input: {
      user: MockUser; lessonId?: string; itemId: string; photos: readonly FileUpload[];
      /** The caller's content check; runs where the site stores the files: after the item's rules, before «one active submission». */
      beforeStore?: () => void;
    }): { submission: LessonItemSubmission; number: string; checked: boolean };   // checked: false = no AI left
    reopenResubmittedItem(input: { itemId: string; submittedAt: IsoDateTime; unchecked?: boolean }): boolean;
    wasMarkedAfterSubmission(input: { itemId: string; submittedAt: IsoDateTime }): boolean;
    wasMarkedNotSolved(itemId: string): boolean;
    /** Every way to FAILED (before the model, no verdict, lost check, the developer's unfreeze): frees the slots, reopens. */
    failSubmission(submissionId: string, error: string): void;
    /** The one projection a student receives (M12); used by the student member and by `board.submitRegion`. */
    toStudentDto(submission: LessonItemSubmission): LessonSubmissionDto;
  }
  ```
- `rules/homework-issue.ts`: 100 numbers, `findRepeatedHomework` (`repeated: true`: no notification, event or row).
- `rules/notifications.ts`: the summary and its refresh (shell §2.7), `lessonCancelled` with the variant (R39), ★
  `whiteboardPdf(studentIds, lesson, until)`, the stuck-check alert without queued checks.
- `rules/board.ts` (interface only; bodies by the board area): `forget(lessonId, change: "cancelled" | "moved")`, `recheck`,
  `region`, `snapshotRegion`, `pdfUntil` (→ null), `downloadPdf` (→ `notImplemented`); deps + `notify`, `notePresence`,
  `renderRegion`. ★ `rules/lesson-call.ts`: the `MockLessonCalls` interface (lesson-call §3.5) with a neutral
  implementation (`view` → null, `running` → `{ calls: 0, people: 0 }`, hooks do nothing).
- `context.ts`: ★ `submissions`, ★ `lessonCalls`, ★ `brokenFormulas(value): string[]` (R18); order of creation: lessons →
  board → lessonCalls → submissions; `cascade.deleteLesson` → `board.forget(id, "cancelled")` + `lessonCalls.close(id)`.
- `controls.ts`: `videoServer`, `callScript`, `callCrowd`, `callNextJoin`, `callDevices`; `MockControlActions.callEvent(event:
  MockCallEvent): boolean`; `ForcedError` += `"pdfBusy"`.
- `MockApiClient.ts`: the `lessonCalls` member (stub `members/lesson-calls.ts`), options `renderBoardRegion?`,
  `findBrokenFormulas?`, `storableText` over plain arguments, the forced `pdfBusy`, call rooms on dispose / re-seed.
- Members, mechanical: new required fields (list: §2.2) get their value when it is a one-line query, else the neutral one;
  `planner.finishLesson` / `scheduleLesson` / password and deletion members call the hooks of §5.
- Tests: `mock-shell` (session, login limits, summary), `mock-rules`, ★ `mock-lesson-submissions.test.ts` (acceptance,
  reopening, shares; student §6), `mock-purity` unchanged.

### WP-5 — Fixtures, revision 8 (one author)

| File | Rows |
|---|---|
| `ids.ts`, `people.ts`, `personas.ts` | ★ `usr_egor2` «Егор Лебедев» (`lebedev.egor2@example.com`, 12 days, nobody's favorite); Лев's password `lev-2026`, persona 18; notes of Илья (17 notifications), Полина, Артём, Кирилл, Анна (call open) |
| `builder.ts` | `goneAttendance: []`, `callRemovedAt: null` on every row; `error` kept on a DONE submission |
| `lessons.ts` | `les_live`: Полина `010209` unchecked (student F2), Артём `010206` UNCERTAIN + the teacher's mark (F3); `les_held_coled`: Саша's unchecked item (teacher-students F3); ★ `les_live_igor`, `les_dev_lead` (R11); ★ `les_prev_open`, `les_prev_igor`, `les_prev_anna`, `les_unmarked`, `les_dev_held` (developer §3.4) |
| `content.ts`, `progress.ts` | ★ `TOPIC.exp` `top_exp` with eight six-digit numbers and the marks of developer §3.4; topics 7 → 8, numbers 79 → 87. No new broken formula (R43) |
| `homeworks.ts` | student F4 (`hw_ilya_overdue` 118, a formula), F5 (`hw_dasha_first`), teacher-students F4 (a long `;` answer with a formula) |
| `boards.ts` | ✗ `wb_live_formula`; ★ `wb_live_card_010205`, `wb_live_polina_work1`, `wb_live_polina_work2`; ★ `boardPdfs` for `les_open_past`, `les_g_unfinalized` (R27) |
| `notifications.ts` | `lesson-cancelled` assigned (Илья), `whiteboard-pdf` ×5 (whiteboard §3.7); the three old `parent_call_due` rows stay |
| `journal.ts` | site defaults of the four new settings (R8), the seeded mode in `index.ts`; rows `profile.name_change`, a masked failed login, `solution.check` on `gpt-6.2-sol`, four `lesson.call_*` on `les_g4` (lesson-call §3.11, the only ones) |
| `monitor.ts` | `eventLoopMaxMs`, one freeze of 2 600 ms |
| `index.ts`, `coverage.ts` | `FIXTURES_REVISION = 8`; the coverage rows of all seven files |

Then recount what other areas pin: `mock-fixtures`, `mock-content`, `mock-teacher-students*`, `mock-planner-*`, `mock-student-*`.

### WP-6 — Navigation and routes

- `ScreenId`, `NavTarget` (`src/api/types/shared.ts`), `registry.ts`, `routes.ts` (table comment, `RouteDefinition.segment`,
  params, parsers, `planNavigation`), `targets.ts`, `screen-titles.ts`: §4. `navigate.ts`: the overlay rule of R28.
- ★ `pending-link.ts`; ★ `dock-frame.ts` (`dockFrame({ role, segment, keyboardUp, bottomInset, tablet, sizes, space }): { shown:
  boolean; inset: number }` from theme metrics, and the hook over it).
- Route files of §4.2: `board/[lessonId]/pdf.tsx`, `call/[lessonId].tsx`, `panel/statistics/students.tsx` render
  `BoardPdfScreen`, `LessonCallScreen`, `StatsStudentsScreen` (placeholders); `settings.tsx`, both `calls.tsx`,
  `panel/statistics.tsx`, `panel/_layout.tsx` read / register the new things. `_layout.tsx` is WP-8's.
- Tests: `shell-routes` (every pattern has a file, round trips, `30d` and `sort=lessons` ignored), `nav-targets` (§4.5, 9 +
  8 / 9 + 17 / 9 + 21), `stats-route-params`; ★ `dock-frame.test.ts`; `native-tests/navigation-state` — a board PDF opened
  from the bell: back returns to the screen under the sheet.

### WP-7 — Shared UI, components, services

- `scripts/build-lucide-icons.mjs`: the ten icons of R24, ✗ `type`; regenerate.
- `src/ui`: `icon-button.tsx` `loading`; `bottom-sheet.tsx` `scrimGuardMs?` (0), `dialog.tsx` passes 400; `error-state.tsx`
  `note?`; `dock-inset.tsx` `setFloatingInset(height: number): void` + `useFloatingInset()`, added by `screen.tsx`.
- `src/components/action-sheet`: `reason?` (a disabled row does not close the sheet; its reason is not dimmed), the
  hairline, ★ `MoreButton({ name?, label?, busy?, onPress, testID })`.
- `src/components/math`: the source chip for a formula KaTeX cannot read, marks, `parseInlineLine` over `splitInlineMath`, ★
  `math-inline-text.tsx`, ★ `latex-formulas.ts`, ★ `board-card-math.tsx` with its one use in `board-canvas.tsx`; ✗
  `board-math-text.tsx`, `renderBoardTextHtml`, `buildBoardTextDocument`, `src/domain/whiteboard-text.ts` and their tests.
- ★ `src/components/disclosure-row/` (moved from `src/screens/teacher/card/`, + `busy?`); `stable-list` (★ `useSeenRows`, ✗
  `useStableOrder`); `lesson-number-picker` (`remaining?`, ★ `TopicConditionsNotice`), `number-select-card`; `month-calendar.tsx`
  (`onDayPanelLayout?`); `load-failure` (★ `refreshFailureOf`); `lessons/{handout-file,use-handout}.ts` (lessons §2.10,
  `pdfBusy` without the print version); `files/{photo-grid,photo-thumb}.tsx` (`failed`).
- `src/services`: ★ `query/background-retry.ts` + `refresh-queries.ts`; `query/persist-policy.ts` (R40);
  `realtime/{use-realtime-bridge,invalidation}.ts` (R35); `notifications/reminders.ts` (one call reminder a day);
  `photos/{photo-picker,pick-result}.ts` (no batch refusal, `unreadable?`); ★ `files/downloaded-file.ts` + `.web.ts`
  (`downloadedFileUri`, replaces `developer/panel/journal-export-file*`), `files/file-names.ts` (.xlsx),
  `files/mock-print-html.ts` (the lesson's date).
- `src/providers/services.ts`: the hook `findBrokenFormulas`.
- Tests: `math-parse`, `math-html`, ★ `math-broken-formulas`, `shell-services`, `shell-query-client`, `theme` (contrast),
  `lesson-number-picker-logic`, `photo-encoding`, ★ `services-downloaded-file`; `native-tests` for the scrim guard.

### WP-8 — The call's foundation (dependency, host, root layout)

1. `EXPO_OFFLINE=1 npx expo install expo-camera` → `~58.0.14`, the only new dependency (in Expo Go).
2. `app.json`: plugin `["expo-camera", { "cameraPermission": <ru>, "microphonePermission": false, "recordAudioAndroid": false,
   "barcodeScannerEnabled": false }]`; `blockedPermissions: RECORD_AUDIO` stays; no `NSMicrophoneUsageDescription`. One camera text
   in `NSCameraUsageDescription`, the `expo-image-picker` plugin, the new plugin and `locales/{ru,en}.json`:
   - ru «Камера нужна, чтобы сфотографировать решение и показать тетрадь на видеозвонке занятия.»
   - en «The camera is used to photograph a solution and to show your notebook on the lesson's video call.»
3. ★ `src/services/camera/index.ts` (`registerCameraHolder`, `borrowCamera`); `photo-picker.ts` borrows the camera around
   `launchCameraAsync` and gives it back 150 ms after the picker has gone (lesson-call §3.4.5).
4. ★ `src/services/call/types.ts` (lesson-call §3.4.2) and `index.ts`; `AppRuntime.createCallEngine(input: { lessonId: string; role:
   LessonCallRole }): CallEngine` in `src/providers/services.ts` (throws until the area lands).
5. ★ `src/providers/call-provider.tsx`: `LessonCallProvider`, `useLessonCall(): LessonCallValue` (lesson-call §3.8.3), exported from
   `src/providers/index.ts`; without a call it does nothing.
6. ★ `src/screens/lesson-call/{LessonCallScreen,CallHost}.tsx`, `index.ts`: a placeholder and a host that renders `null`.
7. ★ `src/components/lesson-call-button/`:

   ```ts
   export type LessonCallButtonProps = { lessonId: string; title: string; call: LessonCallView | null; serverOffsetMs: number };
   /** The header's `aside`: «Доска» · «Видеозвонок» (· a third action on a tablet). A hook: null when there is nothing. */
   export function useLessonHeaderActions(input: {
     board: ReactElement | null; call: LessonCallButtonProps | null; trailing?: ReactElement | null; size?: "sm" | "md"; testID?: string;
   }): ReactElement | null;
   ```

   In this package it lays out `board` and `trailing`; the state table of the button (`logic.ts`, lesson-call §3.10.1) and
   the 10 s poll are the area's.
8. `src/app/_layout.tsx`: `<LessonCallProvider>` around `<RootNavigator />`; `<CallHost />` after `</DockHost>`; the screens
   `call/[lessonId]`, `board/[lessonId]/pdf`; `board/[lessonId]` and `file-viewer` as cards (R28). `src/app/board/[lessonId].tsx`,
   `file-viewer.tsx` drop `ModalRouteFrame`; `BoardScreen.tsx` and `board-room.tsx` read `useSafeAreaInsets()` (the file
   viewer already does).
9. ★ `src/i18n/mobile/lesson-call.ts` (lesson-call §3.6), registered as `lessonCall` in `index.ts`.
10. Tests: ★ `app-config-camera.test.ts`, ★ `camera-loan.test.ts`; `native-tests/support/setup-env.ts` gets a fake of `expo-camera`.
    Look once at the board and the file viewer on the web export: nothing may move, offline strip included.

### WP-9 — Shell screens

`src/screens/shell/**`, `members/shell.ts`, `src/providers/{session-provider,shell-effects}.tsx` by shell §2 and §5: sessions and login
limits, `LoginScreen` (keeps the password on `network`, minutes ≤ 60), the weak password over the role's home, the name
rules of the profile, `RouteErrorBoundary` (second crash within 60 s) and `RootErrorBoundary`, the number search, the bell,
`DemoDataScreen` (`videoServer`, `pdfBusy`; the «Video call» section is the lesson-call area's). Tests: shell §6.

### WP-10 — Documents

- `docs/design/glass-over-paper.md`: §1a — the login of a full namesake may be a caption, an empty line is never a hint; §2 —
  sanctioned colours: the lesson board's signals (idle yellow, alarm red, the mint «в классе» dot), statistics (trends,
  reasons, «Застряли», «Не засчитано»), the call's dark field, its white «off» button and the connection dot; §5 — `/call`
  without the dock, the floating window above it; §6 — icons; §7 — recipes «Видеозвонок», «Статистика» (new), the four-line
  class row, the «⋯» rule; nine board tools.
- `CLAUDE.md`: precedence line (96 > 95-* > 94 …), 12 members / 134 methods, 40 screens, the area lesson-call, `/call/[lessonId]`
  and the cards, the two exceptions to «never auto-retry», «⋯», empty places, connection words, `FIXTURES_REVISION` 8,
  `expo-camera`.
- `docs/foundation.md`: section «Sync of 23.12.2026 (96)»: members, `ctx.submissions`, `ctx.lessonCalls`, personal shares, the
  engine seam, the camera loan, `CallHost`, new shared components and services.

### Areas (parallel, after WP-10; each by its `95` file, inside its folders of §6)

1. **student** — order and «Все ДЗ» on the home, photo batches (★ `work/photo-batch.ts`; since round 5 `src/services/unsent-photos`), the hand-in without the AI, `joinLesson`
   repeats, «PDF доски» in the lesson sheet (opens `board.pdf`), `cancelHasWork`, the day panel, the note on background,
   the crop shield; the header row through `useLessonHeaderActions`. Mock: student M1–M4, M8, M11, M12, M14, M18.
2. **teacher-students + calls** — portions and seen rows of «Звонки», namesakes, attention without a check, «⋯» of the
   homework head and the lessons tab, past lessons, deletion facts, the limits of the picker. Mock: §3.5, ★ `student-delete.ts`.
3. **planner** — portions and «Прошедшие занятия», the lesson board (clock, class rows, one state action, «Решение», the
   finish dialog of lessons §7.3), the developer's calendar, `known` numbers, signature. Mock: §3.5 rules 1–10, 12–16, R39.
4. **board** — «Сдать» with ★ `services/board-region` (hook `renderBoardRegion` wired in `src/providers/services.ts`), the PDF
   screen, reasons and `moved`, the budget, the laser, outlined hits, growing pauses.
5. **developer + stats + content** — the statistics page and `stats.students` (R33), the Excel file, settings with the retention
   question and the calls group, broadcast by login, the monitor's video row, broken formulas, «⋯» of the number and the topic.
6. **lesson-call** — engine (`base-engine`, `demo-engine`, own camera), the room and its script, `CallHost`, the check, the stage,
   the window, `LessonCallButton`, the resume chip, the «Video call» section, the two drawn pictures
   (`scripts/build-mock-files.mjs`, run it alone: the script is shared). On the owner's iPhone, by hand: the camera and its
   flip, a solution photo during a call, minimising without a camera restart, the window over the board.

After the last area: the whole suite, `npm run test:native`, `npm run test:visual` (R44), one look at every new screen on a
phone (390 and 360) and a tablet, light and dark.

---

## 8. Corrections written into the 95 files

| File | Note |
|---|---|
| `95-sync-student.md` | R1, R2: no slot for the call, the row is not two halves. R5: `ActiveLessonDto.call`. R13: acceptance and projection are `ctx.submissions`. R19: `parseInlineLine` stays. R23: `connection.serverFailed` is used. R27: F7 is `les_open_past`. R43: F6 is not needed |
| `95-sync-teacher-students.md` | R17: `MAX_HOMEWORK_NUMBERS` lives in the domain, `LIMITS` holds a copy. R22: the empty-line rule is platform-wide. R34: `scope?: "all"` |
| `95-sync-lessons.md` | R1–R3: no slot, no halves, the call button is always `outline`. R5: `LessonBoardModel.call`, no `hasCall` field. R11: three students. R13: no `lesson-item-reopen.ts`. R17: `isStorableDate` in `storable.ts`. R19: `MathInlineText`. R39: `lesson-activity` on delete |
| `95-sync-whiteboard.md` | R12: `notePresence`, not `markLessonPresence`. R13: `acceptLessonItemSubmission`. R28: `board.pdf` is a card. R29: Q1 is answered |
| `95-sync-developer.md` | R8: defaults are the site's, the mode is seeded. R9: `videoServer` is agreed. R18: `latex-formulas.ts` stays in components, the mock gets a hook. R33: root and push of `stats.students` |
| `95-sync-shell.md` | R21: no «⋯» for a student's sign-up. R22: the lessons list keeps its short line. R23: `launch.failedBody` stays, `LaunchScreen.tsx` untouched. R24: icons. R39: `lessonCancelled` has two arguments. R44: the visual check exists |
| `95-sync-lesson-call.md` | R4: the provider is mounted in the root layout, the dock's place comes from `dock-frame.ts`. R5: the board clock is 15 s. R10: Игорь is not in the room of `les_live`. R2: the row is `useLessonHeaderActions`. R28: overlays close a transparent sheet first |

---

## 9. Owner questions

None is open: nothing below blocks the work. The one question of the area files (whiteboard Q1) was answered by the
owner on 22.12.2026 (R29).

Choices made here that the owner will meet on his phone, in case he wants them otherwise:

1. A tap on «Видеозвонок» opens a page of its own; the site unfolds the call on the lesson page. Leaving that page keeps
   the call in a small window over every screen, the board included (R1).
2. The check before a call says «Демо: участники показаны, звука нет». The line goes away with the real connection.
3. The phone stays upright in a call. A lying picture is turned with «Повернуть», like on the site.
4. The statistics open on the current month, and their Excel file goes to the system share sheet.
