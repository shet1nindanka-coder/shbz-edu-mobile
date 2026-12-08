# 91 — Sync: teacher lessons, schedule and AI planner (site changes since 2026-11-17)

The mobile specs `00`, `05` and addenda `90-*` were extracted from the site around 2026-11-17…24. Since then
the site removed groups, made students shared, added **open lessons with sign-up and a schedule**, several
leaders per lesson, per-student AI selection on the board (append / edit by request), auto-titles and wider
lesson windows. This addendum maps those changes for the TEACHER planner area and tells the implementers what
to change. It does **not** edit the earlier files; where they are wrong, a line starts with
**CORRECTION to `<file>` §x**. Precedence as for every `90-*` addendum: it overrides `00` and `05` on the
points it names.

Markers: **[CODE]** — fact read from the site (paths relative to the site repo root); **[DECISION]** — choice
made here (the site has no mobile API); **[MOBILE]** — exists only in the mobile app / mock.

Owner decisions already taken for the app (input to this file): keep mock data, AI generation stays mocked on
the mock clock; dates are shown in the **device time zone**; the teacher dock has **«Расписание» instead of
«Группы»**.

Other areas (students list and favorites, student schedule / sign-up / join requests, homework AI edit,
«Об ученике», groups/calls/stats) are synced by sibling `91-sync-*` files. Where a type is shared (e.g.
`ScheduleLesson`), it is declared here with the site's exact shape; a sibling that declares it too must use the
same shape.

Site sources read: `prisma/schema.prisma`, `lib/open-lesson.ts`, `lib/open-lessons-data.ts`,
`lib/lesson-leaders.ts`, `lib/lesson-join-requests.ts`, `lib/lesson-status.ts`, `lib/lesson-plan.ts`,
`lib/lesson-plan-store.ts`, `lib/lesson-plan-generate.ts`, `lib/homework-plan.ts`,
`lib/homework-plan-generate.ts`, `lib/homework-topics.ts`, `lib/number-level.ts`, `lib/auto-title.ts`,
`lib/plan-error.ts`, `lib/progress-policy.ts`, `lib/lesson-live.ts`, `lib/lesson-class-overview.ts`,
`lib/attendance.ts`, `lib/schedule-view.ts`, `lib/schedule-announce.ts`, `lib/dashboard-realtime.ts`,
`lib/platform-data.ts` (`getTeacherLessons`, `getHomeworkPlans`, `getLessonDetail`), `app/api/teacher/lessons/**`,
`app/api/teacher/open-lessons/**`, `app/api/teacher/homework-plans/**`, `app/(dashboard)/teacher/{lessons,schedule,homework-plans}/**`,
`components/teacher-lesson-board.tsx`, `lesson-board-ai-pick-form.tsx`, `lesson-manage-section.tsx`,
`lesson-attendance-toggle.tsx`, `lesson-submission-review.tsx`, `open-lesson-create-form.tsx`,
`schedule-lesson-list.tsx`, `teacher-lesson-create-form.tsx`, `teacher-homework-plan-create-form.tsx`,
`teacher-homework-plan-board.tsx`, `dashboard-nav.tsx`, dictionaries `planner.ts`, `api-planner.ts`,
`schedule.ts`, `records.ts`; `git log --since=2026-11-17`.

---

## 1. Removed

### 1.1 Group lessons and group drafts

[CODE] `StudentGroup` and `Lesson.groupId` are gone (`prisma/schema.prisma`, commit «Группы убраны…»).
`POST /api/teacher/lessons` no longer reads `groupId`; `/teacher/lessons/new` has no «Для группы» section;
`/teacher/homework-plans/new` accepts only `?lessonId=[&studentId=]` or `?studentId=`. A lesson for several
students exists only as an **open lesson** created in the schedule (§3).

- **CORRECTION to `05` §1.2.a, §1.2.b** — the group section and the whole group mode are removed. The target
  chooser lists students only (§2.4).
- **CORRECTION to `00` §1.4.6 / `src/api/types/planner.ts`** — delete: `LessonListItem.groupId`,
  `LessonListItem.groupName`; `LessonTargetChooser.groups`; `LessonNewFormModel.mode` value `"group"` and
  `LessonNewFormModel.groupId`; `CreateLessonInput.groupId`; `LessonBoardModel.group`;
  `HomeworkPlanListItem.groupName`; `HomeworkPlanNewModel.groupId`; `CreateHomeworkPlanInput.groupId`;
  `HomeworkPlanBoardModel.group`; the `{ groupId }` variant of `getLessonNewForm` and `getHomeworkPlanNewForm`;
  `404 groupNotFound` in every planner row of `00` §2.10.
- **CORRECTION to `05` §1.3 header** — kicker is `"{lessonDetail.fallbackKicker} · {date} · {n} мин"`, never a
  group name. `TeacherStudentLesson` (`04` S6) loses its group caption too.

### 1.2 Ownership by `Lesson.teacherId` and by the student's teacher

[CODE] Every planner handler replaced `{ teacherId: user.id }` and `student: { teacherId }` with
`lessonLedBy(user.id)` (`lib/lesson-leaders.ts`: `OR [{ teacherId }, { coTeachers: { some: { teacherId } } }]`).
**CORRECTION to `05` §0.4** — "participants whose student still has `teacherId === user.id`" no longer
exists (students are shared); a TEACHER sees and mutates a lesson/draft he **leads** (primary or co-leader),
DEVELOPER — all. Foreign → 404, unchanged.

### 1.3 Topic pickers in every AI form

[CODE] Decision of the owner 01.12.2026 (`lesson-board-ai-pick-form.tsx`, `teacher-lesson-create-form.tsx`,
`teacher-homework-plan-create-form.tsx`): **no topic selection in any AI form**. The topic is written in
words in the comment (`noteLabel` «Тема и пожелания для ИИ»).

- **CORRECTION to `05` §1.2.d** — row `topicIds` and the topic combobox (suggestions, chips, `topicsSelected`,
  `topicsHint`) are removed. The form sends `teacherNote` and no `topicIds`. `topicIds` stays accepted by the
  API for old clients only.
- **CORRECTION to `05` §1.6** — the draft form has no topic select and no title field. Body:
  `{ deadlineAt, teacherNote, dailyMinutes, sourceLessonId?, studentIds }`.
  `HomeworkPlanNewModel.topics`, `.defaultTopicId`, `.defaultTitle` are removed.
- Mobile: `src/screens/planner/lessons/topics-field.tsx` and `topic-option-row.tsx` lose their callers in the
  AI forms (keep only if another screen uses them).

### 1.4 «Для печати»

[CODE] `teacher-lesson-board.tsx`: the button «Для печати» is removed (owner 27.11.2026). The `/print` page
still exists only as the server fallback of the PDF route. **CORRECTION to `05` §1.3 toolbar item 4** — drop
it; `getHandoutUrl(…, { format: "html" })` stays as the fallback after `503 pdfRendererUnavailable` only.

### 1.5 Fields the site no longer computes

- `LessonListItem.resultsTotal` / `resultsMarked` — `getTeacherLessons` no longer returns them; no mobile
  screen reads them. Remove.
- `HomeworkPlanBoardModel.topicNumbers` — replaced by the whole bank (§2.10).
- `lessonCreateForm.titlePlaceholder` «Пусто — «Занятие от <дата>»» → «Пусто — «Математика, суббота 18:00»»
  (comes with the i18n re-sync; §2.5).

---

## 2. Changed

### 2.1 Who may do what

| Action | TEACHER | DEVELOPER | [CODE] |
|---|---|---|---|
| list / open board / status / live / save set / results / attendance / regenerate / schedule (PATCH) / finish | leads it (primary or co-leader) | any | `lessonLedBy` in each route |
| delete a lesson | any leader (incl. co-leader) | any | `DELETE …/lessons/[lessonId]` |
| create individual lesson / draft | yes, becomes `teacherId` | yes, becomes `teacherId` | `POST …/lessons`, `…/homework-plans` |
| create open lesson | yes, becomes primary leader | yes; leader none or `teacherId` from body | `POST …/open-lessons` |
| take / join / release an open lesson | yes | **no** (401) | `…/open-lessons/[id]/lead` |
| set the leaders list | no | yes | `PUT …/lessons/[id]/teacher` |
| approve / decline a join request | leader | any | `…/join-requests/[requestId]` |
| `sourceLessonId` of a draft | only a lesson he leads (else silently `null`) | any | `POST …/homework-plans` |

A lesson whose `teacherId` is null and has no co-leaders (open lesson not yet taken, or lesson of a deleted
teacher) is visible to DEVELOPER only, plus — if open — to every teacher in the schedule.

### 2.2 Lesson windows: open 5 min before, 20 min after

[CODE] `lib/lesson-status.ts` (owner 01.12.2026): `LESSON_OPEN_BEFORE_MS = 5 min`,
`LESSON_OPEN_AFTER_MS = 20 min`. Two statuses:

- `deriveLessonStatus` — "open for work": ACTIVE from `startsAt − 5 min` to `startsAt + duration + 20 min`.
  Used by: the board (`status`), student «Урок», accepting submissions, finishing, **finalizing results**
  (only after the +20 min and only when no submission check is `PENDING`/`CHECKING`), approving a join request.
- `deriveScheduledLessonStatus` — strictly `startsAt…startsAt + duration`. Used by: sign-up / cancel,
  take/join/release lead, the `lesson-cancelled` notification, the schedule (`ScheduleLesson.status`),
  teacher home «next lesson», developer statistics «проведено».
- `finishedAt` overrides both. Lessons without `startsAt` keep the stored status.
- New helpers: `lessonOpensAt`, `lessonClosesAt`, `pickOpenLesson`. `computeIdleLevel` gets
  `lessonEndsAt` (scheduled end): after it idle is always `ok`.

**CORRECTIONS:**
- `05` §4.1 and `00` §0 row "Lesson status" — the derived status is `deriveLessonStatus` **with** the windows
  above; a rule that says "before the start / after the end" must name which of the two it uses.
- `05` §3.5 / `00` §2.10 `POST …/finish` — `409 lessonNotActive` also while the lesson is open but has not
  started by schedule (`deriveLessonStatus !== ACTIVE || deriveScheduledLessonStatus === PLANNED`). Finishing
  during the +20 min is allowed.
- `05` §4.6 — lazy finalization closes a lesson only after `lessonClosesAt` and only when no live check is
  running; concurrent calls on the same lesson merge into one.
- `05` §4.8 — pass `lessonEndsAt: startsAt + duration` to `computeIdleLevel`.

[MOBILE] Re-port `lib/lesson-status.ts` and `lib/lesson-live.ts` 1:1 into `src/domain/`.

### 2.3 Lessons list (`planner.lessons`)

[CODE] `getTeacherLessons` + `app/(dashboard)/teacher/lessons/page.tsx`:
- includes every LESSON the teacher leads (open lessons he leads too); DEVELOPER — all, including lessons
  without a leader;
- `soloStudentName` = name when `!isOpen && participants.length === 1` (an open lesson with one sign-up is not
  "individual");
- new chip «Без ведущего» (`dict.schedule.board.leaderNone`) when the lesson has no primary leader;
- sections «Сегодня / Ближайшие / Прошедшие» use the **user's** day (`zonedDayKey(…, timeZone)`); mobile: device
  zone;
- hints changed (`lessonsList.hint`, `hintEmpty`: «…Занятие для нескольких учеников создаётся в расписании.»).

`LessonListItem` gains `isOpen: boolean` and `hasTeacher: boolean` (§3.1).

### 2.4 New lesson (`planner.lessonNew`)

[CODE] `/teacher/lessons/new` without params = **student chooser** (`lessonNew.forStudent`): scope
«★ Избранные» / «Все ученики» + search, page of 30 with «Показать ещё» (`resolveStudentListSelection`,
`StudentListToolbar`); favorites first by default, «all» when the teacher has none; DEVELOPER — all, no scopes.
A favorite is marked «★». With `?studentId=`: the AI/manual switch exactly as `05` §1.2.c (now the only mode).

AI form fields (`teacher-lesson-create-form.tsx`): title (placeholder auto-title), duration, date-time,
`teacherNote` (label «Тема и пожелания для ИИ», placeholder «Например: логарифмы, 2 уровень, без
стереометрии»), students + speed. `startsAt` is sent as an ISO instant (converted on the device).

**CORRECTION to `05` §1.2.d** — replace the field table accordingly; `topicIds` row removed (§1.3).

### 2.5 Auto-titles

[CODE] `lib/auto-title.ts`, migration `20261208120000_lesson_auto_title` (`Lesson.autoTitle`):
- Lesson without own title: `format(apiPlanner.lessons.autoTitle, { subject, weekday, time })` →
  «Математика, суббота 18:00» (`subjects.MATH`; weekday `long`, time `2-digit:2-digit`, in the creator's
  locale and time zone); without `startsAt` — just «Математика». Same for open lessons.
- `PATCH /teacher/lessons/{id}` (reschedule) recomputes the title when `autoTitle`; own titles never change.
- Draft without own title: `apiPlanner.homeworkPlans.draftAutoTitle` «ДЗ · {topic}» or `draftAutoTitleNoTopic`
  «ДЗ»; after generation sets the main topic the title is refreshed (`refreshDraftAutoTitle`).
- Issuing an auto-titled draft creates `HomeworkAssignment.title = null` (label «ДЗ N · Тема» is built when
  shown — homework area).

[MOBILE] The mock builds the title with the **request locale and the device time zone**
(`Intl.DateTimeFormat().resolvedOptions().timeZone`) and stores it, like the site.

### 2.6 Lesson board (`planner.lessonBoard`)

[CODE] `teacher-lesson-board.tsx`, `app/(dashboard)/teacher/lessons/[lessonId]/page.tsx`:

1. Actions row: «Скачать PDF», «Ответы (PDF)», «Выдать ДЗ по итогам» (→ `planner.draftNew { lessonId }`;
   the **main action** when the lesson is FINISHED), «Готово X из Y…» while any plan is pending. No print, no
   delete here.
2. Live panel (status, timer, «Завершить урок» with confirmation) and **«Класс сейчас»** (`lib/lesson-class-overview.ts`,
   shown when status ≠ PLANNED and ≥ 2 participants): per student a strip of item states
   (`SOLVED|PARTIAL|NOT_SOLVED|SKIPPED|awaiting|checking|empty`) and one signal, ordered "whom to go to";
   tapping a row on a live lesson expands that student's card.
3. No-time banner (unchanged) — the PATCH may also move a scheduled lesson (API unchanged).
4. **Join requests** block — only while ACTIVE and only for open lessons: «Просятся на занятие · {n}», row =
   name + «Просьба в {time}» + «Пустить» / «Отказать» (§3.2).
5. Empty open lesson: `schedule.board.noParticipants`.
6. Participant cards: **collapsed to the header while ACTIVE** (expand by header tap, button
   «Развернуть/Свернуть», or a «Класс сейчас» row); expanded otherwise. Header: initials + name (→ student
   profile), **attendance chip** (from status ≠ PLANNED; tap cycles `PRESENT → LATE → ABSENT → EXCUSED →
   PRESENT`, UNKNOWN → PRESENT; optimistic, «не сохранилось» on failure), live chips (in class since / not
   opened, «сдано X / Y», idle). Speed and counters are no longer in the header.
7. Card body: pending / stale / planError notices (stale is measured from **`planRequestedAt`** =
   `participant.updatedAt`, not `createdAt`), summary, main and extra parts, then a folded
   «+ Добавить номер» with two entries: manual add (unchanged) and the **AI pick form** (§2.7).
8. Item row: under each number its statement; a menu «Действия с № {n}» (status history, remove); when the
   item has a submission — button «Решение» opens the **review panel** (`lesson-submission-review.tsx`):
   photos, verdict chip, confidence, recognised answer, AI comment, `errorNote`, the reference
   `answerLatex`; the teacher corrects by changing the result. Staff only.
9. «Управление уроком» at the bottom: «Удалить урок» (any leader / DEVELOPER) and, for DEVELOPER only, the
   leaders list (primary first, «основной»; add / remove; `PUT …/teacher`).

**CORRECTION to `05` §1.3** — items 1–9 replace the toolbar, header and card description; the sentence
"There is intentionally no per-participant Regenerate button" is replaced by §2.7.

### 2.7 AI pick per participant on the board

[CODE] `lesson-board-ai-pick-form.tsx`, `regenerate/route.ts`, `lib/lesson-plan.ts`, `lib/lesson-plan-store.ts`:

- Shown when AI is available, the participant is not pending and the lesson is not FINISHED. Entry label:
  `aiPick.open` «Подобрать ИИ» (empty set; prominent) or `aiPick.reopen` «Изменить с ИИ» (set exists).
- One field: comment (`aiPick.noteLabel`, ≤ 500). With a set, a mode segment:
  - «Добавить к набору» (default) + «Сколько номеров добавить» (1…10, default 3) → body
    `{ topicIds: [], teacherNote, addCount }`: new numbers go to the **end of the main part**; nothing is removed;
    summary is kept. Room = `min(addCount, lessonPlanMaxItems − items)`; 0 → `409 setFull` before queueing, or
    plan error `setFull`.
  - «Изменить по просьбе» (comment required) → `{ topicIds: [], teacherNote, edit: true }`: the AI removes and
    adds only what is asked; items with a submission or a result are never removed; a replacement takes the
    place (`order`) of the removed number (`planEditSequence`); other additions go to the end; the summary is
    replaced by the edit summary; nothing changed → plan error `editNoChanges`; the set can never become empty.
  - «Заменить набор» — **only on open lessons** (`allowReplace = lesson.isOpen`): body `{ topicIds: [], teacherNote }`;
    replaces untouched items, keeps items with a submission or any result (`replaceLessonPlanItems`); new items
    follow the kept ones.
  - Empty set: just the comment → full selection (same body as replace).
- The personal params are stored in `LessonParticipant.planParams` and **override the lesson's `topicIds` and
  `teacherNote`** (`mergeParticipantPlanParams`); «Повторить» after an error repeats them (append stays append).
- Drafts: the same route ignores `addCount`; `edit: true` → `400 editNotForDraft`. Drafts keep their
  «Пересобрать» button (no body).
- Second request while a plan is in flight (no result, no error, `updatedAt` < 3 min ago) → `200 { ok: true,
  alreadyRunning: true }`, nothing queued.
- Rate limit of regenerate is now **40 / 60 s**, scope `api:lesson-plan-participant` (was 10 / 60 s shared with
  create). Budget slot is reserved before the state reset (refusal keeps the old set and error).

Topic resolution (lesson, append, edit, draft): first without a model — `topicsNamedDirectly` (topic title in any
case form, topic code «тема 12», 6-digit number codes), then the cheap model adds colloquial names. Nothing named →
lesson: all topics; append/edit: topics of the current set; draft: §2.10. One topic per lesson is the default.

### 2.8 Set editing and result clearing

- [CODE] `PATCH …/items`: an item is **blocked** (409 `blockedNumbers`) when it has a submission **or a result
  other than SKIPPED**. Text: «Нельзя убрать номер, который ученик уже сдавал или по которому стоит итог: {numbers}.»
  **CORRECTION to `05` §4.9 / §3.6.**
- [CODE] `lib/progress-policy.ts`: clearing a result (null or SKIPPED over SOLVED/PARTIAL/NOT_SOLVED) restores
  `statusBeforeLesson` (previous status of the first progress event of that item), and only if the current colour
  still is the one this result set. **CORRECTION to `05` §4.7** ("clears the traffic light").

### 2.9 Plan error codes

[CODE] `dict.planner.planErrors` gained `setFull`, `editNoChanges`, `editWhileChecking` (the last one is written by
the homework AI edit — homework area). Text of `homeworkParams` changed to «Дедлайн уже в прошлом — создайте новый
черновик.» **CORRECTION to `00` §1.1 `PLAN_ERROR_CODES` and `05` §0.2 / §4.4** — 12 codes.

### 2.10 Homework drafts

[CODE] `app/api/teacher/homework-plans/route.ts`, `lib/homework-plan.ts`, `lib/homework-plan-generate.ts`,
`[planId]/page.tsx`, `[planId]/issue/route.ts`:

- Create: `topicId` optional; `topicIds` (legacy) up to `MAX_HOMEWORK_TOPICS = 6`, the first is main; unknown topic
  → `404 topicNotFound`. Deadline must be in the future (`400 topicAndDeadlineRequired`, text now «Укажите дедлайн в
  будущем (дату следующего занятия).»). `Lesson.topicId` of a draft is **null until the first generation** sets the
  main topic (`pickMainTopicId`, topic of most items).
- Topics of the AI draft (`resolveHomeworkTopicIds`): named in the comment → the source lesson's topics when there
  is no comment → cheap model over the student's progress → all topics. The rule «дома проще, чем в классе» applies
  per topic.
- Multi-topic: a draft (and the issued homework) may hold numbers of several topics. Board kicker: all topic titles
  joined by «, » + deadline label; **manual add offers the whole bank**, the draft's topics first.
- Issue: only `deadlineAt` is required (`400 missingTopicOrDeadline` text «У черновика нет дедлайна.»); auto-titled
  draft → `title: null` on the assignment; the issuer is stored (`issuedById`).
- New-draft screen sources: `{ lessonId, studentId? }` (lesson he leads — co-leaders included, the 404 for
  co-leaders is fixed) or `{ studentId }`.

**CORRECTIONS to `05` §1.5–§1.7, §3.13–§3.15, `00` §1.4.6**: `HomeworkPlanListItem.topicTitle` = main topic or
null; `HomeworkPlanBoardModel.topicId: string | null`, `topicTitle` = joined titles (may be `""`),
`topicNumbers` removed (use `planner.getNumberBank()` ordered with the draft's topics first);
`CreateHomeworkPlanInput.topicId` optional.

### 2.11 Realtime

[CODE] `lib/dashboard-realtime.ts`, `lib/schedule-announce.ts`:
- new event `{ kind: "schedule-changed"; occurredAt; lessonId? }` — delivered to every role; the app refetches
  only schedule-type screens (site `SCHEDULE_PATHS`: student schedule, teacher/developer schedule and lessons list);
- `lesson-activity.teacherId` is `string | null` (open lesson without leader → developer only) and is delivered to
  the primary leader **and co-leaders**;
- create / sign-up / lead change / reschedule / delete / join decision call `announceScheduleChange` =
  `schedule-changed` + `lesson-activity` to leaders + `lesson-activity` to participants.

**CORRECTION to `00` §1.3 `DashboardRealtimeEvent`** — add the kind and make `teacherId` nullable.

---

## 3. Added

### 3.1 Types

Stored rows (`00` §1.2, mock store only):

```ts
export interface Lesson { /* … existing fields minus groupId … */
  teacherId: string | null;          // primary leader; null = no leader
  isOpen: boolean;                   // open lesson (kind LESSON only)
  capacity: number | null;           // seats; null = unlimited
  autoTitle: boolean;                // title was generated; recomputed on reschedule (lessons) / topic (drafts)
  topicId: string | null;            // drafts: main topic, null until the first generation
}
export interface LessonParticipant { /* … */ planParams: ParticipantPlanParams | null }
export interface LessonCoTeacher { lessonId: string; teacherId: string; createdAt: IsoDateTime }   // order = createdAt
export type LessonJoinRequestStatus = "PENDING" | "APPROVED" | "DECLINED";
export interface LessonJoinRequest { id: string; lessonId: string; studentId: string;
  status: LessonJoinRequestStatus; createdAt: IsoDateTime; decidedAt: IsoDateTime | null }      // unique (lessonId, studentId)
/** LessonParticipant.planParams — personal AI params set on the board (lib/lesson-plan.ts). */
export type ParticipantPlanParams = { topicIds: string[]; teacherNote: string; addCount?: number; edit?: true };
export interface LessonPlanParams { /* … */ topicIds: string[] /* [] for open lessons */ }
export interface HomeworkPlanParams { title: string /* own title only, "" when auto */; topicId: string | null;
  topicIds: string[]; deadlineAt: IsoDateTime; teacherNote: string; sourceLessonId: string | null;
  dailyMinutes: number; outputLocale?: Locale }
```

Limits (`00` §2.14 / `LIMITS`): `openLessonDefaultCapacity: 10`, `openLessonMaxCapacity: 30`,
`maxLessonLeaders: 10`, `appendPlanItems: { min: 1, max: 10, default: 3 }`, `maxParticipantPlanTopics: 20`,
`maxHomeworkTopics: 6`, `lessonOpenBeforeMinutes: 5`, `lessonOpenAfterMinutes: 20`, `planInFlightMs: 180000`.

Enums (`00` §1.1): `PLAN_ERROR_CODES` += `"setFull" | "editNoChanges" | "editWhileChecking"`;
`NOTIFICATION_TYPES` += `"lesson-cancelled"` (params `{ title, startsAt }`, target `student.deadlines`; template
`records.ts` `lessonCancelled` ru/en).

Wire types (`00` §1.4.6, `src/api/types/planner.ts`):

```ts
/** lib/open-lesson.ts — shared with the student schedule; keep this exact shape. */
export type SignupState = "enrolled" | "available" | "full" | "request" | "requested" | "declined" | "locked" | "closed";
export type LeadState = "claim" | "join" | "release" | "own" | "taken" | "none";
export type ScheduleLesson = {
  id: string; title: string; startsAt: IsoDateTime; durationMinutes: number;
  status: DerivedLessonStatus;          // deriveScheduledLessonStatus
  openForWork: boolean;                 // deriveLessonStatus === "ACTIVE"
  isOpen: boolean; teacherId: string | null;
  teacherName: string | null;           // primary leader, only when that user is a TEACHER
  teacherNames: string[];               // primary first, then co-leaders by join order
  capacity: number | null; taken: number;
  signup: SignupState | null;           // STUDENT viewer + open lesson only
  enrolled: boolean;
  lead: LeadState | null;               // TEACHER viewer + open lesson only
  canOpenBoard: boolean;                // DEVELOPER, or a TEACHER who leads it
};
export type ScheduleResponse = { serverNow: IsoDateTime; lessons: ScheduleLesson[] };

export type CreateOpenLessonInput = {
  title?: string;                       // ≤ 200; empty → auto-title
  startsAt: IsoDateTime;                // required, in the future
  durationMinutes?: number;             // 15..240, default 60
  capacity?: number;                    // 1..30 (clamped, floored), default 10
  teacherNote?: string;                 // ≤ 500 (site form does not send it)
  teacherId?: string;                   // DEVELOPER only: assign a leader at once
};
export type CreateOpenLessonResponse = { lessonId: string; title: string };

export type LessonListItem = { /* minus groupId, groupName, resultsTotal, resultsMarked */
  isOpen: boolean; hasTeacher: boolean };

/** Student chooser of planner.lessonNew (no params). */
export type LessonTargetQuery = { scope?: "favorites" | "all"; q?: string; show?: number /* 30, +30 */ };
export type LessonTargetChooser = {
  scope: "favorites" | "all";           // resolved: favorites unless empty; DEVELOPER always "all"
  counts: { favorites: number; all: number };
  total: number;                        // found with the query
  students: Array<{ id: string; name: string; favorite: boolean }>;
};
export type LessonNewFormModel = { kicker: string /* student name */; member: LessonFormMember;
  aiAvailable: boolean; composeTopics: ComposeBoardTopic[] };

export type LessonBoardSubmission = { /* existing */
  recognizedAnswer: string | null; aiComment: string | null; confidence: number | null;
  errorNote: string | null };           // staff only
export type LessonBoardItem = { /* existing */ answerLatex: string | null };   // staff only
export type LessonBoardParticipant = { /* existing, createdAt kept */
  attendance: AttendanceStatus;
  planRequestedAt: IsoDateTime;         // stale timer anchor (participant.updatedAt)
};
export type LessonJoinRequestRow = { id: string; studentId: string; studentName: string; createdAt: IsoDateTime };
export type LessonBoardModel = { /* minus group */
  isOpen: boolean; capacity: number | null;
  joinRequests: LessonJoinRequestRow[];  // PENDING, oldest first; [] unless isOpen
  leaders: Array<{ id: string; name: string }> | null;   // DEVELOPER only (primary first); null for TEACHER
};

/** Body of regenerate; absent = repeat with the stored params. */
export type ParticipantPlanRequest =
  | { teacherNote: string; addCount?: number }   // full pick / replace (no addCount) or append
  | { teacherNote: string; edit: true };          // edit by request (lessons with a set only)
export type RegenerateResponse = { ok: true; planRequestedAt: IsoDateTime; alreadyRunning?: true };

export type JoinDecision = "approve" | "decline";
export type SetLeadersResponse = { ok: true; teacherIds: string[]; teacherId: string | null };

export type HomeworkPlanNewModel = { kicker: string; members: Array<{ id: string; name: string }>;
  sourceLessonId: string | null };      // minus topics, defaultTopicId, defaultTitle, groupId
export type CreateHomeworkPlanInput = { deadlineAt: IsoDateTime; teacherNote?: string; dailyMinutes?: number;
  sourceLessonId?: string; studentIds: string[];
  title?: string; topicId?: string; topicIds?: string[] };   // last three: legacy, the app never sends them
export type HomeworkPlanListItem = { /* minus groupName */ topicTitle: string | null };
export type HomeworkPlanBoardModel = { /* minus group, topicNumbers */ topicId: string | null;
  topicTitle: string /* joined topic titles, may be "" */ };
```

### 3.2 `ApiClient` — planner deltas

Base `/api/mobile/v1`; roles T (leads) · D (any) unless said. Error codes camelCase (`90-addendum-1` A.5).

| Endpoint | Body | Response | Errors | Rate limit | Method |
|---|---|---|---|---|---|
| `GET /teacher/schedule` | — | `ScheduleResponse` (past 45 days ≤ 150 + upcoming ≤ 300, ascending; LESSON kind with `startsAt`; T: open + led; D: all) | — | — | `planner.getSchedule()` |
| `POST /teacher/open-lessons` | `CreateOpenLessonInput` | `201 CreateOpenLessonResponse` | `400 startsAtRequired` · `400 startsAtInPast` · `400 teacherNotFound` (D) · `500 openLessonCreateFailed` | 20 / 60 s | `planner.createOpenLesson(input)` |
| `POST /teacher/open-lessons/{lessonId}/lead` | — | `{ ok: true }` | T only · `404 lessonNotFound` · `409 leadClosed` · `409 leadersFull` · `500 leadFailed` | 30 / 60 s | `planner.takeLessonLead(lessonId)` |
| `DELETE /teacher/open-lessons/{lessonId}/lead` | — | `{ ok: true }` | T only · `404 lessonNotFound` (also when not a leader) · `409 releaseClosed` · `500 leadFailed` | 30 / 60 s | `planner.releaseLessonLead(lessonId)` |
| `PUT /teacher/lessons/{lessonId}/teacher` | `{ teacherIds: string[] }` (first = primary; `[]` = none; dedup) | `SetLeadersResponse` | D only · `400 invalidData` · `400 tooManyLeaders` (> 10) · `400 teacherNotFound` · `404 lessonNotFound` · `500 leadFailed` | 60 / 60 s | `planner.setLessonLeaders(lessonId, teacherIds)` |
| `POST /teacher/lessons/{lessonId}/join-requests/{requestId}` | `{ decision: JoinDecision }` | `{ ok: true }` | `400 invalidData` · `404 joinRequestNotFound` (also foreign lesson) · `409 joinRequestDecided` · `409 lessonEnded` (approve only) · `409 noSeatsLeft` (approve only) · `500 joinDecisionFailed` | 120 / 60 s | `planner.decideJoinRequest(lessonId, requestId, decision)` |
| `PATCH /teacher/lessons/{lessonId}/participants/{participantId}/attendance` | `SetAttendanceRequest` | `SetAttendanceResponse` | as `00` §2.11 | 240 / 60 s | **moved** `groups.setAttendance` → `planner.setAttendance(...)` [DECISION: groups are gone; one owner] |
| `POST …/participants/{participantId}/regenerate` | `ParticipantPlanRequest?` | `200 RegenerateResponse` | existing + `400 editNotForDraft` · `400 editInstructionRequired` · `400 editNeedsItems` · `400 topicNotFound` · `409 setFull` | **40 / 60 s** | `planner.regenerateParticipant(lessonOrPlanId, participantId, params?)` |
| `GET /teacher/lessons/new-options` | query `LessonTargetQuery` | `LessonTargetChooser` | — | — | `planner.getLessonTargets(query?)` |
| `GET /teacher/lessons/new-form?studentId=` | — | `LessonNewFormModel` | `404 studentNotFound` | — | `planner.getLessonNewForm({ studentId })` |
| `GET /teacher/homework-plans/new-form?lessonId=[&studentId=]` \| `?studentId=` | — | `HomeworkPlanNewModel` | `404 lessonNotFound` · `404 studentNotFound` | — | `planner.getHomeworkPlanNewForm(src)` |

Unchanged paths, changed semantics: `POST /teacher/lessons` (no `groupId`; auto-title), `PATCH /teacher/lessons/{id}`
(recomputes auto-title), `POST …/finish` (§2.2), `DELETE /teacher/lessons/{id}` (any leader; open lesson before
start → `lesson-cancelled` to every participant), `PATCH …/items` (§2.8), `POST /teacher/homework-plans` (§2.10),
`POST …/issue` (§2.10), `GET /teacher/lessons/{id}/live` (signature also includes pending join request ids).

```ts
export interface TeacherPlannerApi {
  // …existing members, with these signature changes:
  getLessonTargets(query?: LessonTargetQuery): Promise<LessonTargetChooser>;
  getLessonNewForm(target: { studentId: string }): Promise<LessonNewFormModel>;
  regenerateParticipant(lessonOrPlanId: string, participantId: string, params?: ParticipantPlanRequest): Promise<Res<RegenerateResponse>>;
  getHomeworkPlanNewForm(src: { lessonId: string; studentId?: string } | { studentId: string }): Promise<HomeworkPlanNewModel>;
  // new members:
  getSchedule(opts?: Abortable): Promise<ScheduleResponse>;
  createOpenLesson(input: CreateOpenLessonInput): Promise<CreateOpenLessonResponse>;
  takeLessonLead(lessonId: string): Promise<void>;
  releaseLessonLead(lessonId: string): Promise<void>;
  setLessonLeaders(lessonId: string, teacherIds: string[]): Promise<Res<SetLeadersResponse>>;   // DEVELOPER
  decideJoinRequest(lessonId: string, requestId: string, decision: JoinDecision): Promise<void>;
  setAttendance(lessonId: string, participantId: string, attendance: AttendanceStatus): Promise<Res<SetAttendanceResponse>>; // moved from groups
}
```

`TeacherPlannerApi` grows from 22 to 28 members (+6 new, +1 moved); update `00` §2.13 and the member map in
`src/api/client.ts`. Messages of the new codes come from `dict.apiPlanner.openLessons` / `.joinRequest` /
`.lessonItems` and `dict.planner.planErrors` (after the i18n re-sync).

### 3.3 Mock rules

All on the mock clock (`ctx.now()`), with the role → rate limit → ownership → validation order of the existing
member. `lessonLedBy(user)` = `lesson.teacherId === user.id || coTeachers has user.id`; DEVELOPER passes.

1. **Statuses.** Use the re-ported `deriveLessonStatus` / `deriveScheduledLessonStatus` exactly as §2.2 assigns
   them. The finalize job runs after `lessonClosesAt` and skips a lesson while a live check is `PENDING|CHECKING`.
2. **Schedule.** `getSchedule` builds `ScheduleLesson` per §3.1 from LESSON rows with `startsAt`:
   T — `isOpen || lessonLedBy`; D — all. `lead` via `resolveLeadState`, `signup` via `resolveSignupState`
   (port `lib/open-lesson.ts` 1:1 into `src/domain/open-lesson.ts`). `teacherName` only when the primary leader is
   a TEACHER.
3. **Create open lesson.** Validate `startsAt` (missing/invalid → `startsAtRequired`; `≤ now` → `startsAtInPast`);
   `normalizePlanParams` for title/duration/note; `normalizeCapacity ?? 10`; title or auto-title (§2.5);
   `teacherId` = TEACHER caller, or for DEVELOPER `input.teacherId` (must be a TEACHER, else `teacherNotFound`)
   or null; `planParams = { title, durationMinutes, topicIds: [], teacherNote, outputLocale }`; no participants;
   audit `lesson.open_create`; `announceScheduleChange`.
4. **Lead.** Take: closed when `resolveLeadState` (scheduled status) is `taken|none`; no primary → caller
   becomes `teacherId`; else add a `LessonCoTeacher` (≥ 10 leaders → `leadersFull`). Release: caller must be a
   leader (else 404); only while scheduled PLANNED (else `releaseClosed`); primary leaves → the earliest co-leader
   becomes primary. Audit `lesson.lead_take` / `lesson.lead_release`.
5. **Set leaders (D).** Dedup + trim; > 10 → `tooManyLeaders`; every id a TEACHER else `teacherNotFound`; first →
   `teacherId`, rest → co-leaders in list order; no time limits. Audit `lesson.lead_assign` /
   `lesson.lead_clear` only when the list changed.
6. **Join requests.** Created by the student member (student area) only while scheduled ACTIVE. Decide: the
   lesson must be open and led by the caller (D any) else `joinRequestNotFound`; non-PENDING →
   `joinRequestDecided`; approve requires `deriveLessonStatus === ACTIVE` (`lessonEnded`) and a free seat
   (`noSeatsLeft`), then creates a participant with `planGeneratedAt = now`, `attendance UNKNOWN`, no items;
   decline sets DECLINED at any time. Both set `decidedAt`. Board `joinRequests` = PENDING, oldest first.
7. **Delete lesson.** Any leader or D. Cascade participants/items/submissions/co-leaders/requests. Audit
   `lesson.delete` (kind LESSON). If `isOpen && startsAt && scheduled PLANNED` → one `lesson-cancelled`
   notification per participant.
8. **Regenerate with params** (lesson only; draft ignores `addCount`, `edit` → `editNotForDraft`):
   `edit` requires a non-empty note (`editInstructionRequired`) and ≥ 1 item (`editNeedsItems`); `addCount` with
   `items ≥ lessonPlanMaxItems` → `setFull`; in-flight rule (§2.7) → `alreadyRunning`; budget reserve; then
   store `planParams`, reset `planGeneratedAt`/`planError`, touch `updatedAt` (= `planRequestedAt`), queue the job.
9. **Mock generator — topics.** Port `topicsNamedDirectly` + `extractNamedTopicCodes` + `topicsNamedInInstruction`
   (`lib/homework-topics.ts`) and `extractNamedNumbers`. Effective params = `mergeParticipantPlanParams(lesson,
   participant)`. Named topics/codes restrict candidates; none named → lesson: the topic of the first candidate
   (gaps first, book order) — **one topic per lesson** [DECISION: deterministic stand-in for the model]; append/edit:
   topics of the current set. No cheap-model step in the mock.
10. **Mock generator — modes.** *Full* (no `addCount`/`edit`): as today, but kept items = those with a submission
    **or any result** (`replaceLessonPlanItems`). *Append*: next `appendRoom(items, addCount, max)` candidates not
    in the set → end of main, `planSummary` unchanged; room 0 → `setFull`. *Edit* [DECISION, deterministic]:
    remove = 6-digit codes named in the note that are in the set and not locked (no submission, result null);
    add = named codes that are candidates; for every removed number when the note contains «замени|replace» and
    no addition was named — one candidate of the same topic and level with `replacesItemId`; when the note
    contains «добав|add» with a number `k` (default 2) and a named topic — `k` candidates of that topic. Order by
    `planEditSequence`. Summary: «Убрано: {n}. Добавлено: {m}.» in the request locale (MODEL_TEXTS). Nothing
    changed → `editNoChanges`. Never leave the set empty.
11. **Levels** (keep brief): port `numberLevel` and `parseLevelRequest` / `applyLevelRequest`
    (`lib/number-level.ts`) and apply them in full and append selection of lessons and drafts — only a plain
    «N уровень» filters; anything `unclear` filters nothing. Drafts additionally apply `applyHomeworkClassLevels`
    (home ≤ class level per topic). Edit mode applies neither.
12. **Drafts.** No topic in the body → `topicId: null`, auto-title «ДЗ»; topics resolved in the job: named →
    source lesson items' topics (no note) → the first topic (display order) where the student has candidates →
    all topics. After a successful set: if `topicId` is null set it to `pickMainTopicId(item topics)` and refresh
    an auto-title to «ДЗ · {topic}». Issue requires only `deadlineAt`; auto-titled → assignment `title: null`;
    `issuedById = caller`.
13. **Auto-titles** per §2.5, device time zone. `scheduleLesson` recomputes when `autoTitle`.
14. **Realtime** per §2.11: `schedule-changed` to all signed-in mock users; `lesson-activity` to the primary
    and co-leaders (null leader → developer only).
15. **Attendance** (moved member): unchanged rules (`05` §3.9); the board shows it from status ≠ PLANNED.
16. **Privacy**: `answerLatex`, `recognizedAnswer`, `aiComment`, `errorNote`, `confidence`, injection fields go
    to staff only — never into a student member response.

### 3.4 Fixtures (bump `FIXTURES_REVISION`)

Convert the group lessons of `src/mock/fixtures/lessons.ts` (`GROUP.g8a`, `GROUP.g10b`) into open lessons (same
participants, `isOpen: true`, `capacity: 10`, no `groupId`); drafts of `drafts.ts` lose `groupId`. Add (days on
the mock clock; teacher persona = `USER.anna`, second teacher `USER.igor`):

| Id | What | Covers |
|---|---|---|
| `les_open_soon` | open, anna, in 2 days 18:00, 60 min, capacity 10, 2 participants ready with **empty sets**, `autoTitle: true` («Математика, <weekday> 18:00») | «Подобрать ИИ», `noParticipants` (variant with 0 — `les_open_empty`), lead `release` |
| `les_open_free` | open, `teacherId: null`, tomorrow, created by dev | lead `claim`, «Без ведущего» (D list) |
| `les_open_igor` | open, igor leads, in 3 days | lead `join` («Вести тоже») |
| `les_open_full` | open, igor, capacity 2, 2 participants | `full` |
| `les_open_live` | open, anna primary + igor co-leader, started 10 min ago, 3 participants with submissions in every check state, **one PENDING and one DECLINED join request** | join requests, co-leader realtime, «Класс сейчас», attendance chips |
| `les_open_overtime` | open, anna, ended by schedule 8 min ago (inside +20) | `openForWork`, finish allowed, no finalize yet |
| `les_orphan` | individual, `teacherId: null` | developer-only visibility |
| participant on `les_live` | `planParams { teacherNote: "логарифмы", addCount: 3 }`, `planError "plan-error:setFull"` | append retry |
| participant on `les_dasha_soon` | `planParams { teacherNote: "убери 000000", edit: true }`, `planError "plan-error:editNoChanges"` | edit error |
| draft `drf_multi` | items from two topics, `autoTitle`, `topicId` = main | multi-topic kicker, «ДЗ · Тема» |
| draft `drf_no_topic` | `topicId: null`, one pending participant | title «ДЗ» → «ДЗ · Тема» after the job |

Existing individual lessons keep their titles (`autoTitle: false`). Extend `src/mock/fixtures/coverage.ts` with
rows for every `SignupState` seen by a student persona and every `LeadState` seen by anna.

### 3.5 Screens and navigation

**Dock.** TEACHER phone dock: обзор · ученики · **расписание** · занятия · ещё (topics and calls behind «ещё»).
`groups.list` / `groups.detail` are unregistered for every role. Label `dict.nav.teacher.schedule`
(«расписание»), web path `/teacher/schedule`, icon Lucide `calendar-days`.

**New screen `planner.schedule`** (`/teacher/schedule`, tab root, TEACHER) — site layout of
`app/(dashboard)/teacher/schedule/page.tsx` on the mobile design:
- header action «+» → sheet «Новое занятие»: title (placeholder auto-title), date-time (device zone), duration
  stepper 15…240 step 5, seats stepper 1…30 (default 10) → `createOpenLesson`; success closes the sheet and shows
  the toast `schedule.form.created`. Strings `dict.schedule.form.*`.
- month grid (`lib/schedule-view.ts`: `buildMonthWeeks`, Monday first, no days of other months; day with lessons
  filled, own lessons marked, today outlined) + panel of the selected day; below — «Ближайшие занятия · {n}»
  (status ≠ FINISHED) grouped by day (`groupByDay`, «Сегодня / Завтра / date»).
- row: time + duration on the left, title, ONE caption (leaders `schedule.card.teacher(s)` or
  `noTeacher`; seats `seats` only for open lessons), on the right one glyph: chip «Вы ведёте» / «Идёт сейчас» only
  where it matters. Row press: `canOpenBoard` → `planner.lessonBoard`; otherwise an action sheet with
  `lead === "claim"` «Вести занятие» / `"join"` «Вести тоже»; own lesson with `lead === "release"` — «Отказаться»
  in the board's «⋯» and in a long-press sheet. Errors inline under the row (`schedule.card.actionFailed`).
- refetch on `schedule-changed` and on focus. Empty: `schedule.empty.staff`.

**`planner.lessons`** keeps the segmented root «Уроки | Домашние задания»; row caption = date only; the
«Без ведущего» chip for D.

**`planner.lessonNew`** (no params) — student picker: segmented «★ Избранные | Все» (T only), search button,
30 rows + «Показать ещё»; row press → the same screen with `{ studentId }` (AI / manual switch).

**`planner.lessonBoard`** — per §2.6 on the mobile layout: header «⋯» = PDF, answers PDF, leaders (D), delete;
the main button «Выдать ДЗ» after FINISHED, «Завершить» while ACTIVE; join requests as a card above the students;
participant rows collapsed while ACTIVE; AI pick = bottom sheet with the mode segment (§2.7); review panel = sheet
from the item's «Решение»; attendance = chip in the participant header. The «Класс сейчас» strip becomes the
participant list of the phone board (one row per student: name, state strip, signal on the right).

**`planner.draftNew` / `planner.draftBoard`** — form without topic/title; board kicker with all topics; manual add
sheet over the whole bank (draft topics first).

**DEVELOPER** [DECISION]: no planner screens in v1 (`90-addendum-2` N2/N3 unchanged); the new methods accept the
role so the screens can be registered later (site: `/developer/lessons`, `/developer/schedule`, leaders block).
Open question for the owner.

Navigation targets: `{ screen: "planner.schedule" }`; notification `lesson-cancelled` → `student.deadlines`
(student area). After `createOpenLesson` stay on the schedule (site does not open the board).

---

## 4. Checklist of mobile files to change

Generated / ported:
- [ ] `npm run sync:i18n -- <site repo>` → `src/lib/i18n/**` (`schedule.ts` new; `planner.ts`, `api-planner.ts`,
  `records.ts`, `nav` changed).
- [ ] `src/domain/lesson-status.ts` — re-port (windows, scheduled status, `lessonOpensAt/ClosesAt`, `pickOpenLesson`).
- [ ] `src/domain/lesson-live.ts` — `computeIdleLevel(lessonEndsAt)`; new `src/domain/lesson-class-overview.ts`,
  `src/domain/lesson-live-panel.ts` (ports).
- [ ] `src/domain/open-lesson.ts`, `src/domain/lesson-leaders.ts` (`lessonLeaderIds`, `MAX_LESSON_LEADERS`),
  `src/domain/auto-title.ts`, `src/domain/schedule-view.ts`, `src/domain/number-level.ts`,
  `src/domain/homework-topics.ts` — new ports.
- [ ] `src/domain/lesson-plan.ts` — add `normalizeParticipantPlanParams`, `mergeParticipantPlanParams`,
  `appendRoom`, `normalizeAppendCount`, `planEditSequence`, `extractNamedNumbers`, append/edit constants.
- [ ] `src/domain/homework-plan.ts` — `normalizeHomeworkParams` with `topicIds` / nullable `topicId`.
- [ ] `src/domain/progress-policy.ts` — `statusBeforeLesson`.
- [ ] `src/domain/plan-error.ts`, `src/api/types/primitives.ts` — 12 plan error codes; `NOTIFICATION_TYPES` +
  `lesson-cancelled`; `src/domain/notification-text.ts` case.
- [ ] `src/domain/attendance.ts` — `nextAttendance` if missing.

Contract:
- [ ] `src/api/types/entities.ts` — `Lesson` (isOpen, capacity, autoTitle, nullable teacherId/topicId, no
  groupId), `LessonParticipant.planParams`, `LessonCoTeacher`, `LessonJoinRequest`, plan params.
- [ ] `src/api/types/planner.ts` — §3.1; `src/api/types/limits.ts` — new limits; `src/api/types/shared.ts` —
  realtime event.
- [ ] `src/api/client.ts` — §3.2 signatures, member map, move `setAttendance`.
- [ ] `src/api/errors.ts` / error-code list — new codes of §3.2.

Mock:
- [ ] `src/mock/store/schema.ts` — tables `lessonCoTeachers`, `lessonJoinRequests`; new columns.
- [ ] `src/mock/rules/guards.ts` (or `queries.ts`) — `lessonLedBy`; replace every `teacherId === user.id` check.
- [ ] `src/mock/rules/lesson-finalize.ts` — close after `lessonClosesAt`, skip running checks.
- [ ] `src/mock/rules/realtime.ts` — `schedule-changed`, co-leader delivery; `src/mock/rules/notifications.ts` —
  `lesson-cancelled`; `src/mock/rules/audit.ts` — new actions.
- [ ] `src/mock/rules/homework-issue.ts` — title null for auto drafts, `issuedById`, no topic requirement.
- [ ] `src/mock/members/planner.ts` — §3.3 rules 1–16, new methods, generator modes, no groups.
- [ ] `src/mock/members/groups-calls-stats.ts` — remove `setAttendance` (and groups, per the groups sync).
- [ ] `src/mock/fixtures/{lessons,drafts,ids,coverage,index}.ts` — §3.4, bump `FIXTURES_REVISION`.
- [ ] `src/mock/controls` — force-outcome control accepts `setFull` / `editNoChanges`.

Navigation and screens:
- [ ] `src/navigation/registry.ts`, `routes.ts`, `tabs.ts`, `targets.ts` — `planner.schedule`, dock change,
  unregister groups; route file `src/app/(teacher)/teacher/(tabs)/schedule/…`.
- [ ] `src/screens/planner/PlannerScheduleScreen.tsx` + `schedule/` (calendar, day panel, row, create sheet).
- [ ] `PlannerLessonsScreen.tsx`, `lessons/lesson-row.tsx`, `lessons-list-logic.ts` — no group, `hasTeacher` chip.
- [ ] `PlannerLessonNewScreen.tsx`, `lessons/target-chooser.tsx`, `new-lesson-logic.ts`, `ai-lesson-form.tsx`,
  `use-create-lesson.ts` — student chooser with scopes/search, no topics field, auto-title placeholder.
- [ ] `PlannerLessonBoardScreen.tsx`, `lessons/{participant-row,participant-detail,board-item-card,submission-info,
  board-notices,board-logic,use-lesson-board}.tsx|ts` — §2.6: join requests, attendance chip, collapsed
  participants, class overview, AI pick sheet (new `lessons/ai-pick-sheet.tsx`), review sheet, leaders (D), no
  print, stale from `planRequestedAt`.
- [ ] `PlannerDraftNewScreen.tsx`, `drafts/draft-form.tsx` — no topic/title; `PlannerDraftBoardScreen.tsx`,
  `drafts/draft-add-sheet.tsx`, `drafts-logic.ts` — whole bank, multi-topic kicker, nullable topic.
- [ ] `src/screens/planner/shared/invalidate.ts` — invalidate `getSchedule` after every lesson mutation; drop
  group keys.
- [ ] `src/screens/teacher/*` student card «Занятия» — no group caption (04 S6).
- [ ] `src/i18n/mobile/planner.ts` — mobile-only strings for the schedule (sheet titles, a11y labels), ru + en.
- [ ] Tests: `tests/{lesson-status,open-lesson,auto-title,schedule-view,lesson-plan,planner-member}.test.ts`.
