import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Text, TextButton, useStatusAnnouncement } from '@/ui';

/** How long the way back stands: enough to look up from the notebook, not longer than the number is on the teacher's mind. */
export const CLEARED_MARK_MS = 8000;

/**
 * Pressing the lit mark takes it off (05 §1.3, a rule of the site). A tired teacher who meant «yes» once more saw nothing
 * but a button that had gone out. `mark` goes in place of the owner's own handler; while `restore` is there, `ClearedMark`
 * says what has happened and puts the mark back with the same write. It goes with the next mark, with another `key` (the
 * bar of a lesson serves every number of the set), when the mark is back by itself — a refused write — and after 8 seconds.
 */
export function useClearedMark<T extends string>(
  key: string,
  value: T | null,
  onMark: (value: T | null) => void,
): { mark: (value: T | null) => void; restore: (() => void) | null } {
  const [cleared, setCleared] = useState<{ key: string; value: T } | null>(null);
  useEffect(() => {
    if (!cleared) return;
    const timer = setTimeout(() => setCleared(null), CLEARED_MARK_MS);
    return () => clearTimeout(timer);
  }, [cleared]);

  const mark = (next: T | null) => {
    setCleared(next === null && value !== null ? { key, value } : null);
    onMark(next);
  };
  const shown = cleared !== null && cleared.key === key && value === null ? cleared : null;
  return { mark, restore: shown ? () => mark(shown.value) : null };
}

export type ClearedMarkProps = {
  /** From `useClearedMark`; null — nothing was taken off, nothing is drawn. */
  onRestore: (() => void) | null;
  /** The write is still on its way, or marks are cooling down. */
  disabled?: boolean;
  testID: string;
};

/** «Отметка снята · Вернуть» — one line next to the marks. */
export function ClearedMark(props: ClearedMarkProps) {
  return props.onRestore ? <ClearedMarkLine {...props} onRestore={props.onRestore} /> : null;
}

function ClearedMarkLine({ onRestore, disabled = false, testID }: ClearedMarkProps & { onRestore: () => void }) {
  const styles = useStyles();
  const { m } = useI18n();
  const t = m.common.marks;
  // The line leaves by itself: whoever does not see it must hear that there is a way back.
  useStatusAnnouncement(`${t.removed}. ${t.putBack}`);
  return (
    <View style={styles.line} testID={testID}>
      <Text variant="small" color="textMuted" accessibilityRole="alert">
        {t.removed}
      </Text>
      <TextButton label={t.putBack} disabled={disabled} onPress={onRestore} testID={`${testID}-undo`} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.space.md, minHeight: t.sizes.control.xs },
}));
