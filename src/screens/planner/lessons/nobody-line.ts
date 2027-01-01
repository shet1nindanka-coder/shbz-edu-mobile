import type { LessonBoardModel } from '@/api/types';
import { capitalized } from '@/domain/text';
import type { Dictionary, MobileDictionary } from '@/i18n';

/**
 * In place of the class of a lesson without students, on its page and in the panel beside the list. Of one that is over «Когда ученики
 * запишутся…» promised what will not come.
 */
export function nobodyLine(lesson: Pick<LessonBoardModel, 'status' | 'isOpen'>, { dict, m }: { dict: Dictionary; m: MobileDictionary }): string {
  if (lesson.status === 'FINISHED') return lesson.isOpen ? capitalized(dict.planner.lessonsList.nobodyCame) : m.planner.lessonBoard.nobodyWas;
  return lesson.isOpen && lesson.status === 'PLANNED' ? m.planner.lessonBoard.openNobody : dict.schedule.board.noParticipants;
}
