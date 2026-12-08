import { Avatar, ListRow } from '@/ui';

export type AccountRowProps = {
  name: string;
  /** The one caption of the row: the site's details line. Logins are in the row's sheet. */
  caption?: string;
  /** Hairline under the row; off on the last row of a card. */
  divider: boolean;
  /** Read by a screen reader: the name, the login and everything else the row stands for. */
  accessibilityLabel: string;
  /** What the tap opens. */
  accessibilityHint: string;
  onPress: () => void;
  testID?: string;
};

/**
 * One account of the directory (docs/spec/04-teacher-students.md S9b; layout: docs/design/
 * glass-over-paper.md §7, §1a): a neutral avatar, the name and at most one caption. The login and the
 * site's row buttons live in the sheet the row opens — the whole row is one touch target.
 */
export function AccountRow({
  name,
  caption,
  divider,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  testID,
}: AccountRowProps) {
  return (
    <ListRow
      left={<Avatar name={name} tone="neutral" />}
      title={name}
      subtitle={caption}
      subtitleLines={2}
      divider={divider}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      testID={testID}
    />
  );
}
