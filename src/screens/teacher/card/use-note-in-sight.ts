import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { useWindowDimensions, type ScrollViewInstance, type TextInputInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { useDockInset, useFloatingInset } from '@/ui';

import { offsetToShow } from './about-logic';

/** A note changed this short a while ago is still being written: she had only looked away to put the other app beside it. */
const STILL_WRITING_MS = 30_000;
/** A field that is taken off the page loses its focus with it, a moment before the page can ask. */
const BLUR_BY_LAYOUT_MS = 500;
/** The new arrangement is laid out before it is measured. */
const LAID_OUT_MS = 60;

export type NotePlace = {
  cardRef: RefObject<ViewInstance | null>;
  inputRef: RefObject<TextInputInstance | null>;
  onFocus: () => void;
  onBlur: () => void;
  onChange: () => void;
  onSelect: (selection: Caret) => void;
};
type Caret = { start: number; end: number };

/** A field that has just been mounted has its caret before the text; React Native for web hands out the element of the browser itself. */
function putCaret(input: TextInputInstance & { setSelectionRange?: (start: number, end: number) => void }, { start, end }: Caret): void {
  if (input.setSelectionRange) input.setSelectionRange(start, end);
  else input.setSelection(start, end);
}

/**
 * Keeps a note that is being written in front of its writer when the window becomes wide or narrow, or is turned: every width breaks the
 * facts over the note in another way. On a tablet the note ends the second column, in a half of its screen it is the last card of a column
 * twice as long: the page kept its offset, and the field went under the dock, with the focus lost. The page is moved until the whole card
 * stands above the dock, and the focus is given back, with the caret where it was: what was typed next had gone in front of the note, and
 * was saved (Игорь). A page on which nobody writes is left alone.
 */
export function useNoteInSight(scrollRef: RefObject<ScrollViewInstance | null>): NotePlace {
  const theme = useTheme();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const dock = useDockInset();
  const floating = useFloatingInset();
  const cardRef = useRef<ViewInstance>(null);
  const inputRef = useRef<TextInputInstance>(null);
  const writing = useRef<{ focused: boolean; blurredAt: number; changedAt: number; caret: Caret | null }>({ focused: false, blurredAt: 0, changedAt: 0, caret: null });

  const bottom = window.height - (dock > 0 ? dock : insets.bottom) - floating;
  const margin = theme.space.block;
  const show = useCallback(() => {
    const scroll = scrollRef.current;
    const card = cardRef.current;
    const content = scroll?.getInnerViewRef();
    if (!scroll || !card || !content) return;
    scroll.measureInWindow((_left, top) =>
      card.measureLayout(content, (_x, y, _width, height) => scroll.scrollTo({ y: offsetToShow({ y, height }, { top, bottom }, margin), animated: false })),
    );
  }, [scrollRef, bottom, margin]);
  const latest = useRef(show);
  useEffect(() => {
    latest.current = show;
  }, [show]);

  const { width } = window;
  const drawn = useRef(width);
  useEffect(() => {
    if (drawn.current === width) return;
    drawn.current = width;
    const now = Date.now();
    const { focused, blurredAt, changedAt, caret } = writing.current;
    const hadFocus = focused || now - blurredAt < BLUR_BY_LAYOUT_MS;
    if (!hadFocus && now - changedAt > STILL_WRITING_MS) return;
    const timer = setTimeout(() => {
      const input = inputRef.current;
      // The same field, only wider: it has kept both.
      if (hadFocus && input && !input.isFocused()) {
        input.focus();
        if (caret) putCaret(input, caret);
      }
      // After the focus: a browser brings a focused field into view in its own way.
      latest.current();
    }, LAID_OUT_MS);
    return () => clearTimeout(timer);
  }, [width]);

  return useMemo(
    () => ({
      cardRef,
      inputRef,
      onFocus: () => {
        writing.current = { ...writing.current, focused: true };
      },
      onBlur: () => {
        writing.current = { ...writing.current, focused: false, blurredAt: Date.now() };
      },
      onChange: () => {
        writing.current = { ...writing.current, changedAt: Date.now() };
      },
      onSelect: (caret) => {
        writing.current = { ...writing.current, caret };
      },
    }),
    [],
  );
}
