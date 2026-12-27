// Ported from the site (lib/student-deadline-groups.ts). [MOBILE] The deadline item carries `assignmentId` instead of the site URL
// `href` (navigation is the app's job).
import { homeworkAssignmentLabelWithTopics } from "@/domain/homework-label";
import type { Locale } from "@/lib/i18n";
import { DEFAULT_LOCALE } from "@/lib/i18n/locale";
import { toIsoDateTimeString } from "@/domain/utils";

export type StudentDeadlineAssignmentStatus = "DONE" | "IN_PROGRESS" | "NOT_STARTED";

export type StudentHomeworkDeadlineInput = {
  id: string;
  title: string | null;
  orderInTopic: number;
  topicTitle: string;
  mainTopicTitle?: string | null;
  deadlineAt: Date | string | null;
  totalNumbers: number;
  solvedCount: number;
  /**
   * Сколько номеров «с ошибками». «Выполнено» — верно или с ошибками (решение владельца 09.12.2026),
   * поэтому выполненное ДЗ называет и их число: иначе «ДЗ выполнено полностью» спорило с «Моим
   * прогрессом», где эти номера — «с ошибками» (QA 10.12.2026). Нет в старом кэше — 0.
   */
  mistakesCount?: number;
  /** Сдано до срока и ждёт учителя (awaitsTeacherCheck). Нет в старом кэше — нет. */
  handedIn?: boolean;
};

export function mapStudentHomeworksToDeadlineItems(
  assignments: StudentHomeworkDeadlineInput[],
  locale: Locale = DEFAULT_LOCALE
) {
  return assignments
    .flatMap((assignment) => {
      const deadlineAt = toIsoDateTimeString(assignment.deadlineAt);

      if (!deadlineAt) {
        return [];
      }

      const status: StudentDeadlineAssignmentStatus =
        assignment.totalNumbers > 0 && assignment.solvedCount >= assignment.totalNumbers
          ? "DONE"
          : assignment.solvedCount > 0
            ? "IN_PROGRESS"
            : "NOT_STARTED";

      return [
        {
          id: assignment.id,
          label: homeworkAssignmentLabelWithTopics(assignment, locale),
          assignmentId: assignment.id,
          deadlineAt,
          totalNumbers: assignment.totalNumbers,
          solvedNumbers: assignment.solvedCount,
          mistakesNumbers: Math.min(assignment.mistakesCount ?? 0, assignment.solvedCount),
          handedIn: assignment.handedIn ?? false,
          status
        }
      ];
    })
    .sort((left, right) => new Date(left.deadlineAt).getTime() - new Date(right.deadlineAt).getTime());
}
