import { format, useI18n } from '@/i18n';
import { Text } from '@/ui';

export type AiByNoteOnlyProps = {
  /** Several students are chosen: for which of them it is true. Left out — for the one the form is about. */
  names?: readonly string[];
  testID?: string;
};

/**
 * Over the wish for the AI (100 R20): this student has not allowed it to read about him, so it picks by the teacher's words alone — and those words must
 * not be about him. Right OVER the field: under it the keyboard covers it. It says a consequence, so it is never a hint. Where the AI is not available at
 * all the page says that instead.
 */
export function AiByNoteOnly({ names, testID = 'ai-by-note-only' }: AiByNoteOnlyProps) {
  const { dict } = useI18n();
  const t = dict.planner.lessonCompose;
  return (
    <Text variant="small" color="textMuted" testID={testID}>
      {names ? format(t.byNoteOnlyFor, { names: names.join(', ') }) : t.byNoteOnly}
    </Text>
  );
}
