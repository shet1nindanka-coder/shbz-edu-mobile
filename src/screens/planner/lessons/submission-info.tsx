import { View } from 'react-native';

import type { LessonBoardSubmission, LessonItemResult } from '@/api/types';
import { PhotoGrid, PhotoThumb } from '@/components/files';
import { keepTogether } from '@/domain/keep-together';
import { pastMomentInWords } from '@/domain/lesson-when';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { FactLine, Spinner, Text, TextButton, accessibilityLabelOf } from '@/ui';

import { minutesAgo } from './board-logic';

export type SubmissionInfoProps = {
  submission: LessonBoardSubmission;
  /** Minutes the student spent on this problem; unknown for a lesson without a start time. */
  spentMinutes?: number;
  /** The board's ticking clock (epoch ms). */
  now: number;
  /** The lesson is running: "N min ago" is what matters. Otherwise the moment itself is shown. */
  live: boolean;
  /** «Итог занятия» of the number. */
  result: LessonItemResult | null;
  /** Nobody has judged this solution: only then that the check could not read it is a request to mark it by hand. */
  unread: boolean;
  /** Opens the photos of the submission full screen at `index`. */
  onOpenPhoto: (index: number) => void;
  /**
   * How the photos are shown. `thumb` — a stamp beside the line: a phone, and the sheet of a narrow window, where «Решение и ответ» is one
   * press away. `compact` — whole pages under it, in the panel of a class; `page` — larger ones, where one student has a panel to himself.
   */
  photos?: 'thumb' | 'compact' | 'page';
  /**
   * One half of it, where the two stand apart (`BoardItemCard` of a number that waits): `line` — the words with the stamps of a phone,
   * `photos` — the pages of a tablet, nothing on a phone.
   */
  part?: 'line' | 'photos';
  /** «Решение и ответ»: what the AI has read next to the reference answer; absent while the check is running. */
  onReview?: () => void;
  /** «№ 215»: every number has photos, so their names carry the number. */
  numberLabel?: string;
  testID?: string;
};

/**
 * The latest submission of a lesson item (docs/spec/05-teacher-lessons-plans.md §1.3 "Submission info
 * line"; layout: mockup `T-board`): the photos, and next to them when it was sent and how long the problem took («11 мин назад» ·
 * «1 мин на номер»: a clock with «1 мин» beside the first one read as a second time of the hand-in), the check state and the
 * teacher-only remarks. Correct / incorrect verdicts set the result automatically, so only "not recognised", "not checked by the
 * AI" (whatever the cause: a limit is not named, 100 §2.5) and a note to the checker are spelled out, in one short line each: in yellow what waits
 * for the teacher's hand, in red a check that has failed and the note — what it says stands in «Решение и ответ», beside the photo.
 *
 * On a tablet the handwriting is read right there (`photos`): under a stamp the size of a fingertip stood three hundred empty points.
 *
 * A red number says when the AI has set it («ИИ: Ошибка»): one that had turned red while the teacher was away looked like a slip of her own
 * hand. Only a red one — nobody asks who has set a green one, and a word at every number is noise.
 */
export function SubmissionInfo({ submission, spentMinutes, now, live, result, unread, onOpenPhoto, photos = 'thumb', part, onReview, numberLabel, testID }: SubmissionInfoProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonBoard;
  const reviewLabel = m.planner.lessonBoard.review;
  const checking = submission.status === 'PENDING' || submission.status === 'CHECKING';
  const ago = minutesAgo(submission.submittedAt, now);
  // SPEC-GAP: the site always prints "N min ago" and keeps the absolute time in a hover tooltip. A phone
  // has no hover, and «сдал 4826 мин назад» on a lesson of last week says nothing — outside a running
  // lesson the line carries the tooltip's value (the moment of the submission, in the device zone), in the words of the header.
  const when = live ? (ago === 0 ? t.justNow : format(t.minutesAgo, { n: ago })) : pastMomentInWords(submission.submittedAt, now, locale, dict.planner.common.days, zone);
  const spent = typeof spentMinutes === 'number' ? format(t.minutesOnNumber, { n: spentMinutes }) : null;
  const sent = format(t.submittedAgo, { ago: when });
  const byAi = result === 'NOT_SOLVED' && submission.status === 'DONE' && !submission.checkSkipped && submission.verdict === 'INCORRECT';
  const verdict = byAi ? dict.students.review.verdict.INCORRECT.chip : null;

  const { photoFileIds } = submission;
  const large = photos !== 'thumb';
  const pages =
    large && part !== 'line' && photoFileIds.length > 0 ? (
      <PhotoGrid
        photos={photoFileIds.map((fileId) => ({ key: fileId, fileId, name: numberLabel ?? '' }))}
        size="reading"
        compact={photos === 'compact'}
        onOpen={onOpenPhoto}
        testID={testID ? `${testID}-photos` : undefined}
      />
    ) : null;
  if (part === 'photos') return pages;

  return (
    <View style={large ? styles.stack : styles.block} testID={testID}>
      {!large && photoFileIds.length > 0 ? (
        <View style={styles.photos}>
          {photoFileIds.map((fileId, index) => (
            // «Открыть фото 1 из 2, № 215»: the place in the set and the number (no file name is known here).
            <PhotoThumb
              key={fileId}
              fileId={fileId}
              name={numberLabel}
              position={{ index, total: photoFileIds.length }}
              size={theme.sizes.control.lg}
              onPress={() => onOpenPhoto(index)}
            />
          ))}
        </View>
      ) : null}
      <View style={large ? styles.textsOver : styles.texts}>
        {checking ? (
          // The spinner next to the photo is the whole message; the word is for a screen reader.
          <View accessible accessibilityRole="progressbar" accessibilityLabel={t.checking} style={styles.line}>
            <Spinner size={theme.sizes.icon.sm} color="accentSolid" />
          </View>
        ) : (
          <FactLine facts={[verdict ? keepTogether(verdict) : null, keepTogether(when), spent ? keepTogether(spent) : null]} tabular accessibilityLabel={accessibilityLabelOf([verdict, sent, spent])} testID={testID ? `${testID}-when` : undefined} />
        )}
        {submission.status === 'FAILED' && unread ? (
          <Text variant="small" color="redText">
            {t.checkFailed}
          </Text>
        ) : null}
        {unread && submission.status === 'DONE' && submission.verdict === 'UNCERTAIN' ? (
          // Once the number has a result it is settled: the photos and «Решение» are enough. Yellow, as every chip that waits for the teacher:
          // nothing has gone wrong.
          <Text variant="smallStrong" color="yellowText" testID={testID ? `${testID}-by-hand` : undefined}>
            {submission.checkSkipped ? t.notChecked : t.uncertain}
          </Text>
        ) : null}
        {submission.status === 'DONE' && submission.injectionSuspected ? (
          // Teacher-only: the model found a note to the checker on the photo. The verdict is untouched.
          <Text variant="small" color="redText" testID={testID ? `${testID}-note` : undefined}>
            {m.planner.lessonBoard.checkerNote}
          </Text>
        ) : null}
        {onReview ? (
          <TextButton
            label={reviewLabel}
            accessibilityLabel={numberLabel ? `${reviewLabel}, ${numberLabel}` : reviewLabel}
            onPress={onReview}
            style={styles.review}
            testID={testID ? `${testID}-review` : undefined}
          />
        ) : null}
      </View>
      {pages}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  stack: { gap: t.space.sm },
  textsOver: { gap: t.space.xxxs },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs, flexShrink: 0, maxWidth: '60%' },
  texts: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.space.md, rowGap: t.space.xxxs },
  review: { alignSelf: 'flex-start' },
}));
