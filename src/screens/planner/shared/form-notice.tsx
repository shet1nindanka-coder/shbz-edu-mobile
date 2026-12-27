import { useI18n } from '@/i18n';
import { Notice } from '@/ui';

/** What stands over the main button of a form: `error` — it was refused; `ask` — nothing is wrong, a step is missing, and this is how it is done. */
export type FormNoticeValue = { tone: 'error' | 'ask'; text: string };

export type FormNoticeProps = { value: FormNoticeValue | null; onDismiss: () => void; testID: string };

/**
 * «Отметьте номера галочкой» after «Выбрать номера» is grey and goes with the first number: in red it was a telling-off for a press on the very
 * button that asked for it (Ольга, round 8).
 */
export function FormNotice({ value, onDismiss, testID }: FormNoticeProps) {
  const { m } = useI18n();
  if (value === null) return null;
  if (value.tone === 'ask') return <Notice tone="neutral" text={value.text} testID={`${testID}-ask`} />;
  return <Notice tone="error" text={value.text} onDismiss={onDismiss} dismissLabel={m.common.actions.close} testID={`${testID}-error`} />;
}
