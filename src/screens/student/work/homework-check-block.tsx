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
  /** Photos that go with the hand-in: attached, on their way, on the phone alone; without the AI the last two, what is attached is handed in. */
  attached: number;
  /** Photos wait that the running check does not have. */
  others: boolean;
  photos: HomeworkPhotos;
  check: HomeworkCheckState;
  /** The server has named a wait for the uploads, and some of the photos are on the phone alone: the button cannot send them yet. */
  uploadsWait: boolean;
  /** Nothing that is left is his to do — it is with the teacher, or its statement has the mistake: nothing calls to him, a photo is his own wish. */
  quiet: boolean;
  /** … and all of it is with the teacher: the photo would be another one of the same. */
  another: boolean;
  /** Only a part of it is with the teacher (`isPartWithTeacher`): one more photo is his next step, not his own wish. */
  isPart: boolean;
  /** `limits.maxPhotosPerAssignment`. */
  maxPhotos: number;
  /** «Сдано, ждёт проверки» or «1 фото у учителя» stands over the page, and the AI may still look at it: the button starts its check and hands nothing in. */
  handedIn: boolean;
  /**
   * The AI was not allowed any more when he handed in, or while the check waited: the server's words, once and quiet (100 R11). Nothing has failed, so
   * there is neither «ДЗ не сдано» nor «Повторить».
   */
  refusal: string | null;
  onDismissRefusal: () => void;
  /** «Сдать фото» was pressed. */
  onTakePhoto: () => void;
  /** «Сдать на проверку» was pressed. */
  onStart: () => void;
};

/**
 * The one button of a homework, pinned under the page (docs/spec/03-student-homework-lesson.md §1 H2.b): «Сдать фото» opens the
 * camera or the gallery, with photos on the page it is «Сдать на проверку · 2 фото» — how many go is seen there, a forgotten one
 * too — and while the check runs it says so, and that one need not wait. It used to stand under the photos, below old batches, grey
 * and silent until there was a photo. Why it is off stands right under it, a refusal right over it. The end of the check is said at
 * the top of the page and on the card of every number (`checkSummary`, `CheckResultRow`).
 *
 * One press means everything he sees: what is on the phone alone goes first — «Загружаем… 40%» —, then the hand-in — «Отправляем…» —,
 * and «Проверяется…» is said only when it is with the server. What has not come through is said over the button until it has.
 *
 * `optional` — the homework is done already: an ordinary button in the card of the photos, and under it that nothing can be lost. `quiet` —
 * there is only the teacher to wait for: the same words and look as at a number of the lesson he is to look at, «Сдать другое фото».
 *
 * `add` — no AI checks this homework, and what is attached is with the teacher already: «Добавить фото», nothing calls to him. A shot is not with him
 * until he has pressed «Сдать на проверку · 1 фото», the same as with the AI (round 9): «Готово» of the crop had handed it in without a word. Of a large
 * homework of which one sheet is there (`isPart`, 102 · 9.13) the same button is the main one: the rest is still to be handed in.
 *
 * `handedIn` — the page says «Сдано, ждёт проверки», and under it «Сдать на проверку» denied it: he sent it once more for fear, or left the check alone
 * (the review of the sync 100). «Проверить нейросетью» — «Проверить решение» of the site did not say who —, with the mark of the AI, and quiet: the work
 * is with the teacher already.
 *
 * No place is left for a photo: the grey button says that itself, «30 из 30».
 */
export function HomeworkCheckBlock({ step, attached, others, photos, check, uploadsWait, quiet, another, isPart, maxPhotos, handedIn, refusal, onDismissRefusal, onTakePhoto, onStart }: HomeworkCheckBlockProps) {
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

  const running = step === 'checking';
  const { starting } = check;
  const { uploading, progress: percent } = photos;
  const { preparing } = photos.source;
  const optional = step === 'optional';
  const takes = step === 'photo' || step === 'add';
  const isFull = photos.free === 0 && !preparing;
  const places = { count: maxPhotos - photos.free, max: maxPhotos };

  return (
    <View style={styles.block} testID="homework-check">
      {check.failure ? (
        <Notice
          tone="error"
          title={check.failureTitle ?? undefined}
          text={check.failure.reason ?? undefined}
          // Spoken once, by the hook that keeps it (`useHomeworkCheck`): it stands here at every visit.
          announcement={null}
          onDismiss={check.dismissFailure}
          dismissLabel={m.common.actions.close}
          testID="homework-check-start-error"
        />
      ) : null}

      {refusal ? (
        <Notice tone="neutral" text={refusal} announcement={null} onDismiss={onDismissRefusal} dismissLabel={m.common.actions.close} testID="homework-check-refused" />
      ) : null}

      {takes && !starting ? (
        <Button
          label={
            preparing
              ? m.common.photos.preparing
              : isFull
                ? format(m.studentWork.photos.counter, places)
                : step === 'add'
                  ? m.common.photos.add
                  : another
                    ? m.studentWork.lesson.resubmitOther
                    : m.studentWork.lesson.submit
          }
          accessibilityLabel={isFull ? format(m.studentWork.photos.counterA11y, places) : undefined}
          variant={quiet || (step === 'add' && !isPart) ? 'outline' : 'primary'}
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
            running
              ? t.running
              : uploading
                ? format(copy.uploading, { percent })
                : starting
                  ? // «Проверяется…» is said only when it is with them.
                    dict.schedule.card.requestingJoin
                  : preparing
                    ? m.common.photos.preparing
                    : handedIn
                      ? copy.startAi
                      : plural(locale, attached, copy.submitForms)
          }
          accessibilityLabel={uploading && !running ? format(m.studentWork.photos.uploadProgressA11y, { percent }) : undefined}
          leftIcon={handedIn ? 'sparkles' : 'send'}
          variant={optional || handedIn ? 'outline' : 'primary'}
          size={optional ? 'md' : 'lg'}
          fullWidth
          loading={running || starting || uploading || preparing}
          disabled={check.limit.waiting || uploadsWait}
          onPress={onStart}
          testID="homework-check-start"
        />
      )}

      {step === 'checking' ? (
        <Text variant="small" color="textMuted" align="center" testID="homework-check-leave">
          {others ? copy.othersLater : copy.leave}
        </Text>
      ) : optional ? (
        <Text variant="small" color="textMuted" align="center" testID="homework-check-optional">
          {copy.optional}
        </Text>
      ) : null}
      {/* Next to the locked button for as long as it is locked (the daily budget can last hours), whether or
          not the error notice above was dismissed (90-addendum-1 A.3 rule 3). */}
      {step === 'check' || optional ? (
        <RetryWaitLine wait={uploadsWait && !check.limit.waiting ? photos.limit : check.limit} style={styles.wait} testID="homework-check-wait" />
      ) : null}
      {takes ? <RetryWaitLine wait={photos.limit} style={styles.wait} testID="homework-photos-wait" /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.sm },
  wait: { textAlign: 'center' },
}));
