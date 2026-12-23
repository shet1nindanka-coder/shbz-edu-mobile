import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { makeStyles, useTheme } from '@/theme';
import { ErrorState, Screen } from '@/ui';

import { DetailAppBar } from './DetailAppBar';

export type NotFoundScreenProps = {
  /** Text under the title; default is the site's "page may have been removed" line. */
  description?: string;
};

/**
 * Not-found shell (docs/spec/01-shell-auth.md §1.6): the muted 404, a title and one button home. Shown
 * for an unknown route and by any screen whose entity no longer exists (`404` on a detail read). It
 * replaces that screen's header too, so it keeps the «‹ Назад» link of a pushed screen (design §5): "back"
 * returns to where the user came from, or to the role home after a deep link.
 */
export function NotFoundScreen({ description }: NotFoundScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const navigation = useAppNavigation();
  return (
    <Screen
      testID="not-found"
      header={<DetailAppBar title="" />}
      scroll={false}
      // It takes the place of a screen of panels: the header does not move inwards, the card alone keeps its width.
      maxWidth={theme.tablet ? 'full' : undefined}
      contentContainerStyle={styles.center}
    >
      <ErrorState
        numeral="404"
        title={dict.shells.notFoundTitle}
        // The title says it; a line is added only when the caller knows what exactly is gone.
        description={description}
        retryLabel={dict.common.home}
        onRetry={navigation.goHome}
        style={styles.card}
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  center: { justifyContent: 'center' },
  card: { width: '100%', maxWidth: t.sizes.dialogMaxWidth, alignSelf: 'center' },
}));
