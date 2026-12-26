import type { ScreenParams } from '@/navigation';

import { StudentHomeworksScreen } from './StudentHomeworksScreen';

/** Route params of `student.homework` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type StudentHomeworkScreenProps = ScreenParams['student.homework'];

/**
 * `student.homework` — one homework: a pushed screen of the «дз» section on a phone. On a tablet a link — a deadline of the
 * calendar, the bell — shows what the section itself does: the list with this homework picked in it, not a narrow page. One screen
 * draws both, so a tablet that is split in the middle of the work keeps the homework he has picked and all that he has begun in it.
 */
export function StudentHomeworkScreen(props: StudentHomeworkScreenProps) {
  return <StudentHomeworksScreen homework={props} />;
}
