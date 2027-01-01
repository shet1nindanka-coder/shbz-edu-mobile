import { useState } from 'react';
import { View } from 'react-native';

import type { HomeworkPhotoGallery, SolutionVerdict, TeacherHomeworkCheck } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { PhotoThumb } from '@/components/files';
import { formatInZone } from '@/domain/dates';
import { pastMomentInWords } from '@/domain/lesson-when';
import { zonedDayKey } from '@/domain/time-zone';
import { format, plural, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { accessibilityLabelOf, Card, Chip, Icon, PressableScale, Spinner, Text, type IconName } from '@/ui';

import { checkMoments, countVerdicts } from './review-logic';

export type ReviewCheckHistoryProps = {
  /** Newest first, at most 15. */
  checks: readonly TeacherHomeworkCheck[];
  /** When the photos of each run were handed in. */
  gallery: HomeworkPhotoGallery;
  /** Id of the latest finished check — it carries the «Текущая» mark. */
  currentId: string | null;
  /** The unsolved numbers no check has found, once the deadline is over (`UnfoundNumbers.ofCheck`): said in the row of the latest finished one. */
  missing: readonly string[];
  /** «Сейчас» of «сегодня, 16:37»: the words that stand over the photos. */
  now: number;
  onOpenPhoto: (check: TeacherHomeworkCheck, index: number) => void;
  testID?: string;
};

const VERDICT_ORDER: readonly SolutionVerdict[] = ['CORRECT', 'INCORRECT', 'UNCERTAIN'];

/** More numbers than this do not make a line: thirty-one of them were a column (Игорь, round 9). All are spoken. */
const NUMBERS_NAMED = 6;

/** The glyph of a verdict count: the status marks' check and cross, a dashed circle for «ИИ не уверен». */
const VERDICT_ICONS: Record<SolutionVerdict, IconName> = { CORRECT: 'check', INCORRECT: 'close', UNCERTAIN: 'circleDashed' };

/**
 * "Check history" of one homework (docs/spec/04-teacher-students.md S4 item 4): every AI check run,
 * newest first, as rows — when the photos were handed in, the time that stands over them, and on the right the verdict counts as glyphs with numbers (errors in
 * red); a failed run carries the red «Сбой», a running one a spinner. The newest finished run is the
 * current one by its place; «Текущая», «Выполняется» and the worded counts are spoken (docs/design/
 * glass-over-paper.md §1a). A run that has results unfolds to the photos of that attempt and one verdict
 * per number; an answer that came long after the photos says when.
 */
export function ReviewCheckHistory({ checks, gallery, currentId, missing, now, onOpenPhoto, testID }: ReviewCheckHistoryProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.students.review;
  const [open, setOpen] = useState(false);
  const [openRuns, setOpenRuns] = useState<readonly string[]>([]);
  const moment = (iso: string) => pastMomentInWords(iso, now, locale, dict.planner.common.days, zone);
  const countLabel: Record<SolutionVerdict, string> = { CORRECT: t.countCorrect, INCORRECT: t.countIncorrect, UNCERTAIN: t.countUncertain };

  if (checks.length === 0) return null;

  const toggleRun = (checkId: string) =>
    setOpenRuns((current) => (current.includes(checkId) ? current.filter((id) => id !== checkId) : [...current, checkId]));

  return (
    <View testID={testID}>
      <DisclosureRow
        label={t.historyTitle}
        meta={`· ${checks.length}`}
        accessibilityLabel={`${t.historyTitle} · ${plural(locale, checks.length, t.runForms)}`}
        expanded={open}
        onToggle={() => setOpen((value) => !value)}
        testID={testID ? `${testID}-toggle` : undefined}
      />
      {open
        ? checks.map((check, index) => {
            const counts = countVerdicts(check.results);
            const expandable = check.results.length > 0;
            const expanded = expandable && openRuns.includes(check.id);
            const running = check.status === 'PENDING' || check.status === 'CHECKING';
            const { sentAt, checkedAt } = checkMoments(check, gallery);
            const when = moment(sentAt);
            const checked =
              checkedAt === null
                ? null
                : zonedDayKey(checkedAt, zone) === zonedDayKey(sentAt, zone)
                  ? format(m.teacher.review.checkedAt, { time: formatInZone(checkedAt, 'time', locale, zone) ?? '' })
                  : format(m.teacher.review.checkedOn, { when: moment(checkedAt) });
            const countsLine = VERDICT_ORDER.filter((verdict) => counts[verdict] > 0)
              .map((verdict) => format(countLabel[verdict], { n: counts[verdict] }))
              .join(' · ');
            const notFoundOf = (numbers: string) => (check.id === currentId && missing.length > 0 ? format(m.teacher.review.notOnPhotoOf, { numbers }) : null);
            const named = missing.slice(0, NUMBERS_NAMED).join(', ');
            const notFound = notFoundOf(missing.length > NUMBERS_NAMED ? format(m.teacher.review.questionsMore, { numbers: named, n: missing.length - NUMBERS_NAMED }) : named);
            const spokenNotFound = notFoundOf(missing.join(', '));
            const state = check.id === currentId ? t.current : running ? t.running : null;
            const header = (
              <>
                <View style={styles.runTexts}>
                  <Text variant="bodyStrong" tabular numberOfLines={1}>
                    {when}
                  </Text>
                  {notFound ? (
                    <Text variant="small" color="textMuted" testID={`review-check-missing-${check.id}`}>
                      {notFound}
                    </Text>
                  ) : null}
                </View>
                {/* A colour only for what went wrong: the failed run and the count of errors. */}
                {check.status === 'FAILED' ? (
                  <Chip tone="red" label={t.failed} />
                ) : running ? (
                  <Spinner size={theme.sizes.icon.sm} color="textMuted" />
                ) : (
                  VERDICT_ORDER.filter((verdict) => counts[verdict] > 0).map((verdict) => (
                    <View key={verdict} style={styles.count}>
                      <Icon name={VERDICT_ICONS[verdict]} size={theme.sizes.icon.sm} color={verdict === 'INCORRECT' ? 'redText' : 'textMuted'} />
                      <Text variant="small" color={verdict === 'INCORRECT' ? 'redText' : 'textMuted'} tabular>
                        {counts[verdict]}
                      </Text>
                    </View>
                  ))
                )}
                {expandable ? <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={theme.sizes.icon.sm} color="textMuted" /> : null}
              </>
            );
            return (
              <View key={check.id} style={index < checks.length - 1 ? styles.divider : null} testID={`review-check-${check.id}`}>
                {expandable ? (
                  <PressableScale
                    accessibilityRole="button"
                    // One element for screen readers: the state and the verdict counts are spoken too.
                    accessibilityLabel={accessibilityLabelOf([when, check.status === 'FAILED' ? t.failed : state, countsLine, spokenNotFound, t.showVerdicts])}
                    accessibilityState={{ expanded }}
                    scaleTo={1}
                    onPress={() => toggleRun(check.id)}
                    testID={`review-check-toggle-${check.id}`}
                    style={styles.run}
                    pressedStyle={styles.pressed}
                  >
                    {header}
                  </PressableScale>
                ) : (
                  <View accessibilityLabel={accessibilityLabelOf([when, check.status === 'FAILED' ? t.failed : state, countsLine, spokenNotFound])} style={styles.run}>
                    {header}
                  </View>
                )}
                {expanded ? (
                  <Card style={styles.details}>
                    {checked ? (
                      <Text variant="small" color="textMuted" testID={`review-check-answered-${check.id}`}>
                        {checked}
                      </Text>
                    ) : null}
                    {check.photos.length > 0 ? (
                      <View accessibilityLabel={t.attemptPhotos} style={styles.photos}>
                        {check.photos.map((photo, photoIndex) => (
                          <PhotoThumb
                            key={photo.fileId}
                            fileId={photo.fileId}
                            name={photo.originalName}
                            size={theme.sizes.control.lg}
                            onPress={() => onOpenPhoto(check, photoIndex)}
                            testID={`review-check-photo-${photo.fileId}`}
                          />
                        ))}
                      </View>
                    ) : null}
                    <View>
                      {check.results.map((result) => (
                        <View key={result.number} style={styles.verdict}>
                          <Text variant="smallBold" tabular>
                            {result.number}
                          </Text>
                          <Text variant="small" color={result.verdict === 'INCORRECT' ? 'redText' : 'textMuted'} style={styles.verdictText}>
                            {result.verdict === 'UNCERTAIN' ? m.teacher.review.aiUnsureYours : t.verdict[result.verdict].short}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </Card>
                ) : null}
              </View>
            );
          })
        : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  run: { minHeight: t.sizes.row, flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.sm },
  runTexts: { flex: 1, minWidth: 0 },
  count: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxxs },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  pressed: { opacity: 0.6 },
  details: { gap: t.space.md, marginBottom: t.space.md },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  verdict: { flexDirection: 'row', alignItems: 'baseline', gap: t.space.md, paddingVertical: t.space.xxxs },
  verdictText: { flex: 1, minWidth: 0 },
}));
