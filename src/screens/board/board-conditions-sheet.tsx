// «Условие на доску» (93-sync-whiteboard §3.8.9). [MOBILE] One list of the lesson's numbers, each once and with its statement: whose number it
// is does not matter for the board, and nobody remembers what № 010203 says. A press puts the statement on the board at once. The homework
// files are of the topics, not of a number, so they do not stand in the way of that press: a row for each under the numbers — a PNG / JPEG
// goes on the board as a picture, a PDF opens in the file viewer (the site's «Страница из PDF» is not ported, 94 R29). A number without a
// statement opens the file of its topic.
import { View } from 'react-native';

import type { WhiteboardConditionGroup, WhiteboardConditionItem } from '@/api';
import { SheetActionSeparator } from '@/components/action-sheet';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, EmptyState, Icon, ListRow } from '@/ui';

import { conditionFileKind, lessonConditions, topicFiles } from './board-logic';
import { BoardStatement } from './board-statement';

const useStyles = makeStyles((t) => ({ body: { gap: t.space.sm } }));

export type BoardConditionsSheetProps = {
  visible: boolean;
  conditions: readonly WhiteboardConditionGroup[];
  /** The student whose sheet is open: his numbers come first. */
  first: string | null;
  onClose: () => void;
  onPutText: (item: WhiteboardConditionItem) => void;
  onPutImage: (item: WhiteboardConditionItem) => void;
  /** `title` — of the viewer. */
  onOpenPdf: (item: WhiteboardConditionItem, title: string) => void;
};

export function BoardConditionsSheet({ visible, conditions, first, onClose, onPutText, onPutImage, onOpenPdf }: BoardConditionsSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.whiteboard.conditions;
  const items = lessonConditions(conditions, first);
  const files = topicFiles(items);

  const fileAction = (item: WhiteboardConditionItem, title: string) => {
    const kind = conditionFileKind(item.homeworkFile?.mimeType);
    if (kind === 'image') return { label: m.board.conditions.putImage, icon: 'image' as const, run: () => onPutImage(item) };
    return kind === 'pdf' ? { label: m.board.conditions.openPdf, icon: 'bookOpen' as const, run: () => onOpenPdf(item, title) } : null;
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel={t.close} title={t.title} scroll>
      {items.length === 0 ? (
        <EmptyState variant="plain" title={t.empty} />
      ) : (
        <View style={styles.body}>
          <View>
            {items.map((item, index) => {
              const statement = item.conditionLatex?.trim() ?? '';
              const number = format(dict.common.numberSign, { n: item.number });
              const file = statement ? null : fileAction(item, number);
              return (
                <ListRow
                  key={item.id}
                  title={number}
                  subtitle={statement ? undefined : file ? `${t.noCondition}. ${file.label}` : t.noCondition}
                  subtitleNode={statement ? <BoardStatement value={statement} /> : undefined}
                  accessibilityLabel={`${number}. ${statement || t.noCondition}`}
                  accessibilityHint={statement ? t.title : file?.label}
                  disabled={!statement && !file}
                  divider={index < items.length - 1}
                  inset={0}
                  onPress={statement ? () => onPutText(item) : file?.run}
                  testID={`board-condition-${item.number}`}
                />
              );
            })}
          </View>
          {files.length > 0 ? (
            <>
              <SheetActionSeparator />
              <View>
                {files.map((item, index) => {
                  const file = fileAction(item, item.topicTitle);
                  return file ? (
                    <ListRow
                      key={item.homeworkFile?.id}
                      title={file.label}
                      subtitle={item.topicTitle}
                      left={<Icon name={file.icon} size={20} />}
                      divider={index < files.length - 1}
                      inset={0}
                      onPress={file.run}
                      testID={`board-condition-file-${item.homeworkFile?.id}`}
                    />
                  ) : null;
                })}
              </View>
            </>
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}
