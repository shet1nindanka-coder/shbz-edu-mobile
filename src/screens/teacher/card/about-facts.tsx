import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { StudentOverviewDto } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';

import { AboutDiscipline } from './about-discipline';
import { AboutLevel } from './about-level';
import { daysAtSchool } from './about-logic';
import { AboutTopics } from './about-topics';
import { AboutWeak } from './about-weak';
import type { AboutReads } from './use-about-reads';

export type AboutFactsProps = {
  studentId: string;
  studentName: string;
  overview: StudentOverviewDto;
  /** What the other pages of the card know of him; the page does not wait for it. */
  reads: AboutReads;
  /** «Сейчас» of "N days ago", in ms. */
  now: number;
  /** A tablet lays the four blocks out in two columns. */
  columns: boolean;
  /** A topic of «Не решено» was pressed: its numbers are chosen on «Выдать». */
  onUnsolvedTopic: (topicId: string) => void;
  /** Ends the page: the second column of a tablet, or the one column of a phone. */
  tail?: ReactNode;
};

/**
 * The four blocks of «Об ученике» (the site's `StudentOverviewView`). Everything is counted from data — no AI here; the summary in
 * words is the portrait card above. The next numbers are never named (owner decision 01.12.2026), and there
 * is no «Разборы последних ошибок» block.
 *
 * SPEC-GAP: the site's order is «что решает сейчас», level, mistakes, discipline. A teacher opens this page while a parent waits on the
 * phone, and what is asked — does he do his homework, does he come, where does he fail — was the last block, under the dock (Анна,
 * Игорь). So discipline stands first and the mistakes before the pace; on a tablet the two are the tops of the columns.
 */
export function AboutFacts({ studentId, studentName, overview, reads, now, columns, onUnsolvedTopic, tail }: AboutFactsProps) {
  const styles = useStyles();
  const { zone } = useI18n();
  const { current, level, weak, discipline } = overview;
  const assignments = reads.assignments ?? undefined;
  const createdAt = reads.student?.createdAt;
  const first = <AboutDiscipline studentId={studentId} discipline={discipline} assignments={assignments} createdAt={createdAt} now={now} />;
  const topics = <AboutTopics studentId={studentId} studentName={studentName} current={current} lessons={reads.lessons} assignments={assignments} now={now} />;
  const mistakes = <AboutWeak weak={weak} isNew={daysAtSchool(createdAt, now, zone) !== null} assignments={reads.assignments} topics={reads.topics} now={now} onUnsolvedTopic={onUnsolvedTopic} />;
  const pace = <AboutLevel level={level} topics={current.topics} createdAt={createdAt} />;
  if (!columns) {
    return (
      <View style={styles.stack} testID="about-facts">
        {first}
        {topics}
        {mistakes}
        {pace}
        {tail}
      </View>
    );
  }
  return (
    <View style={styles.columns} testID="about-facts">
      <View style={styles.column}>
        {first}
        {topics}
      </View>
      <View style={styles.column}>
        {mistakes}
        {pace}
        {tail}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space.block },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.block },
  column: { flex: 1, minWidth: 0, gap: t.space.block },
}));
