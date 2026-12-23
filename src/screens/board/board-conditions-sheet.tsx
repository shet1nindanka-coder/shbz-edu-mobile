// «Условие на доску» (93-sync-whiteboard §3.8.9): the numbers of the lesson's set, grouped by student when
// there are several; a row is «№ n» with the topic as its caption and is pressed as a whole — it opens the
// choices: the statement as a card, a PNG / JPEG homework file as a picture, a PDF in the file viewer
// (the site's «Страница из PDF» is not ported, 94 R29).
import { useState } from 'react';
import { View } from 'react-native';

import type { WhiteboardConditionGroup, WhiteboardConditionItem } from '@/api';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, EmptyState, ListRow, Text } from '@/ui';

import { conditionFileKind } from './board-logic';

const useStyles = makeStyles((t) => ({
  group: { gap: t.space.xxs },
  groups: { gap: t.space.lg },
}));

export type BoardConditionsSheetProps = {
  visible: boolean;
  conditions: readonly WhiteboardConditionGroup[];
  onClose: () => void;
  onPutText: (item: WhiteboardConditionItem) => void;
  onPutImage: (item: WhiteboardConditionItem) => void;
  onOpenPdf: (item: WhiteboardConditionItem) => void;
};

export function BoardConditionsSheet({ visible, conditions, onClose, onPutText, onPutImage, onOpenPdf }: BoardConditionsSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.whiteboard.conditions;
  // A row was pressed: the list leaves first, then its choices open (two modals never overlap on iOS).
  const [choosing, setChoosing] = useState<WhiteboardConditionItem | null>(null);
  const [picked, setPicked] = useState<WhiteboardConditionItem | null>(null);
  const groups = conditions.filter((group) => group.items.length > 0);

  const actionsOf = (item: WhiteboardConditionItem): SheetAction[] => {
    const actions: SheetAction[] = [];
    // The action sheet runs a choice once it has left the screen.
    const run = (action: (value: WhiteboardConditionItem) => void) => () => action(item);
    if (item.conditionLatex) actions.push({ key: 'text', label: t.putText, icon: 'file', onPress: run(onPutText) });
    const kind = conditionFileKind(item.homeworkFile?.mimeType);
    if (kind === 'image') actions.push({ key: 'image', label: m.board.conditions.putImage, icon: 'image', onPress: run(onPutImage) });
    if (kind === 'pdf') actions.push({ key: 'pdf', label: m.board.conditions.openPdf, icon: 'bookOpen', onPress: run(onOpenPdf) });
    return actions;
  };

  return (
    <>
      <BottomSheet
        visible={visible && choosing === null && picked === null}
        onClose={onClose}
        onClosed={() => {
          if (!choosing) return;
          setPicked(choosing);
          setChoosing(null);
        }}
        closeLabel={t.close}
        title={t.title}
        scroll
      >
        {groups.length === 0 ? (
          <EmptyState variant="plain" title={t.empty} />
        ) : (
          <View style={styles.groups}>
            {groups.map((group) => (
              <View key={group.studentName} style={styles.group}>
                {groups.length > 1 ? (
                  <Text variant="kicker" color="textMuted" accessibilityRole="header">
                    {group.studentName}
                  </Text>
                ) : null}
                {group.items.map((item, index) => {
                  const actions = actionsOf(item);
                  return (
                    <ListRow
                      key={item.id}
                      title={format(dict.common.numberSign, { n: item.number })}
                      subtitle={item.conditionLatex || item.homeworkFile ? item.topicTitle : t.noCondition}
                      disabled={actions.length === 0}
                      chevron={actions.length > 0}
                      divider={index < group.items.length - 1}
                      inset={0}
                      onPress={actions.length > 0 ? () => setChoosing(item) : undefined}
                    />
                  );
                })}
              </View>
            ))}
          </View>
        )}
      </BottomSheet>
      <ActionSheet
        visible={picked !== null}
        title={picked ? format(dict.common.numberSign, { n: picked.number }) : ''}
        actions={picked ? actionsOf(picked) : []}
        onClose={() => {
          setPicked(null);
          onClose();
        }}
      />
    </>
  );
}
