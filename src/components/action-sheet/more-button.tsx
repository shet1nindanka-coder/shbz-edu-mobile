import { format, useI18n } from '@/i18n';
import { IconButton, type IconButtonProps } from '@/ui';

/** `name` — what the actions are about («№ 010203», a student): spoken as «Ещё действия: {name}»; `label` — a
 * spoken text of the screen's own instead («Ещё действия с занятием»), it wins over `name`. One of them is required. */
type MoreButtonText = { name: string; label?: string } | { name?: string; label: string };

export type MoreButtonProps = MoreButtonText & {
  /** `glass` — in the header of a screen (`DetailAppBar right`), as every icon button there; default `circle` — in a card or a panel. */
  variant?: Extract<IconButtonProps['variant'], 'circle' | 'glass'>;
  /** The action chosen in the menu is running: a spinner in place of the dots, no press. */
  busy?: boolean;
  onPress: () => void;
  testID?: string;
};

/**
 * «⋯» — the place of everything rare on a screen or a card (owner 22.12.2026; 95-sync-shell §2.11): the last
 * button of the header (`variant="glass"`), or the right edge of a card's row of actions (`marginLeft: 'auto'` of its
 * parent). It opens an `ActionSheet`. A list row has no «⋯»: its actions are in the menu of the screen or sheet it opens.
 */
export function MoreButton({ name, label, variant, busy = false, onPress, testID }: MoreButtonProps) {
  const { dict } = useI18n();
  return (
    <IconButton
      icon="more"
      variant={variant}
      accessibilityLabel={label ?? format(dict.common.moreActionsFor, { name: name ?? '' })}
      loading={busy}
      onPress={onPress}
      testID={testID}
    />
  );
}
