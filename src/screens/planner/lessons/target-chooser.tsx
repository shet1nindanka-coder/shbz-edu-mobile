import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import { LoadFailure, isWaitingForNetwork, refreshFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { format } from '@/lib/i18n';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Button, Icon, ListCard, ListRow, LoadingState, Notice, Screen, SectionCaption, Segmented, Text, TextField, accessibilityLabelOf } from '@/ui';

import { TARGET_SEARCH_DELAY_MS, targetQuery, type TargetState } from './new-lesson-logic';

/** Whom an individual lesson is for: the only target since groups are gone (the site: `?studentId=`). */
export type LessonTarget = { studentId: string };

export type TargetChooserProps = {
  /** Header of the screen. */
  header: ReactNode;
  onPick: (target: LessonTarget) => void;
};

/**
 * «Выберите ученика» (docs/spec/05-teacher-lessons-plans.md §1.2.a, 93-sync-lessons §2.5.2): the students of the platform, scaled
 * the site's way — the teacher's «Избранные» first, «Все ученики» on the second tab, anyone found by name or
 * login; 30 at a time with «Показать ещё». A developer has no favorites and sees everyone.
 */
export function TargetChooser({ header, onPick }: TargetChooserProps) {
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
  const data = targets.data;
  const { refreshing, refresh } = usePullRefresh([targets]);
  // The width of the solo and open forms of the same screen: the header (title, kind switch, round buttons)
  // keeps its place when the kind is switched.
  const column = theme.tablet ? 'full' : undefined;

  if (!data) {
    return (
      <Screen testID="planner-lesson-new-screen" header={header} maxWidth={column}>
        {targets.isError || isWaitingForNetwork(targets) ? (
          <LoadFailure query={targets} testID="lesson-targets-error" />
        ) : (
          <LoadingState variant="list" count={6} accessibilityLabel={m.common.a11y.loading} testID="lesson-targets-loading" />
        )}
      </Screen>
    );
  }

  const stale = refreshFailureOf(targets);
  const searching = state.q.trim() !== '';
  // Tabs only for a teacher with favorites to switch between (a developer is always answered "all").
  const showTabs = data.counts.favorites > 0 && !searching;

  return (
    <Screen testID="planner-lesson-new-screen" header={header} onRefresh={refresh} refreshing={refreshing} maxWidth={column}>
      {stale ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="lesson-targets-refresh-error" /> : null}
      <TextField
        value={typed}
        onChangeText={setTyped}
        placeholder={s.searchPlaceholder}
        accessibilityLabel={s.searchAria}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        left={<Icon name="search" size={theme.sizes.icon.md} color="textMuted" />}
        testID="lesson-targets-search"
      />
      {showTabs ? (
        <Segmented
          fill
          accessibilityLabel={s.tabsAria}
          options={[
            { value: 'favorites', label: format(s.tabWithCount, { label: s.favorites, n: data.counts.favorites }) },
            { value: 'all', label: format(s.tabWithCount, { label: s.all, n: data.counts.all }) },
          ]}
          value={data.scope}
          onChange={(scope) => setState((prev) => ({ ...prev, scope, show: null }))}
          testID="lesson-targets-scope"
        />
      ) : null}
      <View style={styles.section} testID="lesson-targets-list">
        <SectionCaption>{dict.planner.lessonNew.forStudent}</SectionCaption>
        {data.students.length > 0 ? (
          <ListCard>
            {data.students.map((student, index) => (
              <ListRow
                key={student.id}
                title={student.name}
                // The one caption a student may have here: two of one full name are told apart by the login.
                subtitle={student.login ?? undefined}
                accessibilityLabel={accessibilityLabelOf([student.name, student.login, student.favorite ? s.favorites : null])}
                left={<Avatar name={student.name} tone="neutral" />}
                right={student.favorite ? <Icon name="star" size={theme.sizes.icon.sm} color="textMuted" /> : undefined}
                divider={index < data.students.length - 1}
                onPress={() => onPick({ studentId: student.id })}
                testID={`lesson-target-student-${student.id}`}
              />
            ))}
          </ListCard>
        ) : (
          <Text variant="small" color="textMuted" style={styles.note} testID="lesson-targets-empty">
            {searching ? s.notFoundTitle : m.planner.lessonNew.noStudents}
          </Text>
        )}
        {data.nextShow !== null ? (
          <>
            <Text variant="small" color="textMuted" style={styles.note}>
              {format(s.shownOf, { shown: data.students.length, total: data.total })}
            </Text>
            <Button
              variant="outline"
              label={s.showMore}
              loading={targets.isFetching}
              onPress={() => setState((prev) => ({ ...prev, show: data.nextShow }))}
              testID="lesson-targets-more"
            />
          </>
        ) : null}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space.sm },
  note: { paddingHorizontal: t.space.card },
}));
