# 91 — Sync with the site: the STUDENT role (site changes 2026-11-24 … 2026-12-08)

Addendum to `00`–`09` and `90-addendum-1` … `90-addendum-6`. It maps what changed on the site for the
STUDENT role after the mobile spec was extracted and tells the implementers what to remove, change and add.
It does **not** edit the existing files; a line starting with **CORRECTION to `<file>` §x** replaces a
statement of that file. Layout stays ruled by `docs/design/glass-over-paper.md`; this file rules behaviour,
data, texts, limits and error codes.

Markers: **[CODE]** — read from the site code (paths relative to the site repo root
`/Users/deshchetinin/Desktop/shbz-edu`); **[DECISION]** — a choice made here (or by the owner, said so);
**[MOBILE]** — exists only in the app / mock layer.

**Baseline.** The app's `src/lib/i18n/dictionaries/student.ts` is byte-identical to the site at commit
`7ffa643` (2026-11-23). Everything below is the delta `7ffa643..dbab757` (2026-12-08) for: `/student`,
`/student/theory`, `/student/numbers/[number]`, `/student/homeworks[/id[/pdf]]`, `/student/lesson`,
`/student/deadlines`, `app/api/student/**`, and the libs they use. No change found in: streak
(`lib/student-streak*.ts`), theory library, number detail and note saving, exam info, homework attention
sort, verdict → status mapping, check queue state machine.

Owner decisions already taken (apply throughout): mock data stays; dates are **shown** in the device time
zone like the site, rules stay Moscow; the student dock section is **«Расписание»**.

---

## 1. Removed

| # | What is gone on the site | Evidence [CODE] | Mobile consequence |
|---|---|---|---|
| R1 | Groups. A live / upcoming lesson has no group name; `{group}` left `dict.student.lesson.upcoming`; `dict.apiCommon.groupNotFound` deleted | commit `1f31f9b`; `lib/platform-data.ts` `getStudentLiveLesson` (no group select); `lib/i18n/dictionaries/student.ts` `lesson.upcoming` | drop `groupName` from `ActiveLessonDto` and `UpcomingLessonDto`; drop `group:` from every `format(t.upcoming, …)` call |
| R2 | `dict.student.calendar.*` (`prev`, `next`, `popoverKicker`, `emptyDay`, `legendDeadline`, `legendIncomplete`, `legendToday`) | `lib/i18n/dictionaries/student.ts` | replaced by `dict.schedule.calendar.*` (§2.11). After `npm run sync:i18n` the app does not compile until the uses are moved |
| R3 | `dict.student.lessonView.submitAria` | same file | use `takePhotoAria` / `pickFromGalleryAria` (§2.3) |
| R4 | The site's day popover of the deadline calendar ("не возвращай: на телефоне оно перекрывало сетку") | `components/deadlines-calendar.tsx` header comment | none: the app's day unfolding is a design-doc matter (§3.7) |
| R5 | "PNG or JPG only" for solution photos | `app/api/student/homework-submissions/route.ts`, `…/lesson-submissions/route.ts` (`allowedPhotoExtensions` deleted) | §2.4 |
| R6 | "The lesson opens at `startsAt`" and "closes at `startsAt + duration`" | `lib/lesson-status.ts` | §2.1 |
| R7 | "Reload the page" in the empty-set text | `dict.student.lessonView.noItems` now promises auto-refresh | §2.2 item 6 |
| R8 | Number search in the headers of the student homework pages | `app/(dashboard)/student/homeworks/**/page.tsx` | none: the app already searches from the app bar |

**CORRECTION to `00-unified-contract.md` §1.4.3:** `groupName: string | null` is removed from
`ActiveLessonDto` and `UpcomingLessonDto`.
**CORRECTION to `03-student-homework-lesson.md` L1:** the waiting text has no group suffix (template in §2.2).

---

## 2. Changed

### 2.1 Lesson status: two derivations and an open window **[CODE]** `lib/lesson-status.ts` (re-port 1:1)

```ts
export const LESSON_OPEN_BEFORE_MS = 5 * 60_000;    // the lesson opens 5 min before startsAt
export const LESSON_OPEN_AFTER_MS = 20 * 60_000;    // and stays open 20 min after startsAt + duration
deriveLessonStatus(lesson, now)          // "open for work": ACTIVE in [startsAt − 5 min, end + 20 min)
deriveScheduledLessonStatus(lesson, now) // strictly by schedule: ACTIVE in [startsAt, end)
lessonOpensAt(startsAt): Date            // startsAt − 5 min
lessonClosesAt({ startsAt, durationMinutes, finishedAt }): Date | null   // finishedAt ?? end + 20 min; null without startsAt
pickOpenLesson(lessons, now)             // among window-ACTIVE: scheduled-ACTIVE first, then overtime (scheduled FINISHED), then the early one
```

Both: `finishedAt <= now` → `FINISHED` (teacher ended early, no window); no `startsAt` → stored status.

Which one where (the site's rule "new before/after rule — pick one deliberately"):

| Window status `deriveLessonStatus` | Scheduled status `deriveScheduledLessonStatus` |
|---|---|
| «Урок» tab: which lesson is live, `canSubmit`, `POST …/join` and `…/submissions` (`409 lessonNotActive` outside the window), `LessonStateResponse.status`, end-of-lesson finalisation, approving a join request | open-lesson sign-up / cancel / request (§3), "until start" rules, schedule `ScheduleLessonDto.status`, the "Сегодня/Идёт сейчас/Прошло" badges, `lesson-cancelled` notification |

**CORRECTION to `03` §4.6 and `00` §1.1** (`DerivedLessonStatus` comment): "computed by
`deriveLessonStatus`" now means the window rule above; `ScheduleLessonDto.status` (§3.1) is the scheduled
one. **CORRECTION to `00` §2.3** (channel table, rows "Live lesson item checks" and "Lesson start / early
finish"): the local timers fire at `lessonOpensAt(startsAt)` and at `closesAt` (+1 s grace, like the site's
`LESSON_START_REFRESH_GRACE_MS`), not at `startsAt` / `endsAt`. **CORRECTION to `03` §5.3** likewise.

**CORRECTION to `03` §4.8 (finalisation)** [CODE] `lib/lesson-finalize.ts`: results are closed only after
`closesAt`; first `failStaleLessonSubmissions(lessonId)`; the stored `FINISHED` marker is set only when no
item is still waiting for a check (`item.result === null && submissions > 0`); concurrent calls for one
lesson share one run (`finalizeRuns`). The mock's `ctx.lessons.finalizeDue` follows automatically once the
domain port is updated, plus the "waiting for check" guard.

### 2.2 `GET /student/lesson` — selection, DTO, waiting states **[CODE]** `getStudentLiveLesson`, `app/(dashboard)/student/lesson/page.tsx`

1. Candidates as before (participant, `kind LESSON`, `startsAt >= now − 24 h`, first 20 by `startsAt`).
   `active = pickOpenLesson(candidates, now)`; `upcoming = first candidate with deriveLessonStatus === "PLANNED"`
   (i.e. not yet inside its 5-minute entry window).
2. **CORRECTION to `00` §1.4.3:**
   ```ts
   export type ActiveLessonDto = {
     lessonId: string; title: string; startsAt: IsoDateTime; durationMinutes: number;
     endsAt: IsoDateTime;        // startsAt + durationMinutes (scheduled end, unchanged meaning)
     closesAt: IsoDateTime;      // NEW: lessonClosesAt(lesson) — end + 20 min, or finishedAt
     joinedAt: IsoDateTime | null; items: LessonItemDto[];
   };
   export type UpcomingLessonDto = { lessonId: string; title: string; startsAt: IsoDateTime; durationMinutes: number };
   export type GetLessonResponse = {
     serverNow: IsoDateTime; limits: { maxPhotosPerSubmission: 3 }; lessonCheckAvailable: boolean;
     active: ActiveLessonDto | null; upcoming: UpcomingLessonDto | null;
     pendingJoinRequest: { lessonId: string; title: string } | null;   // NEW, see item 4
   };
   ```
3. Phase line inside a live lesson (client, device clock, re-evaluated every 15 s — site `setInterval(tick, 15_000)`):
   `now < startsAt` → `format(dict.student.lessonView.opensEarly, { time: HH:mm of startsAt })`
   («Урок начнётся в {time}. Начинать можно уже сейчас.»); `now >= endsAt` →
   `format(dict.student.lessonView.overtime, { time: HH:mm of closesAt })` («Время урока вышло. Доделать и
   сдать решения можно до {time}.»); otherwise nothing. Not a hint (shown with hints off).
4. **Pending join request** [CODE] `getStudentPendingJoinRequest` (`lib/lesson-join-requests.ts`): the newest
   `PENDING` request of the student whose lesson has `finishedAt === null`; the page uses it only when
   `active === null` and `deriveLessonStatus(lesson) === "ACTIVE"`. The tab then shows
   `dict.student.lesson.joinPendingTitle` («Ждём ответа учителя») and
   `format(dict.student.lesson.joinPending, { title })`, plus `dict.student.lesson.autoRefresh`. The mock
   fills `pendingJoinRequest` under the same two conditions, else `null`.
5. Waiting text: `format(dict.student.lesson.upcoming, { title, date, minutes: 5 })` — «Ближайшее занятие
   «{title}» — {date}. Классная работа появится здесь за {minutes} мин до начала.» (`minutes =
   LESSON_OPEN_BEFORE_MS / 60_000`). The countdown of `lesson-waiting.tsx` counts to the START of the
   lesson (CORRECTION, 97-sync-student-shell §2.5 item 6; it counted to `lessonOpensAt`).
6. Empty set: while `active.items.length === 0`, refetch `getLiveLesson` every **15 s** (site
   `setInterval(router.refresh, 15_000)`, kept because SSE drops on phones); stop when items appear.
   Same 15 s refetch while `pendingJoinRequest !== null` [DECISION — the site relies on the
   `lesson-activity` event sent to the student by `announceScheduleChange` on approval; polling is the
   fallback the contract §2.3 demands].
7. Switch to the empty state at `closesAt + 1 s` (site: `setTimeout(router.refresh, closesAt − now + 1000)`).

### 2.3 Lesson submission UI **[CODE]** `components/student-lesson-view.tsx`, `lib/lesson-live.ts`

- Site now stages photos per item before sending (camera shots or files, previews, remove, then one
  «Сдать № {number}» button) — the app's `LessonSubmitSheet` already does exactly this; keep it.
- Limits: `LESSON_SUBMISSION_MAX_PHOTOS = 3` (unchanged) and **new** `LESSON_SUBMISSION_MAX_TOTAL_BYTES =
  15 * 1024 * 1024` checked **before** sending, for lesson submissions and for a homework photo batch:
  over 3 → `format(dict.student.lessonView.tooManyPhotos, { n: 3 })`; total over 15 MiB →
  `format(dict.student.lessonView.photosTooLarge, { size: ceil(MB), max: 15 })`. A transport failure (no
  response) → `dict.student.lessonView.networkError`, not the generic `submitFailed`.
- Button / aria texts: `submit` «Сдать № {number}», `resubmit`, `takePhoto` «Сфотографировать»,
  `takePhotoAria`, `pickFromGallery` «Выбрать файл», `pickFromGalleryAria`, `stagedCount` «{n} из {max} фото —
  проверьте и сдайте», `stagedPhotoAlt`, `removePhotoAria`, `upTo` (mentions PDF — see §2.4, do not show it).
- `dict.student.lessonView.camera.*` (in-page `getUserMedia` dialog, `components/camera-capture-dialog.tsx`)
  is a web workaround. **[MOBILE]** the app keeps the system camera of `expo-image-picker`; these keys are
  not used.
- Submission results go through `toStudentFacingResult` with the injection rule (§2.5).

### 2.4 Solution file formats **[CODE]** `lib/solution-photo-format.ts`, `lib/solution-photo-convert.ts`, `lib/solution-photo-prepare.ts`

Server acceptance (homework batch and lesson submission, `assertAcceptableSolutionFile` →
`normalizeSolutionUpload` → `assertStorableSolutionPhoto`):

- stored and checked: **PNG / JPEG only** (`.png .jpg .jpeg`; `.jfif` renamed);
- converted by the server to JPEG: `SERVER_CONVERTIBLE_EXTENSIONS = .heic .heif .webp .gif .avif .tif .tiff`;
- anything else → **400** `dict.apiStudent.upload.unsupportedSolutionFile` («Файл «{name}» не подходит.
  Прикрепите фото (JPG, PNG, HEIC, WEBP) или PDF.»);
- unreadable convertible file → **400** `…upload.convertFailed` (`{name}`);
- declared frame over `MAX_DECODED_PIXELS = 60_000_000` → **400** `…upload.photoTooManyPixels` (`{name}`).
- PDF is split into one JPEG per page **in the browser** (pdf.js); the server never accepts a PDF here.
- Browser re-encode: long side `CAMERA_CAPTURE_MAX_SIDE = 2560`, JPEG quality `CAMERA_CAPTURE_JPEG_QUALITY =
  0.88`; PNG/JPEG under `SOLUTION_PASS_THROUGH_MAX_BYTES = 3 MiB` pass unchanged.

Envelope codes (rule R4 of `A1` A.5 — upload leaves are grouped into the `upload*` classes):
`unsupportedSolutionFile` → `400 uploadUnsupportedType` (`params.name`), `convertFailed` and
`photoTooManyPixels` → `400 uploadRejected` (`params.name`, message = the leaf text).

**[DECISION]** The app keeps sending JPEG only (it re-encodes every picked image on the device, `services/photos`),
so `PhotoUpload` stays PNG/JPEG and the mock keeps rejecting other types — now with the new message.
**CORRECTION to `services/photos/photo-rules.ts` constants (`09` §5.2 / `A5` A.6 item 9):**
`PHOTO_MAX_SIDE` 2400 → **2560**, `PHOTO_JPEG_QUALITY` 0.8 → **0.88** (site parity). **PDF is not offered**
on the device in v1 (no rasteriser in Expo Go) — the site strings that mention PDF (`photos.upTo`,
`photos.dropHint`, `lessonView.upTo`, `solutionFiles.*`) are not shown; mobile captions stay in `m.*`.
`dict.student.solutionFiles.fileRejected` / `fileUnreadable` may be used for a picked file the device could
not decode (`{names}` joined with ", ").

### 2.5 What the student sees of a check **[CODE]** `lib/solution-check-student-view.ts` (re-port)

`toStudentFacingResult(result & { injectionSuspected?: boolean }, locale)`: if `injectionSuspected` and
verdict ≠ `UNCERTAIN` → `{ number, verdict, recognizedAnswer: null, comment: null }` (verdict kept, free
text dropped); `UNCERTAIN` → neutral `dict.student.uncertainComment`, no answer (unchanged). Applies to
homework results (`GET …/checks/latest`, homework page) **and** to lesson submissions (`GET
/student/lesson`, `…/state`, poll). The mock must pass `injectionSuspected` into the projection;
`injectionSuspected` itself is never sent. Covered fixture: `les_live` injection row of `A6` §6.3 and a new
homework row (§3.6).

### 2.6 Multi-topic homework and labels **[CODE]** `lib/auto-title.ts`, `lib/homework-label.ts`, `lib/homework-topics.ts`, `getStudentHomeworks`, `getStudentHomeworkDeadlines`

- A homework may hold numbers of several topics. `HomeworkAssignment.topicId` = **main** topic (topic of
  most numbers, `pickMainTopicId`); `topicTitle` on the wire = `assignmentTopicsTitle(main, numberTopics)` —
  all topics, main first, then by first appearance of a number, joined with ", ".
- `orderInTopic` = 1-based order of the student's homeworks **within the main topic** by `createdAt` asc
  (`homeworkOrderByTopic`, ties by id).
- Labels (`dict.common.homeworkN` «ДЗ {n}», **new** `dict.common.homeworkNTopic` «ДЗ {n} · {topic}»).
  CORRECTION (102 · 1.10), owner 02.01.2027 [MOBILE]: the first homework of a topic has no number, «ДЗ · Логарифмы», then «ДЗ 2 · Логарифмы»:

```ts
homeworkLabel({ title, orderInTopic, mainTopicTitle }, dict.common)          // own title, else «ДЗ N · <main>», else «ДЗ N»
homeworkLabelWithTopics({ title, orderInTopic, mainTopicTitle, topicTitle }, dict.common)
  // own title → «<title> · <topics>»; else «ДЗ N · <all topics>» (N still counted by the main topic)
homeworkLabelTopics({ title, mainTopicTitle, topicTitle }) // topics line only if it adds something, else null
```

  Where: **list rows** (homework list, home "upcoming", calendar day, "Ближайший дедлайн") →
  `homeworkLabelWithTopics`; **homework detail** title → `homeworkLabel`, caption →
  `homeworkLabelTopics(...) ?? dict.student.homeworks.kicker`. The topic is no longer appended separately
  («label · topicTitle» is gone from the list, `student-homework-submissions.tsx`).
- **CORRECTION to `00` §1.4.2:** `HomeworkDeadlineSummary` gains `mainTopicTitle: string`; the comment
  "label = title ?? format(homeworkN)" is replaced by the helpers above. **CORRECTION to `00` §1.4.3:**
  `GetHomeworkResponse.assignment.numbers[]` gains `topicId: string; topicTitle: string` (the number's own
  topic; the site keys the note by it). Numbers stay sorted by number.
- Port `lib/auto-title.ts` (`homeworkLabel`, `homeworkLabelWithTopics`, `homeworkLabelTopics`,
  `homeworkOrderByTopic`) and `assignmentTopics` / `assignmentTopicsTitle` of `lib/homework-topics.ts` into
  `src/domain`; re-port `src/domain/homework-label.ts` (now delegates) and `student-deadline-groups.ts`
  (`mapStudentHomeworksToDeadlineItems` uses `homeworkAssignmentLabelWithTopics`).
- Lesson titles the student sees are stored strings; new site lessons are auto-titled «Математика, суббота
  18:00» (`lessonAutoTitle`, `Lesson.autoTitle`) — the student just shows `title`.

### 2.7 Starting a homework check during a teacher's AI edit **[CODE]** `app/api/student/homework-checks/route.ts`, `lib/homework-edit.ts`

New error **409 `editInProgress`** (`dict.apiStudent.homeworkChecks.editInProgress` «Учитель прямо сейчас
меняет это ДЗ. Обновите страницу через минуту и запустите проверку снова.»). Order of checks in
`POST …/checks`: `503 queueFull` → hourly limit `429` → `503 checkDisabled` → (own assignment)
`aiEdit.status === "pending"` and `now − requestedAt < HOMEWORK_EDIT_IN_FLIGHT_MS (3 min)` → `409
editInProgress` → stale-check cleanup → `404 homeworkNotFound` / `400 attachPhotosFirst` / `400 noNumbers` /
`409 alreadyRunning` / … (rest unchanged). The student UI shows the message; no other UI on the student side.
**CORRECTION to `00` §2.6** row `POST …/checks`: add `409 editInProgress`.

### 2.8 Photo batches **[CODE]** `app/api/student/homework-submissions/route.ts` (DELETE), `lib/homework-photos.ts`

- Deleting an attached photo also deletes it from the snapshots of the assignment's **finished**
  (`DONE`/`FAILED`) checks (`homeworkCheckPhoto.deleteMany`); a running check keeps it.
- Retention by count (`completedChecksKept`) prunes only checks **without** photos (`withoutPhotoHolders`); a
  check with photos lives until `photoRetentionDays`. Mock job rule.

### 2.9 Notifications **[CODE]** `lib/notification-text.ts`, `lib/homework-issue.ts`, `lib/homework-plan-generate.ts`, `app/api/teacher/lessons/[lessonId]/route.ts`

**CORRECTION to `00` §1.1 / §1.3:**

```ts
export type NotificationType = … | "lesson-cancelled";       // added
export type NotificationParamsByType = {
  "homework-assigned":
    | { variant: "assigned"; topic: string | null; topicCount: number; numbers: string; count: number; deadlineAt: IsoDateTime }
    | { variant: "deadline"; topic: string | null; topicCount?: number; numbers: string; count: number; deadlineAt: IsoDateTime }
    | { variant: "edited"; topic: string | null; topicCount: number; added: number; removed: number; deadlineAt: IsoDateTime | null };
  "lesson-cancelled": { title: string; startsAt: IsoDateTime };
  … // others unchanged
};
```

Rendering (re-port `renderNotificationText(type, params, locale, timeZone)`): `assigned` with `topicCount > 1`
→ `titleAssignedMany` «Учитель выдал ДЗ по темам: {topic}»; `edited` → `titleEdited` / `titleEditedMany`
(by `topicCount > 1`), body `bodyEdited` «Добавлено номеров: {added} · убрано: {removed} · дедлайн
{deadline}» or `bodyEditedNoDeadline`; `lesson-cancelled` → `lessonCancelled.title` «Занятие «{title}»
отменено», `body` «Оно было назначено на {date}. Запись снята — выберите другое занятие в расписании.».
Dates (`{deadline}`, `{date}`) are formatted in the **reader's** zone (device zone, §2.12).

Targets (**CORRECTION to `00` §1.3 `NavTarget`** — add `| { screen: "student.deadlines" }`; **CORRECTION to
`src/navigation/targets.ts` `studentTarget`**): `"/student/homeworks"` → `student.homeworks` (assigned);
`"/student/homeworks/{id}"` → `student.homework` (edited; `404 homeworkNotFound` → `student.homeworks`, as
for `homework-checked`); `"/student/deadlines"` → `student.deadlines` (lesson-cancelled).
Created when: `edited` — a teacher's AI edit of an issued homework was applied (`variant: "edited"`);
`lesson-cancelled` — an **open** lesson is deleted while `deriveScheduledLessonStatus === "PLANNED"`, one per
participant (`teacher`-side trigger; the mock planner member creates it).

### 2.10 Realtime **[CODE]** `lib/dashboard-realtime.ts`, `lib/schedule-announce.ts`, `components/dashboard-realtime-listener.tsx`

**CORRECTION to `00` §1.3 `DashboardRealtimeEvent`:** `lesson-activity.teacherId: string | null`; new
`{ kind: "schedule-changed"; occurredAt: IsoDateTime; lessonId?: string }`, delivered to **every** role.
`announceScheduleChange({ lessonId, teacherId, studentIds })` (sign-up, cancel, request, withdraw, approve /
decline, lesson created / moved / deleted, lead taken / released) publishes `schedule-changed`, a
`lesson-activity` to the leader, and a `lesson-activity` with `studentId` to each listed student.
Student reactions: `schedule-changed` → invalidate `studentStudy.getSchedule` and `studentWork.getLiveLesson`;
own `lesson-activity` → refetch `getLiveLesson` (unchanged). Teacher AI edit of a homework publishes
`student-deadlines-changed` (already handled: invalidate both homework queries).

### 2.11 «Расписание» naming **[CODE]** `lib/i18n/dictionaries/ru.ts`, `student.ts`, `schedule.ts`

`dict.nav.student.deadlines` = «расписание» / "schedule"; `dict.student.deadlines.kicker` «Расписание»,
`title` «Занятия и дедлайны». Route and `ScreenId` stay `/student/deadlines` / `student.deadlines`.
**CORRECTION to `00` §3.1** (student tab 4) and `glass-over-paper.md` §5 table: «дедлайны» → «расписание»;
`m.shell.tabs.deadlines` → «Расписание» / "Schedule". Icon stays `calendar-days`.
**CORRECTION to `02` S4** — the screen is the schedule of §3.7, not a deadline-only calendar. Removed
`dict.student.calendar.*` maps to `dict.schedule.calendar.*`: `emptyDay` → `dayEmpty` («В этот день занятий
и дедлайнов нет.»), `legendIncomplete` → `legendIncomplete`, `legendDeadline` → `legendDeadline`, `today` →
`today`; new `tomorrow`, `prevMonth`, `nextMonth`, `gridAria`, `dayAriaLessons`, `dayAriaDeadlines`,
`lessonsTitle`, `deadlinesTitle`, `jumpNearest`, `legendLesson`, `legendMineStudent`.

### 2.12 Dates in the device zone **[DECISION — owner]** (site `lib/time-zone.ts`)

Shown dates/times on student screens use the device zone (site: the `shbz-tz` cookie with the browser
zone): homework deadline lines, check "Проверено: …", lesson "сдано в …", phase lines, the waiting text,
schedule rows / next-up / calendar, gallery batch dates, notification texts, the PDF title. "Today /
tomorrow / N days" for **display** and the calendar day grouping use the device zone (`zonedDayKey`,
`dayOffset`). **Rules stay Moscow**: streak and progress timeline days, `HomeworkDeadlinesResponse.today`,
deadline mirror. **CORRECTION to `02` S4 / app `deadline-model.ts`:** `groupByMskDay` → group by device-zone
day. The shared zone helpers are a cross-area change; the student area only consumes them.

---

## 3. Added

### 3.1 Types (append to `00` §1.4.2 / §1.4.3)

```ts
/** lib/open-lesson.ts — what a student can do with an open lesson. */
export type SignupState = "enrolled" | "available" | "full" | "request" | "requested" | "declined" | "locked" | "closed";
export type JoinRequestStatus = "PENDING" | "APPROVED" | "DECLINED";       // Prisma LessonJoinRequestStatus
/** lib/schedule-view.ts */
export type LessonPhase = "upcoming" | "entry" | "live" | "overtime";

/** Student projection of the site's ScheduleLesson (lib/open-lesson.ts). `lead` and `canOpenBoard` are staff-only. */
export type ScheduleLessonDto = {
  id: string; title: string;
  startsAt: IsoDateTime; durationMinutes: number;
  status: DerivedLessonStatus;          // deriveScheduledLessonStatus (strict schedule)
  openForWork: boolean;                 // deriveLessonStatus === "ACTIVE" (window) at response time
  isOpen: boolean;                      // false = a teacher's lesson the student is a participant of
  hasTeacher: boolean;                  // [MOBILE] = Lesson.teacherId !== null (site reads teacherId for «Ведущий пока не назначен»)
  teacherNames: string[];               // primary first, then co-teachers by join time; only users with role TEACHER
  capacity: number | null;              // null = no limit
  taken: number;                        // participant count
  signup: SignupState | null;           // null when !isOpen
  enrolled: boolean;                    // the caller is a LessonParticipant
};
export type StudentScheduleResponse = { serverNow: IsoDateTime; lessons: ScheduleLessonDto[] };   // startsAt asc

export type HomeworkPhotoBatchDto = { checkId: string; sentAt: IsoDateTime /* check.createdAt */;
  status: SolutionCheckStatus; photos: PhotoRef[] };
/** buildHomeworkPhotoGallery, student variant: only batches already sent for a check. */
export type StudentHomeworkGalleryDto = { checked: HomeworkPhotoBatchDto[]; total: number /* photos in `checked` */ };
// GetHomeworkResponse.assignment gains:  photoGallery: StudentHomeworkGalleryDto
```

Entities needed by the student rules [CODE] `prisma/schema.prisma` (the teacher/planner sync addenda own
the staff side; field names must be these): `Lesson.isOpen: boolean`, `Lesson.capacity: number | null`,
`Lesson.autoTitle: boolean`, `Lesson.teacherId: string | null`, `Lesson.groupId` removed;
`LessonCoTeacher { lessonId; teacherId; createdAt }`; `LessonJoinRequest { id; lessonId; studentId;
status: JoinRequestStatus; createdAt; decidedAt: IsoDateTime | null }` unique `(lessonId, studentId)`;
`HomeworkAssignment.issuedById: string | null`, `HomeworkAssignment.aiEdit: { status: "pending" | "done" |
"failed"; requestedAt: IsoDateTime; finishedAt?: IsoDateTime; … } | null`.

### 3.2 Endpoints and methods (append to `00` §2.5 / §2.6; role S)

| Method + path | Request | 2xx | Errors | Limit | Method | Screens |
|---|---|---|---|---|---|---|
| `GET /student/schedule` | — | `StudentScheduleResponse` (missing schema → `lessons: []`) | — | — | `studentStudy.getSchedule` | `student.deadlines` |
| `POST /student/lessons/{lessonId}/signup` | — | `204` (already a participant → `204`) | `404 lessonNotFound` · `409 lessonFull` · `409 signupClosed` · `500 saveFailed` | 30 / 60 s, bucket `api:lesson-signup` (shared with DELETE) | `studentStudy.signUpForLesson` | `student.deadlines` |
| `DELETE /student/lessons/{lessonId}/signup` | — | `204` | `404 lessonNotFound` · `409 cancelClosed` · `500 deleteFailed` | same bucket | `studentStudy.cancelLessonSignup` | `student.deadlines` |
| `POST /student/lessons/{lessonId}/join-request` | — | `204` (already participant or already PENDING → `204`) | `404 lessonNotFound` · `409 lessonFull` · `409 joinDeclined` · `409 joinClosed` · `500 saveFailed` | 30 / 60 s, `api:lesson-join-request` | `studentStudy.requestToJoinLesson` | `student.deadlines` |
| `DELETE /student/lessons/{lessonId}/join-request` | — | `204` | `409 withdrawNotFound` (also for a missing / non-open lesson) · `500 deleteFailed` | same bucket | `studentStudy.withdrawJoinRequest` | `student.deadlines` |
| `GET /student/homeworks/{assignmentId}/pdf?format=pdf\|html` | — | `application/pdf` (or `text/html` for `format=html`); tasks only, never answers | `404 homeworkNotFound` (foreign, missing, or no numbers) · `503 pdfRendererUnavailable` (`format=pdf` only) | 20 / 60 s, `homework-pdf` | `studentWork.downloadHomeworkPdf` → `DownloadedFile` | `student.homework` → `shared.fileViewer` |

Messages [CODE] `lib/i18n/dictionaries/api-student.ts`: `lessonFull` ← `lessonSignup.full` / `lessonJoinRequest.full`
(«Свободных мест не осталось.»); `signupClosed` ← `lessonSignup.closed`; `cancelClosed` ← `lessonSignup.cancelClosed`;
`joinClosed` ← `lessonJoinRequest.closed`; `joinDeclined` ← `lessonJoinRequest.declined`; `withdrawNotFound` ←
`lessonJoinRequest.withdrawNotFound`; `saveFailed` / `deleteFailed` take the leaf texts `failed` /
`cancelFailed` / `withdrawFailed` of the same block (`A1` A.5 R2/R4: qualified names for the ambiguous leaves
`full`, `closed`, `declined`). `pdfRendererUnavailable` uses `dict.apiPlanner.lessons.pdfRendererFallback`
as on the handout (`A2` A.2.6); `format=html` is the print version.

```ts
// StudentStudyApi gains
getSchedule(opts?: Abortable): Promise<StudentScheduleResponse>;
signUpForLesson(lessonId: string): Promise<void>;
cancelLessonSignup(lessonId: string): Promise<void>;
requestToJoinLesson(lessonId: string): Promise<void>;
withdrawJoinRequest(lessonId: string): Promise<void>;
// StudentHomeworkLessonApi gains
downloadHomeworkPdf(assignmentId: string, opts?: { format?: "pdf" | "html" }): Promise<DownloadedFile>;
```

This addendum adds **6** methods (`studentStudy` 4 → 9, `studentWork` 10 → 11); the completeness test of
`00` §2.13 counts them. After any of the four schedule mutations — success **or** `409` — invalidate
`getSchedule` and `getLiveLesson` (site: `router.refresh()` "и при отказе тоже: места могли закончиться").
Mutations are never retried; one pending action per screen (site `pending` guard).

### 3.3 Business rules the mock must imitate [CODE] `lib/open-lesson.ts`, `lib/open-lessons-data.ts`, `lib/lesson-join-requests.ts`

- **Visibility** (`findScheduleRows`, student): `kind LESSON` and (`isOpen` **or** the student is a
  participant); window `startsAt ∈ [now − 45 d, …)`; past ≤ 150 rows (newest), upcoming ≤ 300; rows without
  `startsAt` skipped. `teacherNames` only for users with role `TEACHER` (a developer leader is not named).
- **`resolveSignupState({ status /* scheduled */, capacity, taken, enrolled, joinRequest })`:** enrolled →
  `enrolled` before start, else `locked`; not enrolled: PLANNED → `full` (no seats) / `available`; FINISHED →
  `closed`; ACTIVE → `requested` (PENDING) / `declined` (DECLINED) / `full` / `request`. `seatsLeft(null, _) =
  null` (unlimited).
- **Sign-up** (`signUpForOpenLesson`, under the lesson row lock; the mock runs it synchronously): not open /
  not `LESSON` / no `startsAt` → `404`; already participant → success; state ≠ `available` → `409 lessonFull`
  or `signupClosed`; else insert `LessonParticipant { attendance: "UNKNOWN", planGeneratedAt: now, items: [] }`
  ("ready" — the board must not show "ИИ подбирает").
- **Cancel** (`cancelOpenLessonSignup`): not open / not a participant → `404`; scheduled status ≠ PLANNED →
  `409 cancelClosed`; else delete the participant **with its items** (cascade).
- **Request** (`requestToJoinOpenLesson`): not open / no `startsAt` → `404`; participant → success; an
  `APPROVED` request without participation counts as none (the teacher removed the student — may ask again);
  state `requested` → success; state ≠ `request` → `409 lessonFull | joinDeclined | joinClosed`; else upsert
  the request to `PENDING`, `createdAt = now`, `decidedAt = null`.
- **Withdraw:** delete the caller's `PENDING` request; nothing deleted (or lesson missing / not open) →
  `409 withdrawNotFound`.
- **Approve** (teacher side, `decideJoinRequest`, for completeness of the student flow): allowed while
  `deriveLessonStatus === "ACTIVE"` (window) and seats remain; creates the participant "ready".
- Every successful mutation: `announceScheduleChange` (§2.10). `lesson-cancelled` notification: §2.9.
- **Homework PDF:** own assignment only; numbers sorted by number; Russian-only document, title
  `homeworkLabelWithTopics(…, ru) + " · до " + deadline` (device zone); never includes answers. Mock: new
  `MOCK_DOCUMENT_SAMPLES` kinds `homeworkTasks` (`pdfShort`, `application/pdf`) and `homeworkPrint`
  (`printHtml`, `text/html`); file name `dz-YYYY-MM-DD.pdf` with the Moscow day of `createdAt` (same
  deliberate deviation as `handoutFileName`); `503` when the existing "renderer down" control is on.
- **Gallery:** `buildHomeworkPhotoGallery(attached, checkPhotos)` ported 1:1; the student DTO carries only
  `checked` (attached photos stay in `assignment.photos`). Photos of a batch are readable by the owner
  student through `GET /files/{fileId}` (already allowed: own check photos).

### 3.4 Pure helpers to port into `src/domain` (with their site tests)

`lib/lesson-status.ts` (re-port), `lib/open-lesson.ts` (`seatsLeft`, `resolveSignupState`,
`isOwnScheduleLesson`, `OPEN_LESSON_MAX_CAPACITY`), `lib/schedule-view.ts` (`buildMonthWeeks`, `dayKeyOf`,
`nearestDayKey`, `dayOffset`, `groupByDay`, `lessonPhase`, `pickNextLesson`, `countdownParts`,
`pickNextDeadline`), `lib/auto-title.ts` (homework helpers), `lib/homework-topics.ts` (`assignmentTopics`,
`assignmentTopicsTitle`), `lib/homework-photos.ts`, `lib/solution-check-student-view.ts` (re-port),
`lib/notification-text.ts` (re-port), `lib/student-deadline-groups.ts` (re-port), `lib/lesson-live.ts`
(`LESSON_SUBMISSION_MAX_TOTAL_BYTES`). Tests: `tests/schedule-view.test.ts`, `open-lesson.test.ts`,
`auto-title.test.ts`, `homework-photos.test.ts`, lesson-status cases of the site.

### 3.5 Dictionaries

Run `npm run sync:i18n -- /Users/deshchetinin/Desktop/shbz-edu` (adds `schedule.ts`, the new keys of
`student.ts`, `api-student.ts`, `records.ts`, `ru.ts`/`en.ts`). Then fix the compile breaks of R2/R3.
Student keys used by this addendum: `dict.schedule.{sections,empty,card,calendar,nextUp}`,
`dict.student.lesson.{joinPendingTitle,joinPending,upcoming}`, `dict.student.lessonView.{opensEarly,overtime,
tooManyPhotos,photosTooLarge,networkError,submit,takePhoto,pickFromGallery,stagedCount}`,
`dict.student.photos.gallery.{earlierTitle,earlierHint,checked,failed,running,showAll,showLess}`,
`dict.student.homework.downloadTasks` «Скачать задания», `dict.common.homeworkNTopic`,
`dict.notifications.{homeworkAssigned.*,lessonCancelled}`, `dict.apiStudent.{upload,homeworkChecks.editInProgress,
lessonSignup,lessonJoinRequest}`. `dict.schedule.board/form/card.lead*` are staff-only.

### 3.6 Fixtures (`09` §2 owns rows — `A6` D1; bump `FIXTURES_REVISION` 4 → 5)

All anchored at `T0` (`A6` D3). Topics/numbers from the existing set.

| Id | Rows | State it covers |
|---|---|---|
| `les_open_avail` | `isOpen`, `autoTitle`, title «Математика, суббота 18:00»-style, teacher anna, capacity 10, 3 participants (not ilya), `b.at(2, 18)` | `available`; seats line «Занято 3 из 10» |
| `les_open_full` | open, capacity 2, 2 participants, `b.at(3, 18)` | `full` |
| `les_open_few` | open, capacity 6, 4 participants, co-teacher igor, `b.at(3, 16)` | few seats «Осталось мест: 2»; «Ведут: …» |
| `les_open_mine` | open, ilya participant (ready, no items), `b.at(1, 18)` | `enrolled` (cancel); next-up `upcoming` with countdown |
| `les_open_noteacher` | open, `teacherId: null`, capacity `null`, `b.at(4, 17)` | «Ведущий пока не назначен», «Записано: N» |
| `les_open_live` | open, capacity 8, 3 participants, `startsAt = rel(−15 min)`, 60 min; join requests: maria `PENDING`, kirill `DECLINED` | ilya `request`; maria `requested` + «Урок» tab pending state; kirill `declined` |
| `les_open_past` | open, `b.at(−3, 18)`, ilya participant with results | `locked` in the calendar; past day mark |
| `les_open_closed` | open, `b.at(−2, 18)`, ilya not a participant | `closed` (calendar only) |
| `les_overtime_dasha` | dasha participant, items, `startsAt = rel(−40 min)`, 30 min | overtime phase: line «…можно до {time}», submit still allowed for 10 min |
| `les_dasha_soon` (changed) | `startsAt = rel(+10 min)` (was +3) | waiting → entry at +5 min → live at +10 min |
| `hw_ilya_multi` | ilya, main topic quadratic (3 numbers) + 2 numbers of derivative, `title: null` | «ДЗ N · Квадратные…, Производная…»; topics caption on detail |
| `hw_ilya_injection` | DONE check, one CORRECT result with `injectionSuspected: true`, comment + answer set | student sees verdict only |
| `hw_ilya_done` (verify) | its DONE check keeps ≥ 2 `homeworkCheckPhotos` | gallery «Уже отправлены на проверку · N» |
| `hw_ilya_editing` | `aiEdit: { status: "pending", requestedAt: T0 − 1 min }`, 1 attached photo | `409 editInProgress` |
| notifications (ilya) | `homework-assigned` `variant: "edited"` → `hw_ilya_multi`; `lesson-cancelled` for a deleted open lesson; `homework-assigned` with `topicCount: 2` | three new bell rows |

Controls (`A6` §9 `MockControls`): `rearmSoonLesson()` now sets `startsAt = now + 10 min`; new
`rearmLessonOvertime()` (sets `les_overtime_dasha.startsAt = now − 40 min`) and `rearmHomeworkEdit()` (sets
`hw_ilya_editing.aiEdit.requestedAt = now`). Coverage rows (`09` §2.13 + `A6` §10): one per state above;
kind `fixture`, except `editInProgress` / overtime / entry (`control`) and sign-up → cancel → request →
withdraw (`script` on `les_open_avail`, `les_open_live`).

### 3.7 Screens and navigation

**`student.deadlines` «Расписание»** [CODE] `app/(dashboard)/student/deadlines/page.tsx`. Queries:
`getHomeworkDeadlines` + `getSchedule`. Content and rules (layout to be fitted into the design doc —
**[DECISION] needs the owner's sign-off on `glass-over-paper.md` §7 "A calendar is the screen"**, which
today forbids anything but the month):

1. **Next up** (`ScheduleNextUp`): over `lessons.filter(enrolled)` → `pickNextLesson(own, now)`; over deadline
   items → `pickNextDeadline(items, now)` (not DONE; nearest ahead, else the latest overdue). Both null →
   nothing. Lesson card: kicker by phase (`kickerUpcoming` / `kickerEntry` / `kickerLive` / `kickerOvertime`),
   `title`, when (`whenToday` / `whenTomorrow` / `whenDate` with «HH:mm–HH:mm», device zone), note
   (`noteUpcoming {minutes: 5}` / `noteEntry {time: start}` / `noteLive {time: end}` / `noteOvertime {time:
   end + 20 min}`), teachers line; phase `upcoming` → countdown (`inDays` / `inHours` / `inMinutes`,
   `countdownParts`, minutes rounded up); otherwise «Перейти к уроку» → `student.lesson` tab. No lesson →
   `noLessonTitle` / `noLessonHint`. Deadline card: kicker `deadlineKicker` / `deadlineOverdueKicker`, label
   (§2.6), `deadlineDue {date}`, left (`deadlineToday` / `deadlineTomorrow` / `deadlineLeftForms`, not when
   overdue), `deadlineProgress {solved,total}`; press → `student.homework`. None → `noDeadlineTitle` / `Hint`.
   Clock ticks every **20 s** (`TICK_MS`), first frame from `serverNow` (corrected clock).
2. **Month** (`DeadlinesCalendar`): all `lessons` + deadline items, device-zone days, Monday first, no
   neighbour-month days (`buildMonthWeeks`). Initial month/day = today. Lesson mark: solid when
   `isOwnScheduleLesson` (enrolled), ring otherwise; deadline marks as today. Selected day lists
   `lessonsTitle` (rows of item 3) and `deadlinesTitle` (homework rows); empty → `dayEmpty` plus a
   `jumpNearest {date}` action to `nearestDayKey(all event days, today)`.
3. **Lesson row** (`ScheduleLessonList`), grouped by day (`groupByDay`; heading «Сегодня» / «Завтра» / weekday
   date): time + `duration {n}`; title; meta = teachers (`teacher` / `teachers` / `noTeacher` when
   `!hasTeacher`) and, for open lessons, `seats` / `seatsUnlimited` — replaced by `seatsLeft {n}` when
   `!enrolled && 0 < left ≤ 3`. One label at most (design §1): `statusActive` / `statusFinished` by
   `status`; then `enrolledBadge` (open) / `assignedBadge` (not open) when enrolled, else `requestBadge` /
   `requestedBadge` / `declinedBadge` / `fullBadge` by `signup`. Action (in the row's sheet, design §7):
   `available` → `signUp`; `enrolled` → `cancel`; `request` → `requestJoin`; `requested` →
   `withdrawRequest`; `enrolled && status === "ACTIVE"` → `goToLesson`. Busy texts `signingUp`,
   `cancelling`, `requestingJoin`, `withdrawingRequest`; error = `ApiError.message`, network → `card.networkError`.
4. **Lists**: «Мои занятия · N» = `status !== "FINISHED" && enrolled` (empty → `empty.studentMine`);
   «Открытые занятия · N» = `status !== "FINISHED" && !enrolled && (status === "PLANNED" || signup ∈
   {request, requested, declined})` (empty → `empty.studentOpen`).
   **[DECISION] proposal:** header `aside` = `Segmented` «Календарь | Занятия»; «Календарь» = next up (one
   compact card row) above the month; «Занятия» = the two lists. A day sheet / tablet panel shows item 2's
   day content.

**`student.lesson`**: §2.2 (phase line, pending join request state, 15 s refetch while empty or pending,
timers at `opensAt` / `closesAt`). **`student.homework`**: «Скачать задания» action in the header
(`downloadTasks`, icon `download`) → `downloadHomeworkPdf` → `shared.fileViewer`; gallery of
`photoGallery.checked` under the photo block, only when non-empty: `earlierTitle {n}`, `earlierHint`,
batches captioned `checked` / `failed` / `running {date}`, first 12 photos then `showAll {n}` / `showLess`
(`COLLAPSED_LIMIT = 12`); tap → photo viewer over the gallery photos. **`student.homeworks`, `student.home`**:
labels of §2.6 only. No new `ScreenId`.

---

## 4. Checklist — mobile files that must change

| File | Change |
|---|---|
| `src/lib/i18n/**` | `npm run sync:i18n` (§3.5) |
| `src/domain/lesson-status.ts` | re-port (§2.1) |
| `src/domain/solution-check-student-view.ts` | re-port: injection rule (§2.5) |
| `src/domain/homework-label.ts`, `student-deadline-groups.ts`, `notification-text.ts` | re-port (§2.6, §2.9) |
| `src/domain/` new: `open-lesson.ts`, `schedule-view.ts`, `auto-title.ts`, `homework-topics.ts`, `homework-photos.ts`; `lesson-live.ts` (+ total bytes) | port (§3.4) + tests in `tests/` |
| `src/api/types/student-study.ts` | `mainTopicTitle`; `ScheduleLessonDto`, `StudentScheduleResponse`, `SignupState`, `JoinRequestStatus` |
| `src/api/types/student-homework-lesson.ts` | drop `groupName`; `closesAt`; `pendingJoinRequest`; numbers `topicId`/`topicTitle`; `photoGallery`; gallery types |
| `src/api/types/primitives.ts`, `shared.ts`, `entities.ts` | `NotificationType` + `lesson-cancelled`; params union; `NavTarget` + `student.deadlines`; realtime `schedule-changed`, nullable `teacherId`; entity fields of §3.1 (coordinate with the staff sync addenda) |
| `src/api/client.ts` (+ completeness test) | 6 methods (§3.2) |
| `src/mock/members/student-study.ts` | `getSchedule`, sign-up / cancel / request / withdraw (§3.3) |
| `src/mock/members/student-homework-lesson.ts` | `pickOpenLesson`, `closesAt`, `pendingJoinRequest`, no `groupName`; `editInProgress`; injection in projections; gallery; delete-photo snapshot cleanup; `downloadHomeworkPdf`; new upload messages |
| `src/mock/rules/lesson-finalize.ts`, `rules/jobs.ts` | window close, waiting-for-check guard, stale submissions (§2.1); retention keeps photo holders (§2.8) |
| `src/mock/rules/realtime.ts`, `rules/notifications.ts` | `schedule-changed` to all; `announceScheduleChange`; new notification params / type |
| `src/mock/assets.ts`, `context.ts` | document kinds `homeworkTasks`, `homeworkPrint` |
| `src/mock/fixtures/{lessons,homeworks,notifications,coverage,index}.ts`, `src/mock/controls.ts` | §3.6, `FIXTURES_REVISION = 5` |
| `src/navigation/targets.ts` | `/student/deadlines` → `student.deadlines` |
| `src/i18n/mobile/shell.ts` | `tabs.deadlines` «Расписание» / "Schedule" |
| `src/services/photos/photo-rules.ts` | 2560 px, quality 0.88 (§2.4) |
| `src/screens/student/StudentDeadlinesScreen.tsx`, `study/{deadlines-calendar,day-sheet,day-homeworks,calendar-day-cell,deadline-model}.tsx/ts` + new next-up / lesson-row / lesson-sheet components | §3.7; replace `dict.student.calendar.*`; device-zone grouping |
| `src/screens/student/StudentLessonScreen.tsx`, `work/{lesson-waiting,lesson-live,use-live-lesson,lesson-submit-sheet,logic}.tsx/ts` | §2.2, §2.3 (no `groupName`, opens-at countdown, phase line, pending state, 15 s refetch, size precheck, network text) |
| `src/screens/student/StudentHomeworkScreen.tsx`, `work/{homework-detail,homework-photos-block,homework-card,use-homework-check,check-result-row}.tsx/ts` | labels, PDF action, gallery, `editInProgress`, size precheck |
| `src/screens/student/StudentHomeworksScreen.tsx`, `StudentHomeScreen.tsx` | `homeworkLabelWithTopics` |
| `docs/spec/00-unified-contract.md` (next regeneration), `docs/design/glass-over-paper.md` §5/§7 | apply the CORRECTIONs; owner sign-off for §3.7 layout |
