import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import { RetryWaitLine } from '@/components/retry-wait';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, Dialog, IconButton, Panel, Panels, Segmented, Text, TextArea, TextField } from '@/ui';

import {
  BROADCAST_BODY_MAX,
  BROADCAST_TITLE_MAX,
  broadcastRequest,
  canSubmitBroadcast,
  loginShownIds,
  pickedStudents,
  toggleRecipient,
  type BroadcastMode,
  type BroadcastStudent,
} from './logic';
import { RecipientsSheet } from './recipients-sheet';
import { ResultLine, type PanelResult } from './result-line';
import { useRetryLock } from './use-retry-lock';

/**
 * Broadcast tab (07 §1.9 as changed by 93-sync-developer C2; layout: docs/design/glass-over-paper.md §7, §1a):
 * a notification for all students or for the chosen ones — students only, shown to them as typed. Two cards:
 * the message (two fields with one name each; `TextField` / `TextArea` show their own counter near the limit,
 * 94 R14), and the recipients — the «Всем ученикам / Выбранным» switch, the picked students, and the send
 * button that carries the number of recipients («Отправить · 10») — stacked on a phone, side by side on a
 * tablet. «Всем» asks first, as the site does; a hand-picked list sends at once. On success the texts and the
 * picked list are cleared and the mode stays (the site keeps it).
 */
export function BroadcastTab({ students }: { students: readonly BroadcastStudent[] }) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.planner.devPanel.broadcast;

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [mode, setMode] = useState<BroadcastMode>('all');
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [result, setResult] = useState<PanelResult | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const lock = useRetryLock();
  // «Далее» on the title moves to the text instead of closing the keyboard.
  const bodyRef = useRef<TextInputInstance>(null);

  const picked = pickedStudents(students, pickedIds);
  // A picked namesake keeps the login: the name alone does not say who gets the notification.
  const withLogin = loginShownIds(students, '');
  const recipients = mode === 'all' ? students.length : picked.length;

  const send = useMutation({
    mutationFn: () => api.developer.broadcast(broadcastRequest({ title, body, mode, pickedIds: picked.map((student) => student.id) })),
    onSuccess: (answer) => {
      setResult({ ok: answer.ok, message: answer.message });
      lock.lockFor(null);
      if (!answer.ok) return;
      setTitle('');
      setBody('');
      setPickedIds([]);
      // The broadcast is a journal row; recipients see it on their next notifications poll.
      void queryClient.invalidateQueries({ queryKey: qk('developer', 'getJournal') });
    },
    onError: (error) => {
      setResult({ ok: false, message: errorText(error, m.common.errors.generic) });
      lock.lockFor(error);
    },
  });

  const submit = () => {
    setConfirming(false);
    send.mutate();
  };
  // «Отправить · 10»: the button carries the number of recipients.
  const sendLabel = send.isPending ? t.sending : format(m.developer.broadcast.sendCount, { n: recipients });

  return (
    <>
      <Panels testID="panel-broadcast">
        <Panel weight={3}>
          <TextField
            label={t.titleLabel}
            value={title}
            onChangeText={setTitle}
            maxLength={BROADCAST_TITLE_MAX}
            disabled={send.isPending}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => bodyRef.current?.focus()}
            testID="broadcast-title"
          />
          <TextArea
            ref={bodyRef}
            label={t.bodyLabel}
            value={body}
            onChangeText={setBody}
            maxLength={BROADCAST_BODY_MAX}
            disabled={send.isPending}
            testID="broadcast-body"
          />
        </Panel>

        <Panel weight={2}>
          {/* The switch names itself («Всем ученикам / Выбранным»): no «Получатели» title above it. */}
          <Segmented<BroadcastMode>
            options={[
              { value: 'all', label: t.all },
              { value: 'selected', label: t.selected },
            ]}
            value={mode}
            onChange={setMode}
            accessibilityLabel={t.recipientsAria}
            disabled={send.isPending}
            fill
            testID="broadcast-mode"
          />

          {mode === 'all' ? null : (
            <View style={styles.selected}>
              {picked.length > 0 ? (
                <View style={styles.chips} accessibilityRole="list">
                  {picked.map((student) => (
                    <View key={student.id} style={styles.chip} testID={`broadcast-picked-${student.id}`}>
                      <Text variant="smallStrong" numberOfLines={1} style={styles.chipName}>
                        {student.name}
                        {withLogin.has(student.id) ? (
                          <Text variant="small" color="textMuted">
                            {` ${student.login}`}
                          </Text>
                        ) : null}
                      </Text>
                      <IconButton
                        icon="close"
                        // Quiet: a name taken off the list is put back with one press.
                        variant="ghost"
                        tint={theme.colors.textMuted}
                        accessibilityLabel={format(t.remove, { name: `${student.name}, ${student.login}` })}
                        onPress={() => setPickedIds((ids) => toggleRecipient(ids, student.id))}
                        disabled={send.isPending}
                        testID={`broadcast-remove-${student.id}`}
                      />
                    </View>
                  ))}
                </View>
              ) : null}
              <Button
                label={m.developer.broadcast.pickStudents}
                variant="outline"
                leftIcon="users"
                onPress={() => setPickerOpen(true)}
                disabled={send.isPending}
                testID="broadcast-pick"
              />
            </View>
          )}

          <View style={styles.submit}>
            <Button
              label={sendLabel}
              // The visible words first (voice control, WCAG 2.5.3), then who gets it: «Отправить · 10.
              // Уведомление получат все ученики: 10.»
              accessibilityLabel={`${sendLabel}. ${mode === 'all' ? format(t.allHint, { n: students.length }) : format(t.picked, { n: picked.length })}`}
              size="lg"
              loading={send.isPending}
              disabled={!canSubmitBroadcast(title) || lock.seconds > 0}
              // «Всем» asks first, «Выбранным» sends at once (the site, 93-sync-developer C2).
              onPress={mode === 'all' ? () => setConfirming(true) : submit}
              fullWidth
              testID="broadcast-send"
            />
            {send.isPending ? null : <ResultLine result={result} testID="broadcast-result" />}
            <RetryWaitLine seconds={lock.seconds} testID="broadcast-wait" />
          </View>
        </Panel>
      </Panels>

      <RecipientsSheet
        visible={pickerOpen}
        students={students}
        pickedIds={pickedIds}
        onToggle={(id) => setPickedIds((ids) => toggleRecipient(ids, id))}
        onClose={() => setPickerOpen(false)}
      />
      <Dialog
        visible={confirming}
        tone="default"
        title={format(t.confirmAllTitle, { n: students.length })}
        description={t.confirmAllText}
        confirmLabel={t.confirmAll}
        cancelLabel={m.common.actions.cancel}
        onConfirm={submit}
        onCancel={() => setConfirming(false)}
        testID="broadcast-confirm"
      />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  selected: { gap: t.space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  // A picked student: a neutral 36-high mark with its remove cross.
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xs,
    maxWidth: '100%',
    minHeight: t.sizes.control.sm,
    paddingLeft: t.space.md,
    paddingRight: t.space.xxs,
    borderRadius: t.radii.md,
    backgroundColor: t.colors.soft2,
  },
  chipName: { flexShrink: 1 },
  submit: { gap: t.space.sm },
}));
