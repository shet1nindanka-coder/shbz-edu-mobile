import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import { keepLead } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { makeStyles } from '@/theme';
import { Icon, PressableScale, Text, accessibilityLabelOf } from '@/ui';

import { otherDraftsOf } from './drafts-logic';

export type OtherDraftLinksProps = {
  studentId: string;
  /** The draft the teacher is in: it is no answer to «where are the numbers». */
  planId: string;
};

/**
 * «Черновик «Логарифмы к пятнице»   4 номера ›» under «Свободных номеров по этой просьбе нет»: the numbers of a draft nobody has
 * issued are not picked for another one, and the teacher has forgotten that she made it. Read only here, and silent when it
 * fails: the reason above is whole without it.
 */
export function OtherDraftLinks({ studentId, planId }: OtherDraftLinksProps) {
  const styles = useStyles();
  const api = useApi();
  const navigation = useAppNavigation();
  const { dict, m, locale } = useI18n();
  const drafts = useQuery({
    queryKey: qk('teacherStudents', 'getStudentHomeworkDrafts', studentId),
    queryFn: () => api.teacherStudents.getStudentHomeworkDrafts(studentId),
  });
  return otherDraftsOf(drafts.data ?? [], planId).map((draft) => {
    const name = format(m.planner.draftBoard.otherDraft, { title: keepLead(draft.title) });
    const size = plural(locale, draft.numbersCount, dict.planner.homeworkPlans.list.numberForms);
    return (
      <PressableScale
        key={draft.id}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabelOf([name, size])}
        onPress={() => navigation.open({ screen: 'planner.draftBoard', planId: draft.id })}
        scaleTo={1}
        style={styles.link}
        pressedStyle={styles.pressed}
        testID={`draft-other-${draft.id}`}
      >
        {/* Three lines: «Черновик «ДЗ · Логарифмические уравнения»» on a small phone. */}
        <Text variant="link" color="accentSolid" numberOfLines={3} style={styles.text}>
          {name}
        </Text>
        {/* Beside the name and not after it: at the end of its last line the size would hang alone on the next one. */}
        <Text variant="small" color="accentSolid" tabular numberOfLines={1}>
          {size}
        </Text>
        <Icon name="chevronRight" size={16} color="accentSolid" />
      </PressableScale>
    );
  });
}

const useStyles = makeStyles((t) => ({
  link: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  text: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
}));
