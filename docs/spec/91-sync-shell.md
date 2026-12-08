# 91 — Site sync: shell and cross-cutting rules (auth, settings, time zone, notifications, search, realtime, navigation, icons, i18n, auto-titles, solution photos)

Addendum to `00-unified-contract.md`, the owner specs `01`–`09` and addenda `90-addendum-1` … `90-addendum-6`.
It records how the web site changed **after** the mobile spec was extracted and tells the mobile implementers
what to remove, change and add in the shell and in the rules every area shares. Other areas (students, planner
and schedule, homework, developer content) get their own `91-sync-*.md`; where a rule here touches their
screens it says so and stops at the contract level.

**Baseline.** The mobile copy of the site dictionaries (`src/lib/i18n/**`, synced 2026-11-16) is byte-identical
to site commit `fee5be8` (2026-11-12) — that is the "before" of every dictionary diff below. Behaviour diffs
were read against the site history 2026-11-17 … `dbab757` (2026-12-08); the «Мобильный дизайн…» commits of
2026-11-19 … 23 were reverted by `7ffa643` and are ignored.

Markers: **[CODE]** — a fact read from the site code (paths relative to `/Users/deshchetinin/Desktop/shbz-edu`);
**[DECISION]** — a choice made by this addendum or by the owner (owner decisions are marked «owner»);
**[MOBILE]** — exists only in the app; **[PROPOSAL]** — for the future `/api/mobile/v1` server.
A line starting with **CORRECTION to `<file>` §x** replaces that statement.

Owner decisions this addendum implements: keep mock data (no real server); show dates in the device time zone
like the site, rules stay Moscow; the dock equals the site's sections («Расписание» replaces «Группы»;
«Звонки» is a switch in the «Ученики» / «Аккаунты» header, not a dock item; developer statistics and journal
live inside the developer panel).

---

## 1. Removed

### 1.1 Navigation items and screens

- **[CODE]** `components/dashboard-nav.tsx` `buildNavItems`: the teacher has no «группы» and no «звонки»
  item; the developer has no «звонки» and no «статистика» item. Groups are gone from the platform
  (commit `1f31f9b`, CLAUDE.md «Групп учеников нет»).
- Screens removed from the registry: `groups.list`, `groups.detail` (and their routes
  `src/app/(teacher)/teacher/(tabs)/groups/**`). Their data/API removal is owned by the groups/students sync
  addendum; here: no section, no `NavTarget`, no title key.
- Tab routes removed: teacher `(tabs)/calls.tsx` and `(tabs)/groups/**`; developer `(tabs)/calls.tsx` and
  `(tabs)/statistics.tsx` as **tabs** (the screens stay, re-homed in §2.1).
- The teacher's phone «ещё» item and its overflow sheet: with five site sections the phone dock has room for
  all of them (§2.1). `dockHasMore` / `dockOverflow` become always-false / empty. Settings stay reachable from
  the avatar in the header (`glass-over-paper.md` §5).
- **CORRECTION to `90-addendum-2.md` B (decision N2)**: «The developer nav has no planner item» is no longer
  true — the site's developer nav has «занятия» (`/developer/lessons`) and «расписание»
  (`/developer/schedule`). N2 is withdrawn: `planner.*` screens are registered for DEVELOPER (§2.1). N3
  (groups) is moot — groups no longer exist.

### 1.2 Dictionary keys (disappear on the next `npm run sync:i18n`)

| Key | Was | Replacement |
|---|---|---|
| `nav.teacher.groups` | «группы» / "groups" | — |
| `nav.teacher.calls`, `nav.developer.calls` | «звонки» / "calls" | page title `planner.calls.title` «Звонки родителям» (§2.1) |
| `nav.developer.statistics` | «статистика» | panel page label `planner.devPanel.pages.statistics` «Статистика» |
| `apiCommon.groupNotFound` | «Группа не найдена.» | — (code `groupNotFound` leaves §0's 404 list) |
| `topics.history.timeZone` | «МСК» / "MSK" | — (history times are shown in the device zone, no suffix) |
| `teacherHome.topics` / `.students` / `.calls` | three home cards | `teacherHome.next` / `.attention` / `.reference` / `.pulse` (teacher sync addendum) |

**CORRECTION to `00-unified-contract.md` §0** (404 row): drop `groupNotFound` and the path parameter
`{groupId}`.

### 1.3 Behaviour

- **[CODE]** `app/api/notifications/route.ts`: a TEACHER's `GET` no longer creates parent-call reminders; only
  a DEVELOPER's does (§2.4).
- **[CODE]** `components/account-settings-view.tsx`: the number-search field left the settings page header
  (the search is in the site header on every page, `components/header-number-search.tsx`). The app already has
  search in the header; nothing on `shell.settings` searches.
- **CORRECTION to `09-data-i18n-math.md` §6.2 rules 1, 3 (second sentence), 4 (the "deadlines calendar grid"
  and "same day in the notification formatter" items) and 5** — superseded by §2.2: the app no longer shows
  or enters Moscow wall-clock time.

---

## 2. Changed

### 2.1 Navigation: sections per role, dock, segments, routes

**[CODE]** `components/dashboard-nav.tsx` `buildNavItems` + `lib/i18n/dictionaries/ru.ts` `nav`. Settings is
the gear on the site (avatar in the app), never a dock item.

| Role | Site sections, in order (label key → ru / en) | Site paths that light the section |
|---|---|---|
| STUDENT | `overview` обзор · `lesson` урок · `homeworks` дз · `deadlines` **расписание / schedule** · `theory` теория · `info` общая инфа | `/student` (exact) · `/student/lesson*` · `/student/homeworks*` · `/student/deadlines*` · `/student/theory*` · `/student/info*` |
| TEACHER | `overview` обзор · `topics` темы · `students` ученики · `lessons` занятия · `schedule` **расписание** | `/teacher` (exact) · `/teacher/topics*` · `/teacher/students*` **and** `/teacher/calls*` · `/teacher/lessons*` **and** `/teacher/homework-plans*` · `/teacher/schedule*` |
| DEVELOPER | `topics` темы · `accounts` аккаунты · `lessons` занятия · `schedule` расписание · `panel` дев-панель | `/developer/topics*` · `/developer/accounts*` **and** `/developer/calls*` · `/developer/lessons*` **and** `/developer/homework-plans*` · `/developer/schedule*` · `/developer/panel*` (journal and statistics included) |

Role homes unchanged (`roleHome`, `lib/utils.ts`): `/student`, `/teacher`, `/developer/topics`.

**CORRECTION to `00-unified-contract.md` §3.1 and to `docs/design/glass-over-paper.md` §5 (dock table)** —
the dock content (layout and motion of the dock are unchanged):

| Role | Phone dock | Tablet dock |
|---|---|---|
| Student | обзор · урок · дз · расписание · теория | the same + инфа |
| Teacher | обзор · темы · ученики · занятия · расписание (no «ещё») | the same |
| Developer | темы · аккаунты · занятия · расписание · дев-панель | the same |

`NAV_SECTIONS` (`src/navigation/registry.ts`), all `placement: "tab"` except the student's `info` (`"more"`)
and the gear rows:

```ts
TEACHER: [
  { screen: "teacher.home",    labelKey: "nav.teacher.overview", webPath: "/teacher",          placement: "tab" },
  { screen: "content.topics",  labelKey: "nav.teacher.topics",   webPath: "/teacher/topics",   placement: "tab" },
  { screen: "teacher.students",labelKey: "nav.teacher.students", webPath: "/teacher/students", placement: "tab" },
  { screen: "planner.lessons", labelKey: "nav.teacher.lessons",  webPath: "/teacher/lessons",  placement: "tab" },
  { screen: "schedule.main",   labelKey: "nav.teacher.schedule", webPath: "/teacher/schedule", placement: "tab" },
  { screen: "shell.settings",  labelKey: "nav.teacher.settings", webPath: "/teacher/settings", placement: "gear" },
],
DEVELOPER: [
  { screen: "content.topics",     labelKey: "nav.developer.topics",   webPath: "/developer/topics",   placement: "tab" },
  { screen: "developer.accounts", labelKey: "nav.developer.accounts", webPath: "/developer/accounts", placement: "tab" },
  { screen: "planner.lessons",    labelKey: "nav.developer.lessons",  webPath: "/developer/lessons",  placement: "tab" },
  { screen: "schedule.main",      labelKey: "nav.developer.schedule", webPath: "/developer/schedule", placement: "tab" },
  { screen: "developer.panel",    labelKey: "nav.developer.panel",    webPath: "/developer/panel",    placement: "tab" },
  { screen: "shell.settings",     labelKey: "nav.developer.settings", webPath: "/developer/settings", placement: "gear" },
],
```

STUDENT keeps its rows; only the label value of `nav.student.deadlines` changed (key and `student.deadlines`
ScreenId and `/student/deadlines` path stay — **[CODE]** the site kept the address).

**Section segments** (second roots of one section — the `tabSegment` placement of `routes.ts`: the root is
replaced, never pushed; the section stays lit). **[DECISION]** «Звонки» is such a segment, because on the site
it is a second page of the section switched by its title (`components/students-section-header.tsx`
`StudentsSectionHeader`), not a nav item:

```ts
export const SECTION_SEGMENTS = {
  "planner.lessons":    ["planner.lessons", "planner.drafts"],           // unchanged; now also for DEVELOPER
  "teacher.students":   ["teacher.students", "calls.list"],              // TEACHER
  "developer.accounts": ["developer.accounts", "calls.list"],            // DEVELOPER
  "developer.panel":    ["developer.panel", "developer.journal", "stats.main"], // DEVELOPER
};
```

- Switch labels ([CODE] `StudentsSectionHeader`): TEACHER `dict.students.list.title` «Аккаунты и прогресс» ↔
  `dict.planner.calls.title` «Звонки родителям»; DEVELOPER `dict.students.accounts.title` «Создание
  аккаунтов» ↔ the same calls title. **[MOBILE]** the switch is a `Segmented` in the header `aside` of both
  roots (design doc §7 recipe for a detail's tabs); shortened labels, if needed for the 44-pt segment, go to
  `m.shell` with the full title in `accessibilityLabel` (text diet §1a).
- Developer panel ([CODE] `lib/developer-panel-tabs.ts`): tabs `status · actions · broadcast · settings`
  (`DeveloperPanelTab`, unchanged) followed by the pages `journal` «Журнал» and `statistics` «Статистика»
  (`DEVELOPER_PANEL_PAGES`, labels `dict.planner.devPanel.pages.*`). In the app the four tabs stay a
  `Segmented` inside `developer.panel`; journal and statistics are segment roots of the panel section.
- **[CODE]** `app/(dashboard)/teacher/statistics/page.tsx` redirects to `/developer/panel/statistics`
  (query kept). **CORRECTION to `src/navigation/routes.ts` route table**: `stats.main` →
  `/developer/panel/statistics ?view ?studentId` (panel stack); `calls.list` stays at `/teacher/calls`,
  `/developer/calls ?studentId` but lives in the students / accounts section; `planner.lessons`,
  `planner.drafts`, `planner.lessonBoard`, `planner.draftBoard`, `planner.lessonNew`, `planner.draftNew` get
  `/developer/…` twins; `schedule.main` → `/teacher/schedule`, `/developer/schedule`.
- **CORRECTION to `00` §3.2** registry rows: `planner.*` roles `T · D` (D sees every lesson and draft,
  including those left without a leader — [CODE] comment in `buildNavItems`; access rules are the planner
  addendum's); `calls.list` unchanged roles; `stats.main` / `developer.journal` reached only inside the panel.
- Icons of sections (`navIcons`, `src/ui/icon.tsx`), Lucide, one meaning — one glyph: расписание
  `calendar-days` for all three roles (the student's «дедлайны» glyph already is); занятия `calendar-check`;
  remove `teacher.groups`, `teacher.calls`, `teacher.more`, `developer.calls`, `developer.statistics`; add
  `teacher.schedule`, `developer.lessons`, `developer.schedule`.
- Titles (`src/screens/shell/screen-titles.ts`, `m.shell.tabs`): `deadlines` → «Расписание» / "Schedule";
  add `schedule` «Расписание» / "Schedule"; `calls` → «Звонки родителям» / "Parent calls" (= `planner.calls.title`);
  `stats.main` and `developer.journal` titles = the panel page labels; drop `groups`, `more`.

### 2.2 Time: display in the device zone, rules in Moscow

**[CODE]** `lib/time-zone.ts` (owner decision 01.12.2026, commit `88ae619`): the browser reports its IANA zone
(`detectDeviceTimeZone()` → `components/time-zone-sync.tsx` → `actions/time-zone.ts`, cookie `shbz-tz`,
canonicalised by `canonicalTimeZone`, fallback `DEFAULT_TIME_ZONE = "Europe/Moscow"`); every formatter takes
the zone (`formatDate(value, locale, timeZone)`, `formatShortDate`, `formatDateTime` in `lib/utils.ts`;
`zonedDateTimeFormat`, `zonedDayNumber`, `zonedDayKey`, `nextZonedMidnight`). The user never chooses a zone —
there is no settings control. `useI18n()` returns `{ locale, dict, timeZone }`.

What follows the **device zone** (display): every date and time on a screen; «сегодня / завтра / N дней
назад / через N дн.» (`zonedDayNumber`, `dayOffset` in `lib/schedule-view.ts`, `homeworkDeadlineState` in
`lib/homework-deadline.ts`); the deadline / schedule calendar grid and its "today"; grouping of lists by day;
notification relative time («сегодня, 17:00» = same device day, `components/student-notifications-bell.tsx`);
deadline and lesson time inside notification texts (`renderNotificationText(type, params, locale, timeZone)`);
lesson board and live-lesson `HH:mm`; progress history (no «МСК» suffix); lesson auto-titles (§2.7);
date-time pickers (value = device wall clock, converted to an instant before sending, `toIsoDateTimeString`).

What stays **Moscow** (rules — [CODE] CLAUDE.md «Остаётся в поясе процесса», owner): day boundaries of
streaks and the progress timeline; week buckets of statistics (`lib/week-buckets.ts`); parent-call reminder
day counts (`lib/parent-call-state.ts`); the Telegram digest/alerts; the date on the printed handout. A
`DateKey` produced by these rules (`TimelineEntry.date`, `StudentStreak.dailyActivity[].date`) is still a
Moscow day and is rendered as a calendar date, without zone shifting (`formatDayKey`).

**CORRECTION to `09-data-i18n-math.md` §6.2** (rules 1, 3, 4, 5), to mobile `CLAUDE.md` «Time» and to
`00` §0 (`DateKey` row):

1. **Two zones.** `SCHOOL_ZONE` (fixed +180 min, `SCHOOL_TIME_ZONE = "Europe/Moscow"`, unchanged
   `src/domain/moscow-time.ts`) for rules; `DEVICE_ZONE` for everything the user reads or enters.
2. **[DECISION] Still no `Intl`.** The table formatters of `src/domain/dates.ts` stay (ICU differences between
   Hermes/iOS/Android/web are the reason they exist). They take a zone argument:
   `type DisplayZone = { offsetMinutesAt(epochMs: number): number }`;
   `DEVICE_ZONE.offsetMinutesAt = (t) => -new Date(t).getTimezoneOffset()` (the engine reads the OS zone,
   DST included); `SCHOOL_ZONE.offsetMinutesAt = () => 180`. Parts = `new Date(t + offset·60000)` read with
   `getUTC*` — the same trick as `mskParts`. Tests pass fixed-offset zones, so they do not depend on the CI
   machine's `TZ`.
3. Ports of `lib/time-zone.ts` with a `DisplayZone` instead of an IANA name: `zonedParts`, `zonedDayKey`,
   `zonedDayNumber`, `nextZonedMidnight` (re-evaluate the offset at the guessed midnight, as the site does).
   The formatters become `formatDate(value, locale, zone = DEVICE_ZONE)` etc.; `formatMsk` stays for the
   rule-side strings only (print date, Telegram-like texts are not in the app).
4. **"Today" for display** = `zonedDayKey(serverNow, DEVICE_ZONE)`. `HomeworkDeadlinesResponse.today`
   (Moscow) is kept on the wire but **not** used for display. Lesson status, overdue, idle minutes stay instant
   arithmetic on the server-corrected clock (`09` §6.2 rule 6 unchanged).
5. **Pickers.** `DateTimeInputValue` is the device wall clock (`00` §1.1 already says "device-local").
   `parseLocalDateTimeInput(value)` → `new Date(y, m − 1, d, hh, mm)`; `toLocalDateTimeInput(instant)` from
   local getters; date-only choice → 23:59 local (`DEFAULT_PICKER_TIME`); `today` of the picker =
   `zonedDayKey(now, DEVICE_ZONE)`. Only ISO instants go to the API (unchanged).
6. **[PROPOSAL]** Every request of the future `HttpApiClient` sends `X-Time-Zone: <IANA>` from
   `expo-localization` `getCalendars()[0]?.timeZone` (server: `parseTimeZone`, fallback Moscow) — the mobile
   twin of cookie `shbz-tz`; it decides the zone of server-rendered texts (`NotificationItem.title/body`,
   journal summaries, lesson auto-titles). Add as a row of `00` §0 next to `Accept-Language`. The mock runs on
   the device and uses `DEVICE_ZONE` directly. `MetaResponse.timeZone: "Europe/Moscow"` stays and means "the
   school's rule zone".
7. `useI18n()` (`src/i18n`) additionally returns `zone: DisplayZone` (= `DEVICE_ZONE`; a provider value so
   tests and a future override can inject one). **[MOBILE]** Re-read nothing on app foreground: the engine's
   offset is read per call, so a zone change while backgrounded shows correctly on the next render; on
   `AppState` → `active` the shell bumps a `zoneEpoch` context value so memoised labels refresh (the site
   re-reports the zone on `visibilitychange`).

### 2.3 Notifications: types, params, texts

**[CODE]** `lib/notification-text.ts` `NOTIFICATION_TYPES` adds `lessonCancelled: "lesson-cancelled"`;
`renderNotificationText(type, rawParams, locale, timeZone)` and `notificationTextFor(row, locale, timeZone)`
take the reader's zone; `listNotifications(userId, limit, locale, timeZone)`.

**CORRECTION to `00` §1.1 `NotificationType`**: add `"lesson-cancelled"`.
**CORRECTION to `00` §1.3 `NotificationParamsByType`** (params exactly as written by the site):

```ts
"homework-assigned":
  | { variant: "assigned"; topic: string | null;  // all topics of the homework, ", "-joined (lib/homework-issue.ts)
      topicCount: number; numbers: string; count: number; deadlineAt: IsoDateTime }
  | { variant: "edited"; topic: string | null; topicCount: number;          // AI edit of an assigned homework
      added: number; removed: number; deadlineAt: IsoDateTime | null }      // (lib/homework-plan-generate.ts)
  | { variant: "deadline"; topic: string | null; numbers: string; count: number; deadlineAt: IsoDateTime }; // legacy rows only, nothing creates it now
"lesson-cancelled": { title: string; startsAt: IsoDateTime };
```

Text selection (port 1:1 to `src/domain/notification-text.ts`, keys in `dict.notifications.*`,
`lib/i18n/dictionaries/records.ts`):

| Type / variant | Title | Body |
|---|---|---|
| `homework-assigned` assigned, `topicCount ≤ 1` | `homeworkAssigned.titleAssigned` «Учитель выдал ДЗ по теме «{topic}»» | `bodyOne` / `bodyMany` (by `count > 1`), `{numbers}`, `{deadline}` |
| assigned, `topicCount > 1` | `titleAssignedMany` «Учитель выдал ДЗ по темам: {topic}» | same |
| `edited`, `topicCount ≤ 1` / `> 1` | `titleEdited` / `titleEditedMany` | `bodyEdited` «Добавлено номеров: {added} · убрано: {removed} · дедлайн {deadline}»; `deadlineAt === null` → `bodyEditedNoDeadline` |
| `deadline` (legacy) | `titleDeadline` | `bodyOne` / `bodyMany` |
| `lesson-cancelled` | `lessonCancelled.title` «Занятие «{title}» отменено» | `lessonCancelled.body` «Оно было назначено на {date}. Запись снята — выберите другое занятие в расписании.» |

`{deadline}` and `{date}` are `day numeric, month long, HH:mm` **in the reader's zone** (`formatDeadline`);
`topic === null` → `homeworkAssigned.fallbackTopic`.

Targets (**CORRECTION to `00` §3.3**):

| Notification | `href` written by the site | `NavTarget` |
|---|---|---|
| `homework-assigned` assigned / legacy | `/student/homeworks` | `student.homeworks` (unchanged) |
| `homework-assigned` edited | `/student/homeworks/{assignmentId}` | `student.homework { assignmentId }` |
| `lesson-cancelled` | `/student/deadlines` | **new** `{ screen: "student.deadlines" }` |
| `parent_call_due` | `/developer/calls?studentId={id}` (old rows: `/teacher/calls?…`) | `calls.list { studentId }` — **DEVELOPER only** (a TEACHER no longer receives the type) |

Creation rules for the mock (`src/mock/rules/notifications.ts`):

- `lesson-cancelled` — **[CODE]** `DELETE /api/teacher/lessons/[lessonId]`: when the deleted lesson
  `isOpen && startsAt && deriveScheduledLessonStatus(lesson) === "PLANNED"`, one notification per
  participant; failures are swallowed. Strictly scheduled status (not the 5-minute-early "open for work").
- `homework-assigned` edited — after an AI edit of an assigned homework is applied (homework sync addendum owns
  the edit flow); the student's homework queries are woken by `student-deadlines-changed`.
- `homework-assigned` assigned — `topic`/`topicCount` over all topics of the homework's numbers
  (`assignmentTopics`); `numbers` sorted by `compareHomeworkNumbers`, joined ", ".
- The app re-renders `NotificationItem` from `params` on the client, in the reader's device zone and locale —
  nothing zone-specific is stored.

### 2.4 Parent-call reminders go to the developer

**CORRECTION to `01-shell-auth.md` §4.7 and `00` §2.2** ("TEACHER read lazily creates parent-call
reminders"): **[CODE]** `lib/parent-calls.ts` `ensureParentCallDueNotifications(recipientId)` runs only from a
**DEVELOPER**'s `GET /notifications` (throttle `ENSURE_THROTTLE_MS = 60_000` per recipient, in memory) over
**every** student (`STUDENT_SCOPE = { role: STUDENT }` — students are shared, no `teacherId`). Dedup per
student by `href = /developer/calls?studentId={id}`; the state rules (30 / 45 Moscow days, at most «due» then
«overdue» per debt period) are unchanged. `markParentCallNotificationsRead(studentId)` — run when **any**
teacher records a `REACHED` call — marks unread reminders with either href (`/developer/calls?…` and the old
`/teacher/calls?…`) read **for every recipient**. Teachers see call states only in «Звонки родителям».

### 2.5 Realtime

**CORRECTION to `00` §1.3 `DashboardRealtimeEvent`** ([CODE] `lib/dashboard-realtime.ts`):

```ts
| { kind: "lesson-activity"; occurredAt: IsoDateTime; lessonId: string;
    teacherId: string | null;          // null = open lesson without a leader → only DEVELOPER receives it
    studentId?: string }
| { kind: "schedule-changed"; occurredAt: IsoDateTime; lessonId?: string }   // new
```

**CORRECTION to `00` §2.3 delivery filter** (`shouldReceiveDashboardRealtimeEvent(user, event,
watchedStudentIds, coLedLessonIds)`):

1. `schedule-changed` → every role (no personal data).
2. DEVELOPER → everything.
3. TEACHER: `students-changed`, `topic-content-changed` → always; `lesson-activity` → `teacherId === me` **or**
   the lesson is in my `LessonCoTeacher` set; `student-progress-changed` / `student-deadlines-changed` → only
   for **watched** students = `teacherFocusStudentsWhere(teacherId)` (`lib/teacher-students.ts`): my
   favourites (`TeacherFavoriteStudent`) ∪ participants of `kind = LESSON`, `finishedAt = null` lessons I lead
   or co-lead (`lessonLedBy`) with `startsAt ∈ [now − LONGEST_LESSON_MINUTES (240 min), now +
   UPCOMING_LESSON_DAYS (7 d)]`. The set is (re)loaded on connect, 3 s after any `students-changed` /
   `schedule-changed` (`WATCHED_RELOAD_DEBOUNCE_MS`), and every 12th ping (`WATCHED_RELOAD_EVERY_PINGS`,
   ≈ 5 min). Until loaded: all progress events pass. "Own students" (`User.teacherId`) no longer exists.
4. STUDENT: unchanged (`students-changed` never; `topic-content-changed` always; the rest when
   `studentId === me`).

Emitters (mock event bus, **[CODE]** `lib/schedule-announce.ts` `announceScheduleChange`): any change of
the open-lesson schedule (create, sign-up / cancel, take / release lead, developer sets leaders, reschedule,
delete, a join request sent / withdrawn / decided — call sites: `app/api/student/lesson-signups`,
`…/lesson-join-requests`, `app/api/teacher/open-lessons/**`, `…/lessons/[lessonId]` (+ `/teacher`,
`/join-requests/[requestId]`)) emits `schedule-changed { lessonId }` + `lesson-activity { lessonId, teacherId: main leader }` + one
`lesson-activity { …, studentId }` per participant (`publishLessonActivityToStudents`); a lesson delete also
emits a `lesson-activity` per co-leader. Exact call sites are the schedule addendum's.

Client reactions (**CORRECTION to `00` §2.3 channel table**, [CODE] `components/dashboard-realtime-listener.tsx`):

- `schedule-changed` → invalidate only the schedule-bearing screens (`SCHEDULE_PATHS`): `student.deadlines`,
  `schedule.main`, `planner.lessons` (and its drafts segment) — not the focused screen in general.
- A **second** `connected` frame on one stream (reconnect after sleep / server restart) → invalidate everything
  once (events were lost). Same as the existing "first `open` after a refusal" rule, now for every reconnect.
- **[CODE]** `app/api/realtime/route.ts`: every 12th ping the server counts the user's live sessions and closes
  the stream when there are none (password reset, account deleted). Client: a stream closed by the server is
  retried with the normal backoff; the retry's `401 sessionExpired` signs out (existing rule).
- Notifications badge: refetch on every event addressed to the user (unchanged) — this now includes the
  student's `lesson-activity` that accompanies a `lesson-cancelled`.

### 2.6 Number search

No contract change: `GET /numbers/find`, `NumberFindResult`, limits (`api:student-find-number` 120/60 s,
`api:find-number` 30/60 s — now counted in memory, `MEMORY_RATE_LIMIT_SCOPES`) are the same. [CODE]
`components/header-number-search.tsx`: search lives in the header of every page and is the only search entry
(the app already does this). New copy keys `numberSearch.open` «Найти номер» (accessibility label of the header
button), `numberSearch.openTitle`, `numberSearch.hint` (keyboard «/» — **[MOBILE]** not applicable; do not
show `hint`). The field stays focusable while searching (`readOnly` + spinner in the submit button,
`aria-label = numberSearch.searching`), so after «не найдено» the user types again without re-tapping.

### 2.7 Homework labels and lesson auto-titles

**[CODE]** `lib/auto-title.ts` (owner decision 08.12.2026, commit `8abd2a1`), `lib/homework-label.ts`.

- `homeworkAssignmentLabel({ title, orderInTopic, mainTopicTitle }, locale)` = own title, else
  `dict.common.homeworkNTopic` «ДЗ {n} · {topic}» with the **main** topic, else `common.homeworkN`
  «ДЗ {n}». `homeworkAssignmentLabelWithTopics({ …, topicTitle })` — for lists without a separate topics line:
  own title → `"{title} · {topics}"`; else `homeworkNTopic` with **all** topics (`topicTitle`).
  `homeworkLabelTopics` returns the separate topics line only when the label does not already name it.
  `orderInTopic` counts the student's homeworks per **main** topic by `createdAt` (`homeworkOrderByTopic`).
- **CORRECTION to `00` §1.4.2 `HomeworkDeadlineSummary`, §1.4.4 `TeacherHomeworkAssignment`** (and every other
  DTO that carries an assignment `title` + `orderInTopic`): add `mainTopicTitle: string | null`; `topicTitle`
  becomes "all topics of the homework's numbers, main first" (`assignmentTopicsTitle`). The comment "Label =
  `title ?? format(homeworkN)`" is replaced by the rule above. `student-deadline-groups` labels use
  `homeworkAssignmentLabelWithTopics` ([CODE] `lib/student-deadline-groups.ts`).
- Issued homework created from a draft is stored with `title = null` (the label is built at display time).
- Lessons: a lesson created without a title gets `lessonAutoTitle({ subject, startsAt }, dict.apiPlanner.lessons
  { autoTitle: "{subject}, {weekday} {time}", subjects }, creatorLocale, creatorZone)` → «Математика, суббота
  18:00» (no time → «Математика»), stored with `Lesson.autoTitle = true` and recomputed on reschedule
  (`PATCH /teacher/lessons/{lessonId}`). Drafts: `homeworkDraftAutoTitle(mainTopicTitle,
  dict.apiPlanner.homeworkPlans)` → «ДЗ · {topic}» / «ДЗ». Stored as data in the creator's language and zone;
  the app shows `title` as received. DTO fields and forms are the planner addendum's; the mock uses
  `DEVICE_ZONE` and the session locale.

### 2.8 Solution photos (homework and lesson) — contract level

**[CODE]** `lib/solution-photo-format.ts`, `lib/solution-photo-prepare.ts`, `lib/solution-photo-convert.ts`
(commits `161b92f`, `f1ea6f7`, `88ae619`, `adb1e52`):

- Accepted on input: JPEG (`.jpg .jpeg .jfif`), PNG, PDF, HEIC/HEIF, WEBP, GIF, AVIF, BMP, TIFF
  (`classifySolutionFile`: extension first, then MIME; unknown `image/*` except SVG → "image").
  `SOLUTION_FILE_ACCEPT = "image/*,.heic,.heif,application/pdf,.pdf"`.
- Stored and sent to the AI check: **only PNG/JPEG** (`assertStorableSolutionPhoto`; upload whitelist
  `.png .jpg .jpeg` in `lib/upload-validation.ts` unchanged). The browser converts everything it can read to
  JPEG, long side ≤ `CAMERA_CAPTURE_MAX_SIDE = 2560`, quality `CAMERA_CAPTURE_JPEG_QUALITY = 0.88`; PNG/JPEG
  ≤ `SOLUTION_PASS_THROUGH_MAX_BYTES` (3 MiB) and ≤ 60 MP pass unchanged; a PDF becomes one JPEG per page up to
  the free slots (`pdfToJpegs`). The server converts `SERVER_CONVERTIBLE_EXTENSIONS` (`.heic .heif .webp .gif
  .avif .tif .tiff`) to JPEG q85 ≤ 2560 px; HEIC decoded one at a time; frames > `MAX_DECODED_PIXELS`
  (60 000 000) are rejected before decoding. Names: `#` and `?` → `_` (`safeSolutionFileName`), converted
  copy `IMG_0042.jpg`, PDF page `scan-p2.jpg` (`toJpegFileName`).
- New error codes on `POST …/photos` (homework) and lesson submissions (`00` §2.6 / §2.7 "Errors"), all
  `400`, `params.name` = the file name, texts `dict.apiStudent.upload.*`:
  `unsupportedSolutionFile` · `convertFailed` · `photoTooManyPixels`. The old `onlyPngOrJpg` stays for a
  non-PNG/JPEG that reached the storage check. Client-side problem lines (`solutionFileProblems`,
  `dict.student.solutionFiles`: `fileRejected`, `fileUnreadable`, `pdfPagesSkipped`, `pageForms`, `preparing`).
- Limits unchanged: 3 photos per lesson submission (`LESSON_SUBMISSION_MAX_PHOTOS`), `maxPhotosPerAssignment`
  (default 10) per homework batch, 15 MiB per request; the homework form now checks the batch's total size
  before sending, like the lesson form.
- **[DECISION]** `PhotoUpload` (`00` §1.3) stays `image/png | image/jpeg`: the app keeps re-encoding on the
  device (`src/services/photos/photo-picker.ts`). Align its constants with the site: `PHOTO_MAX_SIDE = 2560`,
  `PHOTO_JPEG_QUALITY = 0.88`. HEIC/WEBP from the library are already decoded by the system picker. **PDF
  solutions are not offered in v1** — rasterising a PDF needs a native module unavailable in Expo Go (`// SPEC-GAP:`
  in the picker); the mock still implements the server rules above (accept list, the three error codes) so an
  `HttpApiClient` sees the same answers.

### 2.9 Icons on action buttons

**[CODE]** `components/icon.tsx` (owner decision 02.12.2026; guarded by `tests/action-icons.test.ts`): an
action has an icon **left** of its label; navigation to another screen — arrow **right** («назад» — left); a
menu or "show more" — chevron **right**; a busy button shows a spinner in place of its icon; «Отмена»,
«Закрыть», «Готово» and tab switches carry no icon; a confirm button carries its action's icon
(`ConfirmDialog.confirmIcon`); one meaning — one icon. **[DECISION]** The app applies these rules to every
labelled button (the design doc's icon-only buttons keep their `accessibilityLabel`). Site name → app
`<Icon name>` (Lucide):

| Meaning (site name) | App | | Meaning (site name) | App |
|---|---|---|---|---|
| create / add (`plus`) | `plus` | | history (`clock`) | `clock` |
| save / accept / confirm (`check`) | `check` | | password (`key`) | `key` (key-round) |
| cancel sign-up, decline, clear (`x`) | `close` | | copy (`copy`) | `copy` |
| delete, remove from set (`trash`) | `trash` | | sign in / out (`log-in` / `log-out`) | `login` / `logout` |
| anything AI does (`sparkles`) | `sparkles` | | finish (`flag`) | **new** `flag` |
| repeat, rebuild, refresh, reset (`refresh`) | `refresh` | | show / hide, preview (`eye` / `eye-off`) | `eye` / `eyeOff` |
| download, export, report (`download`) | `download` | | connection check (`activity`) | `activity` |
| «PDF», handouts (`file-down`) | **new** `fileDown` | | start (`play`) | **new** `play` |
| choose a file (`upload`) | `upload` | | time and date (`calendar`) | `calendar` |
| send, submit, assign (`send`) | `send` | | sign up (`calendar-plus`) | **new** `calendarPlus` |
| take a photo (`camera`) | `camera` | | ask to join, lead too (`user-plus`) | `userPlus` |
| gallery / ready photo (`image`) | `image` | | call (`phone`) | `phone` |

New glyphs go to the table of `scripts/build-lucide-icons.mjs` (`file-down`, `calendar-plus`, `flag`, `play`)
and are regenerated. The status glyph «Исправил» (`rotate-ccw`) is a status, not an action, and stays.

### 2.10 i18n resync

Run `npm run sync:i18n -- /Users/deshchetinin/Desktop/shbz-edu` (picks up every file in `dictionaries/`).
Changes since `fee5be8` that the shell depends on ([CODE] `git diff fee5be8 HEAD -- lib/i18n`):

- **New file** `schedule.ts` (`scheduleRu` / `scheduleEn`, mounted as `dict.schedule`: `page`, `sections`,
  `empty`, `card`, `board`, `calendar`, `nextUp`, `form`). Client-visible (not in `ServerOnlySection`).
- `ru.ts` / `en.ts`: `schedule` section; `common.homeworkNTopic`; `nav` (§1.2, §2.1); `numberSearch.open` /
  `openTitle` / `hint`; `teacherHome` rewritten.
- `records.ts`: notifications (§2.3); audit keys `teacher.deleted_lessons_kept`, `lesson.deleted`,
  `lesson.open_created`, `lesson.lead_taken`, `lesson.lead_released`, `lesson.lead_assigned`,
  `lesson.lead_cleared`, `homework_plan.edit`, `student_portrait.generate`, `developer.ai_ping_both`,
  `developer.ai_ping_shortlist_failed`, `developer.ai_budgets_reset`; `developer.ai_disabled` reworded
  («ИИ выключен…»).
- `api-common.ts` (−`groupNotFound`), `api-planner.ts` (auto-title keys, open lessons…), `api-student.ts`
  (§2.8 upload codes; `homeworkChecks.editInProgress`; `lessonSignup.*`, `lessonJoinRequest.*`),
  `planner.ts`, `students.ts`, `student.ts` (`solutionFiles`, `photos.gallery`…), `topics.ts`
  (+`view.moreActions`, −`history.timeZone`) — owned by the area addenda.
- Helpers `dictionary.ts`, `format.ts`, `locale.ts`, `index.ts` unchanged.

After the sync `npm run typecheck` lists every removed key still referenced (§4).

### 2.11 Auth, settings, preferences — confirmed unchanged

- Login, logout, session TTL, password policy, login/password rate limits: no change ([CODE]
  `actions/auth.ts`, `actions/profile.ts`, `lib/password-policy.ts` untouched since baseline). The login button
  gains the `log-in` icon (§2.9), the password-update button `key`, the profile save `check`. An expired
  session found during rendering is now cleaned up best-effort ([CODE] `lib/auth.ts` `getCurrentUser`) — no
  contract effect.
- `setLocaleAction` gained a per-IP limit of 20 changes/min (`lib/device-setting-limit.ts`) and a no-op for
  the same value — web-only (the app's `PreferencesStore` is local). The interface block of settings is
  unchanged: language, theme, hints; **no time-zone control** (§2.2).
- `/student/account` and `/teacher/account` are redirects to the settings page — nothing to build.

---

## 3. Added

### 3.1 Types (`src/api/types`)

```ts
// primitives.ts
export type NotificationType = /* …existing… */ | "lesson-cancelled";
export type IanaTimeZone = string;                       // "Asia/Yekaterinburg"; only in the X-Time-Zone header

// shared.ts
export type ScreenId = /* …existing, minus "groups.list" | "groups.detail"… */ | "schedule.main";
export type NavTarget = /* …existing… */
  | { screen: "student.deadlines" }                       // lesson-cancelled
  | { screen: "schedule.main" };                          // /teacher|developer/schedule
// NotificationParamsByType, DashboardRealtimeEvent: §2.3, §2.5.

// student-study.ts / teacher-students.ts: + mainTopicTitle: string | null   (§2.7)
```

`src/domain` (pure, unit-tested):

- `time-zone.ts` — `DisplayZone`, `DEVICE_ZONE`, `SCHOOL_ZONE`, `zonedParts`, `zonedDayKey`, `zonedDayNumber`,
  `nextZonedMidnight`, `dayOffset(date, now, zone)` (port of `lib/schedule-view.ts` `dayOffset`),
  `deviceTimeZoneName()` (expo-localization; `null` when unknown) — §2.2.
- `auto-title.ts` — 1:1 port of `lib/auto-title.ts` with `DisplayZone` instead of the IANA name (the
  weekday/time come from the `dates.ts` tables, not `Intl`); `homework-label.ts` re-ported on top of it.
- `homework-deadline.ts` — port of `homeworkDeadlineState` (`HOMEWORK_DEADLINE_SOON_DAYS = 2`) with a zone.
- `solution-photo-format.ts` — port of `classifySolutionFile`, `isServerConvertible`, `safeSolutionFileName`,
  `toJpegFileName`, `solutionFileProblems`, constants (`MAX_DECODED_PIXELS`, `SERVER_CONVERTIBLE_EXTENSIONS`,
  `SOLUTION_PASS_THROUGH_MAX_BYTES`) — used by the mock's upload validation.
- `notification-text.ts` — re-port of the site file (`lesson-cancelled`, `edited`, `topicCount`, zone arg).

### 3.2 ApiClient

No new method in `ShellApi` (11 stays): the zone travels as a header (**[PROPOSAL]** §2.2 item 6), the
schedule, sign-up and favourites methods belong to the planner/schedule and students addenda. Changed
behaviour only: `listNotifications` (§2.3, §2.4), `subscribeRealtime` (§2.5 event union and filter),
`findNumber` unchanged. `00` §2.13's method count is updated by the area addenda that add or drop methods
(groups removal removes the whole `groups` member's group methods there).

### 3.3 Screens and navigation

| ScreenId | Roles | Route (app = site) | Placement | Content owner |
|---|---|---|---|---|
| `schedule.main` | T · D | `/teacher/schedule`, `/developer/schedule` | dock tab «расписание» | schedule sync addendum ([CODE] `components/open-lesson-create-form.tsx`, `schedule-lesson-list.tsx`, `deadlines-calendar.tsx`) |
| `student.deadlines` (renamed in UI only) | S | `/student/deadlines` | dock tab «расписание» | student sync addendum (`schedule-next-up.tsx`, `deadlines-calendar.tsx`) |
| `planner.*` for DEVELOPER | D | `/developer/lessons`, `/developer/homework-plans`, …/new, …/[id] | dock tab «занятия» | planner sync addendum |
| `calls.list` as a segment | T · D | `/teacher/calls`, `/developer/calls ?studentId` | segment of «ученики» / «аккаунты» | calls sync addendum |
| `stats.main`, `developer.journal` as segments | D | `/developer/panel/statistics`, `/developer/panel/journal` | segments of «дев-панель» | developer sync addendum |

`resolveHrefTarget` (`src/navigation/targets.ts`) additions — **CORRECTION to `90-addendum-2.md` B.6**:

- `/student/deadlines` → `{ screen: "student.deadlines" }`.
- `/{teacher|developer}/schedule` → `{ screen: "schedule.main" }`.
- `/{teacher|developer}/students/{id}/review[#homework-{assignmentId}]` →
  `teacher.student.review { studentId, assignmentId? }` — **[CODE]** `lib/progress-history.ts` now writes this
  href (review moved to `/review`); `/teacher/students/{id}` alone opens the student card's default tab
  («Об ученике»; ScreenId named by the students sync addendum, until then `teacher.student.review`).
- `/developer/panel/statistics` → `{ screen: "stats.main" }` (keep `?view`, `?studentId` as the stats
  addendum defines).
- `/developer/calls?studentId=` is now produced by notifications; the existing `calls` branch already maps it.
- `/{teacher|developer}/lessons/{id}` for a DEVELOPER now resolves (planner registered for D); the journal's
  history references of kind `lesson` become tappable for the developer (N2 withdrawn).

### 3.4 Mock rules (summary of new obligations)

1. Notifications: create `lesson-cancelled` (§2.3), `edited` variant, `topicCount`; parent-call reminders
   only for DEVELOPER readers over all students; REACHED call marks every recipient's reminders read (§2.4).
2. Realtime: `schedule-changed` emitter + per-participant `lesson-activity`; teacher watched set =
   favourites ∪ upcoming-lesson participants (lead or co-lead) with the reload cadence of §2.5; co-led lessons
   pass `lesson-activity`; `teacherId: null` events reach only developers.
3. Texts rendered by the mock (notifications, auto-titles, journal summaries with dates) use the device zone
   (`DEVICE_ZONE`) and the session locale — the mock runs on the reader's device.
4. Fixtures (`FIXTURES_REVISION` bump): drop group rows; add one `lesson-cancelled` notification for the seeded
   student, one `homework-assigned`/`edited`, one multi-topic `assigned` (`topicCount: 2`); move the seeded
   `parent_call_due` rows from the teacher to the developer with `/developer/calls?studentId=` hrefs; give
   assignments `mainTopicTitle`. Coverage rows in `09` §2.13 for each (kind `fixture`).

---

## 4. Checklist — mobile files that must change

Navigation and shell
- `src/navigation/registry.ts` — `SCREENS` (−`groups.*`, +`schedule.main`, `planner.*` roles STAFF),
  `SECTIONS`, `NAV_SECTIONS` (§2.1), `SECTION_SEGMENTS` (§2.1).
- `src/navigation/tabs.ts` — `TAB_ROUTE_NAMES` (teacher: −groups, −calls, +schedule; developer: −calls,
  −statistics, +lessons, +schedule); `dockHasMore` → false; `EXTRA_SECTION_PATHS` (`teacher.students` ←
  `/teacher/calls`, `developer.accounts` ← `/developer/calls`, `planner.lessons` ← `/developer/homework-plans`).
- `src/navigation/routes.ts` — route table comment and patterns (§2.1, §3.3).
- `src/navigation/targets.ts` — `resolveHrefTarget` (§3.3).
- `src/navigation/dock.tsx` — no «ещё» sheet for the teacher.
- `src/app/(teacher)/teacher/(tabs)/` — delete `groups/**`, `calls.tsx`; add `schedule.tsx`; move calls into
  the students tab as a segment route (e.g. `(tabs)/(students)/students.tsx` + `calls.tsx`, the
  `(planner)` pattern).
- `src/app/(developer)/developer/(tabs)/` — delete `calls.tsx`, `statistics.tsx` as tabs; add `(planner)/`
  (`lessons.tsx`, `homework-plans.tsx`), `schedule.tsx`, `(accounts)/accounts.tsx` + `calls.tsx`,
  `panel/statistics.tsx`; add `developer/lessons/[lessonId].tsx`, `lessons/new.tsx`,
  `homework-plans/[planId].tsx`, `homework-plans/new.tsx`.
- `src/screens/shell/screen-titles.ts`, `src/i18n/mobile/shell.ts` (`tabs.deadlines` «Расписание», `+schedule`,
  `calls` «Звонки родителям», −`groups`, −`more`, `nav.more*` removed), `src/screens/shell/PlannerSegments.tsx`
  (reuse for the students/accounts and panel segments), `ShellActions.tsx`, `SettingsScreen.tsx` (no «ещё»
  entry to settings).
- `src/ui/icon.tsx` (`navIcons` §2.1; new action icons §2.9), `scripts/build-lucide-icons.mjs` + regenerate
  `src/ui/internal/generated/**`.
- `docs/design/glass-over-paper.md` §5 dock table and the «ещё» paragraph; `docs/foundation.md` navigation
  section; mobile `CLAUDE.md` «Time» rule (§2.2).

Time zone
- `src/domain/dates.ts` (zone argument, device default), `src/domain/time-zone.ts` (new),
  `src/domain/moscow-time.ts` (rules only; pickers' MSK helpers removed or renamed),
  `src/ui/date-time-field.tsx`, `src/components/date-time/use-date-time-labels.ts`, callers passing
  `today={mskToday()}` or `parseMskDateTimeInput` / `toMskDateTimeInput`:
  `src/screens/planner/drafts/draft-form.tsx`, `src/screens/planner/lessons/manual-compose.tsx`,
  `src/screens/planner/lessons/schedule-banner.tsx`, `src/screens/planner/lessons/ai-lesson-form.tsx`,
  `src/screens/teacher/card/assign-tab.tsx`.
- `src/components/progress-history/progress-history-sheet.tsx` — drop `t.timeZone`, use `formatDateTime`
  with the device zone.
- `src/i18n/i18n-provider.tsx`, `src/i18n/index.ts` — `zone` in the context (§2.2 item 7).
- Every screen that shows «сегодня/завтра», a calendar grid or day groups (student home, deadlines calendar,
  teacher home, lists with relative days) — switch from `isSameMskDay` / `mskDayKey` to the zoned helpers.

Notifications and realtime
- `src/api/types/primitives.ts`, `src/api/types/shared.ts` (§3.1, §2.3, §2.5).
- `src/domain/notification-text.ts`, `src/domain/dates.ts` `formatNotificationTime` (device day).
- `src/mock/rules/notifications.ts` (parent-call recipients, read-marking, `lesson-cancelled`),
  `src/mock/rules/realtime.ts` (filter §2.5, watched set, co-led lessons, `schedule-changed`),
  `src/services/realtime/invalidation.ts` and `use-realtime-bridge.ts` (`schedule-changed` → schedule screens;
  re-`connected` → invalidate all), `src/screens/shell/NotificationsScreen.tsx` (new target).

Labels, photos, i18n, errors
- `src/domain/homework-label.ts` (re-port over `auto-title.ts`), `src/domain/student-deadline-groups.ts`,
  `src/api/types/student-study.ts`, `src/api/types/teacher-students.ts` (`mainTopicTitle`),
  `src/mock/rules/queries.ts`, `src/providers/shell-effects.tsx`,
  `src/screens/teacher/card/review-summary.ts`, `review-tab.tsx`, `src/screens/teacher/students/student-summary.tsx`.
- `src/services/photos/photo-rules.ts` (2560 / 0.88), `photo-picker.ts` (`// SPEC-GAP:` PDF);
  `src/domain/solution-photo-format.ts` (new) and the mock upload validation in
  `src/mock/members/student-homework-lesson.ts`, `src/mock/rules/files.ts` (three error codes).
- `src/lib/i18n/**` via `npm run sync:i18n`; `src/mock/rules/errors.ts`, `src/mock/MockApiClient.ts`
  (−`groupNotFound`).

Tests
- `tests/shell-routes.test.ts`, `tests/nav-targets.test.ts`, `tests/navigation-root-stack.test.ts`,
  `tests/domain-dates.test.ts` (fixed-offset zones), `tests/domain-moscow-time.test.ts`, `tests/ui-date-time.test.ts`,
  `tests/mock-shell.test.ts` (parent-call recipient, `lesson-cancelled`), `tests/realtime-refresh-queries.test.ts`
  (`schedule-changed`, reconnect), new `tests/domain-time-zone.test.ts`, `tests/domain-auto-title.test.ts`
  (port of the site's `tests/auto-title.test.ts`), `tests/domain-solution-photo-format.test.ts`.
