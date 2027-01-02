// «Полина З. · 2» where there may be no room for it: the name gives way, the number of the sheet never does — cut at the end, «Общий лист · 2» and «Общий
// лист» were one button (101 R13).
import { View } from 'react-native';

import { makeStyles, type TextVariant } from '@/theme';
import { Text } from '@/ui';

import { sheetNameParts } from './board-logic';

const useStyles = makeStyles((t) => ({
  row: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  who: { flexShrink: 1 },
}));

/** What it stands in says the whole of it (`sheetLabel`). */
export function BoardSheetName({ name, variant }: { name: string; variant: Extract<TextVariant, 'captionStrong' | 'bodyStrong'> }) {
  const styles = useStyles();
  const { who, nth } = sheetNameParts(name);
  return (
    <View style={styles.row}>
      <Text variant={variant} color="textStrong" numberOfLines={1} style={styles.who}>
        {who}
      </Text>
      {nth ? (
        <Text variant={variant} color="textStrong" tabular numberOfLines={1}>
          {nth}
        </Text>
      ) : null}
    </View>
  );
}
