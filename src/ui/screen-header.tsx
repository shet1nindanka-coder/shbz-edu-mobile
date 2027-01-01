import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { factsOf, lineWidth, titleLines } from '@/domain/keep-together';
import { makeStyles, useTheme } from '@/theme';

import { FactLine } from './fact-line';
import { effectiveFontScale, widthForText } from './font-scale';
import { Icon } from './icon';
import { PressableScale } from './internal/pressable-scale';
import { Text } from './text';

export type ScreenHeaderProps = {
  /**
   * Screen title: 24 on a phone, 34 on a tablet — and 24 there too when it does not fit one line beside what stands in the header.
   * «Открытое занятие · Производная» that does not fit one line breaks at its dot by itself (`titleLines`): pass the name as it is.
   */
  title?: string;
  /** Replaces the title text (a logo). */
  titleNode?: ReactNode;
  /** One muted line under the title (13): «11А · осталось 52 минуты». Facts joined by a dot wrap between them (`FactLine`). */
  subtitle?: string;
  /**
   * For a title that switches pages (`HeadingSwitch`): the longest of their subtitles; for a subtitle that comes with the
   * data: a blank line («\u00a0») until then. The line keeps the height of this text whatever `subtitle` is, or none, so neither
   * the title under the finger nor the content moves. Never shorter than `subtitle`: that one is drawn over it.
   */
  subtitleRoom?: string;
  /** What a screen reader hears in place of `subtitle`, when the eye has the rest from elsewhere. */
  subtitleSpoken?: string;
  /**
   * The link above the title: «‹ Домашние задания» — where "back" leads. `accessibilityLabel` is what a
   * screen reader says («Вернуться назад»).
   */
  back?: { label: string; onPress: () => void; accessibilityLabel?: string };
  /**
   * Round buttons on the right: search, bell, avatar; «⋯» of a page. On a phone they stand at one place on every
   * screen, whatever the number of lines beside them: a second line of a title does not push them down.
   */
  actions?: ReactNode;
  /**
   * Screen controls that belong to the header: a segmented switch, the main button. On a tablet they sit in
   * the header row between the title and the round buttons; on a phone they take a row of their own under it.
   */
  aside?: ReactNode;
  /**
   * For a wide `aside` (four tabs): the least width of a tablet's window, at the default text size, that has room for it
   * beside the title. In a narrower one — an iPad held upright, or a larger text of the system — it takes a row of its
   * own under the title, as on a phone, instead of leaving the title a word of width.
   */
  asideMinWindow?: number;
  /**
   * On a phone, give the title a row of its own under the round buttons: a section's page switch
   * («Дев-панель · Журнал · Статистика») needs the whole width, as on the site, or its pages stack into a
   * column beside the buttons. A tablet keeps one row.
   */
  titleOwnRow?: boolean;
  /** Pad the status-bar inset; default on. Switch off inside a sheet. */
  safeTop?: boolean;
  /** Horizontal gutter; default on. Switch off when the parent already pads. */
  padded?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * The header of every screen (`.hd`): the title on the left — with the "back" link above it on a pushed
 * screen — and the round glass buttons on the right. There is no bar: the header sits on the page, over
 * the glow, and scrolls with the content.
 */
export function ScreenHeader({
  title,
  titleNode,
  subtitle,
  subtitleRoom,
  subtitleSpoken,
  back,
  actions,
  aside,
  asideMinWindow = 0,
  titleOwnRow = false,
  safeTop = true,
  padded = true,
  testID,
  style,
}: ScreenHeaderProps) {
  const theme = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const asideInRow = theme.tablet && window.width >= widthForText(asideMinWindow, window.fontScale);
  const top = (safeTop ? insets.top : 0) + (theme.tablet ? theme.space.xl : theme.space.md);
  const below = titleOwnRow && !theme.tablet && Boolean(actions);
  // A section root on a phone has nothing above or under its title: the title stands level with the round buttons.
  const alone = !theme.tablet && !back && !subtitle && !subtitleRoom && !below;
  const [measured, setMeasured] = useState<number | null>(null);
  // Until the column is measured: the window without its gutters and the round buttons that usually stand there — on a pushed
  // screen of a phone one of its own, on a section root the three of the shell, on a tablet both.
  const buttons = !actions || below ? 0 : theme.tablet ? (back ? 4 : 3) : back ? 1 : 3;
  const room = measured ?? window.width - 2 * theme.space.gutter - buttons * (theme.sizes.minTouch + theme.space.sm);
  const textScale = effectiveFontScale(window.fontScale);
  const { pageTitle, pageTitleLong } = theme.typography;
  // «Открытое занятие / Логарифмические / уравнения» at 34 beside three buttons: the page of the lesson began at a third of the window.
  const long = theme.tablet && Boolean(title) && (title!.includes('\n') || lineWidth(title!, pageTitle.fontSize * textScale) > room);
  const heading = titleNode || !title ? '' : titleLines(title, room, (long ? pageTitleLong : pageTitle).fontSize * textScale);
  const subtitleText = subtitle ? <SubtitleLine text={subtitle} spoken={subtitleSpoken} /> : null;
  const titles = (
    <View
      onLayout={(event) => {
        // The web lays a covered screen out with no size at all: that is not a new width.
        const width = Math.round(event.nativeEvent.layout.width);
        if (width > 0) setMeasured(width);
      }}
      style={[styles.titles, alone ? styles.titlesAlone : null]}
    >
      {back ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={back.accessibilityLabel ?? back.label}
          onPress={back.onPress}
          scaleTo={1}
          hitSlop={{ top: 14, bottom: 8, left: 8, right: 16 }}
          pressedStyle={styles.pressed}
          testID={testID ? `${testID}-back` : undefined}
          style={styles.back}
        >
          <Icon name="chevronLeft" size={16} color="textMuted" />
          <Text variant="link" color="textMuted" numberOfLines={1} style={styles.backLabel}>
            {back.label}
          </Text>
        </PressableScale>
      ) : null}
      {titleNode ??
        (title ? (
          // Three lines: a phone shares the row with the round buttons and a tablet with the header's aside,
          // and a lesson or homework title («Домашнее задание 3 · Квадратные функции») must keep its topic.
          // One more when the first of them is the kind of the lesson alone.
          <Text
            variant={long ? 'pageTitleLong' : 'pageTitle'}
            accessibilityRole="header"
            accessibilityLabel={heading.includes('\n') ? title : undefined}
            numberOfLines={heading.includes('\n') ? 4 : 3}
          >
            {heading}
          </Text>
        ) : back ? (
          // A page that has no title («Страница не найдена» in the place of any other): the link and the round buttons
          // stay where they stood.
          <View style={styles.noTitle} />
        ) : null)}
      {subtitleRoom && subtitleRoom !== subtitle ? (
        <View>
          <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.room}>
            <SubtitleLine text={subtitleRoom} />
          </View>
          {subtitleText ? <View style={styles.inRoom}>{subtitleText}</View> : null}
        </View>
      ) : (
        subtitleText
      )}
    </View>
  );
  return (
    <View
      testID={testID}
      style={[styles.header, padded ? styles.padded : null, { paddingTop: top }, style]}
    >
      {/* A title in a row of its own comes first in reading order; the reversed column draws the buttons above it. */}
      <View style={below ? styles.stacked : null}>
        {below ? titles : null}
        <View style={styles.row}>
          {below ? <View style={styles.titles} /> : titles}
          {asideInRow && aside ? <View style={[styles.asideInline, styles.fixed]}>{aside}</View> : null}
          {actions ? <View style={[styles.actions, styles.fixed]}>{actions}</View> : null}
        </View>
      </View>
      {!asideInRow && aside ? <View style={theme.tablet ? styles.asideBelowWide : styles.asideBelow}>{aside}</View> : null}
    </View>
  );
}

/** Three lines, as the title: on a 360-point phone the topic of a lesson takes the third. */
function SubtitleLine({ text, spoken }: { text: string; spoken?: string }) {
  const facts = factsOf(text);
  return facts.length > 1 ? (
    <FactLine facts={facts} factLines={3} accessibilityLabel={spoken ?? text} />
  ) : (
    <Text variant="small" color="textMuted" numberOfLines={3} accessibilityLabel={spoken}>
      {text}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  header: { paddingBottom: t.space.block, gap: t.space.md },
  padded: { paddingHorizontal: t.space.gutter },
  stacked: { flexDirection: 'column-reverse', gap: t.space.xs },
  row: { minHeight: t.sizes.appBar, flexDirection: 'row', alignItems: 'flex-end', gap: t.tablet ? t.space.lg : t.space.md },
  titles: { flex: 1, minWidth: 0, gap: t.tablet ? t.space.xxs : t.space.xxxs },
  titlesAlone: { minHeight: t.sizes.minTouch, justifyContent: 'center' },
  room: { opacity: 0 },
  inRoom: { position: 'absolute', top: 0, left: 0, right: 0 },
  noTitle: { height: t.typography.pageTitle.lineHeight },
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: t.space.xxs, maxWidth: '100%' },
  backLabel: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  actions: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  // Where a title of one line puts them: at the bottom of a row of the least height. A longer title or a subtitle grows
  // down and takes nobody with it — also when it comes with the data, after the header has been drawn.
  fixed: { alignSelf: 'flex-start', marginTop: t.sizes.appBar - t.sizes.minTouch },
  // As high as the round buttons beside it: compact controls (36) stand level with them and not at the row's floor.
  asideInline: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, flexShrink: 1 },
  asideBelow: { alignSelf: 'stretch' },
  // As wide as it is: stretched over an iPad, four tabs would stand far apart.
  asideBelowWide: { alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
}));
