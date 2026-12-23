import { ListCard, ListRow, Text } from '@/ui';

export type FigureRow = { key: string; label: string; value: string; note?: string | null };

export type FigureRowsProps = { rows: readonly FigureRow[]; testID: string };

/**
 * The figures of one row of a table inside its sheet: a name, a note under it, the figure on the right. Plain rows and not
 * `StatBox`es: the soft panel of a box is the colour of the sheet itself, so its figures floated in the air.
 */
export function FigureRows({ rows, testID }: FigureRowsProps) {
  return (
    <ListCard>
      {rows.map((row, index) => (
        <ListRow
          key={row.key}
          title={row.label}
          subtitle={row.note ?? undefined}
          right={
            <Text variant="bodyBold" tabular numberOfLines={1}>
              {row.value}
            </Text>
          }
          divider={index < rows.length - 1}
          inset={0}
          accessibilityLabel={[`${row.label}: ${row.value}`, row.note].filter(Boolean).join(', ')}
          testID={`${testID}-${row.key}`}
        />
      ))}
    </ListCard>
  );
}
