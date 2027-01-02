import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { LessonTargetChooser } from '@/api/types';
import { useListPage } from '@/components/list-portions';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { format } from '@/lib/i18n';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Button, Icon, ListCard, ListRow, LoadingState, Notice, Screen, Segmented, Text, TextField, accessibilityLabelOf, useWideTablet } from '@/ui';

import { PartFailure } from '../shared/part-failure';
import { TARGET_SEARCH_DELAY_MS, targetQuery, type TargetState } from './new-lesson-logic';

/** Whom an individual lesson is for: the only target since groups are gone (the site: `?studentId=`). */
export type LessonTarget = { studentId: string };

export type TargetChooserProps = {
  /** Header of the screen. */
  header: ReactNode;
  /** What the search field says while it is empty: whom the choice is for («Кому ДЗ — имя или логин»). */
  searchPlaceholder: string;
  /** The same for a screen reader, when the field has room only for a shorter wording. */
  searchLabel?: string;
  screenTestID: string;
  /** Prefix of the test ids: `-search`, `-scope`, `-list`, `-student-{id}` … */
  testID: string;
  onPick: (target: LessonTarget) => void;
  /** «Продолжить: Вера Гришина» (`BegunCard`): between the search and the students, while nobody is searched for. */
  begun?: ReactNode;
};

/**
 * The student chooser of «Новое занятие» and «Новое ДЗ» (93-sync-lessons §2.5.2, 97-sync-staff §2.3, §2.6). Nothing names the list from
 * above: whom the choice is for is said by the field. The students of the platform, scaled the site's way — the teacher's «Избранные» first, «Все ученики» on the second tab, anyone found by name or
 * login; 30 at a time with «Показать ещё». A developer has no favorites and sees everyone. The search and the tabs stay
 * when a list does not come: the reason stands in the place of the list. A tablet on its side has the students in two columns, line by line,
 * and the tabs beside the field.
 */
export function TargetChooser({ header, searchPlaceholder, searchLabel = searchPlaceholder, screenTestID, testID, onPick, begun }: TargetChooserProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict, m } = useI18n();
  const s = dict.students.scope;
  const [state, setState] = useState<TargetState>({ scope: null, q: '', show: null });
  const [typed, setTyped] = useState('');

  // The server searches: ask it once typing pauses, not on every letter.
  useEffect(() => {
    const timer = setTimeout(() => setState((prev) => (prev.q === typed ? prev : { ...prev, q: typed, show: null })), TARGET_SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const query = targetQuery(state);
  const targets = useQuery({
    queryKey: qk('planner', 'getLessonTargets', query),
    queryFn: () => api.planner.getLessonTargets(query),
    placeholderData: keepPreviousData,
  });
  const portion = useListPage(targets, `${query.scope ?? ''}|${query.q ?? ''}`);
  // What was asked for did not come — nor will it while the device is offline: the previous rows are not its answer.
  const failure = loadFailureOf(targets);
  const data = portion.switching && failure ? undefined : portion.page;
  // The tabs carry the numbers of the last answer.
  const [last, setLast] = useState<Pick<LessonTargetChooser, 'counts' | 'scope'> | null>(null);
  if (data && (data.counts !== last?.counts || data.scope !== last.scope)) setLast({ counts: data.counts, scope: data.scope });
  const { refreshing, refresh } = usePullRefresh([targets]);
  // The width of the solo and open forms of the same screen: the header (title, kind switch, round buttons)
  // keeps its place when the kind is switched.
  const column = theme.tablet ? 'full' : undefined;
  // On an iPad on its side one list of a phone was a metre wide: the star stood a hand away from its name.
  const wide = useWideTablet();
  const columns = wide ? 2 : 1;

  const noList = failure ? (
    <LoadFailure query={targets} testID={`${testID}-error`} />
  ) : (
    <LoadingState variant="list" count={6} accessibilityLabel={m.common.a11y.loading} testID={`${testID}-loading`} />
  );
  if (!last) {
    return (
      <Screen testID={screenTestID} header={header} maxWidth={column}>
        {noList}
      </Screen>
    );
  }

  const stale = data && !portion.growFailure ? refreshFailureOf(targets) : null;
  const searching = state.q.trim() !== '';
  // Tabs only for a teacher with favorites to switch between (a developer is always answered "all").
  const showTabs = last.counts.favorites > 0 && !searching;
  const begunCard = searching || typed.trim() !== '' ? null : begun;

  return (
    <Screen testID={screenTestID} header={header} onRefresh={refresh} refreshing={refreshing} maxWidth={column}>
      {stale ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID={`${testID}-refresh-error`} /> : null}
      <View style={wide ? styles.bar : styles.stack}>
        <View style={wide ? styles.field : null}>
          <TextField
            value={typed}
            onChangeText={setTyped}
            placeholder={searchPlaceholder}
            accessibilityLabel={searchLabel}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            left={<Icon name="search" size={theme.sizes.icon.md} color="textMuted" />}
            testID={`${testID}-search`}
          />
        </View>
        {wide ? null : begunCard}
        {showTabs ? (
          <Segmented
            fill={!wide}
            accessibilityLabel={dict.students.toolbar.panelTitle}
            options={[
              { value: 'favorites', label: format(m.common.statuses.groupCount, { label: s.favorites, n: last.counts.favorites }) },
              { value: 'all', label: format(m.common.statuses.groupCount, { label: s.all, n: last.counts.all }) },
            ]}
            value={state.scope ?? last.scope}
            onChange={(scope) => setState((prev) => ({ ...prev, scope, show: null }))}
            testID={`${testID}-scope`}
          />
        ) : null}
      </View>
      {wide ? begunCard : null}
      {!data ? (
        noList
      ) : (
        // The students of the last search, pale until those of this one are here: as in «Ученики».
        <View style={[styles.section, portion.switching ? styles.stale : null]} testID={`${testID}-list`}>
          {data.students.length > 0 ? (
            <ListCard>
              {linesOf(data.students, columns).map((line, index, lines) => (
                <View key={line[0]?.id} style={wide ? styles.line : null}>
                  {line.map((student) => (
                    <View key={student.id} style={wide ? styles.cell : null}>
                      <ListRow
                        title={student.name}
                        // The one caption a student may have here: two of one full name are told apart by the login.
                        subtitle={student.login ?? undefined}
                        accessibilityLabel={accessibilityLabelOf([student.name, student.login, student.favorite ? s.favorites : null])}
                        left={<Avatar name={student.name} tone="neutral" />}
                        // The star of «Ученики»: the same shape, colour and size, so a favourite reads the same on both screens.
                        right={student.favorite ? <Icon name="star" filled size={theme.sizes.icon.md} tint={theme.colors.yellowSolid} /> : undefined}
                        divider={index < lines.length - 1}
                        inset={wide ? 0 : undefined}
                        style={styles.row}
                        onPress={() => onPick({ studentId: student.id })}
                        testID={`${testID}-student-${student.id}`}
                      />
                    </View>
                  ))}
                  {/* A line of one: his cell stays a half. */}
                  {line.length < columns ? <View style={styles.cell} /> : null}
                </View>
              ))}
            </ListCard>
          ) : (
            <Text variant="small" color="textMuted" style={styles.note} testID={`${testID}-empty`}>
              {searching ? s.notFoundTitle : m.planner.lessonNew.noStudents}
            </Text>
          )}
          {portion.growFailure ? (
            <PartFailure error={portion.growFailure.error} onRetry={() => void targets.refetch()} testID={`${testID}-more-error`} />
          ) : data.nextShow !== null || portion.growing ? (
            <>
              <Text variant="small" color="textMuted" style={styles.note}>
                {format(s.shownOf, { shown: data.students.length, total: data.total })}
              </Text>
              <Button
                variant="outline"
                label={s.showMore}
                loading={portion.growing}
                onPress={() => setState((prev) => ({ ...prev, show: data.nextShow }))}
                testID={`${testID}-more`}
              />
            </>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

/** Line by line: the alphabet goes left, right, and on to the next line. */
function linesOf<T>(items: readonly T[], columns: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / columns) }, (_, line) => items.slice(line * columns, (line + 1) * columns));
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space.block },
  bar: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
  field: { flex: 1, minWidth: 0 },
  line: { flexDirection: 'row', gap: t.space.xl, paddingHorizontal: t.space.card },
  cell: { flex: 1, minWidth: 0 },
  // As high as its neighbour with a login under the name: one hairline.
  row: { flexGrow: 1 },
  section: { gap: t.space.sm },
  stale: { opacity: 0.55 },
  note: { paddingHorizontal: t.space.card },
}));
