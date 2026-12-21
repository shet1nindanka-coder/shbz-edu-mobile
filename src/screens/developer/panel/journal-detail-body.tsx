import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import type { JournalEntry } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { journalSectionOf } from '@/domain/journal-query';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, Chip, Text } from '@/ui';

import { costText, durationText, entrySummary, metaJson, tokensText, whoText } from './journal-logic';

export type JournalDetailBodyProps = {
  entry: JournalEntry;
  /** «История статуса» of a `progress.status` row. */
  onOpenHistory: (ref: NonNullable<JournalEntry['progressRef']>) => void;
  /** «Только этот человек»: the feed of this actor; absent when the feed already shows only him. */
  onOnlyActor?: (actorId: string) => void;
};

/**
 * Every field of one journal entry (91-sync-developer C7, 93-sync-developer C3; the site's expanded
 * `JournalEntry`): action, code, section, category, outcome, who (with «Только этот человек»), object, model, tokens, duration, cost, IP; the
 * teacher's prompt and what the AI picked for a planner row; the way into the status history of a
 * `progress.status` row; the whole error and «Все поля записи (JSON)». Time in the device zone. A field
 * with nothing to say is left out. A phone shows it in a sheet, a tablet in the panel next to the feed.
 */
export function JournalDetailBody({ entry, onOpenHistory, onOnlyActor }: JournalDetailBodyProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, locale, zone } = useI18n();
  const t = dict.planner.journal;
  const f = t.fields;
  const mono = { fontFamily: theme.fonts.mono };
  const failed = entry.outcome === 'failed';
  const tokens = tokensText(entry);
  const cost = costText(entry.costRub, locale);
  const duration = durationText(entry.durationMs, t, locale);
  const target = [entry.targetType, entry.targetLabel].filter(Boolean).join(' · ');
  // A summary that only repeats the action is left to the field «Действие» (no duplicated captions).
  const subline = [entry.progressTarget, entrySummary(entry)].filter(Boolean).join(' · ');
  const planner = entry.planner;
  const section = journalSectionOf(entry);

  return (
    <View style={styles.content}>
      {failed ? <Chip label={t.failed} tone="red" /> : null}
      {entry.error ? (
        <Text variant="body" color="redText" selectable accessibilityRole="alert" testID="journal-detail-error">
          {entry.error}
        </Text>
      ) : null}
      {subline ? (
        <Text variant="body" selectable testID="journal-detail-summary">
          {subline}
        </Text>
      ) : null}

      <Field label={f.action}>
        <Text variant="body">{entry.actionLabel ?? entry.action}</Text>
      </Field>
      <Field label={f.code}>
        <Text variant="small" selectable style={mono} testID="journal-detail-action">
          {entry.action}
        </Text>
      </Field>
      {section ? (
        <Field label={f.section}>
          <Text variant="body" testID="journal-detail-section">
            {t.sections[section]}
          </Text>
        </Field>
      ) : null}
      <View style={styles.pair}>
        <Field label={f.category} style={styles.half}>
          <Text variant="body">{t.categories[entry.category]}</Text>
        </Field>
        <Field label={f.outcome} style={styles.half}>
          <Text variant="body" color={failed ? 'redText' : 'textStrong'}>
            {failed ? t.failed : t.outcomeOk}
          </Text>
        </Field>
      </View>
      <Field label={dict.planner.journal.export.headers.when}>
        <Text variant="body" tabular testID="journal-detail-when">
          {formatInZone(entry.createdAt, 'dateTimeSeconds', locale, zone) ?? entry.createdAt}
        </Text>
      </Field>
      <Field label={f.who}>
        <Text variant="body" testID="journal-detail-who">
          {whoText(entry, t)}
        </Text>
        {entry.actorId && onOnlyActor ? (
          <Button
            label={t.onlyActor}
            variant="outline"
            size="sm"
            leftIcon="filter"
            onPress={() => entry.actorId && onOnlyActor(entry.actorId)}
            style={styles.inline}
            testID="journal-detail-only-actor"
          />
        ) : null}
      </Field>
      {target ? (
        <Field label={f.target}>
          <Text variant="body" selectable>
            {target}
          </Text>
        </Field>
      ) : null}
      {entry.model ? (
        <Field label={f.model}>
          <Text variant="body" selectable style={mono}>
            {entry.model}
          </Text>
        </Field>
      ) : null}
      {tokens !== null || cost !== null ? (
        <View style={styles.pair}>
          <Field label={f.tokens} style={styles.half}>
            <Text variant="body" tabular>
              {tokens ?? '—'}
            </Text>
          </Field>
          <Field label={f.cost} style={styles.half}>
            <Text variant="body" tabular testID="journal-detail-cost">
              {cost ?? '—'}
            </Text>
          </Field>
        </View>
      ) : null}
      {duration ? (
        <Field label={f.duration}>
          <Text variant="body" tabular>
            {duration}
          </Text>
        </Field>
      ) : null}
      {entry.clientIp ? (
        <Field label={f.ip}>
          <Text variant="body" selectable style={mono}>
            {entry.clientIp}
          </Text>
        </Field>
      ) : null}

      {planner ? (
        <Field label={t.teacherPrompt}>
          <Text variant="body" selectable color={planner.teacherNote ? 'textStrong' : 'textMuted'} testID="journal-detail-prompt">
            {planner.teacherNote ?? t.noTeacherPrompt}
          </Text>
          {planner.resultItems.length > 0 || planner.resultExtraItems.length > 0 ? (
            <Text variant="small" color="label" selectable testID="journal-detail-picked">
              {[
                planner.resultItems.length > 0 ? `${t.picked}: ${planner.resultItems.join(', ')}` : null,
                planner.resultExtraItems.length > 0 ? `${t.pickedExtra}: ${planner.resultExtraItems.join(', ')}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ) : null}
          {planner.resultSummary ? (
            <Text variant="small" color="textMuted" selectable>
              {planner.resultSummary}
            </Text>
          ) : null}
        </Field>
      ) : null}

      {entry.progressRef ? (
        <Button
          label={dict.topics.history.show}
          variant="outline"
          leftIcon="history"
          onPress={() => entry.progressRef && onOpenHistory(entry.progressRef)}
          testID="journal-detail-history"
        />
      ) : null}

      {entry.meta ? (
        <Field label={t.details}>
          <Card>
            <Text variant="small" color="label" selectable style={mono} testID="journal-detail-meta">
              {metaJson(entry.meta)}
            </Text>
          </Card>
        </Field>
      ) : null}
    </View>
  );
}

function Field({ label, style, children }: { label: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={[styles.field, style]}>
      <Text variant="small" color="textMuted">
        {label}
      </Text>
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.md },
  field: { gap: t.space.xxxs },
  pair: { flexDirection: 'row', gap: t.space.md },
  half: { flex: 1 },
  inline: { alignSelf: 'flex-start', marginTop: t.space.xxs },
}));
