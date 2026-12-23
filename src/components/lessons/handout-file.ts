// Naming of a lesson handout handed to the file viewer (docs/spec/05-teacher-lessons-plans.md §3.12).
// Pure — unit-tested in tests/planner-board.test.ts.
import { lessonPdfFileNames } from '@/domain/lesson-pdf-name';

export type HandoutVariant = { answers?: boolean; format?: 'pdf' | 'html'; studentId?: string };

/** What the name of the file is made of (the site's `LessonPdfFileInfo`). */
export type HandoutFileInfo = {
  /** A homework draft has only the answer sheet and is called «ДЗ …». */
  kind: 'LESSON' | 'HOMEWORK';
  /** The day on the sheet: when the lesson takes place (`startsAt ?? createdAt`); a draft — when it was made. ISO. */
  date: string;
  title: string;
  /** Whose numbers are in the file: with one student the file is named after him, else after the title. */
  studentNames: readonly string[];
};

/**
 * File name of a handout (site 22.12.2026, `lib/lesson-pdf-name.ts`): «Занятие 22 декабря — Илья Смирнов.pdf»,
 * «Ответы — Занятие 22 декабря — …»; the print version ends in `.html`. The day is a Moscow one, as on the
 * sheet itself. A printed document is not translated, so neither is its name.
 */
export function handoutFileName(info: HandoutFileInfo, options: Pick<HandoutVariant, 'answers' | 'format'> = {}): string {
  const { utf8 } = lessonPdfFileNames({ ...info, date: new Date(info.date) }, options.answers === true);
  return options.format === 'html' ? utf8.replace(/\.pdf$/, '.html') : utf8;
}

/** A stable viewer / cache key that differs between the variants of one lesson's handout. */
export function handoutFileId(lessonId: string, options: HandoutVariant = {}): string {
  return ['handout', lessonId, options.answers ? 'answers' : 'tasks', options.format === 'html' ? 'html' : 'pdf', options.studentId ?? 'all'].join('-');
}

export function handoutMimeType(format: 'pdf' | 'html' | undefined): string {
  return format === 'html' ? 'text/html' : 'application/pdf';
}
