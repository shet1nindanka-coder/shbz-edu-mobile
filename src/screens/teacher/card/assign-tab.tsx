import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { errorText, failedActionText, hasErrorCode, isNetworkError, qk, useApi } from '@/api';
import type { AssignBoardTopic, IssueHomeworkRequest } from '@/api/types';
import { useDateTimeLabels, useDeadlineSuggestion } from '@/components/date-time';
import { DisclosureRow } from '@/components/disclosure-row';
import { NumberNotFound, TopicConditionsNotice, TopicTools, topicOptionLabel, useTopicFilter } from '@/components/lesson-number-picker';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { NumberSelectCard } from '@/components/number-select-card';
import { PickedNumbers, pickedNumbersOf } from '@/components/picked-numbers';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { shortDay } from '@/domain/dates';
import { keepDashes, keepWhen } from '@/domain/keep-together';
import { parseLocalDateTimeInput, zonedDayKey } from '@/domain/time-zone';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused } from '@/navigation';
import { useNowTick } from '@/services/clock';
import { handDraftSeed, rememberDeadline } from '@/services/homework-memory';
import { useKeptForm } from '@/services/kept-forms';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import {
  BottomSheet,
  Button,
  DateTimeField,
  EmptyState,
  Icon,
  LoadingState,
  Notice,
  PressableScale,
  Select,
  Text,
  TextButton,
  TextField,
  useWideTablet,
} from '@/ui';

import { joinFacts, keepTail } from '../facts-line';
import {
  ASSIGN_TITLE_MAX,
  EMPTY_ASSIGN_FORM,
  assignFormOf,
  assignRows,
  buildIssueRequest,
  canAssign,
  factsInLine,
  isAssignForm,
  isAssignFormEmpty,
  issuedDeadline,
  liveDeadline,
  liveSelection,
  numberNote,
  numbersOnLessons,
  openingTopicId,
  pickTopic,
  selectedByTopic,
  toggleSelection,
  topicRoom,
  unsolvedRowIndex,
  unfinishedHomeworkNumbers,
  unmarkedLessonNumbers,
  unsolvedCount,
  withConditions,
  type AssignNumber,
  type AssignRow,
} from './assign-logic';
import { peekAssignTopic, takeAssignTopic } from './assign-topic';
import { CardScreen, type CardChrome } from './card-screen';
import { invalidateStudentData } from './invalidate';
import { StudentDrafts } from './student-drafts';
import { useStudentDrafts } from './use-student-drafts';
import { useStudentGone } from './use-student-gone';
import { listToTop, useToTop } from './use-to-top';

export type AssignTabProps = { studentId: string; chrome: CardChrome };

/**
 * `assignmentId`: the homework just issued — the success notice opens it («Открыть ДЗ»). `passing` — it goes with the next number that is
 * chosen: «ДЗ выдано», «Отметьте номера галочкой» — grey: it answers the button that asked for them, and nothing is wrong.
 */
type BarNotice = { tone: 'success' | 'error' | 'neutral'; text: string; assignmentId?: string; passing?: boolean };

const NO_NUMBERS: readonly AssignNumber[] = [];
const NO_TOPICS: readonly AssignBoardTopic[] = [];
/** The folds he has not touched: they go by the topic (`topicRoom`). */
const UNTOUCHED: { given?: boolean; counted?: boolean } = {};
const KEEPS_NOTHING = { disabled: true } as const;
/** The numbers are laid out anew before the list is moved to the one that stood on top. */
const LAID_OUT_MS = 60;

/**
 * `teacher.student.assign` (docs/spec/04-teacher-students.md S5): one homework = numbers of one topic +
 * a deadline + an optional title. The topic is picked in a sheet, the numbers are a list of selectable
 * cards with their statements (two columns on a tablet), and the deadline, the title
 * and «Выдать · N» — the button carries the count of selected numbers — stay in a bar under the list. The title is a field of the bar on
 * a tablet; on a phone it is typed in a sheet behind «Название ДЗ» over the numbers — a pencil beside the deadline was read as «edit the
 * deadline» (Анна) —, and what is typed is read over the row of the deadline.
 * The site's three-step instruction, the field captions and «Время московское (МСК)» are not shown: the
 * bar is the instruction (docs/design/glass-over-paper.md §1a), and it is where the answer comes: «ДЗ выдано: 3 номера, до пн,
 * 28 декабря, 20:00» stands over the emptied form at once — in the head of the list it was above the fold — and so does the
 * reason of a refusal. The drafts prepared for the student and not issued stand on top (98 R19), several of them folded. A
 * number that already counts as done (solved, or with mistakes) cannot be chosen — a homework with it would be born half
 * done, and the server refuses it (98 O4): such numbers are folded after the others, their cards say why. Before them stand, folded too, the numbers
 * he has been given already. Under the topic one level or a typed number narrows the cards (`TopicTools`), and what is chosen stands by name over the
 * deadline (`PickedNumbers`): of a hundred and four cards the third level began twenty screens down (round 9).
 *
 * The page opens on the topic the student works on, or on the next one that has something to give (`openingTopicId`), or on the one pressed in «Не
 * решено» of «Сводка»: there, and where nothing else is left, «Уже заданы» is open — the numbers pressed on «Сводка» were under a closed fold (Анна,
 * round 10), and the list stands at them. The button at the
 * bottom always names the next step and is never grey without a word: with nothing chosen it is «Выбрать номера» and brings the topic and
 * the first numbers into sight, as in a new lesson, and where not one card of the topic can be ticked «Выбрать другую тему», which opens the topics; with numbers and no deadline it is «Поставить срок» and opens the date sheet, whose
 * first line is the deadline of the last homework given; what is set here goes with «Подобрать ИИ» into «Новое ДЗ».
 *
 * What is chosen waits for this student until it is issued — behind another segment, another page, a closed app (`AssignForm`).
 */
export function AssignTab({ studentId, chrome }: AssignTabProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.students.assign;
  const dateTimeLabels = useDateTimeLabels();
  const columns = theme.tablet ? 2 : 1;
  const wide = useWideTablet();

  const board = useQuery({
    queryKey: qk('teacherStudents', 'getAssignBoard', studentId),
    queryFn: () => api.teacherStudents.getAssignBoard(studentId),
  });
  useStudentGone(studentId, board.error);
  const boardFailure = loadFailureOf(board);
  const drafts = useStudentDrafts(studentId);
  // What the student works on («Сводка» has read it already) and which numbers his lessons still hold.
  const overview = useQuery({
    queryKey: qk('teacherStudents', 'getStudentOverview', studentId),
    queryFn: () => api.teacherStudents.getStudentOverview(studentId),
  });
  const lessons = useQuery({
    queryKey: qk('teacherStudents', 'listStudentLessons', studentId),
    queryFn: () => api.teacherStudents.listStudentLessons(studentId),
  });
  // Which of them stand in a homework that is over (`unfinishedHomeworkNumbers`). Not read — nothing is said of it.
  const homeworks = useQuery({
    queryKey: qk('teacherStudents', 'getStudentHomeworks', studentId),
    queryFn: () => api.teacherStudents.getStudentHomeworks(studentId),
  });
  useRefetchOnFocus([board, lessons, homeworks]);
  const now = useNowTick(60_000);
  const onLessons = unmarkedLessonNumbers(lessons.data?.lessons ?? [], now);
  const unfinished = unfinishedHomeworkNumbers(homeworks.data?.assignments ?? [], now);
  const heldByLessons = numbersOnLessons(lessons.data?.lessons ?? []);
  const suggestion = useDeadlineSuggestion();

  const form = useKeptForm(assignFormOf(studentId), { empty: EMPTY_ASSIGN_FORM, isForm: isAssignForm, isEmpty: isAssignFormEmpty });
  const { selected, title } = form.value;
  // The topic on the screen; it goes with the form once something is chosen.
  const [topicId, setTopicId] = useState<string | null>(() => peekAssignTopic(studentId) ?? form.value.topicId);
  // … and the one that was pressed in «Не решено», until he goes to another.
  const [unsolvedTopicId, setUnsolvedTopicId] = useState<string | null>(() => peekAssignTopic(studentId));
  const [topicsOpen, setTopicsOpen] = useState(false);
  const change = (patch: Partial<Omit<typeof form.value, 'topicId'>>) => form.change({ topicId, ...patch });
  const [openedAt] = useState(() => Date.now());
  const deadline = liveDeadline(form.value.deadline, openedAt, zone);
  const [deadlineOpen, setDeadlineOpen] = useState(false);
  const [titleOpen, setTitleOpen] = useState(false);
  // The window became a tablet's: the title has a field in the bar there.
  if (theme.tablet && titleOpen) setTitleOpen(false);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [notice, setNotice] = useState<BarNotice | null>(null);
  const [foldsOpen, setFoldsOpen] = useState(UNTOUCHED);
  // «ДЗ выдано» goes when the teacher leaves the card: he has read it. One that came while he was away waits for him.
  const focused = useScreenFocused();
  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (!focused && notice?.tone === 'success') setNotice(null);
  }
  // Issue and cancel share one bucket: 120 / 60 s.
  const wait = useRetryWait();

  // The topic of «Сводка» has done its work; what was begun earlier goes on in it.
  const { change: changeForm, kept: begun } = form;
  const hadBegun = useRef(begun);
  useEffect(() => {
    const topic = takeAssignTopic(studentId);
    if (topic !== null && hadBegun.current) changeForm({ topicId: topic });
  }, [changeForm, studentId]);

  // The drafts stand over the numbers: the page waits for their first answer, or it would jump down under the finger.
  // So it does for what the topic is chosen by — it must not change once it is shown — and for what he has been given: without it every number is
  // free for a moment. Not read — the first topic, as on the site.
  const settled = [drafts, lessons, homeworks, ...(topicId === null ? [overview] : [])].every((read) => read.data !== undefined || loadFailureOf(read) !== null);
  const data = settled ? board.data : undefined;
  const enabled = data?.deadlinesEnabled ?? false;
  const topics = data?.topics;
  // The opening topic is pinned as soon as the board arrives (the site's `useState(topics[0]?.id)`): a refetch
  // that reorders the topics (the developer moved one, pull-to-refresh) must not switch the topic under the
  // teacher and drop the numbers they picked. `pickTopic` falls back to the first one only when the pinned
  // topic has left the list — and that fallback is pinned in its turn, so a later reordering refetch does not
  // switch the topic again (#413).
  const givenUntil = new Map(topics?.flatMap((entry) => entry.numbers.map((number) => [number.id, number.inHomeworkUntil] as const)));
  const isGiven = (id: string) => unfinished.has(id) || heldByLessons.has(id) || (givenUntil.get(id) ?? null) !== null;
  const shownTopic = topics ? pickTopic(topics, topicId ?? openingTopicId(topics, overview.data?.overview.current ?? null, isGiven)) : null;
  if (shownTopic && shownTopic.id !== topicId) setTopicId(shownTopic.id);
  const topic = enabled ? shownTopic : null;

  // Statements come with the first topic only; any other topic fetches its own once (04 S5 "Data").
  // The board works without them when the read fails.
  const needsConditions = topic !== null && !topic.conditionsLoaded;
  const conditions = useQuery({
    queryKey: qk('content', 'getTopicConditions', topic?.id ?? ''),
    queryFn: () => api.content.getTopicConditions(topic?.id ?? ''),
    enabled: needsConditions,
    // The default (15 s) staleness: statements change on the server, and a restored cache must not keep an
    // outdated one for days. Pull-to-refresh reads them again too.
  });
  const { refreshing, refresh } = usePullRefresh([board, needsConditions && conditions, drafts]);
  const numbers = topic ? withConditions(topic, conditions.data) : NO_NUMBERS;
  /** The topic on the screen, chosen by hand or led to by a typed number. */
  const showTopic = (next: string) => {
    setTopicId(next);
    setUnsolvedTopicId(null);
    if (form.kept) form.change({ topicId: next });
    setFoldsOpen(UNTOUCHED);
  };
  const picked = liveSelection(topics, selected);
  const filter = useTopicFilter<AssignNumber>(topics ?? NO_TOPICS, topic && { id: topic.id, numbers }, (next) => showTopic(next));
  const narrowed = filter.searching || filter.filter.level !== null;
  // Of the topic, not of its third level.
  const room = topic && !narrowed ? topicRoom(numbers, isGiven) : 'free';
  const givenOpen = (topic !== null && topic.id === unsolvedTopicId) || topicRoom(filter.shown, isGiven) === 'given';
  const rows = assignRows(
    filter.shown,
    {
      isGiven,
      selected: picked,
      // What a typed number has found is shown, whatever fold it stands in.
      open: filter.searching ? { given: true, counted: true } : { given: foldsOpen.given ?? givenOpen, counted: foldsOpen.counted ?? false },
    },
    columns,
  )
    // «Все номера темы уже засчитаны» is of the topic, not of its third level.
    .filter((row) => row.kind !== 'allCounted' || !narrowed);
  // Opened from «Не решено», the list is mounted at the numbers that were pressed there: it waits for its rows. Of this very list: a turned tablet has
  // another one, which opens where this stood.
  const [landing, setLanding] = useState<{ row: number; columns: number } | null>(unsolvedTopicId === null ? { row: 0, columns } : null);
  if (landing === null && data) setLanding({ row: unsolvedRowIndex(rows), columns });
  const landsAt = landing && landing.columns === columns && landing.row < rows.length ? landing.row : 0;
  // A number that is gone or has been solved meanwhile leaves the form too: the tab counts by it («Выдать · 2»).
  const liveKey = topics ? picked.join(' ') : null;
  const keptKey = selected.join(' ');
  useEffect(() => {
    if (liveKey !== null && liveKey !== keptKey) changeForm({ selected: liveKey === '' ? [] : liveKey.split(' ') });
  }, [changeForm, keptKey, liveKey]);
  const pickedByTopic = topics ? selectedByTopic(topics, picked) : new Map<string, number>();

  const issue = useMutation({
    mutationFn: (request: IssueHomeworkRequest) => api.teacherStudents.issueHomework(request),
    onMutate: () => setNotice(null),
    onSuccess: (result, request) => {
      rememberDeadline(request.deadlineAt);
      form.forget();
      // With «Открыть ДЗ» → the review scrolled to it (93 §2.9.2).
      const when = keepWhen(issuedDeadline(request.deadlineAt, Date.now(), locale, zone));
      const forms = request.title ? m.teacher.assign.issuedNamedForms : m.teacher.assign.issuedForms;
      setNotice({
        tone: 'success',
        text: format(plural(locale, request.homeworkNumberIds.length, forms), { when, title: request.title ?? '' }),
        assignmentId: result.assignmentId,
        passing: true,
      });
      invalidateStudentData(queryClient);
    },
    onError: (error) => {
      // invalidData (an unparsable deadline), deadlinePassed (the moment went by while the form was open),
      // studentOrNumberNotFound, solvedConflict (the message names the solved numbers), migrationMissing,
      // rateLimited, no connection: the selection, the deadline and the title are kept.
      wait.note(error);
      setNotice({ tone: 'error', text: failedActionText(error, t.assignFailed) });
      // A number that is gone, or one the student solved meanwhile: show the board as it is now.
      // Without an answer it may have been issued all the same: then the numbers say «Уже в ДЗ до 30 дек.».
      if (hasErrorCode(error, 'studentOrNumberNotFound', 'solvedConflict') || isNetworkError(error)) void invalidateStudentData(queryClient);
    },
  });

  const submit = () => {
    const request = buildIssueRequest({ studentId, selected: picked, deadline, title }, zone);
    if (!request) {
      setNotice({ tone: 'error', text: t.selectNumbersAndDeadline });
      return;
    }
    issue.mutate(request);
  };

  const pickWithAi = () => {
    if (topic) handDraftSeed({ studentId, note: topic.title, deadlineAt: parseLocalDateTimeInput(deadline, zone)?.toISOString() });
    navigation.open({ screen: 'planner.draftNew', studentId });
  };

  const changeTopic = (next: string) => {
    if (next === topic?.id) return;
    showTopic(next);
    filter.reset();
    // The selection is kept across topics (one homework may hold several); the banners go.
    setNotice(null);
  };

  const toggle = (id: string) => {
    form.change((current) => ({ ...current, topicId, selected: toggleSelection(current.selected, id) }));
    // The next homework has begun, or the number that was asked for is here.
    if (notice?.passing) setNotice(null);
  };

  // A list measured for one column stood on itself in two: another number of columns is another list, opened where the last one stood.
  const listRef = useRef<FlashListRef<AssignRow>>(null);
  const topRow = useRef<string | null>(null);
  const noteTopRow = useCallback(({ viewableItems }: { viewableItems: readonly { item: AssignRow }[] }) => {
    topRow.current = viewableItems.find(({ item }) => item.kind === 'number')?.item.key ?? null;
  }, []);
  const rowKeys = useRef<readonly string[]>([]);
  useEffect(() => {
    rowKeys.current = rows.map((row) => row.key);
  });
  const laidOut = useRef(columns);
  useEffect(() => {
    if (laidOut.current === columns) return;
    laidOut.current = columns;
    const index = topRow.current === null ? 0 : rowKeys.current.indexOf(topRow.current);
    if (index <= 0) return;
    const timer = setTimeout(() => void listRef.current?.scrollToIndex({ index, animated: false, viewPosition: 0 }), LAID_OUT_MS);
    return () => clearTimeout(timer);
  }, [columns]);

  // «Выбрать номера»: the topic and the numbers under it, wherever the list has been scrolled to; what is missing is said over the button.
  const topicTop = useRef(0);
  const reducedMotion = useReducedMotion();
  const askNumbers = () => {
    listRef.current?.scrollToOffset({ offset: topicTop.current, animated: !reducedMotion });
    setNotice({ tone: 'neutral', text: m.common.actions.tickNumbers, passing: true });
  };

  useToTop(chrome.toTop, (animated) => listToTop(listRef.current, animated));

  const typedTitle = title.trim();
  const refreshFailure = data ? refreshFailureOf(board) : null;
  const links = (
    <>
      <TextButton label={t.pickWithAi} onPress={pickWithAi} testID="assign-pick-ai" />
      {/* A tablet has a field for it in the bar. */}
      {theme.tablet ? null : (
        <TextButton
          label={m.teacher.assign.titleLink}
          accessibilityLabel={typedTitle ? format(m.teacher.assign.titleSheetOf, { title: typedTitle }) : m.teacher.assign.titleSheet}
          disabled={issue.isPending}
          onPress={() => setTitleOpen(true)}
          testID="assign-title-open"
        />
      )}
      {/* Always there: appearing with the first number it moved the grid under the finger (95 §2.8 item 4). */}
      <TextButton
        label={t.clearSelection}
        // Nothing is lost by it: red is for what destroys.
        tone="muted"
        disabled={picked.length === 0 || issue.isPending}
        onPress={() => change({ selected: [] })}
        testID="assign-clear"
      />
    </>
  );
  const header = (
    <View style={styles.header}>
      {refreshFailure ? <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="assign-refresh-error" /> : null}
      {data && !data.deadlinesEnabled ? <Notice tone="warning" text={t.dbOutdated} testID="assign-db-outdated" /> : null}
      {data ? <StudentDrafts drafts={drafts} open={draftsOpen} onToggle={() => setDraftsOpen(!draftsOpen)} /> : null}
      {topic && topics ? (
        <>
          {/* On an iPad that lies on its side the two links stand beside the field: its window is the lowest. The same boxes in both. */}
          <View
            style={wide ? styles.topicRow : styles.topicColumn}
            onLayout={(event) => {
              topicTop.current = event.nativeEvent.layout.y;
            }}
          >
            <View style={wide ? styles.grow : null}>
              <Select
                // The value is a topic's title: the field needs no caption; the sheet and screen readers name it.
                accessibilityLabel={t.topic}
                sheetTitle={t.topic}
                options={topics.map((entry) => {
                  const n = pickedByTopic.get(entry.id) ?? 0;
                  const unsolved = unsolvedCount(entry);
                  // «Текстовые задачи · 40 номеров · выбрано 2», as in the topics of a new lesson.
                  const label = topicOptionLabel(entry, n, dict.planner.lessonCompose, locale);
                  return {
                    value: entry.id,
                    // And where there is something to give again; how much of the chosen topic, its cards show.
                    label: unsolved > 0 ? format(m.teacher.assign.unsolved, { label, n: unsolved }) : label,
                    // With a long title a phone's field would cut the count that has just changed; the button below says it.
                    shortLabel: theme.tablet && n > 0 ? format(t.topicOptionSelected, { label: entry.title, n }) : entry.title,
                  };
                })}
                value={topic.id}
                onChange={changeTopic}
                open={topicsOpen}
                onOpenChange={setTopicsOpen}
                placeholder={t.topic}
                search={{ placeholder: m.common.actions.findTopic, clearLabel: dict.students.scope.reset, nothing: m.common.nothingFound }}
                closeLabel={m.common.actions.close}
                disabled={issue.isPending}
                testID="assign-topic"
              />
            </View>
            <View style={wide ? styles.linksBeside : styles.links}>{links}</View>
          </View>
          {topic.numbers.length > 0 || filter.missing ? <TopicTools numbers={topic.numbers} {...filter.tools} testID="assign" /> : null}
          {needsConditions && conditions.isError ? (
            <TopicConditionsNotice onRetry={() => void conditions.refetch()} retrying={conditions.isFetching} testID="assign-conditions-error" />
          ) : null}
          {room === 'given' ? (
            <Text variant="small" color="textMuted" testID="assign-none-free">
              {m.common.numbers.noneFree}
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );

  const body = data ? (
    !data.deadlinesEnabled ? null : topic && filter.missing ? (
      <NumberNotFound digits={filter.missing} onReset={filter.reset} testID="assign-not-found" />
    ) : topic ? (
      <Text variant="small" color="textMuted" testID="assign-no-numbers">
        {m.teacher.assign.noNumbers}
      </Text>
    ) : (
      <EmptyState title={t.noTopics} testID="assign-no-topics" />
    )
  ) : boardFailure ? (
    <LoadFailure query={board} testID="assign-error" />
  ) : (
    <LoadingState variant="cards" count={4} cardHeight={120} accessibilityLabel={m.common.a11y.loading} testID="assign-loading" />
  );

  /** Why this number may not be a new one for the student: his lesson holds it, a homework does. */
  const footnoteOf = (item: AssignNumber): string | null => {
    const until = item.inHomeworkUntil;
    const facts = factsInLine([
      numberNote(
        { lessonAt: onLessons.get(item.id), unfinished: until === null ? unfinished.get(item.id) : undefined },
        { days: dict.planner.common.days, facts: m.common.numberFacts },
        locale,
        now,
        zone,
      ),
      // «Уже в ДЗ до 9 дек.» (`inHomeworkUntil`, 94 R13; day numeric + month short, device zone; 93 §2.9.1).
      until === null ? null : format(t.alreadyAssigned, { date: shortDay(until, locale, zone) }),
    ]);
    return facts.length > 0 ? joinFacts(facts) : null;
  };

  // The step that is left: numbers without a deadline ask for it, a grey «Выдать» did not say what was missing.
  const asksDeadline = picked.length > 0 && !canAssign(picked.length, deadline);
  // «Отметьте номера галочкой» stood over a page without a number to tick.
  const asksTopic = picked.length === 0 && room === 'nothing' && (topics?.length ?? 0) > 1;
  const nextStep =
    picked.length === 0
      ? asksTopic
        ? m.teacher.assign.otherTopic
        : m.common.actions.pickNumbers
      : asksDeadline
        ? m.common.deadline.set
        : // «Выдать · 3»: the count of selected numbers lives in the button it unlocks.
          format(m.common.statuses.groupCount, { label: dict.students.detail.tabAssignShort, n: picked.length });
  const footer = topic ? (
    <View style={styles.bar} testID="assign-bar">
      {notice ? (
        <Notice
          tone={notice.tone}
          text={notice.text}
          // A success is not spoken by itself, and here it is all that says that the press has worked.
          announcement={notice.tone === 'success' ? `${notice.text}. ${t.openAssigned}` : undefined}
          action={
            notice.assignmentId ? (
              <TextButton
                label={t.openAssigned}
                onPress={() => {
                  const assignmentId = notice.assignmentId;
                  if (assignmentId) navigation.replace({ screen: 'teacher.student.review', studentId, assignmentId });
                }}
                testID="assign-open-assigned"
              />
            ) : undefined
          }
          onDismiss={notice.tone === 'neutral' ? undefined : () => setNotice(null)}
          dismissLabel={m.common.actions.close}
          testID="assign-notice"
        />
      ) : null}
      {/* What is typed is read: a wrong title was given to the student. */}
      {!theme.tablet && typedTitle ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={format(m.teacher.assign.titleSheetOf, { title: typedTitle })}
          disabled={issue.isPending}
          onPress={() => setTitleOpen(true)}
          scaleTo={1}
          hitSlop={theme.space.sm}
          pressedStyle={styles.pressed}
          testID="assign-title-line"
          style={styles.titleLine}
        >
          <Text variant="smallStrong" color="textStrong" numberOfLines={1} style={styles.titleText}>
            {typedTitle}
          </Text>
          <Icon name="edit" size={theme.sizes.icon.sm} color="textMuted" />
        </PressableScale>
      ) : null}
      {/* Which they are, and not only how many: of two topics the cards of one are out of sight. */}
      <PickedNumbers numbers={pickedNumbersOf(topics ?? NO_TOPICS, picked)} onRemove={toggle} disabled={issue.isPending} testID="assign-picked" />
      {/* A phone stacks the deadline row over the button; a tablet has the width for one row, with the title in it. */}
      <View style={theme.tablet ? styles.barWide : styles.barStack}>
        <View style={[styles.barRow, theme.tablet ? styles.grow : null]}>
          <DateTimeField
            value={deadline}
            today={() => zonedDayKey(Date.now(), zone)}
            onChange={(next) => change({ deadline: next })}
            // A deadline in the past is refused by the server (`400 deadlinePassed`): no past day is offered.
            disablePastDays
            // The device wall clock: the time is shown and entered in the user's own zone, without a suffix.
            placeholder={t.deadlinePlaceholder}
            labels={dateTimeLabels}
            locale={locale}
            suggestion={suggestion}
            open={deadlineOpen}
            onOpenChange={setDeadlineOpen}
            disabled={issue.isPending}
            testID="assign-deadline"
            style={theme.tablet ? styles.deadlineWide : styles.grow}
          />
          {theme.tablet ? (
            <TextField
              value={title}
              onChangeText={(next) => change({ title: next })}
              placeholder={m.teacher.assign.titleField}
              accessibilityLabel={m.teacher.assign.titleSheet}
              accessibilityHint={m.teacher.assign.titleOptional}
              maxLength={ASSIGN_TITLE_MAX}
              returnKeyType="done"
              disabled={issue.isPending}
              testID="assign-title-field"
              containerStyle={styles.grow}
            />
          ) : null}
        </View>
        <Button
          label={issue.isPending ? t.assigning : nextStep}
          leftIcon={asksDeadline && !issue.isPending ? 'calendar' : undefined}
          // The name starts with the visible words (voice control, WCAG 2.5.3): «Выдать · 3. Выбрано: 3».
          accessibilityLabel={issue.isPending ? t.assigning : `${nextStep}. ${format(t.selected, { n: picked.length })}`}
          // In the tablet's one row the button is as high as the field next to it.
          size={theme.tablet ? 'md' : 'lg'}
          loading={issue.isPending}
          disabled={picked.length > 0 && wait.waiting}
          onPress={asksTopic ? () => setTopicsOpen(true) : picked.length === 0 ? askNumbers : asksDeadline ? () => setDeadlineOpen(true) : submit}
          testID="assign-submit"
          style={theme.tablet ? styles.submitWide : null}
        />
      </View>
      {/* Under the locked button, not in the notice: closing the notice or changing the topic keeps the lock. */}
      <RetryWaitLine wait={wait} testID="assign-wait" />
    </View>
  ) : undefined;

  return (
    <CardScreen chrome={chrome} footer={footer}>
      <FlashList
        key={`assign-${columns}-${landing === null ? 'waits' : 'ready'}`}
        ref={listRef}
        // Another level, a typed number and its ✕ change the cards, and the page stays where it is: by default the list keeps the first visible card in
        // place, and the field left the screen with a topic of a hundred (Анна, round 9).
        maintainVisibleContentPosition={KEEPS_NOTHING}
        onViewableItemsChanged={noteTopRow}
        data={rows}
        initialScrollIndex={landsAt > 0 ? landsAt : undefined}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.kind}
        // A tablet has the room for two columns of statements; a line between the two parts takes the whole width.
        numColumns={columns}
        overrideItemLayout={(layout, row) => {
          if (row.kind !== 'number') layout.span = columns;
        }}
        renderItem={({ item: row }) => {
          if (row.kind === 'allCounted') {
            return (
              <Text variant="small" color="textMuted" style={styles.item} testID="assign-all-counted">
                {m.common.numbers.allCounted}
              </Text>
            );
          }
          if (row.kind !== 'number') {
            const fold = row.kind === 'givenToggle' ? 'given' : 'counted';
            return (
              <View style={styles.toggle}>
                <DisclosureRow
                  label={format(m.common.numbers[fold], { n: row.count })}
                  expanded={row.open}
                  onToggle={() => setFoldsOpen((current) => ({ ...current, [fold]: !row.open }))}
                  testID={`assign-${fold}-toggle`}
                />
              </View>
            );
          }
          const { number: item, counted } = row;
          return (
            <View style={[styles.item, columns > 1 ? (row.column === 0 ? styles.itemLeft : styles.itemRight) : null]}>
              <NumberSelectCard
                number={item.number}
                status={item.status}
                selected={picked.includes(item.id)}
                // Read apart from the numbers (04 S5): on its way — a place held for it, not «no statement».
                conditionLatex={needsConditions && conditions.isPending ? undefined : item.conditionLatex}
                conditionUnread={needsConditions && conditions.isError}
                // Why it cannot be chosen; else where it is already (`footnoteOf`).
                footnote={counted ? keepTail(keepDashes(dict.planner.homeworkPlans.board.solvedBlocked), 2) : footnoteOf(item)}
                disabled={counted || issue.isPending}
                onToggle={() => toggle(item.id)}
                testID={`assign-number-${item.number}`}
              />
            </View>
          );
        }}
        extraData={[picked, issue.isPending, columns, locale, zone, needsConditions, conditions.isPending, conditions.isError, lessons.data, homeworks.data, now]}
        ListHeaderComponent={header}
        ListEmptyComponent={body}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={theme.colors.accentSolid}
            colors={[theme.colors.accentSolid]}
            progressBackgroundColor={theme.colors.cardBg}
          />
        }
        testID="assign-list"
      />

      <BottomSheet
        visible={titleOpen}
        onClose={() => setTitleOpen(false)}
        closeLabel={m.common.actions.close}
        title={m.teacher.assign.titleSheet}
        footer={<Button label={m.common.actions.done} size="lg" onPress={() => setTitleOpen(false)} testID="assign-title-done" />}
        testID="assign-title-sheet"
      >
        {/* The sheet's title names the field; an empty title gets «ДЗ N» by itself, so nothing is asked. */}
        <TextField
          value={title}
          onChangeText={(next) => change({ title: next })}
          accessibilityLabel={t.titlePlaceholder}
          placeholder={m.teacher.assign.titleOptional}
          maxLength={ASSIGN_TITLE_MAX}
          returnKeyType="done"
          onSubmitEditing={() => setTitleOpen(false)}
          testID="assign-title-input"
        />
      </BottomSheet>
    </CardScreen>
  );
}

const useStyles = makeStyles((t) => ({
  listContent: { paddingHorizontal: t.space.gutter, paddingBottom: t.space.lg },
  header: { gap: t.space.block, paddingBottom: t.space.block },
  topicColumn: { gap: t.space.block },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.xl },
  linksBeside: { flexDirection: 'row', alignItems: 'center', gap: t.space.xl },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md, minHeight: t.sizes.control.xs },
  item: { flex: 1, paddingBottom: t.space.block },
  toggle: { paddingBottom: t.space.sm },
  itemLeft: { paddingRight: t.space.xs },
  itemRight: { paddingLeft: t.space.xs },
  bar: { gap: t.space.sm },
  barStack: { gap: t.space.sm },
  barWide: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  // Room for «Выдаем…» and «Выдать · 12» without the button changing its width.
  submitWide: { minWidth: t.sizes.row * 3 },
  grow: { flex: 1, minWidth: 0 },
  // «ср, 30.12.2026, 20:00» with the glyph and the ✕; the rest of the row is the title's.
  deadlineWide: { width: 320 },
  // With the 8 pt around it that take a press it is 44 high.
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, minHeight: t.sizes.control.xs },
  titleText: { flexShrink: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
}));
