import { useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { keptForms, writeKeptForm } from '@/services/kept-forms';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, FactLine, Icon, IconButton, ListCard, PressableScale, Text, accessibilityLabelOf } from '@/ui';

export type BegunForm<T> = {
  /** The id the form is kept under. */
  id: string;
  value: T;
  discard: () => void;
};

/** The form of this name that was left last, among those `isBegun` finds worth going on with; null — none. */
export function useBegunForm<T extends object>(name: 'lesson' | 'openLesson' | 'homework', isBegun: (id: string, value: unknown) => value is T): BegunForm<T> | null {
  const queryClient = useQueryClient();
  const cache = queryClient.getQueryCache();
  const latest = () => keptForms(queryClient, 'planner', name).find(({ id, value }) => isBegun(id, value)) ?? null;
  // The list is made anew at every look; what is compared is which form it is and when it was changed.
  const stamp = () => {
    const form = latest();
    return form ? `${form.updatedAt} ${form.id}` : '';
  };
  // Not when an empty query appears: that happens in the middle of a neighbour's render. One with data has come from the disk.
  const shown = useSyncExternalStore(
    (notify) =>
      cache.subscribe(({ type, query }) => {
        if (type === 'updated' || type === 'removed' || (type === 'added' && query.state.data !== undefined)) notify();
      }),
    stamp,
    stamp,
  );
  const form = shown === '' ? null : latest();
  if (!form) return null;
  return { id: form.id, value: form.value as T, discard: () => writeKeptForm(queryClient, { member: 'planner', name, id: form.id }, null) };
}

export type BegunCardProps = {
  /** Whose form it is; null — of everybody: the open lesson. */
  studentName: string | null;
  /** The name is of several students («Вера, Кирилл, Саша»): the circle of people stands in the place of a face. */
  several?: boolean;
  /** «вт, 29 дек., 19:00», «Дроби с нуля». */
  facts: readonly string[];
  onContinue: () => void;
  onDiscard: () => void;
  /** «Убрать начатое занятие». */
  discardLabel: string;
  testID: string;
};

/**
 * «Продолжить: Вера Гришина» over the students of the chooser: a form that was begun and not sent. One teacher typed the same lesson three
 * times: a look at the topics had emptied it. The whole card goes on with it, ✕ throws it away.
 */
export function BegunCard({ studentName, several = false, facts, onContinue, onDiscard, discardLabel, testID }: BegunCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  const title = studentName === null ? m.planner.lessonNew.continueOpen : format(m.planner.lessonNew.continueOf, { name: studentName });
  return (
    <ListCard testID={`${testID}-card`}>
      <View style={styles.card}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabelOf([title, ...facts])}
          onPress={onContinue}
          scaleTo={1}
          style={styles.row}
          pressedStyle={styles.pressed}
          testID={testID}
        >
          {studentName === null || several ? (
            <View style={styles.everybody}>
              <Icon name="users" size={theme.sizes.icon.sm} color="label" />
            </View>
          ) : (
            <Avatar name={studentName} tone="neutral" />
          )}
          <View style={styles.texts}>
            <Text variant="bodyStrong" numberOfLines={2}>
              {title}
            </Text>
            {facts.length > 0 ? <FactLine facts={facts} factLines={1} tabular /> : null}
          </View>
        </PressableScale>
        <IconButton icon="close" variant="ghost" accessibilityLabel={studentName === null ? discardLabel : `${discardLabel}, ${studentName}`} onPress={onDiscard} testID={`${testID}-discard`} />
      </View>
    </ListCard>
  );
}

const useStyles = makeStyles((t) => ({
  // A row of the list under it, with one more thing to press at its end.
  card: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, paddingLeft: t.space.card, paddingRight: t.space.xs },
  row: { flex: 1, minWidth: 0, minHeight: t.sizes.row, flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.md },
  texts: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  // In the place and the size of an avatar.
  everybody: { width: t.sizes.avatarSm, height: t.sizes.avatarSm, borderRadius: t.radii.full, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.soft2 },
  pressed: { opacity: 0.6 },
}));
