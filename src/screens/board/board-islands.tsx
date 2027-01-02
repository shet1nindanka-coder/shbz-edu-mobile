// The glass islands over the sheet of the whiteboard (docs/spec/101-sync-contract.md §6, the site's `.wb-island`s): the
// title island (back, title and connection, undo / redo), the island of the sheets (people, «Мой лист», who leads, the sheets, leader
// actions, «⋯»), the top-centre column (banner, toast, follow pill, selection bar), the zoom island and the
// tool island. On a phone the title, the people, the zoom and the leader actions live in «⋯». One to one the sheets are «2 / 5» and its arrows; at a lesson of
// several students — the name of the sheet, which opens their list (`board-sheets-sheet`).
import { useSyncExternalStore, type ReactNode } from 'react';
import { View } from 'react-native';

import { presenceColor, type ShapeKind } from '@/domain/whiteboard-select';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Glass, Icon, PressableScale, Text, hitSlopFor, useStatusAnnouncement } from '@/ui';

import { BoardDivider, BoardIsland, BoardToolButton } from './board-controls';
import { avatarRow, type BoardConnection, type BoardLayout, type BoardPerson, type FollowTarget } from './board-logic';
import type { BoardTool } from './board-pointer';
import { SHAPE_ICONS } from './board-props';
import { BoardRound } from './board-round';
import { BoardSheetName } from './board-sheet-name';
import { BoardStatus, type BoardUntil } from './board-status';
import type { BoardViewStore, SheetFit } from './board-view';
import { sheetLabel, type BoardSheets } from './use-board-sheets';

const useStyles = makeStyles((t) => ({
  titleBlock: { flexShrink: 1, minWidth: 0, paddingHorizontal: t.space.xxs, gap: t.space.xxxs },
  avatars: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.space.xxs },
  // They lie on each other like coins, each in a ring of the island.
  avatar: { borderRadius: t.radii.full, marginLeft: -t.space.xxs },
  avatarFirst: { marginLeft: 0 },
  avatarRing: { borderWidth: t.borders.strong, borderColor: t.colors.cardBg },
  avatarWatched: { borderColor: t.colors.textStrong },
  avatarMore: {
    width: t.sizes.control.xs,
    height: t.sizes.control.xs,
    borderRadius: t.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.textMuted,
  },
  avatarText: { color: t.colors.cardBg },
  // Inside the lit button: its edge is of the button's own fill.
  avatarInside: { borderWidth: t.borders.strong, borderColor: t.colors.textStrong },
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
  // As high as a row of the colours: with the island's own padding it is the island that stands there with the pen.
  // Shrinks: a longer sentence takes its second line, or it ran out of the island and of the screen.
  hint: { flexShrink: 1, minHeight: t.sizes.control.sm, justifyContent: 'center', paddingHorizontal: t.space.sm },
  pageText: { minWidth: t.sizes.control.md, textAlign: 'center' },
}));

/* ───────────── top-left: back, undo / redo, title ───────────── */

/**
 * «Отменить» and «Вернуть» stand before the title on a tablet, too: how wide that is depends on the words of the other island, and every time the teacher went to
 * another sheet «Вернуть» came to stand where «Отменить» had been — under a finger that was pressing it.
 */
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
  button,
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
  /** Width of its buttons: 36 on the narrowest phones (`boardTitleButton`). */
  button: number;
}) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.whiteboard;
  return (
    <BoardIsland style={{ flexShrink: 1 }} testID="board-island-title">
      <BoardToolButton icon="back" label={t.back} onPress={onBack} width={button} testID="board-back" />
      <BoardToolButton icon="undo" label={t.actions.undo} disabled={!canUndo} onPress={onUndo} width={button} />
      <BoardToolButton icon="redo" label={t.actions.redo} disabled={!canRedo} onPress={onRedo} width={button} />
      {layout.phone ? null : (
        <>
          <BoardDivider />
          <View style={styles.titleBlock}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {title}
            </Text>
            <BoardStatus connection={connection} closed={closed} until={layout.keptUntil ? until : null} inline />
          </View>
        </>
      )}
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
          style={[styles.avatar, index === 0 ? styles.avatarFirst : null]}
        >
          <BoardRound userId={person.userId} name={person.name} style={[styles.avatarRing, watched(person) ? styles.avatarWatched : null]} />
        </PressableScale>
      ))}
      {extra > 0 ? (
        <PressableScale
          onPress={onMore}
          accessibilityRole="button"
          accessibilityLabel={format(m.board.a11y.morePeople, { n: extra })}
          hitSlop={hitSlopFor(size, size)}
          style={[styles.avatar, styles.avatarMore, styles.avatarRing]}
        >
          <Text variant="counter" style={styles.avatarText}>{`+${extra}`}</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

/** The leaders shown in the button of who follows them: a lesson has one or two. */
const MAX_WATCHED = 2;

/**
 * «Следить за учителем» of a student's tablet. One name and one glyph, on and off: «Слежу за учителем» read as an offer. That it is on is the fill, and whom one
 * follows stands in it — the round of the teacher goes from the row into the button (Софья pressed a mute eye to follow, and so switched it off). While the
 * teacher is on another sheet it says where and leads there, in place of the eye; without room for a word the notes over the tools say it.
 */
function BoardTeacherButton({ layout, sheets, teacher, watched }: { layout: BoardLayout; sheets: BoardSheets; teacher: BoardSheets['teacher']; watched: readonly BoardPerson[] }) {
  const styles = useStyles();
  const theme = useTheme();
  const t = useI18n().dict.whiteboard;
  const words = layout.teacherWords[sheets.names ? 'named' : 'numbered'];
  const where = !teacher || teacher.here ? null : sheets.names ? format(t.sheets.teacherAt, { name: sheets.names[teacher.page] ?? '' }) : format(t.follow.teacherAt, { n: teacher.page + 1 });
  const text = !teacher || words === 'none' ? null : where && words === 'full' ? where : t.follow.goShort;
  const isAway = where !== null && text !== null;
  return (
    <BoardToolButton
      icon={isAway ? undefined : 'eye'}
      label={where ? `${where}. ${t.follow.go}` : [t.follow.off, ...watched.map((person) => person.name)].join(', ')}
      selected={sheets.follows}
      marked={isAway}
      onPress={sheets.toggleTeacher}
      testID="board-follow"
    >
      {text ? (
        <>
          <Text variant="captionStrong" color="textStrong" numberOfLines={1}>
            {text}
          </Text>
          {isAway ? <Icon name="forward" size={theme.sizes.icon.sm} color="textStrong" /> : null}
        </>
      ) : watched.length > 0 ? (
        watched.map((person) => <BoardRound key={person.userId} userId={person.userId} name={person.name} style={styles.avatarInside} />)
      ) : null}
    </BoardToolButton>
  );
}

export type BoardLeaderActions = {
  locked: boolean;
  onLock: () => void;
  onClear: () => void;
  disabled: boolean;
};

/** An arrow of the sheets, and «+» in the place of one. */
const ARROW = 36;

export function BoardPagesIsland({
  layout,
  people,
  following,
  onFollow,
  student,
  sheets,
  teacher,
  sheetButton,
  onSheets,
  leader,
  onMenu,
}: {
  layout: BoardLayout;
  people: BoardPerson[];
  following: FollowTarget;
  onFollow: (userId: string) => void;
  student: boolean;
  sheets: BoardSheets;
  /** `sheets.teacher`; null also while there is no stream. */
  teacher: BoardSheets['teacher'];
  /** The most the name of the sheet takes. */
  sheetButton: number;
  /** The list of the named sheets. */
  onSheets: () => void;
  leader: BoardLeaderActions | null;
  onMenu: () => void;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.whiteboard;
  const { names, page } = sheets;
  const total = Math.max(1, sheets.pageCount);
  const isLast = page >= total - 1;
  // A student adds sheets, too. Without room for a button of its own «+» stands in the place of «›» behind the last one — of numbered sheets: named ones have
  // «Новый лист» in their list.
  const addForNext = layout.compact && !names && isLast;
  // A phone turns named sheets by their list.
  const arrows = !layout.phone || !names;
  const add = (width?: number) => (
    <BoardToolButton
      icon="plus"
      label={sheets.pageCount < sheets.limit ? t.actions.addPage : format(t.actions.pagesLimit, { n: sheets.limit })}
      disabled={!sheets.canAdd}
      busy={sheets.adding}
      onPress={() => sheets.add('island')}
      width={width}
      testID="board-add-page"
    />
  );
  const watched = !layout.phone && student && sheets.follows ? people.filter((person) => person.role === 'leader').slice(0, MAX_WATCHED) : [];
  const others = layout.phone ? [] : people.filter((person) => !watched.includes(person));
  const ownButton = student && names !== null && !layout.compact;
  return (
    <BoardIsland testID="board-island-sheets">
      {others.length > 0 ? <BoardAvatars people={others} following={following} student={student} onFollow={onFollow} onMore={onMenu} /> : null}
      {ownButton ? (
        <BoardToolButton label={t.sheets.mine} selected={sheets.onMine} disabled={sheets.mine === null} onPress={sheets.goMine} testID="board-mine">
          <Text variant="captionStrong" color={sheets.onMine ? 'pageBg' : 'textStrong'} numberOfLines={1}>
            {t.sheets.mine}
          </Text>
        </BoardToolButton>
      ) : null}
      {student && !layout.phone ? <BoardTeacherButton layout={layout} sheets={sheets} teacher={teacher} watched={watched} /> : null}
      {others.length > 0 || (student && !layout.phone) ? <BoardDivider /> : null}
      {arrows ? <BoardToolButton icon="chevronLeft" label={t.actions.prevPage} disabled={page === 0} onPress={() => sheets.go(page - 1)} width={ARROW} testID="board-prev-page" /> : null}
      {names ? (
        <BoardToolButton label={sheetLabel(sheets, t)} onPress={onSheets} maxWidth={sheetButton} testID="board-sheets">
          <BoardSheetName name={names[page] ?? ''} variant="captionStrong" />
          <Icon name="chevronDown" size={theme.sizes.icon.sm} color="textStrong" />
        </BoardToolButton>
      ) : (
        // At 320 there are two points to spare: the figures stay as large as the glyphs beside them.
        <Text variant="captionStrong" tabular numberOfLines={1} maxFontSizeMultiplier={layout.phone ? 1 : undefined} style={styles.pageText} accessibilityLabel={sheetLabel(sheets, t)} testID="board-page">
          {format(t.actions.page, { n: page + 1, total })}
        </Text>
      )}
      {addForNext ? (
        add(ARROW)
      ) : arrows ? (
        <BoardToolButton icon="chevronRight" label={t.actions.nextPage} disabled={isLast} onPress={() => sheets.go(page + 1)} width={ARROW} testID="board-next-page" />
      ) : null}
      {layout.compact ? null : add()}
      {leader && !layout.compact ? (
        <>
          <BoardDivider />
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

/** What the press of the percent does, in words: «Лист целиком», then «Во всю ширину»; on a tall phone both are one view. */
export function useFitLabel(store: BoardViewStore): { label: string; fit: SheetFit; percent: number } {
  const { dict, m } = useI18n();
  const { actions } = dict.whiteboard;
  const { view, fit } = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const label = { whole: actions.fit, width: actions.fitWidth, none: m.board.menu.wholeAlready }[fit];
  return { label, fit, percent: Math.round(view.scale * 100) };
}

/** The scale; a press shows the whole sheet or its full width, and the name says both. The same button in «⋯» of a phone. */
export function BoardZoomPercent({ store, onFit }: { store: BoardViewStore; onFit: () => void }) {
  const { label, fit, percent } = useFitLabel(store);
  return (
    <BoardToolButton label={`${percent} %. ${label}`} disabled={fit === 'none'} onPress={onFit} testID="board-zoom-fit">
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
  foreign,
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
  /** Another student's sheet is open: «Сдать» stays in its place, grey. */
  foreign: boolean;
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
      {submit ? button('submit', 'send', submitLabel, foreign) : null}
    </BoardIsland>
  );
}

/** The number of buttons of the tool island (for the phone's width rule): nine at most, a leader's or a student's with «Сдать». */
export function toolCount(leader: boolean, submit: boolean): number {
  return leader || submit ? 9 : 8;
}
