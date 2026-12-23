// What a deletion of a student erases and what it keeps, in lines (95-sync-teacher-students §2.11 item 3). No React —
// unit-tested in tests/teacher-students.test.ts.
import type { StudentDeletionFacts } from '@/api/types';
import { format, type Dictionary } from '@/lib/i18n';

type DeletionTexts = Pick<Dictionary['students']['studentsManager'], 'deleteHomeworks' | 'deletePhotos' | 'deleteUpcoming' | 'deleteHeld'>;

/** The site's order: homeworks, photos, upcoming one-to-one lessons, held lessons. A zero is not said. */
export function deletionLines(facts: StudentDeletionFacts, t: DeletionTexts): string[] {
  const lines: [number, string][] = [
    [facts.homeworks, t.deleteHomeworks],
    [facts.photos, t.deletePhotos],
    [facts.upcomingLessons, t.deleteUpcoming],
    [facts.heldLessons, t.deleteHeld],
  ];
  return lines.filter(([count]) => count > 0).map(([count, text]) => format(text, { n: count }));
}
