import { useState } from 'react';
import { View } from 'react-native';

import type { HomeworkNumberStatus, TeacherHomeworkCheckResult, TeacherHomeworkNumber } from '@/api/types';
import { ClearedMark, useClearedMark } from '@/components/cleared-mark';
import { statusLabel } from '@/components/numbers';
import { keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Text, useStatusAnnouncement, useWideTablet } from '@/ui';

import { numberWord, type MissingWord } from './review-logic';
import { ReviewStatusGroup } from './review-status-group';

export type ReviewNumberRowProps = {
  /** The number with its current colour (an in-flight mark already applied). */
  number: TeacherHomeworkNumber;
  /** Verdict of the latest finished check for this number, if it has one. */
  result: TeacherHomeworkCheckResult | undefined;
  /** Its mark is older than the AI's doubt about it: it waits, no button is lit (`numberWaits`). */
  doubt: boolean;
  /** A check has ended and has nothing about this number, and no newer photo may hold it: «на фото не нашли», «ещё не сдано». */
  missing: MissingWord;
  /** What the student asks about it (`hasQuestion`); '' — nothing. */
  question: string;
  /** This number's status request is in flight: the marks take the next press all the same. */
  saving: boolean;
  /** Status writes are cooling down after a refusal that named a wait. */
  blocked: boolean;
  /** What the server said to the last mark it refused. */
  error?: string;
  /** The mark that was not saved (null — it was to be taken off); undefined — nothing is lost. */
  lost: string | null | undefined;
  /** Hairline under the row. */
  divider: boolean;
  /** The number's sheet is open over the row: it has the same marks and speaks a refused one itself. */
  sheetOpen: boolean;
  onStatus: (status: HomeworkNumberStatus | null) => void;
  /** Tap on the number: its details open in a sheet. */
  onOpen: () => void;
};


/**
 * One number that is still to be marked: the number and beside it what the AI said, by its name («ИИ: Ошибка» in red), a chevron
 * at the end — the line opens the number — a mark
 * of the teacher is not written, the lit button is his word — and under them the three marks in words, the same as in the
 * number's sheet: a turn-back arrow read as «cancel». An iPad held sideways has the room for one line. The lit mark pressed again goes off,
 * and a line under the row puts it back. A mark that was not saved is said beside the number, in red, over the buttons: a line under them
 * was under the dock just where he had pressed. The student's question stands in the row. The rest — the solution, the answer, what the
 * AI wrote — is in the sheet, which the texts open (docs/design/glass-over-paper.md §1a). The marks are the texts' sibling, so
 * each has its own touch target.
 */
export function ReviewNumberRow({ number, result, doubt, missing, question: asked, saving, blocked, error, lost, divider, sheetOpen, onStatus, onOpen }: ReviewNumberRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  // An upright iPad has a panel no wider than a phone: its marks stand under the number, as there.
  const wide = useWideTablet();
  const { dict, m } = useI18n();
  const mt = m.teacher.review;
  // A refused mark appears under the row without moving the focus: screen readers have to be told. While
  // the number's sheet is open over the row, the sheet tells them (`ReviewNumberFooter`): the row must not say
  // the same refusal a second time — neither then, nor when the sheet leaves and the text is still here.
  const [saidBySheet, setSaidBySheet] = useState<string | undefined>(undefined);
  const heard = sheetOpen ? error : error === undefined ? undefined : saidBySheet;
  if (heard !== saidBySheet) setSaidBySheet(heard);
  useStatusAnnouncement(error, !sheetOpen && error !== heard);
  const t = dict.students.review;
  const word = doubt ? 'ai' : numberWord(number.status, result?.verdict ?? null);
  const status = statusLabel(number.status, m.common.statuses);
  const verdict = result && word === 'ai' ? (result.verdict === 'UNCERTAIN' ? mt.aiUnsure : t.verdict[result.verdict].chip) : '';
  const missed = missing ? mt[missing] : '';
  const notSaved = lost === undefined ? null : lost === null ? mt.markNotRemoved : mt.markNotSaved;
  const caption = notSaved ?? (doubt ? format(mt.doubtWas, { verdict, status: keepTogether(status) }) : verdict || missed);
  const attention = notSaved !== null || (!doubt && word === 'ai' && result?.verdict === 'INCORRECT');
  const question = asked ? format(mt.questionLine, { text: asked }) : '';
  // Spoken: what the AI wrote too. A verdict it could not reach leads the line — its comment alone («Верно.») would read as one.
  const comment = word === 'ai' ? (result?.comment?.trim() ?? '') : '';
  const said = doubt || result?.verdict === 'UNCERTAIN' ? [caption, comment] : [comment || caption];
  const spoken = [...(notSaved ? [notSaved, status] : word === 'teacher' ? [status, missed] : said), question].filter(Boolean);
  // While the number waits, no answer is lit: the same colour once more is an answer, not a mark taken off.
  const mark = useClearedMark(number.homeworkNumberId, doubt ? null : number.status, onStatus);

  return (
    <View style={[wide ? styles.rowWide : styles.row, divider ? styles.divider : null]} testID={`review-number-${number.homeworkNumberId}`}>
      <View style={wide ? styles.wide : styles.stack}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={[format(t.number, { n: number.number }), ...(spoken.length > 0 ? spoken : [status])].join('. ')}
          accessibilityHint={format(mt.openNumberOf, { n: number.number })}
          onPress={onOpen}
          scaleTo={1}
          pressedStyle={styles.pressed}
          testID={`review-number-open-${number.homeworkNumberId}`}
          style={wide ? styles.textsWide : styles.texts}
        >
          <View style={styles.line}>
            <View style={styles.facts}>
              <Text variant="bodyBold" tabular>
                {number.number}
              </Text>
              {caption ? (
                <Text variant="small" color={attention ? 'redText' : 'textMuted'} style={styles.caption}>
                  {caption}
                </Text>
              ) : null}
            </View>
            {/* A bare number over three buttons did not look like something to press, and the statement and the answer are behind it. */}
            <Icon name="chevronRight" size={theme.sizes.icon.sm} color="textMuted" />
          </View>
          {question ? (
            <Text variant="small" color="label" numberOfLines={wide ? 3 : 2} testID={`review-number-question-${number.homeworkNumberId}`}>
              {question}
            </Text>
          ) : null}
        </PressableScale>
        <ReviewStatusGroup
          number={number.number}
          value={doubt ? null : number.status}
          onChange={mark.mark}
          disabled={blocked}
          busy={saving}
          testID={`review-number-status-${number.homeworkNumberId}`}
          style={wide ? styles.marksWide : null}
        />
      </View>
      <ClearedMark onRestore={mark.restore} pending={saving} disabled={blocked} testID={`review-number-cleared-${number.homeworkNumberId}`} />
      {error ? (
        <Text variant="captionStrong" color="dangerText" accessibilityRole="alert" testID={`review-number-row-error-${number.homeworkNumberId}`}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // The number has the air of its touch target over it already.
  row: { gap: t.space.xxs, paddingBottom: t.space.md },
  rowWide: { minHeight: t.sizes.row, justifyContent: 'center', gap: t.space.xxs, paddingVertical: t.space.sm },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  stack: { alignSelf: 'stretch' },
  wide: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
  texts: { minHeight: t.sizes.minTouch, justifyContent: 'center', gap: t.space.xxxs, paddingVertical: t.space.xs },
  textsWide: { flex: 1, minWidth: 0, minHeight: t.sizes.minTouch, justifyContent: 'center', gap: t.space.xxxs },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  facts: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: t.space.sm },
  caption: { flexShrink: 1 },
  marksWide: { width: t.sizes.row * 5.5 },
  pressed: { opacity: 0.6 },
}));
