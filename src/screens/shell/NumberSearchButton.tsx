import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useTheme } from '@/theme';
import { IconButton, navIcons } from '@/ui';

/**
 * The number search in the header of a pushed screen on a phone, for the `right` of `DetailAppBar`: a tablet has it among its round buttons
 * already. For the pages of one number, where the next one is looked for (Артём, Саша, round 7).
 */
export function NumberSearchButton() {
  const theme = useTheme();
  const { dict } = useI18n();
  const navigation = useAppNavigation();
  if (theme.tablet) return null;
  return <IconButton icon={navIcons.search} variant="glass" accessibilityLabel={dict.numberSearch.open} onPress={navigation.openNumberSearch} testID="detail-app-bar-search" />;
}
