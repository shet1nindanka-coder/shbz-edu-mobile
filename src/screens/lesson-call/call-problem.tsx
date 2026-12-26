import { Linking, Platform, View } from 'react-native';

import { useI18n } from '@/i18n';
import type { CallEngine } from '@/services/call';
import { makeStyles, useTheme } from '@/theme';
import { Button, Icon, PressableScale, Text, hitSlopFor, useStatusAnnouncement } from '@/ui';

import type { CallProblemView } from './logic';

/** What is wrong and what to do about it, in the words of the site; a phone names its own settings. */
function useProblemText(problem: CallProblemView): { title: string | null; help: string | null } {
  const { dict, m } = useI18n();
  const t = dict.call;
  if (problem.source === 'weak') return { title: null, help: t.weakOwnHint };
  if (problem.source === 'join') {
    if (problem.kind === 'refused') return { title: problem.text || t.page.deniedTitle, help: null };
    // Not «Сеть не пускает в звонок. Выключить VPN…»: the phone is offline, and nothing is wrong with the call.
    if (problem.kind === 'offline') return { title: m.common.offline.banner, help: m.lessonCall.help.offline };
    return { title: t.problems[problem.kind], help: problem.kind === 'elsewhere' ? null : t.help[problem.kind] };
  }
  const { device, kind } = problem;
  if (kind === 'unsupported') return { title: t.problems.unsupported, help: t.help.unsupported };
  if (kind === 'denied') {
    const phone = device === 'both' ? m.lessonCall.help.deniedBoth : device === 'mic' ? m.lessonCall.help.deniedMic : m.lessonCall.help.deniedCamera;
    return { title: t.problems[`${device}_denied`], help: Platform.OS === 'web' ? t.help.denied_desktop : phone };
  }
  // Both devices together are told about only when both were refused.
  return { title: t.problems[`${device === 'mic' ? 'mic' : 'camera'}_${kind}`], help: t.help[kind] };
}

export type CallProblemCardProps = {
  problem: CallProblemView;
  engine: CallEngine;
  /** The window: the reason and the button, without the advice. */
  compact?: boolean;
  /** The window: one more try to enter. The check has its main button for that. */
  onRetry?: () => void;
  /** «Скрыть»: over the picture of a running call. */
  onHide?: () => void;
  testID?: string;
};

/**
 * One card over the picture (95 §3.9.4; owner: «при сбое — понятные подсказки»). Its words are the content of the state,
 * so they are never a `<Hint>`. How to enter after all is the main button of the check, not a second one here.
 */
export function CallProblemCard({ problem, engine, compact = false, onRetry, onHide, testID = 'call-problem' }: CallProblemCardProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict, m } = useI18n();
  const { title, help } = useProblemText(problem);
  const text = compact && title ? null : help;
  useStatusAnnouncement([title, text].filter(Boolean).join('. '));

  const action = problem.source === 'device' ? problem.action : null;
  const onAction = () => {
    if (action === 'settings') void Linking.openSettings().catch(() => undefined);
    else if (action === 'retryCamera') void engine.retryCamera();
    else if (action === 'retryMic') void engine.retryMic();
    else void engine.retryMic().then(() => engine.retryCamera());
  };
  const label = action === 'settings' ? m.common.actions.openSettings : dict.call.retry;
  // What the server has refused is not tried again as it is.
  const again = problem.source === 'join' && (problem.kind === 'network' || problem.kind === 'server') ? onRetry : undefined;

  return (
    <View accessibilityRole="alert" style={[styles.card, compact ? styles.compact : null]} testID={testID}>
      <View style={styles.head}>
        <View style={styles.texts}>
          {title ? <Text variant={compact ? 'smallBold' : 'bodyBold'}>{title}</Text> : null}
          {text ? (
            <Text variant="small" color="label">
              {text}
            </Text>
          ) : null}
        </View>
        {onHide ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={dict.call.hide}
            onPress={onHide}
            hitSlop={hitSlopFor(theme.sizes.icon.lg, theme.sizes.icon.lg)}
            style={styles.hide}
            testID="call-problem-hide"
          >
            <Icon name="close" size={theme.sizes.icon.md} color="textMuted" />
          </PressableScale>
        ) : null}
      </View>
      {action || again ? <Button label={label} variant="outline" size={compact ? 'sm' : 'md'} leftIcon={action === 'settings' ? 'settings' : 'refresh'} onPress={again ?? onAction} testID="call-problem-action" /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 420,
    gap: t.space.md,
    padding: t.space.lg,
    borderRadius: t.radii.lg,
    backgroundColor: t.colors.cardBg,
    borderWidth: t.borders.hairline,
    borderColor: t.colors.cardBorder,
  },
  compact: { gap: t.space.sm, padding: t.space.md, borderRadius: t.radii.md },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  texts: { flex: 1, minWidth: 0, gap: t.space.xxs },
  hide: { width: t.sizes.icon.lg, height: t.sizes.icon.lg, alignItems: 'center', justifyContent: 'center' },
}));
