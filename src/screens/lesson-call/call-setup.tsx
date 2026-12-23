import { ScrollView, View } from 'react-native';

import { format, useI18n } from '@/i18n';
import type { CallEngine, CallSnapshot } from '@/services/call';
import { makeStyles, useTheme } from '@/theme';
import { Button, Icon, IconButton, Spinner, Text } from '@/ui';

import { CallBar, useDeviceItems } from './call-bar';
import { RemovedStudents } from './call-menus';
import { CallMessageLine } from './call-message';
import { CallProblemCard } from './call-problem';
import { BAR_BUTTON, type CallLayout, type Rect } from './layout';
import { callProblem, joinButton } from './logic';
import type { CallActions } from './use-call-actions';
import { useCallPageQuery } from './use-call-page-query';

/** One line of people (18), the main button (52) and the honest line about the demo (16), 8 between them. */
const FOOTER_PEOPLE = 18 + 8;
const FOOTER_NOTE = 8 + 16;
/** The caption «Удалены из звонка» and a row per student. */
const removedHeight = (count: number) => (count === 0 ? 0 : 22 + Math.min(count, 2) * 60);

/** How high the texts and the button under the preview are on a phone (`callLayout.footer`). */
export function setupFooterHeight(input: { demo: boolean; removed: number }): number {
  return FOOTER_PEOPLE + BAR_BUTTON + (input.demo ? FOOTER_NOTE : 0) + (input.removed > 0 ? 8 + removedHeight(input.removed) : 0);
}

/** The removed students a leader may let back before he enters. */
export function useRemovedBeforeCall(lessonId: string, leader: boolean, shown: boolean) {
  const { data } = useCallPageQuery(lessonId, { enabled: leader && shown });
  return leader ? (data?.removed ?? []) : [];
}

export type CallSetupProps = {
  lessonId: string;
  title: string;
  engine: CallEngine;
  snapshot: CallSnapshot;
  layout: CallLayout;
  removed: readonly { id: string; name: string }[];
  actions: CallActions;
  onCancel: () => void;
};

/**
 * The check before the call (95 §3.9.1): the own camera as large as the screen allows, its three buttons over it, who is
 * already inside and «Войти». Nothing that appears later — a problem, the names — moves the main button.
 */
export function CallSetup({ lessonId, title, engine, snapshot, layout, removed, actions, onCancel }: CallSetupProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.call;
  const items = useDeviceItems(engine, snapshot, theme.tablet);
  const { data } = useCallPageQuery(lessonId, { enabled: true });
  const problem = callProblem(snapshot);
  const press = joinButton(snapshot);
  const own = snapshot.tiles.find((tile) => tile.self);
  const people = data ? (data.people.length > 0 ? format(t.inside, { names: data.people.map((person) => person.name).join(', ') }) : t.empty) : ' ';
  const { topRow, own: preview, bar } = layout;
  const footer = layout.footer ?? topRow;

  const label = {
    joining: t.setup.joining,
    moveHere: t.ended.moveHere,
    retry: t.retry,
    join: t.setup.join,
    joinWithout: t.setup.joinWithout,
  }[press];

  const texts = (
    <>
      {theme.tablet ? (
        <Text variant="cardTitle" color="textStrong" style={styles.columnTitle} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <Text variant="small" color="label" numberOfLines={theme.tablet ? 4 : 1} style={theme.tablet ? null : styles.people} testID="call-people">
        {people}
      </Text>
      <Button
        label={label}
        size="lg"
        fullWidth
        loading={press === 'joining'}
        disabled={snapshot.problem?.kind === 'unsupported'}
        leftIcon={press === 'retry' ? 'refresh' : 'video'}
        onPress={() => void engine.join({ takeover: press === 'moveHere' })}
        testID="call-join"
      />
      {snapshot.demo ? (
        <Text variant="badgeMuted" color="textMuted" align={theme.tablet ? undefined : 'center'} numberOfLines={theme.tablet ? 2 : 1} testID="call-demo-note">
          {m.lessonCall.demoNote}
        </Text>
      ) : null}
      {removed.length > 0 ? (
        // Two of them fit under the button; a long list scrolls there.
        <ScrollView style={{ maxHeight: removedHeight(removed.length) }} showsVerticalScrollIndicator={false}>
          <RemovedStudents people={removed} actions={actions} />
        </ScrollView>
      ) : null}
    </>
  );

  return (
    <>
      <View style={[styles.topRow, at(topRow)]} pointerEvents="box-none">
        <IconButton icon="chevronLeft" variant="glass" accessibilityLabel={t.cancel} onPress={onCancel} testID="call-back" />
        {theme.tablet ? null : (
          <Text variant="bodyStrong" numberOfLines={2} style={styles.title} accessibilityRole="header" accessibilityLabel={`${t.setup.title}. ${title}`}>
            {title}
          </Text>
        )}
      </View>

      {own?.video && snapshot.cameraOn ? null : problem ? null : (
        <View style={[styles.empty, at(preview), { paddingBottom: bar.height }]} pointerEvents="none">
          {snapshot.cameraBusy ? <Spinner size={theme.sizes.icon.lg} color="textStrong" /> : <Icon name="videoOff" size={theme.sizes.icon.lg} color="textMuted" />}
          <Text variant="smallStrong" color="label" align="center">
            {snapshot.cameraBusy ? t.setup.cameraStarting : t.setup.cameraOff}
          </Text>
        </View>
      )}

      <View style={[styles.over, at({ ...preview, height: Math.max(0, preview.height - bar.height - theme.space.sm) })]} pointerEvents="box-none">
        {problem ? <CallProblemCard problem={problem} engine={engine} /> : snapshot.notice ? <CallMessageLine message={{ kind: 'notice', notice: snapshot.notice.kind }} room={preview.width - 2 * theme.space.sm} /> : null}
      </View>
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
  over: { position: 'absolute', justifyContent: 'center', paddingHorizontal: t.space.sm },
  bar: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', gap: t.space.sm },
  column: { justifyContent: 'center', gap: t.space.lg },
  columnTitle: { fontSize: t.typography.miniStat.fontSize, lineHeight: t.typography.miniStat.lineHeight },
  people: { textAlign: 'center' },
}));
