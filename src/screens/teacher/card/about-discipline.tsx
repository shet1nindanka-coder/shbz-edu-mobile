import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { ParentCallHistoryResponse, StudentOverviewDto, TeacherHomeworkAssignment } from '@/api/types';
import { shortDay } from '@/domain/dates';
import { joinCounts } from '@/domain/join-counts';
import { calendarDaysBetweenMsk } from '@/domain/moscow-time';
import { format, useI18n } from '@/i18n';
import { agoLabel } from '@/screens/calls/logic';
import { useOpenCall } from '@/screens/calls/use-open-call';
import { Skeleton, Text } from '@/ui';

import { joinFacts, unbrokenFacts } from '../facts-line';
import { daysAgoText, daysAtSchool, homeworkPace, lastCalls, lateHomeworks } from './about-logic';
import { AboutBlock, AboutRow, Fact, FactValue, Muted } from './about-parts';

export type AboutDisciplineProps = {
  studentId: string;
  discipline: StudentOverviewDto['discipline'];
  /** The homework of the card; undefined — not read, then nothing is said of late ones. */
  assignments: readonly TeacherHomeworkAssignment[] | undefined;
  /** Since when he is at the school; undefined — not read. */
  createdAt: string | undefined;
  now: number;
};

/** What a parent asks first: does he do his homework, does he come, when did we talk. */
export function AboutDiscipline({ studentId, discipline, assignments, createdAt, now }: AboutDisciplineProps) {
  const { dict, m, locale, zone } = useI18n();
  const t = dict.students.about;
  const mt = m.teacher.card;
  const pace = homeworkPace(discipline.homework, t, mt);
  const late = assignments ? lateHomeworks(assignments, now) : 0;
  // Here for less than a month: a month is not counted to him. The days of work are the school's, and may be one more than those here.
  const total = daysAtSchool(createdAt, now, zone);
  return (
    <AboutBlock title={t.discipline.title} testID="about-discipline">
      <Fact label={total === null ? t.discipline.homework : mt.newLabels.homework}>
        {discipline.homework.total > 0 ? (
          <FactValue testID="about-homework-pace">
            {unbrokenFacts(pace.calm)}
            {pace.calm && pace.overdue ? ', ' : null}
            {pace.overdue ? (
              <Text variant="bodyStrong" color="redText">
                {unbrokenFacts(pace.overdue)}
              </Text>
            ) : null}
          </FactValue>
        ) : (
          <Muted>{t.discipline.noHomework}</Muted>
        )}
        {late > 0 ? <Muted testID="about-homework-late">{format(mt.sentLateCount, { n: late })}</Muted> : null}
      </Fact>
      <Fact label={total === null ? t.discipline.attendance : mt.newLabels.attendance}>
        {discipline.attendance.total > 0 ? (
          <FactValue>
            {unbrokenFacts(
              joinCounts([
                [discipline.attendance.present, t.counts.present],
                [discipline.attendance.late, t.counts.late],
                [discipline.attendance.absent, t.counts.absent],
                [discipline.attendance.excused, t.counts.excused],
              ]),
            )}
          </FactValue>
        ) : (
          <Muted>{t.discipline.noAttendance}</Muted>
        )}
      </Fact>
      <ParentCallFact studentId={studentId} now={now} />
      <Fact label={t.discipline.activity}>
        {discipline.lastActivityAt ? (
          <>
            <FactValue testID="about-active-days">
              {total === null
                ? format(t.discipline.activeDays, { n: discipline.activeDays30 })
                : format(mt.activeDaysSince, { n: Math.min(discipline.activeDays30, total), total })}
            </FactValue>
            <Muted>{format(t.discipline.lastActivity, { when: daysAgoText(discipline.lastActivityAt, now, zone, t, locale) })}</Muted>
          </>
        ) : (
          <Muted>{t.discipline.noActivity}</Muted>
        )}
      </Fact>
    </AboutBlock>
  );
}

/** As far back as the last talk is looked for: a student has a call a month. */
const CALLS_READ = { limit: 100 } as const;
/** Personal data stays where it is read: of a call only the day and the outcome come to this page, never its comment. */
const datesOf = (history: ParentCallHistoryResponse) => lastCalls(history.calls.map((call) => ({ calledAt: call.calledAt, reached: call.outcome === 'REACHED' })));

/** «7 нояб. · 50 дней назад»: when the parents were last reached. It leads to the student's form in «Звонки» (a reader — to his history). */
function ParentCallFact({ studentId, now }: { studentId: string; now: number }) {
  const api = useApi();
  const openCall = useOpenCall();
  const { dict, m, locale, zone } = useI18n();
  const mt = m.teacher.card;
  const calls = useQuery({
    queryKey: qk('calls', 'getParentCallHistory', studentId, CALLS_READ),
    queryFn: () => api.calls.getParentCallHistory(studentId, CALLS_READ),
    select: datesOf,
  });
  const read = calls.data;
  // Days of a reminder are the school's, as in «Звонки».
  const talked = read?.talkedAt
    ? joinFacts([shortDay(read.talkedAt, locale, zone, now), agoLabel(calendarDaysBetweenMsk(read.talkedAt, now), dict.planner.calls, locale)])
    : read
      ? mt.neverCalled
      : null;
  const tried = read?.triedAt ? format(mt.callTried, { date: shortDay(read.triedAt, locale, zone, now) }) : null;
  return (
    <AboutRow
      onPress={() => openCall(studentId)}
      spoken={[mt.parentCall, talked, tried].filter(Boolean).join('. ')}
      testID="about-parent-call"
    >
      <Fact label={mt.parentCall}>
        {talked ? <FactValue>{talked}</FactValue> : calls.isLoading ? <Skeleton width="60%" /> : null}
        {tried ? <Muted>{tried}</Muted> : null}
      </Fact>
    </AboutRow>
  );
}
