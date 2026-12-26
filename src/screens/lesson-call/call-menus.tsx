import { useState } from 'react';
import { View } from 'react-native';

import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import type { LessonCallRole } from '@/domain/lesson-call';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import type { CallEngine, CallSnapshot, CallTile } from '@/services/call';
import { makeStyles } from '@/theme';
import { Dialog, ListRow, Notice, SectionCaption, Text, TextButton } from '@/ui';

import type { CallActions } from './use-call-actions';
import { useCallPageQuery } from './use-call-page-query';

/** Students removed from the call, each with the way back; under the check and in «⋯» of a leader. */
export function RemovedStudents({ people, actions }: { people: readonly { id: string; name: string }[]; actions: CallActions }) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  if (people.length === 0) return null;
  return (
    <View testID="call-removed">
      <SectionCaption style={styles.caption}>{m.lessonCall.removedTitle}</SectionCaption>
      {people.map((person, index) => (
        <ListRow
          key={person.id}
          title={person.name}
          inset={0}
          divider={index < people.length - 1}
          right={
            <TextButton
              label={dict.call.moderate.allow}
              accessibilityLabel={`${dict.call.moderate.allow}: ${person.name}`}
              disabled={actions.allowing !== null}
              onPress={() => actions.moderate(person.id, 'allow')}
              testID={`call-allow-${person.id}`}
            />
          }
        />
      ))}
    </View>
  );
}

/** «⋯» of the bar: what is rare. Only a leader has it; a student's one rare action is a button of its own. */
export function CallMoreSheet({
  visible,
  lessonId,
  engine,
  snapshot,
  grid,
  actions,
  onClose,
}: {
  visible: boolean;
  lessonId: string;
  engine: CallEngine;
  snapshot: CallSnapshot;
  grid: boolean;
  actions: CallActions;
  onClose: () => void;
}) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.call;
  const { data } = useCallPageQuery(lessonId, { enabled: visible });
  const rows: SheetAction[] = [];
  if (snapshot.tiles.length > 2) {
    rows.push({ key: 'grid', icon: grid ? 'square' : 'gridBoard', label: grid ? t.controls.speaker : t.controls.grid, onPress: () => engine.setGrid(!grid) });
  }
  rows.push({ key: 'link', icon: 'copy', label: t.copyLink, onPress: actions.copyLink });
  if (snapshot.can.pickAudioRoute) rows.push({ key: 'audio', icon: 'sliders', label: t.devices.speaker, onPress: () => engine.pickAudioRoute() });
  return (
    <ActionSheet
      visible={visible}
      title={t.title}
      actions={rows}
      onClose={onClose}
      note={
        <View style={styles.note}>
          <Hint>
            <Text variant="caption">{t.linkHint}</Text>
          </Hint>
          <RemovedStudents people={data?.removed ?? []} actions={actions} />
        </View>
      }
      testID="call-more-sheet"
    />
  );
}

/** What a leader may do to one student; removing asks first. */
export function CallTileMenu({ tile, pinned, role, engine, actions, onClose }: { tile: CallTile | null; pinned: boolean; role: LessonCallRole; engine: CallEngine; actions: CallActions; onClose: () => void }) {
  const { dict, m } = useI18n();
  const t = dict.call;
  // The dialog belongs to the stage, not to the tile: the student may drop out while the leader decides.
  const [removing, setRemoving] = useState<{ userId: string; name: string } | null>(null);
  const [asked, setAsked] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  // While the sheet slides away it still shows the one it was opened for.
  const [shown, setShown] = useState(tile);
  if (tile && tile !== shown) setShown(tile);

  const rows: SheetAction[] = [];
  if (shown) {
    rows.push({ key: 'pin', icon: 'pin', label: pinned ? t.tile.unpin : m.lessonCall.actions.pin, onPress: () => engine.setPinned(pinned ? null : shown.key) });
    rows.push(
      shown.screen
        ? { key: 'stop-screen', icon: 'monitor', label: t.moderate.stopScreen, onPress: () => actions.moderate(shown.userId, 'stopScreen') }
        : { key: 'mute', icon: 'micOff', label: t.moderate.mute, disabled: !shown.micOn, reason: t.tile.micOff, onPress: () => actions.moderate(shown.userId, 'mute') },
    );
    rows.push({
      key: 'remove',
      icon: 'userX',
      tone: 'danger',
      label: t.moderate.remove,
      onPress: () => {
        setRemoving({ userId: shown.userId, name: shown.name });
        setFailed(false);
        setAsked(true);
      },
    });
  }
  const confirm = async () => {
    if (!removing) return;
    setPending(true);
    setFailed(false);
    const done = await actions.remove(removing.userId);
    setPending(false);
    // Under the question nobody would have seen why the student is still there: it stays, and says it itself.
    if (done) setAsked(false);
    else setFailed(true);
  };

  return (
    <>
      <ActionSheet visible={tile !== null && role === 'leader'} title={shown?.name ?? ''} actions={rows} onClose={onClose} testID="call-tile-sheet" />
      <Dialog
        visible={asked}
        title={format(t.moderate.removeTitle, { name: removing?.name ?? '' })}
        description={t.moderate.removeText}
        confirmLabel={m.lessonCall.actions.remove}
        pendingLabel={t.moderate.removing}
        cancelLabel={t.cancel}
        pending={pending}
        onConfirm={() => void confirm()}
        onCancel={() => setAsked(false)}
        testID="call-remove-dialog"
      >
        {failed ? <Notice tone="error" text={t.moderate.failed} testID="call-remove-failed" /> : null}
      </Dialog>
    </>
  );
}

const useStyles = makeStyles((t) => ({ caption: { paddingHorizontal: 0, marginHorizontal: 0 }, note: { gap: t.space.md, paddingBottom: t.space.sm } }));
