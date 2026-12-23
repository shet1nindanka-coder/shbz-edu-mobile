import { View } from 'react-native';

import { errorText } from '@/api';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Notice, Text } from '@/ui';

export type ListFooterProps = {
  /** Rows on the screen. */
  shown: number;
  /** Students of the whole selection. */
  total: number;
  /** The size of the next portion; null — the cap of the list: the rest is found by a search. */
  nextShow: number | null;
  loading: boolean;
  /** The next portion did not arrive; the button asks again. */
  failure?: { error: unknown } | null;
  onMore: () => void;
  /** `{testID}-shown`, `{testID}-more`, `{testID}-refine`, `{testID}-more-error`. */
  testID: string;
};

/** «Показано 30 из 120» and «Показать ещё» under a list of students; nothing when every row is shown. */
export function ListFooter({ shown, total, nextShow, loading, failure = null, onMore, testID }: ListFooterProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.students.scope;
  if (total <= shown) return null;
  return (
    <View style={styles.footer}>
      <Text variant="small" color="textMuted" align="center" testID={`${testID}-shown`}>
        {format(t.shownOf, { shown, total })}
      </Text>
      {failure ? (
        <Notice tone="error" text={errorText(failure.error, failure.error === null ? dict.connection.offlineAny : m.common.errors.generic)} testID={`${testID}-more-error`} />
      ) : null}
      {nextShow !== null ? (
        <Button label={t.showMore} variant="outline" loading={loading} onPress={onMore} testID={`${testID}-more`} />
      ) : (
        <Text variant="small" color="textMuted" align="center" testID={`${testID}-refine`}>
          {t.refineSearch}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  footer: { gap: t.space.sm, alignItems: 'center', paddingVertical: t.space.md },
}));
