import { FlashList } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { RefreshControl, View } from 'react-native';

import { errorText, hasErrorCode, qk, useApi } from '@/api';
import type { IssueHomeworkRequest } from '@/api/types';
import { useDateTimeLabels } from '@/components/date-time';
import { DisclosureRow } from '@/components/disclosure-row';
import { TopicConditionsNotice } from '@/components/lesson-number-picker';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { NumberSelectCard } from '@/components/number-select-card';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { shortDay } from '@/domain/dates';
import { keepDashes, keepWhen } from '@/domain/keep-together';
import { zonedDayKey } from '@/domain/time-zone';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused } from '@/navigation';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import {
  BottomSheet,
  Button,
  DateTimeField,
  EmptyState,
  IconButton,
  LoadingState,
  Notice,
  Select,
  Text,
  TextButton,
  TextField,
} from '@/ui';

import { keepTail } from '../facts-line';
import {
  ASSIGN_TITLE_MAX,
  assignRows,
  buildIssueRequest,
  canAssign,
  issuedDeadline,
  liveSelection,
  pickTopic,
  selectedByTopic,
  toggleSelection,
  withConditions,
  type AssignNumber,
} from './assign-logic';
import { CardScreen, type CardChrome } from './card-screen';
import { invalidateStudentData } from './invalidate';
import { StudentDrafts } from './student-drafts';
import { useStudentDrafts } from './use-student-drafts';
import { useStudentGone } from './use-student-gone';

export type AssignTabProps = { studentId: string; chrome: CardChrome };

/** `assignmentId`: the homework just issued — the success notice opens it («Открыть ДЗ»). */
type BarNotice = { tone: 'success' | 'error'; text: string; assignmentId?: string };

const NO_NUMBERS: readonly AssignNumber[] = [];

/**
 * `teacher.student.assign` (docs/spec/04-teacher-students.md S5): one homework = numbers of one topic +
 * a deadline + an optional title. The topic is picked in a sheet, the numbers are a list of selectable
 * cards with their statements (two columns on a tablet), and the deadline, the title (a pencil button)
 * and «Выдать · N» — the button carries the count of selected numbers — stay in a bar under the list.
 * The site's three-step instruction, the field captions and «Время московское (МСК)» are not shown: the
 * bar is the instruction (docs/design/glass-over-paper.md §1a), and it is where the answer comes: «ДЗ выдано: 3 номера, до пн,
 * 28 декабря, 20:00» stands over the emptied form at once — in the head of the list it was above the fold — and so does the
 * reason of a refusal. The drafts prepared for the student and not issued stand on top (98 R19), several of them folded. A
 * number that already counts as done (solved, or with mistakes) cannot be chosen — a homework with it would be born half
 * done, and the server refuses it (98 O4): such numbers are folded after the others, their cards say why.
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

  const board = useQuery({
    queryKey: qk('teacherStudents', 'getAssignBoard', studentId),
    queryFn: () => api.teacherStudents.getAssignBoard(studentId),
  });
  useStudentGone(studentId, board.error);
  const boardFailure = loadFailureOf(board);
  const drafts = useStudentDrafts(studentId);
  useRefetchOnFocus([board]);

  const [topicId, setTopicId] = useState<string | null>(null);
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [deadline, setDeadline] = useState('');
  const [title, setTitle] = useState('');
  const [titleOpen, setTitleOpen] = useState(false);
  const [notice, setNotice] = useState<BarNotice | null>(null);
  const [countedOpen, setCountedOpen] = useState(false);
  // «ДЗ выдано» goes when the teacher leaves the card: he has read it. One that came while he was away waits for him.
  const focused = useScreenFocused();
  const [wasFocused, setWasFocused] = useState(focused);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (!focused && notice?.tone === 'success') setNotice(null);
  }
  // Issue and cancel share one bucket: 120 / 60 s.
  const wait = useRetryWait();

  // The drafts stand over the numbers: the page waits for their first answer, or it would jump down under the finger.
  const data = drafts.data === undefined && loadFailureOf(drafts) === null ? undefined : board.data;
  const enabled = data?.deadlinesEnabled ?? false;
  const topics = data?.topics;
  // The first topic is pinned as soon as the board arrives (the site's `useState(topics[0]?.id)`): a refetch
  // that reorders the topics (the developer moved one, pull-to-refresh) must not switch the topic under the
  // teacher and drop the numbers they picked. `pickTopic` falls back to the first one only when the pinned
  // topic has left the list — and that fallback is pinned in its turn, so a later reordering refetch does not
  // switch the topic again (#413).
  const shownTopic = topics ? pickTopic(topics, topicId) : null;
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
  const rows = assignRows(numbers, countedOpen, columns);
  const picked = liveSelection(topics, selected);
  const pickedByTopic = topics ? selectedByTopic(topics, picked) : new Map<string, number>();

  const issue = useMutation({
    mutationFn: (request: IssueHomeworkRequest) => api.teacherStudents.issueHomework(request),
    onMutate: () => setNotice(null),
    onSuccess: (result, request) => {
      setSelected([]);
      setDeadline('');
      setTitle('');
      // With «Открыть ДЗ» → the review scrolled to it (93 §2.9.2).
      const when = keepWhen(issuedDeadline(request.deadlineAt, Date.now(), locale, zone));
      setNotice({
        tone: 'success',
        text: format(plural(locale, request.homeworkNumberIds.length, m.teacher.assign.issuedForms), { when }),
        assignmentId: result.assignmentId,
      });
      invalidateStudentData(queryClient);
    },
    onError: (error) => {
      // invalidData (an unparsable deadline), deadlinePassed (the moment went by while the form was open),
      // studentOrNumberNotFound, solvedConflict (the message names the solved numbers), migrationMissing,
      // rateLimited, no connection: the selection, the deadline and the title are kept.
      wait.note(error);
      setNotice({ tone: 'error', text: errorText(error, t.assignFailed) });
      // A number that is gone, or one the student solved meanwhile: show the board as it is now.
      if (hasErrorCode(error, 'studentOrNumberNotFound', 'solvedConflict')) invalidateStudentData(queryClient);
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

  const changeTopic = (next: string) => {
    if (next === topic?.id) return;
    setTopicId(next);
    setCountedOpen(false);
    // The selection is kept across topics (one homework may hold several); the banners go.
    setNotice(null);
  };

  const toggle = (id: string) => {
    setSelected((current) => toggleSelection(current, id));
    // The next homework has begun.
    if (notice?.tone === 'success') setNotice(null);
  };

  const refreshFailure = data ? refreshFailureOf(board) : null;
  const header = (
    <View style={styles.header}>
      {refreshFailure ? <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="assign-refresh-error" /> : null}
      {data && !data.deadlinesEnabled ? <Notice tone="warning" text={t.dbOutdated} testID="assign-db-outdated" /> : null}
      {data ? <StudentDrafts drafts={drafts} folded /> : null}
      {topic && topics ? (
        <>
          <Select
            // The value is a topic's title: the field needs no caption; the sheet and screen readers name it.
            accessibilityLabel={t.topic}
            sheetTitle={t.topic}
            options={topics.map((entry) => {
              const n = pickedByTopic.get(entry.id) ?? 0;
              return {
                value: entry.id,
                label: n > 0 ? format(t.topicOptionSelected, { label: entry.title, n }) : entry.title,
                // With a long title a phone's field would cut the count that has just changed; the button below says it.
                shortLabel: theme.tablet ? undefined : entry.title,
              };
            })}
            value={topic.id}
            onChange={changeTopic}
            placeholder={t.topic}
            closeLabel={m.common.actions.close}
            disabled={issue.isPending}
            testID="assign-topic"
          />
          <View style={styles.links}>
            <TextButton label={t.pickWithAi} onPress={() => navigation.open({ screen: 'planner.draftNew', studentId })} testID="assign-pick-ai" />
            {/* Always there: appearing with the first number it moved the grid under the finger (95 §2.8 item 4). */}
            <TextButton
              label={t.clearSelection}
              // Nothing is lost by it: red is for what destroys.
              tone="muted"
              disabled={picked.length === 0 || issue.isPending}
              onPress={() => setSelected([])}
              testID="assign-clear"
            />
          </View>
          {needsConditions && conditions.isError ? (
            <TopicConditionsNotice onRetry={() => void conditions.refetch()} retrying={conditions.isFetching} testID="assign-conditions-error" />
          ) : null}
        </>
      ) : null}
    </View>
  );

  const body = data ? (
    !data.deadlinesEnabled ? null : topic ? (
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

  const typedTitle = title.trim();
  // «Выдать · 3»: the count of selected numbers lives in the button it unlocks.
  const submitLabel =
    picked.length > 0 ? format(m.common.statuses.groupCount, { label: dict.students.detail.tabAssignShort, n: picked.length }) : dict.students.detail.tabAssignShort;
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
          onDismiss={() => setNotice(null)}
          dismissLabel={m.common.actions.close}
          testID="assign-notice"
        />
      ) : null}
      {/* A phone stacks the deadline row over the button; a tablet has the width for one row. */}
      <View style={theme.tablet ? styles.barWide : styles.barStack}>
        <View style={[styles.barRow, theme.tablet ? styles.grow : null]}>
          <DateTimeField
            value={deadline}
            today={() => zonedDayKey(Date.now(), zone)}
            onChange={setDeadline}
            // A deadline in the past is refused by the server (`400 deadlinePassed`): no past day is offered.
            disablePastDays
            // The device wall clock: the time is shown and entered in the user's own zone, without a suffix.
            placeholder={t.deadlinePlaceholder}
            labels={dateTimeLabels}
            locale={locale}
            disabled={issue.isPending}
            testID="assign-deadline"
            style={styles.grow}
          />
          {/* The optional title: a pencil, lit once a title is typed. */}
          <IconButton
            icon="edit"
            accessibilityLabel={typedTitle ? format(m.teacher.assign.titleSheetOf, { title: typedTitle }) : m.teacher.assign.titleSheet}
            active={typedTitle !== ''}
            disabled={issue.isPending}
            onPress={() => setTitleOpen(true)}
            testID="assign-title-open"
          />
        </View>
        <Button
          label={issue.isPending ? t.assigning : submitLabel}
          // With a count the name starts with the visible words (voice control, WCAG 2.5.3): «Выдать · 3.
          // Выбрано: 3»; without one it is the site's «Выдать ДЗ».
          accessibilityLabel={
            issue.isPending ? t.assigning : `${picked.length > 0 ? submitLabel : t.assign}. ${format(t.selected, { n: picked.length })}`
          }
          // In the tablet's one row the button is as high as the field next to it.
          size={theme.tablet ? 'md' : 'lg'}
          loading={issue.isPending}
          disabled={!canAssign(picked.length, deadline) || wait.waiting}
          onPress={submit}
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
        data={rows}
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
                {m.teacher.assign.allCounted}
              </Text>
            );
          }
          if (row.kind === 'countedToggle') {
            return (
              <View style={styles.toggle}>
                <DisclosureRow
                  label={format(m.teacher.assign.counted, { n: row.count })}
                  expanded={row.open}
                  onToggle={() => setCountedOpen(!row.open)}
                  testID="assign-counted-toggle"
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
                // Why it cannot be chosen; else that it already sits in an active homework (`inHomeworkUntil`, 94 R13):
                // «Уже в ДЗ до 9 дек.» (day numeric + month short, device zone; 93 §2.9.1).
                footnote={
                  counted
                    ? keepTail(keepDashes(dict.planner.homeworkPlans.board.solvedBlocked), 2)
                    : item.inHomeworkUntil !== null
                      ? format(t.alreadyAssigned, { date: shortDay(item.inHomeworkUntil, locale, zone) })
                      : null
                }
                disabled={counted || issue.isPending}
                onToggle={() => toggle(item.id)}
                testID={`assign-number-${item.number}`}
              />
            </View>
          );
        }}
        extraData={[picked, issue.isPending, columns, locale, zone, needsConditions, conditions.isPending, conditions.isError]}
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
          onChangeText={setTitle}
          accessibilityLabel={t.titlePlaceholder}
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
}));
