import { useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { AccessibilityInfo, Platform, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { ActionSheet } from '@/components/action-sheet';
import { useI18n } from '@/i18n';
import type { LegalDocument } from '@/lib/legal/types';
import { useTheme } from '@/theme';
import { IconButton, type IconButtonVariant } from '@/ui';

import { sectionTitle } from './legal-document-view';
import { legalTypography } from './legal-typography';

/**
 * «Разделы» of a legal document: nine screens of text, and the one question — how long are the photos kept — somewhere among them (round 9). One button
 * beside the title opens the list of the document's own sections, a press scrolls there. `scrollRef` — the scroller the document lies in; `sheet` is drawn
 * beside `<Screen>`. A document of one section has no button.
 */
export function useLegalSections(
  document: LegalDocument | null,
  scrollRef: RefObject<ScrollViewInstance | null>,
  variant?: IconButtonVariant,
): { button: ReactNode; sheet: ReactNode; sectionRef: (index: number) => Ref<ViewInstance> } {
  const { m } = useI18n();
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const places = useRef(new Map<number, ViewInstance>());
  const t = m.common.legal;

  const sectionRef = (index: number) => (place: ViewInstance | null) => {
    if (place) places.current.set(index, place);
    else places.current.delete(index);
  };
  const goTo = (index: number) => {
    const scroll = scrollRef.current;
    const content = scroll?.getInnerViewRef();
    const place = places.current.get(index);
    if (!scroll || !content || !place) return;
    place.measureLayout(content, (_left, top) => scroll.scrollTo({ y: Math.max(0, top - theme.space.sm), animated: !reducedMotion }));
    // A screen reader goes along, or it would read on from where it was.
    if (Platform.OS !== 'web') AccessibilityInfo.sendAccessibilityEvent(place, 'focus');
  };

  const sections = document?.sections ?? [];
  if (!document || sections.length < 2) return { button: null, sheet: null, sectionRef };
  return {
    sectionRef,
    button: <IconButton icon="list" variant={variant} accessibilityLabel={t.sections} onPress={() => setOpen(true)} testID="legal-sections" />,
    sheet: (
      <ActionSheet
        visible={open}
        title={t.sections}
        actions={sections.map((section, index) => ({ key: section.title, label: legalTypography(sectionTitle(document, index)), onPress: () => goTo(index) }))}
        onClose={() => setOpen(false)}
        testID="legal-sections-sheet"
      />
    ),
  };
}
