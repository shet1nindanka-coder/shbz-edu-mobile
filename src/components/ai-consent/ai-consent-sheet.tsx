import { useEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { LegalDocumentSheet } from '@/components/legal';
import { format, useI18n } from '@/i18n';
import { operatorInPledge } from '@/lib/legal/operator';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, Notice, Text, markNoEnter } from '@/ui';

/** What came of the window: he allowed the AI, he did without it, or he closed it — then nothing is sent and he is asked next time. */
export type AiConsentAnswer = 'on' | 'off' | 'dismissed';

export type AiConsentSheetProps = {
  visible: boolean;
  /**
   * The window over the page he has come in on (101 §7): only an answer closes it — no ✕, no handle, nothing beside it is a button — until an answer could
   * not be recorded. Then both are there: the window must not lock him out. Their room is kept from the first frame, so nothing moves.
   */
  atEntry?: boolean;
  /** Writes the answer down; resolves with the text of the refusal, null — it is written. */
  send: (allow: boolean) => Promise<string | null>;
  /** The window goes. */
  onSettle: (answer: AiConsentAnswer) => void;
  /** … and has gone: the place to open the next window. */
  onClosed?: () => void;
};

/** The second tap of a double tap must not answer for him (the site's `DOUBLE_CLICK_MS`). */
const DOUBLE_TAP_MS = 400;

/**
 * The student's one question about the AI (100 §5.1, 101 §7.1, site `components/student-ai-consent.tsx`). LEGAL TEXT: the title, the three paragraphs and both
 * buttons are `dict.consent.student`, whole and word for word, at any width and font size — the text scrolls, the buttons are pinned under it and are
 * never cut. The two buttons are the same in everything: a consent is a free choice, so none of them is the main one, and nothing answers by itself.
 *
 * The full text opens in a window over this one. While the answer is on its way the pressed one spins and nothing closes the window. ✕, the tap beside,
 * the drag, back, another page — nothing is sent. `atEntry` takes these ways out until an answer has failed.
 *
 * A sibling of `<Screen>`; over another window it lies inside that one (`overlay` of the lesson's sheet), or iOS would not show it.
 */
export function AiConsentSheet({ visible, atEntry = false, send, onSettle, onClosed }: AiConsentSheetProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.consent.student;
  const { width, fontScale } = useWindowDimensions();
  const [pending, setPending] = useState<'on' | 'off' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  // For good, also while he tries again: a ✕ that comes and goes under the finger would be another window each time.
  const [failedOnce, setFailedOnce] = useState(false);
  const closable = !atEntry || failedOnce;

  // Closed for a moment after it was asked to open: a timer, not the clock of the device, opens it (as the backdrop of every sheet).
  const tooEarly = useRef(true);
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      tooEarly.current = false;
    }, DOUBLE_TAP_MS);
    return () => {
      clearTimeout(timer);
      tooEarly.current = true;
    };
  }, [visible]);

  const answer = async (choice: 'on' | 'off') => {
    if (tooEarly.current || pending !== null) return;
    setPending(choice);
    setError(null);
    const refusal = await send(choice === 'on');
    setPending(null);
    if (refusal === null) {
      onSettle(choice);
      return;
    }
    setError(refusal);
    setFailedOnce(true);
  };

  // Both as high as the higher one: one of the two labels takes a second line on a narrow phone, and the other must not look like the lesser choice.
  const shape = `${width}|${fontScale}`;
  const [tallest, setTallest] = useState({ shape, height: 0 });
  const minHeight = tallest.shape === shape && tallest.height > 0 ? { minHeight: tallest.height } : null;
  const choice = (key: 'on' | 'off', label: string) => (
    <View
      onLayout={(event) => {
        const { height } = event.nativeEvent.layout;
        setTallest((known) => (known.shape === shape && known.height >= height ? known : { shape, height }));
      }}
    >
      <Button
        label={label}
        variant="outline"
        size="lg"
        fullWidth
        labelLines={null}
        loading={pending === key}
        disabled={pending !== null}
        onPress={() => answer(key)}
        style={minHeight}
        testID={key === 'on' ? 'ai-consent-allow' : 'ai-consent-decline'}
      />
    </View>
  );

  const operator = operatorInPledge(dict.consent.form.operatorWithInn);
  const [beforeFullText = '', afterFullText = ''] = format(t.pledge, { operator }).split('{fullText}');

  return (
    <BottomSheet
      visible={visible}
      onClose={() => onSettle('dismissed')}
      onClosed={() => {
        setError(null);
        setFailedOnce(false);
        setReading(false);
        onClosed?.();
      }}
      closeLabel={t.close}
      title={t.title}
      showClose={closable ? true : 'room'}
      grabber={closable}
      dismissible={closable && pending === null}
      holdHeight={error !== null}
      // The whole question is before his eyes on a phone of 375 × 667: at the usual 0.88 its last line was cut in half by the buttons (round 9).
      maxHeightRatio={0.97}
      testID={atEntry ? 'ai-consent-entry' : 'ai-consent'}
      footer={
        <View style={styles.footer}>
          {error ? <Notice tone="error" text={error} testID="ai-consent-error" /> : null}
          {choice('on', t.allow)}
          {choice('off', t.decline)}
        </View>
      }
    >
      <View style={styles.texts}>
        <Text>{t.what}</Text>
        <Text>{t.data}</Text>
        <Text>
          {beforeFullText}
          <Text color="accentSolid" accessibilityRole="link" onPress={() => setReading(true)} testID="ai-consent-full-text">
            {dict.consent.form.fullText}
          </Text>
          {afterFullText}
        </Text>
      </View>
      {/* In the window of this sheet: what he has begun stays under both. */}
      <LegalDocumentSheet slug={reading ? 'consent' : null} onClose={() => setReading(false)} />
    </BottomSheet>
  );
}

markNoEnter(AiConsentSheet);

const useStyles = makeStyles((t) => ({
  texts: { gap: t.space.sm },
  footer: { gap: t.space.sm },
}));
