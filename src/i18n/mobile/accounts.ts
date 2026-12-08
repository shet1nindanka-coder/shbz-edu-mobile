// Mobile-only strings of the developer's «Аккаунты» screen (teachers, students, passwords).
// Site texts stay in `dict.students.*` (the toolbar, the directory, the managers).
const ru = {
  // The site shows a table row with buttons; here a row is one touch target that opens a sheet.
  row: {
    teacherActions: "Действия с аккаунтом учителя",
    studentActions: "Пароль и удаление аккаунта"
  },
  create: {
    // The header button of a phone: «Новый аккаунт» does not fit next to the title switch.
    short: "Новый"
  },
  // Accessible names that start with the visible label («Сменить пароль»), so voice control finds the
  // control by what it shows; the site's aria strings reword it in English.
  a11y: {
    resetStudentPassword: "Сменить пароль ученика",
    resetTeacherPassword: "Сменить пароль учителя"
  }
};

const en: typeof ru = {
  row: {
    teacherActions: "Teacher account actions",
    studentActions: "Password and account deletion"
  },
  create: {
    // Part of the accessible name «New account» (WCAG 2.5.3): voice control finds the button by what it shows.
    short: "New"
  },
  a11y: {
    resetStudentPassword: "Reset password for the student",
    resetTeacherPassword: "Reset password for the teacher"
  }
};

export const accounts = { ru, en };
