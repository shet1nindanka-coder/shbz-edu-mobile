import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { usePreferences } from '@/providers';
import { makeStyles } from '@/theme';
import { Segmented } from '@/ui';

const LOCALE_OPTIONS = [
  { value: 'ru', label: 'RU' },
  { value: 'en', label: 'EN' },
] as const;

/** RU / EN of the pages before the settings can be reached: the sign-in and the rules of the platform. */
export function LanguageSwitch({ testID }: { testID: string }) {
  const styles = useStyles();
  const { m } = useI18n();
  const { preferences, localePending, setLocale } = usePreferences();
  return (
    <View style={styles.row}>
      <Segmented
        options={LOCALE_OPTIONS}
        value={localePending ?? preferences.locale}
        onChange={setLocale}
        disabled={localePending !== null}
        accessibilityLabel={m.shell.login.languageAria}
        testID={testID}
        style={styles.control}
      />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  row: { alignItems: 'center' },
  control: { alignSelf: 'center' },
}));
