import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { LessonItemDto, StoredFileRef } from '@/api/types';
import { MathContent } from '@/components/math';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Text } from '@/ui';

import { statementPlace } from './sync-model';

/** Where the statement is. `reading` — it is being found out whether the topic has a tasks PDF; `unknown` — that could not be read, and nothing is claimed. */
export type LessonStatementPlace = { place: 'text' } | { place: 'pdf'; file: StoredFileRef } | { place: 'none' | 'reading' | 'unknown' };

/**
 * The statement of a number on a lesson (102 · 1.7). A lesson does not say whether the topic has a tasks PDF, and «Условия пока нет» over one that has would be
 * untrue: of a number without a statement the page of that number is read — its entry in the cache, and nothing for all the others.
 */
export function useLessonStatement(item: Pick<LessonItemDto, 'number' | 'homeworkNumberId' | 'conditionLatex'>): LessonStatementPlace {
  const api = useApi();
  const isWritten = statementPlace({ conditionLatex: item.conditionLatex, topicTasksFile: null }) === 'text';
  const detail = useQuery({
    queryKey: qk('studentStudy', 'getNumberDetail', item.number),
    queryFn: () => api.studentStudy.getNumberDetail(item.number),
    enabled: !isWritten,
  });
  if (isWritten) return { place: 'text' };
  // By its label the server finds the first number of that name: one of another topic says nothing of this one.
  const topic = detail.data?.number.id === item.homeworkNumberId ? detail.data.topic : null;
  if (!topic) return { place: detail.isLoading ? 'reading' : 'unknown' };
  return topic.tasksFile ? { place: 'pdf', file: topic.tasksFile } : { place: 'none' };
}

export type LessonStatementProps = {
  item: Pick<LessonItemDto, 'number' | 'conditionLatex'>;
  statement: LessonStatementPlace;
  /** The number is his move: then the teacher is asked, he is right here. */
  asks: boolean;
};

/** The statement itself, the row that opens the PDF — as in a homework —, or the one line in its very place. */
export function LessonStatement({ item, statement, asks }: LessonStatementProps) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  const t = dict.student.numberCard;
  switch (statement.place) {
    case 'text':
      return <MathContent value={item.conditionLatex ?? ''} size={theme.tablet ? 'large' : 'normal'} testID={`lesson-condition-${item.number}`} />;
    case 'pdf': {
      const text = format(t.conditionInPdf, { link: t.conditionPdfLink });
      return (
        <PressableScale
          accessibilityRole="link"
          accessibilityLabel={text}
          onPress={() => navigation.openFiles([statement.file], { title: t.conditionPdfLink })}
          pressedStyle={styles.pressed}
          scaleTo={1}
          style={styles.pdf}
          testID={`lesson-condition-pdf-${item.number}`}
        >
          <Icon name="file" size={theme.sizes.icon.sm} color="accentSolid" />
          <Text variant="link" color="accentSolid" style={styles.pdfText}>
            {text}
          </Text>
        </PressableScale>
      );
    }
    case 'none':
      return (
        <Text variant="small" color="label" testID={`lesson-no-condition-${item.number}`}>
          {asks ? m.common.math.noStatementStudent : m.common.math.noStatementCalm}
        </Text>
      );
    default:
      return null;
  }
}

const useStyles = makeStyles((t) => ({
  pdf: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, minHeight: t.sizes.minTouch, alignSelf: 'flex-start' },
  pdfText: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
}));
