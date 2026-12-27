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
  /** Other keys reset to "" when an option of this group is chosen (a tab change drops the others' filters). */
  clears?: readonly string[];
  /** No option is highlighted (the teacher's tab does not apply while a search runs). */
  noneActive?: boolean;
  /**
   * Several options at once (93-sync-shell §2.12): the value is a comma list in the options' order
   * («homework,lessons»), "" = the «Все» option; «Все» resets, other options toggle; one chip per chosen
   * value. The sheet's rows are check rows, not radio rows.
   */
  multiple?: boolean;
};

/** One key and the value it takes (a choice in the sheet, a chip removed). "" = the parameter is absent. */
export type ToolbarChange = { key: string; value: string };

/** A removable chip under the toolbar row. */
export type ToolbarChip = {
  key: string;
  label: string;
  /** How many rows the list has with it: the button beside the search keeps the size of its tab, as the sheet has it. */
  count?: number;
  /**
   * What removing the chip changes when it is not simply its key going back to "": one value of a
   * `multiple` group (the rest of the list stays). The toolbar sends it through `onSelect`.
   */
  remove?: ToolbarChange;
};

/** How long typing rests before the search is sent (the site's search box waits as much). */
export const TOOLBAR_SEARCH_DEBOUNCE_MS = 350;

/**
 * Chips of the groups: a chosen option that is not the group's default (groups with `chip: false` never).
 * A `multiple` group gives one chip per chosen value, keyed `${group.key}:${value}`, whose removal keeps
 * the other values (`remove`).
 */
export function chipsOf(groups: readonly ToolbarGroup[]): ToolbarChip[] {
  const chips: ToolbarChip[] = [];
  for (const group of groups) {
    if (group.chip === false || group.value === (group.defaultValue ?? '')) continue;
    if (group.multiple) {
      const order = optionOrder(group);
      for (const selected of splitMultiValue(group.value)) {
        const option = group.options.find((candidate) => candidate.value === selected);
        if (!option) continue;
        chips.push({
          key: `${group.key}:${selected}`,
          label: option.label,
          remove: { key: group.key, value: toggleMultiValue(group.value, selected, order) },
        });
      }
      continue;
    }
    const option = group.options.find((candidate) => candidate.value === group.value);
    if (option) chips.push({ key: group.key, label: option.label });
  }
  return chips;
}

/**
 * What choosing `optionValue` in `group` changes, in order: the keys of `clears` back to "", then the group
 * itself — the option's value, or for a `multiple` group the toggled list (the site's `choose`).
 */
export function choiceChanges(group: ToolbarGroup, optionValue: string): ToolbarChange[] {
  const changes: ToolbarChange[] = (group.clears ?? []).filter((key) => key !== group.key).map((key) => ({ key, value: '' }));
  const value = group.multiple ? toggleMultiValue(group.value, optionValue, optionOrder(group)) : optionValue;
  changes.push({ key: group.key, value });
  return changes;
}

/** Whether an option is shown as chosen: never under `noneActive`; a `multiple` group by its list. */
export function isOptionActive(group: ToolbarGroup, optionValue: string): boolean {
  if (group.noneActive) return false;
  return group.multiple ? isMultiOptionActive(group.value, optionValue) : group.value === optionValue;
}

function optionOrder(group: ToolbarGroup): string[] {
  return group.options.map((option) => option.value);
}

// ── Several choices in one group (the site's `lib/list-toolbar-values.ts`, ported 1:1) ──

/** «a,b» → ["a", "b"]; empty pieces are dropped. */
export function splitMultiValue(value: string): string[] {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * A press on an option: the empty one («Все») resets the choice, the others toggle. The result follows the
 * group's option order, so the value does not depend on the order of the presses.
 */
export function toggleMultiValue(current: string, value: string, order: readonly string[]): string {
  if (!value) {
    return '';
  }

  const selected = new Set(splitMultiValue(current));

  if (selected.has(value)) {
    selected.delete(value);
  } else {
    selected.add(value);
  }

  return order.filter((option) => option && selected.has(option)).join(',');
}

/** Whether an option is active: «Все» while nothing is chosen, the others while they are in the choice. */
export function isMultiOptionActive(current: string, value: string): boolean {
  const selected = splitMultiValue(current);
  return value ? selected.includes(value) : selected.length === 0;
}
