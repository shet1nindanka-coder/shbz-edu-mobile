// Ported 1:1 from the site (lib/teacher-hours-export.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
// Area-only file of the statistics (96 R41): imported by path.
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format } from "@/lib/i18n/format";

import {
  type HoursBucket,
  type HoursSummary,
  type LessonCredit,
  type LessonFormat,
  type TeacherHoursRow
} from "./teacher-hours";
import type { XlsxCell, XlsxDate, XlsxDecimal, XlsxSheet } from "./xlsx";

/*
 * Выгрузка часов учителей в Excel: два листа, как payroll-отчёты Mindbody и Pike13 —
 * «По учителям» (сводка, итог платформы, не засчитанное) и «Занятия» (строка на занятие у каждого
 * ведущего: отфильтровал учителя — сумма «Часов» равна его строке в сводке). Чистая функция без
 * базы, тесты — tests/domain-teacher-hours-export.test.ts. Маршрут — /developer/panel/statistics/hours.
 */

export type HoursExportTexts = Dictionary["planner"]["statistics"]["hours"]["export"];

/** Прошедшее занятие периода, уже подготовленное к показу: даты и названия на языке и в поясе зрителя. */
export type HoursExportLesson = {
  id: string;
  /** Дата занятия ячейкой-датой Excel и время начала текстом «18:00»; у старых уроков без времени — пусто. */
  date: XlsxDate | null;
  time: string;
  title: string;
  url: string;
  format: LessonFormat;
  credit: LessonCredit;
  minutes: number;
  enrolled: number;
  present: number;
  /** Ведущие, которых показывает сводка (учителя и разработчики), основной первым. */
  leaders: readonly { id: string; name: string }[];
};

/** Часы точным числом (минуты / 60) с показом двух знаков: суммы по строкам сходятся с итогами. */
export function exportHours(minutes: number): XlsxDecimal {
  return { decimal: minutes / 60 };
}

function bucketCells(bucket: HoursBucket): XlsxCell[] {
  return [exportHours(bucket.minutes), bucket.lessons];
}

function teacherName(row: Pick<TeacherHoursRow, "name" | "isDeveloper">, texts: HoursExportTexts) {
  return row.isDeveloper ? format(texts.developerName, { name: row.name }) : row.name;
}

export function buildHoursSummarySheet(input: { summary: HoursSummary; rangeLabel: string; texts: HoursExportTexts }): XlsxSheet {
  const { summary, texts } = input;
  const headers = texts.summaryHeaders;
  const rows: XlsxCell[][] = [
    [format(texts.title, { range: input.rangeLabel })],
    [texts.rules],
    [
      headers.teacher,
      headers.groupHours,
      headers.groupLessons,
      headers.individualHours,
      headers.individualLessons,
      headers.totalHours,
      headers.totalLessons
    ]
  ];

  for (const row of summary.rows) {
    rows.push([teacherName(row, texts), ...bucketCells(row.group), ...bucketCells(row.individual), ...bucketCells(row.total)]);
  }

  // Учителя без засчитанных занятий — тоже строками с нулями: в файле для оплаты видно всех.
  for (const teacher of summary.idleTeachers) {
    rows.push([teacher.name, exportHours(0), 0, exportHours(0), 0, exportHours(0), 0]);
  }

  if (summary.withoutLeader.lessons > 0) {
    rows.push([texts.withoutLeader, "", "", "", "", ...bucketCells(summary.withoutLeader)]);
  }

  rows.push([
    texts.platformTotal,
    ...bucketCells(summary.total.group),
    ...bucketCells(summary.total.individual),
    ...bucketCells(summary.total.all)
  ]);
  const totalRow = rows.length;
  const notCredited: [string, HoursBucket][] = [
    [texts.notCreditedAbsent, summary.notCredited.absent],
    [texts.notCreditedUnmarked, summary.notCredited.unmarked],
    [texts.notCreditedEmpty, summary.notCredited.empty]
  ];

  if (notCredited.some(([, bucket]) => bucket.lessons > 0)) {
    rows.push([]);

    for (const [label, bucket] of notCredited) {
      if (bucket.lessons > 0) {
        rows.push([label, "", "", "", "", ...bucketCells(bucket)]);
      }
    }
  }

  return {
    name: texts.summarySheet,
    rows,
    headerRow: 3,
    autoFilter: false,
    boldRows: [1, totalRow],
    columnWidths: [34, 14, 12, 16, 14, 12, 12]
  };
}

export function buildHoursLessonsSheet(input: {
  lessons: readonly HoursExportLesson[];
  rangeLabel: string;
  texts: HoursExportTexts;
}): XlsxSheet {
  const { texts } = input;
  const headers = texts.lessonHeaders;
  // Занятия без ведущего — в конце листа (group 1), остальные — по учителю и времени.
  const lines: { group: number; sortName: string; sortTime: number; cells: XlsxCell[] }[] = [];

  input.lessons.forEach((lesson, index) => {
    const credit = lesson.credit;
    const base = (leaderName: string, others: string): XlsxCell[] => [
      lesson.date,
      lesson.time,
      leaderName,
      texts.formats[lesson.format],
      lesson.minutes,
      exportHours(credit === "credited" ? lesson.minutes : 0),
      credit === "credited" ? texts.yes : texts.no,
      credit === "credited" ? "" : texts.reasons[credit],
      lesson.enrolled,
      lesson.present,
      others,
      lesson.title,
      lesson.url
    ];
    const sortTime = lesson.date ? lesson.date.date * 1440 + timeMinutes(lesson.time) : index;

    if (lesson.leaders.length === 0) {
      lines.push({ group: 1, sortName: "", sortTime, cells: base(texts.noLeader, "") });
      return;
    }

    // Строка на каждого ведущего: фильтр по учителю показывает все его занятия.
    for (const leader of lesson.leaders) {
      const others = lesson.leaders
        .filter((other) => other.id !== leader.id)
        .map((other) => other.name)
        .join(", ");

      lines.push({ group: 0, sortName: leader.name, sortTime, cells: base(leader.name, others) });
    }
  });

  lines.sort(
    (left, right) =>
      left.group - right.group || left.sortName.localeCompare(right.sortName, "ru") || left.sortTime - right.sortTime
  );

  return {
    name: texts.lessonsSheet,
    rows: [
      [format(texts.lessonsTitle, { range: input.rangeLabel })],
      [texts.lessonsHint],
      [
        headers.date,
        headers.time,
        headers.teacher,
        headers.format,
        headers.minutes,
        headers.hours,
        headers.credited,
        headers.reason,
        headers.enrolled,
        headers.present,
        headers.coLeaders,
        headers.title,
        headers.link
      ],
      ...lines.map((line) => line.cells)
    ],
    headerRow: 3,
    boldRows: [1],
    columnWidths: [12, 8, 28, 16, 8, 8, 11, 24, 10, 8, 26, 36, 48]
  };
}

function timeMinutes(time: string) {
  const match = /^(\d{1,2}):(\d{2})/.exec(time);

  return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
}
