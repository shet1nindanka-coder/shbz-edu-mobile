import { FlashList } from '@shopify/flash-list';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Button, CheckRow, EmptyState, Icon, Text, TextField } from '@/ui';

import { filterRecipients, loginShownIds, recipientOfEnter, type BroadcastStudent } from './logic';

export type RecipientsSheetProps = {
  visible: boolean;
  /** Every student, by name. */
  students: readonly BroadcastStudent[];
  pickedIds: readonly string[];
  onToggle: (studentId: string) => void;
  onClose: () => void;
};

/** Share of the window the checklist may take; the search field, title and footer need the rest. */
const LIST_MAX_SHARE = 0.45;

/**
 * Recipient picker of the broadcast (07 §1.9 phone mapping: "student multi-select picker, searchable
 * modal list"; 95-sync-developer C7). The site offers a search box with a dropdown of 8 matches and removable
 * chips; on a phone the same search — by name or login, in any keyboard layout — filters a checklist, so picked
 * students stay visible and can be unticked in place. The login stands under the names that need it
 * (`loginShownIds`) and is always spoken. Enter ticks the one it has found, never takes a tick away (`recipientOfEnter`) and empties the field for the next name. The list
 * is every student of the school, so it is virtualised; the sheet gives it a bounded height.
 */
export function RecipientsSheet({ visible, students, pickedIds, onToggle, onClose }: RecipientsSheetProps) {
  const styles = useStyles();
  const theme = useTheme();
  const window = useWindowDimensions();
  const { dict, m } = useI18n();
  const t = dict.planner.devPanel.broadcast;
  const [query, setQuery] = useState('');
  const matches = filterRecipients(students, query);
  const picked = new Set(pickedIds);
  const withLogin = loginShownIds(students, query);
  const entered = recipientOfEnter(matches, query, picked);
  // As tall as the whole school's rows inside the cap, whatever is typed: with a short result the sheet would fall, and the
  // search field under the finger with it.
  const rowStride = theme.sizes.minTouch + theme.space.xs;
  const contentHeight = students.length * rowStride + loginShownIds(students, '').size * theme.space.lg;
  const listHeight = Math.min(contentHeight, Math.round(window.height * LIST_MAX_SHARE));

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={() => setQuery('')}
      closeLabel={m.common.actions.close}
      title={m.developer.broadcast.pickStudents}
      // The checklist scrolls by itself (FlashList), not the sheet.
      scroll={false}
      // Without a ScrollView the body must shrink itself, or it overflows under the footer in a short window.
      contentStyle={styles.shrink}
      footer={
        <View style={styles.footer}>
          {/* «Выбрано: 2»; with nobody picked there is nothing to say. */}
          <Text variant="small" color="textMuted" style={styles.counter} testID="recipients-sheet-count">
            {pickedIds.length > 0 ? format(t.picked, { n: pickedIds.length }) : ''}
          </Text>
          <Button label={m.common.actions.done} onPress={onClose} testID="recipients-sheet-done" />
        </View>
      }
      testID="recipients-sheet"
    >
      <View style={styles.content}>
        <TextField
          value={query}
          onChangeText={setQuery}
          placeholder={t.searchPlaceholder}
          accessibilityLabel={t.searchAria}
          autoCorrect={false}
          // A login is typed as often as a name.
          autoCapitalize="none"
          returnKeyType="search"
          // Nobody to tick: the keyboard goes, and the list is seen.
          submitBehavior={entered ? 'submit' : 'blurAndSubmit'}
          onSubmitEditing={() => {
            if (!entered) return;
            onToggle(entered.id);
            // For the next name.
            setQuery('');
          }}
          left={<Icon name="search" size={theme.sizes.icon.md} color="textMuted" />}
          testID="recipients-search"
        />
        {/* The height is only preferred: in a short window the list gives way (down to one row) to the footer. */}
        <View accessibilityRole={matches.length > 0 ? 'list' : undefined} style={[styles.shrink, { height: listHeight, minHeight: Math.min(listHeight, rowStride) }]}>
          {matches.length === 0 ? (
            <EmptyState variant="plain" title={dict.planner.common.nobodyFound} testID="recipients-empty" />
          ) : (
            <FlashList
              data={matches}
              keyExtractor={(student) => student.id}
              renderItem={({ item }) => (
                <View style={styles.item}>
                  <CheckRow
                    label={item.name}
                    description={withLogin.has(item.id) ? item.login : undefined}
                    accessibilityLabel={`${item.name}, ${item.login}`}
                    checked={picked.has(item.id)}
                    onChange={() => onToggle(item.id)}
                    testID={`recipient-${item.id}`}
                  />
                </View>
              )}
              // The ticks live outside the rows.
              extraData={[pickedIds, query]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              testID="recipients-list"
            />
          )}
        </View>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  content: { flexShrink: 1, minHeight: 0, gap: t.space.md, paddingTop: t.space.xs },
  shrink: { flexShrink: 1, minHeight: 0 },
  item: { paddingBottom: t.space.xs },
  footer: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  counter: { flex: 1 },
}));
