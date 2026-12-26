import { View } from 'react-native';

import { errorText } from '@/api';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, Notice, PressableScale, Spinner, Text } from '@/ui';

export type PulseMoreProps = {
  /** How many students it unfolds. */
  count: number;
  loading: boolean;
  /** The rest did not arrive; the button asks again. `error: null` — the request waits for the connection. */
  failure: { error: unknown } | null;
  onPress: () => void;
};

/** «Показать ещё 1» under the students of the overview: unfolds the rest in place (99 §7.2). */
export function PulseMore({ count, loading, failure, onPress }: PulseMoreProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const label = format(dict.teacherHome.pulse.showMore, { n: count });
  return (
    <View>
      {failure ? (
        <Notice
          tone="error"
          text={errorText(failure.error, failure.error === null ? dict.connection.offlineAny : m.common.errors.generic)}
          testID="teacher-home-pulse-more-error"
          style={styles.failure}
        />
      ) : null}
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy: loading, disabled: loading, expanded: false }}
        aria-expanded={false}
        disabled={loading}
        scaleTo={1}
        onPress={onPress}
        testID="teacher-home-pulse-more"
        style={styles.button}
        pressedStyle={styles.pressed}
      >
        <Text variant="link" color="accentSolid" tabular>
          {label}
        </Text>
        {loading ? (
          <Spinner size={theme.sizes.icon.sm} color="accentSolid" />
        ) : (
          <Icon name="chevronDown" size={theme.sizes.icon.sm} color="accentSolid" />
        )}
      </PressableScale>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  failure: { marginTop: t.space.sm },
  button: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.xs, alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
}));
