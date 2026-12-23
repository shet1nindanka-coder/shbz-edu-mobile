import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Text } from '@/ui';

import { LoginLine } from '../list/login-line';

export type CallPersonHeaderProps = { name: string; login: string | null };

/** Whose calls a tablet panel is about: the name, and the login under it for one of two namesakes. */
export function CallPersonHeader({ name, login }: CallPersonHeaderProps) {
  const styles = useStyles();
  return (
    <View style={styles.header}>
      <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={2}>
        {name}
      </Text>
      <LoginLine login={login} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  header: { gap: t.space.xxxs },
}));
