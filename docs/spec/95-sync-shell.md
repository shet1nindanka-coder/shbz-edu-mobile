# 95 — Sync with the site: shell (site changes 2026-12-21 … 2026-12-23)

> CORRECTION (96 R21): a student's sign-up gets no «⋯»: its lesson sheet is that place (§2.11).
>
> CORRECTION (96 R22): the lessons list keeps `m.planner.lessonsList.empty` «Занятий пока нет», outside `<Hint>` (§2.12).
>
> CORRECTION (96 R23): `m.shell.launch.failedBody` stays with the text of `connection.offlineAny`; `LaunchScreen.tsx` is not touched (§2.5).
>
> CORRECTION (96 R24): the icons are `monitor` and `userX`; no `screenShare`, no `smallWindow` (§3.8).
>
> CORRECTION (96 R34, R39): `calls.list` has `scope?: "all"`; `lessonCancelled(studentIds, lesson)` finds the variant itself (§2.7).
>
> CORRECTION (96 R44): the visual check exists (`tests/visual/`); §3.9 is superseded by its README.

Addendum to `00-unified-contract.md`, the owner specs `01`–`09`, `90-addendum-*`, `91-*`, `92-sync-contract.md`,
`93-sync-*` and `94-sync-contract.md`. It records what changed on the site **after** `94` (site commit `af41b25`,
2026-12-21 → `437cbe8`, 2026-12-23, 192 commits) for the shell and for the rules every area shares: sign-in and
sessions, connection failures, realtime refresh, notifications, shared UI rules («⋯», empty states, formulas in AI
texts), shared domain helpers, contrast, i18n and the sync script. Other areas get their own `95-sync-*.md`; where a
rule here touches their screens it stops at the shared contract and names the owner. Layout stays ruled by
`docs/design/glass-over-paper.md`; this file rules behaviour, data, texts, limits and error codes.

Markers: **[CODE]** — read from the site code (paths relative to the site repo root, read-only clone at
`/home/user/web_shetya`; the commit that introduced the change in parentheses); **[DECISION]** — a choice: «owner
DD.MM.2026» when the owner took it (as dated by the site's `CLAUDE.md`), «here» when this addendum takes it;
**[MOBILE]** — exists only in the app / mock layer; **[PROPOSAL]** — for the future HTTP server. A line starting with
**CORRECTION to `<file>` §x** replaces that statement.

**Baseline.** `src/lib/i18n/**` is byte-identical to the site at `af41b25` (verified file by file). The delta
`af41b25..437cbe8` in the dictionaries: **100 keys removed, 451 added, 28 values changed (ru)**. A dry run of
`npm run sync:i18n -- /home/user/web_shetya` on a scratch copy of the app gives `copied 20 files (17 changed, 0
removed)`, **77 TypeScript errors** (§1.2, none of them in the shell) and **16 failing tests** (§6.3).

`FIXTURES_REVISION` goes 7 → **8** once for the whole 95 sync.

---

## 1. Removed

### 1.1 Behaviour

| # | Gone on the site | Evidence [CODE] | Mobile consequence |
|---|---|---|---|
| R1 | A session that ends 30 days after the password was typed | `lib/session-lifetime.ts`, `lib/auth.ts` (`6b4390b`, `068933b`) | §2.1: the term slides |
| R2 | The address limit of the login counting successful sign-ins (25 / 10 min) | `actions/auth.ts` (`ecd040f`) | §2.2 |
| R3 | One bell reminder per student for parent calls | `lib/parent-calls.ts`, `lib/parent-call-state.ts`: `shouldCreateParentCallNotification` deleted (`6a27e81`) | §2.7: one summary |
| R4 | «Вкладка «Урок»» in three texts | `d85d94c` | arrives with the dictionaries; one test expectation (§6.3) |
| R5 | `getClientDictionary` in `lib/i18n/get-dictionary.ts` — the dictionary travelling as a prop | `b96be5c` | §2.17 |
| R6 | «ParseError» shown instead of a formula with a typo | `components/latex-answer-preview.tsx` (`a05dccf`) | §2.13 |
| R7 | `keepFirstSeenOrder`, `rememberOrder` | `lib/stable-list.ts` (`2d2d54a`, `7f771fd`) | §2.15 |
| R8 | An empty map from `/topics/{id}/conditions` when the database failed | `app/api/teacher/topics/conditions/route.ts` (`4063434`, `d436654`) | §2.9 |
| R9 | A red «Удалить» button in a row | `components/delete-button.tsx` has only `menu` and `icon` (`a2f04f3`) | §2.11 |

### 1.2 Dictionary keys that break the app after `npm run sync:i18n`

**Shell / shared: nothing breaks the compile.** Every one of the 77 errors belongs to an area:

| Owner | Where (`file:line`) | Removed / changed key → replacement |
|---|---|---|
| lessons | `src/mock/members/planner.ts:1255`, `tests/mock-planner-lessons.test.ts:918` | `apiPlanner.lesson.alreadyClosed` → `.alreadyStarted` |
| lessons | `src/screens/planner/PlannerLessonBoardScreen.tsx:427,464–468`, `planner/lessons/leaders-sheet.tsx:44` | `planner.lessonBoard.manage.{title, coLeaderLeave, coLeaderLeaveNoPrimary, coLeaderOnly, coLeaderOnlyNoPrimary}` → `.{more, deleteOnlyPrimary, deleteOnlyPrimaryNoName, leave…}` |
| lessons | `src/screens/planner/PlannerLessonsScreen.tsx:103,136` | `planner.lessonsList.{past, hintEmpty}` → past-lessons button text; `.empty` + `.hint` |
| lessons | `src/screens/planner/lessons/use-participant-caption.ts:49` | `planner.lessonBoard.noSubmissions` → `.overview.{idle, idleAbsent, noNumbers}` |
| whiteboard | `src/screens/board/{board-conditions-sheet:77, board-islands:331, board-room:450,697,810, board-selection-bar:63, board-text-sheet:52–87}.tsx` | `whiteboard.{conditions.noSource, tools.text, textDialog.*, selection.edit, banners.closedNow}` — the «Текст» tool is gone; `banners.closed` is now `{expired, cancelled, noAccess}` |
| teacher-students | `src/screens/teacher/card/homework-head.tsx:113,114,142` | `students.review.{pdfMenu, pdfAria}` → items `pdfTasks`, `pdfAnswers` of «⋯» |
| teacher-students | `src/screens/teacher/card/lessons-tab.tsx:111` | `students.lessons.composeHintEmpty` → `.composeHint`; the empty line is `.emptyOwn` (T) / `.empty` (D) |
| teacher-students / developer | `src/screens/teacher/students/delete-student-dialog.tsx:81,85` | `students.list.{deleteBefore, deleteAfter}` → `students.studentsManager.{deleteBefore, deleteLogin, deleteAfter, …}` |
| student | `src/screens/student/study/schedule-lesson-sheet.tsx:113,164` | `schedule.card.{withdrawingRequest, cancelling, releasing}` — a spinner on the control instead of a word |
| content (developer) | `src/screens/content/browse/topic-row.tsx:22` | `topics.list.activeMeta` → `.studentsForms` |
| developer | `src/screens/developer/panel/settings-tab.tsx` (10 lines from 83 to 264) | `planner.devPanel.settings` now holds an object (`callsModes`): the index type of a field label must exclude it |
| developer (stats) | `src/domain/platform-statistics.ts:508`, `src/screens/stats/**` (30 errors in 7 files), `tests/stats-logic.test.ts:63,252` | `planner.statistics.{pulse, teachers, risk.*, more.{title, aiPerStudent, aiJournalRows}, periods.30d}` — the page is rewritten |

Removed keys the app does not read (no action): `planner.common.pdf`, `planner.lessonBoard.live.{clock,
timeBarValue}`, `planner.lessonBoard.overview.{idleAlert, idleWarn, submittedMarked, noSubmissions, legendEmpty}`,
`schedule.card.releasing`, `whiteboard.selection.{text, image, hint}`, `whiteboard.conditions.{fromPdf, pdf*}`.

Values whose placeholders changed (they compile and render wrong if not followed): `planner.lessonBoard.live.{clockTimeUp,
clockOvertime}` lost `{elapsed}` / `{total}`; `planner.statistics.trend.{up, down}` lost `{comparison}`;
`planner.statistics.more.bank` lost `{withCondition}` / `{withAnswer}`.

### 1.3 ApiClient

Nothing removed. The shell member keeps its 11 methods.

---

## 2. Changed

### 2.1 Session: 30 days from the last visit **[DECISION] owner 22.12.2026** — [CODE] `lib/session-lifetime.ts`, `lib/auth.ts`

- The term slides: every authenticated request extends the session to `now + 30 days`, at most once a day.
  A session nobody used for 30 days expires as before (`401 sessionExpired`).
- A user has at most **20** sessions; the oldest (by `expiresAt`) are closed by a new sign-in. A sign-in deletes the
  user's *own* expired sessions, not everybody's.
- A failure of the database while the user is resolved is a **500, never a 401** (`AuthUnavailableError`, `c9d59e8`;
  the site's reason: «401 для мобильного приложения — выйти из аккаунта»). The app already signs out on
  `sessionExpired` only and falls back to the cached user on any other failure of `GET /me` — already so.

Mobile: port to ★ `src/domain/session-lifetime.ts` (the cookie half of the site's module is not ported, §4):

```ts
export const SESSION_TTL_DAYS = 30;
export function sessionExpiry(now?: number, ttlDays?: number): Date;
/** A day has passed since the last extension (a TTL of a day or two: half of it). */
export function isSessionExtensionDue(expiresAt: Date, now?: number, ttlDays?: number): boolean;
```

`src/mock/rules/auth.ts` `session()`: after the expiry check, `isSessionExtensionDue` → `expiresAt =
sessionExpiry(core.now())` on the row. `createSession` keeps the 20 newest sessions of the user;
`purgeExpiredSessions()` becomes `purgeExpiredSessions(userId)`. `LIMITS.sessionTtlDays` loses the word «absolute»;
★ `LIMITS.maxSessionsPerUser: 20`. **CORRECTION to `01` §4.1 and `90-addendum-1`**: «30 days, absolute, no sliding
renewal» no longer holds. Nothing on a screen shows the term. The token itself is not rotated by an extension.

### 2.2 Login limits: only failures count **[CODE]** `actions/auth.ts`, `lib/login-limits.ts` (`ecd040f`, `95d8a4b`, `4731bb8`)

| Scope | Was | Now | Counts |
|---|---|---|---|
| `login:ip` | 25 / 10 min sliding, never reset | **60** / 10 min sliding | failures only: a correct sign-in and a failure on our side give the hit back (`refundRateLimit`) |
| `login:ip-login` | 8 / 10 min sliding | unchanged | reset by a success; a failure on our side gives the hit back |
| `login:login` | 20 / 15 min fixed | unchanged | reset by a success |
| ★ `login:address-day` | — | **40** / 24 h fixed, address + login | reset by a success |
| ★ `login:login-day` | — | **400** / 24 h fixed, login | reset by a success |
| ★ `login:success` | — | **20** / 10 min sliding, user id | never refuses: past it a success no longer resets the counters above |

Order: shape → `login:ip` → `login:ip-login` → `login:login` → `login:address-day` → `login:login-day` (the first
refused one answers `429 rateLimited`) → credentials. A password set by a teacher or the developer clears `login:login`
and `login:login-day` of that login (`forgetLoginAttempts`); its `login:address-day` counters stay until their 24 hours
end ([CODE] `lib/login-limits.ts` @ `4731bb8`: «счёт по адресам — до ночи»). So after 40 failures from this device a
reset does not let the person in from it the same day.

- **Text.** `dict.login.rateLimitedFor` shows at most 60 minutes (the site clamps `min` on the page).
  `params.minutes` is already clamped in the mock; `LoginScreen.tsx` counts down from `retryAfterSeconds`, which can
  now be hours — clamp the shown minutes to 60 there too.
- **Journal.** A login that does not exist on the platform is written masked, `` `${login.slice(0, 2)}…` `` (people
  type their password into the login field; the journal lives for months): both `auth.login` failed and
  `auth.login_blocked`. `meta.limit` is `"address"` for the two address limits, `"account"` for the three persistent.
- **«Знакомое устройство»** (`lib/known-device.ts`: a signed cookie `shbz-device`, so that another person's failures
  do not lock the owner out). **[DECISION] here:** not modelled in the mock — the device is one address and there is
  no second person. **[PROPOSAL]** the HTTP login returns an opaque `deviceToken`; the app keeps it in secure storage
  across sign-outs and sends it with the next `POST /auth/login`.
- Mock: ★ `ctx.limits.refundSliding(scope, identifier): void` (drops the last accepted stamp).

### 2.3 A password made from the name **[CODE]** `lib/password-policy.ts` (`95d8a4b`)

Re-port `src/domain/password-policy.ts`:

```ts
export function isPasswordFromName(password: string, owner: { name: string; login: string }): boolean;
export function validatePasswordStrength(password: string, owner?: { name: string; login: string }): PasswordProblem | null;
```

New refusals, all with the existing problem code `common`: a dictionary word with up to four digits
(`COMMON_WORD_WITH_DIGITS`: «qwerty12», «student1», «Parol2026») and, with `owner`, the name, surname or login with up
to four digits («Smirnova-472»). Generated passwords («Smirnova-beku4725») still pass. `transliterateRuToLatin` is
already in `src/domain/password-generate.ts`.

Who passes `owner`: `validatePasswordChangeInput` (★ optional `owner` in its input), `validateNewAccountInput` /
`validateDeveloperAccountInput` (name + login of the form); `resetStudentPassword` and `resetTeacherPassword` check
without `owner` first, then with it once the account is found (same `400 invalidData` text). Forms show the same
problem before sending: `passwordFeedback(password, owner?)` and `canSubmitPassword(password, owner?)` in
`src/screens/teacher/students/account-form.ts` (owners teacher-students, developer).

**Old weak password at sign-in.** The site signs the person in and opens the settings with
`dict.settings.notices.passwordWeak` («Текущий пароль легко подобрать… Его лучше сменить прямо сейчас — форма ниже»).
**[DECISION] here — on the phone:** `LoginResponse` gains `passwordWeak?: true`; the role's home mounts as usual and
the shell opens `shell.settings` over it with the «Имя и пароль» sheet already open and the notice (tone `error`)
above the password form, whose title stays «Сменить пароль». Closing the sheet and «back» lead home; nothing is
forced, and it is shown once per sign-in. A link that brought the person here (`parseAppLink`, a call link) wins, as
on the site: then the settings do not open.

**[MOBILE]** The three demo teachers' `teacher123` is such a password (checked against `teacher@`, `teacher2@`,
`teacher3@example.com`). The mock therefore never sets the flag for a password from `DEMO_PASSWORDS`; the state is
shown by a persona of its own (§3.6).

### 2.4 Profile name **[CODE]** `actions/profile.ts`, `lib/utils.ts` (`16446ad`)

- Names of people go through `normalizePersonName` (invisible characters removed, NFKC) instead of
  `normalizeSingleLineText`: profile, new student, new account. Add to `src/domain/text.ts`, 1:1:
  `normalizePersonName(value: string): string`, `personNameKey(value: string): string` (one key for names that look
  the same: case, «ё/е», word order, Latin look-alikes). `normalizeUserName` and the two account validators in
  `account-validation.ts` use the first. Hermes accepts both regular expressions (checked with the repo's `hermesc`).
- **A student may not take a staff member's name**: `personNameKey(name)` equal to that of a TEACHER or DEVELOPER (and
  not his own current name) → ★ `409 infoNameTaken`, `dict.settings.notices.infoNameTaken` («Так зовут учителя школы.
  Напиши своё имя.»). The status is **[DECISION] here** (the site redirects with a code).
- **Limit** ★ `profile:name-update` 10 / 10 min sliding per user → `429 rateLimited`, text
  `dict.settings.notices.infoRateLimited`, `retryAfterSeconds`. `ProfileSection.tsx` disables «Сохранить» for that long
  with the same `useDurationLock` as `PasswordSection` (the notice names the ten minutes; no second countdown line).
- A changed name writes the journal row `profile.name_change` (category `DATA`, actor and target = the user, target
  label = the new name, text key `profile.name_changed`, `{ from, to }`); label `dict.planner.journal.actions`.
- `personNameKey` is also what makes two students namesakes in lists (`namesakeIds`, owner teacher-students).

### 2.5 Connection failures: one set of words **[CODE]** `lib/client-request.ts`, `lib/server-action.ts`, `dict.connection` (`cb843fd`, `4af9762`)

`dict.connection` = `{ offline, offlineStudent, offlineAny, serverFailed, updatedTitle, updatedText, reload }`:
`offline` for a teacher and the developer, `offlineStudent` for a student («ты»), `offlineAny` where both may read it.

**[DECISION] here (the same as `95-sync-student.md` §2.12):** the app takes these words and drops its own. The client's
`network` error is made in one place for every role, so it gets the site's text for screens both may read,
`dict.connection.offlineAny` («Нет связи с сервером — нужно проверить интернет и повторить.»).
- `ApiError.network(message)`: the mock's `errors.network()` renders `dict.connection.offlineAny`.
- `m.common.errors.network` and `m.shell.launch.failedBody` are **removed**. Users to switch to the same text:
  `load-failure.tsx`, `use-handout.ts`, `file-viewer.tsx` (×2), `progress-history-sheet.tsx`, `manual-add-sheet.tsx`,
  `draft-add-sheet.tsx`, `call-history.tsx`, `assign-tab.tsx`, `LoginScreen.tsx`, `LaunchScreen.tsx`. Texts of single
  forms that name what was lost (`dict.student.numberCard.noteOffline`, `lessonView.networkError`) stay with their areas.
- `m.common.errors.internalError` is removed: `500 internalError` says `dict.connection.serverFailed` («Сервер ответил
  ошибкой — через минуту можно повторить.»). `m.common.errors.generic` stays only for an exception that is not an
  `ApiError`.
- `login-error.ts`: `network` → `dict.connection.offlineAny`, `unknown` → `dict.connection.serverFailed`.
- **Time limits** ★ in `src/api/types/limits.ts`: `REQUEST_TIMEOUTS = { defaultMs: 20_000, longMs: 120_000 } as const`.
  An HTTP client ends a call without an answer after 20 s with `network`; 120 s for what the server does slowly
  (topic import, broadcast and service actions of the panel, deletions with files, the board's image and submission);
  for file uploads 120 s of *silence*, not of the whole upload. The mock never times out.

### 2.6 What stays on the screen when something fails

| On the site **[CODE]** | In the app |
|---|---|
| A tap on a link without a network keeps the page and says `offlineAny` for 5 s (`a8b4b2c`, `lib/offline-navigation.ts`) | already so: navigation is local, the offline strip says why, a never-opened screen shows `LoadFailure`. No toast is added |
| A form whose call got no answer keeps everything typed, the reason stands next to it (`4af9762`) | already so, except the login: `LoginScreen` clears the password on every failure. **Change:** keep it on `network` (the attempt never reached the server), clear it on every answer |
| A login that failed keeps the login (`4af9762`) | already so |
| «Выйти» without a network: a line by the button for 8 s, still signed in | **[DECISION] here:** the app keeps signing out locally (the session ends by its term); `01` §4.1 stands |
| A hung action releases the button after 20 s (`StuckActionRelease`) | `REQUEST_TIMEOUTS` (§2.5); there is no queue of actions to free |
| A background refresh that finds no server leaves the page alone and tries again after 3, 6, 12, 30 s, at once on «online» (`f988db0`, `lib/background-refresh.ts`) | **Change**, below |
| `error.tsx` of a section: «Раздел временно недоступен» + «Попробовать снова» + «На главную» | `LoadFailure`, `RouteErrorBoundary`: unchanged texts (`dict.shells.errorTitle / errorDescription`) |
| `app/error.tsx` — anything above the sections (`da5b90d`) | `RootErrorBoundary`: `dict.shells.{pageErrorTitle, pageErrorDescription, reload}` instead of the section's texts |
| `app/global-error.tsx` with its own built-in texts | not needed: the dictionaries are in the bundle and `RootErrorBoundary` brings its own providers |
| «Попробовать снова» re-reads the page from the server; the same error within 60 s → a full reload; no server → `offlineAny` under the buttons, nothing else happens (`components/use-error-retry.ts`) | **Change** in `RouteErrorBoundary`, below |
| 404: «Возможно, страницу удалили или в ссылке ошибка.» | arrives with the dictionary (`shells.notFoundDescription`) |
| «Сайт обновился — обновите страницу» (`1cf8061`) | not ported (§4) |

**Background refresh [DECISION] here.** A read the user did not ask for (a realtime event, a poll, the return to a
screen or to the app) that fails with `network` or `503 serviceUnavailable` **over data already on the screen** shows
nothing and is tried again after 3, 6, 12, then every 30 s, at once on reconnect; the red refresh notice stays for
every other failure and for a refresh the user pulled. Shared code:
- ★ `src/services/query/background-retry.ts`: `BACKGROUND_RETRY_DELAYS_MS = [3_000, 6_000, 12_000, 30_000] as const`,
  `backgroundRetryDelay(failures: number): number`; `refreshQueries` arms it per query and drops it on success, in the
  background, on sign-out (`cancelPendingRefreshes`).
- ★ `refreshFailureOf(query: LoadQueryState): { error: unknown } | null` in `src/components/load-failure/load-state.ts`:
  `null` for those two codes while `data !== undefined`, else the error. The areas' refresh notices
  (`*-refresh-error`) read it instead of `query.isError`.

**Retry of a crashed route [DECISION] here.** `RouteErrorBoundary`: the first «Попробовать снова» marks every query
stale and re-mounts the route. If the same path crashes again within 60 s, the cached answers are what breaks it:
when the device is online, the queries without observers are removed before the next re-mount; offline they are kept
and `dict.connection.offlineAny` appears under the buttons (`ErrorState` gets ★ `note?: string`, red small text,
announced). `«На главную»` is unchanged.

### 2.7 Notifications **[CODE]** `lib/notification-text.ts`, `lib/parent-calls.ts`, `lib/parent-call-state.ts`

Re-port `src/domain/notification-text.ts` (keep its `[MOBILE]` differences). What changed:

1. **`parent_call_due` is a summary** (`6a27e81`): params `{ count, overdue }` → title `plural(count,
   parentCall.summaryTitleForms)` («Пора позвонить: 27 учеников»), body `summaryOverdue` `{ n: overdue }` when
   `overdue > 0`, else `summaryDue`. Rows with `name` keep their old texts. Href `/developer/calls?scope=all`.
2. **`lesson-cancelled`** also reaches the students of an *assigned* lesson deleted before its start (`7c8f439`,
   22.12.2026): params `variant: "assigned"` → body `bodyAssigned` («Оно было назначено на {date}.») — no invitation to
   pick another lesson. An open lesson keeps the old body.
3. ★ **`whiteboard-pdf`** (`NOTIFICATION_TYPES.whiteboardPdf`): params `LessonTitleParams & { until, startsAt? }`; title
   `whiteboardPdf.title` with the display title, body `whiteboardPdf.body` with `{ date: formatDeadline(until) }`; href
   `/board/{lessonId}/pdf`. Emitted by the whiteboard area when a closed board's PDF is saved.
4. `lessonJoinDecided.bodyApproved` now says «на вкладке «Занятие»». Requests of latecomers still give the *teacher* no
   notification: they are a block of the lesson board (owner lessons).
5. Lesson moved / scheduled texts: unchanged.

`src/domain/parent-call-state.ts`: drop `shouldCreateParentCallNotification`; add 1:1 (Moscow days through
`moscow-time.ts` instead of the process clock):

```ts
export const PARENT_CALL_NOTIFICATION_TYPE = "parent_call_due";
export function compareParentCallUrgency(left: ParentCallReminder, right: ParentCallReminder): number;
export function pickParentCallPage<T extends { id: string; reminder: ParentCallReminder }>(
  students: readonly T[], take: number, linkedStudentId?: string | null): T[];
export type ParentCallSummary = { total: number; overdue: number; hasNews: boolean };
export function summarizeDueParentCalls(
  students: ReadonlyArray<{ createdAt: Date; lastReachedAt: Date | null }>, lastSummaryAt: Date | null, now?: Date): ParentCallSummary;
```

(`pickParentCallPage` and the list in portions: `95-sync-teacher-students.md` §2.1. The same file states the summary
rules of the mock from the side of the calls; the two texts agree.)

Mock (`src/mock/rules/notifications.ts`):
- `ensureParentCallReminders(developerId)` (still at most once a minute): `summarizeDueParentCalls` over all students and
  the time of the newest row whose href is `/developer/calls?scope=all`. `hasNews` → every unread `parent_call_due` row of the
  developer is marked read (the old per-student ones too) and one new row is created; no news → the numbers and the
  stored text of the unread summary are brought up to date, and it is marked read when `total === 0`.
- `markParentCallRemindersRead(studentId)` (after a `REACHED` call): marks the old per-student rows read as today, then
  refreshes the unread summaries of every developer the same way.
- `lessonCancelled(studentIds, lesson, variant?: "assigned")` — owner lessons calls it for both kinds.
- The staleness alert `dev_stale_checks` leaves out the checks that still wait in the queue of this process
  (`lib/developer-alerts.ts`): in the mock, those with a scheduled job (owner developer).

Navigation: `staffTarget` for `calls`: `studentId` → as today; else `scope=all` → `{ screen: "calls.list", scope: "all" }`
(a bare `/calls` still resolves to nothing). `resolveHrefTarget`: a new prefix `board` with `[lessonId, "pdf"]` →
`{ screen: "board.pdf", lessonId }` for every role (ScreenId, route and screen: `95-sync-whiteboard.md` A2).

**The device's own reminder [DECISION] here** — follows the owner's reason for the summary: `planParentCallReminders`
gives at most one local reminder per Moscow day at 10:00 for all students who become due that day: title
`plural(n, summaryTitleForms)`, body `summaryDue`, link `{ screen: "calls.list", scope: "all" }`, id `calls:<day>:due`.
`ReminderTexts` loses `parentCallTitle / parentCallBody / parentCallBodyNoCalls`, gains `parentCallTitleForms`,
`parentCallBody`. `ReminderSync` reads the overview with `scope: "all"` and the largest `show`: the list comes in
portions now, the most urgent first, and those who are not due yet stand after them.

The nightly deletion of read notifications older than 60 days (`pruneReadNotifications`) is not modelled: the bell
returns the newest 20.

### 2.8 Realtime: who refreshes, when, and how it reconnects **[CODE]** `lib/dashboard-refresh.ts` (`a5775e4`)

Port 1:1 to ★ `src/domain/dashboard-refresh.ts` (`UserRole`, `RealtimeEvent` from the app's types; no `connected`):

```ts
export type RefreshPlan = { delayMs: number; minGapMs: number };
export function planRefresh(input: { role: UserRole; userId: string; pathname: string; event: RealtimeEvent;
  random?: () => number }): RefreshPlan | null;
export function reconnectRefreshDelay(pathname: string, random?: () => number): number;
export function reconnectDelay(attempt: number, random?: () => number): number;
```

The app's URLs equal the site's paths, so the rule applies as it is. What it says: an own event of a student refreshes
in 1.5 s; an edit of the bank is spread over 30 s (students) / 10 s (staff) and only reaches the pages that show
problems; overview pages refresh at most once in 10 s; the lesson board and the student card refresh live and only for
their own lesson / student; **the developer's «Статистика», «Темы», «Журнал» and panel do not refresh on students'
actions**.

`use-realtime-bridge.ts` changes:
- `pathname` = the last path inside the role's tree (`usePathname` through a ref; `/settings`, `/notifications`,
  `/number-search`, `/file-viewer`, `/board/…` keep the path under them). It must not re-open the stream.
- For an event: `plan === null` → the prefixes of `invalidationPrefixesFor` are only marked stale (`refetchType:
  "none"`; `useRefetchOnFocus` reads them when their screen is shown); a plan → `refreshQueries` after
  `max(now + delayMs, lastRefresh + minGapMs)`; an earlier moment replaces a later one, never the other way.
- **The bell** stays outside the plan: for a student refreshed 1.5 s after every delivered event, as now; for staff only
  after a gap and on the return to the app — no realtime event creates a staff notification (**[DECISION] here**,
  mirrors the site, whose staff bell does not listen). `shell.getStreak`: unchanged.
- After a gap (a reconnect) everything the role shows is re-read once after `reconnectRefreshDelay(pathname)`; after the
  return to the foreground after **300 ms**.
- `STAFF_MEMBERS` stays the table of *what*; `planRefresh` decides *whether and when*.

Reconnect: `REALTIME.reconnectBackoffSeconds` is removed; the wait after the n-th refusal is
`max(retryAfterSeconds, reconnectDelay(n) / 1000)` — base `min(60 s, 4 s · 2^min(n, 4))` × 0.6 … 1.4. The mock uses
`random = () => 0.5` (4, 8, 16, 32, 60 s), so tests stay exact. A return to the app reconnects at once and starts the
count again (already so). The server closes a stream about a minute after *that* session ended; the mock already
closes it in `sessionChanged()`. The board's stream has rules of its own (`95-sync-whiteboard`). The six event kinds and
their shapes are unchanged; there is no event for calls.

### 2.9 «Не найдено» is not a failure **[CODE]** `components/shbz-number-search.tsx`, `lib/topic-conditions.ts` (`4063434`, `d436654`)

- **Number search**: only an answer «no such number» says so. `numberSearchErrorText(failure, fallback)`: the fallback for
  a failure without a text is `dict.connection.serverFailed`, not `dict.numberSearch.notFound`; the text for no answer
  already travels in the `ApiError`.
- **Statements of a topic**: `content.getTopicConditions` **rejects** (`503 serviceUnavailable`) when the read failed.
  An empty map for a topic with numbers is a failure too — port ★ `src/domain/topic-conditions.ts`:
  `export type TopicConditions = Record<string, string | null>;`
  `export function topicConditionsFrom(payload: unknown, numbersCount: number): TopicConditions | null;`
- ★ `<TopicConditionsNotice onRetry retrying? />` in `src/components/lesson-number-picker/`: a `Notice` (tone `warning`)
  with `dict.topics.widgets.conditionsFailed` and an outline button `dict.common.retry`, above the grid; the numbers stay
  selectable. `LessonNumberPicker` shows it (today a failed read is silent: `statements.isError ? {} : …`) and
  `assign-tab.tsx` uses it instead of its own notice; `m.teacher.assign.conditionsFailed` is removed.

### 2.10 Dates and the date-time picker — already so

- `formatDateText` (Safari's «Пн» and its own short months, `8a5076d`): the app has no `Intl`; its tables already print
  the server's forms («пн», «мар.», «Sept»). Add the site's cases to the tests only (§6).
- `zonedDayStart(dayKey, zone)`: already in `src/domain/time-zone.ts`.
- Picker (`a5a972f`): only keyboard navigation was added (`pickerDayByKey`, `pickerFocusDay`, `lib/listbox-keys.ts`) —
  the app uses the native pickers (§4).

### 2.11 «⋯» — everything rare **[DECISION] owner 22.12.2026, place 23.12.2026** — [CODE] `components/action-menu.tsx` (`a2f04f3`, `ebba25d`)

The site's rule: in a row of actions, a card or a list row stand the main action and at most one frequent one;
everything else is under «⋯»; deletion is last, under a line; «⋯» stands at the right edge; an action that is not
available is a disabled item **with the reason**, not a missing one; a safe action that is alone stays a button; an
error is shown next to «⋯», not in the menu. Always in «⋯»: delete, reset password, step down, cancel a sign-up.

**[DECISION] here — translated into the app's design** (`glass-over-paper.md` §1.2: a list row has no buttons):
- **A list row has no «⋯».** What the site keeps in a row's menu is in the «⋯» of the screen or sheet the row opens.
- **A pushed screen**: «⋯» is the last `IconButton` (`more`) of the `DetailAppBar` aside. **A card with actions**: the
  same button at the right edge of the action row (`marginLeft: 'auto'`), never on a line of its own at 320 pt.
- The menu is the shared `<ActionSheet>` (`src/components/action-sheet`). New in it:
  - `SheetAction.reason?: string` — with `disabled`, a muted caption under the label («Удалить может только Анна
    Петрова»); the row is dimmed but its reason is not (contrast); a disabled row does not close the sheet;
  - a hairline before the first `tone: "danger"` action, drawn by the sheet (`ActionMenuSeparator`); the owner lists it
    last;
  - ★ `<MoreButton name busy? onPress testID />` in the same folder: `IconButton icon="more"` with `accessibilityLabel
    = format(dict.common.moreActionsFor, { name })`; `busy` = the new `IconButton` prop ★ `loading` (a spinner in place
    of the glyph, no press) while the chosen action runs. A screen with a text of its own for the button (the lesson
    board, `lessonBoard.manage.more`) passes ★ `label` instead of `name`.
- Areas apply it: lessons (board, drafts, schedule), teacher-students (homework card, lessons tab, accounts), content
  (topic files, conditions and answers), student (sign-up). Not touched, as on the site: the student report button, the
  panel's «Действия», the whiteboard's drawing islands.

### 2.12 Empty places say why **[DECISION] owner's rule, site `CLAUDE.md` 22.12.2026** (`1631768`)

A message «здесь пусто, потому что…» is not a hint: it is visible with the hints off. In the app: `EmptyState.title` (or
the one muted line) is never wrapped in `<Hint>` and carries the reason in one line (design §1a). To fix:
`PlannerLessonsScreen` (`planner.lessonsList.empty`), `TeacherHomeScreen` (`teacherHome.pulse.empty` is inside `<Hint>`;
`attention.emptyText` may stay a hint — its title «Всё проверено» already says it), `lessons-tab.tsx`
(`students.lessons.emptyOwn` for a teacher — «Занятия с другими учителями здесь не показаны» —, `.empty` for the
developer). Topic files already say «файла нет» on the row. The second lines (`emptyHint`, `emptyFilteredHint`) stay
behind `hintsOn`.

### 2.13 Formulas: AI texts, typos, punctuation **[CODE]** `lib/latex-inline.ts`, `lib/latex-line-items.ts`, `lib/latex-formulas.ts` (`5444590`, `7253678`, `a05dccf`, `df80f35`, `d436654`)

1. **A formula KaTeX cannot read shows its source**, not «ParseError» — statements, answers and AI texts alike, in a
   neutral chip (soft fill, the text's own colour, monospace), inline or as a block. `renderTex(tex, displayMode, source
   = tex)` in `math-html.ts`; `.mc-error` takes ★ `--mc-soft` (`theme.colors.soft2`) and inherits the text colour (a
   whiteboard card included, if the whiteboard area agrees); a labelled display item shows the item without
   `\displaystyle`.
2. **A punctuation mark right after a formula does not start a line.** Re-port `src/domain/latex-line-items.ts`:
   `InlineMathSegment`, `splitInlineMath(line: string): InlineMathSegment[]`, `withMark(math: string, mark: string):
   string`. `parseInlineLine` is built on `splitInlineMath` (`MathInline` math gains `mark: string`; `inlineText`
   prints it); the renderer typesets `withMark(tex, mark)` and, when that fails, the formula alone followed by the mark
   as text.
3. **AI texts** (a recognised answer, a comment, an explanation) may hold formulas. Port ★ `src/domain/latex-inline.ts`:
   `InlineLatexSegment`, `splitInlineLatex(text: string): InlineLatexSegment[]` (`$$…$$`, `$…$`, `\(…\)`, `\[…\]`; «5$ и
   10$» is text), `shortenRecognizedAnswer(answer: string): string` (never inside a formula; 140 characters; five parts
   and more over 80 characters → first two, «…», last). The two copies in `student/work/logic.ts` and
   `teacher/card/review-logic.ts` are removed.
   ★ `<MathInlineText value variant? color? accessibilityLabel? testID />` in `src/components/math` (the site's
   `LatexInlineText`; one component for every area, props as in `95-sync-student.md` §2.8): without a formula — plain
   native `<Text>`; with one — one `MathView` document in the text's size and colour, built from `splitInlineLatex`.
   The screen reader gets the source text. A long recognised answer keeps the tap that unfolds it (the site's tooltip);
   the press target lies over the `WebView`.
   Users: `check-result-row.tsx`, `lesson-item-card.tsx` (student); `review-number-card.tsx` (teacher-students); the
   submission sheet of the lesson board (lessons), its error note included.
4. **The developer is told about typos**: ★ `src/components/math/latex-formulas.ts` (it needs KaTeX, so not in
   `src/domain`): `findBrokenFormulas(value: string): string[]`. Used by the content area under a saved condition /
   answer and in the import preview (`dict.topics.answerManager.brokenFormulas`, `dict.topics.importPanel.broken*`).

### 2.14 Contrast **[CODE]** `app/globals.css` (`400e6a7`) — the tokens already pass

The site raised three small-text colours to 4.5 : 1. Computed for the app's tokens on `pageBg`, `cardBg`, `softBg`,
`soft2`: `textMuted` 5.1 … 6.0 (light) / 6.3 … 8.2 (dark), `accentSolid` 4.6 … 5.3 / 9.6 … 12.5, green / yellow / red
text 5.6 … 7.0 / 6.9 … 12.5, text on the mint gradient 8.2 … 9.3. Nothing changes; a test pins it (§6). `greenSolid` and
`yellowSolid` are below 4.5 on light by design: bars and dots only, never text. The site's «дни огонька подписаны для
диктора»: owner student.

### 2.15 Stable lists **[CODE]** `lib/stable-list.ts`

Re-port `src/domain/stable-list.ts`: `keepFirstSeenOrder` and `rememberOrder` are replaced by

```ts
export function keepSeenRows<T>(seenRows: readonly T[], freshRows: readonly T[], keyOf: (item: T) => string): T[];
```

a shown row keeps its place **and stays even when the portion no longer holds it** (the student just called), with fresh
data when the server sent it; new rows follow. `keepFirstSeenGroup` now also keeps the *place* inside the group (a
homework completed on the screen does not jump). `src/components/stable-list`: `useStableOrder` → ★ `useSeenRows`
(it remembers rows, not keys; signature with `rows / put / drop` in `95-sync-teacher-students.md` §3.7, the area of its
only user, the calls list); `useStableGroups` (the homework review) keeps its signature.

### 2.16 A repeated action does not double **[CODE]** `lib/repeat-guard.ts`, `lib/homework-repeat.ts`, `lib/retry-until-done.ts` (`a6b1fb5`, `41ad67e`, `00ef2f4`)

The rule «never auto-retry a mutation» stands; a *person* presses again when the answer was lost. The contract
(conventions of `client.ts`): these methods are safe to repeat —

| Method | Same action | Window | Answer to the repeat |
|---|---|---|---|
| `teacherStudents.createStudent` | same teacher, name, login, password | 2 min | the student already created (not «ivanov2») |
| `studentWork.uploadHomeworkPhotos` | same homework, same bytes, the photo still attached | 10 min | success without a second photo; nothing left to store → `photos: []` |
| `teacherStudents.issueHomework` and the issue of a draft | same student, the same set of numbers | 60 s | the homework already issued |

Port 1:1: ★ `src/domain/repeat-guard.ts` (`createRecentMemory<Value>(windowMs, now?)`, `createRepeatGuard<Result>(windowMs,
isDone, now?)`), ★ `src/domain/homework-repeat.ts` (`HOMEWORK_REPEAT_WINDOW_MS`, `isSameNumberSet`), ★
`src/domain/retry-until-done.ts` (`retryUntilDone(attempt, deps?) → { retryNow, stop }`, pauses 3, 10, 30, 60 s) — the
last for the one small request that must arrive without the person knowing: «я в классе» (`studentWork.joinLesson`, owner
student, who also lets an attempt ask for a longer pause) — the second sanctioned exception to that rule after 94 R6.
The mock keeps the memories on the mock clock (`now: ctx.now`) and clears them with the dataset.

### 2.17 i18n **[CODE]** `lib/i18n/**` (`b96be5c`)

- The interface texts moved from `ru.ts` / `en.ts` to `client-ru.ts` / `client-en.ts` (type `ClientDictionary`); `ru.ts`
  = `{ ...clientRu, apiCommon, … }`. The key paths are the same. New section file `call.ts` (`dict.call`).
- **`scripts/sync-site-i18n.mjs` needs no change**: it takes every `dictionaries/*.ts`, all imports stay inside
  `lib/i18n`, `get-dictionary.ts` and `server.ts` stay excluded (dry run above). Changed files: `api-common`,
  `api-content`, `api-planner`, `api-student`, `en`, `planner`, `records`, `ru`, `schedule`, `student`, `students`,
  `topics`, `whiteboard`, `dictionary.ts` (a comment); new: `call`, `client-en`, `client-ru`. Unchanged: `format.ts`,
  `index.ts`, `locale.ts`.
- `src/i18n/get-dictionary.ts`: `getClientDictionary(locale)` returns `clientRu` / `clientEn` directly;
  `SERVER_ONLY_SECTIONS` stays (a test compares the two).
- «Занятие», never «урок»: the site guards it with a test; the app gets the same over `dict` and `m` (§6). No mobile
  string holds the word today (five code comments do).

### 2.18 Text from the outside **[CODE]** `lib/request-body.ts` (`8853f39`)

★ `src/domain/storable.ts` — the one home of both (the lessons' `lesson-starts-at.ts` imports the second):
`storableText(value: string): string` (removes U+0000 and halves of a surrogate pair — an
emoji cut by a length limit; the note must still be saved) and `isStorableDate(date: Date): boolean` (years 2000–2100).
**[MOBILE]** the mock's wrapper cleans every string of a plain-object / array argument once, before the member runs (the
site's `readJsonBody`); file uploads are left alone. Dates outside the years answer the endpoint's own «wrong date» text
(lesson start, homework deadline; owners).

---

## 3. Added

### 3.1 Types

```ts
// src/api/types/shared.ts
export type LoginResponse = { token: string; expiresAt: IsoDateTime; user: AuthenticatedUser; passwordWeak?: true };   // ✎

export type NotificationParamsByType = {                                                                               // ✎
  // …unchanged entries…
  "lesson-cancelled": LessonTitleParams & { startsAt: IsoDateTime; variant?: "assigned" };
  /** The PDF of a closed lesson board is kept until `until`. */
  "whiteboard-pdf": LessonTitleParams & { until: IsoDateTime; startsAt?: IsoDateTime };
  "parent_call_due":
    | { count: number; overdue: number }
    /** Rows before 22.12.2026, one per student; nothing creates them now. */
    | { state: "due" | "overdue"; name: string; days: number; hasReachedCall: boolean };
};

export type NavTarget =                                                                                                // ✎
  | { screen: "calls.list"; studentId: string }
  | { screen: "calls.list"; scope: "all" }                       // ★
  | { screen: "board.pdf"; lessonId: string }                    // ★ (ScreenId owned by whiteboard)
  | …;

// src/api/types/primitives.ts — NOTIFICATION_TYPES: ★ "whiteboard-pdf"
// src/api/types/limits.ts — ★ REQUEST_TIMEOUTS; ✗ REALTIME.reconnectBackoffSeconds; ★ LIMITS.maxSessionsPerUser;
//   ★ RETRY_AFTER_SECONDS.pdfBusy: 60
```

Database fields that shape DTOs (`prisma/schema.prisma`; each DTO belongs to its area): `Lesson.goneAttendance`
(attendance marks of deleted students → teachers' hours), `LessonWhiteboardPdf` (`expiresAt`, `pageCount`),
`LessonWhiteboard.pdfAttempts` and `LessonWhiteboardItem.weight` (the board's budget), `LessonParticipant.callRemovedAt`
(removed from the video call), `ServerHealthSample.eventLoopMaxMs`. Site settings (rows, no migration): `aiCheckModel`,
`aiCheckReasoningEffort`, `lessonCallsMode`, `lessonCallTeacherIds`. Nothing for the shell; `AuthenticatedUser` and the
session wire types are unchanged apart from `passwordWeak`.

### 3.2 ApiClient deltas (relative to `src/api/client.ts`; no method is added or removed by the shell)

```ts
// shell
login(input: LoginRequest): Promise<LoginResponse>;                               // ✎ + passwordWeak; limits §2.2
getMe(): Promise<MeResponse>;                                                     // ✎ sessionExpiresAt slides (any authenticated call extends it)
updateProfile(input: UpdateProfileRequest): Promise<UpdateProfileResponse>;       // ✎ + 409 infoNameTaken · 429 rateLimited
changePassword(input: ChangePasswordRequest): Promise<ChangePasswordResponse>;    // ✎ details.problem "common" also for a password made from the name
listNotifications(): Promise<NotificationsResponse>;                              // ✎ + "whiteboard-pdf"; parent calls are one summary
subscribeRealtime(listener, options?): () => void;                                // ✎ reconnect pauses §2.8 (doc comment)

// content (owner developer)
getTopicConditions(topicId: string): Promise<Record<string, string | null>>;      // ✎ rejects 503 serviceUnavailable instead of {}

// studentWork.downloadHomeworkPdf, teacherStudents.downloadHomeworkPdf, the request of planner.getHandoutUrl
//                                                                                   ✎ + 503 pdfBusy (retryAfterSeconds 60)
```

Conventions block of `client.ts` gains two paragraphs: the time limits (§2.5) and the three repeatable actions (§2.16).

### 3.3 Error codes

| Code | HTTP | Where | Text (dict leaf) |
|---|---|---|---|
| ★ `infoNameTaken` | 409 | `shell.updateProfile` | `settings.notices.infoNameTaken` |
| `rateLimited` | 429 | `shell.updateProfile` | `settings.notices.infoRateLimited`, `retryAfterSeconds` |
| ★ `pdfBusy` | 503, `retryAfterSeconds: 60` | homework PDFs, the lesson handout (the student report keeps `reportsBusy`) | `apiCommon.pdfBusy` («Сервер занят: сейчас собирается слишком много PDF…») |
| `internalError` | 500 | global | now `connection.serverFailed` |
| `network` | 0 | client | now `connection.offlineAny` |

`pdfBusy` differs from `pdfRendererUnavailable`: the file will come in a minute, so the app offers «Повторить» after the
wait and **not** the HTML version (`HandoutNotice`, the PDF buttons of a homework). `dict.apiCommon.documentRefusal` is a
page of the browser tab and is not used. Codes of calls, photos, the board and lessons: their areas.

### 3.4 Limits (`src/api/types/limits.ts` is shared — one edit, every owner's numbers)

| Key | Was → is | Owner of the behaviour |
|---|---|---|
| `RATE_LIMITS["login:ip"]` | 25 → 60 (failures only) | shell |
| ★ `login:address-day`, `login:login-day`, `login:success`, `profile:name-update` | §2.2, §2.4 | shell |
| `create-student` | 20 → 60 / 10 min (`9f10b88`) | teacher-students |
| `api:pdf-export` | 5 → 40 / 5 min (`e66a1c3`) | teacher-students |
| `AI_QUEUES.checkQueueMax` | 60 → 200 (`875fb96`) | student / developer |
| `SiteSettings.aiCheckConcurrency` | 1..8 → 1..16 | developer |
| calls, board, personal AI shares, 100 numbers in a homework | new | calls, whiteboard, student, teacher-students |

`RateLimitRule.per` gains nothing: the new persistent login rows use `"address+login"` and `"login"`; `login:success` is
`"user"`.

### 3.5 Mock rules (shell)

1. `src/mock/rules/auth.ts` — sliding term, 20 sessions, own expired sessions (§2.1).
2. `src/mock/members/shell.ts` `login` — order, refunds and resets of §2.2; masked unknown login; `passwordWeak: true`
   when `isPasswordFromName(password, user)` and the password is not one of `DEMO_PASSWORDS`.
3. `updateProfile` — `normalizePersonName` → limiter → staff name → write → journal row when the name changed (§2.4).
4. `changePassword` — `owner` in the validation. Password change, reset and account deletion also end the person's place
   in a running call (`removeUserFromCalls`, hook of the calls area).
5. `src/mock/rules/notifications.ts` — §2.7. `src/mock/rules/realtime.ts` — `reconnectDelay` (§2.8).
6. `src/mock/rules/errors.ts` — texts of `network` and `internal`, ★ `pdfBusy()`. `MockApiClient.ts` — clean arguments
   (§2.18); a forced `serviceUnavailable` on `*.downloadHomeworkPdf` and on the PDF form of `planner.getHandoutUrl` stays
   what it is; ★ `ForcedError` value `"pdfBusy"` reaches the new state from the Demo data screen.
7. `src/mock/rules/rate-limit.ts` — `refundSliding`.

### 3.6 Fixtures (`FIXTURES_REVISION` 8)

- `notifications.ts`: the developer keeps the three old per-student `parent_call_due` rows (one read, two unread) — the
  first bell read turns the two off and creates the summary. At `TEST_T0`: 3 due (Артём 35 days, Софья 40, Мария 30), 1
  overdue (Кирилл 50) → «Пора позвонить: 4 ученика» / «Просрочено, 45 дней и дольше без разговора: 1. Они первые в
  списке.»
- The rows `lesson-cancelled` with `variant: "assigned"` (Илья) and `whiteboard-pdf` come with the student's and the
  whiteboard's fixtures.
- Лев Без-Учителя (`lev@example.com`): password `lev-2026` (made from the login) → `passwordWeak`; he joins
  `DEMO_PERSONAS` as the 18th row, note: «Old password made from the login: sign-in opens the settings with the request to
  change it.» `demoPasswordFor` gets this one exception.
- `journal.ts`: one row `profile.name_change`; one `auth.login` failed row with a masked login («ma…»).
- `coverage.ts`: rows for the summary, the weak password, the name taken, the 60-failure device lock.

### 3.7 Screens and navigation

No new ScreenId in the shell. Changes:

| Screen | Roles | Route | Placement | Change |
|---|---|---|---|---|
| `auth.login` | — | `/login` | root stack | password kept on `network`; minutes ≤ 60; words of `dict.connection` |
| `auth.launch` | — | `/` | root stack | `restoreFailed` text `connection.offlineAny` (its look is a task of its own) |
| `shell.settings` | S T D | `/settings ?passwordWeak=1` | root stack, push | ★ param `passwordWeak?: true`: the «Имя и пароль» sheet opens with the notice; opened by `ShellEffects` after a sign-in that answered `passwordWeak` |
| `shell.notifications` | S T D | `/notifications` | root stack, sheet | summary and board-PDF rows; no layout change |
| `shell.numberSearch` | S T D | `/number-search` | root stack, modal | failure texts §2.9 |
| `calls.list` | T D | `/teacher/calls`, `/developer/calls` `?studentId ?scope=all` | tabSegment | ★ param `scope?: "all"`: the list opens on «Все ученики» without a highlighted row (as `studentId` already does) |
| `board.pdf` | S T D | `/board/[lessonId]/pdf` | overlay | owned by `95-sync-whiteboard`; the shell only resolves the href |

The dock is unchanged.

### 3.8 Icons

`scripts/build-lucide-icons.mjs` `ICONS` (then regenerate). For the call controls (use: the calls area); all glyphs exist
in the installed `lucide-static`. Already in the app: `users`, `sliders`, `maximize`, `arrowUpRight`.

| App name | Lucide glyph | Site name |
|---|---|---|
| `mic` / `micOff` | `mic` / `mic-off` | `mic` / `mic-off` |
| `video` / `videoOff` | `video` / `video-off` | `video` / `video-off` |
| `screenShare` | `monitor-up` | `monitor` |
| `pin` | `pin` | `pin` |
| `flipCamera` | `switch-camera` | `flip-camera` |
| `phoneOff` | `phone-off` | `phone-off` |
| `minimize` | `minimize` | `minimize` |
| `smallWindow` | `picture-in-picture-2` | `small-window` |

`type` (the board's «Текст» tool) loses its last user when the whiteboard area removes the tool.

### 3.9 The visual check **[CODE]** `tests/visual/**` (`125ab81`) → **[MOBILE]** `npm run test:visual`

The site compares **20 pages × 3 sizes** pixel for pixel (`maxDiffPixels: 0`; animations and caret off) and checks that
nothing sticks out of the right edge: phone 390 × 844 and tablet 768 × 1024 in WebKit, desktop 1440 × 900 in Chromium;
light theme, Moscow time, the clock stopped on the server and in the browser, seeded data with one very long and one
very short name. Pages: login; student — home, homeworks, a homework, schedule, lesson, theory, a number, settings;
teacher — home, students, a student, review, assign, lessons, new lesson, lesson board, schedule, topics, calls.

For the app **[DECISION] here** (built by the design-QA task, on top of `npm run export:web`, `scripts/serve-web.mjs` and
the Playwright that `scripts/shot.mjs` uses — no new dependency):
- the same 20 screens plus the launch screen, accounts, the panel, statistics, the whiteboard and a call; phone 390 ×
  844, the narrow phone 320 × 568 (the site's own floor for «⋯»), tablet 820 × 1180 upright and 1180 × 820; light and
  dark;
- the browser clock fixed, the mock seeded at that moment (`T0` = the fixed time) with zero latency and the scripts off
  (`boardScript`); fonts loaded; animations off; selectors with `:not([inert] *)`;
- checks per shot: no element past the right edge, no text cut inside a button or a dock item, difference to the
  reference = 0; references per platform.

Glass is drawn by the system on iOS 26, so the check covers layout, not the look of glass.

---

## 4. Not ported (one-line reasons)

- **Cookie half of the session** (`SESSION_SEEN_COOKIE`, 400-day cookie, middleware renewal, `sessionCookiesToRenew`) — the
  app keeps a token in secure storage.
- **`shbz-device` cookie** — a proposal for the HTTP server (§2.2).
- **«Сайт обновился»** (`lib/site-updated.ts`, `loadCode`, `X-Site-Build`, `/api/ping`) — an app build carries its own
  code; a minimum supported version is a question for the HTTP server.
- **`offline-notice`, `stuck-action-release`, `in-place-navigation`, `ClickShield` (its one use in the app:
  `95-sync-student.md` §2.2 item 9), `app-link` prefetching, navigation progress** — browser and Next.js behaviour. The
  400 ms guard of the confirm dialog is **not** in this list: §7 item 2.
- **`app/global-error.tsx` texts, `applyStoredPrefs`** — `RootErrorBoundary` already has theme, language and texts.
- **`documentAwareRefusal`, `dict.apiCommon.documentRefusal`, `documentAwareDenial` of `/files`** — files open in the app's
  viewer, which shows the error itself.
- **Keyboard work** (picker arrows, listbox keys, focus trap, focus return, bell with Tab) — native controls; `Dialog` and
  sheets hold focus themselves.
- **`formatDateText`** — no `Intl` in the app (§2.10).
- **`setLocaleAction` errors, theme flash on load** — the language and the theme are local and applied at once.
- **Logout that fails and stays signed in** — §2.6.
- **`pruneReadNotifications`** — invisible behind the newest 20.
- **Security of the server** (IPv6 `/64` limits, nginx headers, body-size guards, session probe of streams, password race
  under a row lock, Chromium sandbox, photo metadata, Docker, CI, scripts) — server only; the race with a reset ends as
  the existing `401 invalidCredentials` / `403 passwordCurrent`.
- **Speed and load** (React patch, caches by student, counts, connection pool, HEIC worker, render queue, S3 retries,
  database backup, `AppLink`) — server only; what a user sees of them: `pdfBusy`, «Показать ещё» portions (areas).
- **Deployment, nginx, staging, Telegram bot, `/api/ping`, link preview address, local Montserrat** — infrastructure.
- **`api:file-revalidate`, `?thumb=1` / `?preview=1`** — HTTP caching; the mock serves local files (the board's preview
  size: whiteboard).
- **Layout fixes found on the site's screenshots** (`0c077a6`) — web layout; the app's own check is §3.9.

---

## 5. Checklist — mobile files

Shared layer (this area):

- [ ] `npm run sync:i18n -- /home/user/web_shetya` → `src/lib/i18n/**` (17 changed, 3 of them new files); `src/i18n/get-dictionary.ts` (§2.17).
- [ ] `src/api/types/{shared,primitives,limits}.ts` (§3.1, §3.4), `src/api/client.ts` doc comments (§3.2); error codes `infoNameTaken`, `pdfBusy` in `EndpointErrorCode`.
- [ ] New in `src/domain/`: `session-lifetime.ts`, `dashboard-refresh.ts`, `topic-conditions.ts`, `latex-inline.ts`, `repeat-guard.ts`, `homework-repeat.ts`, `retry-until-done.ts`, `storable.ts`.
- [ ] Re-ports in `src/domain/`: `password-policy.ts`, `account-validation.ts`, `text.ts`, `notification-text.ts`, `parent-call-state.ts`, `stable-list.ts`, `latex-line-items.ts`.
- [ ] `src/i18n/mobile/common.ts` (− `errors.network`, `errors.internalError`), `shell.ts` (− `launch.failedBody`), `teacher.ts` (− `assign.conditionsFailed`).
- [ ] `src/components/math/`: `math-html.ts`, `parse-math-content.ts`, `math-styles.ts`, `math-inline-text.tsx`, `latex-formulas.ts`, `index.ts`.
- [ ] `src/components/action-sheet/` (`reason`, separator, `more-button.tsx`), `src/ui/icon-button.tsx` (`loading`); `src/components/stable-list/` (`useSeenRows`); `src/components/lesson-number-picker/` (`topic-conditions-notice.tsx`); `src/components/load-failure/` (`refreshFailureOf`, words).
- [ ] `src/services/query/background-retry.ts`, `refresh-queries.ts`; `src/services/realtime/{use-realtime-bridge,invalidation}.ts`; `src/services/notifications/reminders.ts`.
- [ ] `src/navigation/targets.ts`, `routes.ts` (table comment, `ScreenParams`, `parseAppLink`, hrefs), `src/app/settings.tsx`, the two `calls.tsx` routes.
- [ ] `src/providers/session-provider.tsx`, `shell-effects.tsx` (`passwordWeak`).
- [ ] `src/screens/shell/`: `LoginScreen.tsx`, `login-error.ts`, `LaunchScreen.tsx`, `RouteErrorBoundary.tsx`, `NumberSearchScreen.tsx`, `SettingsScreen.tsx`, `settings/{ProfileSection,PasswordSection}.tsx`; `src/ui/error-state.tsx` (`note`).
- [ ] `scripts/build-lucide-icons.mjs` + generated file, `src/ui/icon.tsx`.
- [ ] `src/mock/`: `rules/{auth,errors,notifications,rate-limit,realtime}.ts`, `members/shell.ts`, `MockApiClient.ts`, `controls.ts`, `testing.ts`, `fixtures/{people,personas,notifications,journal,coverage,index}.ts`.
- [ ] `CLAUDE.md` (sessions, «⋯», empty states, connection words), `docs/foundation.md`, `docs/design/glass-over-paper.md` (rule of «⋯»).

Handed to other owners (same sync, or the app does not compile / behaves two ways): every row of §1.2; `useSeenRows` in
the calls list; `MathInlineText` in the four places of §2.13; `refreshFailureOf` in the refresh
notices; «⋯» of §2.11 and the empty lines of §2.12; `lessonCancelled(…, "assigned")` and the wording of the lesson board
(lessons); emission of `whiteboard-pdf`, `board.pdf` (whiteboard); `calls.list` `scope` (calls); `owner` in the password
forms (teacher-students, developer); the numbers of §3.4; `removeUserFromCalls` (calls).

---

## 6. Tests

### 6.1 Port from the site (adapt imports; `SCHOOL_ZONE` for `Europe/Moscow`)

| Site test (`/home/user/web_shetya/tests/`) | Mobile test |
|---|---|
| `session-lifetime.test.ts` (extension cases) | ★ `tests/domain-session-lifetime.test.ts` |
| `password-policy.test.ts` (new cases) | `tests/domain-password-policy.test.ts` (extend) |
| `utils.test.ts` (`normalizePersonName`, `personNameKey`) | ★ `tests/domain-person-text.test.ts` |
| `dashboard-refresh.test.ts` | ★ `tests/domain-dashboard-refresh.test.ts` |
| `record-text.test.ts` (summary, assigned lesson, «Занятие») | `tests/domain-record-text.test.ts` (extend; add `whiteboard-pdf`) |
| `parent-call-state.test.ts` | `tests/domain-parent-call-state.test.ts` (replace the `shouldCreate…` cases) |
| `latex-inline.test.ts` | ★ `tests/domain-latex-inline.test.ts` |
| `latex-line-items.test.ts` (`splitInlineMath`, `withMark`) | `tests/math-parse.test.ts` (extend) |
| `latex-formulas.test.ts` | ★ `tests/math-broken-formulas.test.ts` — the list of `findBrokenFormulas` equals the sources `renderMathHtml` shows |
| `stable-list.test.ts` | `tests/domain-stable-list.test.ts` (re-port) |
| `topic-conditions.test.ts`, `repeat-guard.test.ts`, `homework-repeat.test.ts`, `retry-until-done.test.ts` | ★ `tests/domain-<same name>.test.ts` |
| `request-body.test.ts` (`storableText`, `isStorableDate`) | ★ `tests/domain-storable.test.ts` |
| `time-zone.test.ts` (Safari months and weekdays) | `tests/domain-dates.test.ts` (extend: `мар.`, `июн.`, `июл.`, `Sept`, lower-case weekdays) |
| `i18n.test.ts` («урок») | `tests/i18n.test.ts` (extend: no «урок» in `dict` and in every `m.*` ru string) |

### 6.2 New

- `tests/mock-shell.test.ts`: the term slides once a day and ends 30 days after the last call; the 21st session closes
  the oldest; 60 failures lock the device, 100 successes do not; the day limits; masked unknown login; `passwordWeak`
  for Лев and not for `teacher@example.com`; name taken by a look-alike, name limit, journal row; one parent-call
  summary, its numbers after a `REACHED` call, no second one without news, a new one after a new debt.
- `tests/nav-targets.test.ts`: `/developer/calls?scope=all`, `/board/{id}/pdf`; a bare `/developer/calls` → null.
- `tests/shell-routes.test.ts`: `passwordWeak`, `scope` round trips.
- `tests/shell-services.test.ts`: null plan marks stale without a read; the gap; the staff bell; one local call reminder a day.
- `tests/shell-query-client.test.ts`: background retry pauses; `refreshFailureOf`.
- `tests/theme.test.ts`: contrast ≥ 4.5 of the text tokens of §2.14 on the four surfaces, both themes.

### 6.3 Existing expectations that change with the dictionaries

`tests/mock-shell.test.ts:539` and `tests/domain-record-text.test.ts:139` («Урок» → «Занятие»);
`tests/domain-platform-statistics.test.ts:98`, `tests/stats-logic.test.ts` (9 tests) and
`tests/developer-server-monitor-logic.test.ts:139` (developer); `tests/mock-content-import.test.ts:217,246` (content);
`tests/mock-planner-lessons.test.ts:912` (lessons). With this file also: `tests/mock-shell.test.ts` — «The TTL is
absolute», «locks the whole device after 25 attempts», 17 → 18 personas, the parent-call tests and the counts of the
developer's bell (10 rows / 6 unread → 9 / 3); `tests/mock-fixtures.test.ts:60` (Лев's password);
`tests/student-work-logic.test.ts:101` (the shortening moved to the domain).

Not ported: `focus-trap`, `listbox-keys`, `action-menu-position`, `datetime-picker-value` (keyboard cases),
`client-request*`, `server-action`, `background-refresh`, `site-updated`, `in-place-navigation`, `document-refusal`,
`known-device`, `session-user-cache`, `api-json`, `fonts`, `patch-react`, `public-url` (§4).

---

## 7. Added by the completeness pass

Every commit of `af41b25..437cbe8` was walked again. What §1–§6 did not say:

1. **`/call/…` and `/demo` keep the path under them.** §2.8 lists the overlay routes over which `planRefresh` still
   gets the path of the role's tree (`/settings`, `/notifications`, `/number-search`, `/file-viewer`, `/board/…`). The
   list is `OVERLAY_SEGMENTS` (`src/navigation/routes.ts:270`), which also holds `demo` today and gains `call`
   (`95-sync-lesson-call.md` §3.8.1). `use-realtime-bridge.ts` reads that constant instead of a list of its own;
   otherwise a lesson page under an open call or under the call page stops refreshing.
2. **A double tap on the button that opens a confirmation must not close it.** [CODE] `components/confirm-dialog.tsx`
   @ `10de4c2` (`DOUBLE_CLICK_MS = 400`): the second tap lands on the backdrop of the window that has just opened. The
   app has the same hole: the scrim of `src/ui/bottom-sheet.tsx` calls `requestClose` from its first frame, and
   `Dialog` is such a sheet. **[DECISION] here:** while `400 ms` have not passed since `visible` became true, a press
   on the scrim of a `Dialog` does nothing. ★ `BottomSheet` prop `scrimGuardMs?: number` (default 0; `Dialog` passes
   400). Cancel, drag and Android back work at once. Ordinary sheets keep closing at once, as the site's other windows
   do.
3. **Values that changed under the same key.** They arrive with `npm run sync:i18n` and need no code; listed so that
   nobody takes them for drift (the ones with a consequence have their own section):

   | Namespace | Leaves |
   |---|---|
   | `apiContent` | `topicImport.fileTooBig` («…на файлы по 200–300 задач: каждый станет отдельной темой») |
   | `audit` | `aiKinds.{lessonChecks, plans}` («занятие» instead of «урок»: the summaries of **stored** `ai.refused` rows change too, they are rendered when shown) |
   | `topics` | `importPanel.duplicateTitle`, `lib.import.tooMany` (→ `95-sync-developer.md` §7 item 3) |
   | `student` | `fileCard.openShort` («Открыть»; no app code uses the key) |
   | `students` | `review.{pdfTasks, pdfAnswers}` (→ teacher-students §3.7) |
   | `planner` | `lessonBoard.live.{clockTimeUp, clockOvertime}`, `lessonBoard.overview.allMarked` (lower case: it stands inside a line now), `lessonBoard.notOpened` (en only), `lessonDelete.label` (→ lessons §1.6), `statistics.{periods.week.span, trend.up, trend.down, more.aiJournal, more.bank}`, `devPanel.{broadcast.searchPlaceholder, broadcast.nonePicked, settings.modelHint, settings.checkConcurrencyHint, actions.testAiHint, actions.unfreezeHint, status.server.metrics.eventLoop.*}` (→ developer) |
   | `notifications` | `lessonJoinDecided.bodyApproved` |
   | `whiteboard` | `help.keys.shapes` (keys are not shown in the app) |
   | `shells` | `notFoundDescription` |

   Changed namespaces altogether: `student`, `students`, `topics`, `planner`, `schedule`, `whiteboard`, `common`,
   `connection` ★, `shells`, `settings`, `call` ★, `apiCommon`, `apiContent`, `apiPlanner`, `apiStudent`, `audit`,
   `notifications`.
4. **Already so, checked:** «Показать ещё» shows its progress and never throws the list to the top (`5fd4b42`,
   `components/show-more-link.tsx`): `TeacherStudentsScreen`, `DeveloperAccountsScreen`, `DeveloperJournalScreen` and
   the lesson chooser pass `loading` and keep the previous rows. The new portions (lessons, calls, schedule, students
   of the statistics) must do the same. A delete that did not reach the server leaves its dialog open with the reason
   (`4af9762`, `components/delete-button.tsx`): the dialogs of a student, a teacher, a topic, a topic file and a
   homework already do. A half-written broadcast survives another tab of the panel (`6299ab2`): every tab of
   `DeveloperPanelScreen` stays mounted.

Tests: `tests/shell-services.test.ts` — with `/call/les_live` and `/board/les_live` on top the plan is the one of the
page below; `native-tests/` — a scrim press 200 ms after a `Dialog` opened does not call `onCancel`, one at 450 ms
does. `tests/mock-shell.test.ts` — a password reset lifts `login:login` and `login:login-day`, not
`login:address-day`.
