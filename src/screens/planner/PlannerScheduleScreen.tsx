// `planner.schedule` — the teacher's and the developer's «Расписание» (site `/teacher/schedule`: open lessons,
// the create form, take / release the lead, leaders, join requests; docs/spec/91-sync-lessons.md).
import { SyncPlaceholderScreen } from '@/screens/shell';

// SYNC-TODO(planner): the schedule screen — `planner.getSchedule`, `createOpenLesson`, `takeLessonLead`,
// `releaseLessonLead`, `setLessonLeaders`, `decideJoinRequest`; refreshes on `schedule-changed` (shell does it).
export function PlannerScheduleScreen() {
  return <SyncPlaceholderScreen screen="planner.schedule" />;
}
