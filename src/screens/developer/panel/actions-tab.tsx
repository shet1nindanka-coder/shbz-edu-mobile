import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { failedActionText, qk, useApi } from '@/api';
import type { PanelAction, PhotoRetentionQuestion, RetentionConfirmation } from '@/api/types';
import { RetryWaitLine } from '@/components/retry-wait';
import { keepDashes, keepEnd } from '@/domain/keep-together';
import { useI18n } from '@/i18n';
import { useHintsEnabled } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Chip, Dialog, Icon, IconTile, ListCard, ListRow, Panel, Panels, Spinner, useStatusAnnouncement } from '@/ui';

import { BudgetsBlock } from './budgets-block';
import { modelLines, PANEL_ACTION_ROWS, type ActionConfirm, type BudgetRow, type PanelActionRow } from './logic';
import { PhotoRetentionDialog } from './photo-retention-dialog';
import type { PanelResult } from './result-line';
import { useRetryLock } from './use-retry-lock';

/**
 * Actions tab (07 §1.9 as changed by 93-sync-developer C2, 94 R24; layout: docs/design/glass-over-paper.md §7,
 * §1a): the seven service actions as rows of one card, each with the site's icon. A row is the action's name;
 * what it does is a hint (shown only with hints on), and the outcome is a glyph on the right — a spinner while
 * it runs (the availability check takes a few seconds), a tick when it is done, a red «Ошибка» when it failed, with the
 * server's answer under the name either way ([MOBILE] the site shows a line under the buttons). The whole row runs the action; the photo clean-up may answer
 * with a question first (`PhotoRetentionDialog`), which is no failure. The panel data and the
 * server monitor are refreshed after every action, as the site refreshes its page. A tablet shows the AI
 * budgets next to the list: two of the actions change them.
 */
export function ActionsTab({ budgets, shown }: { budgets: readonly BudgetRow[]; shown: boolean }) {
  const styles = useStyles();
  const theme = useTheme();
  const queryClient = useQueryClient();

  const afterAction = (action: PanelAction) => {
    // «Сбросить кэши платформы» forces fresh data on every page: here that is every cached query.
    if (action === 'flush-caches') void queryClient.invalidateQueries();
    // Stats, figures, budgets and the server monitor; every action also writes a journal row.
    else void queryClient.invalidateQueries({ queryKey: qk('developer') });
  };

  const rows = PANEL_ACTION_ROWS.map((row, index) => (
    <ActionRow key={row.action} row={row} shown={shown} divider={index < PANEL_ACTION_ROWS.length - 1} onSettled={afterAction} />
  ));

  if (theme.tablet) {
    return (
      <Panels testID="panel-actions">
        <Panel weight={3} padded={false} contentStyle={styles.rows}>
          {rows}
        </Panel>
        {budgets.length > 0 ? (
          <Panel weight={2}>
            <BudgetsBlock budgets={budgets} />
          </Panel>
        ) : null}
      </Panels>
    );
  }
  return <ListCard testID="panel-actions">{rows}</ListCard>;
}

type ActionRowProps = {
  row: PanelActionRow;
  /** The tab is in front: an answer that has been read goes when it is left, a failure stays. */
  shown: boolean;
  divider: boolean;
  onSettled: (action: PanelAction) => void;
};

function ActionRow({ row, shown, divider, onSettled }: ActionRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict, m } = useI18n();
  const t = dict.planner.devPanel;
  const [result, setResult] = useState<PanelResult | null>(null);
  const [wasShown, setWasShown] = useState(shown);
  if (shown !== wasShown) {
    setWasShown(shown);
    if (!shown && result?.ok) setResult(null);
  }
  const [confirming, setConfirming] = useState(false);
  // The server's question before solution photos are deleted: nothing has been done yet.
  const [question, setQuestion] = useState<PhotoRetentionQuestion | null>(null);
  const lock = useRetryLock();
  const hints = useHintsEnabled();

  const run = useMutation({
    mutationFn: (confirmation?: RetentionConfirmation) => api.developer.runAction(row.action, confirmation),
    // `ok: false` is a normal answer here (a failed ping, AI switched off): it is shown, not thrown.
    onSuccess: (answer) => {
      setQuestion(answer.retention ?? null);
      setResult(answer.retention ? null : { ok: answer.ok, message: answer.message });
      lock.lockFor(null);
    },
    onError: (error) => {
      setQuestion(null);
      setResult({ ok: false, message: failedActionText(error, m.common.errors.generic) });
      lock.lockFor(error);
    },
    // A question changed nothing: there is nothing to read again.
    onSettled: (answer) => (answer?.retention ? undefined : onSettled(row.action)),
  });
  // The outcome is a glyph (and, for a failure, a line) that appears without moving the focus: its
  // message is spoken on both platforms.
  useStatusAnnouncement(run.isPending ? null : result?.message);

  const start = () => {
    setConfirming(false);
    run.mutate(undefined);
  };
  const confirm = row.confirm ? confirmTexts(row.confirm, m.developer.actions) : null;
  const title = t.actions[row.label];
  const description = t.actions[row.hint];
  const failed = !run.isPending && result !== null && !result.ok;
  const done = !run.isPending && result !== null && result.ok;
  // The answer stays on screen, a good one too: «Проверить подключение к ИИ» had only a tick, and what was asked is how it answered. The
  // description of the action is a hint.
  const caption = (failed || done) && result.message ? result.message : hints && !run.isPending ? description : undefined;
  // Everything the row says or stands for, for a screen reader: the name, what it does, how it went.
  const spoken = [title, description, run.isPending ? t.actionRunning : result?.message].filter(Boolean).join('. ');

  return (
    <View style={[styles.block, divider ? styles.divider : null]}>
      <ListRow
        // The block brings the card's side padding, so its hairline and the wait line share it.
        inset={0}
        left={<IconTile icon={row.icon} tone="quiet" />}
        title={keepEnd(title)}
        // The names are sentences («Разморозить зависшие проверки»): they wrap instead of ending in «…».
        titleLines={2}
        subtitle={caption && keepDashes(modelLines(caption))}
        subtitleLines={5}
        subtitleTone={failed ? 'attention' : 'muted'}
        right={
          run.isPending ? (
            <Spinner />
          ) : failed ? (
            <Chip label={dict.planner.common.error} tone="red" />
          ) : done ? (
            <Icon name="check" size={theme.sizes.icon.md} color="textStrong" />
          ) : undefined
        }
        divider={false}
        disabled={run.isPending || lock.seconds > 0}
        accessibilityLabel={spoken}
        // SPEC-GAP: the site runs all seven without asking. On a phone a stray tap is likelier, so the two
        // actions the spec names — reset budget and unfreeze — ask first (07 §1.9 phone mapping, §7 item 12).
        // The other five start on tap, as on the site.
        onPress={confirm ? () => setConfirming(true) : start}
        testID={`panel-action-${row.action}`}
      />
      <RetryWaitLine seconds={lock.seconds} style={styles.wait} testID={`panel-action-${row.action}-wait`} />
      <PhotoRetentionDialog
        question={question}
        pending={run.isPending}
        onConfirm={() => {
          if (question && !run.isPending) run.mutate({ confirmedRetentionDays: question.days });
        }}
        onCancel={() => setQuestion(null)}
        testID={`panel-action-${row.action}-retention`}
      />
      {confirm ? (
        <Dialog
          visible={confirming}
          title={confirm.title}
          description={confirm.body}
          confirmLabel={m.developer.actions.run}
          cancelLabel={m.common.actions.cancel}
          onConfirm={start}
          onCancel={() => setConfirming(false)}
          testID={`panel-action-${row.action}-confirm`}
        />
      ) : null}
    </View>
  );
}

type ActionTexts = ReturnType<typeof useI18n>['m']['developer']['actions'];

function confirmTexts(kind: ActionConfirm, t: ActionTexts): { title: string; body: string } {
  switch (kind) {
    case 'resetBudget':
      return { title: t.resetBudgetTitle, body: t.resetBudgetBody };
    case 'unfreeze':
      return { title: t.unfreezeTitle, body: t.unfreezeBody };
  }
}

const useStyles = makeStyles((t) => ({
  block: { marginHorizontal: t.space.card },
  // The hairline sits under the whole block, the wait line included.
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  wait: { paddingBottom: t.space.sm },
  // The tablet panel: rows follow each other without the panel's gap, with the padding of a list card.
  rows: { gap: 0, paddingVertical: t.space.sm },
}));
