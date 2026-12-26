import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import type { NotificationItem } from '@/api/types';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { formatNotificationTime } from '@/domain/dates';
import { useI18n } from '@/i18n';
import { navigateTo, useAppNavigation, type AppLink } from '@/navigation';
import { useRole } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, EmptyState, FactLine, LoadingState, PressableScale, Text, TextButton } from '@/ui';

import { bodyFacts, heldTitle, newsKey, studentRowTarget, studentRowText } from './notification-row';
import { useBellHomeworks, useCachedSchedule, useMarkNotificationsRead, useNotifications } from './use-shell-data';

/**
 * `shell.notifications` (docs/spec/01-shell-auth.md §1.4): the bell panel as a bottom sheet. Opening it
 * re-fetches the list; a tap on a row closes the sheet, marks the row read (optimistically — failures are
 * ignored, as on the site) and opens its target. A row whose target the current role cannot open, or
 * that has none (a broadcast), is only marked read.
 *
 * A student's row names the homework and what came of it, and leads to that result or to the lesson in the schedule
 * (`studentRowText`, `studentRowTarget`).
 *
 * The list is the newest 20 and every older unread row (97-sync-student-shell §2.12), 120 at most: plain rows of the sheet's
 * scroll. Without a connection a tap still opens the target, which shows what is saved or says that there is no connection; the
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

  // News that arrives while the sheet is open is highlighted for a moment, also a known row that has been raised again; the
  // first load is not.
  const known = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const items = notifications.data?.notifications;
  useEffect(() => {
    if (!items) return;
    if (known.current === null) {
      known.current = new Set(items.map(newsKey));
      return;
    }
    const arrived = items.map(newsKey).filter((key) => !known.current?.has(key));
    if (arrived.length === 0) return;
    arrived.forEach((key) => known.current?.add(key));
    setFresh(new Set(arrived));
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
  // A student's rows say which homework they are about; the other roles read the server's words.
  const student = role === 'STUDENT';
  const homeworks = useBellHomeworks(student ? (items ?? []) : []);

  const lessons = useCachedSchedule();

  const openRow = (item: NotificationItem) => {
    if (item.readAt === null) markRead.mutate(item.id);
    const target = student ? studentRowTarget(item, zone, lessons) : item.target;
    pendingTarget.current = navigation.canOpen(target) ? target : null;
    setVisible(false);
  };

  const onClosed = () => {
    const target = pendingTarget.current;
    pendingTarget.current = null;
    // Opening the target also removes this sheet's route; without a target the route simply goes away.
    if (target && role && navigateTo(target, role)) return;
    navigation.back();
  };

  const unreadCount = notifications.data?.unreadCount ?? 0;

  return (
    <BottomSheet
      visible={visible}
      onClose={() => setVisible(false)}
      onClosed={onClosed}
      closeLabel={m.common.actions.close}
      title={t.title}
      padded={false}
      testID="notifications-sheet"
    >
      {unreadCount > 0 ? (
        <View style={styles.actions}>
          <TextButton label={t.markAllRead} onPress={() => markRead.mutate(undefined)} testID="notifications-mark-all" />
        </View>
      ) : null}

      {!items ? (
        // Before the first answer: three skeleton rows. The site keeps them after a failure too; a phone is offline more often,
        // and a sheet that pulses for ever reads as a hang.
        isLoadFailed(notifications) ? (
          <LoadFailure query={notifications} style={[styles.loading, styles.failed]} testID="notifications-error" />
        ) : (
          <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} style={styles.loading} />
        )
      ) : items.length === 0 ? (
        <EmptyState variant="plain" title={t.empty} testID="notifications-empty" />
      ) : (
        items.map((item, index) => {
          const unread = item.readAt === null;
          const { title, body } = student ? studentRowText(item, { rows: items, homeworks, texts: m.shell.notifications, locale, zone }) : item;
          return (
            <PressableScale
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={body ? `${title}. ${body}` : title}
              accessibilityState={{ selected: unread }}
              onPress={() => openRow(item)}
              scaleTo={1}
              testID={`notification-${item.id}`}
              style={[
                styles.row,
                index < items.length - 1 ? styles.rowDivider : null,
                fresh.has(newsKey(item)) ? styles.rowFresh : null,
              ]}
              pressedStyle={{ opacity: 0.6 }}
            >
              <View style={[styles.dot, unread ? styles.dotUnread : null]} />
              <View style={styles.texts}>
                {/* As on the site's bell: the title, the whole text and, under it, when. A broadcast opens
                    nothing, and a cancelled lesson's target no longer shows it: the row is the only place
                    where the message can be read. */}
                <Text variant={unread ? 'bodyBold' : 'bodyStrong'}>{heldTitle(title, !theme.tablet)}</Text>
                {body ? <FactLine facts={bodyFacts(body)} /> : null}
                <Text variant="statLabel" color="textMuted" style={styles.time}>
                  {formatNotificationTime(item.createdAt, t, locale)}
                </Text>
              </View>
            </PressableScale>
          );
        })
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  actions: { alignItems: 'flex-end', paddingHorizontal: t.space.card, paddingBottom: t.space.xs },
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
  time: { marginTop: t.space.xxxs },
}));
