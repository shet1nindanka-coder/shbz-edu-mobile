import type { TextInputInstance } from 'react-native';

export type Caret = { start: number; end: number };

/** A field that has just been mounted has its caret before the text; React Native for web hands out the element of the browser itself. */
export function putCaret(input: TextInputInstance & { setSelectionRange?: (start: number, end: number) => void }, { start, end }: Caret): void {
  if (input.setSelectionRange) input.setSelectionRange(start, end);
  else input.setSelection(start, end);
}
