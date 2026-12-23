import { useI18n } from '@/i18n';
import { Button, Notice } from '@/ui';

export type TopicConditionsNoticeProps = {
  onRetry: () => void;
  /** The statements are being read again: the button shows its spinner. */
  retrying?: boolean;
  /** Default `topic-conditions-error`; the button is `{testID}-retry`. */
  testID?: string;
};

/**
 * «Условия номеров не загрузились.» with «Повторить», above a grid of numbers (the site's
 * `TopicConditionsNotice`, 95-sync-shell §2.9). Without it a failed read looked as if the numbers had no
 * statements. The numbers stay selectable.
 */
export function TopicConditionsNotice({ onRetry, retrying = false, testID = 'topic-conditions-error' }: TopicConditionsNoticeProps) {
  const { dict } = useI18n();
  return (
    <Notice
      tone="warning"
      text={dict.topics.widgets.conditionsFailed}
      action={<Button label={dict.common.retry} size="sm" variant="outline" leftIcon="refresh" loading={retrying} onPress={onRetry} testID={`${testID}-retry`} />}
      testID={testID}
    />
  );
}
