import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { HomeworkNumberStatus, TeacherHomeworkAssignment } from '@/api/types';
import { FileViewerModal } from '@/components/files';
import { statusGroupTitle, statusLabel, TileGrid } from '@/components/numbers';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { groupByStatus, shortNumber, tilePrefixLength, type StatusKey } from '@/domain/number-focus';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Icon, NumberTile, PressableScale, STATUS_ICONS, Text, useSheetWide } from '@/ui';

import { freshestVerdicts, missingWord, nextToMark, notSentYet, numberPhotos, numberWaits, type LostHere, type MarkedHere, type OpenDoubts } from './review-logic';
import { ReviewNumberCard } from './review-number-card';
import { ReviewNumberFooter } from './review-number-footer';
import { viewerPhotos } from './viewer-photos';

export type ReviewNumbersSheetProps = {
  visible: boolean;
  /** The homework whose numbers are shown, with the in-flight colours applied; kept while the sheet closes. */
  assignment: TeacherHomeworkAssignment | null;
  /** The marked numbers of it that wait for the teacher all the same (`useOpenDoubts`). */
  doubts: OpenDoubts;
  /** «На фото не нашли» (`missingNumbers`). */
  missing: readonly string[];
  /** «Сейчас» of the deadline: until it passes, such a number is «ещё не сдано». */
  now: number;
  /** The numbers the teacher has marked while the page is open. */
  marked: MarkedHere;
  /** The number whose details are shown; `null` — the grid of all numbers. */
  numberId: string | null;
  /** The details were opened from the grid: they offer the way back to it. */
  viaAll: boolean;
  lessonMode: boolean;
  savingIds: readonly string[];
  numberErrors: Record<string, string>;
  /** The marks of this homework the server has not taken. */
  lost: LostHere;
  /** «Повторить» of one of them. */
  onRetryLost: (homeworkNumberId: string) => void;
  /** Status writes are cooling down after a refusal that named a wait. */
  blocked: boolean;
  onClose: () => void;
  /** After the exit animation: the screen opens the status history only now (two modals never overlap). */
  onClosed?: () => void;
  /** Nobody had looked at the photos when the homework was opened, and the numbers that are done with since (`nextToMark`). */
  unseen: boolean;
  done: ReadonlySet<string>;
  /** A tile of the grid was pressed, or «Все номера» of the details (`null`). */
  onShow: (numberId: string | null) => void;
  /** «Дальше: № 305». */
  onNext: (numberId: string) => void;
  onStatus: (homeworkNumberId: string, status: HomeworkNumberStatus | null) => void;
  onHistory: (homeworkNumberId: string) => void;
};

/**
 * The numbers of a homework in the review, in one sheet (docs/design/glass-over-paper.md §1 rule 5): «Все
 * номера» — every number grouped by status, the ones that need help first — and, after a tap on a tile or
 * on a row of the review, one number: what it is judged by (`ReviewNumberCard`) over its marks and the way to the next one
 * (`ReviewNumberFooter`), so a homework is gone through without closing the sheet. The grid and the number share the sheet: going
 * from one to the other never stacks two modals. A photo opens in a window over it, and its cross comes back to the same number.
 */
export function ReviewNumbersSheet({
  visible,
  assignment,
  doubts,
  missing: notFound,
  now,
  marked,
  numberId,
  viaAll,
  lessonMode,
  savingIds,
  numberErrors,
  lost,
  onRetryLost,
  blocked,
  onClose,
  onClosed,
  unseen,
  done,
  onShow,
  onNext,
  onStatus,
  onHistory,
}: ReviewNumbersSheetProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale } = useI18n();
  const statuses = m.common.statuses;
  const numbers = assignment?.numbers ?? [];
  const number = numberId ? numbers.find((entry) => entry.homeworkNumberId === numberId) : undefined;
  const verdicts = freshestVerdicts(assignment?.checks ?? []);
  const waits = (entry: TeacherHomeworkAssignment['numbers'][number]) => numberWaits(entry, verdicts.get(entry.number)?.verdict, doubts);
  // The photo that is open over the number.
  const [photo, setPhoto] = useState<number | null>(null);
  const photos = assignment && number ? numberPhotos(assignment, number.number) : [];
  const toneColor = (status: StatusKey) => (status === 'none' ? theme.colors.label : theme.status[status].text);

  let body = null;
  let footer = undefined;
  if (assignment && number) {
    const doubt = number.status !== null && waits(number);
    // A photo that came after the check may hold the number.
    const missing = assignment.photoGallery.pending.length > 0 ? [] : notFound;
    const notSent = notSentYet(assignment, missing, now);
    body = (
      <View style={styles.body}>
        {viaAll ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={m.common.numbers.all}
            onPress={() => onShow(null)}
            scaleTo={1}
            hitSlop={{ top: theme.space.md, bottom: theme.space.md, left: theme.space.sm, right: theme.space.sm }}
            pressedStyle={styles.pressed}
            testID="review-numbers-sheet-back"
            style={styles.back}
          >
            <Icon name="chevronLeft" size={theme.sizes.icon.sm} color="textMuted" />
            <Text variant="link" color="textMuted">
              {m.common.numbers.all}
            </Text>
          </PressableScale>
        ) : null}
        <ReviewNumberCard
          // Another number must not carry this one's open disclosures.
          key={number.homeworkNumberId}
          number={number}
          result={verdicts.get(number.number)}
          doubt={doubt}
          missing={missingWord(number, { missing, notSent, marked })}
          photos={photos}
          lessonMode={lessonMode}
          onOpenPhoto={setPhoto}
          onHistory={() => onHistory(number.homeworkNumberId)}
        />
      </View>
    );
    footer = (
      <ReviewNumberFooter
        key={number.homeworkNumberId}
        number={number}
        doubt={doubt}
        saving={savingIds.includes(number.homeworkNumberId)}
        blocked={blocked}
        error={numberErrors[number.homeworkNumberId]}
        lost={lost.get(number.homeworkNumberId)}
        onRetry={() => onRetryLost(number.homeworkNumberId)}
        next={nextToMark(assignment, number.homeworkNumberId, doubts, { unseen, done, notSent })}
        onStatus={(status) => onStatus(number.homeworkNumberId, status)}
        onNext={onNext}
        onDone={onClose}
      />
    );
  } else if (assignment) {
    const prefix = tilePrefixLength(numbers);
    // A number that waits has no answer yet, whatever colour it had before the check: outlined, and not among «не решено».
    const groups = groupByStatus(
      numbers.map((entry) => ({ id: entry.homeworkNumberId, number: entry.number, status: waits(entry) ? null : entry.status, waiting: waits(entry) })),
    );
    body = (
      <View style={styles.grid}>
        {/* The tiles show the numbers themselves; only when they are cut to their tails is it said what they begin with. */}
        {prefix > 0 ? (
          <Text variant="small" color="textMuted" tabular>
            {format(m.common.numbers.prefix, { prefix: numbers[0]?.number.slice(0, prefix) ?? '' })}
          </Text>
        ) : null}
        {groups.map((group) => (
          <View key={group.status} style={styles.group}>
            <View style={styles.groupHead}>
              {group.status === 'none' ? null : <Icon name={STATUS_ICONS[group.status]} size={theme.sizes.icon.sm} tint={toneColor(group.status)} />}
              <Text variant="smallBold" accessibilityRole="header" style={{ color: toneColor(group.status) }}>
                {statusGroupTitle(group.status, group.numbers.length, statuses)}
              </Text>
            </View>
            <Tiles whole={prefix === 0}>
              {group.numbers.map((entry) => (
                <NumberTile
                  key={entry.id}
                  label={shortNumber(entry.number, prefix)}
                  status={entry.status}
                  waiting={entry.waiting}
                  icon={false}
                  onPress={() => onShow(entry.id)}
                  accessibilityLabel={format(m.common.numbers.tileA11y, {
                    number: entry.number,
                    status: entry.waiting ? m.teacher.review.aiUnsure : statusLabel(entry.status, statuses),
                  })}
                  testID={`review-numbers-sheet-${entry.number}`}
                  style={prefix > 0 ? styles.cellShort : null}
                />
              ))}
            </Tiles>
          </View>
        ))}
      </View>
    );
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={onClosed}
      closeLabel={m.common.actions.close}
      title={number ? format(dict.students.review.number, { n: number.number }) : m.common.numbers.all}
      // The grid as well: the window must not change under the finger between it and a number.
      size="wide"
      scrollKey={numberId ?? 'all'}
      footer={footer}
      testID="review-numbers-sheet"
    >
      {body}
      <FileViewerModal
        visible={photo !== null && number !== undefined}
        files={viewerPhotos(photos)}
        initialIndex={photo ?? 0}
        // The number first: the name of the homework is long, and the end of the line is cut.
        title={assignment && number ? `${format(dict.students.review.number, { n: number.number })} · ${homeworkAssignmentLabel(assignment, locale)}` : undefined}
        onClose={() => setPhoto(null)}
        testID="review-number-photo"
      />
    </BottomSheet>
  );
}

/** Whole numbers stand in three equal columns, in a wide sheet in four; the three-digit tails of a long set are small, seven to a phone row. */
function Tiles({ whole, children }: { whole: boolean; children: ReactNode }) {
  const styles = useStyles();
  const wide = useSheetWide();
  return whole ? <TileGrid columns={wide ? 4 : 3}>{children}</TileGrid> : <View style={styles.tiles}>{children}</View>;
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.sm },
  back: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  pressed: { opacity: 0.6 },
  grid: { gap: t.space.lg, paddingBottom: t.space.sm },
  group: { gap: t.space.sm },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  // Three-digit tails: 44-wide cells, seven to a phone row.
  cellShort: { width: t.sizes.tile, paddingHorizontal: 0 },
}));
