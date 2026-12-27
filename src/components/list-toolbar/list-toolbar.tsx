import { useEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { lineWidth } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { WIDE_TABLET_MIN_WIDTH, makeStyles, useTheme } from '@/theme';
import { BottomSheet, Button, Icon, IconButton, PressableScale, Text, TextField, chipColors, useStatusAnnouncement, useTextScale, widthForText } from '@/ui';

import { TOOLBAR_SEARCH_DEBOUNCE_MS, choiceChanges, isOptionActive, type ToolbarChip, type ToolbarGroup } from './logic';

export type ListToolbarSearch = {
  value: string;
  /** Called once typing rests (and at once from the keyboard's search key or the clear button). */
  onChange: (value: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  clearLabel: string;
};

export type ListToolbarProps = {
  /** The search field; none — the row is the filter button alone (the site's journal had none before). */
  search?: ListToolbarSearch;
  /** What is shown now («Ученики», «За неделю»). */
  triggerLabel: string;
  /** What the button shows of a label too long for it («★ Избранные»); the sheet and a screen reader keep the whole one. */
  triggerShort?: string;
  /** The size of what the button names; under a filter the number of what is found is on its chip. Null while unknown, and of a search. */
  count: number | null;
  panelTitle: string;
  groups: readonly ToolbarGroup[];
  /**
   * A choice in the sheet applies at once (the sheet stays open for the next one). `value` is the group's
   * new value: an option's value, or the whole comma list of a `multiple` group. A group with `clears`
   * first sends each cleared key with "" — so update state functionally (`setState((s) => …)`).
   * A chip with `remove` (one value of a `multiple` group) is removed through here too.
   */
  onSelect: (key: string, value: string) => void;
  /** Everything that differs from the defaults, plus chips that have no group (a person picked from a row). */
  chips: readonly ToolbarChip[];
  /** A chip without `remove` was removed: its key goes back to the default. */
  onRemoveChip: (key: string) => void;
  /** «Сбросить фильтры» in the sheet, shown while there are chips. */
  onReset?: () => void;
  resetLabel: string;
  doneLabel: string;
  /** «Убрать фильтр «{label}»». */
  removeChipLabel: string;
  /** «Найдено: N», spoken when a search or a filter has brought it. */
  foundLabel?: string | null;
  /** Extra items to the right of the filter button (a menu of the page). */
  aside?: React.ReactNode;
  testID: string;
};

/**
 * The toolbar of a long list (the site's `ListToolbar`; 91-sync-developer §3.1, §3.6): one row — the search field
 * and the «что показано» button with the count — and, under it, a removable chip for every choice that differs from
 * its default. The button opens a sheet with the groups (the tab, the filters, the order); a choice applies at once,
 * like the site writing it into the address.
 */
export function ListToolbar({
  search,
  triggerLabel,
  triggerShort,
  count,
  panelTitle,
  groups,
  onSelect,
  chips,
  onRemoveChip,
  onReset,
  resetLabel,
  doneLabel,
  removeChipLabel,
  foundLabel,
  aside,
  testID,
}: ListToolbarProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  const window = useWindowDimensions();
  const { scale } = useTextScale();
  const [open, setOpen] = useState(false);
  useStatusAnnouncement(foundLabel);
  // A phone has no room for the search, the button with its count and a trailing action in one row: the search takes a row of its
  // own, as the site's search pill does on a phone; the button and the action share the next one. The list panel of an upright
  // iPad is as narrow as a phone: three fifths of a window under 1000 have no room for a trailing action beside the two.
  const crowded = theme.tablet ? window.width < widthForText(WIDE_TABLET_MIN_WIDTH, window.fontScale) : true;
  const stacked = Boolean(search) && Boolean(aside) && crowded;

  return (
    <View style={styles.root} testID={testID}>
      <View style={styles.row}>
        {search ? <DebouncedSearch search={search} wide={stacked} testID={`${testID}-search`} /> : null}
        {/* The button is as wide as its words, and the search keeps the room of its placeholder: where the two do not fit side by
            side — a narrow phone, a large font, a long label — the row wraps by itself, and the search has the first line. On a line
            of its own only a label longer than the phone gives way to an ellipsis; the icon and the count stay. */}
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`${panelTitle}: ${triggerLabel}${count === null ? '' : `, ${count}`}`}
          onPress={() => setOpen(true)}
          style={styles.trigger}
          pressedStyle={styles.triggerPressed}
          testID={`${testID}-open`}
        >
          <Icon name="sliders" size={theme.sizes.icon.md} color="textStrong" />
          <Text variant="button" numberOfLines={1} style={styles.triggerLabel}>
            {triggerShort ?? triggerLabel}
          </Text>
          {count === null ? (
            // The room of its two figures from the start: come with the rows, the count would move the search to a line of its own.
            <View style={{ width: lineWidth('00', theme.typography.button.fontSize * scale) }} />
          ) : (
            <Text variant="button" color="kicker" tabular style={styles.triggerCount}>
              {count}
            </Text>
          )}
        </PressableScale>
        {aside ? <View style={[styles.aside, stacked ? styles.asideEnd : null]}>{aside}</View> : null}
      </View>

      {chips.length > 0 ? (
        <View style={styles.chips}>
          {chips.map((chip) => (
            <RemovableChip
              key={chip.key}
              label={chip.count === undefined ? chip.label : `${chip.label}\u00a0· ${chip.count}`}
              accessibilityLabel={[format(removeChipLabel, { label: chip.label }), chip.count].filter((part) => part !== undefined).join(', ')}
              onPress={() => (chip.remove ? onSelect(chip.remove.key, chip.remove.value) : onRemoveChip(chip.key))}
              testID={`${testID}-chip-${chip.key}`}
            />
          ))}
        </View>
      ) : null}

      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        closeLabel={m.common.actions.close}
        title={panelTitle}
        footer={
          <View style={styles.footer}>
            {onReset && chips.length > 0 ? (
              <Button label={resetLabel} variant="outline" onPress={onReset} testID={`${testID}-reset`} />
            ) : null}
            <Button label={doneLabel} onPress={() => setOpen(false)} style={styles.done} testID={`${testID}-done`} />
          </View>
        }
        testID={`${testID}-sheet`}
      >
        <View style={styles.groups}>
          {groups.map((group) => (
            <View
              key={group.key}
              style={styles.group}
              // Several choices are check rows; one choice is a radio group.
              accessibilityRole={group.multiple ? undefined : 'radiogroup'}
              accessibilityLabel={group.legend}
            >
              <Text variant="label" color="textMuted">
                {group.legend}
              </Text>
              {group.options.map((option) => (
                <OptionRow
                  key={option.value || 'default'}
                  label={option.label}
                  count={option.count}
                  selected={isOptionActive(group, option.value)}
                  check={group.multiple === true}
                  onPress={() => {
                    for (const change of choiceChanges(group, option.value)) onSelect(change.key, change.value);
                  }}
                  testID={`${testID}-option-${group.key}-${option.value || 'any'}`}
                />
              ))}
            </View>
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

/**
 * The search field: sends the text once typing rests, at once from the search key or the clear button. On its own it is
 * the search of a list without filters; it stretches along a row, `wide` gives it the whole of one.
 */
export function DebouncedSearch({ search, wide, testID }: { search: ListToolbarSearch; wide: boolean; testID: string }) {
  const styles = useStyles();
  const theme = useTheme();
  const { scale } = useTextScale();
  const [text, setText] = useState(search.value);
  const [seen, setSeen] = useState(search.value);
  // A value set from outside (a reset, a chip) replaces what is typed.
  if (search.value !== seen) {
    setSeen(search.value);
    setText(search.value);
  }
  const onChange = useRef(search.onChange);
  useEffect(() => {
    onChange.current = search.onChange;
  });
  useEffect(() => {
    if (text === seen) return undefined;
    const timer = setTimeout(() => onChange.current(text), TOOLBAR_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, seen]);

  // The room the field asks for beside the button: its icon and the whole placeholder. What is typed does not change it.
  const { space, sizes, borders, typography } = theme;
  const room = 2 * borders.interactive + space.md + sizes.icon.md + space.sm + lineWidth(search.placeholder, typography.input.fontSize * scale) + space.xxs;
  return (
    <View style={[styles.search, { flexBasis: wide ? '100%' : Math.ceil(room) }]}>
      <TextField
        value={text}
        onChangeText={setText}
        placeholder={search.placeholder}
        accessibilityLabel={search.accessibilityLabel}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        inputStyle={styles.searchInput}
        returnKeyType="search"
        enterKeyHint="search"
        onSubmitEditing={() => search.onChange(text)}
        left={<Icon name="search" size={theme.sizes.icon.md} color="textMuted" />}
        right={
          text.length > 0 ? (
            <IconButton
              icon="close"
              variant="ghost"
              accessibilityLabel={search.clearLabel}
              onPress={() => {
                setText('');
                search.onChange('');
              }}
              style={styles.clear}
              testID={`${testID}-clear`}
            />
          ) : undefined
        }
        testID={testID}
      />
    </View>
  );
}

function OptionRow({
  label,
  count,
  selected,
  check,
  onPress,
  testID,
}: {
  label: string;
  count?: number;
  selected: boolean;
  /** A row of a `multiple` group: a checkbox, not a radio. */
  check: boolean;
  onPress: () => void;
  testID: string;
}) {
  const styles = useStyles();
  return (
    <PressableScale
      accessibilityRole={check ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      onPress={onPress}
      style={[styles.option, selected ? styles.optionSelected : null]}
      testID={testID}
    >
      <Text variant="bodyMedium" numberOfLines={1} style={styles.optionLabel}>
        {label}
      </Text>
      {count !== undefined ? (
        <Text variant="small" color="textMuted" tabular>
          {count}
        </Text>
      ) : null}
      <View style={styles.optionMark}>{selected ? <Icon name="check" size={16} color="accentSolid" /> : null}</View>
    </PressableScale>
  );
}

function RemovableChip({
  label,
  accessibilityLabel,
  onPress,
  testID,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  testID: string;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const colors = chipColors('muted', theme);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: colors.bg }]}
      testID={testID}
    >
      <Text variant="chip" numberOfLines={1} style={[styles.chipLabel, { color: colors.text }]}>
        {label}
      </Text>
      <Icon name="close" size={14} tint={colors.text} />
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.sm },
  search: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  // An empty field ends at its placeholder: the button beside it needs the rest («★ Избранные 10» on a phone of 375).
  searchInput: { paddingRight: t.space.xxs },
  // The outline button's own look (`Button variant="outline"`), drawn here so that the label alone shrinks.
  trigger: {
    flexShrink: 1,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xxs,
    minHeight: t.sizes.button,
    paddingHorizontal: t.space.md,
    borderRadius: t.radii.md,
    borderWidth: t.borders.interactive,
    borderColor: t.colors.line2,
    backgroundColor: t.colors.cardBg,
  },
  triggerPressed: { borderColor: t.colors.outlineHover },
  triggerLabel: { flexShrink: 1, minWidth: 0 },
  triggerCount: { flexShrink: 0 },
  aside: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  // Stacked under the search, the action keeps to the right edge of the row.
  asideEnd: { marginLeft: 'auto' },
  clear: { marginRight: t.space.xxs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xxs,
    minHeight: t.sizes.chip,
    maxWidth: '100%',
    paddingLeft: t.space.sm,
    paddingRight: t.space.xs,
    borderRadius: t.radii.sm,
  },
  chipLabel: { flexShrink: 1 },
  groups: { gap: t.space.lg },
  group: { gap: t.space.xxs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    minHeight: t.sizes.minTouch,
    // The label stands under its legend and the check under the «×»: only the fill goes past them.
    paddingHorizontal: t.space.md,
    marginHorizontal: -t.space.md,
    borderRadius: t.radii.md,
  },
  optionSelected: { backgroundColor: t.colors.rowSelected },
  optionLabel: { flex: 1, minWidth: 0 },
  optionMark: { width: 16, alignItems: 'center' },
  footer: { flexDirection: 'row', gap: t.space.md },
  done: { flex: 1 },
}));
