import type { StyleProp, TextStyle } from 'react-native';

import { FactLine, Text } from '@/ui';

import type { SignalView } from './use-board-signal';

export type SignalLineProps = {
  signal: SignalView;
  /** In his sheet and panel the line is heard by itself; in his row the row speaks for it. */
  spoken?: boolean;
  style?: StyleProp<TextStyle>;
  testID: string;
};

/** The one signal of a student, in his row, his sheet and the panel of a tablet. */
export function SignalLine({ signal, spoken = false, style, testID }: SignalLineProps) {
  const variant = signal.color === 'yellowText' ? 'smallStrong' : 'smallBold';
  if (signal.facts) return <FactLine facts={signal.facts} variant={variant} color={signal.color} tabular accessibilityLabel={spoken ? signal.text : undefined} style={style} testID={testID} />;
  return (
    <Text variant={variant} color={signal.color} tabular style={style} testID={testID}>
      {signal.text}
    </Text>
  );
}
