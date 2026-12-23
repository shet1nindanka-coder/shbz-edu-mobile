// «К какому номеру это решение?» (95-sync-whiteboard A1.4): the server was not sure which number the frame is. A tap sends
// the same frame with the number; closing the sheet keeps the frame on the board.
import { useState } from 'react';
import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, ListRow, Spinner, Text } from '@/ui';

import type { BoardSubmitChoice } from './use-board-submit';

const useStyles = makeStyles((t) => ({ body: { gap: t.space.sm } }));

export type BoardSubmitSheetProps = {
  /** null — closed. */
  choice: BoardSubmitChoice | null;
  busy: boolean;
  onPick: (itemId: string) => void;
  onClose: () => void;
};

export function BoardSubmitSheet({ choice, busy, onPick, onClose }: BoardSubmitSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.whiteboard.submit;
  const [picked, setPicked] = useState<string | null>(null);
  // The rows stay while the sheet leaves the screen.
  const [shown, setShown] = useState<BoardSubmitChoice>([]);
  if (choice && choice !== shown) setShown(choice);
  return (
    <BottomSheet visible={choice !== null} onClose={onClose} closeLabel={m.common.actions.close} title={t.chooseTitle} scroll>
      <View style={styles.body}>
        <Hint>
          <Text variant="caption" color="textMuted">
            {t.chooseHint}
          </Text>
        </Hint>
        <View>
          {shown.map((item, index) => (
            <ListRow
              key={item.id}
              title={format(dict.common.numberSign, { n: item.number })}
              accessibilityLabel={item.isExtra ? `${format(dict.common.numberSign, { n: item.number })}, ${t.extra}` : undefined}
              meta={item.isExtra ? t.extra : undefined}
              right={busy && picked === item.id ? <Spinner size={20} /> : undefined}
              disabled={busy}
              divider={index < shown.length - 1}
              inset={0}
              onPress={() => {
                setPicked(item.id);
                onPick(item.id);
              }}
              testID={`board-submit-number-${item.number}`}
            />
          ))}
        </View>
      </View>
    </BottomSheet>
  );
}
