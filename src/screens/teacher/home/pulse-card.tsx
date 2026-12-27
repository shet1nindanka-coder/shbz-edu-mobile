import { View } from 'react-native';

import type { TeacherHomeSummary } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Icon, ListCard, ListCardTitle, ListRow, SectionCard, STATUS_ICONS, Text, TextButton } from '@/ui';

import { useShowAllStudents } from '../students/list-memory';
import { pulseRest, pulseRowView } from './overview-model';
import { PairRows } from './pair-rows';
import { PulseMore } from './pulse-more';

export type PulseCardProps = {
  pulse: TeacherHomeSummary['pulse'];
  now: number;
  /** «Показать ещё» is on its way: the rows stay, the button spins. */
  loading: boolean;
  /** «Показать ещё» did not arrive: said at the button, which asks again. */
  failure: { error: unknown } | null;
  onMore: () => void;
};

/**
 * «Ученики» of the overview (99 §7.2): the focus students, eight at first — «Показать ещё 1» unfolds the rest in place — and «Список
 * учеников», which opens on everybody. A tablet lays the rows in two columns inside the
 * card, in the order of reading; an odd last one leaves the right half empty. Nobody in focus yet — how to get someone there.
 */
export function PulseCard({ pulse, now, loading, failure, onMore }: PulseCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.teacherHome.pulse;
  const navigation = useAppNavigation();
  const showAll = useShowAllStudents();
  const openList = () => navigation.open({ screen: 'teacher.students' });

  if (pulse.total === 0) {
    return (
      <SectionCard title={t.title} card={{ testID: 'teacher-home-pulse' }}>
        <View style={styles.empty} testID="teacher-home-pulse-empty">
          {/* Why the list is empty is not a hint: it stays with the hints off (96 R22). */}
          <Text variant="small" color="textMuted">
            {t.empty}
          </Text>
          <TextButton label={t.addStudent} onPress={openList} testID="teacher-home-pulse-add" />
        </View>
      </SectionCard>
    );
  }

  // The cells of a tablet lie on the padding of the grid.
  const inset = theme.tablet ? 0 : undefined;
  const student = (source: TeacherHomeSummary['pulse']['rows'][number], divider: boolean) => {
    const row = pulseRowView(source, now, locale, { ...t, meta: m.teacher.home.pulseMeta, metaSr: m.teacher.home.pulseMeta }, zone, dict.students.row);
    return (
      <ListRow
        key={row.id}
        left={<Avatar name={row.name} tone="neutral" />}
        title={row.name}
        subtitle={row.meta}
        subtitleLines={2}
        right={
          // With the mark of «не решено»: a red figure alone does not say what it counts.
          row.red > 0 ? (
            <View style={styles.red}>
              <Icon name={STATUS_ICONS.RED} size={theme.sizes.icon.sm} color="redText" />
              <Text variant="bodyStrong" color="redText" tabular>
                {row.red}
              </Text>
            </View>
          ) : undefined
        }
        accessibilityLabel={[row.name, row.metaSpoken, row.redSpoken].filter(Boolean).join('. ')}
        inset={inset}
        divider={divider}
        onPress={() => navigation.open({ screen: 'teacher.student.about', studentId: row.id })}
        testID={`teacher-home-pulse-${row.id}`}
        style={theme.tablet ? styles.fill : undefined}
      />
    );
  };

  const rest = pulseRest(pulse);
  const more = rest && 'more' in rest ? <PulseMore count={rest.more} loading={loading} failure={failure} onPress={onMore} /> : null;
  // Unfolded up to the limit and still not everybody: not a hint — the others would vanish without a word.
  const part =
    rest && 'part' in rest ? (
      <Text variant="small" color="textMuted" tabular style={styles.part} testID="teacher-home-pulse-part">
        {format(t.shownPart, rest.part)}
      </Text>
    ) : null;
  const all = (
    <ListRow
      title={t.all}
      chevron
      inset={inset}
      divider={false}
      onPress={() => {
        // These rows are the favorites already: the list is asked for the others.
        showAll();
        openList();
      }}
      testID="teacher-home-pulse-all"
    />
  );

  if (theme.tablet) {
    return (
      <ListCard testID="teacher-home-pulse">
        <ListCardTitle>{t.title}</ListCardTitle>
        <View style={styles.grid}>
          <PairRows rows={pulse.rows.map((row) => ({ key: row.id, render: (divider) => student(row, divider) }))} />
          {part}
          <View style={[styles.line, styles.footer]}>
            {more ? <View style={styles.cell}>{more}</View> : null}
            <View style={styles.cell}>{all}</View>
            {more ? null : <View style={styles.cell} />}
          </View>
        </View>
      </ListCard>
    );
  }
  return (
    <ListCard testID="teacher-home-pulse">
      <ListCardTitle>{t.title}</ListCardTitle>
      {pulse.rows.map((row) => student(row, true))}
      {more || part ? <View style={styles.under}>{more ?? part}</View> : null}
      {all}
    </ListCard>
  );
}

const useStyles = makeStyles((t) => ({
  empty: { gap: t.space.xs, alignItems: 'flex-start' },
  red: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  grid: { paddingHorizontal: t.space.card },
  line: { flexDirection: 'row', gap: t.space.xl },
  cell: { flex: 1, minWidth: 0 },
  // Two cells of one line are of one height: their hairlines are one line.
  fill: { flexGrow: 1 },
  footer: { alignItems: 'center' },
  // A phone: between the rows and «Список учеников», with the hairline of a row.
  under: { paddingHorizontal: t.space.card, borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  part: { paddingVertical: t.space.md },
}));
