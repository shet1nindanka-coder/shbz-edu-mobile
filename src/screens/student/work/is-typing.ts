import { TextInput } from 'react-native';

/**
 * A field has the focus: the page does not leave from under the words he is typing. Asked of the fields and not of the keyboard,
 * which a tablet with keys of its own does not show. `react-native-web` knows the field by another name.
 */
export function isTyping(): boolean {
  const fields: { currentlyFocusedInput?: () => unknown; currentlyFocusedField?: () => unknown } = TextInput.State;
  const focused = fields.currentlyFocusedInput ? fields.currentlyFocusedInput() : fields.currentlyFocusedField?.();
  return focused !== null && focused !== undefined;
}
