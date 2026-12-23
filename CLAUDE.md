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
`94` > `93-*` > `92` > `91-*` > `90-*` > `00`–`09`.

0. `docs/spec/94-sync-contract.md` — the sync to the site of 21.12.2026 (site commits `dbab757..af41b25`): the
   lesson whiteboard, the new statistics, the server monitor, «Новое занятие», the developer on the student
   card. **Single source of truth for names, shapes, member keys, error codes, ScreenIds, routes and the dock**
   (11 client members, 125 methods). `docs/spec/93-sync-*.md` (shell, student, teacher-students, lessons,
   whiteboard, developer) rule on behaviour, texts, layouts, fixtures and tests of their area; where 94 is
   silent, the area's 93 file rules (a 93 file that was wrong on a name carries a `CORRECTION (94 Rn)` note).
1. `docs/spec/92-sync-contract.md` — the previous sync (early December 2026): API delta, screens, dock,
   navigation, removed features (groups). Binding except where a 94 R-item supersedes one of its R-items.
   `docs/spec/91-sync-*.md` describe what changed on the site per area at that sync.
2. `docs/spec/00-unified-contract.md` — canonical types, API contract, screen registry, navigation as of
   before the syncs. Wins on every name/shape/path/error code that 92 / 94 do not change.
3. `docs/spec/90-addendum-*.md` — corrections (`CORRECTION to …` notes override the numbered specs).
4. `docs/spec/01…09-*.md` — owner specs: layouts, texts, business rules, fixtures.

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
npm run test:visual # every screen on 4 sizes: torn words, overlaps, text off screen / under the dock, moved texts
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
- Everything must work in **Expo Go** (no custom native modules) and must also **render on web**
  (`react-native-web`) because web export is how screens are verified. Native-only modules are wrapped in a
  service with a `.web.ts(x)` variant or a runtime guard (`Platform.OS`).

## Architecture — where things live

Path alias: `@/*` → `src/*`.

```
src/app/            expo-router routes ONLY. Route files are thin: they read params and render a screen from
                    src/screens. Layouts (`_layout.tsx`) define navigators. Owned by the shell.
src/api/            ApiClient contract: `types/` (canonical types), `client.ts` (interface, 11 members,
                    125 methods: shell, studentStudy, studentWork, teacherStudents, accounts, planner, calls,
                    stats, content, developer, board), `errors.ts` (ApiError), `index.ts` (`useApi()`, client
                    factory).
src/mock/           MockApiClient: `store` (in-memory rows + persistence), `clock`, `fixtures/`, `members/`
                    (one file per ApiClient member), `rules/` (server-side business rules).
src/domain/         Pure helpers ported 1:1 from the site (numbers, statuses, Moscow dates, lesson status,
                    attendance, parent-call state, streak…). No React, no RN imports. Unit-tested.
src/lib/i18n/       Dictionaries copied VERBATIM from the site (same path as on the site so the `@/lib/i18n/…`
                    imports inside them resolve). Never hand-edit; excluded from lint.
src/i18n/           `useI18n()` → `{ locale, dict, m }`, provider, locale preference. `m` = mobile-only
                    strings: `src/i18n/mobile/<area>.ts` (each area owns its file, ru + en, same keys; areas: common,
                    shell, student, studentWork, teacher, accounts, planner, calls, stats, content, developer,
                    board).
src/theme/          Design tokens (light/dark), `useTheme()`, fonts.
src/ui/             Reusable primitives (Text, Button, Card, Input, Segmented, Sheet, Dialog, Select, Notice,
                    Badge, StatusBadge, ProgressBar, Skeleton, EmptyState, Screen, AppBar…).
src/components/     Shared composites and hooks used by several areas: math (MathContent), files (FileCard,
                    FileViewer, PhotoGrid), retry-wait (useRetryWait, RetryWaitLine), load-failure (LoadFailure),
                    undo-toast, date-time, action-sheet, lessons (handout), progress-history, list-toolbar
                    (ListToolbar — the one search pattern: search + «что показано» sheet + chips; pure rules in
                    `list-toolbar/logic`), month-calendar (MonthCalendar — the month of every «Расписание»; each
                    area builds its own weeks), lesson-number-picker (the one number grid of the platform),
                    number-select-card, stable-list (useStableOrder / useStableGroups — rows do not jump),
                    schedule-refresh (useScheduleChangeRefresh), stat-box (StatBox — the plain figure of the
                    dev panel and the statistics). A helper that two areas need goes here (or to
                    src/domain / src/services), never into one area's folder. Exception: photo-crop belongs to
                    the student area (94 R19).
src/services/       Device services: session (secure storage), preferences, biometrics, notifications,
                    files, photos (camera / gallery / document pickers), network/offline, realtime, query
                    (QueryClient offline rules, pending writes, mergeQueryData), clock, keep-awake. Each hides
                    platform differences.
src/navigation/     Screen registry (`ScreenId`), `NavTarget` → route mapping, per-role tab config,
                    `useAppNavigation()` / `useNavTarget()`, `useScreenFocused()`, `useRefetchOnFocus()`.
src/providers/      Composition root (`AppProviders`): `useSession()`, `useCurrentUser()`, `usePreferences()`,
                    `<Hint>`, pending-writes queue (offline note saving), demo backend access.
src/screens/<area>/ Screen components. Areas: shell, student, teacher, planner, calls, stats,
                    content, developer, board. An area owns its folder (ownership map: 94 §6). The board area
                    owns `src/screens/board/**`, `src/i18n/mobile/board.ts`, `src/mock/members/board.ts`,
                    `src/mock/rules/board.ts` and `src/mock/rules/board-script.ts` (the only area-owned files
                    under `src/mock/rules`).
tests/              `*.test.ts`, pure logic only. native-tests/: jest render tests (`npm run test:native`).
```

Routes: each role is a route group with one real segment — `src/app/(student)/student/…`,
`(teacher)/teacher/…`, `(developer)/developer/…` — so URLs equal the site's paths. Settings, notifications,
number search, file viewer, Demo data and the lesson whiteboard `/board/[lessonId]` (`board.main`, S · T · D:
full screen, no dock, no edge swipe; back goes to `student.lesson` for a student and to `planner.lessonBoard`
for staff) are root-stack routes above the role group. The developer opens the teacher's student card under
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
dock on the whiteboard and no «ещё» sheet for staff. Pages of one section replace each
other (a `tabSegment`): «Ученики · Звонки» (developer: «Аккаунты · Звонки») switch through the header title
— `<ShellAppBar titleNode={<SectionTitleSwitch active=… />} />` (`@/screens/shell`), and so do the developer
panel's «Дев-панель · Журнал · Статистика»: the panel's own tabs are then the page's one segmented row (the
site's one `.shbz-seg`; never a second row of tabs under another); statistics and the journal live inside the panel (`/developer/panel/statistics`, `/developer/panel/journal`). A screen that is
not ported yet renders `<SyncPlaceholderScreen screen=… />` with a `// SYNC-TODO(<area>)` comment.
**There are no groups** (removed on the site 27.11.2026): a lesson is individual or an open lesson with
sign-up; do not bring back group screens, routes, mock logic or strings. Students are shared by all
teachers (no `teacherId` on a student); lessons and homework drafts belong to their leaders
(`lessonLedBy`: the primary teacher or a co-teacher). Navigate only through `useAppNavigation()` / `useNavTarget()` — never import `expo-router` in
a screen.

Mock members: `src/mock/members/<member>.ts` exports `create<Member>(ctx: MockContext)`. Use `ctx.auth`,
`ctx.guard`, `ctx.q`, `ctx.limits`, `ctx.progress.write`, `ctx.homework.issue`, `ctx.jobs`, `ctx.errors`
instead of re-implementing rules. A lesson title goes into a DTO only through `ctx.titles.lesson(row)` (an
auto-title is rendered when shown, in the viewer's language and zone; 94 R1). Journal rows go through
`ctx.audit.write({ …, merge? })` (the site's write-or-merge: attendance within 2 min, the AI profile within
10 min) and `ctx.audit.throttled(key, cooldownMs, write)` — no member writes its own merge (94 R17). The
lesson whiteboards (per-lesson streams, presence, `forget`, `prune`) are `ctx.board`. A method not written yet
throws `ctx.errors.notImplemented(…)` (501). Fixtures (`src/mock/fixtures/**`) change only together with a
`FIXTURES_REVISION` bump (it is 7 for the whole December sync; do not bump it again within it). Member tests
use `createTestMock()` from `@/mock/testing`.

Generated files (never hand-edit, regenerate with the script): `src/lib/i18n/**` (`npm run sync:i18n --
<site repo>`), `src/components/math/generated/**` (`scripts/build-katex-assets.mjs`),
`src/services/files/generated/**` + `assets/mock-files/**` (`scripts/build-mock-files.mjs`),
`assets/images/**` (`scripts/build-icons.mjs`), `src/ui/internal/generated/**` (the Lucide icon set,
`scripts/build-lucide-icons.mjs`; a new icon is added to that script's table).

Rules:

- **Data access** — screens call `useApi()` and wrap calls in TanStack Query (`useQuery` / `useMutation`).
  Query keys: `[member, method, ...args]`. After a mutation invalidate the affected keys. No `fetch` in
  screens, no direct import of `src/mock` from screens.
- **Errors** — API methods reject with `ApiError { code, message, status, retryAfterSeconds?, params?,
  details? }`. Branch on `code`, show `message` (already localised). `sessionExpired` → sign out (handled
  centrally). Never auto-retry a mutation. The one exception is the whiteboard's own outbox: board writes
  (`applyOps`, `sendLive`, `sendPresence`, `uploadImage`) are an idempotent op queue retried after 2 s on
  `rateLimited` / `serviceUnavailable` / `network` — not a TanStack mutation (94 R6). Board `403`s
  (`boardLocked`, `boardLeaderOnly`) never sign out and never re-read `/me` (94 R7).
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
  use `SCHOOL_ZONE`. Instants are ISO strings.
- **Hints** — explanatory lines are wrapped in `<Hint>` so the "hints" preference can hide them.
- **i18n** — no hard-coded user-facing strings. Site texts come from `dict.*` (same keys as the site);
  mobile-only texts from `m.<area>.*`, always in both languages. Placeholders via `format()`, plural forms via
  `plural(locale, n, forms)`. Words (owner 09.12.2026): «занятие», not «урок»; «срок», not «дедлайн»;
  «Учитель»; a text only a student sees says «ты». A number's status in words is the site's
  (`m.common.statuses`): «решено / с ошибками / не решено / не отмечено» (94 R3). A field with `maxLength`
  gets its «287 / 300» counter from `TextField` / `TextArea` by itself (94 R14).
- **Styling** — `makeStyles` + theme tokens from `useTheme()`; no hard-coded colours, radii, font sizes or
  spacing in screens, and nothing outside the scales: heights 28 · 36 · 44 · 52, radii 8 · 12 · 16 · 24,
  type 34/24 · 20/17 · 15 · 13 · 12 · 11, spacing 2 · 4 · 8 · 12 · 16 · 24 · 32. One accent (the mint
  gradient) for the main action and progress; green / yellow / red for number statuses only — the sanctioned
  exceptions are the student's urgent deadline caption (≤ 1 day, `theme.status.YELLOW.text`) and the
  statistics / server-monitor states (trend up green text, down red, same muted; risk levels and monitor
  states red / yellow) (94 R25, design doc §2); the whiteboard sheet is white in both themes and its ink
  colours are board data (`WHITEBOARD_PEN_COLORS` …, `src/domain/whiteboard.ts`); liquid glass
  (`<Glass>`, `src/ui/glass/`) for navigation and controls only — dock, header buttons, sheets, switch and
  segment thumbs — never cards or rows. Status colours come from `theme.status`, not from literals. Font: Onest, one
  `fontFamily` per weight (never `fontWeight` with a custom family). Icons: Lucide through `<Icon name>`.
- **Layout** — one screen, one task; a list row is a title, one caption and at most one element on the
  right, pressed as a whole (no «Открыть» buttons in rows); a coloured label only where attention is
  needed; forms and secondary actions are folded behind a button that opens a sheet; many numbers never
  grow a screen (`NumbersOverview` + one selected-number card + the «Все номера» sheet).
- **Text** — as little as possible (design doc §1a): no sentences on a screen, a row is its title (a caption
  only for the one fact the list is opened for), a number or a glyph on the right instead of a phrase, one
  name per field and no helper lines, explanations only inside `<Hint>`; what is cut from the eye stays in
  the `accessibilityLabel`.
- **Math** — conditions and answers are rendered only through `MathContent` (KaTeX, same output as the site);
  a whiteboard text item through `BoardMathText` (`@/components/math`).
- **Web quirk** — inactive tab scenes stay in the DOM on web (inert); Playwright selectors in screenshot
  scripts need `:not([inert] *)`.
- **Files** — a response never contains a URL; use `FileService` with a `fileId` / `StoredFileRef`. Route
  params are untrusted (every route is a deep link): the file viewer takes file references from its URL and
  gets a downloaded document's `localUri` only in memory, through `openFiles`.
- **Overlays** — a `Modal` is a separate native window: it renders `<OverlayCoverSlot />` (the biometric lock
  cover) and reads `useWindowInsets()`. `BottomSheet` and `FileViewerModal` already do; prefer them.
- **Lists** — long lists use FlashList; screens respect safe areas via the `Screen` primitive.
- **Accessibility** — touch targets ≥ 44 pt (the one exception: whiteboard tool buttons on a phone may be 36 pt
  wide, 94 R26, owner 22.12.2026), `accessibilityRole` / `accessibilityLabel` on controls.

## Privacy and safety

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
  accept an intended change with `-- --update`. A new screen is a line in `tests/visual/screens.mjs`.
