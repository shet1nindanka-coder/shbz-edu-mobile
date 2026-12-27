// What the line over «Создать тему» of the manual form says (the site's `TopicCreateForm`, 26.12.2026; 100 staff §2.9).
// No React, no React Native: covered by tests/content-browse.test.ts.
import type { Dictionary } from '@/lib/i18n';

/**
 * The seven lines of the form. Each names what is missing or happening — a consequence, drawn with the hints off too: a grey button alone is a
 * riddle (owner 23.12.2026) —, but for `ready`: over a button that works it is a hint.
 */
export type CreateHintKey = 'uploading' | 'ready' | 'fields' | 'all' | 'theoryLeft' | 'homeworkLeft' | 'start';

/** One of the two file slots of the form: uploaded, on its way, or empty. */
type SlotState = { file: unknown | null; uploading: boolean };

/**
 * The first that applies: a file is on its way; everything is there; both files are there and the title or the numbers are not; those are
 * missing and so is a file — then all of it is named, «осталось загрузить файл» would not be true —; else the file that is left.
 */
export function createHint({ theory, homework, title, numbers }: { theory: SlotState; homework: SlotState; title: string; numbers: string }): CreateHintKey {
  if (theory.uploading || homework.uploading) return 'uploading';
  const filled = title.trim().length > 0 && numbers.trim().length > 0;
  if (theory.file !== null && homework.file !== null) return filled ? 'ready' : 'fields';
  if (!filled) return 'all';
  return homework.file !== null ? 'theoryLeft' : theory.file !== null ? 'homeworkLeft' : 'start';
}

export function createHintText(key: CreateHintKey, t: Dictionary['topics']['createForm']): string {
  switch (key) {
    case 'uploading':
      return t.hintUploading;
    case 'ready':
      return t.hintReady;
    case 'fields':
      return t.hintFields;
    case 'all':
      return t.hintAll;
    case 'theoryLeft':
      return t.hintTheoryLeft;
    case 'homeworkLeft':
      return t.hintHomeworkLeft;
    case 'start':
      return t.hintStart;
  }
}
