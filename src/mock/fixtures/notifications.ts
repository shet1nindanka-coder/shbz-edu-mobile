/**
 * Notifications — docs/spec/09-data-i18n-math.md §2.11: every type, the unread badge, the 20 cap, legacy rows;
 * 93-sync-shell §3.7: homework rows link to their card, the lesson notices carry `autoTitle` / `subject`, and the
 * new types `lesson-scheduled` / `lesson-join-decided`; the sync of 23.12.2026 (96 WP-5): `whiteboard-pdf` and the
 * cancelled lesson that was assigned; the evening of 23.12.2026 (97-sync-student-shell §3.5): `homework-submitted` of the
 * staff; 24.12.2026 (99 §9): «проверено учителем» and «Только сбои сайта». New rows are appended (the ids of the older ones stay).
 */
import { homeworkOrderByTopic } from "@/domain/auto-title";
import { assignmentTopicsTitle } from "@/domain/homework-topics";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "@/domain/moscow-time";
import { compareHomeworkNumbers } from "@/domain/numbers";

import {
  HOMEWORK_REVIEWED_TYPE,
  HOMEWORK_SUBMITTED_TYPE,
  describeReview,
  describeSubmission,
  homeworkNoticeHref,
  homeworkNoticeId,
  reviewedNoticeId,
} from "../rules/homework-notice";
import { boardPdfTimes } from "./boards";
import type { FixtureBuilder } from "./builder";
import { USER } from "./ids";

const HOMEWORKS = "/student/homeworks";
const DEADLINES = "/student/deadlines";

export function addNotifications(b: FixtureBuilder): void {
  // ── Илья: 11 rows, 5 unread.
  b.notification({ userId: USER.ilya, type: "homework-assigned", createdAt: b.at(-20, 12, 1), read: true, href: `${HOMEWORKS}/hw_ilya_done`, params: { variant: "assigned", topic: "Линейные уравнения", numbers: "112, 113", count: 2, deadlineAt: b.at(-14, 20) } });
  b.notification({ userId: USER.ilya, type: "homework-checked", createdAt: b.at(-19, 18, 1), read: true, href: `${HOMEWORKS}/hw_ilya_done`, params: { correct: 2, incorrect: 0, uncertain: 0, applied: 1 } });
  b.notification({ userId: USER.ilya, type: "homework-checked", createdAt: b.at(-2, 18, 1), read: true, href: `${HOMEWORKS}/hw_ilya_overdue`, params: { correct: 0, incorrect: 1, uncertain: 0, applied: 0 } });
  // Legacy row without params: the title is translated by the legacy map, the body stays Russian.
  b.notification({ userId: USER.ilya, type: "homework-checked", createdAt: b.at(-2, 19, 1), read: true, href: `${HOMEWORKS}/hw_ilya_later`, params: null, title: "Результат автопроверки готов", body: "Автопроверка: часть номеров нужно перерешать." });
  // Broadcast: free text of the developer, shown as stored in any language; no target.
  b.notification({ userId: USER.ilya, type: "broadcast", createdAt: b.at(-1, 10), read: true, href: null, params: null, title: "Каникулы: занятий 4 ноября не будет", body: "Домашние задания сдаём как обычно." });
  b.notification({ userId: USER.ilya, type: "homework-checked", createdAt: b.rel(-3 * HOUR_MS + 9000), href: `${HOMEWORKS}/hw_ilya_uncertain`, params: { correct: 3, incorrect: 0, uncertain: 1, applied: 2 } });
  {
    // "today, 09:15" when the seed happens later in the day; otherwise an hour before the seed. A row of the old
    // site: its link is still the list (93-sync-shell §2.2).
    const morning = b.at(0, 9, 15);
    const hourAgo = b.rel(-61 * MINUTE_MS);
    b.notification({ userId: USER.ilya, type: "homework-assigned", createdAt: morning < hourAgo ? morning : hourAgo, href: HOMEWORKS, params: { variant: "deadline", topic: "Линейные уравнения", numbers: "120", count: 1, deadlineAt: b.at(1, 20) } });
  }
  b.notification({ userId: USER.ilya, type: "homework-assigned", createdAt: b.rel(-10 * MINUTE_MS), href: `${HOMEWORKS}/hw_ilya_later`, params: { variant: "assigned", topic: "Логарифмические уравнения", numbers: "010203, 010204, 010209", count: 3, deadlineAt: b.at(10, 20) } });
  // Several topics in one homework (`topicCount: 2`) → «по темам: …».
  b.notification({ userId: USER.ilya, type: "homework-assigned", createdAt: b.at(-1, 13, 1), read: true, href: `${HOMEWORKS}/hw_ilya_multi`, params: { variant: "assigned", topic: "Квадратные функции, Производная и исследование функций", topicCount: 2, numbers: "220, 223, 226, 308, 310", count: 5, deadlineAt: b.at(5, 20) } });
  // The teacher changed an issued homework with AI («что добавлено и что убрано», with the codes since 93).
  b.notification({
    userId: USER.ilya,
    type: "homework-assigned",
    createdAt: b.rel(-20 * MINUTE_MS),
    href: `${HOMEWORKS}/hw_ilya_multi`,
    params: { variant: "edited", topic: "Квадратные функции, Производная и исследование функций", topicCount: 2, added: 2, removed: 1, addedNumbers: "308, 310", removedNumbers: "211", deadlineAt: b.at(5, 20) },
  });
  // An open lesson Илья had signed up for was deleted before it started. The stored title is the Russian
  // school-zone snapshot; `autoTitle` makes the reader's language and zone rebuild it («Maths, …»).
  b.notification({ userId: USER.ilya, type: "lesson-cancelled", createdAt: b.rel(-40 * MINUTE_MS), href: DEADLINES, params: { title: b.lessonAutoTitle(b.at(2, 18)), startsAt: b.at(2, 18), autoTitle: true, subject: "MATH" } });

  // ── Мария: 22 rows, all read → proves the cap of 20, `unreadCount` 0.
  for (let index = 0; index < 22; index += 1) {
    const day = -(30 - index);
    if (index % 2 === 0) {
      b.notification({ userId: USER.maria, type: "homework-assigned", createdAt: b.at(day, 12, index), read: true, href: `${HOMEWORKS}/${index % 4 === 0 ? "hw_maria_done1" : "hw_maria_done3"}`, params: { variant: "assigned", topic: index % 4 === 0 ? "Линейные уравнения" : "Квадратные функции", numbers: index % 4 === 0 ? "112, 113, 118" : "204, 207", count: index % 4 === 0 ? 3 : 2, deadlineAt: b.at(day + 7, 20) } });
    } else {
      b.notification({ userId: USER.maria, type: "homework-checked", createdAt: b.at(day, 19, index), read: true, href: `${HOMEWORKS}/hw_maria_done${1 + (index % 3)}`, params: { correct: 2 + (index % 2), incorrect: 0, uncertain: 0, applied: 1 + (index % 2) } });
    }
  }

  // ── The other students: their assigned homeworks.
  b.notification({ userId: USER.artem, type: "homework-assigned", createdAt: b.at(-3, 12, 5), read: true, href: `${HOMEWORKS}/hw_artem_issued`, params: { variant: "assigned", topic: "Квадратные функции", numbers: "220, 226", count: 2, deadlineAt: b.at(3, 20) } });
  b.notification({ userId: USER.artem, type: "homework-assigned", createdAt: b.at(-1, 12), href: `${HOMEWORKS}/hw_artem_running`, params: { variant: "assigned", topic: "Логарифмические уравнения", numbers: "010208, 010209, 010210, 010211", count: 4, deadlineAt: b.at(3, 20) } });
  b.notification({ userId: USER.polina, type: "homework-assigned", createdAt: b.at(-2, 12), href: `${HOMEWORKS}/hw_polina_limit`, params: { variant: "assigned", topic: "Квадратные функции", numbers: "204, 207", count: 2, deadlineAt: b.at(4, 20) } });
  b.notification({ userId: USER.kirill, type: "homework-assigned", createdAt: b.at(-16, 12), read: true, href: `${HOMEWORKS}/hw_kirill_overdue1`, params: { variant: "assigned", topic: "Квадратные функции", numbers: "204, 207, 211", count: 3, deadlineAt: b.at(-9, 20) } });
  b.notification({ userId: USER.kirill, type: "homework-assigned", createdAt: b.at(-10, 12), read: true, href: `${HOMEWORKS}/hw_kirill_overdue2`, params: { variant: "assigned", topic: "Производная и исследование функций", numbers: "301, 302", count: 2, deadlineAt: b.at(-3, 20) } });
  b.notification({ userId: USER.dasha, type: "homework-assigned", createdAt: b.at(-3, 12), href: `${HOMEWORKS}/hw_dasha_first`, params: { variant: "assigned", topic: "Линейные уравнения", numbers: "112, 113", count: 2, deadlineAt: b.at(2, 20) } });
  b.notification({ userId: USER.sofia, type: "homework-assigned", createdAt: b.at(-2, 12), href: `${HOMEWORKS}/hw_sofia_1`, params: { variant: "assigned", topic: "Производная и исследование функций", numbers: "308, 310", count: 2, deadlineAt: b.at(4, 20) } });
  // Тимур and Ольга: none.
  // 100 sync: Лев and Артём got the homeworks nobody checks but the teacher.
  for (const [userId, id, topic, numbers, count, day, deadlineAt] of [
    [USER.orphan, "hw_orphan_late", "Производная и исследование функций", "301, 302", 2, -5, b.at(-1, 20)],
    [USER.orphan, "hw_orphan_sent", "Квадратные функции", "204, 207, 211", 3, -4, b.at(3, 20)],
    [USER.orphan, "hw_orphan_checked", "Линейные уравнения", "118, 120", 2, -3, b.at(2, 20)],
    [USER.artem, "hw_artem_sent", "Текстовые задачи", "507, 508, 509", 3, -4, b.at(-1, 20)],
  ] as const) {
    b.notification({ userId, type: "homework-assigned", createdAt: b.at(day, 12), read: true, href: `${HOMEWORKS}/${id}`, params: { variant: "assigned", topic, numbers, count, deadlineAt } });
  }

  // ── Teachers get no parent-call reminders (they only see the states in «Звонки»).

  // ── Developer: three reminders of the old kind, one per student (2 unread). The first bell read marks them read and
  // creates the summary «Пора позвонить: 4 ученика» (one overdue) in their place (95-sync-shell §2.7).
  b.notification({ userId: USER.dev, type: "parent_call_due", createdAt: b.at(-20, 9), read: true, href: `/developer/calls?studentId=${USER.kirill}`, params: { state: "due", name: "Кирилл Зайцев", days: 30, hasReachedCall: true } });
  b.notification({ userId: USER.dev, type: "parent_call_due", createdAt: b.at(-5, 9), href: `/developer/calls?studentId=${USER.artem}`, params: { state: "due", name: "Артём Кузнецов", days: 30, hasReachedCall: false } });
  b.notification({ userId: USER.dev, type: "parent_call_due", createdAt: b.at(-5, 15), href: `/developer/calls?studentId=${USER.kirill}`, params: { state: "overdue", name: "Кирилл Зайцев", days: 45, hasReachedCall: true } });

  // ── Developer: one of every alert type.
  b.notification({ userId: USER.dev, type: "dev_ai_budget_out", createdAt: b.at(-6, 22), read: true, href: "/developer/panel", params: { used: 300, limit: 300 } });
  b.notification({ userId: USER.dev, type: "dev_storage", createdAt: b.at(-3, 11), read: true, href: "/developer/panel?tab=actions", params: { gb: "12.4" } });
  b.notification({ userId: USER.dev, type: "dev_stale_checks", createdAt: b.at(-2, 11), read: true, href: "/developer/panel?tab=actions", params: { count: 2 } });
  b.notification({ userId: USER.dev, type: "dev_errors", createdAt: b.rel(-2 * HOUR_MS), href: "/developer/panel/journal?outcome=broken&days=1", params: { count: 2 } });
  b.notification({ userId: USER.dev, type: "dev_ai_budget_warn", createdAt: b.rel(-1 * HOUR_MS), href: "/developer/panel", params: { used: 251, limit: 300 } });

  addSyncNotifications(b);
  addDecemberSyncNotifications(b);
  addHomeworkNotices(b);
}

/** Lesson notices of 93-sync-shell §3.7 / 93-sync-student F9, F11 and the homeworks of the new students. All of Илья's are read. */
function addSyncNotifications(b: FixtureBuilder): void {
  /** Params of a notice about an auto-titled maths lesson: the stored title is the Russian school-zone snapshot. */
  const autoLesson = (startsAt: string) => ({ title: b.lessonAutoTitle(startsAt), startsAt, autoTitle: true as const, subject: "MATH" as const });

  // ── Илья. Анна gave him an individual lesson (les_ilya_auto) …
  b.notification({ userId: USER.ilya, type: "lesson-scheduled", createdAt: b.at(-1, 9, 31), read: true, href: DEADLINES, params: autoLesson(b.at(5, 18)) });
  // … moved the open lesson he signed up for (les_open_mine) …
  b.notification({ userId: USER.ilya, type: "lesson-scheduled", createdAt: b.at(-1, 11), read: true, href: DEADLINES, params: { ...autoLesson(b.at(1, 18)), variant: "moved" } });
  // … and let him into les_open_past after it had started.
  b.notification({ userId: USER.ilya, type: "lesson-join-decided", createdAt: b.at(-3, 18, 7), read: true, href: "/student/lesson", params: { ...autoLesson(b.at(-3, 18)), decision: "approve" } });
  // A homework that was cancelled later (no row): the card answers «gone» and the app falls back to the list.
  b.notification({ userId: USER.ilya, type: "homework-assigned", createdAt: b.at(-57, 12), read: true, href: `${HOMEWORKS}/hw_ilya_cancelled`, params: { variant: "assigned", topic: "Линейные уравнения", numbers: "118", count: 1, deadlineAt: b.at(-50, 20) } });

  // ── Полина was let into les_open_past too; Марию Игорь did not let into les_open_closed.
  b.notification({ userId: USER.polina, type: "lesson-join-decided", createdAt: b.at(-3, 18, 8), read: true, href: "/student/lesson", params: { ...autoLesson(b.at(-3, 18)), decision: "approve" } });
  b.notification({ userId: USER.maria, type: "lesson-join-decided", createdAt: b.at(-2, 18, 6), read: true, href: DEADLINES, params: { ...autoLesson(b.at(-2, 18)), decision: "decline" } });

  // ── The new students: their homeworks and Вера's first lesson (a teacher's own title: no `autoTitle`).
  b.notification({ userId: USER.sasha, type: "homework-assigned", createdAt: b.rel(-7 * DAY_MS - 109 * MINUTE_MS), read: true, href: `${HOMEWORKS}/hw_sasha_solved`, params: { variant: "assigned", topic: "Квадратные функции", numbers: "204, 207", count: 2, deadlineAt: b.at(2, 20) } });
  b.notification({ userId: USER.sasha, type: "homework-assigned", createdAt: b.rel(-3 * HOUR_MS + MINUTE_MS), href: `${HOMEWORKS}/hw_sasha_open`, params: { variant: "assigned", topic: "Квадратные функции", numbers: "211, 215, 218", count: 3, deadlineAt: b.at(6, 20) } });
  b.notification({ userId: USER.nikita, type: "homework-assigned", createdAt: b.at(-2, 12, 1), href: `${HOMEWORKS}/hw_nikita_1`, params: { variant: "assigned", topic: "Текстовые задачи", numbers: "514, 515, 516", count: 3, deadlineAt: b.at(5, 20) } });
  b.notification({ userId: USER.vera, type: "lesson-scheduled", createdAt: b.at(-3, 11, 1), href: DEADLINES, params: { title: "Индивидуальное · Линейные уравнения", startsAt: b.at(3, 12) } });
}

/** The notices of the sync of 23.12.2026: 95-sync-student F8 and 95-sync-whiteboard §3.7. */
function addDecemberSyncNotifications(b: FixtureBuilder): void {
  // ── Илья: an individual lesson Анна had given him was deleted yesterday (no row). `assigned`: he did not sign up himself,
  // so the text does not send him to pick another one. Read, like all his notices of the last syncs.
  {
    const startsAt = b.at(4, 19);
    b.notification({
      userId: USER.ilya,
      type: "lesson-cancelled",
      createdAt: b.at(-1, 15),
      read: true,
      href: DEADLINES,
      params: { title: b.lessonAutoTitle(startsAt), startsAt, autoTitle: true, subject: "MATH", variant: "assigned" },
    });
  }

  // ── The PDFs of the two boards that have closed (boards.ts), to every student of the lesson when it was saved.
  const boardPdf = (lessonId: string, studentIds: readonly string[], read: boolean) => {
    const lesson = b.tables.lessons.find((row) => row.id === lessonId)!;
    const { savedAt, until } = boardPdfTimes(b, lessonId);
    for (const userId of studentIds) {
      b.notification({
        userId,
        type: "whiteboard-pdf",
        createdAt: savedAt,
        read,
        href: `/board/${lessonId}/pdf`,
        params: { title: lesson.title, ...(lesson.autoTitle ? { autoTitle: true as const, subject: lesson.subject } : {}), ...(lesson.startsAt ? { startsAt: lesson.startsAt } : {}), until },
      });
    }
  };
  boardPdf("les_open_past", [USER.ilya, USER.polina], true);
  boardPdf("les_g_unfinalized", [USER.artem, USER.polina, USER.kirill], false);
}

/**
 * «Ученик прислал решение ДЗ» — one row per homework at the teacher who issued it. The params come from the seeded photos and
 * checks through the rule's own function (`describeSubmission`), so a row cannot disagree with its homework. Анна has four
 * unread; Ольга none: the empty bell of a teacher.
 */
function addHomeworkNotices(b: FixtureBuilder): void {
  const { tables } = b;

  const factsOf = (assignmentId: string) => {
    const assignment = tables.homeworks.find((row) => row.id === assignmentId)!;
    const topicOf = (topicId: string) => {
      const topic = tables.topics.find((row) => row.id === topicId)!;
      return { id: topic.id, title: topic.title };
    };
    const numbers = tables.homeworkNumbers
      .filter((link) => link.assignmentId === assignmentId)
      .map((link) => tables.numbers.find((row) => row.id === link.homeworkNumberId)!)
      .sort((left, right) => compareHomeworkNumbers(left.number, right.number));
    const photos = tables.homeworkPhotos.filter((row) => row.assignmentId === assignmentId);
    const checks = tables.homeworkChecks
      .filter((row) => row.assignmentId === assignmentId && row.status === "DONE")
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((check) => ({ checkedAt: new Date(check.checkedAt!), results: tables.homeworkCheckResults.filter((row) => row.checkId === check.id) }));
    const markedAt = new Map(
      numbers.map((number) => {
        const changedAt = b.markedAtOf(assignment.studentId, number.id);
        return [number.id, changedAt ? new Date(changedAt) : null] as const;
      }),
    );
    const facts = {
      assignmentId,
      studentName: tables.users.find((row) => row.id === assignment.studentId)!.name,
      title: assignment.title,
      order: homeworkOrderByTopic(tables.homeworks.filter((row) => row.studentId === assignment.studentId)).get(assignmentId) ?? 1,
      topics: assignmentTopicsTitle(topicOf(assignment.topicId), numbers.map((number) => topicOf(number.topicId))),
      numberIds: numbers.map((number) => number.id),
      attachedAt: photos.map((photo) => new Date(photo.createdAt)),
      teacherMarks: tables.progressEvents
        .filter((event) => event.studentId === assignment.studentId && event.source === "teacher")
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
        .map((event) => ({ homeworkNumberId: event.homeworkNumberId, createdAt: new Date(event.createdAt), status: event.status, context: event.context })),
      checks,
      markedAt,
    };
    return { assignment, photos, checks, facts };
  };

  const notice = (assignmentId: string, { read = false }: { read?: boolean } = {}) => {
    const { assignment, photos, checks, facts } = factsOf(assignmentId);
    const recipient = tables.users.find((row) => row.id === assignment.issuedById)!;
    const { params } = describeSubmission(facts);
    // The row was raised by the last photo or, after a check, by its end.
    const lastPhoto = photos.map((photo) => photo.createdAt).sort().at(-1);
    b.notification({
      id: homeworkNoticeId(assignmentId, recipient.id),
      userId: recipient.id,
      type: HOMEWORK_SUBMITTED_TYPE,
      createdAt: photos.length > 0 && lastPhoto ? lastPhoto : checks[0]!.checkedAt.toISOString(),
      read,
      href: homeworkNoticeHref(recipient.role, assignment.studentId, assignmentId),
      params,
    });
  };

  // ── Анна, unread: two verdicts to look at, one with its own title, photos whose check is running now (it ends soon after
  // the start of the app and rewrites the row before the eyes), photos with none of the numbers.
  notice("hw_sasha_open");
  notice("hw_ilya_uncertain");
  notice("hw_artem_running");
  notice("hw_ilya_later");
  // ── Анна, read: a checked homework, ten photos that wait, one photo that waits, a finished homework — its link opens the
  // fold «Выполненные».
  notice("hw_dasha_first", { read: true });
  notice("hw_polina_limit", { read: true });
  notice("hw_ilya_today", { read: true });
  notice("hw_ilya_done", { read: true });
  // ── Анна, read: photos she checked by hand — «проверено учителем» (99 F2).
  notice("hw_maria_legacy", { read: true });
  // ── Игорь: his own homework of Илья, who is nobody's but Анна's favourite.
  notice("hw_ilya_open");

  // ── 100 sync. Work sent without the AI waits for the teacher; what Игорь has checked is read, and Лев has heard of it — unread.
  notice("hw_artem_sent", { read: true });
  notice("hw_orphan_sent", { read: true });
  notice("hw_orphan_late", { read: true });
  notice("hw_orphan_checked", { read: true });
  {
    const { assignment, facts } = factsOf("hw_orphan_checked");
    b.notification({
      id: reviewedNoticeId(assignment.id),
      userId: assignment.studentId,
      type: HOMEWORK_REVIEWED_TYPE,
      createdAt: facts.teacherMarks.map((mark) => mark.createdAt.toISOString()).sort().at(-1)!,
      href: `${HOMEWORKS}/${assignment.id}`,
      params: describeReview(facts)!,
    });
  }
}
