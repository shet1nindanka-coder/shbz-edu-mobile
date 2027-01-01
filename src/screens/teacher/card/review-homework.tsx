import { useMemo } from 'react';
import { View } from 'react-native';

import type { HomeworkNumberStatus, TeacherHomeworkAssignment, TeacherHomeworkCheck, TeacherHomeworkNumber } from '@/api/types';
import { statusLabel, TileGrid } from '@/components/numbers';
import { RetryWaitLine } from '@/components/retry-wait';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, NumberTile, PressableScale, SectionCaption, Text, TextButton } from '@/ui';

import { ReviewCheckHistory } from './review-check-history';
import { ReviewInjectionBanner } from './review-injection-banner';
import { freshestVerdicts, hasQuestion, isFreshHomework, latestDoneCheck, missingWord, numberWaits, type LostHere, type MarkedHere, type OpenDoubts, type ReadQuestions, type SeenHomework, type UnfoundNumbers } from './review-logic';
import { ReviewNumberRow } from './review-number-row';
import { ReviewPhotoGallery } from './review-photo-gallery';

export type ReviewHomeworkProps = {
  studentId: string;
  /** The homework with the in-flight colours applied. */
  assignment: TeacherHomeworkAssignment;
  /** The AI may look at the solutions of this student (`TeacherStudentHomeworks.aiConsent`). */
  aiConsent: boolean;
  /** The marked numbers of it that wait for the teacher all the same (`useOpenDoubts`). */
  doubts: OpenDoubts;
  /** «Ещё не сдано» and «на фото не нашли» (`unfoundNumbers`). */
  unfound: UnfoundNumbers;
  /** The numbers the teacher has marked while the page is open. */
  marked: MarkedHere;
  /** The student's questions the teacher has read (`useReadQuestions`). */
  read: ReadQuestions;
  /** What the page remembers of it since it was opened: which numbers stand as rows, and the line over them (`rememberHomeworks`). */
  seen: Pick<SeenHomework, 'rows' | 'oldMarks'>;
  /** «Показать ещё» was pressed: every row is shown. */
  allRows: boolean;
  onShowAllRows: () => void;
  lessonMode: boolean;
  now: number;
  savingIds: readonly string[];
  numberErrors: Record<string, string>;
  /** The marks of this homework the server has not taken. */
  lost: LostHere;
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
  /** A photo of the gallery was pressed: `index` in `galleryPhotos(orderedGallery(assignment))`. */
  onOpenPhoto: (index: number) => void;
  onOpenCheckPhoto: (check: TeacherHomeworkCheck, index: number) => void;
};

/** Rows shown before «Показать ещё»: a phone gives a row two lines, a tablet one. */
const ROWS_SHOWN = { phone: 5, tablet: 8 };
/** Tiles of the other numbers: three rows of three. */
const TILES_SHOWN = 9;

/**
 * The review of one homework (docs/spec/04-teacher-students.md S4; layout: the `PT-student` / `T-student`
 * mockups; texts: docs/design/glass-over-paper.md §1a), rendered by the phone card and the tablet panel. Its numbers are on the
 * screen at once: a row with the three marks for each one that is still to be solved, once there is a photo to mark by
 * (`rowNumberIds`), and a tile for each of the others — the solved ones, then those that are not handed in yet under a caption of their own: after it
 * the solved ones read as not handed in too (round 10); pressed, both open the number. Under them every solution photo —
 * attached now and the batches already checked (`photoGallery`; after a check the photos leave `assignment.photos`, error of
 * 02.12.2026) — and the check history. A verdict is taken from the freshest check that judged the number: one check covers
 * only its batch of photos.
 */
export function ReviewHomework({
  studentId,
  assignment,
  aiConsent,
  doubts,
  unfound,
  marked,
  read,
  seen,
  allRows,
  onShowAllRows,
  lessonMode,
  now,
  savingIds,
  numberErrors,
  lost,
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
  const { m } = useI18n();
  const { statuses } = m.common;
  const { photoGallery: gallery } = assignment;

  const latestDone = latestDoneCheck(assignment.checks);
  const verdicts = useMemo(() => freshestVerdicts(assignment.checks), [assignment.checks]);
  const injections = lessonMode ? [] : [...verdicts.values()].filter((result) => result.injectionSuspected);

  // A number stays in the list after the teacher has marked it — it must not jump away from under the finger.
  const listed = seen.rows.flatMap((id) => assignment.numbers.find((number) => number.homeworkNumberId === id) ?? []);
  const rows = allRows ? listed : listed.slice(0, theme.tablet ? ROWS_SHOWN.tablet : ROWS_SHOWN.phone);
  const others = assignment.numbers.filter((number) => !seen.rows.includes(number.homeworkNumberId));
  // Not handed in, and the rest: solved, or — without a photo — whatever they are.
  const notSent = others.filter((number) => unfound.notSent.includes(number.number));
  const tiled = others.filter((number) => !notSent.includes(number));
  const fresh = isFreshHomework(assignment, now);
  // Photos that have come are work on this very homework.
  const oldMarks = seen.oldMarks && gallery.total === 0;

  return (
    <View style={styles.body}>
      {injections.length > 0 ? <ReviewInjectionBanner results={injections} testID={`review-injection-${assignment.id}`} /> : null}
      {/* A refused number mark locks this homework too. */}
      <RetryWaitLine seconds={waitSeconds} testID={`review-wait-${assignment.id}`} />

      {/* Once, over all the numbers: under the rows it left the red mark of a row look just made. */}
      {oldMarks ? (
        <Text variant="small" color="textMuted" testID={`review-old-marks-${assignment.id}`}>
          {m.teacher.review.oldMarks}
        </Text>
      ) : null}

      {listed.length > 0 ? (
        <View>
          {rows.map((number, index) => {
            const result = verdicts.get(number.number);
            return (
              <ReviewNumberRow
                key={number.homeworkNumberId}
                number={number}
                result={result}
                doubt={number.status !== null && numberWaits(number, result?.verdict, doubts)}
                missing={missingWord(number, unfound, marked)}
                question={hasQuestion(number, { marked, read, fresh }) ? number.note.trim() : ''}
                saving={savingIds.includes(number.homeworkNumberId)}
                blocked={blocked}
                error={numberErrors[number.homeworkNumberId]}
                lost={lost.get(number.homeworkNumberId)}
                divider={index < rows.length - 1}
                sheetOpen={sheetNumberId === number.homeworkNumberId}
                onStatus={(status) => onStatus(number.homeworkNumberId, status)}
                onOpen={() => onOpenNumber(number.homeworkNumberId)}
              />
            );
          })}
          {listed.length > rows.length ? (
            <TextButton label={m.common.actions.showMore} onPress={onShowAllRows} testID={`review-more-${assignment.id}`} style={styles.link} />
          ) : null}
        </View>
      ) : null}

      {tiled.length > 0 ? <Tiles numbers={tiled} onOpenNumber={onOpenNumber} onOpenAll={onOpenAll} allTestID={`review-all-numbers-${assignment.id}`} /> : null}

      {notSent.length > 0 ? (
        <View style={styles.tiles}>
          <SectionCaption testID={`review-not-sent-${assignment.id}`}>{format(statuses.groupCount, { label: capitalized(m.teacher.review.notSentYet), n: notSent.length })}</SectionCaption>
          <Tiles numbers={notSent} word={m.teacher.review.notSentYet} onOpenNumber={onOpenNumber} onOpenAll={onOpenAll} allTestID={`review-all-not-sent-${assignment.id}`} />
        </View>
      ) : null}

      <ReviewPhotoGallery
        studentId={studentId}
        assignment={assignment}
        aiConsent={aiConsent}
        now={now}
        onOpen={onOpenPhoto}
        testID={`review-photos-${assignment.id}`}
      />

      <ReviewCheckHistory
        checks={assignment.checks}
        gallery={gallery}
        currentId={latestDone?.id ?? null}
        missing={unfound.ofCheck}
        now={now}
        onOpenPhoto={onOpenCheckPhoto}
        testID={`review-history-${assignment.id}`}
      />
    </View>
  );
}

type TilesProps = {
  numbers: readonly TeacherHomeworkNumber[];
  /** What the caption over them says of every one: spoken with each tile. */
  word?: string;
  onOpenNumber: (homeworkNumberId: string) => void;
  onOpenAll: () => void;
  allTestID: string;
};

/** The first numbers of a group as tiles and, when there are more, the way to all of them. */
function Tiles({ numbers, word, onOpenNumber, onOpenAll, allTestID }: TilesProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  const spoken = (number: TeacherHomeworkNumber) => [number.status === null && word ? null : statusLabel(number.status, m.common.statuses), word].filter(Boolean).join(', ');
  return (
    <View style={styles.tiles}>
      <TileGrid>
        {numbers.slice(0, TILES_SHOWN).map((number) => (
          <NumberTile
            key={number.homeworkNumberId}
            label={number.number}
            status={number.status}
            onPress={() => onOpenNumber(number.homeworkNumberId)}
            accessibilityLabel={format(m.common.numbers.tileA11y, { number: number.number, status: spoken(number) })}
            testID={`review-tile-${number.homeworkNumberId}`}
          />
        ))}
      </TileGrid>
      {/* Every number is on the screen already — a way to all of them would lead to the same ones. */}
      {numbers.length > TILES_SHOWN ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={m.common.numbers.all}
          onPress={onOpenAll}
          scaleTo={1}
          hitSlop={{ top: theme.space.xs, bottom: theme.space.xs, left: theme.space.sm, right: theme.space.sm }}
          pressedStyle={styles.pressed}
          testID={allTestID}
          style={styles.all}
        >
          <Text variant="buttonSm" color="accentSolid">
            {m.common.numbers.all}
          </Text>
          <Icon name="chevronRight" size={theme.sizes.icon.sm} color="accentSolid" />
        </PressableScale>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  tiles: { gap: t.space.sm },
  all: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: t.space.xxs, minHeight: t.sizes.control.sm },
  pressed: { opacity: 0.6 },
  link: { alignSelf: 'flex-start' },
}));
