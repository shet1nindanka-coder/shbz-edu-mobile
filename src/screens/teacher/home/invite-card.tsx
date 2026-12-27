import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Button, Card, IconTile, Text, type IconName } from '@/ui';

export type InviteCardProps = {
  icon: IconName;
  /** What is not there yet: «Ближайших занятий нет», «Здесь будут ваши ученики». */
  title: string;
  /** The whole of it for a screen reader, where the card shows less. */
  titleSpoken?: string;
  /** The name of the card, spoken. */
  label: string;
  action: { label: string; icon: IconName; onPress: () => void; testID: string };
  /** The page has one main button: the first of such cards. */
  main: boolean;
  testID: string;
};

/** A card of the overview with nothing in it yet: one line and the way on, laid out as the card of the nearest lesson. */
export function InviteCard({ icon, title, titleSpoken, label, action, main, testID }: InviteCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <Card style={styles.card} accessibilityLabel={label} testID={testID}>
      <View style={styles.head}>
        <IconTile icon={icon} tone="quiet" />
        <Text variant={theme.tablet ? 'sectionTitle' : 'bodyBold'} accessibilityLabel={titleSpoken} style={styles.title}>
          {title}
        </Text>
      </View>
      <Button
        label={action.label}
        leftIcon={action.icon}
        variant={main ? 'primary' : 'outline'}
        size={theme.tablet ? 'md' : 'lg'}
        onPress={action.onPress}
        testID={action.testID}
      />
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: t.tablet ? { flexDirection: 'row', alignItems: 'center', gap: t.space.lg } : { gap: t.space.md },
  head: { flex: t.tablet ? 1 : undefined, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: t.tablet ? t.space.lg : t.space.md },
  title: { flex: 1, minWidth: 0 },
}));
