// Teacher screens, part 2: the planner (schedule, lessons, homework drafts) by deep link on a cold start.
import { describe, it } from '@jest/globals';

import { visit } from './support/drive';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';
const LESSONS = [
  'les_early', 'les_g4', 'les_d2', 'les_g_unfinalized', 'les_live', 'les_dasha_soon', 'les_tomorrow_group', 'les_ilya_tomorrow',
  'les_unscheduled', 'les_ai_off', 'les_budget', 'les_stale', 'les_manual',
  // Open lessons: Анна leads, co-leads with Игорь, or a past one with results.
  'les_open_avail', 'les_open_few', 'les_open_mine', 'les_open_past', 'les_anna_sofia',
];
/** Lessons Анна does not lead: only the developer opens their boards (any lesson, a leaderless one too). */
const DEV_LESSONS = ['les_open_free', 'les_open_full', 'les_open_closed', 'les_igor_ilya', 'les_orphan'];
const DRAFTS = ['hp_generating', 'hp_ready', 'hp_issued', 'hp_stale', 'hp_past', 'hp_conflict', 'hp_full', 'hp_queue', 'hp_errors'];

describe('planner screens as teacher@example.com', () => {
  it('planner.schedule  /teacher/schedule', async () => {
    await visit({ as: ANNA, url: '/teacher/schedule' });
  });

  it.each(['', 'studentId=usr_ilya', 'studentId=usr_timur', 'studentId=usr_sofia'])('planner.lessonNew  /teacher/lessons/new?%s', async (query) => {
    await visit({ as: ANNA, url: `/teacher/lessons/new?${query}` });
  });

  it.each(LESSONS)('planner.lessonBoard  /teacher/lessons/%s', async (lessonId) => {
    await visit({ as: ANNA, url: `/teacher/lessons/${lessonId}` });
  });

  it.each(['studentId=usr_ilya', 'studentId=usr_artem', 'lessonId=les_g4', 'lessonId=les_d2'])('planner.draftNew  /teacher/homework-plans/new?%s', async (query) => {
    await visit({ as: ANNA, url: `/teacher/homework-plans/new?${query}` });
  });

  it.each(DRAFTS)('planner.draftBoard  /teacher/homework-plans/%s', async (planId) => {
    await visit({ as: ANNA, url: `/teacher/homework-plans/${planId}` });
  });
});

describe('planner screens as dev@example.com', () => {
  it('planner.schedule  /developer/schedule', async () => {
    await visit({ as: DEV, url: '/developer/schedule' });
  });

  it.each(DEV_LESSONS)('planner.lessonBoard  /developer/lessons/%s', async (lessonId) => {
    await visit({ as: DEV, url: `/developer/lessons/${lessonId}` });
  });
});
