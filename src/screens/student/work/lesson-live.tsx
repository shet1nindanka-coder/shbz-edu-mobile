import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { qk, useApi } from '@/api';
import type { ActiveLessonDto, GetLessonResponse, LessonItemDto, ScheduleLessonDto } from '@/api/types';
import { useAiConsent } from '@/components/ai-consent';
import { PhotoSourceSheet } from '@/components/files';
import { formatInZone } from '@/domain/dates';
import { keepEnd, keepTogether } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { unsentPhotos, useUnsentOfLesson } from '@/providers';
import { useServerNow } from '@/services/clock';
import { isOnline } from '@/services/network';
import type { UnsentPhoto } from '@/services/unsent-photos';
import { makeStyles, useTheme } from '@/theme';
import { Card, Icon, Notice, Panel, Panels, PressableScale, Screen, Text, TextButton, floatingWindow, useDockInset, useEventAnnouncement, useFloatingInset } from '@/ui';

import { boardAnswerStands, keepBoardAnswer, useBoardAnswer } from './board-answer';
import { isTyping } from './is-typing';
import { KeptRoom } from './kept-room';
import { LessonItemCard } from './lesson-item-card';
import { LessonPhoneNumbers, LessonPlan } from './lesson-numbers';
import { LessonRequests } from './lesson-requests';
import { LessonSubmitSheet } from './lesson-submit-sheet';
import { LessonSummaryBar } from './lesson-summary-bar';
import { coveredByWindow, isAllHandedIn, latestHandIn, lessonParts, lessonProgress, lockHolds, pickLessonItemId, solvedInHomeworks, visibleLessonItems, waitsForTeacher } from './logic';
import { lessonTopics } from './sync-model';
import { useFirstHandIn } from './use-first-hand-in';
import { useLiveLesson } from './use-live-lesson';
import { usePhotoSource } from './use-photo-source';
import { useBringIntoSight, usePutBack } from './use-scroll-to';

/** How long the lock of the extra part explains itself. */
const LOCK_LINE_MS = 6000;
/** A formula is drawn after its card: for so long the button is still looked for under the window of the call. */
const BUTTON_SETTLE_MS = 700;
/** … and once more by itself, when the page has got its room for that window. */
const UNCOVER_AGAIN_MS = 350;

const NO_SHOTS: readonly UnsentPhoto[] = [];

export type LessonLiveProps = {
  header: ReactNode;
  data: GetLessonResponse;
  lesson: ActiveLessonDto;
  /** The student's whole schedule, as far as it is known: his requests to join other lessons. */
  lessons: readonly ScheduleLessonDto[] | undefined;
  /** `serverClockOffset` of the response that carried the lesson. */
  serverOffsetMs: number;
  /** The tab is focused and the app is in the foreground. */
  live: boolean;
  /** Over everything else of the page: the other lessons of his that are open (`OtherLessons`), and why one of them did not open. */
  top?: ReactNode;
  /** The camera, the crop or «Решение № …» is in his hands, or a solution is on its way: another lesson does not take the page meanwhile. */
  onAtWork?: (atWork: boolean) => void;
  /** The number a link asks for (`?number=`), until it is followed. */
  asked?: string;
  /** Text of a failed re-read while the cached lesson stays on screen. */
  refreshError: string | null;
  refreshing: boolean;
  onRefresh: () => void;
};

/**
 * The «Занятие» tab during a lesson (docs/spec/03-student-homework-lesson.md §1 L2; layout: docs/design/
 * glass-over-paper.md §8, §1a): a strip of the lesson's numbers — the main part, then the extra part once
 * every main item is closed — and ONE card, of the current number, with its statement, the check's remark
 * and the main action «Сдать фото» (camera first, then a look at the shots before they go to the check).
 * The tiles are coloured by the outcome; a student only chooses which number to look at. The extra part
 * that is still closed is a lock tile with its count at the end of the strip; a press on it says for a moment when it opens.
 * Over everything stand the other lessons of his that are open (`top`), then his requests to join other ones (`LessonRequests`), if he has any.
 *
 * The shots of a number lie in one place from the camera until the lesson has taken them (`@/services/unsent-photos`): the window that
 * shows them, a hand-in that has not arrived, another tab and a restart find the same ones, and only their own ✕ erases them.
 *
 * Who has not answered about the AI as he came in (101 §7) is asked at the hand-in (100 §5): the window about the AI stands between «Сдать на проверку» and the hand-in, over the shots; after
 * either answer they go, closed without one they stay where they are. Without the AI a solution is taken all the same and waits for the teacher.
 *
 * It draws the `Screen` itself, and its windows — the source of a photo, the crop, «Решение № 402» — beside it: a tablet that is split
 * swaps the panels for a page, and the number he was on and the shots he was looking at stay (round 6).
 */
export function LessonLive({ header, data, lesson, lessons, serverOffsetMs, live, top, onAtWork, asked, refreshError, refreshing, onRefresh }: LessonLiveProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.lessonView;
  const state = useLiveLesson(lesson, live);
  const consent = useAiConsent(data.aiMode);
  // The phase line (91 §2.2 item 3, site `setInterval(tick, 15_000)`): the lesson is open 5 minutes before
  // its start and 20 minutes after its end; outside the schedule the tab says until when.
  const nowMs = useServerNow(serverOffsetMs, 15_000);
  const maxPhotos = data.limits.maxPhotosPerSubmission;

  const parts = useMemo(() => lessonParts(lesson.items), [lesson.items]);
  const items = useMemo(() => visibleLessonItems(parts), [parts]);
  // The item whose photos are being taken, and the shots of every number that are on the phone.
  const [target, setTarget] = useState<LessonItemDto | null>(null);
  const onPhone = useUnsentOfLesson(lesson.lessonId);
  const shotsOf = (itemId: string | undefined) => (itemId === undefined ? NO_SHOTS : (onPhone.get(itemId)?.photos ?? NO_SHOTS)).filter((shot) => shot.status !== 'cropping');
  /** Sent, and the lesson has not said that it has them. */
  const hasNotArrived = (itemId: string) => state.uploadingItemId !== itemId && shotsOf(itemId).some((shot) => shot.tried);
  const unsentIds: ReadonlySet<string> = new Set(items.filter((item) => item.canSubmit && hasNotArrived(item.id)).map((item) => item.id));

  const draft = shotsOf(target?.id);
  const [previewOpen, setPreviewOpen] = useState(false);

  const source = usePhotoSource({
    limit: maxPhotos - draft.length,
    place: target ? { kind: 'lesson', id: target.id, lessonId: lesson.lessonId } : null,
    subject: target ? format(m.studentWork.photos.cropNumber, { n: target.number }) : undefined,
    onTaken: () => {
      if (target) state.forgetFailure(target.id);
      setPreviewOpen(true);
    },
  });
  const { clearProblem, openSheet } = source;
  /** He has the camera, the crop or «Решение № …» of this number open: its shots are in his hands, not forgotten. */
  const isAtWork = (itemId: string) => target?.id === itemId && (previewOpen || source.sheetOpen || source.preparing || onPhone.get(itemId)?.photos.some((shot) => shot.status === 'cropping') === true);
  const atWork = state.uploadingItemId !== null || (target !== null && isAtWork(target.id));
  useEffect(() => {
    onAtWork?.(atWork);
  }, [atWork, onAtWork]);
  // … nor of the next lesson, once this page has gone.
  useEffect(() => () => onAtWork?.(false), [onAtWork]);
  // Taken and never handed in: after a restart nothing but the card of that number knew of them (Мария, round 10).
  const keptIds: ReadonlySet<string> = new Set(
    items.filter((item) => item.canSubmit && !unsentIds.has(item.id) && state.uploadingItemId !== item.id && shotsOf(item.id).length > 0 && !isAtWork(item.id)).map((item) => item.id),
  );

  const overtime = nowMs >= Date.parse(lesson.endsAt);
  const isFinished = overtime && isAllHandedIn(items, unsentIds.size + keptIds.size);
  const phaseLine =
    nowMs < Date.parse(lesson.startsAt)
      ? format(lesson.items.length > 0 ? m.studentWork.lesson.opensEarly : m.studentWork.lesson.starts, { time: formatInZone(lesson.startsAt, 'time', locale, zone) ?? '' })
      : overtime
        ? isFinished
          ? // Nothing to hand in: the site's «…но сдать номера ещё можно до …» called to it. In the words of «Обзор»: the teacher has not finished it.
            dict.schedule.nextUp.kickerOvertime
          : format(t.overtime, { time: formatInZone(lesson.closesAt, 'time', locale, zone) ?? '' })
        : null;

  // The number whose card is shown; null = let the screen choose: the one whose solution has not arrived — after a restart the page opened
  // on another, and he pressed them all to find it (Полина) —, else one with a photo that was not handed in, else the first that waits for the
  // student. `own` — he has pressed its tile.
  const [picked, setPicked] = useState<{ id: string; own: boolean } | null>(null);
  // «Сдать» on the whiteboard, over this tab: the student comes back for the outcome of that number. While the tab is in
  // front nothing but his own tap brings another card.
  const handIn = latestHandIn(items);
  const [seenHandInAt, setSeenHandInAt] = useState(handIn?.atMs ?? 0);
  const fresh = handIn !== null && handIn.atMs > seenHandInAt;
  if (fresh) setSeenHandInAt(handIn.atMs);
  // A link opens its number once: after that the tiles are his, though it may still stand in the address.
  const [followedAsk, setFollowedAsk] = useState<string | undefined>(undefined);
  const askedItem = asked === undefined || asked === followedAsk ? undefined : items.find((item) => item.number === asked);
  if (askedItem || (asked === undefined && followedAsk !== undefined)) setFollowedAsk(asked);
  const chosen = askedItem?.id ?? (fresh && !live ? handIn.itemId : null);
  const [firstOnPhone] = [...unsentIds, ...keptIds];
  const currentId = pickLessonItemId(items, chosen ?? (picked?.own ? picked.id : (firstOnPhone ?? picked?.id ?? null)));
  // The number the screen chose itself is kept too: once it is handed in (or marked by the teacher) another one waits for
  // the student, and the card would leave before it has shown the check and its outcome.
  if (currentId !== null && (picked?.id !== currentId || (chosen !== null && !picked.own))) setPicked({ id: currentId, own: chosen !== null || picked?.own === true });
  const current = items.find((item) => item.id === currentId) ?? null;
  // The extra part goes on after the main one: «6. № 118», not «1.» again.
  const currentIndex = current ? items.indexOf(current) + 1 : 0;
  // One topic is in the header; of several each number names its own. A tablet's plan has them over the numbers.
  const severalTopics = lessonTopics(items).length > 1;

  // The homeworks as the app has them (`studentWork` events keep them fresh); asked for only when it has none.
  const api = useApi();
  const homeworks = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
    staleTime: Infinity,
  });
  // Until he has handed in anything at all, here or in a homework, the card says how it is done.
  const firstHandIn = useFirstHandIn();
  const solved = useMemo(() => solvedInHomeworks(homeworks.data?.assignments ?? []), [homeworks.data]);

  /** A repeat of the same shots can help (`canSendAgain`). */
  const goesAgain = (item: LessonItemDto) => hasNotArrived(item.id) && state.failures[item.id]?.again !== false;
  // When the extra part opens: said for a moment in place of the line over the numbers, or until the next press.
  const [lockLine, setLockLine] = useState(false);
  useEffect(() => {
    if (!lockLine) return;
    const timer = setTimeout(() => setLockLine(false), LOCK_LINE_MS);
    return () => clearTimeout(timer);
  }, [lockLine]);
  const announce = useEventAnnouncement(live);

  // «Сдать» on the whiteboard, and he was here before the lesson answered: that nothing is handed in is said here, and the board asks again.
  const navigation = useAppNavigation();
  const queryClient = useQueryClient();
  const keptAnswer = useBoardAnswer(lesson.lessonId);
  const boardAnswer = boardAnswerStands(keptAnswer, handIn?.atMs ?? null) ? keptAnswer : null;
  const boardTitle = boardAnswer?.items ? m.studentWork.lesson.boardChoice : m.studentWork.lesson.boardFailed;
  useEffect(() => {
    if (keptAnswer && !boardAnswer) keepBoardAnswer(queryClient, lesson.lessonId, null);
  }, [boardAnswer, keptAnswer, lesson.lessonId, queryClient]);
  useEffect(() => {
    if (!live || !boardAnswer || boardAnswer.spoken) return;
    keepBoardAnswer(queryClient, lesson.lessonId, { ...boardAnswer, spoken: true });
    announce([boardTitle, boardAnswer.reason].filter(Boolean).join('. '));
  }, [announce, boardAnswer, boardTitle, lesson.lessonId, live, queryClient]);
  const select = (itemId: string) => {
    setLockLine(false);
    setPicked({ id: itemId, own: true });
  };

  /** The window with the shots of a number: to look at them, take one off, add one. */
  const openShots = (item: LessonItemDto) => {
    setTarget(item);
    clearProblem();
    // Marked open and not on the screen (below): closed and asked for once more.
    if (previewOpen) setPreviewOpen(false);
    setTimeout(() => setPreviewOpen(true), 0);
  };
  /** The shots of a number go to the lesson, as both are now: it may have got a hand-in since the camera was opened, or while he was reading. */
  const sendShots = (itemId: string) => {
    const item = items.find((entry) => entry.id === itemId) ?? (target?.id === itemId ? target : null);
    const shots = shotsOf(itemId);
    if (item && shots.length > 0) state.submit(item, shots);
  };
  const sendShotsRef = useRef(sendShots);
  useEffect(() => {
    sendShotsRef.current = sendShots;
  });
  /** Closed without an answer nothing goes on. Without the internet he is not asked: the press is answered as ever. */
  const withConsent = async (go: () => void) => {
    if (consent.mode !== 'ask' || !isOnline() || (await consent.ask()) !== 'dismissed') go();
  };
  const begin = (item: LessonItemDto) => {
    // A solution that has not arrived goes again as it is, in one press — after the one that is on its way: its window says so.
    if (goesAgain(item) && state.uploadingItemId === null) {
      void withConsent(() => sendShotsRef.current(item.id));
      return;
    }
    // Shots taken before and not sent: the same window with them.
    if (shotsOf(item.id).length > 0) {
      openShots(item);
      return;
    }
    setTarget(item);
    clearProblem();
    // A preview that is still marked open was never presented (iOS refuses a modal asked for while the
    // system picker is still leaving the screen, and React Native does not ask again): the cards could only
    // be pressed because it is not on screen. Drop it, so the next pick presents a fresh sheet.
    setPreviewOpen(false);
    openSheet();
  };
  // Nothing is asked and nothing is lost: the shots stay with their number, and its button says how many.
  const closePreview = () => {
    setPreviewOpen(false);
    clearProblem();
  };
  const send = () => {
    if (!target || draft.length === 0) return closePreview();
    void withConsent(() => {
      sendShotsRef.current(target.id);
      closePreview();
    });
  };

  // `previewOpen` is deliberately not part of it: the open preview is a modal that covers the cards anyway,
  // and if it failed to appear the cards must stay usable — otherwise nothing on screen could reset it.
  // A solution on its way locks its own number alone: the camera of another one opens meanwhile, and its «Отправить» waits.
  const submitDisabled = state.limit.waiting || source.preparing;

  const isTarget = current !== null && target?.id === current.id;
  const failure = current ? (state.failures[current.id] ?? null) : null;
  // Nothing to say of a number that is closed meanwhile, or whose shots have arrived after all and are being checked.
  const notArrived = current !== null && current.canSubmit && (failure ? !failure.closed : hasNotArrived(current.id));
  const sending = lesson.items.find((item) => item.id === state.uploadingItemId) ?? null;

  // The window of a call opens on the lower half of the page, where the main button is: when the window comes or grows, when another
  // number is picked and when the button changes, the page goes up by as much as is missing, never past the numbers. Not while he types.
  const dockInset = useDockInset();
  // The scroller of the page on a phone.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const windowRoom = useFloatingInset();
  const numbersRef = useRef<ViewInstance>(null);
  const submitRef = useRef<ViewInstance>(null);
  const bringIntoSight = useBringIntoSight(scrollRef, { underStatusBar: true });
  const { moved, putBack } = usePutBack(scrollRef);
  const clearUntil = useRef(0);
  const uncover = () => {
    if (theme.tablet || !live || floatingWindow() === null || isTyping()) return;
    bringIntoSight(submitRef.current, numbersRef.current, coveredByWindow(dockInset, floatingWindow()), moved);
  };
  const putBackQuietly = () => {
    if (!theme.tablet && !isTyping()) putBack();
  };
  const uncoverRef = useRef(uncover);
  const putBackRef = useRef(putBackQuietly);
  useEffect(() => {
    uncoverRef.current = uncover;
    putBackRef.current = putBackQuietly;
  });
  const button = current ? `${current.id} ${current.canSubmit} ${current.submission?.id ?? ''} ${shotsOf(current.id).length} ${notArrived}` : '';
  const [grown, setGrown] = useState({ room: windowRoom, n: 0 });
  if (grown.room !== windowRoom) setGrown({ room: windowRoom, n: windowRoom > grown.room ? grown.n + 1 : grown.n });
  useEffect(() => {
    clearUntil.current = Date.now() + BUTTON_SETTLE_MS;
    const timer = setTimeout(() => uncoverRef.current(), 0);
    // Coming back from the page of the call, the list has got its room for the window a frame later than it is asked to go there: it stopped at
    // its old end, and half of the button stayed under the capsule on a small phone. In sight already, nothing moves.
    const again = setTimeout(() => uncoverRef.current(), UNCOVER_AGAIN_MS);
    return () => {
      clearTimeout(timer);
      clearTimeout(again);
    };
  }, [button, grown.n, live]);
  // The window has gone: the call has ended, or it has the whole screen and he comes back from it.
  const isFree = live && windowRoom === 0;
  useEffect(() => {
    if (!isFree) return;
    const timer = setTimeout(() => putBackRef.current(), 0);
    return () => clearTimeout(timer);
  }, [isFree]);

  const notices = (
    <>
      {top}
      {boardAnswer ? (
        <Notice
          tone="warning"
          title={boardAnswer.reason ? boardTitle : undefined}
          text={boardAnswer.reason ?? boardTitle}
          announcement={null}
          action={<TextButton label={m.studentWork.lesson.toBoard} onPress={() => navigation.open({ screen: 'board.main', lessonId: lesson.lessonId })} testID="lesson-board-answer-open" />}
          onDismiss={() => keepBoardAnswer(queryClient, lesson.lessonId, null)}
          dismissLabel={m.common.actions.close}
          testID="lesson-board-answer"
        />
      ) : null}
      <LessonRequests lessons={lessons} currentId={lesson.lessonId} nowMs={nowMs} />
      {phaseLine ? (
        <Text variant="smallStrong" color={isFinished ? 'label' : overtime ? 'yellowText' : 'greenText'} accessibilityLiveRegion="polite" testID="lesson-phase-line">
          {phaseLine}
        </Text>
      ) : null}
      {refreshError ? <Notice tone="error" text={refreshError} testID="lesson-refresh-error" /> : null}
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
      notArrived={notArrived ? { reason: failure?.reason ?? null } : null}
      // It is true for as long as the shots wait; what a repeat cannot help is said once.
      onDismissNotArrived={goesAgain(current) ? undefined : () => state.closeFailure(current.id)}
      onOpenPhotos={shotsOf(current.id).length > 0 ? () => openShots(current) : undefined}
      again={goesAgain(current)}
      pickProblem={isTarget && !previewOpen ? source.problem : null}
      onDismissPickProblem={clearProblem}
      preparing={isTarget && source.preparing && !previewOpen}
      solvedInHomework={solved.has(current.homeworkNumberId)}
      showNotebook={firstHandIn && handIn === null}
      kept={shotsOf(current.id).length}
      onSubmit={begin}
      submitRef={submitRef}
      onSubmitLayout={() => {
        if (Date.now() < clearUntil.current) uncover();
      }}
      style={theme.tablet ? styles.cardWide : undefined}
    />
  ) : null;
  const progress = lessonProgress(parts);
  const closed = format(m.studentWork.lesson.closedOf, { closed: progress.done, total: progress.total });
  // The extra part, while it is closed: a lock and how many numbers wait behind it. When it opens is said to a screen reader at once and
  // shown by a press: «2 номера откроются, когда решишь ещё 4», of the last two — «… после № 207, 211».
  const holds = lockHolds(parts);
  const lockForms = m.studentWork.lesson.extraLocked;
  const lockWords =
    holds === null
      ? ''
      : 'names' in holds
        ? format(plural(locale, parts.extra.length, lockForms.afterForms), { numbers: keepTogether(holds.names.join(', ')) })
        : format(plural(locale, parts.extra.length, holds.of === null ? lockForms.moreForms : lockForms.moreOfForms), { left: holds.left, of: holds.of ?? holds.left });
  const locked =
    parts.extra.length > 0 && !parts.extraUnlocked ? (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={lockWords}
        onPress={() => {
          if (!lockLine) announce(lockWords);
          setLockLine(!lockLine);
        }}
        style={[styles.locked, theme.tablet ? styles.lockedPlan : null]}
        testID="lesson-extra-locked"
      >
        <Icon name="lock" size={16} color="textMuted" />
        <Text variant="tile" color="textMuted" tabular>
          {parts.extra.length}
        </Text>
      </PressableScale>
    ) : null;
  const summary = (
    <LessonSummaryBar
      lesson={lesson}
      nowMs={nowMs}
      serverOffsetMs={serverOffsetMs}
      progress={progress}
      withTeacher={items.filter(waitsForTeacher).length}
      notSent={unsentIds.size}
      kept={keptIds.size}
      // On a tablet the lock stands in the other panel, a screen away: it answers beside itself.
      note={!theme.tablet && locked && lockLine ? lockWords : null}
    />
  );
  const noItems = (
    <Text variant="small" color="textMuted" testID="lesson-no-items">
      {overtime ? m.studentWork.lesson.noItemsOver : m.studentWork.lesson.noItems}
    </Text>
  );

  const page = (
    <View style={[styles.root, theme.tablet ? styles.rootWide : null]} testID="lesson-live">
      {theme.tablet ? (
        // Tablet (docs/design/glass-over-paper.md §1 rule 7): the current number on the left, the plan of
        // the lesson — its numbers by topic — on the right, both down to the dock. A plan of nothing is not drawn.
        <>
          {notices}
          {summary}
          {items.length === 0 ? (
            <Panels>
              <Panel>{noItems}</Panel>
            </Panels>
          ) : (
            <Panels>
              {card}
              <Panel
                weight={2}
                header={
                  <Text variant="sectionTitle" accessibilityRole="header">
                    {m.studentWork.lesson.plan}
                  </Text>
                }
                testID="lesson-items"
              >
                <LessonPlan items={items} currentId={currentId} sendingId={state.uploadingItemId} unsentIds={unsentIds} keptIds={keptIds} onSelect={select} />
                {locked ? (
                  <View style={styles.lockRow}>
                    {locked}
                    {lockLine ? (
                      <Text variant="smallStrong" color="label" numberOfLines={2} style={styles.lockLine} testID="lesson-extra-locked-line">
                        {lockWords}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </Panel>
            </Panels>
          )}
        </>
      ) : (        <>
          {notices}
          {summary}
          {items.length === 0 ? (
            <Card dashed>{noItems}</Card>
          ) : (
            // The tiles are the progress: «Засчитано 1 из 3» is said to a screen reader, not printed above them.
            <View ref={numbersRef} collapsable={false}>
              <LessonPhoneNumbers items={items} currentId={currentId} sendingId={state.uploadingItemId} unsentIds={unsentIds} keptIds={keptIds} onSelect={select} accessibilityLabel={closed} trailing={locked} visible={live} />
            </View>
          )}
          {/* A shorter card must not shorten a page that has gone up for the window of a call: the tiles would jump under the finger. */}
          {card ? <KeptRoom card={card} /> : null}
        </>
      )}
    </View>
  );

  return (
    <>
      <Screen
        testID="student-lesson-screen"
        header={header}
        // A tablet shows the lesson as two panels down to the dock: the page itself does not scroll.
        scroll={!theme.tablet}
        maxWidth={theme.tablet ? 'full' : undefined}
        scrollRef={scrollRef}
        onRefresh={onRefresh}
        refreshing={refreshing}
      >
        {page}
      </Screen>

      <PhotoSourceSheet
        visible={source.sheetOpen}
        onClose={source.closeSheet}
        onSelect={source.select}
        title={target ? format(m.studentWork.lesson.photoOf, { number: target.number }) : m.studentWork.photos.titleOne}
        note={keepEnd(dict.student.solutionFiles.noName)}
        // The button is on the card of the number, in the upper half of a tablet.
        place="center"
        cameraAccessibilityLabel={target ? format(t.takePhotoAria, { number: target.number }) : undefined}
      />
      {/* Photos added from the open preview are cropped in a window presented from the preview's own, and he is asked about the AI there. */}
      {previewOpen ? null : source.cropSheet}
      {previewOpen ? null : consent.sheet}
      <LessonSubmitSheet
        visible={previewOpen}
        number={target?.number ?? ''}
        photos={draft}
        maxPhotos={maxPhotos}
        preparing={source.preparing}
        sendingNumber={sending && sending.id !== target?.id ? sending.number : null}
        problem={previewOpen ? source.problem : null}
        onDismissProblem={clearProblem}
        onAddFromCamera={() => source.select('camera')}
        onAddFromLibrary={() => source.select('library')}
        onRemove={(key) => {
          unsentPhotos.remove([key]);
          if (target) state.forgetFailure(target.id);
        }}
        onSend={send}
        onClose={closePreview}
        overlay={
          previewOpen ? (
            <>
              {source.cropSheet}
              {consent.sheet}
            </>
          ) : null
        }
      />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.block },
  rootWide: { flex: 1, minHeight: 0 },
  cardWide: { flex: 3, minWidth: 0 },
  // A tile of the strip's size that is not a number yet: dashed, no fill.
  locked: {
    height: t.sizes.tile,
    minWidth: t.sizes.tile,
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
  // Among the tiles of a phone it is as wide as they are.
  lockedPlan: { alignSelf: 'flex-start' },
  // As high as the tile from the start: two lines of small text fit it, and nothing moves when they come.
  lockRow: { height: t.sizes.tile, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  lockLine: { flex: 1, minWidth: 0 },
}));
