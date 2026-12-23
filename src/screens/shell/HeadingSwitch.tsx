import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { PressableScale, Text } from '@/ui';

export type HeadingSwitchProps = {
  pages: readonly { key: string; title: string }[];
  /** Key of the open page. */
  active: string;
  onSelect: (key: string) => void;
  /** Test ids of the titles: `{testID}-{key}`. */
  testID?: string;
};

/**
 * The page title that switches pages (the site's `components/heading-switch.tsx`, references Airbnb and Spotify): the
 * title of the open page and, in the same type but muted, the titles of its siblings, each of which opens its page.
 * «Занятия · Черновики ДЗ», «ЕГЭ · ОГЭ», «Дев-панель · Журнал · Статистика». Two titles stand as they are, three are a step
 * smaller on a phone; the row wraps when it must — a 320-point window, a large OS font — and nobody measures (98 R25).
 *
 * The pages of a section go through `SectionTitleSwitch`. Usage: `titleNode` of `ShellAppBar` or `DetailAppBar`.
 */
export function HeadingSwitch({ pages, active, onSelect, testID }: HeadingSwitchProps) {
  const styles = useStyles();
  const variant = pages.length > 2 ? 'pageTitleRow' : 'pageTitle';
  return (
    <View style={styles.row} testID={testID}>
      {pages.map(({ key, title }) =>
        key === active ? (
          <Text key={key} variant={variant} accessibilityRole="header" numberOfLines={1} style={styles.title} testID={testID ? `${testID}-${key}` : undefined}>
            {title}
          </Text>
        ) : (
          <PressableScale
            key={key}
            accessibilityRole="link"
            accessibilityLabel={title}
            onPress={() => onSelect(key)}
            scaleTo={1}
            hitSlop={8}
            pressedStyle={styles.pressed}
            testID={testID ? `${testID}-${key}` : undefined}
          >
            <Text variant={variant} color="textMuted" numberOfLines={1} style={styles.title}>
              {title}
            </Text>
          </PressableScale>
        ),
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: t.space.md },
  title: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
}));
