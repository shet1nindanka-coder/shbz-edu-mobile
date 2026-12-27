// Mobile-only strings of the developer's «Аккаунты» screen (teachers, students, passwords).
// Site texts stay in `dict.students.*` (the toolbar, the directory, the managers).
const ru = {
  // The site shows a table row with buttons; here a teacher row is one touch target that opens a sheet (a
  // student row opens the student's card, 94 R5).
  row: {
    teacherActions: "Действия с аккаунтом учителя",
    noLessonsAhead: "занятий впереди нет"
  },
  create: {
    // The header button of a phone: «Новый аккаунт» does not fit next to the title switch.
    short: "Новый",
    // Without an answer: the site's line is about the database.
    failed: "Не удалось создать аккаунт. Попробуйте ещё раз."
  },
  // Under the field of a password while it is too short, without a letter or a digit: the site names one of the three at a time.
  passwordRules: "От 8 символов, буквы и цифры",
  // … when it is the name or the login: the site calls it «слишком распространён», and the reason is another one. As in «Настройки».
  passwordFromName: "В пароле есть имя или логин, нужен другой",
  // Accessible names that start with the visible label («Сменить пароль»), so voice control finds the
  // control by what it shows; the site's aria strings reword it in English.
  a11y: {
    resetTeacherPassword: "Сменить пароль учителя"
  }
};

const en: typeof ru = {
  row: {
    teacherActions: "Teacher account actions",
    noLessonsAhead: "no lessons ahead"
  },
  create: {
    // Part of the accessible name «New account» (WCAG 2.5.3): voice control finds the button by what it shows.
    short: "New",
    failed: "Could not create the account. Please try again."
  },
  passwordRules: "At least 8 characters, letters and digits",
  passwordFromName: "The password contains the name or the login, choose another one",
  a11y: {
    resetTeacherPassword: "Reset password for the teacher"
  }
};

export const accounts = { ru, en };
