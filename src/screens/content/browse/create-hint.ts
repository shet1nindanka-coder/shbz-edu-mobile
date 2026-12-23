// Why «Создать тему» of the manual form is grey (97-sync-developer §2.6; the site's `TopicCreateForm`).
// No React, no React Native: covered by tests/content-browse.test.ts.
import type { Dictionary } from '@/lib/i18n';

export type CreateHintKey = 'uploading' | 'ready' | 'theoryLeft' | 'homeworkLeft' | 'start';

/** One of the two file slots of the form: uploaded, on its way, or empty. */
type SlotState = { file: unknown | null; uploading: boolean };

export type CreateHint = {
  key: CreateHintKey;
  /**
   * Drawn over the button, with the hints off too: the title and the numbers are there and only the files are not, so the
   * grey button would be a riddle (owner 23.12.2026: what tells a consequence is not a hint). Otherwise it is only spoken.
   */
  shown: boolean;
};

export function createHint({ theory, homework, title, numbers }: { theory: SlotState; homework: SlotState; title: string; numbers: string }): CreateHint {
  const uploading = theory.uploading || homework.uploading;
  const ready = !uploading && theory.file !== null && homework.file !== null;
  const key: CreateHintKey = uploading ? 'uploading' : ready ? 'ready' : homework.file !== null ? 'theoryLeft' : theory.file !== null ? 'homeworkLeft' : 'start';
  return { key, shown: !ready && title.trim().length > 0 && numbers.trim().length > 0 };
}

export function createHintText(key: CreateHintKey, t: Dictionary['topics']['createForm']): string {
  switch (key) {
    case 'uploading':
      return t.hintUploading;
    case 'ready':
      return t.hintReady;
    case 'theoryLeft':
      return t.hintTheoryLeft;
    case 'homeworkLeft':
      return t.hintHomeworkLeft;
    case 'start':
      return t.hintStart;
  }
}
