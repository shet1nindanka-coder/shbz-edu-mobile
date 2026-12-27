import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { failedActionText, isNetworkError, qk, useApi } from '@/api';
import { useStudentRowRead } from '@/components/student-next-lesson';
import { format, useI18n } from '@/i18n';

import { invalidateStudents } from '../students/invalidate-students';

export type CardStar = {
  /** Whether he is among the favourites of this teacher; null — not read, or the viewer has no such list (a developer). */
  starred: boolean | null;
  toggle: () => void;
};

/**
 * The star of the list of students, on his card: whoever had opened a new pupil and wanted him in the favourites had to go back and look
 * for him in the list (Игорь, Анна). `onAnswer` — the banner of the card. Pressed, it is as it was asked for until the list has been read again.
 */
export function useCardStar(student: { id: string; name: string } | null, onAnswer: (answer: { tone: 'success' | 'error'; text: string }) => void): CardStar {
  const api = useApi();
  const queryClient = useQueryClient();
  const { m } = useI18n();
  const t = m.teacher.students;
  const { row } = useStudentRowRead(student);
  const [asked, setAsked] = useState<boolean | null>(null);
  const name = student?.name ?? '';
  const favorite = useMutation({
    mutationFn: ({ id, wanted }: { id: string; wanted: boolean }) => api.teacherStudents.setStudentFavorite(id, wanted),
    onMutate: ({ wanted }) => setAsked(wanted),
    onSuccess: (_result, { wanted }) => {
      onAnswer({ tone: 'success', text: format(wanted ? t.starred : t.unstarred, { name }) });
      invalidateStudents(queryClient);
      void queryClient.invalidateQueries({ queryKey: qk('teacherStudents', 'listStudents') }).finally(() => setAsked(null));
    },
    onError: (error, { wanted }) => {
      setAsked(null);
      onAnswer({ tone: 'error', text: failedActionText(error, format(wanted ? t.notStarred : t.notUnstarred, { name })) });
      // Perhaps only the answer was lost: the menu shows the star as it is.
      if (isNetworkError(error)) invalidateStudents(queryClient);
    },
  });
  const starred = row === null ? null : (asked ?? row.favorite);
  return {
    starred,
    toggle: () => {
      if (row !== null && !favorite.isPending) favorite.mutate({ id: row.id, wanted: !starred });
    },
  };
}
