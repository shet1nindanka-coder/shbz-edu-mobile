// Screens of the visual check, by the demo account that opens them. A new screen is one line here.
// `[name, path]` or `[name, path, { still }]`; `still: false` — the picture moves by itself (cursors, video), so
// only its layout is checked and no snapshot is compared.
const PASSWORDS = { student: 'student123', teacher: 'teacher123', dev: 'developer123' };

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
      ['student-number', '/student/numbers/118'],
      ['student-settings', '/settings'],
      ['student-weak-password', '/settings?passwordWeak=1'],
      ['student-notifications', '/notifications'],
    ],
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
      ['teacher-lessons', '/teacher/lessons'],
      ['teacher-lesson-new', '/teacher/lessons/new'],
      ['teacher-lesson-new-solo', '/teacher/lessons/new?studentId=usr_ilya'],
      ['teacher-lesson-new-open', '/teacher/lessons/new?kind=open'],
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
      ['draft-new', '/teacher/homework-plans/new?studentId=usr_ilya'],
      ['draft', '/teacher/homework-plans/hp_ready'],
      ['teacher-schedule', '/teacher/schedule'],
      ['teacher-board', '/board/les_live', { still: false }],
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
    login: 'dev@example.com',
    password: PASSWORDS.dev,
    screens: [
      ['dev-topics', '/developer/topics'],
      ['dev-topic', '/developer/topics/top_quadratic'],
      ['dev-topic-edit', '/developer/topics/top_quadratic/edit'],
      ['dev-accounts', '/developer/accounts'],
      ['dev-calls', '/developer/calls'],
      ['dev-student', '/developer/students/usr_kirill'],
      ['dev-lessons', '/developer/lessons'],
      ['dev-schedule', '/developer/schedule'],
      ['dev-panel', '/developer/panel'],
      ['dev-panel-actions', '/developer/panel?tab=actions'],
      ['dev-panel-broadcast', '/developer/panel?tab=broadcast'],
      ['dev-panel-settings', '/developer/panel?tab=settings'],
      ['dev-journal', '/developer/panel/journal'],
      ['dev-statistics', '/developer/panel/statistics'],
    ],
  },
];

/** Where the screens are looked at. `snapshot: false` — the layout is checked, no picture is compared. */
export const DEVICES = [
  { name: 'phone', width: 390, height: 844, scheme: 'light', locale: 'ru' },
  { name: 'small', width: 360, height: 640, scheme: 'dark', locale: 'ru' },
  { name: 'tablet', width: 1024, height: 1366, scheme: 'dark', locale: 'ru' },
  { name: 'english', width: 390, height: 844, scheme: 'light', locale: 'en', snapshot: false },
];
