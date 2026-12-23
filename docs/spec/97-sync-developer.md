# 97 — Sync with the site: developer and content (site changes of 2026-12-23)

Addendum on top of `96-sync-contract.md` and `95-sync-developer.md`. The site (read-only clone `/home/user/web_shetya`)
moved from **437cbe8** (the app is in sync with it) to **47513190**: 20 commits, all of 23.12.2026. This file covers the
DEVELOPER's panel, server monitor, journal, accounts, the platform schedule and statistics, and the content of both
staff roles: topics, editor, number page, creation of a topic. Every delta is stated against the present app
(`FIXTURES_REVISION` 8, 134 methods, `src/screens/{developer,content,stats}`).

Markers: **[CODE]** read from the site; **[DECISION]** «owner» = the site's `CLAUDE.md` / `DESIGN.md` name the owner,
«here» = chosen in this file for the phone; **[MOBILE]** exists only in the app or the mock. ★ new · ✎ changed · ✗
removed. This file wins over `95-sync-developer` on what it names; the reconciled contract of this sync wins over this
file.

> **The reconciled contract is `98-sync-contract.md`.** It wins on names, shapes, codes, routes and on the look of rows, titles and
> captions (98 §3). Where this file differs:
>
> - **CORRECTION (98 R1, R10, R11)** §7.1, §7.3, §7.7: accepted — the rule is the app's, §2.9 (statistics on a phone) stays, yellow is allowed for a text that is not saved.
> - **CORRECTION (98 R32)** §3.2: `yearMatters` lives in `time-zone.ts`; the old `lessonWhen` goes at once; the local short dates of `panel/logic.ts` and `stats/logic.ts` become `shortDay` / `shortDateTime` of `dates.ts`.
> - **CORRECTION (98 R30)** §3.1: `AvailabilitySourceName` and the shape of a source come from `src/domain/availability-sources.ts`; the API types re-export them.
> - **CORRECTION (98 R31)** §3.3: the store of typed texts is the service `src/services/number-drafts/`, built with its cleaner in the shared package.
> - **CORRECTION (98 R22)** §3.4, §7.4: `deleteTopic` prunes the notices in the shared package (`ctx.notify.pruneHomeworkSubmitted()` after the transaction).
> - **CORRECTION (98 R29)** §7.5: `m.planner.schedule.nothingElse`, one line for both staff roles, written by the planner area.
> - The lessons' file is `97-sync-staff.md`.

Commits of the area: 459510e3 · 13cbcff9 · 321cfc96 · 69f5177d (the plate rule) · ac4d125f · c4eaef23 (topics) ·
ab088395 · 1cb9d762 · 3deb7d9a · 9da5b9e9 · 7a44b495 (two sources) · 81b163a1 (notices of a deleted topic). The reports
`qa/reports/2026-12-23-*` that the site's `CLAUDE.md` cites are **not in the clone**: the reasons below come from code
comments, `CLAUDE.md`, `DESIGN.md` and commit messages.

Counts: **no new method, route, screen id, error code or limit.** `developer` stays at 7 methods, `content` at 19,
`accounts` at 4, `stats` at 3. One response gains a field (§3.1).

## 0. Decisions

- **D1 [owner 23.12]** «Плашка объясняет себя сама»: no heading **above** a card, a list of cards or a form. A caption
  stands **inside**, as the first line, in four cases only: bare figures and bars; one list of unlike things; many equal
  tiles or fields; a form whose first field does not say what it is about. Everything else keeps its name for a screen
  reader. In this area: the groups of «Статус» (figures) and «Настройки» (fields), «Новый аккаунт» and «Новая тема»
  (forms), «Условия и ответы к заданиям». The journal, the list of topics, the materials and numbers of a topic, the
  statement get none.
- **D2 [owner 23.12]** Availability is judged by **two** independent sources, check-host and Globalping; never go back
  to one (check-host itself broke on 23.12 and gave a false «не открывается»). A silent node does not count. A source
  answers only when at least half of its nodes, and at least 3 Russian ones, did.
- **D3 [owner 23.12]** The journal is **one feed**: the day stands at the time, as in a mailbox («16:37», «вчера,
  15:30», «14 дек., 11:20»).
- **D4 [CODE c4eaef23]** A typed statement or answer is **never saved by itself** (students would see an unfinished
  text, the AI checks against the answer) and **never lost silently**: it waits in memory and the number says «Условие
  не сохранено».
- **D5 [owner 23.12]** The line that says why «Создать тему» is grey is not a hint once only the files are missing.
- **D6 [here]** On a phone every group of «Статус» and every block of «Статистика» is ONE card with its title inside:
  the look the tablet panels already have. No fourth floor: page → card → soft panel.

---

## 1. Removed

| # | What | Site | App consequence |
|---|---|---|---|
| R1 | Day captions of the journal | `groupJournalByDay`, `JournalDay` deleted from `lib/journal-query.ts`; `.shbz-journal-day` | ✗ the same two exports of `src/domain/journal-query.ts` (and its import of `zonedDayKey`, header note 3); ✗ `JournalDaySection`, `journalDayLabel`, `journalDays` in `panel/journal-logic.ts`; ✗ `Row.kind: 'day'` and the styles `day`, `dayPanel` of `DeveloperJournalScreen.tsx` |
| R2 | Fields «Действие» and «Раздел» of an entry | both are already in the row | ✗ two `Field`s of `panel/journal-detail-body.tsx` (the section: §2.4) |
| R3 | «Показано 9 из 9» | the count only while something is not shown | §2.4 |
| R4 | Group «Проверка ДЗ» of the settings | its four fields join «Проверка решений» | ✗ `SettingsGroupKey` value `homeworkCheck`; 9 → **8** groups, still 29 fields |
| R5 | Notes that repeated the label or a zero state | `liveLessonsHint`, `staleChecksNone`, `hourlyLimitHint`, `maxItemsHint`, `metrics.db.hint`, three of four `budgets.*.hint` (now `""`), `recipientsHint` | optional hints, §2.1 – §2.3 |
| R6 | Labels of a topic that repeat what is seen: `view.eyebrow`, `edit.{basicInfo, numbers, files, saving}`, previews' captions, the three-state badge `answerManager.status`, `hasCondition`, `hasAnswer` | only what is missing or unsaved is marked | §2.6 – §2.8 |
| R7 | Kickers of dialogs and pages (`devPanel.kicker`, `studentsManager.kicker`, `students.accounts.kicker`, `topics.list.kicker`, `widgets.confirm.kicker`) | — | only `accounts/delete-teacher-dialog.tsx` still draws one: ✗ the `Text variant="kicker"` |

**What stops compiling** after `sync:i18n` to 47513190 (measured with `tsc` on a scratch copy; 32 of its 106 errors
are this area's, listed here):

| File | Key gone | Becomes |
|---|---|---|
| `content/ContentNumberScreen.tsx` ×2, `content/browse/latex-editor-block.tsx` | `topics.viewNumbers.condition` | ★ `m.content.number.condition` (§2.8) |
| `content/browse/latex-editor-block.tsx` | `topics.singleNumber.preview` | the wrapper's `accessibilityLabel` goes: the preview reads itself |
| `content/ContentTopicScreen.tsx` ×2 | `topics.view.eyebrow` | ★ `m.content.topic.title` |
| `content/edit/answers-section.tsx` ×5 | `answerManager.{navTitle, status, cardKicker, hasCondition, hasAnswer}` | §2.7 |
| `content/edit/topic-form-section.tsx` | `topics.edit.files` | the label of the wrapper goes: the two boxes name themselves |
| `content/shared/numbers-field.tsx` | `topics.edit.numbers` («Номера») | `topics.numbersField.label` («Номера заданий»), visible and spoken |
| `src/app/dev-math.tsx` | `answerManager.conditionPreview` | `topics.singleNumber.conditionLabel` |
| `developer/accounts/delete-teacher-dialog.tsx` | `students.studentsManager.kicker` | — |
| `developer/panel/journal-detail-body.tsx` ×2, `journal-logic.ts` ×2 | `journal.fields.{action, section}`, `journal.{today, yesterday}` | R1, R2 |
| `developer/panel/logic.ts` ×2 | `status.{liveLessonsHint, staleChecksNone}` | §2.1 |
| `developer/panel/server-monitor-logic.ts` | `server.metrics.db.hint` | §2.2 |
| `developer/panel/settings-form.ts` ×2, `settings-tab.tsx` | `settings.{hourlyLimitHint, maxItemsHint, general, homeworkCheck, lessonPlan, classwork, homeworkPlan, calls}` | §2.3 |
| `planner/PlannerScheduleScreen.tsx`, `planner/schedule/schedule-lessons.tsx` | `schedule.sections.create`, `calendar.{belowHidden, belowAllInDay}`, `card.ownBadge` | §2.5 with `97-sync-staff` |
| `tests/developer-panel-logic.test.ts`, `tests/developer-panel-settings.test.ts` | the same | §6 |

---

## 2. Changed

### 2.1 Panel, «Статус» (`developer.panel`, `panel/status-tab.tsx`, `budgets-block.tsx`, `logic.ts`)

| | Present | Target |
|---|---|---|
| Phone: groups | «Сервер», «Сейчас», «Платформа», «Инциденты» are `SectionCaption`s above cards or a bare grid; only the budgets are a card with a title inside | four `<Card>`s, `space.block` apart: **Сервер** (`server.title`) · **Запуски ИИ сегодня** (`budgetsTitle`) · **Сейчас** (`nowTitle`) · **Платформа** (`platformTitle`); each starts with `Text variant="sectionTitle"`, `accessibilityRole="header"`. The `StatBox`es inside become soft panels by themselves (`Card` decides) |
| Tablet | server left (weight 3); budgets, then two muted captions, right (weight 2) | the same panels; the two captions become `sectionTitle`, like the title of the budgets; ✗ `captionInside` |
| «Дневные бюджеты ИИ» | title, reset line, 4 rows with a note each | title «Запуски ИИ сегодня» (a number of runs, it was read as money); the reset line stays under it. A note is drawn **only when it is not empty**: `plans` «вместе с правками ДЗ», the other three are `""`, and an empty `Text` would leave a hole |
| AI cost | 5th tile of «Сейчас» | the **last row of «Запуски ИИ сегодня»**: optional prop `cost?: { value: string; hint: string }` of `BudgetsBlock`; a hairline above it, `aiCost` «Расход за 24 часа» left, the amount right (`bodyStrong`, tabular), `aiCostHint` «за 30 дней: {amount}» under it; no bar. The copy of the block beside «Действия» (tablet) gets no `cost` |
| «Сейчас» | 5 tiles | **4**, two rows of two: `queue` (`queueHint` «ДЗ и сдачи на занятиях»), `aiQueue`, `liveLessons` (no note), `staleChecks` (`staleChecksHint` only when > 0) |

`statSections` returns `now` without `aiCost`; ★ `aiCostRow(stats, t, locale): { value: string; hint: string }`.
`StatTileKey` −`aiCost`. Reset time: the site writes «24 декабря, 12:00» (`formatDayMonthTime`), the app keeps its short
«24 дек., 12:00» (design §1a) with the new rule of the year (§3.2, §7 Q2).

### 2.2 «Сервер» (`panel/server-monitor-{block,logic,sheet}.ts(x)`, `server-metric-tile.tsx`)

- **One card on a phone.** `status-tab.tsx` wraps the block in `<Card>`; `useInsideSurface()` then gives the flat look
  the tablet has: states, period switch, tiles, strip, incidents. ✗ `Charts` (both branches become the plain `View`), ✗
  `captionInside`. The caption row stays the first line: `sectionTitle` «Сервер» left, `sampledAt` right (13, muted, one
  line, shrinks). Loading and failure sit under the same title.
- **Incidents**: `incidents.title` («Инциденты за неделю», 13 / 600) only over a non-empty list; an empty week is the
  one muted line `incidents.none`, without the title.
- **Tiles**: `MetricTile.hint?: string` — `db` has none. No `accessibilityHint` and no line under the figure of its
  sheet then.
- **The row «Доступность снаружи»** keeps its one caption (nodes when DEGRADED / DOWN, else `availabilityAt`). The
  sources are added to its `accessibilityLabel`.
- **Its sheet**: every source is a line of its own. Order: state · nodes · **sources** · failed nodes · time and
  average.

| Line | When | Text (`dict.planner.devPanel.status.server`) |
|---|---|---|
| Source that answered | `status ≠ "UNKNOWN"` | `sourceNodes` «{source}: {ok} из {total}» → «check-host: 20 из 20» |
| Source that did not | `status = "UNKNOWN"` | `sourceSilent` «{source}: нет ответа ({error})»; `error ?? "—"`. Muted, not red: it says nothing about the site |
| — pressed | the source has a `reportUrl` | the line is a `TextButton` → `Linking.openURL`; the mock never has one |
| `availabilityError` | `error` **and no sources** (a check older than 23.12) | as now, red |
| `availabilityReport` | `reportUrl` **and no sources** | as now |

  `{source}` = `SOURCE_LABELS` («check-host», «Globalping»). `failedNodesText` is unchanged (first five of both sources
  together; a Globalping node is «Kostroma, Rostelecom»). New pure helper `sourceLines(check, t): { key; text; reportUrl
  }[]`.
- `stripTitle` → «Внешние проверки (check-host и Globalping)»: only the dictionary.

### 2.3 «Настройки» (`panel/settings-form.ts`, `settings-tab.tsx`)

The site separates the groups with a line and a 17-px title; a group with a master switch is named by the switch. The
app already has a card per group with the title inside and the switch in the title row, so only the names and the
grouping change. `SettingsGroup` gains `title: SettingsText`; the tab reads `t[group.title]` instead of `t[group.key]`.

| `key` | `title` → ru | Fields |
|---|---|---|
| `general` | `aiMaster` → ИИ на платформе | switch `aiEnabled`; `aiModel`, `aiShortlistModel`, `aiReasoningEffort` |
| `checks` | `checks` → Проверка решений | `aiCheckModel`, `aiCheckReasoningEffort`, `aiMinConfidence`, `aiDailyLimit`, `aiPerStudentHourlyLimit`, `aiCheckConcurrency` |
| `lessonPlan` | `lessonPlanOn` → Подбор заданий на занятие | switch; `lessonPlanShortlistSize`, `lessonPlanMaxItems`, `lessonPlanConcurrency`, `aiPlanDailyLimit` |
| `classwork` | `lessonCheckOn` → Проверка сдач на занятии | switch (`lessonCheckHint`); 4 limits |
| `homeworkPlan` | `homeworkPlanOn` → Подбор домашних заданий | switch; 2 limits |
| `calls` | `callsMode` → Видеозвонки на занятиях | `lessonCallsMode`, `lessonCallTeacherIds` |
| `files` | `files` → Фото и хранение | 3 numbers |
| `login` | `login` → Страница входа | `loginHelpContact` |

- `NumberFieldSpec.hint` becomes optional (`aiPerStudentHourlyLimit`, `lessonPlanMaxItems` have none): the caption is
  then the range alone, also in the field's `accessibilityHint`. `int(key, label, hint | null, min, max)`.
- «Видеозвонки на занятиях»: the one field has the name of its group → the `Select` has **no label**
  (`accessibilityLabel = t.callsMode`), its hint stands under the title as a `<Hint>`; then the line
  `callsNotConfigured`.
- `aiOff` («выключен — решения ждут ручной проверки, …») tells a consequence → it leaves `<Hint>` and is always shown;
  `aiOn` stays a hint [DECISION, here].
- Tablet: left `general`, `checks`, `files`, `login`; right `lessonPlan`, `classwork`, `homeworkPlan`, `calls`.
- Keys, ranges, order of the 29 values, the save bar, the question about photos: unchanged.

### 2.4 Journal (`DeveloperJournalScreen.tsx`, `panel/journal-{entry-card,detail-body,logic}.ts(x)`)

- The list is the entries: `data={entries}`, one card from the first row to the last (`ListSlice first={i === 0} last={i
  === n − 1}`).
- `meta` of a row = `formatPastMoment(entry.createdAt, now, locale, dict.planner.common.days, zone)`: today «16:37»,
  «вчера, 15:30», «14 дек., 11:20», farther than 300 days «14 дек. 2025, 11:20». New prop `now` (the screen's
  `useNowTick(60_000)`); `extraData` += `zonedDayKey(now, zone)`, or the rows of yesterday keep a bare time after
  midnight. The same string is spoken.
- `dateTimeSeconds` stays in the detail («Когда» — [MOBILE], the site has it in a tooltip).
- Detail: ✗ «Действие» (it is the title of the sheet and of the tablet panel). The section has no field on the site
  because its tag is in the row; the app's row has no tag, so the section is the **first line of the detail**, small and
  muted, without a label: `entrySectionLabel(entry, t)`; after the red «ошибка» chip when there is one.
- «Показано N из M» only while `feed.total > entries.length` (the footer now asks `feed.total > JOURNAL_STEP`): opened
  to the end the feed says nothing.
- A summary that repeats the action is already left out (`entrySummary`): nothing to do for the site's new `subline`
  rule.
- Labels: `actions["homework_plan.edit"]` «ИИ-правка ДЗ» and the template `homework_plan.edit` «Правка ДЗ по просьбе
  учителя для ученика {name}» lose «выданного»: a draft is edited too (rows are written by lessons). Old rows are
  re-rendered, no migration.
- Filters, sections, export (CSV / JSON), portions 50 / 500: unchanged.

### 2.5 Accounts and the platform schedule

**Accounts** (`developer.accounts`): nothing but R7. «Новый аккаунт» already stands inside — the title of the sheet on a
phone, of the panel on a tablet; the site's page title is now «Аккаунты», as the app's. The credentials and password
sheets have no kicker.

**`planner.schedule` for the DEVELOPER** (`97-sync-staff` owns the row, the DTO and the teacher's side; here what is
his alone):

| Site | App |
|---|---|
| ✗ `h2` «Ближайшие занятия · N», ✗ the day captions, ✗ `belowHidden`: one card, the day in the row above the time | one `ListCard`; the title and the number are its `accessibilityLabel`. The rows of the picked day's panel keep no day |
| no `parts`: a developer has no own lessons (`scheduleListParts` excludes the role) | one unlabelled list; neither «Вы ведёте» nor «Можно вести», no «Отказаться» |
| everything of the list is in the day panel → the section is not drawn | phone: nothing. Tablet: a panel cannot be empty → §7 Q5 |
| empty: `Object.keys(counts).length > 0 ? empty.staffNoneAhead : empty.staff` | `calendar.marks.size > 0` → «Впереди занятий нет.», else `empty.staff` |
| `schedule.sections.create` is gone | the header button reads `dict.planner.lessonNew.title` «Новое занятие» (the same words as the page it opens) |

### 2.6 Topics: list, creation, topic page

- **List** (`content.topics`, `browse/topic-row.tsx`): a topic without numbers shows no «0»: `meta` undefined, caption
  `topics.list.noNumbers` «номеров пока нет» (demo: «Тригонометрия (в разработке)»). Spoken facts: `[numbers > 0 ?
  plural(numberForms) : noNumbers, students > 0 ? plural(studentsForms) : null]` joined with « · » — no «0 учеников
  решали». Pure `topicFacts(topic, dict, locale)`.
- «Новая тема» is the site's text now: `dict.topics.list.newTopic` replaces ✗ `m.content.list.createAction` (header
  button and the title of the sheet).
- **Manual form** (`browse/{use-manual-create.ts, manual-create-form.tsx}`): `hint` gains two values — `uploading` →
  `hintUploading`; both files there → `ready` / `hintReady`; only the homework file there → ★ `theoryLeft` /
  `hintTheoryLeft` «Осталось загрузить файл теории.»; only the theory file → ★ `homeworkLeft` / `hintHomeworkLeft`
  «Осталось загрузить файл заданий.»; else `start` / `hintStart`. It is **drawn** (13, muted, right above «Создать
  тему», outside `<Hint>`) when the title and the numbers are filled and the two files are not there yet (`title.trim()
  && numbers.trim() && !ready`, an upload in progress included); otherwise it is only the button's `accessibilityHint`,
  as now. Pure `createHint({ theory, homework, title, numbers }): { key; shown }`.
- **Topic page** (`content.topic`, tablet `browse/topic-detail-panel.tsx`): no captions already. While the topic loads
  the title is ★ `m.content.topic.title` «Тема».

### 2.7 Topic editor (`content.topicEdit`)

- The form is flat already. The site's caption «Условия и ответы к заданиям» = the switch «Тема · Задачи · Импорт»
  (spoken `answersTitle` stays in `m`).
- **Rows of `edit/answers-section.tsx`** speak only of what is missing or not saved:

| Per value (statement, answer) | Caption part | Dot |
|---|---|---|
| typed text ≠ saved (`isUnsavedText`) | `unsavedCondition` «Условие не сохранено» / `unsavedAnswer` «Ответ не сохранён» | filled, `theme.status.YELLOW.solid` (§7 Q3) |
| nothing saved | `noCondition` «Без условия» / `noAnswer` «Без ответа» | hollow |
| saved | — | filled |

  Parts are joined with « · » (one fact: what this number still needs); `subtitleTone="warning"` when any part is «не
  сохранено», else muted. ✗ «Пусто». Spoken: `m.content.edit.openNumber` + the same parts; ✗ «Материалы к номеру», ✗
  «Условие есть».
- The pager only for more than 10 numbers — already so; its label is `shownRange` alone.
- `useTopicEditForm.runUpdate` success and every read of the topic call `keepNumberDrafts(topicId, ids)` (§3.3): a draft
  of a number that left the topic goes with it. «Сохранить» of the topic neither saves nor clears the others.

### 2.8 Number page (`content.number`)

- **DEVELOPER** (`browse/latex-editor-block.tsx`): the draft of the editor is read from and written to the store of §3.3
  instead of a lone `useState`: first value = stored draft ?? saved ?? ""; every change writes at once (not on leaving);
  a save, a deletion and «↺» leave nothing to remember. So the text survives «‹ Назад», the save of the topic, a look at
  the topic and another number — until the app is closed or the user signs out. A draft kept over a **changed** saved
  value stays (`restoreNumberDrafts`), an untouched field follows the server as now. No new words in the editor: the
  live «Сохранить» and «↺» say it [DECISION, here]; erased text counts as unsaved, «Сохранить» stays off for it
  (deletion is in «⋯»).
- Phone switch «Условие | Ответ» and the field names of a tablet: ★ `m.content.number.condition` «Условие» [MOBILE],
  `topics.viewNumbers.answer`.
- **TEACHER**: the statement has **no caption** — it is the first card under «Номер N»; `accessibilityLabel` =
  `topics.singleNumber.sectionTitle` on the block. «Ответ» stays the title inside the second card: two equal cards could
  not be told apart. Phone and tablet alike.
- Preview of the draft, broken formulas only under a saved text, one «⋯» for both deletions: already so (the site came
  to it now; its «⋯» per field is not copied — 95 C10).

### 2.9 Statistics

The site did not touch it; its three blocks already have the title inside the card. The app's phone draws `BlockHead`
captions above the cards → D6: on a phone `hours`, `progress` and `work` are each one `<Card>` (title `sectionTitle` +
the marks on the right, then the figures as soft panels and the rows flat), exactly the content of the tablet panels.
`BlockHead` gains `level?: 'block' | 'part'` (default `part` = the 13 / 600 caption of «Тема», «Требуют внимания · 5»,
«Учитель», which are parts inside the card); `rowInset` is 0 on both; `EmptyState variant="plain"`. The line of the
period above the first card stays: it is new information, not a heading. Texts, data, tests of the logic: unchanged.

---

## 3. Added

### 3.1 API types

`src/api/types/server-monitor.ts` (header comment: «two sources»):

```ts
export type AvailabilitySourceName = "check-host" | "globalping";
/** Verdict of one source; UNKNOWN — the source itself did not answer, which says nothing about the site. */
export type AvailabilitySourceDto = {
  source: AvailabilitySourceName; status: AvailabilityStatus;
  okCount: number; totalCount: number; error: string | null; reportUrl: string | null;
};
// ServerMonitorView.availability.latest gains
sources: AvailabilitySourceDto[];   // [] for a check made before 23.12.2026
```

### 3.2 Domain

| Module | Work |
|---|---|
| ★ `src/domain/availability-sources.ts` | port of `lib/availability-sources.ts`, 1:1 for `AvailabilitySourceName`, `SOURCE_LABELS`, `SourceResult`, `StoredSource`, `sourceResult`, `failedSource`, `GLOBALPING_REQUESTED` (`{ total: 15, ru: 8 }`; its locations: RU home 5, RU data centre 3, DE NL FI GB PL TR US 1 each), `combineSources`, `toStoredSources`, `parseStoredSources`, `sourcesLine`. Not ported (network client): `globalpingRequest`, `parseGlobalpingId`, `globalpingReportUrl`, `isGlobalpingRunning`, `globalpingOutcomes` |
| ✎ `src/domain/availability-check.ts` | `MIN_REGION_NODES` (3) exported; ★ `hasBrokenRegion(summary)`, used by `classifyAvailability`; comments. `MIN_NODES_FOR_VERDICT` 5, `UP_RATIO` 0.85, `DOWN_RATIO` 0.5 unchanged |
| ★ `src/domain/topic-number-drafts.ts` | 1:1 `isUnsavedText`, `collectNumberDrafts`, `restoreNumberDrafts`, `NumberDrafts` (export `NumberTexts` too) |
| ✎ `src/domain/lesson-when.ts` | ★ `NearDayTexts`, `formatLessonWhen`, `formatPastMoment` (shared, §7 Q2); no `Intl`: from the tables of `dates.ts`. `farDay` drops « г.» and has a comma in English only with the year: «Fri 18 December», «Thu, 15 January 2026» |
| ✎ `src/domain/dates.ts` / `time-zone.ts` | ★ `yearMatters(date, now)`: more than **300 days** either way (shared, §7 Q2) |
| ✎ `src/domain/journal-query.ts` | R1 |
| ✎ `src/domain/server-health.ts` | the comment of `availabilityIncidents` only |

Verdict of two sources (`combineSources`): UNKNOWN ones do not vote; none left → UNKNOWN with both reasons («check-host:
HTTP 502; Globalping: …»); all UP → UP; all DOWN → DOWN; otherwise DEGRADED when all judged are bad, or a bad one is
DOWN or has a broken region (≥ 3 nodes, under half open); else UP. Figures are summed over those that answered, `avgMs`
is weighted by `okCount`, the report is that of the source that saw the failure.

### 3.3 Store of typed texts ★ `src/screens/content/shared/number-drafts.ts` [MOBILE wiring]

Module memory, `Map<topicId, NumberDrafts>`, over the domain port; never on disk, never sent.

| Function | Rule |
|---|---|
| `readNumberDraft(topicId, numberId)` | `{ condition, answer } \| null`, for the first value of an editor |
| `writeNumberDraft(topicId, item: NumberTexts)` | `collectNumberDrafts([item])` replaces or removes the entry of this number |
| `keepNumberDrafts(topicId, numberIds)` | drops the numbers that are no longer in the topic |
| `useNumberDrafts(topicId)` | `useSyncExternalStore`, an immutable snapshot (React Compiler rule) — the rows of §2.7 |
| `clearNumberDrafts()` | on sign-out (`clearSessionData` next to `clearOneShotNotices`, `src/providers/session-provider.tsx`) and on a reset of the demo data |

Deleting a topic (`postTopicDeleted`) drops its drafts. `services` must not import a screen: register the cleaner
through the existing pattern of `@/services/notices`, or keep the store in `src/services/notices/` — the implementer's
choice, no other API.

### 3.4 Mock

`src/mock/rules/server-monitor.ts`: `mockNodeOutcomes` → ★ `mockSourceResults(outcome, seed): SourceResult[]`;
`mockAvailabilityCheck` = `combineSources` of it + `sources: toStoredSources(results)`. Nodes: check-host 20 =
`ru1`…`ru5` + 15 abroad (its real proportion); Globalping 15 = 5 Russian home providers («Kostroma, Rostelecom», …), 3
Russian data centres, 7 countries.

| Control `availabilityOutcome` | check-host | Globalping | Verdict | Sum | Russia · abroad |
|---|---|---|---|---|---|
| `up` | 20 / 20 | 15 / 15 | UP | 35 / 35 | 13/13 · 22/22 |
| `degraded` (home providers in Russia do not open the site, data centres do) | 20 / 20 | 10 / 15 (RU 3/8) | DEGRADED | 30 / 35 | 8/13 · 22/22 |
| `down` | 2 / 20 (RU 1/5) | 1 / 15 (RU 0/8) | DOWN | 3 / 35 | 1/13 · 2/22 |
| `unknown` | failed «HTTP 502» | 4 of 15 answered (RU 3) | UNKNOWN | — | reason «check-host: HTTP 502; Globalping: ответило мало узлов: 4 из 15» |
| ★ `oneSilent` (23.12.2026) | «узлы не вернули результатов» | 15 / 15 | UP | 15 / 15 | 8/8 · 7/7 |

- Errors of failed nodes: «Connection timed out», «connect ETIMEDOUT», «HTTP 502», one «сертификат: certificate has
  expired» in `down`.
- The scripted windows keep their outcomes (`down` 20 min, `degraded` 30 min); the strip and «хуже всего» now count 35
  nodes.
- `MockAvailabilityCheck` (`store/schema.ts`) += `sources: StoredSource[]`; the view copies it.
- `src/mock/controls.ts`: `AVAILABILITY_OUTCOMES` += `"oneSilent"`, doc table; `DemoDataScreen` lists the constant, no
  edit.
- `members/developer.ts`, `finishAvailabilityCheck`: meta of the row = `{ status, reportUrl, sources:
  sourcesLine(check.sources) }`; for UNKNOWN `{ status }` and the reason of the check; `AVAILABILITY_NO_ANSWER` →
  «источники не ответили». `ok` stays `status === "UP"`; duration, «busy», «off» unchanged.
- `members/content.ts`, `deleteTopic`: after `ctx.cascade.deleteTopic` call the pruning of «ученик прислал решение»
  notices (theme 4; the rule and its name belong to shell / teacher-students, §7 Q4). The button «Автоудаление фото
  сейчас» does **not** prune: on the site only the nightly sweep does.
- Nothing else of `content` changes: conditions and answers are still saved one by one; `updateTopic` takes no texts.

### 3.5 Notifications, journal rows, errors, limits

None of the area's own. The developer is a recipient of theme 4 (he issues homework from the student card, 94 R4): href
`/developer/students/{id}/review#homework-{id}` — shell. New fields of existing rows: `developer.availability_check`
meta `sources`.

### 3.6 Fixtures (one bump, §7 Q6)

- `fixtures/journal.ts`: the manual check of yesterday → `ok 35, total 35, ruOk 13, ruTotal 13, abroadOk 22, abroadTotal
  22`, meta `{ status: "UP", reportUrl: null, sources: "check-host: 20 из 20 · Globalping: 15 из 15" }`.
- Already there: rows of today, yesterday and older for the feed; a topic without numbers; numbers without a statement
  or an answer; the broken formula of № 220.
- Seen by hand: an unsaved text (type and go back); a silent source (Demo data → `oneSilent` → «Действия» → «Проверить
  доступность сейчас» → «Статус»).

---

## 4. Texts

**Site keys** (come with `sync:i18n`, never edited). New: `planner.common.days.{yesterday, today, tomorrow}`;
`status.server.{sourceNodes, sourceSilent}`; `topics.list.{newTopic, noNumbers}`;
`topics.answerManager.{unsavedCondition, unsavedAnswer}`; `topics.createForm.{hintTheoryLeft, hintHomeworkLeft}`;
`schedule.empty.staffNoneAhead`. Changed value, no work: `status.{budgetsTitle, queueHint, aiCost, budgets.*.hint,
server.stripTitle}`, `settings.{lessonPlanOn, lessonCheckOn, homeworkPlanOn, files, maxPhotos, maxPhotosHint,
callsMode}`, `actions.{resetBudget, checkAvailabilityHint}`, `journal.actions["homework_plan.edit"]`,
`topics.list.title`, `students.accounts.title`, `records` `homework_plan.edit`. Removed: §1. The result text «Дневные
бюджеты ИИ сброшены: …» and the alert «Дневной бюджет ИИ исчерпан» did **not** change on the site.

**Mobile strings**

| Key | ru | en |
|---|---|---|
| ✎ `m.developer.status.budgetSpent` | {name}: {percent} % запусков на сегодня | {name}: {percent}% of today's runs |
| ✎ `m.developer.actions.resetBudgetTitle` | Сбросить счётчики запусков ИИ? | Reset the AI run counters? |
| ★ `m.content.number.condition` | Условие | Statement |
| ★ `m.content.topic.title` | Тема | Topic |
| ✗ `m.content.list.createAction` | → `dict.topics.list.newTopic` | |

---

## 5. Checklist

Shared layer first (one author): 1–8.

1. [ ] `npm run sync:i18n -- /home/user/web_shetya`; the errors of the table in §1 are the area's to close.
2. [ ] `src/api/types/server-monitor.ts`: `AvailabilitySourceName`, `AvailabilitySourceDto`, `latest.sources` (§3.1).
3. [ ] ★ `src/domain/availability-sources.ts`; ✎ `availability-check.ts` (§3.2).
4. [ ] ★ `src/domain/topic-number-drafts.ts`.
5. [ ] `formatPastMoment`, `formatLessonWhen`, `yearMatters` in the place the contract names (§7 Q2).
6. [ ] `src/domain/journal-query.ts` without the grouping by day.
7. [ ] Mock: `rules/server-monitor.ts`, `store/schema.ts`, `controls.ts`, `members/developer.ts`, `fixtures/journal.ts`,
   the revision.
8. [ ] `members/content.ts` `deleteTopic` prunes the notices.

Panel:

9. [ ] «Статус» on a phone: four cards with titles inside, no caption above any card; tablet titles are `sectionTitle`.
10. [ ] «Запуски ИИ сегодня»: no empty note lines; the last row is the cost with its 30 days; not in «Действия».
11. [ ] «Сейчас» has four tiles; «Занятий идёт» has no note; «Зависших проверок» has one only above 0.
12. [ ] «Сервер» is one card; an empty week of incidents is one line without a title; the database tile has no hint.
13. [ ] The sheet «Доступность снаружи» shows a line per source, a silent one with its reason, a pressed one opens its
    report; an old check shows `availabilityError` and «Отчёт check-host».
14. [ ] «Настройки»: 8 groups, 29 fields, names of §2.3; the calls field has no second name; `aiOff` is seen with the
    hints off.
15. [ ] `budgetSpent`, `resetBudgetTitle` say «запуски», not «бюджет».

Journal, accounts, schedule, statistics:

16. [ ] The feed is one card; the times read «16:37» / «вчера, 15:30» / «14 дек., 11:20» and change at the device's
    midnight.
17. [ ] The detail has neither «Действие» nor «Раздел»; the section is its first muted line.
18. [ ] «Показано N из M» is gone once everything is shown.
19. [ ] The dialog of deleting a teacher has no kicker.
20. [ ] The developer's schedule: §2.5, with `97-sync-staff`.
21. [ ] Statistics on a phone: three cards with titles inside; the tablet has not moved.

Topics:

22. [ ] A topic without numbers: «номеров пока нет», no «0»; no «0 учеников» is spoken.
23. [ ] The grey «Создать тему» says which file is missing, with the hints off too.
24. [ ] Type a statement → back → the row says «Условие не сохранено» → save the topic → open the number: the text is
    there. The same through the topic page and another number.
25. [ ] Save, delete, «↺» clear the mark; a removed number, a deleted topic, a sign-out, a demo reset clear the draft;
    another account sees nothing.
26. [ ] Rows name only what is missing or unsaved; both values are spoken the same way.
27. [ ] The teacher's number: the statement without a caption, «Ответ» with one, phone and tablet.
28. [ ] `docs/design/glass-over-paper.md`, `docs/foundation.md` (the mock rule, the stores), `CLAUDE.md`: by the
    contract author.
29. [ ] `typecheck`, `lint`, `TZ=Europe/Moscow npm run test`; `test:visual` for `dev-panel`, `dev-panel-settings`,
    `dev-panel-actions`, `dev-journal`, `dev-topics`, `dev-topic`, `dev-topic-edit`, `dev-number`, `dev-schedule`,
    `dev-statistics`, `teacher-topics`, `teacher-topic`; no `--update` by the area (96 R44).

---

## 6. Tests

| File | Work |
|---|---|
| ★ `tests/domain-availability-sources.test.ts` | port of the site's test: the verdict table (20/15 UP · 2/1 DOWN · 0/15, 20/0, 0/10, 15/12 DEGRADED · 20/12 UP), the silent check-host, home providers against data centres, a handful of answers, no Russian answers, one or none answered, there and back through `parseStoredSources`, rubbish. Without the two `globalping*` client cases |
| `tests/domain-availability-check.test.ts` | + `hasBrokenRegion` |
| ★ `tests/domain-topic-number-drafts.test.ts` | the site's three cases |
| ★ `tests/domain-lesson-when.test.ts` | the site's three cases + a far date in both languages («14 дек. 2025, 11:20», «Sun, 14 December 2025, 11:20»), zones of `DisplayZone` |
| `tests/domain-journal.test.ts` | ✗ «лента по дням пользователя» |
| `tests/developer-panel-journal.test.ts` | ✗ `journalDayLabel / journalDays`; + when the count under the feed is shown |
| `tests/developer-panel-logic.test.ts` | `now` = 4 keys, explanations only `queue`, `aiQueue` (+ `staleChecks` above 0), `aiCostRow`, no year at a date of two months on the other side of New Year |
| `tests/developer-panel-settings.test.ts` | 8 groups in order, `title` exists in both dictionaries, 29 fields, an optional hint |
| `tests/developer-server-monitor-logic.test.ts` | `db` without a hint; `sourceLines`: answered, silent, silent without a reason, no sources |
| `tests/mock-developer.test.ts` | the messages and sums of §3.4 («Сайт открылся с 30 из 35 узлов: Россия 8/13, за границей 22/22.»), meta `sources`, the UNKNOWN reason, `oneSilent` → `ok: true`, `latest.sources` of a periodic and of a manual check |
| `tests/content-browse.test.ts` | `topicFacts` (0 / 0, 8 / 0, 8 / 3), `createHint` (five keys, `shown` only with the title and the numbers filled) |
| `tests/content-edit.test.ts` | the parts and tone of a row; the store of §3.3 (write, keep, clear, immutable snapshot) |
| `tests/mock-content.test.ts` | deleting a topic removes the notices of its homeworks (with theme 4) |
| `native-tests/screens-developer.test.tsx` | still opens every screen; add «type a statement, go back, open again» |

### Not ported (web or server only)

- Scroll reset of Next.js (`page-scroll-reset`, `lib/page-scroll.ts`): a pushed screen of the app starts at its top by
  itself, the panel's tabs scroll to 0 already.
- `HeadingSwitch`, `ShbzPageHeader`, `SectionCard` of the site: the app has `SectionTitleSwitch`, `ShellAppBar`,
  `DetailAppBar`; no kickers ever (design §1 rule 4).
- The clients of check-host and Globalping, retries (3 attempts, 2 s), polling, Telegram alerts and bot replies: the
  mock computes the outcome; the app keeps «Тестовое сообщение в Telegram».
- Migration `availability_sources`, `.env.example`, CI, integration tests, visual snapshots: no counterpart;
  `reopen_cancelled_homework_drafts` — see lessons.
- Statements in the AI's edit of a set (theme 7): prompts live on the server; in this area only the two journal texts of
  §2.4.
- Page-wide toolbar of the statements (a page select, page buttons): the app has its pager; the non-breaking space that
  holds the height of a tile under a mouse: no hover.

---

## 7. Questions for the contract author

1. **The plate rule in the design doc.** `docs/design/glass-over-paper.md` still allows `<SectionCaption>` «above a
   card» (§1a, §4) and names `SectionCard` = caption + card. Proposal: the rule of D1 replaces both lines;
   `SectionCaption` stays only for a part **inside** a surface; `SectionCard` draws its title inside the card (used by
   `dev-ui`, `dev-math`, «Demo data» only); one sentence in §7. Other areas then follow the same rule.
2. **One home for shared date words.** `src/domain/lesson-when.ts` exists with another function (`lessonWhen`, teacher
   home): put `formatLessonWhen` / `formatPastMoment` there, `lessonWhen` stays until its caller goes. `yearMatters` in
   `dates.ts`; and the app's own short dates (`panel/logic.ts`, `teacher/card/short-date.ts`,
   `planner/shared/row-date.ts`, `calls/logic.ts`) take the 300-day rule instead of «another calendar year» — else «3
   янв. 2027» appears on 31 December. Design §1a: «no year inside the current year» → «the year only beyond 300 days».
   Best as one `shortDateTime` in `dates.ts`.
3. **Yellow for «не сохранено».** The site uses its yellow chip. In the app yellow belongs to statuses with listed
   exceptions, and `ListRow` reserves `warning` for the urgent deadline. Proposal: add «a typed text that is not saved»
   to the exceptions of §2 (caption and dot, topic editor only).
4. **Pruning of the bell.** `deleteTopic` (here), `deleteStudent` and the cancellation of a homework need one rule.
   Proposal: `ctx.notify.pruneHomeworkSubmitted(): void`, owned by the area of theme 4, emitting `notifications-changed`
   to those whose rows went.
5. **Tablet schedule with an empty second panel.** The site hides the list when all of it is in the day panel. Proposal
   for both staff roles: ★ `m.planner.schedule.nothingElse` «Других занятий впереди нет.» / “No other lessons ahead.” in
   the panel; lessons decides.
6. **Revision and cache.** `FIXTURES_REVISION` 8 → 9 once for the whole sync. `PERSIST_BUSTER` is not needed by this
   area: the answers of `developer` never go to disk (`persist-policy.ts`); bump it if another area adds a required field.
7. **Statistics on a phone (§2.9)** is a change the site did not ask for in this delta; it follows from D1. If the
   contract limits D1 to screens touched by the delta, drop §2.9 and item 21.
