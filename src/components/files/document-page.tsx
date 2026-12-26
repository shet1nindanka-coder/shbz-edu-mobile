// One document in the full-screen viewer and in a pane of a tablet's page (`FilePane`).
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { ProgressBar, Spinner, Text } from '@/ui';

import { FileHandOff } from './file-hand-off';
import { PageMessage } from './page-message';
import { PdfView } from './pdf-view';
import { useFileDownload } from './use-file-download';
import type { FileActions } from './use-file-share';
import { fileTypeLabel, viewerFileName, type ViewerFile } from './viewer-file';

export type DocumentPageProps = {
  file: ViewerFile;
  kind: 'pdf' | 'docx' | 'other';
  /** Of the owner: he shows its failure where he has room for it. */
  actions: FileActions;
};

/**
 * A document as it is shown wherever it is opened: «Загружаем…», then the PDF itself where the platform can draw it (`PdfView`), else
 * its name and the button that hands it to another app.
 */
export function DocumentPage({ file, kind, actions }: DocumentPageProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const download = useFileDownload(file);
  const opening = actions.pending?.action === 'open' && actions.pending.fileId === file.id;
  const openExternally = () => void actions.openExternally(file);

  if (download.status === 'error') {
    return (
      <PageMessage
        text={download.message ?? m.common.files.downloadFailed}
        actionLabel={m.common.actions.retry}
        onAction={download.retry}
      />
    );
  }

  if (download.status !== 'ready') {
    const progress = download.status === 'loading' ? download.progress : null;
    return (
      <View style={[styles.page, styles.centered]}>
        <Text variant="smallMedium" color="textMuted" align="center">
          {kind === 'pdf' ? dict.student.pdf.loading : m.common.files.downloading}
        </Text>
        {progress === null ? (
          <Spinner size={20} />
        ) : (
          <View style={styles.progress}>
            <ProgressBar
              value={Math.round(progress * 100)}
              transition="linear"
              accessibilityLabel={m.common.files.downloading}
            />
          </View>
        )}
      </View>
    );
  }

  if (kind === 'pdf') {
    return (
      <View style={styles.page}>
        <PdfView uri={download.uri} name={viewerFileName(file, m.common.files.untitled)} onOpenExternally={openExternally} opening={opening} />
      </View>
    );
  }

  return (
    <FileHandOff
      name={viewerFileName(file, m.common.files.untitled)}
      typeLabel={fileTypeLabel(file)}
      hint={kind === 'docx' ? m.common.files.docxHint : m.common.files.previewUnavailable}
      onOpenExternally={openExternally}
      opening={opening}
    />
  );
}

const useStyles = makeStyles((t) => ({
  page: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center', gap: t.space.md, padding: 24 },
  progress: { width: '100%', maxWidth: 280, alignSelf: 'center' },
}));
