import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';
import { Segmented } from '@/ui';

import type { LessonKind } from './new-lesson-logic';

export type LessonKindSwitchProps = {
  kind: LessonKind;
  onChange: (kind: LessonKind) => void;
};

/**
 * «Одному ученику» · «Открытое, с записью» (the site's `LessonKindSwitch`, 93-sync-lessons §2.5.1): the page's
 * one segmented row, in the header — next to the title on a tablet, full width under it on a phone.
 */
export function LessonKindSwitch({ kind, onChange }: LessonKindSwitchProps) {
  const theme = useTheme();
  const { dict } = useI18n();
  const t = dict.planner.lessonNew.kinds;
  return (
    <Segmented
      fill={!theme.tablet}
      role="tab"
      accessibilityLabel={t.aria}
      options={[
        { value: 'solo', label: t.solo },
        { value: 'open', label: t.open },
      ]}
      value={kind}
      onChange={(next) => {
        if (next !== kind) onChange(next);
      }}
      testID="lesson-new-kind"
    />
  );
}
