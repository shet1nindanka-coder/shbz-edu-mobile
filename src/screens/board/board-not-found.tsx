// The 404 of the whiteboard and of its PDF (93-sync-whiteboard §3.8.2, 95-sync-whiteboard §3.8): no such lesson, not his,
// or the PDF has expired — on the site these cannot be told apart. Full screen with one way out.
import { errorText } from '@/api';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { ErrorState, Screen } from '@/ui';

const useStyles = makeStyles(() => ({ center: { flexGrow: 1, justifyContent: 'center' } }));

export function BoardNotFound({ error, backLabel, onBack, testID }: { error: unknown; backLabel: string; onBack: () => void; testID: string }) {
  const styles = useStyles();
  const { dict } = useI18n();
  return (
    <Screen scroll={false} contentContainerStyle={styles.center} testID={testID}>
      <ErrorState
        numeral="404"
        title={dict.shells.notFoundTitle}
        description={errorText(error, dict.shells.notFoundDescription)}
        retryLabel={backLabel}
        onRetry={onBack}
      />
    </Screen>
  );
}
