import { keepDashes } from '@/domain/keep-together';
import { makeStyles, useTheme } from '@/theme';
import { Card, Icon, Text } from '@/ui';

export type IgniteCardProps = {
  /** What lights the flame (`flameTexts`). */
  text: string;
  testID?: string;
};

/**
 * The week and «Мой прогресс» of a student who has a homework and not one mark yet: «За 7 дней ни одного номера», seven empty bars and
 * «Решённых номеров пока нет» told a newcomer three times that he has done nothing (Глеб, round 8). One card in their place: the flame
 * that is out and the owner's own line, what lights it. With the first counted number both cards come.
 */
export function IgniteCard({ text, testID }: IgniteCardProps) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <Card style={styles.card} testID={testID}>
      <Icon name="flame" size={theme.sizes.icon.lg} color="textMuted" />
      <Text variant="body" color="label" style={styles.text}>
        {keepDashes(text)}
      </Text>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  text: { flex: 1, minWidth: 0 },
}));
