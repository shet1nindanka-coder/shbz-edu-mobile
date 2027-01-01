// The «⋯» sheet of the whiteboard (93-sync-whiteboard §3.8.10): the title, the status and until when the board is open head it where the
// title island has no room for them; then who is online (tap = follow), the follow toggle of a student, the leader's
// actions (phone and tablet portrait), zoom with the percent (phone), «Показать всё» and «Клетка». A student has «Мои номера» over them.
import { useState } from 'react';
import { View } from 'react-native';

import { SheetActionSeparator } from '@/components/action-sheet';
import { presenceColor, presenceInitials, presenceLabel } from '@/domain/whiteboard-select';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Icon, ListRow, Text, type IconName, type ListRowProps } from '@/ui';

import { BoardToolButton } from './board-controls';
import { BoardZoomPercent, type BoardLeaderActions } from './board-islands';
import type { BoardConnection, BoardLayout, BoardPerson, FollowTarget } from './board-logic';
import { BoardStatus, type BoardUntil } from './board-status';
import type { BoardViewStore } from './board-view';

/** As a row of every other «⋯» (`SheetActionRow`). */
const ROW_HEIGHT = 48;

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.sm },
  row: { minHeight: ROW_HEIGHT, marginHorizontal: -t.space.md, borderRadius: t.radii.md },
  avatar: {
    width: t.sizes.control.xs,
    height: t.sizes.control.xs,
    borderRadius: t.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // As wide as an avatar: the names and the actions start on one line.
  icon: { width: t.sizes.control.xs, alignItems: 'center' },
  avatarText: { color: t.colors.cardBg },
  // A panel of the card's colour, not an island: the sheet is glass itself, and two glasses are never nested.
  zoom: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: t.radii.md,
    borderWidth: t.borders.hairline,
    borderColor: t.colors.cardBorder,
    backgroundColor: t.colors.cardBg,
  },
}));

/** A row of the menu: it stands and is filled as the rows of an `ActionSheet`, and may carry an avatar or a check. */
function MenuRow(props: Pick<ListRowProps, 'title' | 'accessibilityLabel' | 'left' | 'right' | 'selected' | 'disabled' | 'onPress'>) {
  const styles = useStyles();
  const theme = useTheme();
  return <ListRow {...props} inset={theme.space.md} divider={false} style={styles.row} />;
}

export type BoardMenuSheetProps = {
  visible: boolean;
  onClose: () => void;
  layout: BoardLayout;
  title: string;
  connection: BoardConnection;
  closed: boolean;
  until: BoardUntil | null;
  people: BoardPerson[];
  following: FollowTarget;
  onFollow: (userId: string) => void;
  student: boolean;
  onToggleLeaders: () => void;
  leader: BoardLeaderActions | null;
  store: BoardViewStore;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
  grid: boolean;
  onGrid: () => void;
  /** «Мои номера» of a student; null — the lesson has none, or it is not known. */
  onNumbers: (() => void) | null;
};

export function BoardMenuSheet(props: BoardMenuSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.whiteboard;
  const { layout, leader, onNumbers } = props;
  // iOS opens a window only when the one before it has gone.
  const [next, setNext] = useState<(() => void) | null>(null);
  const self = props.student ? m.board.you : t.follow.self;
  const icon = (name: IconName) => (
    <View style={styles.icon}>
      <Icon name={name} size={20} />
    </View>
  );
  const run = (action: () => void) => () => {
    props.onClose();
    action();
  };
  return (
    <BottomSheet
      visible={props.visible}
      onClose={props.onClose}
      onClosed={() => {
        next?.();
        setNext(null);
      }}
      closeLabel={m.common.actions.close}
      title={layout.phone ? props.title : t.menu}
      scroll
    >
      <View style={styles.body}>
        {/* The island of a wide tablet has the state and the hour; what comes after that hour is said here, on every device (round 3, and again round 10). */}
        {!layout.keptUntil ? (
          <BoardStatus connection={props.connection} closed={props.closed} until={props.until} />
        ) : props.until && !props.closed ? (
          <Text variant="caption" testID="board-menu-until">
            {props.until.full}
          </Text>
        ) : null}

        {onNumbers ? (
          <View>
            <MenuRow title={m.board.menu.myNumbers} left={icon('list')} onPress={run(() => setNext(() => onNumbers))} />
            <SheetActionSeparator />
          </View>
        ) : null}

        <View accessibilityLabel={format(t.online, { names: props.people.map((person) => person.name).join(', ') })}>
          {props.people.map((person) => (
            <MenuRow
              key={person.userId}
              title={person.self ? format(self, { name: presenceLabel(person.name) }) : presenceLabel(person.name)}
              accessibilityLabel={person.self ? format(self, { name: person.name }) : format(t.follow.user, { name: person.name })}
              left={
                <View style={[styles.avatar, { backgroundColor: presenceColor(person.userId) }]}>
                  <Text variant="counter" style={styles.avatarText}>
                    {presenceInitials(person.name)}
                  </Text>
                </View>
              }
              selected={props.following === person.userId}
              onPress={person.self ? undefined : run(() => props.onFollow(person.userId))}
            />
          ))}
          {props.student && layout.phone ? (
            // One name, on and off, with a check as «Клетка»: «Слежу за учителем» read as an offer, and a press took it off in silence.
            <MenuRow
              title={t.follow.off}
              left={icon('eye')}
              right={props.following === 'leaders' ? <Icon name="check" size={20} color="textStrong" /> : undefined}
              selected={props.following === 'leaders'}
              onPress={run(props.onToggleLeaders)}
            />
          ) : null}
        </View>

        {leader && layout.compact ? (
          <>
            <SheetActionSeparator />
            <View>
              <MenuRow
                title={leader.canAdd ? t.actions.addPage : format(t.actions.pagesLimit, { n: leader.pageLimit })}
                left={icon('plus')}
                disabled={!leader.canAdd || leader.disabled}
                onPress={run(leader.onAdd)}
              />
              <MenuRow
                title={leader.locked ? t.actions.allowStudents : t.actions.lockStudents}
                left={icon(leader.locked ? 'unlock' : 'lock')}
                disabled={leader.disabled}
                onPress={run(leader.onLock)}
              />
            </View>
          </>
        ) : null}

        <SheetActionSeparator />
        {/* On a tablet it stands on the sheet, at the bottom left. */}
        {layout.phone ? (
          <View style={styles.zoom}>
            <BoardToolButton icon="minus" label={t.actions.zoomOut} onPress={props.onZoomOut} />
            <BoardZoomPercent store={props.store} onFit={run(props.onFit)} />
            <BoardToolButton icon="plus" label={t.actions.zoomIn} onPress={props.onZoomIn} />
          </View>
        ) : null}
        <View>
          <MenuRow title={t.actions.fit} left={icon('maximize')} onPress={run(props.onFit)} />
          {/* As on the site the menu closes, so the grid is seen to come or go; the check says it is on. */}
          <MenuRow
            title={t.actions.grid}
            left={icon('gridBoard')}
            right={props.grid ? <Icon name="check" size={20} color="textStrong" /> : undefined}
            selected={props.grid}
            onPress={run(props.onGrid)}
          />
        </View>

        {/* Last and under a line, as a delete in every other «⋯»; not red: «Отменить» brings the page back. */}
        {leader && layout.compact ? (
          <>
            <SheetActionSeparator />
            <MenuRow title={m.board.menu.clear} left={icon('trash')} disabled={leader.disabled} onPress={run(leader.onClear)} />
          </>
        ) : null}
      </View>
    </BottomSheet>
  );
}
