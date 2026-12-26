// One file shown right in a page of a tablet: the theory of a topic beside the list of topics (test people, round 6: «открыть» and
// «назад» for every picture). Made of what the full-screen viewer has, without its header.
import { Image } from 'expo-image';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useI18n } from '@/i18n';
import { useFileService } from '@/services/files/file-service-context';
import { makeStyles } from '@/theme';
import { Notice, PressableScale, Spinner } from '@/ui';

import { DocumentPage } from './document-page';
import { PageMessage } from './page-message';
import type { PicturePlaceStore } from './picture-place';
import { useFileActions } from './use-file-share';
import { usePicturePlace } from './use-picture-place';
import { viewerFileKind, viewerFileName, type ViewerFile } from './viewer-file';

export type FilePaneProps = {
  file: ViewerFile;
  /** A press on a picture: the full-screen viewer, where it can be zoomed. The screen owns the navigation. */
  onOpenFull?: (file: ViewerFile) => void;
  /** Where a picture was read, kept by the page: a tablet split in two draws the pane anew (`usePicturePlace`). */
  place?: PicturePlaceStore;
  testID?: string;
};

/**
 * A picture on the whole width of the pane, scrolled inside; a PDF in the platform's own reader, or — where it has none — the page that
 * hands it to another app, as a Word file has. It takes all the room it is given and scrolls itself: it belongs into a
 * `<Panel scroll={false}>`. No name and no caption: what is shown is said by what opened it. Only this file is downloaded.
 */
export function FilePane({ file, onOpenFull, place, testID }: FilePaneProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const actions = useFileActions();
  const kind = viewerFileKind(file);
  return (
    <View testID={testID} style={styles.pane}>
      {kind === 'image' ? (
        <PanePicture key={file.id} file={file} onOpenFull={onOpenFull} place={place} testID={testID} />
      ) : (
        <DocumentPage key={file.id} file={file} kind={kind} actions={actions} />
      )}
      {actions.error ? (
        <Notice tone="error" text={actions.error} onDismiss={actions.dismissError} dismissLabel={m.common.actions.close} style={styles.notice} />
      ) : null}
    </View>
  );
}

/** A page of a notebook, until the picture says how it is: what comes under it moves once and not from nothing. */
const PAGE = 3 / 4;

function PanePicture({ file, onOpenFull, place, testID }: FilePaneProps) {
  const styles = useStyles();
  const files = useFileService();
  const { m } = useI18n();
  const [attempt, setAttempt] = useState(0);
  const [ratio, setRatio] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const { scrollRef, onLayout, onContentSizeChange, onScroll } = usePicturePlace(file.id, place);
  const source = file.localUri ? { uri: file.localUri } : files.source(file.id, 'original');
  if (failed || source.uri === '') {
    return (
      <PageMessage
        text={m.common.files.imageFailed}
        actionLabel={m.common.actions.retry}
        onAction={() => {
          setFailed(false);
          setAttempt((value) => value + 1);
        }}
      />
    );
  }
  return (
    <ScrollView
      ref={scrollRef}
      onLayout={onLayout}
      onContentSizeChange={onContentSizeChange}
      onScroll={onScroll}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      style={styles.scroll}
      testID={testID ? `${testID}-scroll` : undefined}
    >
      <PressableScale
        accessibilityRole="imagebutton"
        accessibilityLabel={viewerFileName(file, m.common.files.untitled)}
        disabled={!onOpenFull}
        onPress={() => onOpenFull?.(file)}
        scaleTo={1}
        testID={testID ? `${testID}-picture` : undefined}
      >
        <Image
          key={attempt}
          source={source}
          contentFit="contain"
          transition={150}
          accessibilityElementsHidden
          importantForAccessibility="no"
          onLoad={(event) => setRatio(event.source.height > 0 ? event.source.width / event.source.height : PAGE)}
          onError={() => setFailed(true)}
          style={[styles.picture, { aspectRatio: ratio ?? PAGE }]}
        />
      </PressableScale>
      {ratio === null ? (
        <View style={styles.loading}>
          <Spinner size={22} accessibilityLabel={m.common.states.loading} />
        </View>
      ) : null}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  pane: { flex: 1, minHeight: 0 },
  scroll: { flex: 1 },
  picture: { width: '100%' },
  loading: { position: 'absolute', top: t.space.xxl, left: 0, right: 0, alignItems: 'center', pointerEvents: 'none' },
  notice: { margin: t.space.md },
}));
