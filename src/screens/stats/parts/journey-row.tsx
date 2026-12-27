import { FactLine, ListRow, Text } from '@/ui';

import type { JourneyRowView } from '../logic';
import { LevelDots } from './level-dots';

export type StudentJourneyRowProps = {
  view: JourneyRowView;
  divider: boolean;
  inset?: number;
  /** The student whose way the panel next to the list shows (tablet). */
  selected?: boolean;
  onPress: (studentId: string) => void;
};

/**
 * A student of «Прогресс учеников»: the name, one caption — the reason he needs attention, what happens in the topic («решает · трудно»), or
 * the topic he is on — and the level dots. The row opens his way through the topics.
 */
export function StudentJourneyRow({ view, divider, inset, selected, onPress }: StudentJourneyRowProps) {
  return (
    <ListRow
      title={view.name}
      subtitleNode={
        view.facts.length > 0 ? (
          <FactLine
            facts={view.facts.map(({ text, tone }) => (
              <Text key={text} variant="small" color={tone === 'attention' ? 'redText' : 'textMuted'} numberOfLines={1}>
                {text}
              </Text>
            ))}
            factLines={1}
          />
        ) : undefined
      }
      right={view.level ? <LevelDots level={view.level} silent /> : undefined}
      onPress={() => onPress(view.id)}
      divider={divider}
      inset={inset}
      selected={selected}
      accessibilityLabel={view.accessibilityLabel}
      testID={`stats-student-${view.id}`}
    />
  );
}
