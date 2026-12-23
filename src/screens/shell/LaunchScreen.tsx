import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { useSession } from '@/providers';
import { makeStyles } from '@/theme';
import { ErrorState, LaunchArt, Screen } from '@/ui';

/**
 * `auth.launch` (docs/spec/01-shell-auth.md §1.1): the bootstrap screen. While the stored token is being
 * checked it shows the launch picture (`LaunchArt`), the same one `LaunchCurtain` plays over a cold start. The route decides where to go next; this component only
 * adds the one state the site cannot have — a token that could not be verified because the very first
 * start had no connection.
 */
export function LaunchScreen() {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const { status, notice, retryRestore, signOut } = useSession();

  if (status === 'restoreFailed') {
    return (
      <Screen scroll={false} contentContainerStyle={styles.center} testID="launch-failed">
        <ErrorState
          title={m.shell.launch.failedTitle}
          description={notice ?? m.shell.launch.failedBody}
          retryLabel={dict.common.retry}
          onRetry={retryRestore}
          secondaryLabel={m.shell.launch.signInAgain}
          // The plain sign-out keeps unsent drafts on the device for their user (sent after signing in again).
          onSecondary={() => void signOut()}
        />
      </Screen>
    );
  }

  return (
    <View style={styles.full} accessible accessibilityLabel={m.shell.launch.loading} accessibilityRole="progressbar" testID="launch">
      <LaunchArt />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  center: { justifyContent: 'center' },
  full: { flex: 1 },
}));
