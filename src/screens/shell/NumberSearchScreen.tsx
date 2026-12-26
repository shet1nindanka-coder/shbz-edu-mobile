import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorText, qk } from '@/api';
import type { NumberSuggestion, StudentNumberDetailResponse } from '@/api/types';
import { keepEnd } from '@/domain/keep-together';
import { useI18n } from '@/i18n';
import { useAppNavigation, useStillHere } from '@/navigation';
import { numberFindTarget } from '@/navigation/targets';
import { useCurrentUser } from '@/providers';
import { useIsOnline } from '@/services/network';
import { makeStyles, useTheme } from '@/theme';
import { Enter, Icon, IconButton, MAX_FONT_SCALE, Spinner, SurfaceScope, Text, useAnnounce, useWindowContentTop } from '@/ui';

import { openedNumbers, suggestView } from './number-search/logic';
import { SuggestionRow } from './number-search/suggestion-row';
import { useNumberSuggest } from './number-search/use-number-suggest';

/** The window of a wide screen (99 R2), as wide as the site's. */
const TABLET_WIDTH = 580;
const TABLET_TOP = 96;

/**
 * `shell.numberSearch` (99 §7.1; docs/design/glass-over-paper.md §5): the search window over the dimmed page, opened by the round
 * search button of a header. It hangs at the top — the keyboard is below it — and is one large line to type in, without a frame,
 * a ring or an arrow (owner 23.12.2026: the small framed field looked like any other), with up to six numbers under it while one
 * types: the typed digits strong, the rest muted, the topic, the level. «Найти» of the keyboard opens the first found one;
 * numbers only close to the typed one are opened by a tap alone. The number opens on the card of the current role.
 *
 * A failure says its own text in place of the rows — the user must not think that the number was wrong (95-sync-shell §2.9). Without a
 * connection it is not a failure: a student finds the numbers he has opened before, and everybody is told that the rest comes by
 * itself. A student is told what a number looks like until he types.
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
  // A search the user closed (×, back) is abandoned: its answer must not open a number over whatever they went to, nor pop
  // an overlay they opened since (`navigateTo` closes the overlay on top).
  const stillHere = useStillHere();
  const left = useRef(false);

  const open = (item: NumberSuggestion) => {
    if (left.current || !stillHere()) return;
    const target = numberFindTarget(item, user.role);
    if (target) left.current = navigation.open(target);
  };
  const { typed, letters, onChangeText, answer, failure, finding, find } = useNumberSuggest(open);

  // Nothing has answered these digits, and nothing can now: the read asks again by itself with the connection.
  const offline = !online && typed !== '' && answer?.query !== typed;
  const opened = offline && user.role === 'STUDENT' ? openedNumbers(detailsOf(queryClient), typed) : [];
  const offlineText = !offline ? null : opened.length > 0 ? m.shell.numberSearch.offlineOpened : m.shell.numberSearch.offlineWaits;
  const view = answer && !failure && !offline ? suggestView(answer, t) : null;
  const failureText = failure && !offline ? errorText(failure.error, dict.connection.serverFailed) : null;
  const rows = view?.rows ?? opened;
  // Not a hint: without a homework a beginner knows no number at all. With digits in the field it taught what he had done already.
  // Letters have their own answer, «Только цифры», and one is enough.
  const formatText = typed !== '' || letters ? null : user.role === 'STUDENT' ? t.studentFormat : null;
  // iOS has no live regions.
  useAnnounce([letters ? t.digitsOnly : null, failureText ?? offlineText ?? view?.note].filter(Boolean).join(' '));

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
                  onSubmitEditing={() => (opened[0] ? open(opened[0]) : find())}
                  // «Найти» that finds nothing leaves the keyboard: the number is corrected right away.
                  submitBehavior="submit"
                  autoFocus
                  accessibilityLabel={t.aria}
                  placeholder={t.placeholder}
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
                      {t.digitsOnly}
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
                    <Text variant="small" color="textMuted" tabular accessibilityLiveRegion="polite" style={styles.note} testID="number-search-none">
                      {view.note}
                    </Text>
                  ) : null}
                  {rows.length > 0 ? (
                    <View accessibilityRole="list" accessibilityLabel={view?.near ? t.nearAria : t.resultsAria} testID={view?.near ? 'number-search-near' : 'number-search-results'}>
                      {rows.map((item, index) => (
                        <SuggestionRow key={item.number} item={item} typed={typed} divider={offline || (view !== null && view.more !== null) || index < rows.length - 1} onPress={open} />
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

/** The pages of numbers the phone keeps. */
function detailsOf(queryClient: QueryClient): StudentNumberDetailResponse[] {
  return queryClient.getQueriesData<StudentNumberDetailResponse>({ queryKey: qk('studentStudy', 'getNumberDetail') }).flatMap(([, detail]) => detail ?? []);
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
