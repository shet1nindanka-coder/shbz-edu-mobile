// Screens of the visual check, by the demo account that opens them. A new screen is one line here.
// `[name, path]` or `[name, path, { still }]`; `still: false` — the picture moves by itself (cursors, video), so
// only its layout is checked and no snapshot is compared.
const PASSWORDS = { student: 'student123', weak: 'lev-2026', teacher: 'teacher123', dev: 'developer123' };

export const ACCOUNTS = [
  {
    login: 'ilya@example.com',
    password: PASSWORDS.student,
    screens: [
      ['student-home', '/student'],
      ['student-lesson', '/student/lesson'],
      ['student-homeworks', '/student/homeworks'],
      ['student-homework', '/student/homeworks/hw_ilya_multi'],
      ['student-homework-overdue', '/student/homeworks/hw_ilya_overdue'],
      ['student-homework-done', '/student/homeworks/hw_ilya_done'],
      ['student-schedule', '/student/deadlines'],
      ['student-theory', '/student/theory'],
      ['student-info', '/student/info'],
      ['student-info-oge', '/student/info?exam=oge'],
      ['student-number', '/student/numbers/118'],
      // «С ошибками»: what a yellow mark means stands under it.
      ['student-number-mistakes', '/student/numbers/121'],
      ['student-settings', '/settings'],
      ['student-weak-password', '/settings?passwordWeak=1'],
      ['student-notifications', '/notifications'],
      ['student-number-search', '/number-search'],
      ['legal', '/legal'],
      ['legal-privacy', '/legal/privacy'],
      // The window about the AI, with an answer that never arrives.
      ['consent-window', '/dev-ui?open=ai-consent'],
      // The list of thirty sheets of a whiteboard, and the notes over its tools in every state.
      ['board-sheets', '/dev-ui?open=board-sheets'],
      ['board-notes', '/dev-ui?open=board-notes'],
    ],
  },
  {
    // The pupil whose solutions the teacher checks: the school has switched the AI off. His homework in every state.
    login: 'lev@example.com',
    password: PASSWORDS.weak,
    screens: [
      ['no-ai-homeworks', '/student/homeworks'],
      ['no-ai-homework', '/student/homeworks/hw_orphan_1'],
      ['no-ai-homework-sent', '/student/homeworks/hw_orphan_sent'],
      ['no-ai-homework-late', '/student/homeworks/hw_orphan_late'],
      ['no-ai-homework-checked', '/student/homeworks/hw_orphan_checked'],
      ['no-ai-home', '/student'],
      ['no-ai-schedule', '/student/deadlines'],
      // More people may sign up than its video call holds. Its window slides in.
      ['no-ai-lesson-seats', '/student/deadlines?lesson=les_open_nobody', { still: false }],
      // Of the homework that was sent late: who sets the marks, the word and the red deadline.
      ['no-ai-number', '/student/numbers/301'],
      ['no-ai-settings', '/settings'],
    ],
  },
  {
    // Nobody has said anything about the AI yet: he is asked as he comes in, here by a link to a homework, and the window stands over it.
    login: 'kirill@example.com',
    password: PASSWORDS.student,
    screens: [['ask-homework', '/student/homeworks/hw_kirill_overdue1']],
  },
  {
    // He has switched the AI off himself, his parent allows it.
    login: 'sasha@example.com',
    password: PASSWORDS.student,
    screens: [['own-no-homework', '/student/homeworks/hw_sasha_open']],
  },
  {
    login: 'timur@example.com',
    password: PASSWORDS.student,
    screens: [
      ['newcomer-home', '/student'],
      ['newcomer-lesson', '/student/lesson'],
      ['newcomer-homeworks', '/student/homeworks'],
      ['newcomer-schedule', '/student/deadlines'],
    ],
  },
  {
    login: 'artem@example.com',
    password: PASSWORDS.student,
    screens: [
      ['live-lesson', '/student/lesson'],
      ['live-board', '/board/les_live', { still: false }],
      ['live-board-pdf', '/board/les_g_unfinalized/pdf'],
      ['live-call', '/call/les_live', { still: false }],
    ],
  },
  {
    // A lesson of one: its whiteboard has numbers and arrows, no names.
    login: 'dasha@example.com',
    password: PASSWORDS.student,
    screens: [['solo-board', '/board/les_dasha_soon', { still: false }]],
  },
  {
    // A running lesson of two topics with an automatic title; own lessons in the picked day.
    login: 'sofia@example.com',
    password: PASSWORDS.student,
    screens: [
      ['live-lesson-topics', '/student/lesson'],
      ['live-lesson-schedule', '/student/deadlines'],
      // Her parent has switched the AI off.
      ['parent-no-homework', '/student/homeworks/hw_sofia_1'],
    ],
  },
  {
    login: 'teacher@example.com',
    password: PASSWORDS.teacher,
    screens: [
      ['teacher-home', '/teacher'],
      ['teacher-topics', '/teacher/topics'],
      ['teacher-topic', '/teacher/topics/top_linear'],
      ['teacher-students', '/teacher/students'],
      ['teacher-calls', '/teacher/calls'],
      ['teacher-student', '/teacher/students/usr_ilya'],
      ['teacher-student-review', '/teacher/students/usr_ilya/review'],
      ['teacher-student-assign', '/teacher/students/usr_ilya/assign'],
      ['teacher-student-lessons', '/teacher/students/usr_ilya/lessons'],
      ['teacher-student-lessons-none', '/teacher/students/usr_vera/lessons'],
      ['teacher-student-new', '/teacher/students/usr_egor2'],
      ['teacher-lessons', '/teacher/lessons'],
      ['teacher-lesson-new', '/teacher/lessons/new'],
      ['teacher-lesson-new-solo', '/teacher/lessons/new?studentId=usr_ilya'],
      ['teacher-lesson-new-open', '/teacher/lessons/new?kind=open'],
      // A link to a finished homework: unfolded inside «Выполненные ДЗ», scrolled to and flashed.
      ['teacher-review-link', '/teacher/students/usr_ilya/review?assignmentId=hw_ilya_done', { still: false }],
      // Photos the teacher checked by hand: «Проверены учителем».
      ['teacher-review-by-hand', '/teacher/students/usr_maria/review?assignmentId=hw_maria_legacy', { still: false }],
      // Lessons without numbers in «Последние занятия».
      ['teacher-student-no-numbers', '/teacher/students/usr_egor'],
      ['teacher-number-search', '/number-search'],
      ['teacher-consents', '/teacher/students/consents'],
      ['teacher-student-ask', '/teacher/students/usr_kirill'],
      ['teacher-student-no-ai', '/teacher/students/usr_orphan'],
      ['teacher-review-no-ai', '/teacher/students/usr_orphan/review'],
      ['lesson-new-by-note', '/teacher/lessons/new?studentId=usr_kirill'],
      ['draft-new-by-note', '/teacher/homework-plans/new?studentId=usr_kirill'],
    ],
  },
  {
    login: 'teacher@example.com',
    password: PASSWORDS.teacher,
    screens: [
      ['lesson-live', '/teacher/lessons/les_live'],
      ['lesson-tomorrow', '/teacher/lessons/les_ilya_tomorrow'],
      ['lesson-open', '/teacher/lessons/les_open_few'],
      ['lesson-unscheduled', '/teacher/lessons/les_unscheduled'],
      ['lesson-held', '/teacher/lessons/les_held_anna'],
      ['drafts', '/teacher/homework-plans'],
      ['draft-new-chooser', '/teacher/homework-plans/new'],
      ['draft-new', '/teacher/homework-plans/new?studentId=usr_ilya'],
      ['draft-new-lesson', '/teacher/homework-plans/new?lessonId=les_g4'],
      ['draft', '/teacher/homework-plans/hp_ready'],
      ['draft-solo', '/teacher/homework-plans/hp_solo'],
      ['draft-past', '/teacher/homework-plans/hp_past'],
      ['draft-partly', '/teacher/homework-plans/hp_issued'],
      ['draft-full', '/teacher/homework-plans/hp_full'],
      ['teacher-notifications', '/notifications'],
      ['teacher-schedule', '/teacher/schedule'],
      ['teacher-board', '/board/les_live', { still: false }],
      ['teacher-call', '/call/les_live', { still: false }],
      ['teacher-call-upcoming', '/call/les_ilya_tomorrow'],
      ['teacher-call-unscheduled', '/call/les_unscheduled'],
      ['teacher-call-closed', '/call/les_g_unfinalized'],
      ['teacher-call-denied', '/call/les_nope'],
    ],
  },
  {
    // A teacher with a full day: a running lesson and five more after it.
    login: 'teacher2@example.com',
    password: PASSWORDS.teacher,
    screens: [
      ['teacher-day', '/teacher'],
      ['teacher-day-schedule', '/teacher/schedule'],
    ],
  },
  {
    login: 'teacher3@example.com',
    password: PASSWORDS.teacher,
    screens: [
      ['new-teacher-home', '/teacher'],
      ['new-teacher-lessons', '/teacher/lessons'],
      ['new-teacher-schedule', '/teacher/schedule'],
    ],
  },
  {
    // Has not accepted the rules of the platform: they stand in the place of every page.
    login: 'teacher4@example.com',
    password: PASSWORDS.teacher,
    screens: [['terms-gate', '/teacher']],
  },
  {
    login: 'dev@example.com',
    password: PASSWORDS.dev,
    screens: [
      ['dev-topics', '/developer/topics'],
      ['dev-topic', '/developer/topics/top_quadratic'],
      ['dev-topic-edit', '/developer/topics/top_quadratic/edit'],
      ['dev-number', '/developer/topics/top_quadratic/numbers/220'],
      ['dev-accounts', '/developer/accounts'],
      ['dev-calls', '/developer/calls'],
      ['dev-calls-all', '/developer/calls?scope=all'],
      ['dev-student', '/developer/students/usr_kirill'],
      ['dev-consents', '/developer/students/consents'],
      ['dev-lessons', '/developer/lessons'],
      ['dev-schedule', '/developer/schedule'],
      ['dev-panel', '/developer/panel'],
      ['dev-panel-actions', '/developer/panel?tab=actions'],
      ['dev-panel-broadcast', '/developer/panel?tab=broadcast'],
      ['dev-panel-settings', '/developer/panel?tab=settings'],
      ['dev-journal', '/developer/panel/journal'],
      ['dev-journal-broken', '/developer/panel/journal?outcome=broken'],
      ['dev-statistics', '/developer/panel/statistics'],
      ['dev-statistics-custom', '/developer/panel/statistics?period=custom&from=2026-06-01&to=2026-11-30&sort=active'],
      ['dev-statistics-students', '/developer/panel/statistics/students'],
      ['dev-statistics-topic', '/developer/panel/statistics/students?topic=top_quadratic'],
      ['dev-statistics-search', '/developer/panel/statistics/students?q=ан'],
    ],
  },
];

/**
 * Where the screens are looked at. `insets` — the safe area of a real device (the island, the home indicator);
 * `snapshot: false` — the layout is checked, no picture is compared.
 */
export const DEVICES = [
  { name: 'phone', width: 390, height: 844, insets: { top: 47, bottom: 34 }, scheme: 'light', locale: 'ru' },
  { name: 'small', width: 360, height: 640, scheme: 'dark', locale: 'ru' },
  { name: 'tablet', width: 1024, height: 1366, insets: { top: 24, bottom: 20 }, scheme: 'dark', locale: 'ru' },
  // An iPad held upright: the narrowest window with the tablet layout.
  { name: 'narrow', width: 820, height: 1180, insets: { top: 24, bottom: 20 }, scheme: 'light', locale: 'ru' },
  // The same iPad on its side: the lowest window of a tablet, where a header or a row of buttons too many takes the page.
  { name: 'wide', width: 1180, height: 820, insets: { top: 24, bottom: 20 }, scheme: 'light', locale: 'ru' },
  { name: 'english', width: 390, height: 844, insets: { top: 47, bottom: 34 }, scheme: 'light', locale: 'en', snapshot: false },
];
