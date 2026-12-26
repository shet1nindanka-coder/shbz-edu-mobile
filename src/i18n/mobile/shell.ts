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
    demoTitle: "Демо-аккаунты",
    demoShow: "Показать",
    demoHide: "Скрыть",
    demoShowAria: "Показать демо-аккаунты",
    demoHideAria: "Скрыть демо-аккаунты",
    demoNoAccount: "Без аккаунта",
    demoData: "Демо-данные и переключатели"
  },
  settings: {
    // rows of the profile screen
    scores: "Баллы ЕГЭ и ОГЭ",
    account: "Имя и пароль",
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
    clearCache: "Очистить кэш",
    cacheCleared: "Сохранённые данные удалены.",
    clearCacheOfflineTitle: "Очистить кэш без подключения?",
    clearCacheOfflineBody:
      "Сейчас нет подключения, и сохранённые данные — всё, что может показать приложение. После очистки разделы останутся пустыми, пока связь не вернётся.",
    signOutPendingTitle: "Выйти без отправки изменений?",
    signOutPendingBodyForms: [
      "{n} изменение ещё не отправлено. При выходе оно будет удалено с устройства и не сохранится.",
      "{n} изменения ещё не отправлены. При выходе они будут удалены с устройства и не сохранятся.",
      "{n} изменений ещё не отправлено. При выходе они будут удалены с устройства и не сохранятся."
    ],
    version: "Версия {version}",
    signingOut: "Выходим…"
  },
  // Rows of the student's bell in the app's own words (`studentRowText`): which homework it is and what to do with it. `homework`
  // is its label — «ДЗ 1 · Квадратные функции» or the teacher's own name.
  notifications: {
    newNumbered: "Новое: {homework}",
    newNamed: "Новое ДЗ: {homework}",
    changedNumbered: "Изменено: {homework}",
    changedNamed: "Изменено ДЗ: {homework}",
    // «Проверено: 1 номер верно, 2 перерешать»: the first figure takes `numberForms` — «верно 1» was read as «№ 1».
    checked: "Проверено: {summary}",
    checkedNothing: "На фото не нашлось номеров из этого ДЗ",
    numberForms: ["{n} номер", "{n} номера", "{n} номеров"],
    correct: "{n} верно",
    redo: "{n} перерешать",
    teacher: "{n} проверит учитель",
    // After the line of the last check («Верно: 121 · ДЗ выполнено»): every number of the homework is solved.
    done: "ДЗ выполнено"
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
    demoTitle: "Demo accounts",
    demoShow: "Show",
    demoHide: "Hide",
    demoShowAria: "Show demo accounts",
    demoHideAria: "Hide demo accounts",
    demoNoAccount: "No account",
    demoData: "Demo data and switches"
  },
  settings: {
    scores: "EGE and OGE scores",
    account: "Name and password",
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
    clearCache: "Clear cache",
    cacheCleared: "Saved data has been removed.",
    clearCacheOfflineTitle: "Clear the cache while offline?",
    clearCacheOfflineBody:
      "There is no connection right now, and saved data is all the app can show. After clearing, sections stay empty until the connection returns.",
    signOutPendingTitle: "Log out without sending your changes?",
    signOutPendingBodyForms: [
      "{n} change has not been sent yet. Logging out deletes it from this device, and it will not be saved.",
      "{n} changes have not been sent yet. Logging out deletes them from this device, and they will not be saved."
    ],
    version: "Version {version}",
    signingOut: "Signing out…"
  },
  notifications: {
    newNumbered: "New: {homework}",
    newNamed: "New homework: {homework}",
    changedNumbered: "Changed: {homework}",
    changedNamed: "Changed homework: {homework}",
    checked: "Checked: {summary}",
    checkedNothing: "None of this homework’s problems were found in the photos",
    numberForms: ["{n} problem", "{n} problems"],
    correct: "{n} correct",
    redo: "{n} to redo",
    teacher: "{n} for the teacher",
    done: "homework done"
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
