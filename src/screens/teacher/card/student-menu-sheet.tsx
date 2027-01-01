import { View } from 'react-native';

import type { ReportPeriod, StudentConsentView } from '@/api/types';
import { SheetActionRow, SheetActionSeparator } from '@/components/action-sheet';
import { useWaitText } from '@/components/retry-wait';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, CopyRow } from '@/ui';

import type { ConsentQuestion } from '../consents/consent-dialogs';
import type { CardMenuRow } from './card-screen';

export type StudentMenuAction = { kind: 'report'; period: ReportPeriod } | { kind: 'consent'; question: ConsentQuestion } | { kind: 'parentCall' } | { kind: 'star' } | { kind: 'resetPassword' } | { kind: 'deleteStudent' } | { kind: 'segment'; run: () => void };

export type StudentMenuSheetProps = {
  visible: boolean;
  student: { name: string; email: string } | null;
  /** The report actions are disabled: one is being built, or the report limit is cooling down. */
  reportsBlocked: boolean;
  /** Seconds until the report limit lets the next one through: the reason under the disabled rows; 0 — no wait. */
  reportsWaitSeconds: number;
  /** Who has answered about the AI for him; undefined — not read yet, or it did not come. */
  consent: StudentConsentView | undefined;
  /** Whether he is among the teacher's favourites (`useCardStar`): the row says what a press does; null — there is none. */
  starred?: boolean | null;
  /** «Удалить ученика»: the developer's action only (94 R5; a TEACHER gets `403 developerRightsRequired`). */
  canDelete?: boolean;
  /** The row of the segment in front: the first of the actions. */
  segmentRow?: CardMenuRow;
  onClose: () => void;
  onSelect: (action: StudentMenuAction) => void;
  /** After the exit animation: the screen opens the next sheet only now (two modals never overlap). */
  onClosed?: () => void;
};

/**
 * The "⋯" menu of the student card (docs/spec/04-teacher-students.md S3, mobile note): the login to copy, then the row of the
 * segment in front («ДЗ»: hide the staff's diagnostics while the phone is shown to the student), «Звонок родителям» — his form in
 * «Звонки», for a developer his history —, «Выключить / Включить нейросеть» and, last but the line of a deletion, «Отменить ответ родителя», both always there, grey with
 * their reason where they cannot be used (100 §6.2, 99 §6.1) —, the star of the list for a teacher — and the rows of the platform's action sheets — the three PDF reports and "reset password" (the site's «Отчёт ▾» and «⋯»).
 * Deleting a student is the developer's: since he opens the card from «Аккаунты» (94 R5) the row is there for him only,
 * last and red, under a line; the dialog confirms it. Every report row names itself («Отчёт: 30 дней»), so the rows need
 * no caption and no explanation above or under them (docs/design/glass-over-paper.md §1a, §7).
 */
export function StudentMenuSheet({ visible, student, reportsBlocked, reportsWaitSeconds, consent, starred = null, canDelete = false, segmentRow, onClose, onSelect, onClosed }: StudentMenuSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const waitText = useWaitText();
  const copy = dict.topics.widgets.copy;
  const loginLabel = dict.students.credentials.login;
  const tc = dict.consent.teacher;
  const answers = consent?.actions;
  const isOff = answers?.schoolOff != null;

  const reports: { period: ReportPeriod; label: string }[] = [
    { period: '7d', label: m.teacher.report.title7d },
    { period: '30d', label: m.teacher.report.title30d },
    { period: 'year', label: m.teacher.report.titleYear },
  ];

  return (
    <BottomSheet visible={visible} onClose={onClose} onClosed={onClosed} closeLabel={m.common.actions.close} title={student?.name} testID="student-menu-sheet">
      {student ? (
        <View style={styles.content}>
          <CopyRow
            // The soft fill of a field has no edge on the glass of a sheet: the value stands under its label, not indented.
            variant="plain"
            label={loginLabel}
            value={student.email}
            copiedLabel={copy.copied}
            copiedAnnouncement={format(copy.copiedAria, { label: loginLabel })}
            hint={m.teacher.students.copyHint}
            testID="student-menu-login"
          />

          <View accessibilityRole="menu" style={styles.actions}>
            {segmentRow ? (
              <SheetActionRow
                label={segmentRow.label}
                icon={segmentRow.icon}
                disabled={segmentRow.disabledReason !== null}
                disabledLabel={segmentRow.disabledReason ?? undefined}
                onPress={() => onSelect({ kind: 'segment', run: segmentRow.onSelect })}
                testID={segmentRow.testID}
              />
            ) : null}
            <SheetActionRow label={m.teacher.card.parentCall} icon="phone" onPress={() => onSelect({ kind: 'parentCall' })} testID="student-menu-call" />
            {/* Until the answers are read both are grey, and nothing is said of why. */}
            <SheetActionRow
              // His own «no» is in force: it is off already, and what the row does is that he cannot turn it on himself.
              label={isOff ? tc.turnOn : consent?.ai === 'off' && answers?.canTurnOff ? m.teacher.consents.forbid : tc.turnOff}
              icon={isOff ? 'sparkles' : 'close'}
              disabled={!answers || (!isOff && !answers.canTurnOff)}
              reason={answers ? tc.offReasons['parent-asked'] : undefined}
              onPress={() => onSelect({ kind: 'consent', question: isOff ? 'on' : 'off' })}
              testID="student-menu-ai"
            />
            {starred === null ? null : (
              <SheetActionRow label={starred ? m.teacher.students.removeStar : m.teacher.students.addStar} icon="star" onPress={() => onSelect({ kind: 'star' })} testID="student-menu-star" />
            )}
            {reports.map((report) => (
              <SheetActionRow
                key={report.period}
                label={report.label}
                icon="download"
                disabled={reportsBlocked}
                reason={reportsWaitSeconds > 0 ? waitText.retryIn(reportsWaitSeconds) : undefined}
                onPress={() => onSelect({ kind: 'report', period: report.period })}
                testID={`student-menu-report-${report.period}`}
              />
            ))}
            <SheetActionRow label={dict.students.passwordReset.button} icon="key" onPress={() => onSelect({ kind: 'resetPassword' })} testID="student-menu-reset" />
            {/* Far from the other row about the AI: two alike in the middle of the menu were one miss apart. */}
            <SheetActionRow
              label={tc.cancel}
              icon="undo"
              disabled={!answers?.parentAnswerId}
              reason={answers ? tc.states.notSent : undefined}
              onPress={() => onSelect({ kind: 'consent', question: 'cancel' })}
              testID="student-menu-cancel-answer"
            />
            {canDelete ? (
              <>
                <SheetActionSeparator />
                <SheetActionRow
                  label={m.teacher.students.deleteStudent}
                  icon="trash"
                  tone="danger"
                  onPress={() => onSelect({ kind: 'deleteStudent' })}
                  testID="student-menu-delete"
                />
              </>
            ) : null}
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  // Room above the copy row for its «Скопировано» pill.
  content: { gap: t.space.md, paddingTop: t.space.sm, paddingBottom: t.space.sm },
  actions: { gap: t.space.xxs },
}));
