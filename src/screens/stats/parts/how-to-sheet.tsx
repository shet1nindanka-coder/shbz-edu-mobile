import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Text } from '@/ui';

import { howToText, levelView, type HowToBlock } from '../logic';
import { LevelDots } from './level-dots';
import { useHeld } from './use-held';

export type HowToSheetProps = { block: HowToBlock | null; onClose: () => void };

/**
 * «Как считаем» of one block — the definitions, one tap away on purpose (owner 21.12.2026: as little text on the page as
 * possible), so it is not a hint and is there with the hints off. For the progress also what the marks of a way mean.
 */
export function HowToSheet({ block, onClose }: HowToSheetProps) {
  const styles = useStyles();
  const { locale, dict, m } = useI18n();
  const texts = dict.planner.statistics;
  const { legend } = texts.progress;
  const shown = useHeld(block);
  return (
    <BottomSheet visible={block !== null} onClose={onClose} closeLabel={m.common.actions.close} title={texts.howTo} testID="stats-how-to-sheet">
      <View style={styles.body}>
        {shown === 'progress' ? (
          <View style={styles.legend} testID="stats-legend">
            <View style={styles.sample}>
              <View style={styles.glyph}>
                <LevelDots level={levelView({ level: 2, green: 1, yellow: 0 }, texts)} silent />
              </View>
              <Text variant="body">{legend.level}</Text>
            </View>
            <View style={styles.sample}>
              <View style={styles.glyph}>
                <View style={styles.trouble} />
              </View>
              <Text variant="body">{legend.trouble}</Text>
            </View>
          </View>
        ) : null}
        <Text variant="body" color="label" testID="stats-how-to-text">
          {shown ? howToText(shown, texts, locale) : ''}
        </Text>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg },
  legend: { gap: t.space.xs },
  sample: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  glyph: { width: t.space.xl + t.space.xxs, alignItems: 'center' },
  trouble: { width: t.space.xxs, height: t.space.lg, borderRadius: t.radii.full, backgroundColor: t.status.RED.solid },
}));
