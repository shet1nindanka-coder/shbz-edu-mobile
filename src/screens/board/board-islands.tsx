// The glass islands over the whiteboard sheet (93-sync-whiteboard §3.8.3, the site's `.wb-island`s): the
// title island (back, title and connection, undo / redo), the pages island (people, follow, pages, leader
// actions, «⋯»), the top-centre column (banner, toast, follow pill, selection bar), the zoom island and the
// tool island. On a phone the title, the people, the zoom and the leader actions live in «⋯».
import { useSyncExternalStore, type ReactNode } from 'react';
import { View } from 'react-native';

import { presenceColor, presenceInitials, type ShapeKind } from '@/domain/whiteboard-select';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Glass, Icon, PressableScale, Text, hitSlopFor, useStatusAnnouncement } from '@/ui';

import { BoardDivider, BoardIsland, BoardToolButton } from './board-controls';
import { avatarRow, type BoardConnection, type BoardLayout, type BoardPerson, type FollowTarget } from './board-logic';
import type { BoardTool } from './board-pointer';
import { SHAPE_ICONS } from './board-props';
import { BoardStatus, type BoardUntil } from './board-status';
import type { BoardViewStore } from './board-view';

const useStyles = makeStyles((t) => ({
  titleBlock: { flexShrink: 1, minWidth: 0, paddingHorizontal: t.space.xxs, gap: t.space.xxxs },
  avatars: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.space.xxs },
  avatar: {
    width: t.sizes.control.xs,
    height: t.sizes.control.xs,
    borderRadius: t.radii.full,
    borderWidth: t.borders.strong,
    borderColor: t.colors.cardBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -t.space.xxs,
  },
  avatarFirst: { marginLeft: 0 },
  avatarWatched: { borderColor: t.colors.textStrong },
  avatarMore: { backgroundColor: t.colors.textMuted },
  avatarText: { color: t.colors.cardBg },
  // Inside the lit button: its edge is of the button's own fill.
  avatarInside: { borderColor: t.colors.textStrong, marginLeft: 0 },
  banner: {
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.xxs,
    borderRadius: t.radii.lg,
    backgroundColor: t.colors.dangerBg,
    borderWidth: t.borders.hairline,
    borderColor: t.colors.dangerBorder,
  },
  bannerCalm: { backgroundColor: t.colors.cardBg, borderColor: t.colors.line2 },
  follow: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, paddingLeft: t.space.md },
  followText: { flexShrink: 1 },
  toTeacher: { height: t.sizes.control.md, flexDirection: 'row', alignItems: 'center', gap: t.space.xs, paddingHorizontal: t.space.lg, borderRadius: t.radii.full },
  // As high as a row of the colours: with the island's own padding it is the island that stands there with the pen.
  // Shrinks: a longer sentence takes its second line, or it ran out of the island and of the screen.
  hint: { flexShrink: 1, minHeight: t.sizes.control.sm, justifyContent: 'center', paddingHorizontal: t.space.sm },
  pageText: { minWidth: t.sizes.control.md, textAlign: 'center' },
}));

/* ───────────── top-left: back, title, undo / redo ───────────── */

export function BoardTitleIsland({
  layout,
  title,
  connection,
  closed,
  until,
  onBack,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: {
  layout: BoardLayout;
  title: string;
  connection: BoardConnection;
  closed: boolean;
  until: BoardUntil | null;
  onBack: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.whiteboard;
  return (
    <BoardIsland style={{ flexShrink: 1 }}>
      <BoardToolButton icon="back" label={t.back} onPress={onBack} testID="board-back" />
      {layout.phone ? null : (
        <View style={styles.titleBlock}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {title}
          </Text>
          <BoardStatus connection={connection} closed={closed} until={layout.keptUntil ? until : null} inline />
        </View>
      )}
      {layout.phone ? null : <BoardDivider />}
      <BoardToolButton icon="undo" label={t.actions.undo} disabled={!canUndo} onPress={onUndo} />
      <BoardToolButton icon="redo" label={t.actions.redo} disabled={!canRedo} onPress={onRedo} />
    </BoardIsland>
  );
}

/* ───────────── top-right: people, follow, pages, leader actions, «⋯» ───────────── */

export function BoardAvatars({
  people,
  following,
  student,
  onFollow,
  onMore,
}: {
  people: BoardPerson[];
  following: FollowTarget;
  student: boolean;
  onFollow: (userId: string) => void;
  onMore: () => void;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.whiteboard;
  const { shown, extra } = avatarRow(people);
  const size = theme.sizes.control.xs;
  const self = student ? m.board.you : t.follow.self;
  const watched = (person: BoardPerson) => following === person.userId || (following === 'leaders' && person.role === 'leader');
  return (
    <View style={styles.avatars} accessibilityLabel={format(t.online, { names: people.map((person) => person.name).join(', ') })}>
      {shown.map((person, index) => (
        <PressableScale
          key={person.userId}
          disabled={person.self}
          onPress={() => onFollow(person.userId)}
          accessibilityRole="button"
          accessibilityLabel={person.self ? format(self, { name: person.name }) : format(t.follow.user, { name: person.name })}
          accessibilityState={{ selected: watched(person), disabled: person.self }}
          hitSlop={hitSlopFor(size, size)}
          style={[styles.avatar, index === 0 ? styles.avatarFirst : null, watched(person) ? styles.avatarWatched : null, { backgroundColor: presenceColor(person.userId) }]}
        >
          <Text variant="counter" style={styles.avatarText}>
            {presenceInitials(person.name)}
          </Text>
        </PressableScale>
      ))}
      {extra > 0 ? (
        <PressableScale
          onPress={onMore}
          accessibilityRole="button"
          accessibilityLabel={format(m.board.a11y.morePeople, { n: extra })}
          hitSlop={hitSlopFor(size, size)}
          style={[styles.avatar, styles.avatarMore]}
        >
          <Text variant="counter" style={styles.avatarText}>{`+${extra}`}</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

/** The leaders shown in the button of who follows them: a lesson has one or two. */
const MAX_WATCHED = 2;

export type BoardLeaderActions = {
  canAdd: boolean;
  /** How many pages the board may have: the student seats + 1. */
  pageLimit: number;
  onAdd: () => void;
  locked: boolean;
  onLock: () => void;
  onClear: () => void;
  disabled: boolean;
};

export function BoardPagesIsland({
  layout,
  people,
  following,
  onFollow,
  student,
  onToggleLeaders,
  page,
  pageCount,
  onPrev,
  onNext,
  leader,
  onMenu,
}: {
  layout: BoardLayout;
  people: BoardPerson[];
  following: FollowTarget;
  onFollow: (userId: string) => void;
  student: boolean;
  onToggleLeaders: () => void;
  page: number;
  pageCount: number;
  onPrev: () => void;
  onNext: () => void;
  leader: BoardLeaderActions | null;
  onMenu: () => void;
}) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.whiteboard;
  const total = Math.max(1, pageCount);
  // One name and one glyph, on and off: «Слежу за учителем» read as an offer. That it is on is the fill, and whom one follows stands in
  // it: the round of the teacher goes from the row into the button (Софья pressed a mute eye to follow, and so switched it off).
  const watched = !layout.phone && student && following === 'leaders' ? people.filter((person) => person.role === 'leader').slice(0, MAX_WATCHED) : [];
  const others = people.filter((person) => !watched.includes(person));
  return (
    <BoardIsland>
      {layout.phone || others.length === 0 ? null : <BoardAvatars people={others} following={following} student={student} onFollow={onFollow} onMore={onMenu} />}
      {!layout.phone && student ? (
        <BoardToolButton
          icon="eye"
          label={[t.follow.off, ...watched.map((person) => person.name)].join(', ')}
          selected={following === 'leaders'}
          onPress={onToggleLeaders}
          testID="board-follow"
        >
          {watched.length > 0
            ? watched.map((person) => (
                <View key={person.userId} style={[styles.avatar, styles.avatarInside, { backgroundColor: presenceColor(person.userId) }]}>
                  <Text variant="counter" style={styles.avatarText}>
                    {presenceInitials(person.name)}
                  </Text>
                </View>
              ))
            : null}
        </BoardToolButton>
      ) : null}
      {layout.phone ? null : <BoardDivider />}
      <BoardToolButton icon="chevronLeft" label={t.actions.prevPage} disabled={page === 0} onPress={onPrev} width={36} testID="board-prev-page" />
      <Text variant="captionStrong" tabular style={styles.pageText} accessibilityLabel={format(m.board.a11y.page, { n: page + 1, total })}>
        {format(t.actions.page, { n: page + 1, total })}
      </Text>
      <BoardToolButton icon="chevronRight" label={t.actions.nextPage} disabled={page >= total - 1} onPress={onNext} width={36} testID="board-next-page" />
      {leader && !layout.compact ? (
        <>
          <BoardDivider />
          <BoardToolButton
            icon="plus"
            label={leader.canAdd ? t.actions.addPage : format(t.actions.pagesLimit, { n: leader.pageLimit })}
            disabled={!leader.canAdd || leader.disabled}
            onPress={leader.onAdd}
          />
          <BoardToolButton
            icon={leader.locked ? 'lock' : 'unlock'}
            label={leader.locked ? t.actions.studentsWatch : t.actions.studentsDraw}
            selected={leader.locked}
            disabled={leader.disabled}
            onPress={leader.onLock}
          />
          <BoardToolButton icon="trash" label={m.board.menu.clear} disabled={leader.disabled} onPress={leader.onClear} />
        </>
      ) : null}
      <BoardToolButton icon="more" label={t.menu} onPress={onMenu} testID="board-menu" />
    </BoardIsland>
  );
}

/* ───────────── top centre: banner, toast, follow pill ───────────── */

/** `calm` — nothing is wrong (the leader has switched drawing off): in the colours of the page, red is for a failure. */
export function BoardBannerPill({ text, calm = false }: { text: string; calm?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.banner, calm ? styles.bannerCalm : null]} accessibilityRole="alert">
      <Text variant="captionStrong" color={calm ? 'label' : 'dangerText'} align="center">
        {text}
      </Text>
    </View>
  );
}

/**
 * «К учителю» [MOBILE]: a student has moved the board himself, or has begun to write, and it no longer follows. One press follows again and
 * shows the teacher's page and place at once.
 */
export function BoardToTeacher({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  return (
    <Glass variant="regular" interactive>
      <PressableScale accessibilityRole="button" accessibilityLabel={dict.whiteboard.follow.off} onPress={onPress} style={styles.toTeacher} testID="board-to-teacher">
        <Icon name="eye" size={theme.sizes.icon.md} />
        <Text variant="captionStrong" color="textStrong" numberOfLines={1}>
          {m.board.toTeacher}
        </Text>
      </PressableScale>
    </Glass>
  );
}

/**
 * What a tool wants of the student, in the place of the colours — above the tools, by the finger. Not a `<Hint>`: that «Сдать» hands the
 * framed part in is a consequence, and that there is nothing to hand in is the state. `named` — for a moment after a press the tool says
 * what it is, over its colours: nine glyphs had names that were only spoken, and the laser, the selection and the hand answered a press with
 * nothing (seven people, round 8). Not spoken once more: the button has said it.
 */
export function BoardToolHint({ text, maxWidth, named = false }: { text: string; maxWidth?: number; named?: boolean }) {
  const styles = useStyles();
  useStatusAnnouncement(named ? null : text);
  return (
    <BoardIsland style={maxWidth === undefined ? null : { maxWidth }}>
      <View style={styles.hint} accessibilityElementsHidden={named} importantForAccessibility={named ? 'no-hide-descendants' : 'auto'} testID={named ? 'board-tool-name' : 'board-tool-hint'}>
        <Text variant="captionStrong" color="textStrong" align="center" numberOfLines={2}>
          {text}
        </Text>
      </View>
    </BoardIsland>
  );
}

export function BoardFollowPill({ name, userId, student, onStop }: { name: string; userId: string; student: boolean; onStop: () => void }) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.whiteboard;
  return (
    <Glass variant="regular" interactive radius={theme.radii.lg} style={{ borderWidth: theme.borders.strong, borderColor: presenceColor(userId), borderRadius: theme.radii.lg }} contentStyle={styles.follow}>
      <Text variant="captionStrong" numberOfLines={1} style={styles.followText}>
        {format(student ? m.board.watching : t.follow.watching, { name })}
      </Text>
      <BoardToolButton icon="close" label={t.follow.stop} onPress={onStop} width={36} />
    </Glass>
  );
}

/* ───────────── bottom-left: zoom ───────────── */

/** The scale; a press shows the whole page, and the name says both. The same button in «⋯» of a phone. */
export function BoardZoomPercent({ store, onFit }: { store: BoardViewStore; onFit: () => void }) {
  const { m } = useI18n();
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const percent = Math.round(state.view.scale * 100);
  return (
    <BoardToolButton label={format(m.board.menu.fit, { percent })} onPress={onFit} testID="board-zoom-fit">
      <Text variant="captionStrong" tabular>
        {`${percent}%`}
      </Text>
    </BoardToolButton>
  );
}

export function BoardZoomIsland({
  store,
  onZoomOut,
  onZoomIn,
  onFit,
  grid,
  onGrid,
}: {
  store: BoardViewStore;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
  grid: boolean;
  /** Left out — a tablet held upright: «Клетка» is in «⋯» there. */
  onGrid?: () => void;
}) {
  const { dict } = useI18n();
  const t = dict.whiteboard;
  return (
    <BoardIsland>
      <BoardToolButton icon="minus" label={t.actions.zoomOut} onPress={onZoomOut} />
      <BoardZoomPercent store={store} onFit={onFit} />
      <BoardToolButton icon="plus" label={t.actions.zoomIn} onPress={onZoomIn} />
      {onGrid ? <BoardToolButton icon="gridBoard" label={t.actions.grid} selected={grid} onPress={onGrid} /> : null}
    </BoardIsland>
  );
}

/* ───────────── bottom centre: tools ───────────── */

export function BoardToolIsland({
  tool,
  shapeKind,
  onTool,
  canDraw,
  leader,
  submit,
  onImage,
  onCondition,
  dividers,
  width,
}: {
  tool: BoardTool;
  shapeKind: ShapeKind;
  onTool: (tool: BoardTool) => void;
  canDraw: boolean;
  /** The condition tool is for leaders (and only when the lesson has a set). */
  leader: boolean;
  /** «Сдать решение» — a student, while the lesson takes solutions; also while drawing is locked. */
  submit: boolean;
  onImage: () => void;
  onCondition: () => void;
  dividers: boolean;
  width: number;
}) {
  const { dict } = useI18n();
  const t = dict.whiteboard.tools;
  const submitLabel = dict.whiteboard.submit.toolHint;
  const button = (value: BoardTool, icon: Parameters<typeof BoardToolButton>[0]['icon'], label: string, disabled = false) => (
    <BoardToolButton key={value} icon={icon} label={label} selected={tool === value} disabled={disabled} width={width} onPress={() => onTool(value)} testID={`board-tool-${value}`} />
  );
  const divider = (key: string): ReactNode => (dividers ? <BoardDivider key={key} /> : null);
  return (
    <BoardIsland>
      {button('select', 'select', t.select)}
      {button('hand', 'hand', t.hand)}
      {divider('d1')}
      {button('pen', 'pen', t.pen, !canDraw)}
      {button('highlighter', 'highlighter', t.highlighter, !canDraw)}
      {button('eraser', 'eraser', t.eraser, !canDraw)}
      {button('laser', 'laser', t.laser)}
      {divider('d2')}
      {button('shape', SHAPE_ICONS[shapeKind], t.shapes, !canDraw)}
      {divider('d3')}
      <BoardToolButton icon="image" label={t.image} disabled={!canDraw} width={width} onPress={onImage} testID="board-tool-image" />
      {leader ? <BoardToolButton icon="file" label={t.condition} disabled={!canDraw} width={width} onPress={onCondition} testID="board-tool-condition" /> : null}
      {submit ? divider('d4') : null}
      {submit ? button('submit', 'send', submitLabel) : null}
    </BoardIsland>
  );
}

/** The number of buttons of the tool island (for the phone's width rule): nine at most, a leader's or a student's with «Сдать». */
export function toolCount(leader: boolean, submit: boolean): number {
  return leader || submit ? 9 : 8;
}
