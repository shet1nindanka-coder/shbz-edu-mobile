// The question of «Сдать решение» (95-sync-whiteboard A1.4): a glass island at the top, where the selection bar stands —
// «Сдать обведённое?», the main button with the plane and «Отмена». On a phone the question stands above the buttons: in
// one row it would break there as soon as «Сдать» turns into «Отправляю…», and the buttons would jump under the finger.
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Text } from '@/ui';

import { BoardIsland } from './board-controls';

const useStyles = makeStyles((t) => ({
  stack: { alignItems: 'center' },
  question: { paddingHorizontal: t.space.xs, paddingVertical: t.space.xxs },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
}));

export type BoardSubmitBarProps = {
  busy: boolean;
  onSend: () => void;
  onCancel: () => void;
  /** A phone: the question above the buttons. */
  stacked: boolean;
};

export function BoardSubmitBar({ busy, onSend, onCancel, stacked }: BoardSubmitBarProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.whiteboard.submit;
  const question = (
    <Text variant="captionStrong" color="textMuted" style={styles.question}>
      {t.confirm}
    </Text>
  );
  const buttons = (
    <View style={styles.buttons}>
      <Button label={busy ? t.sending : t.send} leftIcon="send" loading={busy} onPress={onSend} testID="board-submit-send" />
      <Button label={t.cancel} variant="outline" disabled={busy} onPress={onCancel} testID="board-submit-cancel" />
    </View>
  );
  return (
    <BoardIsland>
      {stacked ? (
        <View style={styles.stack}>
          {question}
          {buttons}
        </View>
      ) : (
        <>
          {question}
          {buttons}
        </>
      )}
    </BoardIsland>
  );
}
