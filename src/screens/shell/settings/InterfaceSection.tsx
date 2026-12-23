import { View } from 'react-native';

import type { Locale, ThemeMode } from '@/api/types';
import { zoneOffsetLabel } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { Hint, usePreferences } from '@/providers';
import { makeStyles } from '@/theme';
import { ListCard, Segmented, Switch, Text, useRowInset } from '@/ui';

/**
 * The interface settings (docs/spec/01-shell-auth.md §1.5.1; layout: docs/design/glass-over-paper.md §8):
 * three rows of one card — theme, language, hints — each with its control on the right, applied at once.
 * Under the card, inside `<Hint>`, the line that says where times come from (93-sync-shell §2.13):
 * «Часовой пояс: GMT+3 — по часам устройства». The site names the zone through `Intl`; the app shows its
 * offset. `useI18n()` changes with `zoneEpoch` when the app returns to the foreground, so a zone changed in
 * the device settings is re-read.
 */
export function InterfaceSection() {
  const styles = useStyles();
  // On the page the rows are padded like a card; inside a tablet panel, which pads its content, they are not.
  const inset = useRowInset();
  const edge = inset === undefined ? null : { marginHorizontal: inset };
  const { dict, zone } = useI18n();
  const t = dict.interface;
  const { preferences, localePending, setLocale, setThemeMode, setHints } = usePreferences();

  return (
    <View style={styles.block}>
      <ListCard testID="settings-interface">
        <View style={[styles.row, styles.divider, edge]}>
          <Text variant="bodyStrong" style={styles.label}>
            {t.theme.label}
          </Text>
          <Segmented<ThemeMode>
            // «Авто» is the short name of «Системная»: the row keeps the label and the switch on one line.
            compact
            options={[
              { value: 'system', label: t.theme.system, shortLabel: t.theme.systemShort },
              { value: 'light', label: t.theme.light },
              { value: 'dark', label: t.theme.dark },
            ]}
            value={preferences.themeMode}
            onChange={setThemeMode}
            accessibilityLabel={t.theme.label}
            testID="settings-theme"
          />
        </View>
        <View style={[styles.row, styles.divider, edge]}>
          <Text variant="bodyStrong" style={styles.label}>
            {t.language.label}
          </Text>
          <Segmented<Locale>
            options={[
              { value: 'ru', label: t.language.ru },
              { value: 'en', label: t.language.en },
            ]}
            // The pending choice is highlighted at once; a refused value drops back.
            value={localePending ?? preferences.locale}
            onChange={setLocale}
            disabled={localePending !== null}
            accessibilityLabel={t.language.label}
            testID="settings-language"
          />
        </View>
        <View style={[styles.row, edge]}>
          <Switch
            trailing
            label={t.hints.label}
            value={preferences.hints === 'on'}
            onValueChange={(value) => setHints(value ? 'on' : 'off')}
            accessibilityLabel={t.hints.label}
            testID="settings-hints"
            style={styles.switch}
          />
        </View>
      </ListCard>
      <Hint>
        <Text variant="hint" style={[styles.caption, inset === undefined ? null : { paddingHorizontal: inset }]} testID="settings-time-zone">
          {format(t.timeZone, { zone: zoneOffsetLabel(zone) })}
        </Text>
      </Hint>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.sm },
  // On one line with the captions of the cards around it («Напоминания» right below).
  caption: { paddingHorizontal: t.space.xxs },
  row: {
    minHeight: t.sizes.row,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: t.space.md,
    rowGap: t.space.sm,
    paddingVertical: t.space.sm,
    marginHorizontal: t.space.card,
  },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.line },
  label: { flexShrink: 1 },
  switch: { flex: 1 },
}));
