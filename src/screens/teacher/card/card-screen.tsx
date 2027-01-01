import type { ReactNode } from 'react';
import { View } from 'react-native';

import { LIST_PAGE } from '@/components/list-page';
import { makeStyles } from '@/theme';
import { Screen, type IconName } from '@/ui';

/** A row the segment in front adds to the "⋯" of the card (the review's «Скрыть диагностику на время занятия»). */
export type CardMenuRow = {
  label: string;
  icon: IconName;
  /** Why it cannot be used now; null — it can. */
  disabledReason: string | null;
  onSelect: () => void;
  testID: string;
};

/**
 * The parts of the student card every segment shares: the header (the student's name, the "⋯" menu and
 * the segments) and the banners under it (`null` when there is nothing to say). The header takes the row the segment adds to
 * the menu. `toTop` grows when the tab that is open is pressed once more (`useToTop`).
 */
export type CardChrome = { header: (menuRow?: CardMenuRow) => ReactNode; top: ReactNode | null; toTop: number };

export type CardScreenProps = {
  chrome: CardChrome;
  /** The segment's own row of the "⋯" menu. */
  menuRow?: CardMenuRow;
  /** Sticky bar under the list (the assign segment's "selected · deadline · assign" bar). */
  footer?: ReactNode;
  /**
   * The segment lays out tablet panels: the screen brings the gutters and the gap between blocks. Without
   * it the segment owns a list that pads itself (`useListPageStyle`) and runs under the dock.
   */
  panels?: boolean;
  children?: ReactNode;
};

/**
 * Frame of the student card (docs/spec/04-teacher-students.md S3): the header with the segments and one
 * segment's own content below it. Each segment is a route of its own, so each renders this frame itself.
 */
export function CardScreen({ chrome, menuRow, footer, panels = false, children }: CardScreenProps) {
  const styles = useStyles();
  return (
    <Screen
      testID="teacher-student-screen"
      header={chrome.header(menuRow)}
      footer={footer}
      scroll={false}
      padded={panels}
      maxWidth="full"
      // `Screen` ends a page with its own list in a straight cut above the dock: here the rows run under the glass, and
      // the list itself keeps the room for the last one.
      contentContainerStyle={panels ? undefined : LIST_PAGE.contentContainerStyle}
    >
      {chrome.top ? <View style={panels ? styles.top : styles.topInset}>{chrome.top}</View> : null}
      {children}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  top: { gap: t.space.sm },
  topInset: { gap: t.space.sm, paddingHorizontal: t.space.gutter, paddingBottom: t.space.md },
}));
