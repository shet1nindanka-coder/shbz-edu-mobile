import type { TheoryLibraryResponse } from '@/api/types';
import { isImageMime, isPdfMime } from '@/domain/files';
import { format, useI18n } from '@/i18n';
import { Icon, ListRow, Spinner, accessibilityLabelOf } from '@/ui';

export type TheoryTopic = TheoryLibraryResponse['topics'][number];

export type TheoryCardProps = {
  topic: TheoryTopic;
  /** PDF / image: open the in-app viewer. */
  onOpen: (topic: TheoryTopic) => void;
  /** Anything else (DOCX): download and hand the file to another app. */
  onDownload: (topic: TheoryTopic) => void;
  /** The download of this row's file is running. */
  downloading: boolean;
  /** Hairline under the row; off on the last one. */
  divider?: boolean;
  /** Tablet: this topic is shown in the panel next to the list. */
  selected?: boolean;
  /** «к занятию: ср, 30 декабря» of a topic of his nearest lesson (`lessonTopics`): which of them is his the page did not say (Вера). */
  caption?: string;
  /** The row opens something over the list; on a tablet it only selects. */
  opens?: boolean;
};

/** A file the app can show itself (the site's "Открыть"); everything else is "Скачать файл". */
export function isPreviewableTheory(mimeType: string): boolean {
  return isPdfMime(mimeType) || isImageMime(mimeType);
}

/**
 * A topic of the theory list (02 S2; layout: docs/design/glass-over-paper.md §8, §1a): one row — the title, and of a topic of the nearest
 * lesson when that is — pressed as a whole. A PDF or an image opens in the viewer, and the row has a chevron for it, as every other row of
 * theory in the app; a file the app cannot show
 * (Word) carries the "leaves the app" glyph on the right (a spinner while it downloads) and is handed to
 * another app; a screen reader hears «Скачать файл теории…».
 * SPEC-GAP: 02 S2a leaves the DOCX strategy open (Q3); the file is downloaded and handed to another app,
 * as 09 §5.2 proposes — there is nothing to preview in a viewer.
 */
export function TheoryCard({ topic, onOpen, onDownload, downloading, divider, selected, caption, opens = false }: TheoryCardProps) {
  const { m } = useI18n();
  const previewable = isPreviewableTheory(topic.theoryFile.mimeType);
  return (
    <ListRow
      title={topic.title}
      titleLines={2}
      subtitle={caption}
      chevron={opens && previewable}
      right={downloading ? <Spinner size={16} /> : previewable ? undefined : <Icon name="externalLink" size={16} color="textMuted" />}
      divider={divider}
      selected={selected}
      disabled={downloading}
      onPress={() => (previewable ? onOpen(topic) : onDownload(topic))}
      accessibilityLabel={accessibilityLabelOf([format(previewable ? m.student.theory.openAria : m.student.theory.downloadAria, { title: topic.title }), caption], '. ')}
      testID={`theory-card-${topic.id}`}
    />
  );
}
