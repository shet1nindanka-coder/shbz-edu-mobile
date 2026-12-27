import { ScrollView, View } from 'react-native';

import { titleLines } from '@/domain/keep-together';
import type { LessonCallRole } from '@/domain/lesson-call';
import { format, useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';
import type { CallEngine, CallSnapshot } from '@/services/call';
import { makeStyles, useTheme } from '@/theme';
import { Button, IconButton, Spinner, Text } from '@/ui';

import { CallBar, useDeviceItems, type CallBarItem } from './call-bar';
import { RemovedStudents } from './call-menus';
import { CallMessageLine } from './call-message';
import { CallProblemCard } from './call-problem';
import { TileAvatar } from './call-tile';
import { BAR_BUTTON, type CallLayout, type Rect } from './layout';
import { callProblem, joinBlocked, joinButton } from './logic';
import type { CallActions } from './use-call-actions';
import { useCallPageQuery } from './use-call-page-query';

/** Over the main button (52): a line of people and the honest line about the demo, 18 each, 8 between them. */
const FOOTER_LINE = 18 + 8;
/** The caption «Удалены из звонка» and a row per student. */
const removedHeight = (count: number) => (count === 0 ? 0 : 22 + Math.min(count, 2) * 60);

/** How high the texts and the button under the preview are on a phone (`callLayout.footer`). */
export function setupFooterHeight(input: { demo: boolean; removed: number }): number {
  return FOOTER_LINE + (input.demo ? FOOTER_LINE : 0) + (input.removed > 0 ? removedHeight(input.removed) + 8 : 0) + BAR_BUTTON;
}

/** The removed students a leader may let back before he enters. */
export function useRemovedBeforeCall(lessonId: string, leader: boolean, shown: boolean) {
  const { data } = useCallPageQuery(lessonId, { enabled: leader && shown });
  return leader ? (data?.removed ?? []) : [];
}

export type CallSetupProps = {
  lessonId: string;
  title: string;
  role: LessonCallRole;
  engine: CallEngine;
  snapshot: CallSnapshot;
  layout: CallLayout;
  removed: readonly { id: string; name: string }[];
  actions: CallActions;
  onCancel: () => void;
};

/**
 * The check before the call (95 §3.9.1): the own camera as large as the screen allows, its three buttons over it, who is
 * already inside and «Войти». The main button is the last thing of the page: nothing that appears later moves it. What a person is
 * afraid of is said without a press: nobody sees him yet, what is on now, and what he comes in with.
 */
export function CallSetup({ lessonId, title, role, engine, snapshot, layout, removed, actions, onCancel }: CallSetupProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.call;
  const words = m.lessonCall.setup;
  const me = useCurrentUser();
  const wordsOf = (key: string): CallBarItem['words'] => {
    if (key === 'mic') return [words.mic.name, snapshot.micOn ? words.mic.on : words.mic.off];
    return key === 'camera' ? [words.camera.name, snapshot.cameraOn || snapshot.cameraBusy ? words.camera.on : words.camera.off] : undefined;
  };
  const items = useDeviceItems(engine, snapshot, { captions: theme.tablet }).map((item): CallBarItem => ({ ...item, words: wordsOf(item.key) }));
  const { data } = useCallPageQuery(lessonId, { enabled: true });
  const problem = callProblem(snapshot);
  const press = joinButton(snapshot);
  const own = snapshot.tiles.find((tile) => tile.self);
  const people = data ? (data.people.length > 0 ? format(t.inside, { names: data.people.map((person) => person.name).join(', ') }) : t.empty) : ' ';
  const { topRow, own: preview, bar } = layout;
  /** Of the frame, over its buttons. */
  const free = { ...preview, height: Math.max(0, preview.height - bar.height - theme.space.sm) };
  const footer = layout.footer ?? topRow;

  const label = {
    joining: t.setup.joining,
    moveHere: t.ended.moveHere,
    retry: t.retry,
    join: t.setup.join,
    withoutCamera: t.setup.joinWithout,
    withoutMic: words.withoutMic,
    withoutBoth: words.withoutBoth,
  }[press];
  const blind = press === 'withoutCamera' || press === 'withoutBoth';

  const texts = (
    <>
      {theme.tablet ? (
        <Text variant="cardTitle" color="textStrong" style={styles.columnTitle} accessibilityRole="header" accessibilityLabel={title}>
          {titleLines(title, footer.width, theme.typography.miniStat.fontSize)}
        </Text>
      ) : null}
      <Text variant="small" color="label" numberOfLines={theme.tablet ? 4 : 1} style={theme.tablet ? null : styles.people} testID="call-people">
        {people}
      </Text>
      {snapshot.demo ? (
        <Text variant="small" color="label" align={theme.tablet ? undefined : 'center'} numberOfLines={theme.tablet ? 2 : 1} testID="call-demo-note">
          {m.lessonCall.demoNote}
        </Text>
      ) : null}
      {removed.length > 0 ? (
        // Two of them have room; a long list scrolls there.
        <ScrollView style={[styles.removed, { maxHeight: removedHeight(removed.length) }]} showsVerticalScrollIndicator={false}>
          <RemovedStudents people={removed} actions={actions} />
        </ScrollView>
      ) : null}
      <Button
        label={label}
        size="lg"
        fullWidth
        loading={press === 'joining'}
        disabled={joinBlocked(snapshot)}
        leftIcon={press === 'retry' ? 'refresh' : blind ? 'videoOff' : 'video'}
        onPress={() => void engine.join({ takeover: press === 'moveHere' })}
        testID="call-join"
      />
    </>
  );

  return (
    <>
      <View style={[styles.topRow, at(topRow)]} pointerEvents="box-none">
        <IconButton icon="chevronLeft" variant="glass" accessibilityLabel={t.cancel} onPress={onCancel} testID="call-back" />
        {theme.tablet ? null : (
          <Text variant="bodyStrong" numberOfLines={2} style={styles.title} accessibilityRole="header" accessibilityLabel={`${t.setup.title}. ${title}`}>
            {titleLines(title, topRow.width - topRow.height - theme.space.md, theme.typography.bodyStrong.fontSize)}
          </Text>
        )}
      </View>

      {own?.video && snapshot.cameraOn ? null : problem ? null : (
        <View style={[styles.empty, at(free)]} pointerEvents="none">
          {snapshot.cameraBusy ? (
            <>
              <Spinner size={theme.sizes.icon.lg} color="textStrong" />
              <Text variant="smallStrong" color="label" align="center">
                {t.setup.cameraStarting}
              </Text>
            </>
          ) : (
            // The very picture the others will see.
            <TileAvatar name={me.name} box={free} caption={t.setup.cameraOff} />
          )}
        </View>
      )}

      {problem || snapshot.notice ? null : (
        <View style={[styles.unseen, { left: preview.x + theme.space.sm, top: preview.y + theme.space.sm, width: preview.width - 2 * theme.space.sm }]} pointerEvents="none">
          <View style={styles.plate}>
            <Text variant="smallStrong" color="textStrong" align="center" testID="call-unseen">
              {role === 'student' ? words.unseenStudent : words.unseen}
            </Text>
          </View>
        </View>
      )}

      {/* In the middle, and scrolled when it is higher than the picture — a narrow split window, a large font: centred alone, its first words went over the
          edge and could not be reached (site «две плашки выше окна видео»). */}
      {problem || snapshot.notice ? (
        <ScrollView style={[styles.over, at(free)]} contentContainerStyle={styles.overContent} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
          {problem ? <CallProblemCard problem={problem} engine={engine} /> : snapshot.notice ? <CallMessageLine message={{ kind: 'notice', notice: snapshot.notice.kind }} student={role === 'student'} room={preview.width - 2 * theme.space.sm} /> : null}
        </ScrollView>
      ) : null}
      <View style={[styles.bar, at(bar)]} pointerEvents="box-none">
        <CallBar items={items} size={BAR_BUTTON} surface="glass" />
      </View>

      <View style={[styles.footer, theme.tablet ? styles.column : null, at(footer)]} pointerEvents="box-none">
        {texts}
      </View>
    </>
  );
}

const at = ({ x, y, width, height }: Rect) => ({ left: x, top: y, width, height });

const useStyles = makeStyles((t) => ({
  topRow: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  title: { flex: 1, minWidth: 0 },
  empty: { position: 'absolute', alignItems: 'center', justifyContent: 'center', gap: t.space.sm, paddingHorizontal: t.space.lg },
  over: { position: 'absolute' },
  overContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: t.space.sm },
  unseen: { position: 'absolute', alignItems: 'center' },
  plate: { paddingHorizontal: t.space.md, paddingVertical: t.space.xs, borderRadius: t.radii.lg, backgroundColor: t.colors.overlay },
  bar: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', gap: t.space.sm },
  column: { justifyContent: 'center', gap: t.space.lg },
  columnTitle: { fontSize: t.typography.miniStat.fontSize, lineHeight: t.typography.miniStat.lineHeight },
  people: { textAlign: 'center' },
  removed: { flexGrow: 0 },
}));
