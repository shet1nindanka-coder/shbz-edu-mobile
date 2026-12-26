import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { useForegroundTimeout } from '@/services/clock';
import { makeStyles } from '@/theme';
import { Text, TextButton, useStatusAnnouncement } from '@/ui';

/** How long the way back stands: enough to look up from the notebook, not longer than the number is on the teacher's mind. */
export const CLEARED_MARK_MS = 8000;

/** The way back from `useClearedMark`; `forget` — the line has stood long enough. */
export type ClearedRestore = (() => void) & { forget?: () => void };

/**
 * Pressing the lit mark takes it off (05 §1.3, a rule of the site). A tired teacher who meant «yes» once more saw nothing
 * but a button that had gone out. `mark` goes in place of the owner's own handler; while `restore` is there, `ClearedMark`
 * says what has happened and puts the mark back with the same write. It goes with the next mark, with another `key` (the
 * bar of a lesson serves every number of the set), when the mark is back by itself — a refused write — and 8 seconds after the
 * server has taken it off.
 */
export function useClearedMark<T extends string>(
  key: string,
  value: T | null,
  onMark: (value: T | null) => void,
): { mark: (value: T | null) => void; restore: ClearedRestore | null } {
  // `gone` — the mark has been seen off: from then on a mark that stands again is the end of it.
  const [cleared, setCleared] = useState<{ key: string; value: T; gone: boolean } | null>(null);
  if (cleared && (cleared.key !== key || (cleared.gone && value !== null))) setCleared(null);
  else if (cleared && !cleared.gone && value === null) setCleared({ ...cleared, gone: true });

  // A press that has led to nothing (marks are cooling down) is not remembered for a mark that goes off much later.
  const waits = cleared !== null && !cleared.gone;
  useEffect(() => {
    if (!waits) return;
    const timer = setTimeout(() => setCleared(null), CLEARED_MARK_MS);
    return () => clearTimeout(timer);
  }, [waits]);

  const mark = (next: T | null) => {
    setCleared(next === null && value !== null ? { key, value, gone: false } : null);
    onMark(next);
  };
  const shown = cleared !== null && cleared.key === key && value === null ? cleared : null;
  return { mark, restore: shown ? Object.assign(() => mark(shown.value), { forget: () => setCleared(null) }) : null };
}

export type ClearedMarkProps = {
  /** From `useClearedMark`; null — nothing was taken off, nothing is drawn. */
  onRestore: ClearedRestore | null;
  /** This very write is on its way: «Снимаем…», nothing is said to be off yet. Default: `disabled`. */
  pending?: boolean;
  /** Marks are cooling down after a refusal: «Вернуть» waits. */
  disabled?: boolean;
  testID: string;
};

/** «Снимаем…», then «Отметка снята · Вернуть» — one line next to the marks. */
export function ClearedMark(props: ClearedMarkProps) {
  return props.onRestore ? <ClearedMarkLine {...props} onRestore={props.onRestore} /> : null;
}

function ClearedMarkLine({ onRestore, disabled = false, pending = disabled, testID }: ClearedMarkProps & { onRestore: ClearedRestore }) {
  const styles = useStyles();
  const { m } = useI18n();
  const t = m.common.marks;
  const [over, setOver] = useState(false);
  // From the answer of the server on, and only while somebody can see it.
  useForegroundTimeout(!pending && !over, CLEARED_MARK_MS, () => {
    setOver(true);
    onRestore.forget?.();
  });
  // The line leaves by itself: whoever does not see it must hear that there is a way back.
  useStatusAnnouncement(pending || over ? null : `${t.removed}. ${t.putBack}`);
  if (over) return null;
  return (
    <View style={styles.line} testID={testID}>
      <Text variant="small" color="textMuted" accessibilityRole={pending ? undefined : 'alert'}>
        {pending ? t.removing : t.removed}
      </Text>
      {pending ? null : <TextButton label={t.putBack} disabled={disabled} onPress={onRestore} testID={`${testID}-undo`} />}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.space.md, minHeight: t.sizes.control.xs },
}));
