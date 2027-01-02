import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { LIMITS, type NotificationItem } from '@/api/types';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { zonedDayKey, zonedDayStart } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { navigateTo, useAppNavigation, type AppLink } from '@/navigation';
import { useRole } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, EmptyState, FactLine, LoadingState, PressableScale, Text, TextButton, accessibilityLabelOf } from '@/ui';

import { bellNews } from './bell-news';
import { bellOrder, bodyFacts, heldTitle, newsKey, rowTime, staffRowText, studentRowTarget, studentRowText, unreadOfSameLesson } from './notification-row';
import { useBellHomeworks, useBellLessons, useMarkNotificationsRead, useNotifications } from './use-shell-data';

/**
 * `shell.notifications` (docs/spec/01-shell-auth.md §1.4): the bell panel as a bottom sheet. Opening it
 * re-fetches the list; a tap on a row closes the sheet, marks the row read (optimistically — failures are
 * ignored, as on the site) and opens its target. A row whose target the current role cannot open, or
 * that has none (a broadcast), is only marked read, and the sheet stays: it had closed over nothing, and the next row had to be looked for
 * again (Даша, round 9). It is text, not a button.
 *
 * A student's row names the homework and what came of it, or the lesson, when it is and who leads it, and leads to that result or to
 * the window of that lesson (`studentRowText`, `studentRowTarget`); the other unread rows about the same lesson are read with it. What
 * has been read is grey: bold beside semibold was told apart only by the dot. So is a homework the teacher has cancelled since.
 *
 * What has come today stands first, then what has not been read of the days before, and nothing jumps while the sheet is open (`bellOrder`).
 *
 * The list is the newest 20 and every older unread row (97-sync-student-shell §2.12), 120 at most: plain rows of the sheet's
 * scroll; its last line says that there may be more. Without a connection a tap still opens the target, which shows what is saved or says that there is no connection; the
 * row is unread again after the reconnect (the site stays where it is: a browser would leave the page).
 */
export function NotificationsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const { locale, dict, m, zone } = useI18n();
  const t = dict.student.notifications;
  const role = useRole();
  const navigation = useAppNavigation();
  const notifications = useNotifications();
  const [visible, setVisible] = useState(true);
  const pendingTarget = useRef<AppLink | null>(null);

  // Every opening re-fetches (01 §1.4 "Interactions").
  const { refetch } = notifications;
  useEffect(() => {
    void refetch();
  }, [refetch]);

  // News is highlighted for a moment: what has come while the bell was closed, as the sheet opens, and what arrives in the open sheet, also a known row that
  // has been raised again. The first load is not.
  useEffect(() => {
    bellNews.setOpen(true);
    return () => bellNews.setOpen(false);
  }, []);
  const known = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const items = notifications.data?.notifications;
  // The rows as they stand: kept by their place from the first frame on.
  const [order, setOrder] = useState<readonly string[] | null>(null);
  const lessons = useBellLessons();
  const todayFrom = zonedDayStart(zonedDayKey(lessons.now, zone), zone).getTime();
  const shown = useMemo(() => bellOrder(items ?? [], order, todayFrom), [items, order, todayFrom]);
  const keys = shown.map(newsKey);
  if (items && (order === null || keys.join() !== order.join())) setOrder(keys);
  useEffect(() => {
    if (!items) return;
    const rows = items.map(newsKey);
    if (known.current === null) {
      const waited = bellNews.take(items);
      known.current = new Set(rows.filter((key) => !waited.has(key)));
    }
    const arrived = rows.filter((key) => !known.current?.has(key));
    if (arrived.length === 0) return;
    arrived.forEach((key) => known.current?.add(key));
    // Beside those the sheet has opened with: its own reading comes within their moment.
    setFresh((lit) => new Set([...lit, ...arrived]));
  }, [items]);
  // A clock of its own: the list may change while a row is lit («Прочитать все», a photo taken back), which must not leave
  // the row lit until the sheet is closed.
  const { freshMark } = theme.motion.duration;
  useEffect(() => {
    if (fresh.size === 0) return;
    const timer = setTimeout(() => setFresh(new Set()), freshMark);
    return () => clearTimeout(timer);
  }, [fresh, freshMark]);

  const markRead = useMarkNotificationsRead();
  // A student's rows say which homework they are about; the other roles read the server's words but for the outcome of a check.
  const student = role === 'STUDENT';
  const homeworks = useBellHomeworks(student ? (items ?? []) : []);

  const texts = { ...m.shell.notifications, individual: m.student.schedule.individual, leftOf: m.common.numbers.leftOf, topicMore: dict.planner.lessonBoard.topicMore };

  const targetOf = (item: NotificationItem): AppLink | null => {
    const target = student ? studentRowTarget(item, items ?? [], lessons, zone) : item.target;
    return navigation.canOpen(target) ? target : null;
  };
  const openRow = (item: NotificationItem) => {
    const rows = items ?? [];
    for (const row of [item, ...(student ? unreadOfSameLesson(item, rows, lessons) : [])]) if (row.readAt === null) markRead.mutate(row.id);
    const target = targetOf(item);
    if (target === null) return;
    pendingTarget.current = target;
    setVisible(false);
  };

  const onClosed = () => {
    const target = pendingTarget.current;
    pendingTarget.current = null;
    // Opening the target also removes this sheet's route; without a target the route simply goes away.
    if (target && role && navigateTo(target, role)) return;
    navigation.back();
  };

  // As many as the server sends of read ones: there may be more of them, and the list ended without a word (Мария).
  const cut = shown.length >= LIMITS.notificationsReturned;
  const unreadCount = notifications.data?.unreadCount ?? 0;

  return (
    <BottomSheet
      visible={visible}
      onClose={() => setVisible(false)}
      onClosed={onClosed}
      closeLabel={m.common.actions.close}
      title={t.title}
      // Under the bell that has opened it, and not in the middle of an iPad (Софья).
      place="topRight"
      // In the row of the title, away from the ✕: under it, the one was pressed for the other (Вера).
      titleAction={
        unreadCount > 0 ? <TextButton label={t.markAllRead} onPress={() => markRead.mutate(undefined)} testID="notifications-mark-all" /> : undefined
      }
      padded={false}
      testID="notifications-sheet"
    >
      {!items ? (
        // Before the first answer: three skeleton rows. The site keeps them after a failure too; a phone is offline more often,
        // and a sheet that pulses for ever reads as a hang.
        isLoadFailed(notifications) ? (
          <LoadFailure query={notifications} style={[styles.loading, styles.failed]} testID="notifications-error" />
        ) : (
          <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} style={styles.loading} />
        )
      ) : items.length === 0 ? (
        <EmptyState variant="plain" inset={theme.space.card} title={t.empty} testID="notifications-empty" />
      ) : (
        <>
          {shown.map((item, index) => {
            const unread = item.readAt === null;
            const opens = targetOf(item) !== null;
            const row = student ? studentRowText(item, { rows: items, ...homeworks, ...lessons, texts, locale, zone }) : null;
            const { title, body } = row ?? staffRowText(item, texts, locale);
            const news = unread && row?.over !== true;
            // «Новое: ДЗ 1 …» says it by itself.
            const isNew = unread && !title.startsWith(texts.unread) ? texts.unread : null;
            return (
              <PressableScale
                key={item.id}
                accessibilityRole={opens ? 'button' : 'text'}
                accessibilityLabel={accessibilityLabelOf([isNew, title, body], '. ')}
                accessibilityState={{ selected: unread }}
                onPress={() => openRow(item)}
                scaleTo={1}
                testID={`notification-${item.id}`}
                style={[
                  styles.row,
                  index < shown.length - 1 || cut ? styles.rowDivider : null,
                  fresh.has(newsKey(item)) ? styles.rowFresh : null,
                ]}
                // A broadcast that has been read answers a press with nothing.
                pressedStyle={opens || unread ? { opacity: 0.6 } : undefined}
              >
                <View style={[styles.dot, unread ? styles.dotUnread : null]} />
                <View style={styles.texts}>
                  {/* As on the site's bell: the title, the whole text and, under it, when. A broadcast opens
                      nothing, and a cancelled lesson's target no longer shows it: the row is the only place
                      where the message can be read. */}
                  <Text variant={news ? 'bodyBold' : 'bodyMedium'} color={news ? 'textStrong' : 'textMuted'}>
                    {heldTitle(title, !theme.tablet)}
                  </Text>
                  {body ? <FactLine facts={bodyFacts(body)} /> : null}
                  <Text variant="statLabel" color="textMuted" style={styles.time}>
                    {rowTime(item.createdAt, lessons.now, t, dict.planner.common.days, locale, zone)}
                  </Text>
                </View>
              </PressableScale>
            );
          })}
          {cut ? (
            <Text variant="small" color="textMuted" style={styles.older} testID="notifications-older">
              {texts.older}
            </Text>
          ) : null}
        </>
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  loading: { paddingHorizontal: t.space.card, paddingBottom: t.space.lg },
  // A card, not text: off the round button of the title above it.
  failed: { paddingTop: t.space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: t.space.md,
    paddingHorizontal: t.space.card,
    paddingVertical: t.space.md,
    minHeight: t.sizes.row,
  },
  rowDivider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.line },
  rowFresh: { backgroundColor: t.colors.softBg },
  // The unread mark: a small ink dot before the title (the accent is kept for actions and progress).
  dot: { width: t.space.sm, height: t.space.sm, borderRadius: t.radii.full, marginTop: t.space.sm, backgroundColor: 'transparent' },
  dotUnread: { backgroundColor: t.colors.textStrong },
  texts: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  // Level with the texts of the rows over it.
  older: { paddingVertical: t.space.md, paddingRight: t.space.card, paddingLeft: t.space.card + t.space.sm + t.space.md },
  time: { marginTop: t.space.xxxs },
}));
