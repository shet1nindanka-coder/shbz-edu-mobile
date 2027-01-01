import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, IconButton, TextField } from '@/ui';

export type TopicSearchFieldProps = {
  value: string;
  onChange: (value: string) => void;
  /** `{testID}-clear`. */
  testID: string;
};

/**
 * «Найти тему» over a list of topics — «Темы» of the staff and «Теория» of a pupil. What is typed is wiped by one press, as in every other search of
 * the app (Анна, round 9); its page empties it when the section is opened anew (`useSectionOpened`).
 */
export function TopicSearchField({ value, onChange, testID }: TopicSearchFieldProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  return (
    <TextField
      value={value}
      onChangeText={onChange}
      placeholder={m.common.actions.findTopic}
      accessibilityLabel={m.common.actions.findTopic}
      left={<Icon name="search" size={theme.sizes.icon.md} color="textMuted" />}
      right={
        value === '' ? null : (
          <IconButton icon="close" variant="ghost" accessibilityLabel={dict.students.scope.reset} onPress={() => onChange('')} style={styles.clear} testID={`${testID}-clear`} />
        )
      }
      autoCorrect={false}
      returnKeyType="search"
      testID={testID}
    />
  );
}

const useStyles = makeStyles((t) => ({
  clear: { marginRight: t.space.xxs },
}));
