// The one component that shows a problem statement or an answer (`conditionLatex` / `answerLatex`) —
// the app's `LatexAnswerPreview`. Pipeline: parse (pure) → no math: native text; math: KaTeX HTML built
// in JS and shown by `MathView` (WebView on native, DOM on web). docs/spec/09-data-i18n-math.md §4.
import { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useI18n } from '@/i18n';
import { useViewerRole } from '@/providers/session-provider';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

import { buildMathDocument, estimateMathHeight } from './math-html';
import { clampFontScale, MATH_CARD_PADDING, MATH_SIZES, type MathSize } from './math-metrics';
import { MathText } from './math-text';
import { MathView } from './math-view';

export type MathContentProps = {
  /** Raw `conditionLatex` / `answerLatex`: UTF-8 text with `$…$`, `$$…$$` and `\[…\]` formulas. */
  value: string;
  /** `card` (default) — the site's soft surface with padding; `bare` — content only. */
  variant?: 'card' | 'bare';
  /** `large` — 20 on a line of 36, text and formulas alike: a statement that is read from a distance. Default `normal`, 15 / 28. */
  size?: MathSize;
  /** Collapse to this many text lines (list rows). The content is cut, not scrolled. */
  maxCollapsedLines?: number;
  /**
   * The line «Формула записана с ошибкой» under a statement with a formula nobody can read; a student is told that the mistake is not
   * his. Off in the developer's editor, which names the broken formulas itself. `calm` — where there is nothing to ask the teacher about
   * (the number is counted, or nobody has set it): a student reads the same without «Спроси учителя»; for the staff it is `true`.
   */
  brokenNote?: boolean | 'calm';
  testID?: string;
};

/**
 * Renders nothing for an empty value, exactly like the site. A formula with a typo is shown as its source («\\frac{1}{x»), and
 * one line [MOBILE] says that this is a mistake in the task and not a sign to be learnt: the student asks about it, the teacher
 * sees it before the lesson. Under the statement of a homework stands the verdict of the student's own work, and Илья read «Формула
 * записана с ошибкой» as said of his photo: to him it says whose the mistake is.
 */
export function MathContent({ value, variant = 'card', size = 'normal', maxCollapsedLines, brokenNote = true, testID }: MathContentProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const student = useViewerRole() === 'STUDENT';
  const window = useWindowDimensions();
  const fontScale = clampFontScale(window.fontScale);
  const document = useMemo(() => buildMathDocument(value), [value]);
  const metrics = MATH_SIZES[size];
  const vars = useMemo(
    () =>
      size === 'normal'
        ? undefined
        : {
            '--mc-font-size': `${Math.round(metrics.fontSize * fontScale * 100) / 100}px`,
            '--mc-line-height': String(metrics.lineHeight / metrics.fontSize),
          },
    [size, metrics, fontScale],
  );

  if (document.blocks.length === 0) return null;

  const lineHeight = metrics.lineHeight * fontScale;
  const maxHeight = maxCollapsedLines && maxCollapsedLines > 0 ? Math.round(maxCollapsedLines * lineHeight) : null;
  // Screen readers get the source: typeset KaTeX is a pile of positioned glyphs.
  const label = value.trim();

  // The real width is only known after layout; the window width is close enough for a skeleton.
  const estimate = document.hasMath ? estimateMathHeight(document.blocks, window.width - 64, lineHeight, metrics.fontSize) : 0;

  const content = document.hasMath ? (
    <MathView
      html={document.html}
      // The identity of the content for the height cache and the line breaks: the same text in another size is another height.
      value={size === 'normal' ? value : `${size}:${value}`}
      estimatedHeight={maxHeight === null ? estimate : Math.min(maxHeight, estimate)}
      maxHeight={maxHeight}
      fontScale={fontScale}
      accessibilityLabel={label}
      vars={vars}
      testID={variant === 'bare' ? testID : undefined}
    />
  ) : (
    <MathText
      blocks={document.blocks}
      maxLines={maxCollapsedLines && maxCollapsedLines > 0 ? maxCollapsedLines : undefined}
      maxHeight={maxHeight}
      size={size}
      accessibilityLabel={label}
      testID={variant === 'bare' ? testID : undefined}
    />
  );

  const note =
    brokenNote && document.broken ? (
      <Text variant="small" color={student ? 'label' : 'textMuted'} testID={testID ? `${testID}-broken` : undefined}>
        {!student ? m.common.math.brokenFormula : brokenNote === 'calm' ? m.common.math.brokenFormulaCalm : m.common.math.brokenFormulaStudent}
      </Text>
    ) : null;

  if (variant === 'bare') {
    return note ? (
      <View style={styles.noted}>
        {content}
        {note}
      </View>
    ) : (
      content
    );
  }
  return (
    <View testID={testID} style={styles.card}>
      {content}
      {note}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // `rounded-2xl bg-[--theme-surface-soft] px-3 py-3` of the site; no hairline.
  card: {
    alignSelf: 'stretch',
    borderRadius: t.radii.lg,
    backgroundColor: t.colors.softBg,
    padding: MATH_CARD_PADDING,
    gap: t.space.xs,
  },
  noted: { alignSelf: 'stretch', gap: t.space.xs },
}));
