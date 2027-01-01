import { Text, Button, Notice } from '@/ui';

import type { SendConsent } from './use-send-consent';

/** The button that sends the message, and over it what has become of the last press: it stands on the lower edge, and does not move. */
export function ConsentSend({ send, main }: { send: SendConsent; /** The next move is the teacher's. */ main: boolean }) {
  return (
    <>
      {send.error ? <Notice tone="error" text={send.error} testID="consent-send-error" /> : null}
      {send.copied ? (
        <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" testID="consent-copied">
          {send.copied}
        </Text>
      ) : null}
      <Button
        label={send.label}
        leftIcon={send.icon}
        variant={main ? 'primary' : 'outline'}
        size="lg"
        fullWidth
        // The panel of an upright iPad is narrow, and «Скопировать напоминание» is longer than «Напомнить».
        wrapLabel
        loading={send.pending}
        disabled={send.message === null}
        onPress={send.send}
        testID="consent-send"
      />
    </>
  );
}
