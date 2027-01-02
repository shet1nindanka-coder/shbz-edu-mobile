import { FlashList } from '@shopify/flash-list';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { qk, useApi } from '@/api';
import type { LessonTargetChooser } from '@/api/types';
import { useListPage } from '@/components/list-portions';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { format, plural, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, BottomSheet, Button, CheckRow, EmptyState, Icon, LoadingState, Segmented, Text, TextField, accessibilityLabelOf } from '@/ui';

import { TARGET_SEARCH_DELAY_MS, targetQuery, type TargetState } from '../lessons/new-lesson-logic';
import type { AddedStudent } from '../shared/begun-forms';
import { PartFailure } from '../shared/part-failure';
import { MAX_DRAFT_STUDENTS, rowsOfSheet, studentOfEnter, topOfSheet } from './draft-students';

export type DraftStudentsSheetProps = {
  visible: boolean;
  /** Who gets the homework now. A press changes it at once: closed in any way, the sheet loses nothing. */
  ticked: readonly AddedStudent[];
  onToggle: (student: AddedStudent, checked: boolean) => void;
  onClose: () => void;
};

/** Share of the window the list may take; the title, the search, the tabs and the footer need the rest (`RecipientsSheet`). */
const LIST_MAX_SHARE = 0.45;

const FRESH: TargetState = { scope: null, q: '', show: null };

/** Who stands first, and over which list: null — the sheet has not been opened yet. */
type Top = { of: string | null; students: readonly AddedStudent[] };
const NO_TOP: Top = { of: null, students: [] };

/**
 * «Кому ДЗ» ([MOBILE], 102 · 2.1): the same homework for more than one student. The students of the chooser of «Новое ДЗ», asked for and found in the
 * same way — «Избранные / Все ученики», a search of the whole school, portions of thirty —, as rows with a tick. Whoever is ticked when the list comes stands first, and
 * then no row moves under the finger that ticks. At thirty the others wait and the footer says why.
 */
export function DraftStudentsSheet({ visible, ticked, onToggle, onClose }: DraftStudentsSheetProps) {
  const styles = useStyles();
  const theme = useTheme();
  const window = useWindowDimensions();
  const api = useApi();
  const { dict, m, locale } = useI18n();
  const s = dict.students.scope;
  const [state, setState] = useState<TargetState>(FRESH);
  const [typed, setTyped] = useState('');

  // The server searches: ask it once typing pauses, not on every letter.
  const ask = (q: string) => setState((prev) => (prev.q === q ? prev : { ...prev, q, show: null }));
  useEffect(() => {
    const timer = setTimeout(() => ask(typed), TARGET_SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const query = targetQuery(state);
  const targets = useQuery({
    queryKey: qk('planner', 'getLessonTargets', query),
    queryFn: () => api.planner.getLessonTargets(query),
    enabled: visible,
    placeholderData: keepPreviousData,
  });
  const portion = useListPage(targets, `${query.scope ?? ''}|${query.q ?? ''}`);
  // What was asked for did not come — nor will it while the device is offline: the previous rows are not its answer.
  const failure = loadFailureOf(targets);
  const data = portion.switching && failure ? undefined : portion.page;
  // The tabs and the height of the list are those of the last answer: with a short result the field would fall from under the finger.
  const [last, setLast] = useState<Pick<LessonTargetChooser, 'counts' | 'scope'> | null>(null);
  if (data && (data.counts !== last?.counts || data.scope !== last.scope)) setLast({ counts: data.counts, scope: data.scope });

  const [top, setTop] = useState(NO_TOP);
  if (visible && data && top.of !== portion.question) setTop({ of: portion.question, students: topOfSheet(top.students, ticked) });

  const searching = state.q.trim() !== '';
  const rows = data ? rowsOfSheet(top.students, data.students, searching) : [];
  const tickedIds = new Set(ticked.map(({ id }) => id));
  const full = ticked.length >= MAX_DRAFT_STUDENTS;
  const entered = data && typed.trim() !== '' && state.q === typed && !portion.switching ? studentOfEnter(data.students, ticked) : null;

  // Tabs only for a teacher with favorites to switch between, as in the chooser.
  const hasTabs = (last?.counts.favorites ?? 0) > 0;
  const tabsHeight = theme.sizes.minTouch + theme.space.md;
  const rowStride = theme.sizes.avatarSm + 2 * (theme.space.md + theme.borders.interactive) + theme.space.xs;
  const highest = Math.round(window.height * LIST_MAX_SHARE);
  // A search has no tabs: their room goes to the list, and nothing over it moves.
  const listHeight = Math.min((last?.counts.all ?? Infinity) * rowStride, highest) + (hasTabs && searching ? tabsHeight : 0);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={() => {
        setTyped('');
        setState(FRESH);
        setTop(NO_TOP);
      }}
      closeLabel={m.common.actions.close}
      title={m.planner.draftNew.who}
      // The list scrolls by itself (FlashList), not the sheet.
      scroll={false}
      // Without a ScrollView the body must shrink itself, or it overflows under the footer in a short window.
      contentStyle={styles.shrink}
      footer={
        <View style={styles.footer}>
          <Text variant="small" color="textMuted" style={styles.counter} testID="draft-students-count">
            {full
              ? format(dict.apiPlanner.homeworkPlans.tooManyStudents, { max: MAX_DRAFT_STUDENTS })
              : ticked.length > 0
                ? plural(locale, ticked.length, dict.planner.common.studentForms)
                : ''}
          </Text>
          <Button label={m.common.actions.done} onPress={onClose} testID="draft-students-done" />
        </View>
      }
      testID="draft-students-sheet"
    >
      <View style={styles.content}>
        <TextField
          value={typed}
          onChangeText={setTyped}
          placeholder={m.planner.draftNew.nameOrLogin}
          accessibilityLabel={m.planner.draftNew.nameOrLogin}
          autoCorrect={false}
          // A login is typed as often as a name.
          autoCapitalize="none"
          returnKeyType="search"
          // Nobody to tick: the keyboard goes, and the list is seen.
          submitBehavior={entered ? 'submit' : 'blurAndSubmit'}
          onSubmitEditing={() => {
            if (!entered) {
              ask(typed);
              return;
            }
            onToggle(entered, true);
            // For the next name.
            setTyped('');
          }}
          left={<Icon name="search" size={theme.sizes.icon.md} color="textMuted" />}
          testID="draft-students-search"
        />
        {last && hasTabs && !searching ? (
          <Segmented
            fill
            accessibilityLabel={dict.students.toolbar.panelTitle}
            options={[
              { value: 'favorites', label: format(m.common.statuses.groupCount, { label: s.favorites, n: last.counts.favorites }) },
              { value: 'all', label: format(m.common.statuses.groupCount, { label: s.all, n: last.counts.all }) },
            ]}
            value={state.scope ?? last.scope}
            onChange={(scope) => setState((prev) => ({ ...prev, scope, show: null }))}
            testID="draft-students-scope"
          />
        ) : null}
        {/* The height is only preferred: in a short window the list gives way (down to one row) to the footer. */}
        <View accessibilityRole={rows.length > 0 ? 'list' : undefined} style={[styles.shrink, { height: listHeight, minHeight: Math.min(listHeight, rowStride) }, portion.switching ? styles.stale : null]}>
          {!data ? (
            failure ? (
              <LoadFailure query={targets} testID="draft-students-error" />
            ) : (
              <LoadingState variant="list" count={4} accessibilityLabel={m.common.a11y.loading} testID="draft-students-loading" />
            )
          ) : rows.length === 0 ? (
            <EmptyState variant="plain" title={searching ? s.notFoundTitle : m.planner.lessonNew.noStudents} testID="draft-students-empty" />
          ) : (
            <FlashList
              data={rows}
              keyExtractor={(student) => student.id}
              renderItem={({ item }) => {
                const checked = tickedIds.has(item.id);
                return (
                  <View style={styles.item}>
                    <CheckRow
                      left={<Avatar name={item.name} tone="neutral" />}
                      label={item.name}
                      // Two of one full name are told apart by the login.
                      description={item.login ?? undefined}
                      accessibilityLabel={accessibilityLabelOf([item.name, item.login])}
                      checked={checked}
                      disabled={full && !checked}
                      onChange={(next) => onToggle(item, next)}
                      testID={`draft-students-${item.id}`}
                    />
                  </View>
                );
              }}
              // The ticks live outside the rows.
              extraData={[ticked, full]}
              ListFooterComponent={
                portion.growFailure ? (
                  <PartFailure error={portion.growFailure.error} onRetry={() => void targets.refetch()} testID="draft-students-more-error" />
                ) : data.nextShow !== null || portion.growing ? (
                  <Button
                    variant="outline"
                    label={s.showMore}
                    loading={portion.growing}
                    onPress={() => setState((prev) => ({ ...prev, show: data.nextShow }))}
                    testID="draft-students-more"
                  />
                ) : null
              }
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              testID="draft-students-list"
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
  // The students of the last question, pale until those of this one are here.
  stale: { opacity: 0.55 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  counter: { flex: 1 },
}));
