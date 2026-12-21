// The page shown for a file the app cannot render itself (DOCX everywhere, PDF on Android): what the
// file is and one button that hands it to another app. Why there is no preview is a hint (design §1a: no
// sentences on a screen); the button says what to do.
import { View } from 'react-native';

import { getFileExtension } from '@/domain/files';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, IconTile, Text } from '@/ui';

export type FileHandOffProps = {
  name: string;
  /** "PDF", "DOCX"… */
  typeLabel: string;
  hint: string;
  onOpenExternally: () => void;
  opening: boolean;
};

export function FileHandOff({ name, typeLabel, hint, onOpenExternally, opening }: FileHandOffProps) {
  const styles = useStyles();
  const { m } = useI18n();
  // «linear-equations-theory.pdf» already says «PDF»: the type is shown only when the name does not.
  const showType = typeLabel !== '' && getFileExtension(name).slice(1).toUpperCase() !== typeLabel.toUpperCase();
  return (
    <View style={styles.root}>
      <IconTile icon="file" tone="quiet" />
      <View style={styles.text}>
        <Text variant="bodyBold" align="center" numberOfLines={3}>
          {name}
        </Text>
        {showType ? (
          <Text variant="captionStrong" color="kicker" align="center">
            {typeLabel}
          </Text>
        ) : null}
        <Hint>
          <Text variant="hint" align="center">
            {hint}
          </Text>
        </Hint>
      </View>
      <Button
        label={m.common.files.openInAnotherApp}
        leftIcon="externalLink"
        loading={opening}
        onPress={onOpenExternally}
        accessibilityHint={hint}
        style={styles.button}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: t.space.lg, padding: t.space.xl },
  text: { gap: t.space.xs, maxWidth: t.sizes.dialogMaxWidth },
  button: { alignSelf: 'center' },
}));
