import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Text } from '@/ui';

import { ParentCallLine } from '../list/parent-call-line';

export type CallPersonHeaderProps = {
  studentId: string;
  name: string;
  login: string | null;
  /** The calls are only read here. */
  many?: boolean;
};

/**
 * Whose calls a tablet panel is about: the name, and under it that the call is to his parents (`ParentCallLine`). The name leads to his «Сводка»: what a
 * parent is to be told stands there, and he had to be looked for in «Ученики» while the phone was ringing (Анна, Игорь). What is
 * typed about the call waits.
 */
export function CallPersonHeader({ studentId, name, login, many }: CallPersonHeaderProps) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { m } = useI18n();
  return (
    <View style={styles.header}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={format(m.calls.openSummaryOf, { name })}
        scaleTo={1}
        onPress={() => navigation.open({ screen: 'teacher.student.about', studentId })}
        pressedStyle={styles.pressed}
        testID="call-open-summary"
        style={styles.name}
      >
        <Text variant="sectionTitle" numberOfLines={2} style={styles.words}>
          {name}
        </Text>
        <Icon name="chevronRight" size={theme.sizes.icon.sm} color="textMuted" />
      </PressableScale>
      <ParentCallLine login={login} many={many} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  header: { gap: t.space.xxxs },
  // The chevron right after the name: at the far edge of the panel it would belong to nothing.
  name: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  words: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
}));
