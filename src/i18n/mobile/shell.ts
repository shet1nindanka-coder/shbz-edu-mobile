// Mobile-only strings of the shell: tab bar, app-bar titles, login extras, the settings blocks that exist
// only in the app (biometric lock, reminders, cached data, demo data), the lock screen and local reminders.
// Site texts stay in `dict.nav`, `dict.login`, `dict.settings`, `dict.interface`, `dict.shells`,
// `dict.numberSearch`, `dict.student.notifications`.
const ru = {
  // `dict.nav.*` is lowercase by design («обзор», «дз») and labels the dock; screen headers and "back"
  // links use these titles.
  tabs: {
    overview: "Обзор",
    lesson: "Занятие",
    homeworks: "Домашние задания",
    deadlines: "Расписание",
    theory: "Теория",
    info: "Баллы",
    topics: "Темы",
    students: "Ученики",
    lessons: "Занятия",
    // Same words as dict.planner.lessonsSection.drafts (a test compares them): `screenTitle` reads only this group.
    drafts: "Черновики ДЗ",
    schedule: "Расписание",
    journal: "Журнал",
    calls: "Звонки",
    accounts: "Аккаунты",
    statistics: "Статистика",
    panel: "Дев-панель",
    settings: "Настройки",
    profile: "Профиль",
    more: "Ещё"
  },
  // A section of the site sync that is not built in the app yet (SyncPlaceholderScreen).
  placeholder: {
    title: "Раздел скоро появится",
    hint: "Он уже есть на сайте — в приложение мы его переносим."
  },
  nav: {
    // Label of the teacher's fifth tab, lower-case like the site's section names.
    more: "ещё",
    moreClose: "Закрыть меню",
    // «общая инфа» does not fit a dock item.
    infoShort: "инфа",
    // «дев-панель» is cut on a narrow phone; the dock says «панель».
    panelShort: "панель",
    profile: "Профиль и настройки"
  },
  launch: {
    loading: "Открываем кабинет…",
    failedTitle: "Не удалось открыть кабинет",
    // The text of `dict.connection.offlineAny` (96 R23; a test compares them).
    failedBody: "Нет связи с сервером — нужно проверить интернет и повторить.",
    signInAgain: "Войти заново"
  },
  login: {
    languageAria: "Язык интерфейса",
    sessionNoticeDismiss: "Скрыть сообщение",
    tokenNotRemoved: "Вы вышли, но сохранённый вход не удалось стереть с этого устройства.",
    // Both fields are empty, or one alone; the site has one text, with a full stop.
    empty: "Введите логин и пароль",
    emptyLogin: "Введите логин",
    emptyPassword: "Введите пароль",
    // The second line of «Неверный логин или пароль.»: what to look at. Nobody is addressed: a pupil and a teacher read it.
    hadEdgeSpace: "В пароле был пробел в начале или в конце.",
    hadCyrillic: "Пароль был набран русскими буквами.",
    lockNear: "Ещё несколько ошибок — и вход закроется на 10 минут.",
    loginWas: "Логин был «{login}».",
    demoTitle: "Демо-аккаунты",
    demoShow: "Показать",
    demoHide: "Скрыть",
    demoShowAria: "Показать демо-аккаунты",
    demoHideAria: "Скрыть демо-аккаунты",
    demoNoAccount: "Без аккаунта",
    demoData: "Демо-данные и переключатели"
  },
  // The contact the school has set (`TeacherContact`): on the page of the sign-in, in a student's profile, on a page with nothing to do.
  contact: {
    // The site says «преподавателю»; the word is «Учитель» (owner 09.12.2026).
    signInHelp: "Не получается войти? Напишите учителю:",
    // What it is, and what the press does: after «Написать учителю» a nickname was copied, and nobody wrote to anybody (Вера, Софья, round 10).
    title: "Контакт учителя",
    copy: "Скопировать контакт учителя",
    copyHint: "Скопировать",
    copied: "Скопировано",
    // In the place of the contact, for a while after the press.
    copiedContact: "Скопировано: {contact}"
  },
  settings: {
    // The switch of the hints: the site's «Подсказки» stood alone, without the line that says of what (Мария, Марк).
    hints: "Подсказки на страницах",
    // rows of the profile screen
    // Under one's own name «Баллы ЕГЭ и ОГЭ» was opened as «my points» (Вера).
    scores: "Таблица баллов ЕГЭ и ОГЭ",
    account: "Имя и пароль",
    // Under the name of a girl in place of the role's one form.
    roleStudentFemale: "ученица",
    // Under the name of the account sheet; the site's words, and in English its “Sign-in login” said one thing twice.
    login: "Логин для входа",
    // The button between the name and the passwords: a bare «Сохранить» was taken for the password's as well.
    saveName: "Сохранить имя",
    nameSaved: "Имя сохранено",
    // Under «Новый пароль», before it is typed: the rules came one by one, a press each.
    passwordRules: "От 8 символов, буквы и цифры, без имени и простых слов",
    // The form is of a pupil and of a teacher alike: its words address nobody, where the site says «Повторите», «выберите другой».
    passwordRepeat: "Новый пароль ещё раз",
    // Which field is empty: the site's one text for all three speaks of the new password.
    passwordCurrentEmpty: "Нужен текущий пароль",
    passwordRepeatEmpty: "Нужен новый пароль ещё раз",
    // The site calls such a password «слишком распространён».
    passwordCommon: "Этот пароль слишком простой, нужен другой",
    passwordFromName: "В пароле есть имя или логин, нужен другой",
    // It would be saved with it, and nobody can see it.
    passwordEdgeSpace: "В начале или в конце пароля пробел, он лишний",
    passwordSame: "Новый пароль совпадает с текущим, нужен другой",
    // The refusal after five attempts; {time} counts down.
    passwordWait: "Слишком много попыток. Сменить пароль можно через {time}",
    // The last line of «Выключить проверку нейросетью», apart from its legal text and only while such homeworks exist: nothing said that photos
    // that are attached and not handed in become «сдано, ждёт проверки» (Полина). Up to three names, then how many more.
    aiOffPhotos: "Приложенные фото проверит учитель: {homeworks}",
    aiOffPhotosMore: "{homeworks} и ещё {n}",
    // In the card after it was turned on there, while a homework sent without the AI waits for the teacher; its button is «Домашние задания».
    aiOnWaiting: "Сданное раньше ждёт учителя. Проверить нейросетью можно в самом ДЗ",
    passwordUpdated: "Пароль обновлён",
    // A save that did not go through; what is typed stays.
    nameNotSaved: "Имя не сохранено",
    // The site's «Укажите имя для профиля» says «вы» to a pupil (Мария, round 10).
    nameEmpty: "Имя не может быть пустым",
    passwordNotChanged: "Пароль не изменён",
    // The request had left, and nothing has answered.
    passwordUnknown: "Ответа не было: пароль мог смениться",
    remindersKicker: "Напоминания",
    reminderHomeworkHint: "За сутки и за два часа до срока сдачи.",
    reminderLessonHint: "За 10 минут до занятия и в момент начала.",
    reminderCallsHint: "В 10:00 по Москве в день, когда пора позвонить.",
    remindersDenied: "Уведомления запрещены в настройках устройства. Разрешите их, чтобы получать напоминания.",
    remindersUnavailable: "На этом устройстве напоминания недоступны.",
    remindersInexact: "Без разрешения на точные будильники Android может прислать напоминание с опозданием.",
    remindersExactAllow: "Разрешить",
    dataHint: "Открытые разделы сохраняются и остаются доступны без интернета.",
    connectionOffline: "Нет подключения — показываем сохранённые данные",
    pendingForms: ["{n} изменение ждёт отправки", "{n} изменения ждут отправки", "{n} изменений ждут отправки"],
    refusedForms: [
      "{n} изменение не сохранено: сервер его не принял. Откройте номер, чтобы повторить.",
      "{n} изменения не сохранены: сервер их не принял. Откройте номера, чтобы повторить.",
      "{n} изменений не сохранены: сервер их не принял. Откройте номера, чтобы повторить."
    ],
    // The note about a student and his speed.
    refusedStaffForms: [
      "{n} изменение не сохранено: сервер его не принял. Откройте карточку ученика, чтобы повторить.",
      "{n} изменения не сохранены: сервер их не принял. Откройте карточки учеников, чтобы повторить.",
      "{n} изменений не сохранены: сервер их не принял. Откройте карточки учеников, чтобы повторить."
    ],
    // Not «место» and «записи»: everywhere else those are a place on a lesson and a sign-up for it (round 10).
    clearCache: "Освободить память",
    // In the place of the button. «Сохранённые данные удалены» was read as the work being gone.
    cacheCleared: "Готово, память освобождена",
    clearCacheTitle: "Освободить память?",
    // What goes and what stays: «только копии» did not say of what (Полина, with ten photos that were not sent). The staff has no photos.
    clearCacheBody: "Скачанные файлы и сохранённые страницы загрузятся снова. Фото к ДЗ и заметки останутся.",
    clearCacheStaffBody: "Скачанные файлы и сохранённые страницы загрузятся снова. Заметки останутся.",
    clearCacheConfirm: "Освободить",
    clearCacheOfflineTitle: "Освободить память без подключения?",
    clearCacheOfflineBody:
      "Сейчас нет подключения, и сохранённые данные — всё, что может показать приложение. После этого разделы останутся пустыми, пока связь не вернётся.",
    signOutTitle: "Выйти из аккаунта?",
    // While a video call is on: it ends with the session.
    signOutCall: "Звонок закончится.",
    signOutBody: "Чтобы войти снова, понадобятся логин {login} и пароль.",
    signOutPendingTitle: "Выйти без отправки изменений?",
    signOutPendingBodyForms: [
      "{n} изменение ещё не отправлено. При выходе оно будет удалено с устройства и не сохранится.",
      "{n} изменения ещё не отправлены. При выходе они будут удалены с устройства и не сохранятся.",
      "{n} изменений ещё не отправлено. При выходе они будут удалены с устройства и не сохранятся."
    ],
    // Photos of solutions that are on the phone alone.
    signOutPhotosTitle: "Выйти без отправки фото?",
    signOutPhotosBodyForms: [
      "{n} фото решения ещё не отправлено. При выходе оно удалится с телефона.",
      "{n} фото решений ещё не отправлены. При выходе они удалятся с телефона.",
      "{n} фото решений ещё не отправлены. При выходе они удалятся с телефона."
    ],
    version: "Версия {version}",
    signingOut: "Выходим…"
  },
  // The number search without a connection: under the numbers whose pages are in the phone, or alone.
  numberSearch: {
    offlineOpened: "Без интернета — только номера, которые уже открывали",
    offlineWaits: "Нет интернета. Найдём, когда появится",
    // The field of a student: the site's «Найти номер» was taken for the place of a phone number.
    placeholder: "Номер задачи",
    // Under it, before he types. The site's `studentFormat` says «Номер из ДЗ — … 283005»: one without a homework decided that the
    // search was not for her (Вера).
    start: "Набери первые цифры, например 2",
    // … and when he types letters.
    digitsOnly: "Только цифры: ищем по номеру задачи",
    // In place of the site's «Номеров, которые начинаются на 210, нет. Похожие:»: 021001… under 210 were taken for it.
    notThere: "№ {query} нет",
    notThereNear: "№ {query} нет. Похожие:",
    // … and when nothing begins with the digits, but something ends with them: those are what was looked for (Игорь, round 9).
    ending: "Номера, которые кончаются на\u00a0{query}:",
    // Under them, when there are more than are shown; of a student and of the staff.
    moreEnding: "Есть и другие: добавь цифры спереди",
    moreEndingStaff: "Есть и другие: добавьте цифры спереди"
  },
  // Rows of the student's bell in the app's own words (`studentRowText`): which homework it is and what to do with it. `homework`
  // is its label — «ДЗ 1 · Квадратные функции» or the teacher's own name.
  notifications: {
    newNumbered: "Новое: {homework}",
    newNamed: "Новое ДЗ: {homework}",
    changedNumbered: "Изменено: {homework}",
    changedNamed: "Изменено ДЗ: {homework}",
    // «Проверено: 1 номер засчитан, 2 перерешать»: the first figure says what is counted — «верно 1» was read as «№ 1». Not «верно»: of a
    // right answer to a red number the page says «с ошибками» (Софья, round 9).
    checked: "Проверено: {summary}",
    checkedNothing: "На фото не нашлось номеров из этого ДЗ",
    numberForms: ["{n} номер", "{n} номера", "{n} номеров"],
    correctForms: ["{n} номер засчитан", "{n} номера засчитано", "{n} номеров засчитано"],
    redo: "{n} перерешать",
    teacher: "{n} проверит учитель",
    // After the line of the last check («Верно: 121 · ДЗ выполнено»): every number of the homework is solved.
    done: "ДЗ выполнено",
    // In the place of the numbers and the deadline: the teacher has taken the homework back.
    homeworkCancelled: "ДЗ отменено",
    // Spoken before a row that has not been read; seen by its weight and its dot.
    unread: "Новое",
    // {when} everywhere — «ср, 30 декабря, 20:00» (`bellMoment`), as the deadline is written in the lists.
    numberOne: "Номер {numbers}",
    numbersMany: "Номера {numbers}",
    until: "до {when}",
    newDeadline: "новый срок — до {when}",
    pdfUntil: "PDF доски можно скачать до {when}",
    // The board of a lesson the schedule knows: which one, then when it was.
    boardSaved: "Доска сохранена: {name}",
    boardPdfUntil: "PDF до {when}",
    // A lesson: which one, then when it is, who leads it and what it is about.
    lessonNew: "Назначено занятие: {name}",
    lessonMoved: "Перенесено: {name}",
    lessonCancelled: "Отменено: {name}",
    was: "Было: {when}",
    becomes: "Стало: {when}",
    // The old time is not known.
    newTime: "Новое время: {when}",
    // A row about a time the lesson has left since.
    movedTo: "Перенесено на {when}",
    notInSchedule: "Сейчас его в расписании нет",
    // … of an open lesson that is there, but he has given his place up («Ты в списке» — the words of its window)
    notOnList: "Сейчас тебя нет в списке",
    pickAnother: "Выбери другое занятие",
    // What a lesson is about beside a name that says one of its topics («Открытое занятие · Системы уравнений»): one other, several.
    topicAlso: "Ещё тема: {topics}",
    topicsAlso: "Ещё темы: {topics}",
    // Under the last row, when the server has sent as many as it does: the list just ended (Мария).
    older: "Более ранние здесь не показаны",
    // The check in a row of the teacher (`staffRowText`), in the words of the homework it opens: «верно — 3» stood over 2 green and 1
    // yellow, and «вам на проверку» was the third name of «на проверку».
    staffChecked: "автопроверка: {summary}",
    staffCredited: "засчитано — {n}",
    staffNotSolved: "не решено — {n}",
    staffToReview: "на проверку — {n}"
  },
  biometrics: {
    title: "Вход по биометрии",
    hint: "Спрашивать отпечаток пальца или лицо при открытии приложения.",
    // No brand in the system prompt (93-sync-shell §2.7): the OS already names the app.
    prompt: "Подтвердите вход",
    confirmEnable: "Подтвердите, чтобы включить блокировку",
    notEnrolled: "Сначала добавьте отпечаток пальца или лицо в настройках устройства.",
    unavailable: "На этом устройстве биометрия недоступна.",
    failed: "Не удалось подтвердить личность. Попробуйте ещё раз.",
    lockout: "Слишком много попыток. Попробуйте позже или войдите по паролю.",
    lockedTitle: "Приложение заблокировано",
    lockedBody: "Подтвердите личность, чтобы продолжить.",
    unlock: "Разблокировать",
    usePassword: "Войти по паролю"
  },
  reminders: {
    channelName: "Напоминания",
    homeworkTitle: "Скоро срок",
    homeworkBody: "{homework} · {topic} — сдать до {deadline}",
    lessonSoonTitle: "Занятие через 10 минут",
    lessonStartTitle: "Занятие началось",
    lessonBody: "{title}"
  },
  demo: {
    title: "Демо-данные",
    resetData: "Сбросить демо-данные",
    resetConfirmTitle: "Сбросить демо-данные?",
    resetConfirmBody: "Все изменения, сделанные в приложении, будут удалены, а данные вернутся к исходным.",
    resetDone: "Демо-данные восстановлены."
  }
};

const en: typeof ru = {
  tabs: {
    overview: "Overview",
    lesson: "Lesson",
    homeworks: "Homework",
    deadlines: "Schedule",
    theory: "Theory",
    info: "Scores",
    topics: "Topics",
    students: "Students",
    lessons: "Lessons",
    drafts: "Homework drafts",
    schedule: "Schedule",
    journal: "Log",
    calls: "Calls",
    accounts: "Accounts",
    statistics: "Statistics",
    panel: "Dev panel",
    settings: "Settings",
    profile: "Profile",
    more: "More"
  },
  placeholder: {
    title: "This section is coming soon",
    hint: "It is already on the website; we are bringing it to the app."
  },
  nav: {
    more: "more",
    moreClose: "Close the menu",
    infoShort: "info",
    panelShort: "panel",
    profile: "Profile and settings"
  },
  launch: {
    loading: "Opening your account…",
    failedTitle: "Could not open your account",
    failedBody: "No connection to the server. Check your internet and try again.",
    signInAgain: "Sign in again"
  },
  login: {
    languageAria: "Interface language",
    sessionNoticeDismiss: "Hide the message",
    tokenNotRemoved: "You are signed out, but the saved sign-in could not be removed from this device.",
    empty: "Enter the login and the password",
    emptyLogin: "Enter the login",
    emptyPassword: "Enter the password",
    hadEdgeSpace: "The password had a space at the start or end.",
    hadCyrillic: "The password was typed in Russian letters.",
    lockNear: "A few more mistakes and sign-in locks for 10 minutes.",
    loginWas: "The login was “{login}”.",
    demoTitle: "Demo accounts",
    demoShow: "Show",
    demoHide: "Hide",
    demoShowAria: "Show demo accounts",
    demoHideAria: "Hide demo accounts",
    demoNoAccount: "No account",
    demoData: "Demo data and switches"
  },
  contact: {
    signInHelp: "Can't sign in? Write to your teacher:",
    title: "Teacher contact",
    copy: "Copy the teacher's contact",
    copyHint: "Copy",
    copied: "Copied",
    copiedContact: "Copied: {contact}"
  },
  settings: {
    hints: "Hints on the pages",
    scores: "EGE and OGE score tables",
    account: "Name and password",
    roleStudentFemale: "student",
    login: "Login",
    saveName: "Save name",
    nameSaved: "Name saved",
    passwordRules: "At least 8 characters, letters and digits, not your name or a common word",
    passwordRepeat: "New password again",
    passwordCurrentEmpty: "The current password is needed",
    passwordRepeatEmpty: "The new password is needed again",
    passwordCommon: "This password is too simple, choose another one",
    passwordFromName: "The password contains your name or login, choose another one",
    passwordEdgeSpace: "There is a space at the start or end of the password",
    passwordSame: "The new password is the same as the current one",
    passwordWait: "Too many attempts. You can change the password in {time}",
    aiOffPhotos: "Your teacher will check the attached photos: {homeworks}",
    aiOffPhotosMore: "{homeworks} and {n} more",
    aiOnWaiting: "What you submitted earlier is with your teacher. AI can check it from the homework itself",
    passwordUpdated: "Password updated",
    nameNotSaved: "Name not saved",
    nameEmpty: "The name cannot be empty",
    passwordNotChanged: "Password not changed",
    passwordUnknown: "No answer: the password may have changed",
    remindersKicker: "Reminders",
    reminderHomeworkHint: "A day and two hours before the deadline.",
    reminderLessonHint: "10 minutes before the lesson and when it starts.",
    reminderCallsHint: "At 10:00 Moscow time on the day a call becomes due.",
    remindersDenied: "Notifications are turned off in the device settings. Allow them to get reminders.",
    remindersUnavailable: "Reminders are not available on this device.",
    remindersInexact: "Without permission for exact alarms, Android may deliver a reminder late.",
    remindersExactAllow: "Allow",
    dataHint: "Sections you have opened are saved and stay available offline.",
    connectionOffline: "No connection — showing saved data",
    pendingForms: ["{n} change is waiting to be sent", "{n} changes are waiting to be sent"],
    refusedForms: [
      "{n} change was not saved: the server did not accept it. Open the problem to try again.",
      "{n} changes were not saved: the server did not accept them. Open the problems to try again."
    ],
    refusedStaffForms: [
      "{n} change was not saved: the server did not accept it. Open the student's card to try again.",
      "{n} changes were not saved: the server did not accept them. Open the students' cards to try again."
    ],
    clearCache: "Free up storage",
    cacheCleared: "Done, storage freed",
    clearCacheTitle: "Free up storage?",
    clearCacheBody: "Downloaded files and saved pages will load again. Homework photos and notes stay.",
    clearCacheStaffBody: "Downloaded files and saved pages will load again. Notes stay.",
    clearCacheConfirm: "Free up storage",
    clearCacheOfflineTitle: "Free up storage while offline?",
    clearCacheOfflineBody:
      "There is no connection right now, and saved data is all the app can show. After that, sections stay empty until the connection returns.",
    signOutTitle: "Sign out?",
    signOutCall: "The call will end.",
    signOutBody: "To sign in again you will need the login {login} and the password.",
    signOutPendingTitle: "Sign out without sending your changes?",
    signOutPendingBodyForms: [
      "{n} change has not been sent yet. Signing out deletes it from this device, and it will not be saved.",
      "{n} changes have not been sent yet. Signing out deletes them from this device, and they will not be saved."
    ],
    signOutPhotosTitle: "Sign out without sending your photos?",
    signOutPhotosBodyForms: [
      "{n} photo of your solution has not been sent yet. Signing out deletes it from this phone.",
      "{n} photos of your solutions have not been sent yet. Signing out deletes them from this phone."
    ],
    version: "Version {version}",
    signingOut: "Signing out…"
  },
  numberSearch: {
    offlineOpened: "Offline: only the problems opened before",
    offlineWaits: "No internet. We will find it once you are back online",
    placeholder: "Problem number",
    start: "Type the first digits, for example 2",
    digitsOnly: "Digits only: the search goes by problem number",
    notThere: "There is no No. {query}",
    notThereNear: "There is no No. {query}. Similar:",
    ending: "Numbers ending in\u00a0{query}:",
    moreEnding: "There are more: add the first digits",
    moreEndingStaff: "There are more: add the first digits"
  },
  notifications: {
    newNumbered: "New: {homework}",
    newNamed: "New homework: {homework}",
    changedNumbered: "Changed: {homework}",
    changedNamed: "Changed homework: {homework}",
    checked: "Checked: {summary}",
    checkedNothing: "None of this homework's problems were found in the photos",
    numberForms: ["{n} problem", "{n} problems"],
    correctForms: ["{n} problem done", "{n} problems done"],
    redo: "{n} to redo",
    teacher: "{n} for the teacher",
    done: "homework done",
    homeworkCancelled: "Homework cancelled",
    unread: "New",
    numberOne: "Problem {numbers}",
    numbersMany: "Problems {numbers}",
    until: "due {when}",
    newDeadline: "new deadline: {when}",
    pdfUntil: "You can download the whiteboard PDF until {when}",
    boardSaved: "Board saved: {name}",
    boardPdfUntil: "PDF until {when}",
    lessonNew: "Lesson scheduled: {name}",
    lessonMoved: "Moved: {name}",
    lessonCancelled: "Cancelled: {name}",
    was: "Was: {when}",
    becomes: "Now: {when}",
    newTime: "New time: {when}",
    movedTo: "Moved to {when}",
    notInSchedule: "It is not in the schedule now",
    notOnList: "You are not on the list now",
    pickAnother: "Pick another lesson",
    topicAlso: "One more topic: {topics}",
    topicsAlso: "More topics: {topics}",
    older: "Earlier ones are not shown here",
    staffChecked: "AI check: {summary}",
    staffCredited: "counted — {n}",
    staffNotSolved: "not solved — {n}",
    staffToReview: "to review — {n}"
  },
  biometrics: {
    title: "Biometric sign-in",
    hint: "Ask for your fingerprint or face when the app opens.",
    prompt: "Confirm sign-in",
    confirmEnable: "Confirm to turn the lock on",
    notEnrolled: "Add a fingerprint or face in the device settings first.",
    unavailable: "Biometrics are not available on this device.",
    failed: "Could not confirm your identity. Please try again.",
    lockout: "Too many attempts. Try again later or sign in with your password.",
    lockedTitle: "The app is locked",
    lockedBody: "Confirm your identity to continue.",
    unlock: "Unlock",
    usePassword: "Sign in with password"
  },
  reminders: {
    channelName: "Reminders",
    homeworkTitle: "Deadline coming up",
    homeworkBody: "{homework} · {topic} — due {deadline}",
    lessonSoonTitle: "Lesson in 10 minutes",
    lessonStartTitle: "The lesson has started",
    lessonBody: "{title}"
  },
  demo: {
    title: "Demo data",
    resetData: "Reset demo data",
    resetConfirmTitle: "Reset demo data?",
    resetConfirmBody: "Every change made in the app will be removed and the data will return to its initial state.",
    resetDone: "Demo data restored."
  }
};

export const shell = { ru, en };
