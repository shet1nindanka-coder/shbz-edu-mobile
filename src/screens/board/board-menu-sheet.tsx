// The «⋯» sheet of the whiteboard (93-sync-whiteboard §3.8.10): on a phone the title, the status and
// «Хранится до …» head it; then who is online (tap = follow), the follow toggle of a student, the leader's
// actions (phone and tablet portrait), zoom with the percent (phone), «Показать всё» and «Клетка».
import { useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { presenceColor, presenceInitials, presenceLabel } from '@/domain/whiteboard-select';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Divider, Icon, ListRow, Text, type IconName } from '@/ui';

import { BoardIsland, BoardToolButton } from './board-controls';
import type { BoardLeaderActions } from './board-islands';
import type { BoardConnection, BoardLayout, BoardPerson, FollowTarget } from './board-logic';
import { BoardStatus } from './board-status';
import type { BoardViewStore } from './board-view';

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  avatar: {
    width: t.sizes.control.xs,
    height: t.sizes.control.xs,
    borderRadius: t.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: t.colors.cardBg },
  zoom: { alignSelf: 'flex-start' },
}));

function ZoomLabel({ store }: { store: BoardViewStore }) {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return (
    <Text variant="captionStrong" tabular>
      {`${Math.round(state.view.scale * 100)}%`}
    </Text>
  );
}

export type BoardMenuSheetProps = {
  visible: boolean;
  onClose: () => void;
  layout: BoardLayout;
  title: string;
  connection: BoardConnection;
  closed: boolean;
  keptUntil: string | null;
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
};

export function BoardMenuSheet(props: BoardMenuSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.whiteboard;
  const { layout, leader } = props;
  const icon = (name: IconName) => <Icon name={name} size={20} />;
  const run = (action: () => void) => () => {
    props.onClose();
    action();
  };
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose} closeLabel={m.common.actions.close} title={layout.phone ? props.title : t.menu} scroll>
      <View style={styles.body}>
        {layout.phone ? (
          <BoardStatus connection={props.connection} closed={props.closed} keptUntil={props.keptUntil} />
        ) : null}

        <View accessibilityLabel={format(t.online, { names: props.people.map((person) => person.name).join(', ') })}>
          {props.people.map((person) => (
            <ListRow
              key={person.userId}
              title={person.self ? format(t.follow.self, { name: presenceLabel(person.name) }) : presenceLabel(person.name)}
              accessibilityLabel={person.self ? format(t.follow.self, { name: person.name }) : format(t.follow.user, { name: person.name })}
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
            <ListRow
              title={props.following === 'leaders' ? t.follow.on : t.follow.off}
              left={icon(props.following === 'leaders' ? 'eye' : 'eyeOff')}
              selected={props.following === 'leaders'}
              onPress={run(props.onToggleLeaders)}
            />
          ) : null}
        </View>

        {leader && layout.compact ? (
          <>
            <Divider />
            <View>
              <ListRow
                title={leader.canAdd ? t.actions.addPage : format(t.actions.pagesLimit, { n: leader.pageLimit })}
                left={icon('plus')}
                disabled={!leader.canAdd || leader.disabled}
                onPress={run(leader.onAdd)}
              />
              <ListRow
                title={leader.locked ? t.actions.allowStudents : t.actions.lockStudents}
                left={icon(leader.locked ? 'unlock' : 'lock')}
                disabled={leader.disabled}
                onPress={run(leader.onLock)}
              />
              <ListRow title={t.actions.clearPage} left={icon('trash')} disabled={leader.disabled} onPress={run(leader.onClear)} />
            </View>
          </>
        ) : null}

        <Divider />
        {layout.compact ? (
          <BoardIsland style={styles.zoom}>
            <BoardToolButton icon="minus" label={t.actions.zoomOut} onPress={props.onZoomOut} />
            <BoardToolButton label={t.actions.fit} onPress={props.onFit}>
              <ZoomLabel store={props.store} />
            </BoardToolButton>
            <BoardToolButton icon="plus" label={t.actions.zoomIn} onPress={props.onZoomIn} />
          </BoardIsland>
        ) : null}
        <View>
          <ListRow title={t.actions.fit} left={icon('maximize')} onPress={run(props.onFit)} />
          {/* As on the site the menu closes, so the grid is seen to come or go; the check says it is on. */}
          <ListRow
            title={t.actions.grid}
            left={icon('gridBoard')}
            right={props.grid ? <Icon name="check" size={20} color="textStrong" /> : undefined}
            selected={props.grid}
            onPress={run(props.onGrid)}
          />
        </View>
      </View>
    </BottomSheet>
  );
}
