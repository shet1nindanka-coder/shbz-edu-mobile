import { View } from 'react-native';

import type { ReportPeriod } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, CopyRow, Icon, ListRow } from '@/ui';

export type StudentMenuAction = { kind: 'report'; period: ReportPeriod } | { kind: 'resetPassword' } | { kind: 'deleteStudent' };

export type StudentMenuSheetProps = {
  visible: boolean;
  student: { name: string; email: string } | null;
  /** The report actions are disabled: one is being built, or the report limit is cooling down. */
  reportsBlocked: boolean;
  /** «Удалить ученика»: the developer's action only (94 R5; a TEACHER gets `403 developerRightsRequired`). */
  canDelete?: boolean;
  onClose: () => void;
  onSelect: (action: StudentMenuAction) => void;
  /** After the exit animation: the screen opens the next sheet only now (two modals never overlap). */
  onClosed?: () => void;
};

/**
 * The "⋯" menu of the student card (docs/spec/04-teacher-students.md S3, mobile note): the login to copy,
 * the three PDF reports and "reset password" as menu rows (the site's «Отчёт ▾» and «⋯»). Deleting a student
 * is the developer's: since he opens the card from «Аккаунты» (94 R5) the row is there for him only, last, with
 * the danger tint on its icon (the action sheets' destructive tint); the dialog confirms it. Every report row names itself («Отчёт: 30 дней»), so the rows need no caption and no
 * explanation above or under them (docs/design/glass-over-paper.md §1a).
 */
export function StudentMenuSheet({ visible, student, reportsBlocked, canDelete = false, onClose, onSelect, onClosed }: StudentMenuSheetProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const copy = dict.topics.widgets.copy;
  const loginLabel = dict.students.list.loginLabel;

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
            label={loginLabel}
            value={student.email}
            copiedLabel={copy.copied}
            copiedAnnouncement={format(copy.copiedAria, { label: loginLabel })}
            hint={m.teacher.students.copyHint}
            testID="student-menu-login"
          />

          <View>
            {reports.map((report) => (
              <ListRow
                key={report.period}
                left={<Icon name="download" size={theme.sizes.icon.md} color="textMuted" />}
                title={report.label}
                inset={0}
                disabled={reportsBlocked}
                onPress={() => onSelect({ kind: 'report', period: report.period })}
                testID={`student-menu-report-${report.period}`}
              />
            ))}
            <ListRow
              left={<Icon name="key" size={theme.sizes.icon.md} color="textMuted" />}
              title={dict.students.passwordReset.button}
              inset={0}
              divider={canDelete}
              onPress={() => onSelect({ kind: 'resetPassword' })}
              testID="student-menu-reset"
            />
            {canDelete ? (
              <ListRow
                left={<Icon name="trash" size={theme.sizes.icon.md} tint={theme.colors.dangerText} />}
                title={dict.students.detail.deleteStudent}
                inset={0}
                divider={false}
                onPress={() => onSelect({ kind: 'deleteStudent' })}
                testID="student-menu-delete"
              />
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
}));
