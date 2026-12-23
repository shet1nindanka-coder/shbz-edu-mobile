import { useMemo, useState } from 'react';
import { View } from 'react-native';

import type { ActiveLessonDto, GetLessonResponse, LessonItemDto, PhotoUpload } from '@/api/types';
import { PhotoSourceSheet } from '@/components/files';
import { formatInZone } from '@/domain/dates';
import { format, plural, useI18n } from '@/i18n';
import { useServerNow } from '@/services/clock';
import { makeStyles, useTheme } from '@/theme';
import { Card, Icon, Notice, Panel, Panels, Text, TextButton } from '@/ui';

import { LessonItemCard } from './lesson-item-card';
import { LessonNumberStrip, LessonPlan } from './lesson-numbers';
import { LessonSubmitSheet } from './lesson-submit-sheet';
import { LessonSummaryBar, LessonTimeLeft } from './lesson-summary-bar';
import { latestHandIn, lessonParts, pickLessonItemId, visibleLessonItems } from './logic';
import { lessonTopics } from './sync-model';
import { useLiveLesson } from './use-live-lesson';
import { usePhotoSource } from './use-photo-source';

export type LessonLiveProps = {
  data: GetLessonResponse;
  lesson: ActiveLessonDto;
  /** `serverClockOffset` of the response that carried the lesson. */
  serverOffsetMs: number;
  /** The tab is focused and the app is in the foreground. */
  live: boolean;
  /** Text of a failed re-read while the cached lesson stays on screen. */
  refreshError: string | null;
};

/**
 * The «Занятие» tab during a lesson (docs/spec/03-student-homework-lesson.md §1 L2; layout: docs/design/
 * glass-over-paper.md §8, §1a): a strip of the lesson's numbers — the main part, then the extra part once
 * every main item is closed — and ONE card, of the current number, with its statement, the check's remark
 * and the main action «Сдать фото» (camera first, then a look at the shots before they go to the check).
 * The tiles are coloured by the outcome; a student only chooses which number to look at. The extra part
 * that is still closed is a lock tile with its count at the end of the strip, not a sentence.
 */
export function LessonLive({ data, lesson, serverOffsetMs, live, refreshError }: LessonLiveProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.lessonView;
  const state = useLiveLesson(lesson, live);
  // The phase line (91 §2.2 item 3, site `setInterval(tick, 15_000)`): the lesson is open 5 minutes before
  // its start and 20 minutes after its end; outside the schedule the tab says until when.
  const nowMs = useServerNow(serverOffsetMs, 15_000);
  const overtime = nowMs >= Date.parse(lesson.endsAt);
  const phaseLine =
    nowMs < Date.parse(lesson.startsAt)
      ? format(t.opensEarly, { time: formatInZone(lesson.startsAt, 'time', locale, zone) ?? '' })
      : overtime
        ? format(t.overtime, { time: formatInZone(lesson.closesAt, 'time', locale, zone) ?? '' })
        : null;
  const maxPhotos = data.limits.maxPhotosPerSubmission;

  const parts = useMemo(() => lessonParts(lesson.items), [lesson.items]);
  const items = useMemo(() => visibleLessonItems(parts), [parts]);
  // The number whose card is shown; null = let the screen choose (the first that waits for the student).
  const [pickedId, setPickedId] = useState<string | null>(null);
  // «Сдать» on the whiteboard, over this tab: the student comes back for the outcome of that number. While the tab is in
  // front nothing but his own tap brings another card.
  const handIn = latestHandIn(items);
  const [seenHandInAt, setSeenHandInAt] = useState(handIn?.atMs ?? 0);
  const fresh = handIn !== null && handIn.atMs > seenHandInAt;
  if (fresh) setSeenHandInAt(handIn.atMs);
  const currentId = pickLessonItemId(items, fresh && !live ? handIn.itemId : pickedId);
  // The number the screen chose itself is kept too: once it is handed in (or marked by the teacher) another one waits for
  // the student, and the card would leave before it has shown the check and its outcome.
  if (currentId !== null && pickedId !== currentId) setPickedId(currentId);
  const current = items.find((item) => item.id === currentId) ?? null;
  // The extra part goes on after the main one: «6. № 118», not «1.» again.
  const currentIndex = current ? items.indexOf(current) + 1 : 0;
  // One topic is in the header; of several each number names its own. A tablet's plan has them over the numbers.
  const severalTopics = lessonTopics(items).length > 1;

  // The item whose photos are being taken, and the shots waiting for «Отправить на проверку».
  const [target, setTarget] = useState<LessonItemDto | null>(null);
  const [draft, setDraft] = useState<PhotoUpload[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);

  const source = usePhotoSource(maxPhotos - draft.length, (files) => {
    setDraft((current) => [...current, ...files].slice(0, maxPhotos));
    setPreviewOpen(true);
  });
  const { clearProblem, openSheet } = source;

  const begin = (item: LessonItemDto) => {
    // New shots replace the ones of a hand-in that failed.
    state.forgetFailed(item.id);
    setTarget(item);
    setDraft([]);
    // A preview that is still marked open was never presented (iOS refuses a modal asked for while the
    // system picker is still leaving the screen, and React Native does not ask again): the cards could only
    // be pressed because it is not on screen. Drop it, so the next pick presents a fresh sheet.
    setPreviewOpen(false);
    clearProblem();
    openSheet();
  };
  const closePreview = () => {
    setPreviewOpen(false);
    setDraft([]);
    clearProblem();
  };
  const send = () => {
    if (target && draft.length > 0) state.submit(target, draft);
    closePreview();
  };

  // `previewOpen` is deliberately not part of it: the open preview is a modal that covers the cards anyway,
  // and if it failed to appear the cards must stay usable — otherwise nothing on screen could reset it.
  const submitDisabled = state.uploadingItemId !== null || !data.lessonCheckAvailable || state.limit.waiting || source.preparing;

  const isTarget = current !== null && target?.id === current.id;
  // A repeat cannot help a number that is closed meanwhile, or whose shots have arrived after all and are being checked.
  const resendable = current !== null && current.canSubmit && state.canResend(current.id);

  const notices = (
    <>
      {phaseLine ? (
        <Text variant="smallStrong" color={overtime ? 'yellowText' : 'greenText'} accessibilityLiveRegion="polite" testID="lesson-phase-line">
          {phaseLine}
        </Text>
      ) : null}
      {refreshError ? <Notice tone="error" text={refreshError} testID="lesson-refresh-error" /> : null}
      {!data.lessonCheckAvailable ? (
        <Notice tone="warning" text={dict.apiStudent.lessonSubmissions.disabled} testID="lesson-check-disabled" />
      ) : null}
      {state.pollBroken ? (
        <Notice
          tone="error"
          text={m.studentWork.check.pollBroken}
          action={<TextButton label={dict.common.retry} onPress={state.retryPoll} testID="lesson-poll-retry" />}
          testID="lesson-poll-broken"
        />
      ) : null}
    </>
  );
  const card = current ? (
    <LessonItemCard
      // Another number must not carry this one's notices.
      key={current.id}
      item={current}
      index={currentIndex}
      topicTitle={severalTopics && !theme.tablet ? current.topicTitle : null}
      maxPhotos={maxPhotos}
      uploading={state.uploadingItemId === current.id}
      uploadPercent={state.uploadPercent}
      submitDisabled={submitDisabled}
      // A cool-down locks the button of every number, also the ones never tried (90-addendum-1 A.3).
      wait={state.limit}
      submitError={state.submitErrors[current.id] ?? null}
      // The kept shots are nowhere else, and the ✕ would throw them away with the notice (95-sync-student §2.2 item 6).
      onDismissSubmitError={resendable ? undefined : () => state.forgetFailed(current.id)}
      onResend={resendable ? () => state.resend(current) : undefined}
      pickProblem={isTarget && !previewOpen ? source.problem : null}
      onDismissPickProblem={clearProblem}
      preparing={isTarget && source.preparing && !previewOpen}
      onSubmit={begin}
      // In the 20 minutes after the end the clock counts to the moment submissions close.
      aside={<LessonTimeLeft endsAtDeviceMs={Date.parse(overtime ? lesson.closesAt : lesson.endsAt) - serverOffsetMs} />}
      style={theme.tablet ? styles.cardWide : undefined}
    />
  ) : null;
  const closed = format(m.studentWork.lesson.closedOf, { closed: parts.closedMain, total: parts.main.length });
  // The extra part, while it is closed: a lock and how many numbers wait behind it. The site's two lines
  // («Откроется, когда…», «Ещё 2 номера — и…») are what a screen reader hears.
  const locked =
    parts.extra.length > 0 && !parts.extraUnlocked ? (
      <View
        accessible
        accessibilityLabel={`${t.extraLocked}. ${format(t.extraLockedHint, { count: plural(locale, parts.remainingMain, t.problemForms) })}`}
        style={styles.locked}
        testID="lesson-extra-locked"
      >
        <Icon name="lock" size={16} color="textMuted" />
        <Text variant="tile" color="textMuted" tabular>
          {parts.extra.length}
        </Text>
      </View>
    ) : null;
  // No summary at all when the lesson has no items (93-sync-student §2.9 item 6).
  const summary =
    items.length > 0 ? (
      <LessonSummaryBar lesson={lesson} nowMs={nowMs} closedMain={parts.closedMain} mainTotal={parts.main.length} hasExtra={parts.extra.length > 0} />
    ) : null;
  const noItems = (
    <Card dashed testID="lesson-no-items">
      <Text variant="small" color="textMuted">
        {m.studentWork.lesson.noItems}
      </Text>
    </Card>
  );

  return (
    <View style={[styles.root, theme.tablet ? styles.rootWide : null]} testID="lesson-live">
      {theme.tablet ? (
        // Tablet (docs/design/glass-over-paper.md §1 rule 7): the current number on the left, the plan of
        // the lesson — its numbers by topic — on the right, both down to the dock.
        <>
          {notices}
          {summary}
          <Panels>
            {card ?? <Panel weight={3}>{noItems}</Panel>}
            <Panel
              weight={2}
              header={
                <Text variant="sectionTitle" accessibilityRole="header">
                  {m.studentWork.lesson.plan}
                </Text>
              }
              testID="lesson-items"
            >
              <LessonPlan items={items} currentId={currentId} onSelect={setPickedId} />
              {locked}
            </Panel>
          </Panels>
        </>
      ) : (
        <>
          {notices}
          {summary}
          {items.length === 0 ? (
            noItems
          ) : (
            // The tiles are the progress: «Закрыто 1 из 3» is said to a screen reader, not printed above them.
            <LessonNumberStrip items={items} currentId={currentId} onSelect={setPickedId} accessibilityLabel={closed} trailing={locked} visible={live} />
          )}
          {card}
        </>
      )}

      <PhotoSourceSheet
        visible={source.sheetOpen}
        onClose={source.closeSheet}
        onSelect={source.select}
        title={m.common.photos.add}
        cameraAccessibilityLabel={target ? format(t.takePhotoAria, { number: target.number }) : undefined}
      />
      {/* Photos added from the open preview are cropped in a window presented from the preview's own. */}
      {previewOpen ? null : source.cropSheet}
      <LessonSubmitSheet
        visible={previewOpen}
        number={target?.number ?? ''}
        photos={draft}
        maxPhotos={maxPhotos}
        preparing={source.preparing}
        problem={previewOpen ? source.problem : null}
        onDismissProblem={clearProblem}
        onAddFromCamera={() => source.select('camera')}
        onAddFromLibrary={() => source.select('library')}
        onRemove={(index) => setDraft((current) => current.filter((_, position) => position !== index))}
        onSend={send}
        onClose={closePreview}
        overlay={previewOpen ? source.cropSheet : null}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.block },
  rootWide: { flex: 1, minHeight: 0 },
  cardWide: { flex: 3, minWidth: 0 },
  // A tile of the strip's size that cannot be pressed: dashed, no fill.
  locked: {
    height: t.sizes.tile,
    minWidth: t.sizes.tile,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.xxs,
    paddingHorizontal: t.space.md,
    borderRadius: t.radii.md,
    borderWidth: t.borders.hairline,
    borderStyle: 'dashed',
    borderColor: t.colors.line2,
  },
}));
