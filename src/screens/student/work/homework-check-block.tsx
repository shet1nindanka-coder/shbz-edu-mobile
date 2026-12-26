import { View } from 'react-native';

import { RetryWaitLine } from '@/components/retry-wait';
import { format, plural, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Notice, Text, TextButton } from '@/ui';

import type { HandInStep } from './check-model';
import type { HomeworkCheckState } from './use-homework-check';
import type { HomeworkPhotos } from './use-homework-photos';

export type HomeworkCheckBlockProps = {
  /** `handInStep(…)`. */
  step: Exclude<HandInStep, null>;
  /** Photos that go with the hand-in: attached and on their way. */
  attached: number;
  photos: HomeworkPhotos;
  check: HomeworkCheckState;
  /** Runtime switch of the server: with it off the start is refused, so the button is off up front. */
  available: boolean;
  /** «Сдать фото» was pressed. */
  onTakePhoto: () => void;
  /** «Сдать на проверку» was pressed. */
  onStart: () => void;
};

/**
 * The one button of a homework, pinned under the page (docs/spec/03-student-homework-lesson.md §1 H2.b): «Сдать фото» opens the
 * camera or the gallery, with photos attached it is «Сдать на проверку · 2 фото» — how many go is seen there, a forgotten one
 * too — and while the check runs it says so, and that one need not wait. It used to stand under the photos, below old batches, grey
 * and silent until there was a photo. Why it is off stands right under it, a refusal right over it. The end of the check is said at
 * the top of the page and on the card of every number (`checkSummary`, `CheckResultRow`).
 *
 * `optional` — the homework is done already: an ordinary button in the card of the photos, and under it that nothing can be lost.
 */
export function HomeworkCheckBlock({ step, attached, photos, check, available, onTakePhoto, onStart }: HomeworkCheckBlockProps) {
  const styles = useStyles();
  const { dict, m, locale } = useI18n();
  const t = dict.student.check;
  const copy = m.studentWork.check;

  if (check.pollBroken) {
    return (
      <Notice
        tone="error"
        text={copy.pollBroken}
        action={<TextButton label={dict.common.retry} onPress={check.retryPoll} testID="homework-check-poll-retry" />}
        testID="homework-check-poll-broken"
      />
    );
  }

  const running = step === 'checking' || check.starting;
  const { uploading } = photos.batch;
  const percent = photos.batch.progress ?? 0;
  const { preparing } = photos.source;
  const optional = step === 'optional';

  return (
    <View style={styles.block} testID="homework-check">
      {check.startError ? (
        <Notice
          tone="error"
          text={check.startError}
          onDismiss={check.dismissStartError}
          dismissLabel={m.common.actions.close}
          testID="homework-check-start-error"
        />
      ) : null}

      {step === 'photo' && !running ? (
        <Button
          label={preparing ? m.common.photos.preparing : m.studentWork.lesson.submit}
          leftIcon="camera"
          size="lg"
          fullWidth
          loading={preparing}
          disabled={photos.free === 0 || photos.limit.waiting}
          onPress={onTakePhoto}
          testID="homework-hand-in"
        />
      ) : (
        <Button
          label={
            running ? t.running : uploading ? format(copy.uploading, { percent }) : preparing ? m.common.photos.preparing : plural(locale, attached, copy.submitForms)
          }
          accessibilityLabel={uploading && !running ? format(m.studentWork.photos.uploadProgressA11y, { percent }) : undefined}
          leftIcon="send"
          variant={optional ? 'outline' : 'primary'}
          size={optional ? 'md' : 'lg'}
          fullWidth
          loading={running || uploading || preparing}
          disabled={!available || check.limit.waiting}
          onPress={onStart}
          testID="homework-check-start"
        />
      )}

      {step === 'checking' ? (
        <Text variant="small" color="textMuted" align="center" testID="homework-check-leave">
          {copy.leave}
        </Text>
      ) : step !== 'photo' && !available ? (
        <Text variant="small" color="textMuted" align="center" testID="homework-check-disabled">
          {dict.student.checkErrors.disabled}
        </Text>
      ) : optional ? (
        <Text variant="small" color="textMuted" align="center" testID="homework-check-optional">
          {copy.optional}
        </Text>
      ) : null}
      {/* Next to the locked button for as long as it is locked (the daily budget can last hours), whether or
          not the error notice above was dismissed (90-addendum-1 A.3 rule 3). */}
      {step === 'check' || optional ? <RetryWaitLine wait={check.limit} style={styles.wait} testID="homework-check-wait" /> : null}
      {step === 'photo' ? <RetryWaitLine wait={photos.limit} style={styles.wait} testID="homework-photos-wait" /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.sm },
  wait: { textAlign: 'center' },
}));
