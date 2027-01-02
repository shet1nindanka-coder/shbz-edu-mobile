# CLAUDE.md

Guidance for AI agents working in this repository. Read `AGENTS.md` too (Expo-specific rules).

## What this project is

**ШБЗ Школа — мобильное приложение.** A fully native client (Expo SDK 58 / React Native 0.88 / TypeScript
strict / expo-router) that mirrors the web platform «ШБЗ Школа» for all three roles: STUDENT, TEACHER,
DEVELOPER. UI is bilingual (ru default, en).

**The web site is a separate repository and must not be modified.** This app currently runs entirely on
**mock data**: every screen talks to a typed `ApiClient`; today it is implemented in-process by
`MockApiClient`, later by an `HttpApiClient` against a real server. Screens never know which one they use.

## Source of truth

`docs/spec/` is the specification extracted from the site's code. Precedence:
`101-sync-contract` > `101-sync-*` > `100-sync-contract` > `100-sync-*` > `99` > `98` > `97-*` > `96` > `95-*` > `94` > `93-*` > `92` > `91-*` > `90-*` > `00`–`09`.

- `docs/spec/101-sync-contract.md` — the sync to the site of 01.01.2027 (site commits `353c6d2b..83601d6b`): A4 sheets of the whiteboard, named sheets,
  who follows whom, the AI question at the entry, a mark pressed twice. **Single source of truth for everything it names** (13 client members, 147 methods,
  44 screens); `docs/spec/101-sync-{board,rest}.md` rule on their areas where it is silent.
- `docs/spec/100-sync-contract.md` — the sync to the site of 27.12.2026 (site commits `f8b186bc..353c6d2b`): the pupil's consent to
  the AI, work without it, the teacher's side of the consent, the legal documents and the platform rules of the staff. **Single
  source of truth for everything it names** where 101 is silent;
  `docs/spec/100-sync-{consent,student,staff}.md` rule on their areas where it is silent.

0. `docs/spec/99-sync-contract.md` — the sync to the site of 24.12.2026 (site commits `47513190..f8b186bc`): number
   suggestions while a number is typed, the teacher's overview as one feed, one definition of a student's last activity,
   the photos a teacher's mark has seen, the one lesson menu of every list. **Single source of truth for everything it names.**
1. `docs/spec/98-sync-contract.md` — the sync to the site of 23.12.2026, evening (site commits `437cbe8..47513190`): no
   heading above a card, the homework draft built from the parts of a lesson, the teacher's notice of a sent solution,
   availability from two sources. **Single source of truth for names, shapes, member keys, error codes, routes, params and
   for what a row, a title and a caption show** where 100 and 99 are silent.
   `docs/spec/97-sync-{staff,student-shell,developer}.md` rule on their areas where 98 is silent.
2. `docs/spec/96-sync-contract.md` — the sync to the site of 23.12.2026 (site commits `af41b25..437cbe8`): the lesson
   video call, «Сдать» and the PDF of the whiteboard, the third version of the statistics, the live lesson board,
   personal AI limits, «⋯». Binding except where 98 / 99 supersede it; ScreenIds, the registry and the dock are still ruled
   by it. `docs/spec/95-sync-*.md` (shell, student,
   teacher-students, lessons, whiteboard, developer, lesson-call) rule on behaviour, texts, layouts, fixtures and
   tests of their area; where 96 is silent, the area's 95 file rules (a 95 file that was wrong on a name carries a
   `CORRECTION (96 Rn)` note).
3. `docs/spec/94-sync-contract.md` with `docs/spec/93-sync-*.md` — the sync of 21.12.2026 (the whiteboard, the server
   monitor, «Новое занятие», the developer on the student card). Binding except where 96 supersedes one of its
   R-items (the list is at the top of 96).
4. `docs/spec/92-sync-contract.md` — the previous sync (early December 2026): API delta, screens, dock,
   navigation, removed features (groups). Binding except where a 94 R-item supersedes one of its R-items.
   `docs/spec/91-sync-*.md` describe what changed on the site per area at that sync.
5. `docs/spec/00-unified-contract.md` — canonical types, API contract, screen registry, navigation as of
   before the syncs. Wins on every name/shape/path/error code that 92 / 94 / 96 / 98 / 99 do not change.
6. `docs/spec/90-addendum-*.md` — corrections (`CORRECTION to …` notes override the numbered specs).
7. `docs/spec/01…09-*.md` — owner specs: layouts, texts, business rules, fixtures.

**Everything visual** — colours, scales, components, the dock, the screen header, how a screen is laid out
on a phone and on a tablet — is ruled by `docs/design/glass-over-paper.md` (the owner-approved «Стекло над
листом» redesign). It replaces `docs/spec/08-design-system.md` and the layout parts of the owner specs;
the specs still rule on behaviour, data, site texts, limits and error codes. Read its §1 (the owner's
rules) before touching a screen.

`docs/foundation.md` is the reference of the shared layers (API binding, mock context, providers, navigation,
UI kit, i18n, domain helpers, math/files): read the relevant section before writing a screen or a mock member.

Do not invent behaviour: screens, limits, enum values, error codes and copy come from the spec. If the spec
is silent, follow the nearest site behaviour described there and leave a `// SPEC-GAP:` comment.

## Commands

```bash
npm run typecheck   # tsc --noEmit — must be clean
npm run lint        # expo lint --max-warnings=0 — must be clean
TZ=Europe/Moscow npm run test   # tsx --test tests/**/*.test.ts (pure logic, no RN imports)
npm run export:web  # static web build; used here to verify screens with Playwright (no device in CI)
npm run test:visual # every screen in 6 windows: torn words, overlaps, text off screen / under the dock, moved texts
npx expo start      # dev server (Expo Go on a phone)
```

- **Run the tests with `TZ=Europe/Moscow`.** The cloud container runs in UTC, and a few tests assume that the
  device zone is Moscow (the rules are Moscow, the display is the device zone). One file:
  `TZ=Europe/Moscow npx tsx --test tests/<file>.test.ts`. `npm run test:native` (jest, `native-tests/`) renders
  screens with the native module resolution; it is slow and not part of the three checks, but its files are
  type-checked by `npm run typecheck`.

- Installing packages: `EXPO_OFFLINE=1 npx expo install <pkg>` (the Expo version API is not reachable from
  the cloud container). **Do not add dependencies** unless the task says so — everything needed is installed.
- `docs.expo.dev` is not reachable from the container. The installed packages' type definitions and READMEs
  under `node_modules/` are the authoritative API reference for this SDK version — read them before using an
  Expo / React Native API; do not rely on memory (APIs changed across SDKs).
- Never create `ios/` or `android/` by hand (Continuous Native Generation).
- `expo-camera` is there for one reason: the own camera in a video call. The call's real connection (LiveKit, native
  WebRTC) does not run in Expo Go and comes later together with the server; until then the other participants are demo
  (owner 23.12.2026). The microphone of the demo call is a state only: no permission is asked, nothing is recorded, no
  `RECORD_AUDIO` / `NSMicrophoneUsageDescription`.
- Everything must work in **Expo Go** (no custom native modules) and must also **render on web**
  (`react-native-web`) because web export is how screens are verified. Native-only modules are wrapped in a
  service with a `.web.ts(x)` variant or a runtime guard (`Platform.OS`).

## Architecture — where things live

Path alias: `@/*` → `src/*`.

```
src/app/            expo-router routes ONLY. Route files are thin: they read params and render a screen from
                    src/screens. Layouts (`_layout.tsx`) define navigators. Owned by the shell.
src/api/            ApiClient contract: `types/` (canonical types), `client.ts` (interface, 13 members,
                    147 methods: shell, consent, studentStudy, studentWork, teacherStudents, accounts, planner, calls —
                    parent calls, stats, content, developer, board, lessonCalls — the video call), `errors.ts`
                    (ApiError), `index.ts` (`useApi()`, client factory).
src/mock/           MockApiClient: `store` (in-memory rows + persistence), `clock`, `fixtures/`, `members/`
                    (one file per ApiClient member), `rules/` (server-side business rules).
src/domain/         Pure helpers ported 1:1 from the site (numbers, statuses, Moscow dates, lesson status,
                    attendance, parent-call state, streak…). No React, no RN imports. Unit-tested.
src/lib/i18n/       Dictionaries copied VERBATIM from the site (same path as on the site so the `@/lib/i18n/…`
                    imports inside them resolve). Never hand-edit; excluded from lint.
src/i18n/           `useI18n()` → `{ locale, dict, m }`, provider, locale preference. `m` = mobile-only
                    strings: `src/i18n/mobile/<area>.ts` (each area owns its file, ru + en, same keys; areas: common,
                    shell, student, studentWork, teacher, accounts, planner, calls, stats, content, developer,
                    board, lessonCall).
src/theme/          Design tokens (light/dark), `useTheme()`, fonts.
src/ui/             Reusable primitives (Text, Button, Card, Input, Segmented, Sheet, Dialog, Select, Notice,
                    Badge, StatusBadge, ProgressBar, Skeleton, EmptyState, Screen, AppBar…).
src/components/     Shared composites and hooks used by several areas: math (MathContent), files (FileCard,
                    FileViewer, PhotoGrid), retry-wait (useRetryWait, RetryWaitLine), load-failure (LoadFailure),
                    undo-toast, date-time, action-sheet, lessons (handout), progress-history, list-toolbar
                    (ListToolbar — the one search pattern: search + «что показано» sheet + chips; pure rules in
                    `list-toolbar/logic`), list-page (a phone page that is one long list: its header scrolls away, its rows run
                    under the dock), list-portions (useListPage — the rows stay while the next portion comes or fails), selecting-poll (useSelectingPoll — a row with
                    the spinner of an AI pick asks again),
                    numbers (tiles, `TileGrid`), month-calendar (MonthCalendar — the month of every «Расписание»; each
                    area builds its own weeks), schedule-day-head (the picked day under it), day-panel-reveal (a tap on a day scrolls its panel into view),
                    lesson-number-picker (the one number grid of the platform), number-select-card, stable-list
                    (useSeenRows / useStableGroups — rows do not jump), chosen-row (useChosenRow — the row whose panel stood beside
                    the list when a tablet is split), student-number-facts (useStudentNumberFacts — what is known of a number for ONE
                    student before it is given to him, for every «Добавить номер»), disclosure-row (every fold),
                    lesson-call-button (useLessonHeaderActions — «Доска» · «Видеозвонок» of a lesson's header),
                    lesson-row (the one row of a lesson in the staff's lists), schedule-row-time (the left column of every
                    schedule row),
                    schedule-refresh (useScheduleChangeRefresh), stat-box (StatBox — the plain figure of the
                    dev panel and the statistics). A helper that two areas need goes here (or to
                    src/domain / src/services), never into one area's folder. Exceptions: photo-crop belongs to
                    the student area (94 R19), lesson-call-button to the lesson-call area.
src/services/       Device services: session (secure storage), preferences, biometrics, notifications,
                    files, photos (camera / gallery / document pickers), network/offline, realtime, query
                    (QueryClient offline rules, pending writes, mergeQueryData), clock, keep-awake, call (the
                    seam `CallEngine` / `CallSnapshot` between a video call and its screens), camera (the loan of
                    the phone's one camera), unsent-photos / kept-forms / lost-marks / board-outbox (what a person has made and the server
                    has not got). Each hides platform differences.
src/navigation/     Screen registry (`ScreenId`), `NavTarget` → route mapping, per-role tab config,
                    `useAppNavigation()` / `useNavTarget()`, `useScreenFocused()`, `useRefetchOnFocus()`, `useFrontPage()`,
                    `useSectionOpened()`.
src/providers/      Composition root (`AppProviders`): `useSession()`, `useCurrentUser()`, `usePreferences()`,
                    `<Hint>`, pending-writes queue (offline note saving), demo backend access,
                    `<LessonCallProvider>` / `useLessonCall()` (the one call of the app).
src/screens/<area>/ Screen components. Areas: shell, student, teacher, planner, calls, stats,
                    content, developer, board, lesson-call. An area owns its folder (ownership map: 96 §6). Under
                    `src/mock/rules` an area owns only: board — `board*.ts`; lesson-call — `lesson-call*.ts`; planner —
                    `lesson-signature.ts`; teacher-students — `student-delete.ts`; developer — `server-monitor.ts`,
                    `statistics.ts`.
tests/              `*.test.ts`, pure logic only. native-tests/: jest render tests (`npm run test:native`).
                    tests/visual: the picture check. tests/people: the «phone» with which test people walk the web build
                    and the cast of teachers and pupils; what each round found and changed is in `docs/qa/round-NN.md` —
                    read them before changing a screen back.
```

Routes: each role is a route group with one real segment — `src/app/(student)/student/…`,
`(teacher)/teacher/…`, `(developer)/developer/…` — so URLs equal the site's paths. Settings, notifications,
number search, file viewer, Demo data, the lesson whiteboard `/board/[lessonId]` (`board.main`), its PDF
`/board/[lessonId]/pdf` (`board.pdf`) and the video call `/call/[lessonId]` (`lessonCall.main`; all three S · T · D, full
screen, no dock) are root-stack routes above the role group. The full-screen ones are **cards** (`presentation:
"card"`, `fade`, no edge swipe except the PDF), never iOS modals: the floating window of a call could not be seen over a
modal; a card is never pushed over the bell or the number search — `navigateTo` closes them first (96 R28). Their back
is `onBack` from the route file (`nav.backTo(…)`): the way the user came, or — opened by a link — `student.lesson` for a
student (`student.deadlines` from the PDF) and `planner.lessonBoard` for staff. In a live call back minimises, it never
hangs up. The picture of a call is drawn by ONE `<CallHost />` in the root layout; no screen has a slot for it.
The developer opens the teacher's student card under
his own prefix: `/developer/students/[studentId]`, `…/review ?assignmentId`, `…/assign`, `…/lessons` (developer
stack, the same screens as `/teacher/students/…`; `teacher.student.*` are T · D, 94 R4). `/dev-ui` (UI kit
gallery) and `/dev-math` (formula gallery) are developer-only pages. The route table is the comment at the top
of `src/navigation/routes.ts`.

Screens: a screen lives in `src/screens/<area>/<Name>Screen.tsx`; the export name and props are fixed by the
route file that renders it. Section roots render `<Screen header={<ShellAppBar title=… aside=… />}>`, pushed
screens `<Screen header={<DetailAppBar title=… backTitle=… />}>` (both from `@/screens/shell`); the screen
title is the header title — there is no separate page header. A tablet screen (`useTheme().tablet`, width ≥
768) uses `<Screen scroll={!theme.tablet} maxWidth="full">` with `<Panels>` / `<Panel>`. The bottom dock is
one overlay for the whole app (`DockHost` in the root layout), not a navigator's tab bar; `Screen` leaves
room for it. The dock per role (94 §4.6, owner decision): student обзор · занятие · дз · расписание · теория
(+ инфа on a tablet; the interface word is «занятие», never «урок», owner 09.12.2026); teacher обзор · темы ·
ученики · занятия · расписание; developer темы · аккаунты · занятия · расписание · дев-панель. There is no
dock on the whiteboard and in a call, and no «ещё» sheet for staff. Pages of one section replace each
other (a `tabSegment`): «Ученики · Звонки» (developer: «Аккаунты · Звонки») switch through the header title
— `<ShellAppBar titleNode={<SectionTitleSwitch active=… />} />` (`@/screens/shell`), and so do the developer
panel's «Дев-панель · Журнал · Статистика»: the panel's own tabs are then the page's one segmented row (the
site's one `.shbz-seg`; never a second row of tabs under another), «Занятия · Черновики ДЗ» and the two exams «ЕГЭ · ОГЭ»
(`HeadingSwitch`); statistics and the journal live inside the panel (`/developer/panel/statistics`,
`/developer/panel/journal`); `stats.students` (`/developer/panel/statistics/students`) is pushed over the statistics with `nav.push`, not
`nav.open`. A screen that is not ported yet renders `<SyncPlaceholderScreen screen=… />` with a `// SYNC-TODO(<area>)` comment.
**There are no groups** (removed on the site 27.11.2026): a lesson is individual or an open lesson with
sign-up; do not bring back group screens, routes, mock logic or strings. Students are shared by all
teachers (no `teacherId` on a student); lessons and homework drafts belong to their leaders
(`lessonLedBy`: the primary teacher or a co-teacher). Navigate only through `useAppNavigation()` / `useNavTarget()` — never import `expo-router` in
a screen.

Mock members: `src/mock/members/<member>.ts` exports `create<Member>(ctx: MockContext)`. Use `ctx.auth`,
`ctx.guard`, `ctx.q`, `ctx.limits`, `ctx.progress.write`, `ctx.homework.issue`, `ctx.jobs`, `ctx.errors`
instead of re-implementing rules. A lesson title goes into a DTO only through `ctx.titles.lesson(row)` (an
auto-title is rendered when shown, in the viewer's language and zone; 94 R1); the three naming fields come together from
`ctx.titles.naming(row)` (98 R13). Journal rows go through
`ctx.audit.write({ …, merge? })` (the site's write-or-merge: attendance within 2 min, the AI profile within
10 min) and `ctx.audit.throttled(key, cooldownMs, write)` — no member writes its own merge (94 R17). The
lesson whiteboards (per-lesson streams, presence, `forget`, `prune`) are `ctx.board`, the video calls `ctx.lessonCalls`.
Every hand-in of a lesson solution goes through `ctx.submissions` (96 R13); the personal daily AI shares are
`ctx.limits.takeStudentAiSlot` / `takeTeacherPlanSlots` (96 R14); the only «when was the student last active» is `ctx.q.lastActivityAt`, no member counts it itself (99 §5.1); a
teacher's mark tells the student through `ctx.notify.teacherMarked`; a student's presence is `ctx.lessons.markPresence` /
`notePresence` (96 R12). A method not written yet throws `ctx.errors.notImplemented(…)` (501). Fixtures
(`src/mock/fixtures/**`) change only together with a `FIXTURES_REVISION` bump (12 since the sync of
01.01.2027; one bump per pushed change). **May the AI see a pupil's work** is asked of `ctx.ai` alone (`mode`, `off`, `hasConsent`: before the slot of a
limit and again when the job runs); answers are written by `ctx.consent.record` alone; `ctx.q.isHandedIn` is the only «сдано» (100 §4, §3).
`createTestMock({ consents: "fixtures" })` where the consent itself is tested, else everybody has one. Member tests use `createTestMock()` from `@/mock/testing`.

Generated files (never hand-edit, regenerate with the script): `src/lib/i18n/**` and `src/lib/legal/**` but its `facts.ts`, a hand
port (`npm run sync:i18n -- <site repo>`), `src/components/math/generated/**` (`scripts/build-katex-assets.mjs`),
`src/services/files/generated/**` + `assets/mock-files/**` (`scripts/build-mock-files.mjs`),
`assets/images/**` (`scripts/build-icons.mjs`), `src/ui/internal/generated/**` (the Lucide icon set,
`scripts/build-lucide-icons.mjs`; a new icon is added to that script's table).

Rules:

- **Data access** — screens call `useApi()` and wrap calls in TanStack Query (`useQuery` / `useMutation`).
  Query keys: `[member, method, ...args]`. After a mutation invalidate the affected keys. No `fetch` in
  screens, no direct import of `src/mock` from screens.
- **Work belongs to the session it was begun in** (101 §18.3: a pupil's solution could be handed in under the next pupil of the same phone) — `useApi()` and `useFileService()` are the client of ONE
  session: after a sign-out a chain «wait, then send» sends nothing more, and no callback of a `useMutation` is called. What has to outlive a sign-out (the pending-writes queue, the unsent photos) takes
  `getAppRuntime().api` and asks for its owner after every `await`.
- **Errors** — API methods reject with `ApiError { code, message, status, retryAfterSeconds?, params?,
  details? }`. Branch on `code`, show `message` (already localised). `sessionExpired` → sign out (handled
  centrally). Never auto-retry a mutation. Two exceptions (96 R38): the whiteboard's own outbox — board writes
  (`applyOps`, `sendLive`, `sendPresence`, `uploadImage`) are an idempotent op queue retried after 2, 4, 8, 15 s on
  `rateLimited` / `serviceUnavailable` / `network`, not a TanStack mutation (94 R6) — and `studentWork.joinLesson`
  (3, 10, 30, then every 60 s while the tab is in front). `board.submitRegion` and the methods of the call are not
  exceptions. The `403`s of the board and of the call (`boardLocked`, `boardLeaderOnly`, `lessonCallLeaderOnly`) never
  sign out and never re-read `/me` (94 R7, 96 R7).
- **Words of a failed connection** — `network` is `dict.connection.offlineAny`, `internalError` is
  `dict.connection.serverFailed`, for every role; no area has a text of its own (96 R23). A notice about a failed
  refresh over shown data reads `refreshFailureOf(query)` (`@/components/load-failure`), not `query.isError`: no connection
  and a `503` are silent and repeated in the background (96 R36).
  An action the person has PRESSED and that got no answer says WHAT was not done, not «нет связи»: `failedActionText` (`@/api`), and
  what a success would have changed is read again — only the answer may have been lost.
- **A window that changes loses nothing** (round 6 of the test people, design doc §5) — an iPad is turned and split in the middle of
  anything. What was opened by hand stays open on both sides of 768 pt, what the page opened by itself pops nothing up. Every sheet,
  dialog, viewer and the crop is a **sibling** of `<Screen>`, at the same place in every return of the page
  (`tests/windows-beside-screen.test.ts`); typed text, the picked row and the place live in the page. A tablet on its side is
  `useWideTablet()` (≥ 1000 pt) — no page has a width of its own for it.
- **What a person has made is not lost** (round 5 of the test people, `docs/foundation.md` «The fifth walk»: which memory for what) — a
  shot of a solution waits in `unsentPhotos`, a begun form in `useKeptForm`, a mark that was not taken in `keepLostMark` +
  `<LostMarksToast>`, a line of the whiteboard that
  was not sent in `boardDisk` (round 10; the outbox goes on by itself when its board is opened again within a day); nothing else of it is sent again by itself, the person presses. Without the AI an attached photo **is** handed in, so
  there a shot waits on the phone for «Сдать на проверку» (`unsentPhotos.add / settle(…, { hold: true })`, round 9). Only a typed note (the student's question to a number,
  the teacher's note about a student) goes by itself through the pending-writes queue. A sign-out empties all of them. Comments on a
  parent call and passwords never go to the disk.
- **Mock backend** — behaves like the server: validates input with the site's limits, enforces role and
  ownership (foreign resource → 404), produces the same error codes, mirrors side effects (e.g. lesson result
  → number status), simulates latency and async jobs (checks, plan generation) on the mock clock. Privacy
  rules from the spec apply to mock responses too (e.g. a student never receives `errorKind`).
- **Time** (owner decision, as on the site since 01.12.2026) — dates are SHOWN and ENTERED in the device
  time zone; the RULES stay in Moscow time. Show: `formatInZone(value, style, locale, zone)` with `zone`
  from `useI18n()` (`DEVICE_ZONE`; `zoneEpoch` changes when the app returns to the foreground, so the zone is
  re-read); "today / tomorrow / N days ago" for display — `zonedDayKey` / `zonedDayNumber` /
  `nextZonedMidnight` from `src/domain/time-zone.ts`. Enter: `DateTimeField` holds a wall-clock value of the
  device; pass `today={() => zonedDayKey(Date.now(), zone)}` and convert with `parseLocalDateTimeInput` /
  `toLocalDateTimeInput` before sending an ISO instant. Rules (streak days, overdue, week buckets,
  parent-call terms, lesson open/close windows) keep the Moscow helpers (`src/domain/moscow-time.ts`,
  `formatMsk`); never show a «МСК» suffix. Mock fixtures that render a time into stored text (auto-titles)
  use `SCHOOL_ZONE`. Instants are ISO strings. A year is shown only beyond 300 days (`yearMatters`); beside a time a lesson is
  called by `nameNearTime`, in lists of the staff by `lessonRowName` (98 §3.6, R13).
- **Hints** — explanatory lines are wrapped in `<Hint>` so the "hints" preference can hide them. A line that says a
  section is **empty** (and why) is never a hint: it stays with the hints off; only a second line under it may be one
  (96 R22). A line that names a consequence is never a hint either (98 O10).
- **i18n** — no hard-coded user-facing strings. Site texts come from `dict.*` (same keys as the site);
  mobile-only texts from `m.<area>.*`, always in both languages. Placeholders via `format()`, plural forms via
  `plural(locale, n, forms)`. Words (owner 09.12.2026): «занятие», not «урок»; «срок», not «дедлайн»;
  «Учитель»; a text only a student sees says «ты». A number's status in words is the site's
  (`m.common.statuses`): «решено / с ошибками / не решено / не отмечено» (94 R3). **«Засчитано» is green and yellow together,
  «решено» is green alone** — in every figure and title (round 7 of the test people). A field with `maxLength`
  gets its «287 / 300» counter from `TextField` / `TextArea` by itself (94 R14).
- **Styling** — `makeStyles` + theme tokens from `useTheme()`; no hard-coded colours, radii, font sizes or
  spacing in screens, and nothing outside the scales: heights 28 · 36 · 44 · 52, radii 8 · 12 · 16 · 24,
  type 34/24 · 20/17 · 15 · 13 · 12 · 11, spacing 2 · 4 · 8 · 12 · 16 · 24 · 32. One accent (the mint
  gradient) for the main action and progress; green / yellow / red for number statuses only — the sanctioned
  exceptions are the student's urgent deadline caption (≤ 1 day, `theme.status.YELLOW.text`), the signals of a running
  lesson (idle yellow, alarm red, the mint dot «в классе»), the statistics / server-monitor states (trend up green
  text, down red, same muted; reasons, «Застряли», «Не засчитано», monitor states red / yellow) and the video call,
  which is dark in both themes (design doc §2); the whiteboard sheet is white in both themes and its ink
  colours are board data (`WHITEBOARD_PEN_COLORS` …, `src/domain/whiteboard.ts`); a typed text that is not saved yet (topic
  editor) is yellow; liquid glass
  (`<Glass>`, `src/ui/glass/`) for navigation and controls only — dock, header buttons, sheets, switch and
  segment thumbs, the islands of the whiteboard, the controls of a call — never cards or rows. Status colours
  come from `theme.status`, not from literals. Font: Onest, one `fontFamily` per weight (never `fontWeight`
  with a custom family). Icons: Lucide through `<Icon name>`.
- **No heading above a card** (owner 23.12.2026, 98 §3, design doc §1b) — a card, a list or a form explains itself: a word on the
  button, the day and the name in the row. A caption stands only inside, as the first line, and only over bare figures, a list of
  unlike things, many alike fields, or a form its first field does not explain (`ListCardTitle`, `SectionCard`); otherwise the
  name goes to `accessibilityLabel`. Zeros and obvious labels are not written. `tests/section-captions.test.ts` holds the list of the
  places where a small caption is allowed.
- **Layout** — one screen, one task; a list row is a title, one caption and at most one element on the
  right, pressed as a whole (no «Открыть» buttons in rows); a coloured label only where attention is
  needed; forms and secondary actions are folded behind a button that opens a sheet; many numbers never
  grow a screen (`NumbersOverview` + one selected-number card + the «Все номера» sheet). The teacher's overview is one feed, on a tablet
  too: no two blocks of different length side by side (99 §7).
- **«⋯»** (owner 22.12.2026, design doc §7) — everything rare is under `<MoreButton>` + `<ActionSheet>`
  (`@/components/action-sheet`) at the right edge of the header (there `variant="glass"`, as every icon button of a header)
  or of a card's row of actions; delete is last, under a
  hairline, and no screen has a red delete button; an unavailable action stays, disabled, with its `reason` — one line, and in place of the
  label (`disabledLabel`) when it names the action itself. From two actions on: a single rare action is a plain button. What a
  menu holds is set by the place, not by the state of a row, so a list has «⋯» at every row or at none (99 §6). The menu of a
  lesson is one for all lists, `src/screens/planner/shared/lesson-menu.ts`: a new action goes there, not into one screen.
  What is over is folded behind a `DisclosureRow` («Прошедшие занятия (14)»).
- **Text** — as little as possible (design doc §1a): no sentences on a screen, a row is its title (a caption
  only for the one fact the list is opened for), a number or a glyph on the right instead of a phrase, one
  name per field and no helper lines, explanations only inside `<Hint>`; what is cut from the eye stays in
  the `accessibilityLabel`.
- **An empty place has one voice** (round 8 of the test people, design doc §1a) — `<EmptyState>` at the left edge: one line, one button that fills
  the place. The main button of a form is never grey without a word: it names the missing step and leads to it. An abbreviation, a glyph or a
  tool that is not plain says its name when it is pressed.
- **Long lists have one rule** (round 9 of the test people — a school that is a year old; design doc §7) — what is now comes first; what is over or of another kind is a `DisclosureRow` with its number; the
  rest of the same list is «Показать ещё» (`ShowMoreRow`, portions of 30); from six topics or a list of people on there is a search (`TopicSearchField`, `Select.search`); an endless list is a FlashList. Where a schedule or a list ends because the
  server gives no more, the page says so (`scheduleReach`) and never «ничего нет». A day long past is a date, not «278 дней назад» (`relativeDay`). What is picked is named over the buttons (`PickedNumbers`).
- **Namesakes** — whether a name needs its login is asked of the whole school, `ctx.q.namesakeLogin` → `isNamesake` / `namesakeLogin` of the answer; no list looks for them among its own rows.
- **Math** — conditions and answers are rendered only through `MathContent` (KaTeX, same output as the site); a text the
  AI wrote (a recognised answer, a comment, an explanation) through `MathInlineText`; a condition card of the whiteboard
  through `BoardCardMath` (`@/components/math`).
- **Web quirk** — inactive tab scenes stay in the DOM on web (inert); Playwright selectors in screenshot
  scripts need `:not([inert] *)`.
- **Files** — a response never contains a URL; use `FileService` with a `fileId` / `StoredFileRef`. Route
  params are untrusted (every route is a deep link): the file viewer takes file references from its URL and
  gets a downloaded document's `localUri` only in memory, through `openFiles`.
- **Camera** — a phone has one. A video call holds it, so a photo is taken only through `@/services/photos`, which borrows
  the camera from the call and gives it back.
- **Overlays** — a `Modal` is a separate native window: it renders `<OverlayCoverSlot />` (the biometric lock
  cover) and reads `useWindowInsets()`. `BottomSheet` and `FileViewerModal` already do; prefer them.
- **Lists** — long lists use FlashList; screens respect safe areas via the `Screen` primitive. Rows run **under** the glass
  dock: a page that owns its list takes `useListPageStyle` (`@/components/list-page`), or it ends in a straight cut above it.
- **React Compiler** — components are memoised by reference: never read a mutable field (a `Map`, an array, a getter) of an
  engine or a store in a component. `useSyncExternalStore` returns an immutable snapshot and the screen draws the snapshot.
- **Captions** — a figure, a time or a name must not be left alone on a line: `keepTimes`, `keepTogether`, `keepNames`
  (`@/domain/keep-together`) hold the words that belong together.
- **Accessibility** — touch targets ≥ 44 pt (the one exception: whiteboard tool buttons on a phone may be 36 pt
  wide, 94 R26, owner 22.12.2026), `accessibilityRole` / `accessibilityLabel` on controls.

- **Consent to the AI** (owner 27.12.2026, 100 §4–§6) — the AI is open from the first day, and the pupil allows it himself **when he comes in** (owner
  01.01.2027, 101 §7): `<AiConsentEntry />` of the root layout asks whom the server names (`asksAtEntry`), and only an answer closes it. A place where a solution
  goes to the AI still opens `useAiConsent` (`@/components/ai-consent`) for whoever has not answered; two equal buttons. A «no» of a parent or of the
  school no pupil can lift. Without the AI a solution is **accepted** and waits for the teacher: «сдано, ждёт проверки» — one word on every list, page,
  calendar and bell (`homeworkWait`, `src/domain/homework-wait.ts`), overdue nowhere, also when it was sent late («после срока», muted). An AI pick for such a pupil runs on the teacher's wish alone (`<AiByNoteOnly>`).
- **The whiteboard is A4 sheets** (owner 01.01.2027, 101 §3–§5) — 840 × 1188, always the whole width: a view goes through `clampSheetView`, a thing that is put on it
  through the functions of `src/domain/whiteboard-sheet.ts`; the word is «лист», never «страница». Every pupil has a named sheet, and who writes where is
  `canDrawOnSheet`, asked in the app **and** in the mock; names leave the mock short. What turns the sheet under a person goes through `follow.whenFree`: never under a hand that writes.
- **A mark is never switched off while it is saved** (101 §10.1) — the last press wins: a page takes its queue from `useLastPress` (`@/services/lost-marks`), it is `busy`, not `disabled`. What was saved or refused is read
  from the queue, never kept by the page; a group of marks has the `key` of the number it marks.
  A window that is leaving takes no press.
- **Legal texts** — the consent window, the four documents, the message to a parent — are verbatim, with their version: never shortened, never a `<Hint>`, never
  repeated in `m.*`; the text diet does not apply to them.
- **The rules of the platform** — a teacher or a developer who has not accepted them gets `403 legalRequired`: the gate stands in the place of every page, nobody is
  signed out, and what waits in the queue waits on.

## Privacy and safety

- A parent's personal link is the right to answer for him: never logged, never in a title, a notification or a query that goes to the disk. An answer of the server
  lives on the disk 7 days from the day it was read (the policy promises it).

- Parent-call comments are personal data: visible only to the owning teacher and the developer; never logged,
  never placed in notifications.
- AI-check diagnostics (`errorKind`, `errorNote`, `injectionSuspected`, `injectionNote`) are never sent to or
  shown to a student.
- No secrets in the repo. The session token lives in secure storage only.

## Conventions

- TypeScript strict, no `any` (use `unknown` + narrowing). Named exports; one component per file.
- File names: `kebab-case.ts(x)`. Components `PascalCase`, hooks `useX`.
- Comments explain *why*, in English. UI copy is ru/en via dictionaries.
- Before finishing a change: `npm run typecheck`, `npm run lint`, `TZ=Europe/Moscow npm run test`. After a change of a
  screen also `npm run test:visual` (`tests/visual/README.md`): look at `.visual/report.html`, fix what drifted, and
  accept an intended change with `-- --update` (inside a sync once, after the last area; 96 R44). A new screen is a
  line in `tests/visual/screens.mjs`.
