// The round of somebody who is on the board: his initials on the colour of his cursor and of his lines. In the title row, in the button that leads to the
// teacher, in «⋯» and in the list of sheets.
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { presenceColor, presenceInitials } from '@/domain/whiteboard-select';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

const useStyles = makeStyles((t) => ({
  round: { width: t.sizes.control.xs, height: t.sizes.control.xs, borderRadius: t.radii.full, alignItems: 'center', justifyContent: 'center' },
  text: { color: t.colors.cardBg },
}));

export function BoardRound({ userId, name, style }: { userId: string; name: string; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.round, { backgroundColor: presenceColor(userId) }, style]}>
      <Text variant="counter" style={styles.text}>
        {presenceInitials(name)}
      </Text>
    </View>
  );
}
