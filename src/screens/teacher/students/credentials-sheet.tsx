import { useMutation, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import { parentMessage } from '@/domain/consent-text';
import { SITE_HOST } from '@/domain/site-host';
import { format, useI18n } from '@/i18n';
import { canShareText, shareText } from '@/services/share';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Button, Enter, Icon, Notice, PressableScale, SectionCaption, Text, TextButton, useCopyFeedback, useEventAnnouncement, useTextScale } from '@/ui';

import { buildCredentialLines, credentialsMessage, type CredentialLine } from './credentials-message';
import { UnderAge } from './under-age';
import { useLatched } from './use-latched';

/**
 * What the sheet shows; exists only in memory, between the answer of the server and «Готово». `changed` — the account was there, its password is new;
 * `role` — whose account, where a list has both; `parent` — a new student's parent has not answered about the data yet, and this is his personal link:
 * whoever has it answers for him, so it goes nowhere but into the message (100 §6.6).
 */
export type CreatedCredentials = {
  name: string;
  login: string;
  password: string;
  changed?: boolean;
  role?: 'STUDENT' | 'TEACHER';
  /** Of a student: the way to his card after «Готово». */
  studentId?: string;
  parent?: { studentId: string; link: string };
};

export type CredentialsSheetProps = {
  /** The new account, or the one with a new password; `null` closes the sheet. */
  credentials: CreatedCredentials | null;
  /**
   * «Готово»: the only way the sheet ends. Leaving the screen (a reminder tap) only hides the sheet's
   * window; the owner keeps `credentials` and the sheet comes back when the screen is focused again.
   */
  onDone: () => void;
};

const WHOLE_MESSAGE = 'all';
const FOR_PARENT = 'parent';

/** «Скопировать» with its icon at the default text size: two such buttons stand in one row where both fit whole. */
const BUTTON_WIDTH = 140;
/** «Скопировать вход» with its icon. */
const COPY_WIDTH = 184;

const ignoreClose = () => undefined;

/**
 * Shown once after an account is created (docs/spec/04-teacher-students.md D1) or has got a new password: whose it is, then site, login
 * and password as the message the teacher passes on; what is sent begins with a line that says what it is from (`credentialsMessage`).
 * [MOBILE] The site shows nothing after a password was replaced, and «Передайте учителю новый пароль» came when it was gone from the
 * screen (разработчик). Each line copies its own value; «Скопировать» copies the whole
 * message; «Поделиться» hands it to a messenger. After «Готово» the password cannot be shown again —
 * only replaced — so the sheet ignores the backdrop, the drag and the back button, and says so in one line
 * (the site's paragraph and the «Сообщение для передачи» caption are cut, docs/design/glass-over-paper.md
 * §1a).
 *
 * A new student has a second message, to his parent, with the link to the consent (100 §6.6): under the first, whole — a LEGAL TEXT, never folded —,
 * with a button of its own that is in sight at once. The two never merge: the password is the student's, the link the parent's — and the first button is
 * «Скопировать вход», the bare «Скопировать» was taken for the one of the letter (Светлана, round 9). Copied or shared, the link
 * counts as sent, for every teacher. Between them stands what nobody but the teacher knows: he is under fourteen, and the AI is turned off right here
 * (`UnderAge`).
 */
export function CredentialsSheet({ credentials, onDone }: CredentialsSheetProps) {
  const styles = useStyles();
  const api = useApi();
  const queryClient = useQueryClient();
  const { scale } = useTextScale();
  const { dict, m } = useI18n();
  const t = dict.students.credentials;
  const tc = dict.consent.teacher;
  const shown = useLatched(credentials);
  const { copied, copy } = useCopyFeedback();
  // What was copied is shown by the tick and the «Скопировано» pill; the site's sentence is spoken only.
  const announce = useEventAnnouncement();
  const shareable = canShareText();

  const lines = shown
    ? buildCredentialLines(
        { site: t.site, login: t.login, password: t.password },
        { host: SITE_HOST, login: shown.login, password: shown.password },
      )
    : [];
  const message = credentialsMessage(lines, format(m.teacher.students.messageHead, { name: shown?.name ?? '' }));

  const copyLine = async (line: CredentialLine) => {
    if (await copy(line.id, line.value)) announce(format(t.copiedLine, { label: line.label }));
  };

  const copyMessage = async () => {
    if (await copy(WHOLE_MESSAGE, message)) announce(t.copiedMessage);
  };

  // A dismissed share sheet is not an error; a refusal leaves the copy buttons as the way out. Returned to
  // Button, so the press lock lasts until the sheet is closed (no second sheet on a double tap).
  // Never presented while the app lock covers the sheet: the system sheet would open above the cover with
  // the password in it (iOS hand-off).
  const share = () => shareText(message);

  const parent = shown?.parent;
  const messageForParent = shown && parent ? parentMessage(tc, shown.name, parent.link, 'link') : '';
  const mark = useMutation({
    mutationFn: (studentId: string) => api.consent.markConsentLinkSent(studentId, 'link'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk('consent') }),
  });
  // The sheet outlives an account: what is known of the mark is known of one student.
  const markOfThis = parent && mark.variables === parent.studentId ? mark.status : 'idle';
  const passedOn = () => {
    if (parent && markOfThis !== 'success' && markOfThis !== 'pending') mark.mutate(parent.studentId);
  };
  const copyForParent = async () => {
    if (!(await copy(FOR_PARENT, messageForParent))) return;
    announce(tc.copied);
    passedOn();
  };
  const shareWithParent = async () => {
    if (await shareText(messageForParent)) passedOn();
  };

  const copyButton = (
    <Button
      label={copied === WHOLE_MESSAGE ? t.copied : parent ? m.teacher.students.copyAccess : t.copy}
      size={parent ? 'md' : 'lg'}
      leftIcon={copied === WHOLE_MESSAGE ? 'check' : 'copy'}
      onPress={copyMessage}
      // The main action takes its own row («Скопировано» is long); «Поделиться» and «Готово» share the next.
      style={parent ? [styles.beside, { flexBasis: COPY_WIDTH * scale }] : [styles.action, styles.actionWide]}
      testID="credentials-copy"
    />
  );
  const shareButton = shareable ? (
    <Button
      label={m.common.actions.share}
      variant="outline"
      size={parent ? 'md' : 'lg'}
      leftIcon="share"
      onPress={share}
      style={parent ? [styles.beside, { flexBasis: BUTTON_WIDTH * scale }] : styles.action}
      testID="credentials-share"
    />
  ) : null;

  return (
    <BottomSheet
      visible={credentials !== null}
      // With `dismissible={false}` the sheet is asked to close only when its screen loses focus (a reminder
      // tap). That must not end it: the password exists nowhere else. BottomSheet hides its window while the
      // screen is not focused and shows it again on return, so ignoring the request keeps the credentials.
      onClose={ignoreClose}
      closeLabel={t.done}
      showClose={false}
      // SPEC-GAP: the site's dialog closes on an overlay click; on a phone a stray tap or drag would throw
      // away a password that exists nowhere else, so only «Готово» closes it.
      dismissible={false}
      testID="credentials-sheet"
      // The refusal of the mark comes over the buttons and moves none of them.
      holdHeight={markOfThis === 'error'}
      footer={
        parent ? (
          <View style={styles.foot}>
            {markOfThis === 'error' ? <Notice tone="error" text={tc.markFailed} testID="credentials-mark-failed" /> : null}
            <Button
              label={copied === FOR_PARENT ? t.copied : tc.copyMessage}
              variant="outline"
              size="lg"
              leftIcon={copied === FOR_PARENT ? 'check' : 'copy'}
              fullWidth
              onPress={copyForParent}
              testID="credentials-parent-copy"
            />
            <Button label={t.done} variant="outline" size="lg" fullWidth onPress={onDone} testID="credentials-done" />
          </View>
        ) : (
          <View style={styles.actions}>
            {copyButton}
            {shareButton}
            <Button label={t.done} variant="outline" size="lg" onPress={onDone} style={styles.action} testID="credentials-done" />
          </View>
        )
      }
    >
      {shown ? (
        <View style={styles.content}>
          <View style={styles.intro}>
            <Text variant="dialogTitle" accessibilityRole="header">
              {format(shown.changed ? m.teacher.students.newPasswordOf : m.teacher.students.accountOf, { name: shown.name })}
            </Text>
            {/* The one thing that cannot be undone here: said once, in one line. */}
            <Text variant="small" color="textMuted" accessibilityLabel={shown.changed ? undefined : format(t.intro, { name: shown.name })}>
              {m.teacher.students.passwordOnce}
            </Text>
          </View>

          <View style={styles.message} accessibilityLabel={t.messageTitle}>
            {lines.map((line) => (
              <CredentialRow
                key={line.id}
                line={line}
                copied={copied === line.id || copied === WHOLE_MESSAGE}
                showPill={copied === line.id}
                copiedLabel={t.copied}
                hint={m.teacher.students.copyHint}
                onCopy={copyLine}
              />
            ))}
          </View>

          {parent ? (
            <>
              <View style={styles.actions}>
                {copyButton}
                {shareButton}
              </View>
              <UnderAge key={parent.studentId} studentId={parent.studentId} />
              <View style={styles.parent}>
                <SectionCaption style={styles.parentCaption}>{tc.messageTitle}</SectionCaption>
                <View style={[styles.message, styles.parentMessage]}>
                  <Text selectable testID="credentials-parent-message">
                    {messageForParent}
                  </Text>
                </View>
                {shareable ? (
                  <TextButton
                    label={m.common.actions.share}
                    accessibilityLabel={`${m.common.actions.share}: ${tc.messageTitle}`}
                    onPress={shareWithParent}
                    style={styles.parentShare}
                    testID="credentials-parent-share"
                  />
                ) : null}
              </View>
            </>
          ) : null}
        </View>
      ) : null}
    </BottomSheet>
  );
}

type CredentialRowProps = {
  line: CredentialLine;
  /** The row is part of what was just copied: the icon turns into a tick. */
  copied: boolean;
  /** This very line was copied: the «Скопировано» pill rises over it. */
  showPill: boolean;
  copiedLabel: string;
  hint: string;
  onCopy: (line: CredentialLine) => void;
};

/** One line of the message: «Логин: maria@example.com» — a tap copies the value only. */
function CredentialRow({ line, copied, showPill, copiedLabel, hint, onCopy }: CredentialRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${line.label}: ${line.value}`}
        accessibilityHint={hint}
        onPress={() => onCopy(line)}
        scaleTo={1}
        pressedStyle={styles.rowPressed}
        style={styles.row}
        testID={`credentials-line-${line.id}`}
      >
        <Text variant="mono" color="textMuted" selectable={false} style={styles.rowText}>
          {`${line.label}: `}
          <Text variant="mono" color="textStrong" selectable={false}>
            {line.value}
          </Text>
        </Text>
        <View style={copied ? null : styles.icon}>
          <Icon name={copied ? 'check' : 'copy'} size={theme.sizes.icon.sm} color={copied ? 'greenText' : 'textStrong'} />
        </View>
      </PressableScale>
      {showPill ? (
        <Enter duration={theme.motion.duration.copyPillIn} offset={theme.space.xxs} style={[styles.pill, theme.shadows.pill]}>
          <Text variant="captionBold" color="tabActiveText" numberOfLines={1}>
            {copiedLabel}
          </Text>
        </Enter>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.lg, paddingTop: t.space.xxs },
  intro: { gap: t.space.xs },
  message: {
    // A panel on a sheet has the card's colour: the soft fill is the glass's own, and the lines stood indented in nothing.
    borderRadius: t.radii.lg,
    borderWidth: t.borders.hairline,
    borderColor: t.colors.cardBorder,
    backgroundColor: t.colors.cardBg,
    paddingVertical: t.space.xs,
    paddingHorizontal: t.space.sm,
  },
  row: {
    minHeight: t.sizes.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    paddingVertical: t.space.xs,
    paddingHorizontal: t.space.sm,
    borderRadius: t.radii.md,
  },
  rowPressed: { backgroundColor: t.colors.accentSoftStrong },
  rowText: { flex: 1, minWidth: 0 },
  icon: { opacity: 0.55 },
  pill: {
    position: 'absolute',
    right: t.space.sm,
    top: -t.space.md,
    paddingVertical: t.space.xxs,
    paddingHorizontal: t.space.md,
    borderRadius: t.radii.full,
    backgroundColor: t.colors.tabActiveBg,
    pointerEvents: 'none',
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.md },
  action: { flexGrow: 1, flexBasis: '30%' },
  actionWide: { flexBasis: '100%' },
  beside: { flexGrow: 1 },
  foot: { gap: t.space.sm },
  parent: { gap: t.space.sm },
  // On the left edge of everything in the window.
  parentCaption: { paddingHorizontal: 0 },
  parentMessage: { paddingVertical: t.space.md, paddingHorizontal: t.space.lg },
  parentShare: { alignSelf: 'flex-start', minHeight: t.sizes.buttonSm, justifyContent: 'center' },
}));
