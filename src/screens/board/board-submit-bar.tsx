// The question of «Сдать решение» (95-sync-whiteboard A1.4): a glass island at the top, where the selection bar stands. [MOBILE] It names
// the number before anything is sent — «Сдать как № 010206?» — or says why the framed one cannot be handed in, and then the main button
// is «Выбрать номер»; «Сдать обведённое?» when the number is not known. On a phone the question stands above the buttons: in one row it
// would break there as soon as «Сдать» turns into «Отправляю…», and the buttons would jump under the finger.
import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Text, useStatusAnnouncement } from '@/ui';

import { BoardIsland } from './board-controls';
import type { HandInQuestion } from './board-hand-in';

const useStyles = makeStyles((t) => ({
  stack: { alignItems: 'center' },
  question: { paddingHorizontal: t.space.xs, paddingVertical: t.space.xxs },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
}));

export type BoardSubmitBarProps = {
  question: HandInQuestion;
  busy: boolean;
  onSend: () => void;
  onChoose: () => void;
  onCancel: () => void;
  /** A phone: the question above the buttons. */
  stacked: boolean;
};

export function BoardSubmitBar({ question, busy, onSend, onChoose, onCancel, stacked }: BoardSubmitBarProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.whiteboard.submit;
  const own = m.board.submit;
  const named = question.kind === 'number' || question.kind === 'cannot';
  const number = named ? format(dict.common.numberSign, { n: question.number }) : '';
  // What is on its way is said as it was asked: the lesson has learnt of the hand-in before the answer is here.
  const refused = question.kind === 'cannot' && !busy;
  const text = refused ? format(own[question.why], { number }) : question.kind === 'number' ? format(own.as, { number }) : t.confirm;
  useStatusAnnouncement(text);
  const line = (
    <Text variant="captionStrong" color={named ? 'textStrong' : 'textMuted'} style={styles.question} testID="board-submit-question">
      {text}
    </Text>
  );
  const buttons = (
    <View style={styles.buttons}>
      {refused ? (
        <Button label={own.choose} onPress={onChoose} testID="board-submit-choose" />
      ) : (
        <Button label={busy ? t.sending : t.send} leftIcon="send" loading={busy} onPress={onSend} testID="board-submit-send" />
      )}
      <Button label={t.cancel} variant="outline" disabled={busy} onPress={onCancel} testID="board-submit-cancel" />
    </View>
  );
  return (
    <BoardIsland>
      {stacked ? (
        <View style={styles.stack}>
          {line}
          {buttons}
        </View>
      ) : (
        <>
          {line}
          {buttons}
        </>
      )}
    </BoardIsland>
  );
}
