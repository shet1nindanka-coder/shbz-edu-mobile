import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { failedActionText, isNotFoundError, qk, useApi } from '@/api';
import type { StudentPortraitStatus } from '@/api/types';
import { keepTogether } from '@/domain/keep-together';
import { pastMomentInWords } from '@/domain/lesson-when';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Card, FactLine, Skeleton, Text } from '@/ui';

import { isPortraitStale } from './about-logic';

export type AboutPortraitProps = {
  studentId: string;
  /** The AI may read about him. Without it the summary that is there stays, and a new one is not written (100 R38). */
  aiConsent: boolean;
  portrait: StudentPortraitStatus;
  /** The overview says the summary is missing or stale: ask for a new one when the segment opens. */
  needsRefresh: boolean;
  /** The latest mark or work of the student (`latestChange`). */
  changedAt: string | null;
  now: number;
};

/** The site's `POLL_INTERVAL_MS` / `MAX_POLLS`: a summary is "being written" for three minutes at most. */
export const PORTRAIT_POLL_MS = 3000;
export const PORTRAIT_MAX_POLLS = 70;

/**
 * «Коротко от ИИ» (the site's `StudentPortraitCard`): three short paragraphs the model writes from the facts
 * below. It fills itself: the overview says the summary is missing or stale, the card asks for one ONCE when
 * the segment opens and polls while it is being written. The request goes from here, not from the overview
 * read — opening the list must not start the model. «Обновить» writes it again at once: the summary is rewritten once a day at most, and
 * one that is older than the last mark says so, or its words argue with the figures beside it (Игорь). A failed automatic
 * request stays silent (the facts are there without the summary); a failed «Обновить» says why. Without a consent it is grey, with the reason
 * under it.
 */
export function AboutPortrait({ studentId, aiConsent, portrait, needsRefresh, changedAt, now }: AboutPortraitProps) {
  const styles = useStyles();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.students.about.portrait;

  const [text, setText] = useState(portrait.portrait);
  const [writtenAt, setWrittenAt] = useState(portrait.updatedAt);
  // The summary is requested right after the segment opens — say so from the first frame.
  const [pending, setPending] = useState(needsRefresh || portrait.pending);
  const [error, setError] = useState<string | null>(portrait.failed && !needsRefresh ? t.failed : null);
  const requested = useRef(false);

  /** Sends the request; the caller has already shown «ИИ пишет резюме…». */
  const send = useCallback(
    async (force: boolean) => {
      try {
        const result = await api.teacherStudents.requestStudentPortrait(studentId, force || undefined);
        // The server found the summary fresh: there is nothing to wait for.
        if (!result.pending) setPending(false);
      } catch (cause) {
        setPending(false);
        if (force) setError(failedActionText(cause, t.failed));
      }
    },
    [api, studentId, t.failed],
  );

  useEffect(() => {
    // One automatic request per opening of the segment.
    if (!needsRefresh || requested.current) return;
    requested.current = true;
    void send(false);
  }, [needsRefresh, send]);

  useEffect(() => {
    if (!pending) return;
    let cancelled = false;
    let polls = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      polls += 1;
      try {
        const status = await api.teacherStudents.getStudentPortrait(studentId);
        if (cancelled) return;
        if (!status.pending) {
          setText(status.portrait);
          setWrittenAt(status.updatedAt);
          setError(status.failed ? t.failed : null);
          setPending(false);
          // The overview read carries the portrait too: the next opening starts from the new one.
          void queryClient.invalidateQueries({
            queryKey: qk('teacherStudents', 'getStudentOverview', studentId),
          });
          return;
        }
      } catch (cause) {
        if (cancelled) return;
        // The student is gone (the card's own read shows that) — polling on is pointless.
        if (isNotFoundError(cause)) {
          setPending(false);
          return;
        }
        // The network blinked: try again on the next step.
      }
      if (polls >= PORTRAIT_MAX_POLLS) {
        setPending(false);
        setError(t.failed);
        return;
      }
      timer = setTimeout(() => void poll(), PORTRAIT_POLL_MS);
    };
    timer = setTimeout(() => void poll(), PORTRAIT_POLL_MS);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [pending, api, studentId, queryClient, t.failed]);

  const refresh = () => {
    setError(null);
    setPending(true);
    void send(true);
  };

  const updated = writtenAt && !pending ? format(t.updated, { date: pastMomentInWords(writtenAt, now, locale, dict.planner.common.days, zone) }) : null;
  const stale = isPortraitStale(writtenAt, changedAt) ? m.teacher.card.portraitStale : null;

  return (
    <Card testID="about-portrait">
      <View style={styles.body}>
        <View style={styles.head}>
          <View style={styles.titles}>
            <Text variant="sectionTitle" accessibilityRole="header">
              {t.title}
            </Text>
            {updated ? (
              <FactLine facts={[keepTogether(updated), stale]} accessibilityLabel={[updated, stale].filter(Boolean).join(' · ')} testID="about-portrait-updated" />
            ) : null}
          </View>
          <Button
            label={pending ? t.writing : t.refresh}
            leftIcon="refresh"
            size="sm"
            variant="outline"
            loading={pending}
            disabled={pending || !aiConsent}
            onPress={refresh}
            testID="about-portrait-refresh"
          />
        </View>
        {text ? (
          <Text variant="body" style={pending ? styles.stale : undefined} testID="about-portrait-text">
            {text}
          </Text>
        ) : pending ? (
          // The button already says «ИИ пишет резюме…» (no second caption): the text's place shimmers, and
          // the words stay for a screen reader.
          <View
            accessible
            accessibilityLabel={t.writing}
            accessibilityLiveRegion="polite"
            style={styles.writing}
            testID="about-portrait-empty"
          >
            <Skeleton index={0} />
            <Skeleton index={1} width="70%" />
          </View>
        ) : (
          <Text variant="body" color="textMuted" accessibilityLiveRegion="polite" testID="about-portrait-empty">
            {t.empty}
          </Text>
        )}
        {!aiConsent ? (
          // Why it is grey is no hint. A «no» that came while it was being written says the same, once.
          <Text variant="small" color="textMuted" testID="about-portrait-no-consent">
            {t.noConsent}
          </Text>
        ) : error ? (
          <Text variant="smallMedium" color="redText" accessibilityLiveRegion="polite" testID="about-portrait-error">
            {error}
          </Text>
        ) : null}
        {aiConsent ? (
          <Hint>
            <Text variant="small" color="textMuted">
              {t.hint}
            </Text>
          </Hint>
        ) : null}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: t.space.md,
    flexWrap: 'wrap',
  },
  body: { gap: t.space.sm },
  titles: { flex: 1, minWidth: 160, gap: t.space.xxxs },
  stale: { opacity: 0.6 },
  writing: { gap: t.space.xs, paddingVertical: t.space.xxxs },
}));
