import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorText } from '@/api';
import type { NumberSuggestion } from '@/api/types';
import { keepEnd } from '@/domain/keep-together';
import { normalizeHomeworkNumber } from '@/domain/numbers';
import { useI18n } from '@/i18n';
import { useAppNavigation, useStillHere } from '@/navigation';
import { numberFindTarget } from '@/navigation/targets';
import { useCurrentUser } from '@/providers';
import { useIsOnline } from '@/services/network';
import { makeStyles, useTheme } from '@/theme';
import { Enter, Icon, IconButton, MAX_FONT_SCALE, Spinner, SurfaceScope, Text, useAnnounce, useWindowContentTop } from '@/ui';

import { keepSearch, lastSearch } from './number-search/last-search';
import { numberToOpen, openedBank, openedNumbers, suggestView } from './number-search/logic';
import { SuggestionRow } from './number-search/suggestion-row';
import { useNumberBank } from './number-search/use-number-bank';
import { useNumberSuggest } from './number-search/use-number-suggest';

/** The window of a wide screen (99 R2), as wide as the site's. */
const TABLET_WIDTH = 580;
const TABLET_TOP = 96;

/**
 * `shell.numberSearch` (99 §7.1; docs/design/glass-over-paper.md §5): the search window over the dimmed page, opened by the round
 * search button of a header. It hangs at the top — the keyboard is below it — and is one large line to type in, without a frame,
 * a ring or an arrow (owner 23.12.2026: the small framed field looked like any other), with up to six numbers under it while one
 * types — and up to four that END with the digits, or those alone when nothing begins with them —: the typed digits strong, the rest muted, the topic, the level, a student's own
 * mark. «Найти» of the keyboard opens the typed number or the only one there is; when it is not there the panel says so, and the others are
 * opened by a tap alone (`number-search/logic`). The number opens on the card of the current role.
 *
 * Over the page of the number it has opened itself the search goes on: the field has the digits it was found by, selected, with their
 * rows, and the next number takes the place of that page — «Назад» leads to where the first search was opened.
 *
 * A failure says its own text in place of the rows — the user must not think that the number was wrong (95-sync-shell §2.9). Without a
 * connection it is not a failure: a student finds the numbers he has opened before, and everybody is told that the rest comes by
 * itself. A student is told what to type until he does.
 */
export function NumberSearchScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const contentTop = useWindowContentTop();
  const { dict, m } = useI18n();
  const t = dict.numberSearch;
  const queryClient = useQueryClient();
  const online = useIsOnline();
  const user = useCurrentUser();
  const navigation = useAppNavigation();
  const { bank, marks, opened } = useNumberBank();
  // A search the user closed (×, back) is abandoned: its answer must not open a number over whatever they went to, nor pop
  // an overlay they opened since (`navigateTo` closes the overlay on top).
  const stillHere = useStillHere();
  const left = useRef(false);
  // The last search, when its number is the page under this window.
  const [goesOn] = useState(() => {
    const last = lastSearch(queryClient);
    return last && navigation.isUnderSheet(last.target) ? last : null;
  });

  const { typed, letters, onChangeText, answer, failure, finding, missed, find } = useNumberSuggest({ start: goesOn?.digits, bank, onFound: open });
  function open(item: NumberSuggestion) {
    if (left.current || !stillHere()) return;
    const target = numberFindTarget(item, user.role);
    if (!target) return;
    left.current = goesOn ? navigation.openInPlace(target) : navigation.open(target);
    if (left.current) keepSearch(queryClient, { digits: typed, target });
  }

  // Nothing has answered these digits, and nothing can now: the read asks again by itself with the connection.
  const offline = !online && typed !== '' && answer?.query !== typed;
  const isStudent = user.role === 'STUDENT';
  const copy = isStudent ? m.shell.numberSearch : { ...m.shell.numberSearch, moreEnding: m.shell.numberSearch.moreEndingStaff };
  const inPhone = offline && isStudent ? openedNumbers(opened, typed) : null;
  const phoneBank = inPhone ? openedBank(opened) : bank;
  const phoneRows = inPhone ? suggestView(inPhone, phoneBank, false, t, copy).rows : [];
  const offlineText = !offline ? null : phoneRows.length > 0 ? copy.offlineOpened : copy.offlineWaits;
  const view = answer && !failure && !offline ? suggestView(answer, bank, missed, t, copy) : null;
  const failureText = failure && !offline ? errorText(failure.error, dict.connection.serverFailed) : null;
  const rows = view?.rows ?? phoneRows;
  // Not a hint: a beginner knows no number at all. With digits in the field it taught what he had done already.
  // Letters have their own answer, «Только цифры», and one is enough.
  const formatText = typed !== '' || letters || !isStudent ? null : copy.start;
  // Of what the number is: «Найти номер» was the place of a phone number for two pupils (Алиса, Мария, round 8). The staff has the site's words.
  const digitsOnly = isStudent ? copy.digitsOnly : t.digitsOnly;
  // iOS has no live regions.
  useAnnounce([letters ? digitsOnly : null, failureText ?? offlineText ?? view?.note].filter(Boolean).join(' '));

  return (
    <View testID="number-search-screen" style={styles.layer}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.close} focusable={false} onPress={navigation.back} style={styles.backdrop} />
      {/* The keyboard takes the bottom of this box: the panel is never higher than what is left, and its list scrolls inside. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
        keyboardVerticalOffset={contentTop}
        style={[styles.room, { paddingTop: insets.top + (theme.tablet ? TABLET_TOP : theme.space.sm) }]}
      >
        <Enter offset={-theme.space.sm} style={[styles.panel, theme.shadows.popover]}>
          <View accessibilityViewIsModal style={styles.content}>
            <SurfaceScope>
              <View style={styles.field}>
                {finding ? (
                  <Spinner size={theme.sizes.icon.lg} color="textMuted" />
                ) : (
                  <Icon name="search" size={theme.sizes.icon.lg} color="textMuted" />
                )}
                <TextInput
                  value={typed}
                  onChangeText={onChangeText}
                  onSubmitEditing={() => {
                    const found = inPhone && numberToOpen(inPhone, phoneBank);
                    if (found) open(found);
                    else find();
                  }}
                  // «Найти» that finds nothing leaves the keyboard: the number is corrected right away.
                  submitBehavior="submit"
                  autoFocus
                  // The digits of the last search: a new one takes their place.
                  selectTextOnFocus={goesOn !== null}
                  accessibilityLabel={t.aria}
                  placeholder={isStudent ? copy.placeholder : t.placeholder}
                  placeholderTextColor={theme.colors.placeholder}
                  selectionColor={theme.colors.accentSolid}
                  cursorColor={theme.colors.accentSolid}
                  keyboardAppearance={theme.dark ? 'dark' : 'light'}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  returnKeyType="search"
                  enterKeyHint="search"
                  autoCorrect={false}
                  autoComplete="off"
                  // Same cap as `Text`: the line has a fixed height.
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.input, typed === '' ? styles.placeholder : null]}
                  testID="number-search-input"
                />
                <IconButton icon="close" accessibilityLabel={t.close} onPress={navigation.back} testID="number-search-close" />
              </View>
              {letters || view || failureText || formatText || offlineText ? (
                <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false} testID="number-search-body">
                  {letters ? (
                    <Text variant="small" color="textStrong" accessibilityLiveRegion="polite" style={styles.note} testID="number-search-letters">
                      {digitsOnly}
                    </Text>
                  ) : null}
                  {failureText ? (
                    <Text variant="small" color="redText" accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.note} testID="number-search-error">
                      {failureText}
                    </Text>
                  ) : null}
                  {formatText ? (
                    <Text variant="small" color="textMuted" style={styles.note} testID="number-search-format">
                      {formatText}
                    </Text>
                  ) : null}
                  {view?.note ? (
                    <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" style={styles.note} testID="number-search-none">
                      {view.note}
                    </Text>
                  ) : null}
                  {rows.length > 0 ? (
                    <View accessibilityRole="list" accessibilityLabel={view?.near ? t.nearAria : t.resultsAria} testID={view?.near ? 'number-search-near' : 'number-search-results'}>
                      {rows.map((item, index) => (
                        <SuggestionRow
                          key={item.number}
                          item={item}
                          typed={typed}
                          mark={marks.get(normalizeHomeworkNumber(item.number))}
                          divider={offline || (view !== null && view.more !== null) || index < rows.length - 1}
                          onPress={open}
                        />
                      ))}
                    </View>
                  ) : null}
                  {offlineText ? (
                    <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" style={styles.note} testID="number-search-offline">
                      {keepEnd(offlineText)}
                    </Text>
                  ) : null}
                  {view?.more ? (
                    // Not a hint: without it six numbers read as «это все».
                    <Text variant="small" color="textMuted" style={styles.note} testID="number-search-more">
                      {view.more}
                    </Text>
                  ) : null}
                </ScrollView>
              ) : null}
            </SurfaceScope>
          </View>
        </Enter>
      </KeyboardAvoidingView>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  layer: { flex: 1 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: t.colors.overlay },
  // The gutter sits here, not on the panel: `width: '100%'` with a margin ran the panel edge to edge on a phone. A tap beside
  // the panel falls through to the backdrop.
  room: { flex: 1, paddingHorizontal: t.space.gutter, paddingBottom: t.space.sm, pointerEvents: 'box-none' },
  panel: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: TABLET_WIDTH,
    flexShrink: 1,
    borderRadius: t.radii.xl,
    borderWidth: t.borders.hairline,
    borderColor: t.colors.cardBorder,
    backgroundColor: t.colors.cardBg,
  },
  // The rows end at the round corners, the shadow of the panel does not.
  content: { flexShrink: 1, borderRadius: t.radii.xl, overflow: 'hidden' },
  field: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingLeft: t.space.lg, paddingRight: t.space.sm, paddingVertical: t.space.xxs },
  input: {
    ...t.typography.sectionTitle,
    // A fixed line box misaligns the caret in a single-line input.
    lineHeight: undefined,
    fontVariant: ['tabular-nums'],
    flex: 1,
    minWidth: 0,
    height: t.sizes.control.lg,
    paddingVertical: 0,
    paddingHorizontal: 0,
    color: t.colors.textStrong,
    // No browser focus ring (see `text-field.tsx`): width 0 alone does not hide `outline-style: auto`.
    outlineWidth: 0,
    outlineStyle: 'solid',
  },
  // Bold is what was typed: the placeholder in it reads as a value.
  placeholder: { fontFamily: t.typography.input.fontFamily },
  body: { flexGrow: 0, flexShrink: 1, borderTopWidth: t.borders.hairline, borderTopColor: t.colors.rowBorder },
  note: { paddingHorizontal: t.space.lg, paddingVertical: t.space.md },
}));
