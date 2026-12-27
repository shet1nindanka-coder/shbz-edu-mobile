import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { HomeworkNumberStatus, LessonBoardParticipant } from '@/api/types';

/**
 * The student's mark of a number as it is NOW. The board carries the one from before the lesson (`LessonBoardItem.studentStatus`): of a
 * number he has solved at home since the lesson opened it says nothing, and «уже в ДЗ до 31 дек.» sent him to solve it once more. Asked only
 * for the student whose numbers are open, and only while one of them stands in his homework; not read — nothing changes.
 */
export function useMarkNow(participant: LessonBoardParticipant | undefined): (homeworkNumberId: string) => HomeworkNumberStatus | null {
  const api = useApi();
  const studentId = participant?.studentId ?? '';
  const { data } = useQuery({
    queryKey: qk('teacherStudents', 'getAssignBoard', studentId),
    queryFn: () => api.teacherStudents.getAssignBoard(studentId),
    enabled: participant !== undefined && participant.items.some((item) => item.inHomeworkUntil !== null),
  });
  return (homeworkNumberId) => {
    for (const topic of data?.topics ?? []) {
      const number = topic.numbers.find((entry) => entry.id === homeworkNumberId);
      if (number) return number.status;
    }
    return null;
  };
}
