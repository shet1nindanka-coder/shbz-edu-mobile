// Full-screen file viewer — the `shared.fileViewer` screen (site: `FileFullscreenPreview`;
// docs/spec/02-student-study.md S2a, docs/spec/09-data-i18n-math.md §5.2). One file, or the photos of one
// set with a swipe pager. Images zoom and pan; a PDF is shown in-app where the platform can (iOS, web)
// and handed to another app elsewhere; DOCX is always handed off. Render it inside a route or inside
// `FileViewerModal`.
import { useEffect, useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n';
import { format } from '@/lib/i18n/format';
import { SHARE_IS_DOWNLOAD } from '@/services/files/file-actions';
import { useFileService } from '@/services/files/file-service-context';
import { makeStyles, useTheme } from '@/theme';
import { Button, IconButton, Notice, ProgressBar, Spinner, Text, accessibilityLabelOf, useAnnounce } from '@/ui';

import { FileHandOff } from './file-hand-off';
import { PdfView } from './pdf-view';
import { useDescribedFiles } from './use-described-files';
import { useFileDownload } from './use-file-download';
import { useFileActions, type FileActions } from './use-file-share';
import { fileTypeLabel, viewerFileKind, viewerFileName, type ViewerFile } from './viewer-file';
import { ZoomableImage } from './zoomable-image';

export type FileViewerProps = {
  /** One file, or the files of one set (the photos of a homework) in display order. */
  files: ViewerFile[];
  /** Which file to show first. Default 0. */
  initialIndex?: number;
  /** Header title instead of the file name (the student's theory viewer shows the topic title). */
  title?: string;
  /** What a screen reader hears in place of a `title` that leaves out what the picture shows («PDF доски, 27 дек., 16:05 · …»). */
  spokenTitle?: string;
  /**
   * Files known by id alone (a deep link, a web reload — `viewer-handoff.ts`): their name, type and size come
   * from `FileService.describe` (access checked), never from the reference passed in.
   */
  describeIds?: readonly string[];
  /**
   * The file on screen may be taken out of the set: a bin stands in the place of «скачать / поделиться». The owner asks the
   * question and removes the file; when it was the last one, he closes the viewer too.
   */
  onRemove?: (file: ViewerFile, index: number) => void;
  /** Name of the bin for a screen reader; default «Удалить фото 2 из 3». */
  removeLabel?: string;
  /**
   * One line under the picture about what stands there: why there is no bin («Фото уже у учителя»), where the student looks for it. Heard
   * with the name of the window, out of the way while the picture is zoomed. From the page that opens the viewer over itself only
   * (`FileViewerModal`), never from a URL: anybody writes those.
   */
  note?: string;
  onClose: () => void;
  testID?: string;
};

function clampIndex(index: number, count: number): number {
  return Math.min(Math.max(0, Math.floor(index) || 0), Math.max(0, count - 1));
}

export function FileViewer({ files: givenFiles, initialIndex = 0, title, spokenTitle, describeIds, onRemove, removeLabel, note, onClose, testID }: FileViewerProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { files, pendingIds, missingIds, failedIds, retry: retryDescribe } = useDescribedFiles(givenFiles, describeIds);
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { dict, m } = useI18n();
  const actions = useFileActions();
  const pager = useRef<ScrollViewInstance>(null);
  const [index, setIndex] = useState(() => clampIndex(initialIndex, files.length));
  const [zoomed, setZoomed] = useState(false);
  // The line leaves its room behind when it goes: the picture would be fitted anew in the middle of a pinch.
  const [noteRoom, setNoteRoom] = useState(0);
  // `contentOffset` is an initial position only. Native scroll views apply every CHANGE of the prop as an
  // immediate programmatic scroll (iOS sets `contentOffset`, Android calls `scrollTo`), so feeding the live
  // index back into it would yank the pager to the next page half-way through a swipe — and on Android
  // make one swipe skip a photo. Later moves go through `scrollTo` (rotation effect, `goTo`).
  const [initialOffset] = useState(() => ({ x: clampIndex(initialIndex, files.length) * window.width, y: 0 }));

  // Pages are sized from the measured body: a horizontal ScrollView does not stretch its children to its
  // own height, and on a wide web window the viewer is narrower than the window.
  const [body, setBody] = useState<{ width: number; height: number } | null>(null);
  const pageWidth = body?.width ?? window.width;
  const safeIndex = clampIndex(index, files.length);
  const current = files[safeIndex];
  const many = files.length > 1;

  // Web has no `contentOffset`, and a rotation changes the page width: put the pager back on its page.
  useEffect(() => {
    pager.current?.scrollTo({ x: safeIndex * pageWidth, animated: false });
    // Only the page width and a removed file re-align the pager; the index is moved by the user or by `goTo`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageWidth, files.length]);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (pageWidth <= 0) return;
    const next = clampIndex(Math.round(event.nativeEvent.contentOffset.x / pageWidth), files.length);
    if (next !== safeIndex) {
      setIndex(next);
      setZoomed(false);
    }
  };

  const onBodyLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (!body || Math.abs(body.width - width) >= 1 || Math.abs(body.height - height) >= 1) setBody({ width, height });
  };

  const goTo = (next: number) => {
    const target = clampIndex(next, files.length);
    pager.current?.scrollTo({ x: target * pageWidth, animated: true });
    setIndex(target);
    setZoomed(false);
  };

  if (!current) return null;

  const sharing = actions.pending?.action === 'share';
  // Nothing to share before the stored file's own type and name are known.
  const describing = pendingIds.has(current.id) || missingIds.has(current.id) || failedIds.has(current.id);
  // A deep link names files by id only: their name is not shown (viewer-handoff.ts), a neutral word is.
  const heading = title ?? viewerFileName(current, m.common.files.untitled);

  return (
    <View
      testID={testID}
      accessibilityViewIsModal
      accessibilityLabel={accessibilityLabelOf([format(dict.student.fullscreen.dialogAria, { name: spokenTitle ?? heading }), note], '. ')}
      style={styles.root}
    >
      {/* Clear of the strip about the internet: it takes the first eight points under the status bar. */}
      <View style={[styles.header, { paddingTop: insets.top + theme.space.sm }]}>
        <View style={styles.headerRow}>
          <View style={styles.titleBlock}>
            <Text variant="smallBold" numberOfLines={1} accessibilityRole="header" accessibilityLabel={spokenTitle}>
              {heading}
            </Text>
            {many ? (
              <Text variant="caption" tabular>
                {format(m.common.files.fileOf, { current: safeIndex + 1, total: files.length })}
              </Text>
            ) : null}
          </View>
          {onRemove ? (
            <IconButton
              icon="trash"
              accessibilityLabel={removeLabel ?? format(m.common.photos.removePhotoOf, { n: safeIndex + 1, total: files.length })}
              onPress={() => onRemove(current, safeIndex)}
              testID={testID ? `${testID}-remove` : undefined}
            />
          ) : sharing ? (
            <View style={styles.headerSpinner}>
              <Spinner size={18} accessibilityLabel={m.common.files.preparing} />
            </View>
          ) : (
            <IconButton
              icon={SHARE_IS_DOWNLOAD ? 'download' : 'share'}
              accessibilityLabel={SHARE_IS_DOWNLOAD ? dict.student.fullscreen.download : m.common.files.share}
              disabled={actions.pending !== null || describing}
              onPress={() => void actions.share(current)}
              testID={testID ? `${testID}-share` : undefined}
            />
          )}
          <IconButton
            icon="close"
            accessibilityLabel={dict.student.fullscreen.closeAria}
            onPress={onClose}
            testID={testID ? `${testID}-close` : undefined}
          />
        </View>
      </View>

      <View style={styles.body} onLayout={onBodyLayout}>
        {many ? (
          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            // A zoomed picture owns the horizontal drag.
            scrollEnabled={!zoomed}
            showsHorizontalScrollIndicator={false}
            contentOffset={initialOffset}
            onScroll={onScroll}
            scrollEventThrottle={16}
            bounces={false}
            overScrollMode="never"
            keyboardShouldPersistTaps="handled"
          >
            {files.map((file, fileIndex) => (
              <View key={file.id} style={{ width: pageWidth, height: body?.height ?? 0 }}>
                {/* Only the page on screen and its neighbours load anything. */}
                {Math.abs(fileIndex - safeIndex) <= 1 ? (
                  <FileViewerPage
                    file={file}
                    describing={pendingIds.has(file.id)}
                    missing={missingIds.has(file.id)}
                    describeFailed={failedIds.has(file.id) ? (failedIds.get(file.id) ?? dict.connection.offlineAny) : null}
                    onRetryDescribe={retryDescribe}
                    active={fileIndex === safeIndex}
                    actions={actions}
                    onZoomChange={fileIndex === safeIndex ? setZoomed : undefined}
                    onClose={onClose}
                  />
                ) : null}
              </View>
            ))}
          </ScrollView>
        ) : (
          <FileViewerPage
            file={current}
            describing={pendingIds.has(current.id)}
            missing={missingIds.has(current.id)}
            describeFailed={failedIds.has(current.id) ? (failedIds.get(current.id) ?? dict.connection.offlineAny) : null}
            onRetryDescribe={retryDescribe}
            active
            actions={actions}
            onZoomChange={setZoomed}
            onClose={onClose}
          />
        )}

        {many && Platform.OS === 'web' && !zoomed ? (
          <>
            {safeIndex > 0 ? (
              <IconButton
                icon="chevronLeft"
                accessibilityLabel={m.common.files.previousFile}
                onPress={() => goTo(safeIndex - 1)}
                style={[styles.arrow, styles.arrowLeft]}
              />
            ) : null}
            {safeIndex < files.length - 1 ? (
              <IconButton
                icon="chevronRight"
                accessibilityLabel={m.common.files.nextFile}
                onPress={() => goTo(safeIndex + 1)}
                style={[styles.arrow, styles.arrowRight]}
              />
            ) : null}
          </>
        ) : null}
      </View>

      {actions.error ? (
        <View style={[styles.notice, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <Notice
            tone="error"
            text={actions.error}
            onDismiss={actions.dismissError}
            dismissLabel={m.common.actions.close}
          />
        </View>
      ) : (
        <View style={{ paddingBottom: insets.bottom }}>
          {note ? (
            <View style={{ minHeight: noteRoom }} onLayout={(event) => setNoteRoom(Math.round(event.nativeEvent.layout.height))}>
              {zoomed ? null : (
                <Text variant="small" color="textMuted" align="center" style={styles.note} testID={testID ? `${testID}-note` : undefined}>
                  {note}
                </Text>
              )}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

type FileViewerPageProps = {
  file: ViewerFile;
  /** The file's stored metadata is still being read (`describeIds`): its kind of page is not known yet. */
  describing?: boolean;
  /** The file does not exist or may not be read (its description was `404 fileNotFound`). */
  missing?: boolean;
  /**
   * Its description failed without an answer (no connection, 429): the error text. The page cannot know
   * what to show (a PDF, a picture) before the stored type arrives, so it shows the error and a retry.
   */
  describeFailed?: string | null;
  onRetryDescribe?: () => void;
  active: boolean;
  actions: FileActions;
  onZoomChange?: (zoomed: boolean) => void;
  /** The way out of a page that cannot show anything (an unreadable picture). */
  onClose: () => void;
};

function FileViewerPage({
  file,
  describing,
  missing,
  describeFailed,
  onRetryDescribe,
  active,
  actions,
  onZoomChange,
  onClose,
}: FileViewerPageProps) {
  const styles = useStyles();
  const { m } = useI18n();
  // Retrying cannot help a 404: the way out is closing (the same page as an unreadable picture).
  if (missing) return <PageMessage text={m.common.errors.fileNotFound} actionLabel={m.common.actions.close} onAction={onClose} />;
  if (describeFailed && onRetryDescribe) {
    return <PageMessage text={describeFailed} actionLabel={m.common.actions.retry} onAction={onRetryDescribe} />;
  }
  if (describing) {
    return (
      <View style={[styles.page, styles.centered]}>
        <Spinner size={20} accessibilityLabel={m.common.states.loading} />
      </View>
    );
  }
  const kind = viewerFileKind(file);
  return kind === 'image' ? (
    <ImagePage file={file} active={active} onZoomChange={onZoomChange} onClose={onClose} />
  ) : (
    <DocumentPage file={file} kind={kind} actions={actions} />
  );
}

function ImagePage({
  file,
  active,
  onZoomChange,
  onClose,
}: Omit<FileViewerPageProps, 'actions' | 'describing' | 'missing' | 'describeFailed' | 'onRetryDescribe'>) {
  const styles = useStyles();
  const files = useFileService();
  const { m } = useI18n();
  // `attempt` remounts the image for a retry; the status belongs to that attempt.
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<{ attempt: number; value: 'loaded' | 'error' } | null>(null);
  const state = status !== null && status.attempt === attempt ? status.value : 'loading';
  const source = file.localUri ? { uri: file.localUri } : files.source(file.id, 'original');

  // No address at all: a missing or forbidden file, or one that is not a picture. Image components never
  // report a load or an error for an empty source (expo-image renders nothing on web, skips the request on
  // Android), so the page would spin forever. Retrying cannot help a 404: the way out is closing.
  if (source.uri === '') {
    return <PageMessage text={m.common.errors.fileNotFound} actionLabel={m.common.actions.close} onAction={onClose} />;
  }

  if (state === 'error') {
    return (
      <PageMessage
        text={m.common.files.imageFailed}
        actionLabel={m.common.actions.retry}
        onAction={() => setAttempt((value) => value + 1)}
      />
    );
  }

  return (
    <View style={styles.page}>
      <ZoomableImage
        key={attempt}
        source={source}
        accessibilityLabel={viewerFileName(file, m.common.files.untitled)}
        active={active}
        onZoomChange={onZoomChange}
        onLoad={() => setStatus({ attempt, value: 'loaded' })}
        onError={() => setStatus({ attempt, value: 'error' })}
      />
      {state === 'loading' ? (
        <View style={styles.pageOverlay}>
          <Spinner size={22} accessibilityLabel={m.common.states.loading} />
        </View>
      ) : null}
    </View>
  );
}

function DocumentPage({ file, kind, actions }: { file: ViewerFile; kind: 'pdf' | 'docx' | 'other'; actions: FileActions }) {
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

function PageMessage({ text, actionLabel, onAction }: { text: string; actionLabel: string; onAction: () => void }) {
  const styles = useStyles();
  // `role="alert"` speaks it on web; VoiceOver needs it said (iOS has no live regions).
  useAnnounce(text);
  return (
    <View style={[styles.page, styles.centered]}>
      <Text variant="small" color="textMuted" align="center" accessibilityRole="alert">
        {text}
      </Text>
      <Button variant="outline" label={actionLabel} onPress={onAction} style={styles.retry} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.cardBg },
  header: {
    backgroundColor: t.colors.cardBg,
    borderBottomWidth: t.borders.hairline,
    borderBottomColor: t.colors.rowBorder,
  },
  headerRow: {
    minHeight: t.sizes.appBar,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: t.space.gutter,
  },
  titleBlock: { flex: 1, minWidth: 0, gap: 1 },
  headerSpinner: { width: t.sizes.iconCircle, height: t.sizes.iconCircle, alignItems: 'center', justifyContent: 'center' },
  // The site's viewer body: the file sits on the soft surface.
  body: { flex: 1, backgroundColor: t.colors.softBg },
  page: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center', gap: t.space.md, padding: 24 },
  pageOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  progress: { width: '100%', maxWidth: 280, alignSelf: 'center' },
  retry: { alignSelf: 'center' },
  arrow: { position: 'absolute', top: '50%', marginTop: -t.sizes.iconCircle / 2 },
  arrowLeft: { left: 10 },
  arrowRight: { right: 10 },
  notice: { paddingHorizontal: t.space.gutter, paddingTop: 10, backgroundColor: t.colors.softBg },
  note: { paddingHorizontal: t.space.gutter, paddingVertical: t.space.sm },
}));
