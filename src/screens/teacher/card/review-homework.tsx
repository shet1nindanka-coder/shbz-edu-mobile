import { useMemo, useState } from 'react';
import { View } from 'react-native';

import type { HomeworkNumberStatus, TeacherHomeworkAssignment, TeacherHomeworkCheck } from '@/api/types';
import { RetryWaitLine } from '@/components/retry-wait';
import { shortDateTime } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Text, TextButton } from '@/ui';

import { ReviewCheckHistory } from './review-check-history';
import { ReviewInjectionBanner } from './review-injection-banner';
import { freshestVerdicts, latestDoneCheck, numbersToCheck, photosWait } from './review-logic';
import { ReviewNumberRow } from './review-number-row';
import { ReviewPhotoGallery } from './review-photo-gallery';

export type ReviewHomeworkProps = {
  /** The homework with the in-flight colours applied. */
  assignment: TeacherHomeworkAssignment;
  lessonMode: boolean;
  now: number;
  savingIds: readonly string[];
  numberErrors: Record<string, string>;
  /** Status writes are cooling down; `waitSeconds` says for how long. */
  blocked: boolean;
  waitSeconds: number;
  /** The number of this homework whose sheet is open over the review, if any: its row leaves the talking to the sheet. */
  sheetNumberId: string | null;
  onStatus: (homeworkNumberId: string, status: HomeworkNumberStatus | null) => void;
  /** A number row was pressed: its details open in the sheet. */
  onOpenNumber: (homeworkNumberId: string) => void;
  /** «Все номера»: every number of the homework, grouped by status, in the sheet. */
  onOpenAll: () => void;
  /** A photo of the gallery was pressed: `index` in `galleryPhotos(assignment)`. */
  onOpenPhoto: (index: number) => void;
  onOpenCheckPhoto: (check: TeacherHomeworkCheck, index: number) => void;
};

/** Rows shown before «Показать ещё»: a check that flags a whole homework must not grow the screen. */
const ROWS_COLLAPSED = 8;

/**
 * The review of one homework (docs/spec/04-teacher-students.md S4; layout: the `PT-student` / `T-student`
 * mockups; texts: docs/design/glass-over-paper.md §1a): every solution photo — attached now and the batches
 * already checked (`photoGallery`; after a check the photos leave `assignment.photos`, error of 02.12.2026)
 * with the time of the last check; a row per number that waits for the teacher — the number, the AI's
 * verdict in a word and the three status marks — with the way to «Все номера» when not all of them are rows; and the check history. The
 * phone card and the tablet panel both render it. A verdict is taken from the freshest check that judged
 * the number: one check covers only its batch of photos.
 */
export function ReviewHomework({
  assignment,
  lessonMode,
  now,
  savingIds,
  numberErrors,
  blocked,
  waitSeconds,
  sheetNumberId,
  onStatus,
  onOpenNumber,
  onOpenAll,
  onOpenPhoto,
  onOpenCheckPhoto,
}: ReviewHomeworkProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.students.review;

  const latestDone = latestDoneCheck(assignment.checks);
  const verdicts = useMemo(() => freshestVerdicts(assignment.checks), [assignment.checks]);
  const injections = lessonMode ? [] : [...verdicts.values()].filter((result) => result.injectionSuspected);
  const lastChecked = latestDone?.checkedAt ? shortDateTime(latestDone.checkedAt, locale, zone, now) : null;

  // A number stays in the list after the teacher has marked it — it must not jump away from under the
  // finger; the list is rebuilt when the homework is opened again.
  const waiting = useMemo(() => numbersToCheck(assignment), [assignment]);
  const [kept, setKept] = useState<readonly string[]>(waiting);
  const added = waiting.filter((id) => !kept.includes(id));
  if (added.length > 0) setKept([...kept, ...added]);
  const [showAll, setShowAll] = useState(false);
  const listed = assignment.numbers.filter((number) => kept.includes(number.homeworkNumberId));
  const rows = showAll ? listed : listed.slice(0, ROWS_COLLAPSED);
  // Rows the teacher has just marked stay listed (`kept`): the line is for a list with no rows. Not over photos that wait.
  const nothing = listed.length === 0 && !photosWait(assignment.photoGallery);
  // Every number is a row already: a way to all of them would lead to the same ones (`NumbersOverview` says it to a student so).
  const complete = rows.length === assignment.numbers.length;

  return (
    <View style={styles.body}>
      {injections.length > 0 ? <ReviewInjectionBanner results={injections} testID={`review-injection-${assignment.id}`} /> : null}
      {/* A refused number mark locks this homework too. */}
      <RetryWaitLine seconds={waitSeconds} testID={`review-wait-${assignment.id}`} />

      <View>
        {nothing || !complete ? (
          <View style={styles.listHead}>
            {nothing ? (
              <Text variant="small" color="textMuted" style={styles.listTitle} testID={`review-to-check-${assignment.id}`}>
                {m.teacher.review.nothingToCheck}
              </Text>
            ) : (
              <View />
            )}
            {complete ? null : (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={m.common.numbers.all}
                onPress={onOpenAll}
                scaleTo={1}
                hitSlop={{ top: theme.space.md, bottom: theme.space.md, left: theme.space.sm, right: theme.space.sm }}
                pressedStyle={styles.pressed}
                testID={`review-all-numbers-${assignment.id}`}
                style={styles.all}
              >
                <Text variant="buttonSm" color="accentSolid">
                  {m.common.numbers.all}
                </Text>
                <Icon name="chevronRight" size={theme.sizes.icon.sm} color="accentSolid" />
              </PressableScale>
            )}
          </View>
        ) : null}
        {rows.map((number, index) => (
          <ReviewNumberRow
            key={number.homeworkNumberId}
            number={number}
            result={verdicts.get(number.number)}
            saving={savingIds.includes(number.homeworkNumberId)}
            blocked={blocked}
            error={numberErrors[number.homeworkNumberId]}
            divider={index < rows.length - 1}
            sheetOpen={sheetNumberId === number.homeworkNumberId}
            onStatus={(status) => onStatus(number.homeworkNumberId, status)}
            onOpen={() => onOpenNumber(number.homeworkNumberId)}
          />
        ))}
        {listed.length > rows.length ? (
          <TextButton label={m.common.actions.showMore} onPress={() => setShowAll(true)} testID={`review-more-${assignment.id}`} style={styles.link} />
        ) : null}
      </View>

      <ReviewPhotoGallery
        gallery={assignment.photoGallery}
        deadlineAt={assignment.deadlineAt}
        lastChecked={lastChecked ? format(t.lastAutoCheck, { date: lastChecked }) : null}
        now={now}
        onOpen={onOpenPhoto}
        testID={`review-photos-${assignment.id}`}
      />

      <ReviewCheckHistory checks={assignment.checks} currentId={latestDone?.id ?? null} onOpenPhoto={onOpenCheckPhoto} testID={`review-history-${assignment.id}`} />

    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md, minHeight: t.sizes.control.sm },
  listTitle: { flexShrink: 1 },
  all: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs, minHeight: t.sizes.control.sm },
  pressed: { opacity: 0.6 },
  link: { alignSelf: 'flex-start' },
}));
