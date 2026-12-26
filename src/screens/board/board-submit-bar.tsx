// The question of «Сдать решение» (95-sync-whiteboard A1.4): a glass island at the top, where the selection bar stands. [MOBILE] It names
// the number before anything is sent — «Сдать как № 010206?» — or says why the framed one cannot be handed in, and then the main button
// is «Выбрать номер»; «Сдать обведённое?» when the number is not known. On a phone the question stands above the buttons: in one row it
// would break there as soon as «Сдать» turns into «Отправляю…», and the buttons would jump under the finger. Under «Сдать как № 010206?»
// stand two lines of its statement: whoever has solved three numbers on one sheet knows them by the statement, not by the number.
import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, Text, useStatusAnnouncement } from '@/ui';

import { BoardIsland } from './board-controls';
import type { HandInQuestion } from './board-hand-in';
import { BoardStatement } from './board-statement';

/** Of the statement: enough to know the number by, and the frame under the bar is not covered. */
const STATEMENT_LINES = 2;
const STATEMENT_WIDTH = 360;

const useStyles = makeStyles((t) => ({
  // One edge for the question, its statement and the buttons, as on a tablet: the statement at the left under a question in the middle
  // looked crooked (Артём).
  stack: { alignItems: 'flex-start' },
  asked: { flexShrink: 1, minWidth: 0 },
  statement: { paddingHorizontal: t.space.xs, paddingBottom: t.space.xs },
  question: { paddingHorizontal: t.space.xs, paddingVertical: t.space.xxs },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
}));

export type BoardSubmitBarProps = {
  question: HandInQuestion;
  /** The statement of the number in question; null — not known. */
  condition: string | null;
  busy: boolean;
  onSend: () => void;
  onChoose: () => void;
  onCancel: () => void;
  /** A phone: the question above the buttons. */
  stacked: boolean;
  /** Of the window between its edges. */
  width: number;
};

export function BoardSubmitBar({ question, condition, busy, onSend, onChoose, onCancel, stacked, width }: BoardSubmitBarProps) {
  const styles = useStyles();
  const theme = useTheme();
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
  // A formula needs a width that is known; on a phone the bar is as wide as the window, less the padding of the island.
  const statement = condition ? (
    <View style={[styles.statement, { width: Math.min(STATEMENT_WIDTH, width - 2 * theme.space.xxs) }]} testID="board-submit-condition">
      <BoardStatement value={condition} lines={STATEMENT_LINES} />
    </View>
  ) : null;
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
          {statement}
          {buttons}
        </View>
      ) : (
        <>
          <View style={styles.asked}>
            {line}
            {statement}
          </View>
          {buttons}
        </>
      )}
    </BoardIsland>
  );
}
