// The system share sheet for a text the person passes on himself: the login of a new student, the message to a parent.
//
//   shareText(message)   "shared" · "copied" — there is no share sheet here (a browser), so the text is in the clipboard · null — closed
//                        without a choice, or nothing could be done
//   canShareText()       there is a share sheet: the button says «Отправить», else «Скопировать»
import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';

import { isOverlayCovered } from '@/ui/overlay-cover';

export type ShareTextResult = 'shared' | 'copied' | null;

/** The system share sheet exists on a device; in a browser only where `navigator.share` does. */
export function canShareText(): boolean {
  if (Platform.OS !== 'web') return true;
  const browser = (globalThis as { navigator?: { share?: unknown } }).navigator;
  return typeof browser?.share === 'function';
}

/**
 * Never while the app lock covers the screen: the system sheet would open above the cover with the text in it (iOS hand-off). A sheet that was
 * closed is no error. Android cannot tell a choice from «back» and says «shared». The text is a password or a parent's link: it is not logged and no
 * error of the system goes further with it.
 */
export async function shareText(message: string): Promise<ShareTextResult> {
  if (isOverlayCovered()) return null;
  try {
    if (!canShareText()) return (await Clipboard.setStringAsync(message)) ? 'copied' : null;
    const { action } = await Share.share({ message });
    return action === Share.dismissedAction ? null : 'shared';
  } catch {
    return null;
  }
}
