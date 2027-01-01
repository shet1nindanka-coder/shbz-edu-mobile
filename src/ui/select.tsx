import { useEffect, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { titleFacts } from '@/domain/keep-together';
import { makeStyles, useTheme, type TextVariant } from '@/theme';

import { withErrorHint } from './a11y';
import { BottomSheet } from './bottom-sheet';
import { FactLine } from './fact-line';
import { Icon } from './icon';
import { IconButton } from './icon-button';
import { FieldShell } from './internal/field-shell';
import { easing } from './internal/motion';
import { PressableScale } from './internal/pressable-scale';
import { Text } from './text';
import { TextField } from './text-field';

export type SelectOption<T extends string | number> = {
  value: T;
  label: string;
  /** What the closed field shows of a label too long for it; the menu and a screen reader keep the whole one. */
  shortLabel?: string;
  disabled?: boolean;
};

export type SelectProps<T extends string | number> = {
  options: readonly SelectOption<T>[];
  /** Selected value; `null` shows the placeholder. */
  value: T | null;
  onChange: (value: T) => void;
  /** Shown when nothing is selected, e.g. `dict.topics.widgets.selectPlaceholder` («Выбрать»). */
  placeholder: string;
  /** Accessible name of the sheet's backdrop and close button, e.g. "Закрыть". */
  closeLabel: string;
  /** Label above the trigger; also the sheet title unless `sheetTitle` is given. */
  label?: string;
  sheetTitle?: string;
  /**
   * A field over the options that leaves those with the typed words, once there are more of them than a sheet shows at a glance
   * (`SEARCH_FROM`): a school that is a year old has 23 topics. `nothing` — no option has them.
   */
  search?: { placeholder: string; clearLabel: string; nothing: string };
  error?: string | null;
  helper?: string;
  /** Trigger size: `md` 50 (default) · `sm` 46 · `xs` 38. */
  size?: 'md' | 'sm' | 'xs';
  /** What has become of the last choice («Сохранено»): in the box, before the arrow, so that it moves nothing. The caller speaks it. */
  status?: ReactNode;
  /**
   * The sheet opened from outside too — a button that fills an empty place («Выбрать тему»), as of `DateTimeField`. Without `open` the select keeps
   * the state itself; `onOpenChange` is told either way.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  /** Required when there is no `label`. */
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

const SIZE = {
  md: { radius: 'md', text: 'bodyMedium', paddingX: 12 },
  sm: { radius: 'md', text: 'bodyMedium', paddingX: 12 },
  xs: { radius: 'md', text: 'label', paddingX: 12 },
} as const satisfies Record<string, { radius: 'select' | 'md' | 'selectXs'; text: TextVariant; paddingX: number }>;

/** More options than this are searched, when the owner has the words for it. */
const SEARCH_FROM = 8;

const searchable = (text: string) => text.toLowerCase().replace(/ё/g, 'е');
/** Every typed word is in the label, in any order. */
const hasWords = (label: string, typed: string) => {
  const text = searchable(label);
  return searchable(typed)
    .split(/\s+/)
    .every((word) => text.includes(word));
};

/**
 * Select (`ShbzSelect`): the site's trigger; the menu is a bottom sheet with 44pt option rows. The
 * selected option is tinted and ticked.
 */
export function Select<T extends string | number>({
  options,
  value,
  onChange,
  placeholder,
  closeLabel,
  label,
  sheetTitle,
  search,
  error,
  helper,
  size = 'md',
  status,
  open: openFromOutside,
  onOpenChange,
  disabled = false,
  accessibilityLabel,
  testID,
  style,
}: SelectProps<T>) {
  const theme = useTheme();
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openFromOutside ?? ownOpen;
  const setOpen = (next: boolean) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };
  const [typed, setTyped] = useState('');
  const shown = typed.trim() === '' ? options : options.filter((option) => hasWords(option.label, typed.trim()));
  const chevron = useSharedValue(0);
  const selected = options.find((option) => option.value === value) ?? null;
  const spec = SIZE[size];

  useEffect(() => {
    chevron.set(withTiming(open ? 1 : 0, { duration: reducedMotion ? 0 : theme.motion.duration.base, easing: easing('inOut') }));
  }, [open, chevron, reducedMotion, theme]);
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${chevron.get() * 180}deg` }] }));

  return (
    <FieldShell label={label} error={error} helper={helper} style={style}>
      <PressableScale
        accessibilityRole="combobox"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityValue={{ text: selected?.label ?? placeholder }}
        accessibilityHint={withErrorHint(error, undefined)}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        hitSlop={size === 'xs' ? { top: 4, bottom: 4 } : undefined}
        testID={testID}
        style={[
          styles.trigger,
          {
            height: theme.sizes.select[size],
            borderRadius: theme.radii[spec.radius],
            paddingHorizontal: spec.paddingX,
          },
          open ? styles.triggerOpen : null,
          disabled ? styles.disabled : null,
        ]}
      >
        <Text variant={spec.text} numberOfLines={1} color={selected ? 'textStrong' : 'placeholder'} style={styles.value}>
          {selected ? (selected.shortLabel ?? selected.label) : placeholder}
        </Text>
        {status}
        <Animated.View style={chevronStyle}>
          <Icon name="chevronDown" size={16} color="textMuted" />
        </Animated.View>
      </PressableScale>
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        closeLabel={closeLabel}
        title={sheetTitle ?? label}
        padded={false}
        // Two options left of twenty: the sheet stays as high as it was, and the field where it is.
        holdHeight={typed !== ''}
        onClosed={() => setTyped('')}
      >
        {search && options.length > SEARCH_FROM ? (
          <View style={styles.search}>
            <TextField
              value={typed}
              onChangeText={setTyped}
              placeholder={search.placeholder}
              accessibilityLabel={search.placeholder}
              autoCorrect={false}
              returnKeyType="search"
              left={<Icon name="search" size={theme.sizes.icon.md} color="textMuted" />}
              right={
                typed === '' ? null : (
                  <IconButton icon="close" variant="ghost" accessibilityLabel={search.clearLabel} onPress={() => setTyped('')} testID={testID ? `${testID}-find-clear` : undefined} />
                )
              }
              testID={testID ? `${testID}-find` : undefined}
            />
          </View>
        ) : null}
        <View accessibilityRole="menu" style={styles.menu}>
          {shown.length === 0 ? (
            <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" style={styles.nothing}>
              {search?.nothing}
            </Text>
          ) : null}
          {shown.map((option) => {
            const active = option.value === value;
            return (
              <PressableScale
                key={String(option.value)}
                accessibilityRole="menuitem"
                accessibilityLabel={option.label}
                accessibilityState={{ selected: active, disabled: Boolean(option.disabled) }}
                disabled={option.disabled}
                onPress={() => {
                  setOpen(false);
                  if (!active) onChange(option.value);
                }}
                scaleTo={1}
                style={[styles.option, active ? styles.optionActive : null, option.disabled ? styles.disabled : null]}
                pressedStyle={active ? null : styles.optionPressed}
              >
                {/* «Производная и исследование функций · 2 номера»: the count goes to the next line whole, and no dot is left behind. */}
                <FactLine facts={titleFacts(option.label)} variant={active ? 'bodyBold' : 'bodyStrong'} color="textStrong" style={styles.value} />
                {active ? <Icon name="check" size={20} color="textStrong" /> : null}
              </PressableScale>
            );
          })}
        </View>
      </BottomSheet>
    </FieldShell>
  );
}

const useStyles = makeStyles((t) => ({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    alignSelf: 'stretch',
    borderWidth: t.borders.interactive,
    borderColor: t.colors.inputBorder,
    backgroundColor: t.colors.inputBg,
  },
  triggerOpen: { borderColor: t.colors.inputBorderFocus, boxShadow: `0 0 0 4px ${t.colors.inputRing}` },
  value: { flex: 1, minWidth: 0 },
  // With the option's own 12 the labels stand under the sheet's title.
  menu: { paddingHorizontal: t.space.card - t.space.md, paddingTop: 4, paddingBottom: t.space.gutter, gap: 2 },
  search: { paddingHorizontal: t.space.card, paddingTop: t.space.sm, paddingBottom: t.space.xxs },
  nothing: { paddingHorizontal: t.space.md, paddingVertical: t.space.md },
  option: {
    minHeight: t.sizes.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    paddingVertical: t.space.md,
    paddingHorizontal: t.space.md,
    borderRadius: t.radii.md,
  },
  optionActive: { backgroundColor: t.colors.rowSelected },
  optionPressed: { backgroundColor: t.colors.tabHover },
  disabled: { opacity: 0.55 },
}));
