import { View } from 'react-native';

import type { StudentHomeworkNumberDto } from '@/api/types';
import { MathContent } from '@/components/math';
import { NumberStatusMark } from '@/components/numbers';
import { RetryWaitLine } from '@/components/retry-wait';
import { isCharCounterVisible } from '@/domain/char-counter';
import { homeworkStatusLabel } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { makeStyles, useTheme } from '@/theme';
import { Card, CharCounter, Icon, Notice, PressableScale, Text, TextArea, TextButton, useInsideSurface } from '@/ui';

import { useNoteEditor } from '../study/use-note-editor';
import { conditionInPdf } from './sync-model';

export type HomeworkNumberCardProps = {
  number: StudentHomeworkNumberDto;
  /** false only when the server has no notes column. */
  notesEnabled: boolean;
  /** `limits.noteMaxLength` (240). */
  noteMaxLength: number;
  /** The card «Перерешать № N» has just scrolled to: accent ring for a moment. */
  highlighted: boolean;
  /** The number's topic, named under it when the homework has two or more topics (93-sync-student §2.5 item 5). */
  topicTitle?: string | null;
};

/**
 * One problem of a homework (docs/spec/03-student-homework-lesson.md §1 H2.c): the number with its
 * read-only status mark (a label only for «не решено»), the statement and the student's own note with
 * autosave — a field with one name, no placeholder. A number without a statement whose topic has a tasks
 * PDF offers «Условие — в PDF заданий темы», which opens it (93-sync-student §2.5 item 6). How the marks are
 * set is the screen's one hint, not the card's (item 4). The reference answer is never
 * sent to a student. The note uses the same editor as the number screen (the site renders both with one
 * component): a refused save stays unsaved and is sent again on blur, on «Повторить» and when the card
 * goes away; saves are sent one at a time.
 */
export function HomeworkNumberCard({ number, notesEnabled, noteMaxLength, highlighted, topicTitle }: HomeworkNumberCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  const t = dict.student.numberCard;
  // In a tablet panel this card is a soft panel itself: a statement on a second one would only be pushed off the edge.
  const nested = useInsideSurface();
  const note = useNoteEditor(number.homeworkNumberId, number.note, t.noteSaveFailed);
  // The server's wait is the editor's own gate (a duration: a clock set back does not lengthen it), so
  // «Повторить» appears exactly when it can send.
  const wait = note.error ? note.waitSeconds : 0;
  // No statement but the topic's tasks PDF holds it; with no file there is no phrase at all.
  const tasksFile = conditionInPdf(number) ? number.topicTasksFile : null;
  const conditionInPdfText = format(t.conditionInPdf, { link: t.conditionPdfLink });

  const statusLine =
    note.status === 'saving'
      ? t.saving
      : note.status === 'queued'
        ? m.student.note.queued
        : note.status === 'retrying'
          ? m.student.note.retrying
          : note.status === 'saved'
            ? t.saved
            : null;

  return (
    <Card selected={highlighted} style={styles.card} testID={`number-card-${number.number}`}>
      {note.error ? (
        // The notice holds the server's text only, so its live region speaks it once; the countdown is a
        // plain line under it (a live region around a countdown makes TalkBack read every tick).
        <Notice
          tone="error"
          text={note.error.message}
          action={
            // Never sent again by itself: the student decides, and only once a rate-limit wait is over.
            wait > 0 ? undefined : (
              <TextButton
                label={m.common.actions.retry}
                accessibilityLabel={format(m.studentWork.homework.noteRetryA11y, { number: number.number })}
                tone="danger"
                onPress={note.retry}
                testID={`number-note-retry-${number.number}`}
              />
            )
          }
          testID={`number-note-error-${number.number}`}
        />
      ) : null}
      {note.error ? <RetryWaitLine seconds={wait} testID={`number-note-wait-${number.number}`} /> : null}

      <View style={styles.head}>
        <View style={styles.title}>
          <Text
            variant="sectionTitle"
            tabular
            accessibilityRole="header"
            accessibilityLabel={[format(dict.common.numberSign, { n: number.number }), homeworkStatusLabel(number.status, dict), topicTitle]
              .filter(Boolean)
              .join(', ')}
          >
            {number.number}
          </Text>
          {topicTitle ? (
            <Text variant="small" color="textMuted" numberOfLines={1} importantForAccessibility="no" accessibilityElementsHidden testID={`number-topic-${number.number}`}>
              {topicTitle}
            </Text>
          ) : null}
        </View>
        {/* The status is read-only for a student: it is set by the check or by the teacher. */}
        <NumberStatusMark status={number.status} />
      </View>

      {number.conditionLatex?.trim() ? (
        // `MathContent` draws the soft panel of a statement itself.
        <MathContent value={number.conditionLatex} variant={nested ? 'bare' : 'card'} testID={`number-condition-${number.number}`} />
      ) : tasksFile ? (
        <PressableScale
          accessibilityRole="link"
          accessibilityLabel={conditionInPdfText}
          onPress={() => navigation.openFiles([tasksFile], { title: t.conditionPdfLink })}
          pressedStyle={styles.pressed}
          scaleTo={1}
          style={styles.pdf}
          testID={`number-condition-pdf-${number.number}`}
        >
          <Icon name="file" size={theme.sizes.icon.sm} color="accentSolid" />
          <Text variant="link" color="accentSolid" style={styles.pdfText}>
            {conditionInPdfText}
          </Text>
        </PressableScale>
      ) : null}

      {notesEnabled && !note.disabledByServer ? (
        <TextArea
          variant="note"
          label={t.note}
          // The save state stands beside the «230 / 240» counter, as on the site: an explicit aside replaces
          // the field's own counter (94 R14), and «Сохранено» stays until the next keystroke.
          labelAside={
            statusLine ? (
              <View style={styles.noteAside}>
                {isCharCounterVisible(note.text.length, noteMaxLength) ? <CharCounter length={note.text.length} max={noteMaxLength} /> : null}
                <Text variant="captionMedium" accessibilityLiveRegion="polite" testID={`number-note-status-${number.number}`}>
                  {statusLine}
                </Text>
              </View>
            ) : undefined
          }
          value={note.text}
          onChangeText={note.onChangeText}
          onBlur={note.flush}
          maxLength={noteMaxLength}
          accessibilityLabel={format(t.noteAria, { number: number.number })}
          testID={`number-note-${number.number}`}
        />
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  title: { flex: 1, minWidth: 0 },
  pdf: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, minHeight: t.sizes.minTouch, alignSelf: 'flex-start' },
  pdfText: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  noteAside: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
}));
