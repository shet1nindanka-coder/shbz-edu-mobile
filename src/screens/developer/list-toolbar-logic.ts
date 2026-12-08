// Data of the developer lists' toolbar (the site's `components/list-toolbar.tsx`, «один образец поиска на
// платформе»): a page describes its groups as data — the toolbar does not know what they mean.
// No React — the screens' pure logic builds these and is unit-tested.

export type ToolbarOption = {
  value: string;
  label: string;
  /** A number next to the option — the tabs («Ученики 120»). */
  count?: number;
};

export type ToolbarGroup = {
  /** The parameter the choice is written to (the site's address parameter). */
  key: string;
  legend: string;
  options: ToolbarOption[];
  /** Current value; "" = the parameter is absent. */
  value: string;
  /** The default (no chip); "" when omitted. */
  defaultValue?: string;
  /** Show a chip under the row when the value is not the default. Default true; the tab group has none. */
  chip?: boolean;
};

/** A removable chip under the toolbar row. */
export type ToolbarChip = { key: string; label: string };

/** How long typing rests before the search is sent (the site's search box waits as much). */
export const TOOLBAR_SEARCH_DEBOUNCE_MS = 350;

/** Chips of the groups: a chosen option that is not the group's default (groups with `chip: false` never). */
export function chipsOf(groups: readonly ToolbarGroup[]): ToolbarChip[] {
  const chips: ToolbarChip[] = [];
  for (const group of groups) {
    if (group.chip === false || group.value === (group.defaultValue ?? '')) continue;
    const option = group.options.find((candidate) => candidate.value === group.value);
    if (option) chips.push({ key: group.key, label: option.label });
  }
  return chips;
}
