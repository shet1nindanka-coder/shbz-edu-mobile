// Словарь раздела учеников и аккаунтов: /teacher/students/**, /teacher/accounts,
// проверка и выдача ДЗ, создание аккаунтов, сброс паролей.
// Обе языковые версии рядом — английская типизирована русской, лишний или
// пропущенный ключ не соберётся. Подстановки — {имя}, формы по числу — массивы
// (ru: 1/2/5, en: 1/2), см. format() и plural() в lib/i18n.
export const studentsRu = {
  // /teacher/students — список учеников и форма добавления.
  favorites: {
    add: "Добавить в избранное: {name}",
    remove: "Убрать из избранного: {name}",
    failed: "Не получилось — проверьте связь и нажмите ещё раз."
  },
  toolbar: {
    // На 375 px «Найти ученика» обрезалось; заодно подсказывает, что ищется и по логину (09.12.2026).
    searchPlaceholder: "Имя или логин",
    panelTitle: "Какие ученики показаны",
    show: "Показывать",
    activity: "Активность",
    activityActive: "Занимались за неделю",
    activityInactive: "Не занимались 2+ недели",
    homework: "ДЗ",
    homeworkHas: "Есть ДЗ в работе",
    homeworkNone: "Нет ДЗ в работе",
    sort: "Порядок",
    sortName: "По имени",
    sortNew: "Сначала новые",
    any: "Любая",
    anyHomework: "Любое",
    resetAll: "Сбросить фильтры",
    done: "Готово",
    filtersOn: "Включено фильтров: {n}",
    removeFilter: "Убрать фильтр «{label}»",
    found: "Найдено: {n}",
    emptyTitle: "Под фильтры никто не подходит",
    emptyHint: "Ослабьте фильтры или сбросьте их."
  },
  row: {
    // Род — по имени ученика (guessNameGender); не угадали — без рода (QA ночь 10.12.2026).
    lastActive: { male: "занимался {when}", female: "занималась {when}", unknown: "активность: {when}" },
    neverActive: "ещё не занимался",
    today: "сегодня",
    yesterday: "вчера",
    daysAgo: ["{n} день назад", "{n} дня назад", "{n} дней назад"],
    homeworkInWork: "ДЗ до {date}",
    // Ближайшее занятие ученика (до двух недель вперёд) — QA 09.12.2026.
    lessonToday: "занятие сегодня в {time}",
    lessonTomorrow: "занятие завтра в {time}",
    lessonOn: "занятие {date} в {time}",
    // Сколько номеров сейчас «не решено» (RED); статусы — словами.
    notSolved: "не решено: {n}"
  },
  list: {
    kicker: "Ученики",
    title: "Аккаунты и прогресс",
    addStudent: "Добавить ученика",
    currentStudents: "Ученики",
    empty: "Пока ни одного ученика не добавлено.",
    colStudent: "Ученик",
    colLogin: "Логин",
    colActions: "Действия",
    loginLabel: "Логин",
    viewProgress: "Смотреть прогресс",
    delete: "Удалить",
    deleteTitle: "Удалить ученика?",
    notices: {
      studentCreated: "Новый ученик успешно добавлен. Ему уже можно входить в систему.",
      studentInvalid: "Укажите имя, логин и пароль: минимум 8 символов, обязательно буквы и цифры.",
      studentExists: "Ученик с таким логином уже существует.",
      studentSave: "Не удалось создать ученика. Проверьте подключение к PostgreSQL и повторите попытку.",
      studentRateLimited: "Слишком много попыток создать учеников за короткое время. Подождите несколько минут.",
      studentDeleted: "Ученик удалён. Список и статистика уже обновлены.",
      studentDelete: "Не удалось удалить ученика. Повторите попытку ещё раз.",
      studentDeleteMissing: "Такого ученика уже нет в системе.",
      passwordReset: "Пароль ученика обновлён, все его сессии завершены. Передайте ученику новый пароль.",
      passwordInvalid: "Новый пароль не подходит: минимум 8 символов, обязательно буквы и цифры.",
      passwordMissing: "Такого ученика уже нет в системе.",
      passwordSave: "Не удалось сменить пароль. Повторите попытку ещё раз.",
      passwordRateLimited: "Слишком много смен пароля за короткое время. Подождите несколько минут."
    }
  },
  // Шапка карточки ученика и вкладки.
  // Вкладка «Об ученике»: сводка для учителя, который видит ученика впервые.
  about: {
    emptyTitle: "Об ученике пока нечего рассказать",
    emptyHint: "Сводка появится сама, когда у ученика будут отметки по номерам, занятия или ДЗ.",
    emptyAssign: "Выдать ДЗ",
    emptyCompose: "Составить занятие",
    today: "сегодня",
    yesterday: "вчера",
    daysAgoForms: ["{n} день назад", "{n} дня назад", "{n} дней назад"],
    portrait: {
      title: "Коротко от ИИ",
      // {date} — когда резюме написано.
      updated: "Обновлено {date}",
      refresh: "Обновить",
      writing: "ИИ пишет резюме…",
      failed: "Не удалось написать резюме. Попробуйте обновить позже.",
      empty: "Резюме пока нет — нажмите «Обновить».",
      waiting: "Резюме появится, когда ученик начнёт решать: после первых отметок по номерам, начатого ДЗ или занятия с итогами.",
      hint: "Резюме пишется по фактам ниже и обновляется само после новых занятий и проверок, не чаще раза в день."
    },
    current: {
      title: "Что решает сейчас",
      noTopics: "Отметок по номерам пока нет.",
      progress: "решено {percent}% · верно {green}, с ошибками {yellow}, не решено {red} из {total}",
      lessons: "Последние занятия",
      noLessons: "Занятий пока не было.",
      // Без рода: пол ученика не хранится, «решил» о девочке звучит неверно (QA 10.12.2026).
      lessonResult: "решено {solved}, с ошибками {partial}, не решено {notSolved}, без попытки {skipped} из {total}",
      lessonUnmarked: "итоги ещё не отмечены · номеров: {total}",
      lessonPartlyMarked: "без отметки {n}",
      untitledLesson: "Занятие",
      homeworks: "Последние ДЗ",
      noHomeworks: "ДЗ пока не выдавалось.",
      homeworkResult: "решено {solved} из {total}",
      homeworkDeadline: "до {date}",
      noTopicHomework: "ДЗ",
      state: { done: "выполнено", partial: "в работе", untouched: "не начато", overdue: "просрочено" }
    },
    level: {
      title: "Уровень и темп",
      speed: "Скорость",
      speedValue: "{n} из 10",
      speedNotSet: "не указана",
      clean: "Решает верно",
      cleanValue: "{percent}% отмеченных номеров",
      counts: "верно {green} · с ошибками {yellow} · не решено {red}",
      noMarks: "отметок пока нет",
      recent: "Решено",
      recentValue: "за 7 дней — {week}, за 30 дней — {month}",
      weeks: "По неделям",
      weeksAria: "Решено по неделям, от старой к текущей",
      lesson: "На занятии",
      lessonValueForms: [
        "в среднем {n} номер, из них решает {solved}",
        "в среднем {n} номера, из них решает {solved}",
        "в среднем {n} номеров, из них решает {solved}"
      ],
      noLessons: "занятий с итогами пока не было",
      levels: "Уровни",
      // {level} — самый высокий уровень решённых номеров темы.
      topicLevel: "{topic} — решено до уровня {level}",
      noLevels: "уровни появятся после первых решённых номеров"
    },
    weak: {
      title: "Ошибки и слабые места",
      errors: "Ошибки в ДЗ за 30 дней",
      noErrors: "Ошибок в ДЗ за 30 дней нет.",
      // Виды ошибок автопроверки простыми словами (ключи — словарь ERROR_KINDS, без проблем фото).
      kinds: {
        METHOD: "выбирает неверный способ решения",
        FORMULA: "неверно применяет формулу",
        DOMAIN: "забывает про область допустимых значений",
        LOST_ROOT: "теряет корень или берёт лишний",
        ALGEBRA: "ошибается в преобразованиях",
        BRACKETS: "ошибается, когда раскрывает скобки",
        SIGN: "путает или теряет знак",
        ARITHMETIC: "ошибается в вычислениях",
        TRANSCRIPTION: "ошибается, когда переписывает",
        INCOMPLETE: "не доводит решение до ответа"
      },
      errorTopics: "Больше всего ошибок в темах",
      redTopics: "Не решено",
      // {topic} — тема или вид ошибки, {n} — сколько номеров не решено или сколько раз ошибся.
      topicCount: "{topic} — {n}",
      noRed: "Нерешённых номеров нет.",
      lessonNotSolved: "На последних занятиях не решено номеров: {n}",
    },
    discipline: {
      title: "Дисциплина",
      attendance: "Посещаемость за 2 месяца",
      attendanceValue: "присутствие {present} · опоздания {late} · пропуски {absent} · по уважительной {excused}",
      noAttendance: "отметок посещаемости нет",
      homework: "ДЗ за 2 месяца",
      homeworkValue: "выполнено {done} · частично {partial} · не начато {untouched}",
      homeworkOverdue: "из незавершённых просрочено: {n}",
      noHomework: "ДЗ не выдавались",
      activity: "Активность",
      activeDays: "дней с активностью: {n} из последних 30",
      lastActivity: "последняя отметка — {when}",
      noActivity: "отметок пока нет"
    },
    notes: {
      title: "Заметка и скорость",
      hint: "Заполняют учителя. Заметку читают другие учителя и ИИ при подборе; ученик её не видит."
    }
  },
  detail: {
    backToAll: "← Ко всем ученикам",
    report: "Отчёт",
    reportAria: "Скачать отчёт об ученике (PDF)",
    report7d: "За 7 дней",
    report30d: "За 30 дней",
    reportYear: "За учебный год",
    moreActions: "Ещё действия",
    deleteStudent: "Удалить ученика",
    tabsAria: "Разделы ученика",
    tabAbout: "Об ученике",
    tabAboutShort: "Сводка",
    tabReview: "Проверка ДЗ",
    tabReviewWithCount: "Проверка ДЗ · {n}",
    tabAssign: "Выдать ДЗ",
    tabLessons: "Занятия",
    // Узкий телефон (TeacherStudentTabs): полные подписи не помещаются в одну строку сегмента.
    tabReviewShort: "Проверка",
    tabReviewShortWithCount: "Проверка · {n}",
    tabAssignShort: "Выдать"
  },
  // Вкладка «Проверка ДЗ»: страница и список проверки.
  review: {
    title: "Проверка домашних заданий",
    dbOutdated: "Раздел ДЗ появится после обновления базы данных до актуальной версии.",
    emptyTitle: "ДЗ пока не выдано",
    emptyHint: "Выдайте первое ДЗ во вкладке «Выдать ДЗ».",
    verdict: {
      CORRECT: { chip: "ИИ: Верно", short: "верно" },
      INCORRECT: { chip: "ИИ: Ошибка", short: "ошибка" },
      UNCERTAIN: { chip: "ИИ: на проверке", short: "на проверке" }
    },
    runForms: ["{n} запуск", "{n} запуска", "{n} запусков"],
    // Правка уже выданного ДЗ ИИ по просьбе учителя (components/homework-ai-edit.tsx).
    aiEdit: {
      open: "Изменить с ИИ",
      instructionLabel: "Что изменить в ДЗ",
      instructionPlaceholder: "Например: убери 283005, добавь два номера по процентам",
      instructionRequired: "Напишите, что изменить в ДЗ.",
      submit: "Изменить ДЗ",
      submitting: "Отправляем…",
      cancel: "Отмена",
      note: "Изменение применится сразу, ученик получит уведомление. Номера, которые он уже решал или сдавал на проверку, останутся.",
      requestFailed: "Не удалось отправить просьбу.",
      // {instruction} — текст просьбы учителя.
      pending: "ИИ меняет набор по просьбе «{instruction}»…",
      done: "ИИ изменил ДЗ: добавлено {added}, убрано {removed}.",
      failedPrefix: "ИИ не изменил ДЗ."
    },
    errors: {
      saveStatus: "Не удалось сохранить статус.",
      cancel: "Не удалось отменить ДЗ."
    },
    injectionTitle: "На фото найдена надпись-инструкция для ИИ",
    injectionUnreliable: "Вердикты этой проверки могут быть недостоверны.",
    completed: "Выполнено",
    overdue: "Просрочено",
    issuedAt: "Выдано {date}",
    deadlineUntil: "дедлайн до {date}",
    // ДЗ файлом: задания и ответы — отдельными PDF.
    downloadTasks: "Задания · PDF",
    downloadAnswers: "Ответы · PDF",
    cancelLabel: "Отменить ДЗ",
    cancelTitle: "Отменить ДЗ?",
    cancelLine1: "ДЗ будет удалено, дедлайны сняты с его номеров.",
    cancelFilesBefore: "Вместе с ним ",
    cancelFilesStrong: "безвозвратно удалятся присланные учеником файлы",
    cancelFilesPhotos: " фото решений — {n}",
    cancelFilesChecks: " результаты ИИ-проверок — {n}",
    cancelFilesAfter: ". Скачать их потом будет неоткуда.",
    cancelLine3: "Выставленные статусы по номерам сохранятся. Это действие нельзя отменить.",
    cancelConfirm: "Да, отменить",
    cancelPending: "Отменяем…",
    // Карточка ДЗ: статусы — точка и число (подпись — для скринридера и во всплывающей подсказке),
    // срок — крупно справа с отсчётом, PDF — меню, отмена — в «⋯».
    statusSolved: "Решено",
    statusRed: "Красные",
    statusUnmarked: "Не отмечено",
    statusAria: "Статусы номеров",
    deadlineLabel: "Срок",
    deadlineToday: "сегодня",
    deadlineTomorrow: "завтра",
    deadlineInForms: ["через {n} день", "через {n} дня", "через {n} дней"],
    deadlineOverdueToday: "просрочено",
    deadlineOverdueForms: ["просрочено на {n} день", "просрочено на {n} дня", "просрочено на {n} дней"],
    issuedOn: "выдано {date}",
    // Кто выдал ДЗ (решение владельца 09.12.2026); род — по имени, не угадали — «unknown».
    issuedBy: {
      female: "выдала {name} {date}",
      male: "выдал {name} {date}",
      unknown: "выдано {date}, {name}",
      self: "выдали вы {date}"
    },
    // У чужого ДЗ пункт отмены неактивен: отмена стирает фото и историю проверок.
    cancelOnlyIssuer: "Отменить может только выдавший",
    pdfTasks: "Задания (PDF)",
    pdfAnswers: "Ответы (PDF)",
    moreActions: "Ещё действия с ДЗ",
    lastAutoCheck: "Последняя автопроверка — {date}",
    noPhotos: "Ученик пока не прикладывал фото решений к этому ДЗ.",
    numbers: "Номера",
    number: "№ {n}",
    recognized: "Распознано: {answer}",
    diagnosticsSummary: "Служебная диагностика · видно только вам",
    copySuspected: "Похоже на списанное",
    injectionNote: "Надпись-инструкция на фото",
    historyTitle: "История проверок",
    current: "Текущая",
    failed: "Сбой",
    running: "Выполняется",
    countCorrect: "Верно {n}",
    countIncorrect: "Ошибка {n}",
    countUncertain: "На проверке {n}",
    showVerdicts: "Показать вердикты по номерам",
    attemptPhotos: "Фото этой попытки",
    showDiagnostics: "Показать служебную диагностику",
    hideDiagnostics: "Скрыть диагностику на время занятия",
    completedHomeworks: "Выполненные ДЗ ({n})"
  },
  // Вкладка «Выдать ДЗ»: страница и доска выбора номеров.
  assign: {
    title: "Выдать домашнее задание",
    dbOutdated: "Выдача ДЗ появится здесь после обновления базы данных до актуальной версии.",
    noTopics: "Темы пока не добавлены",
    selectNumbersAndDeadline: "Выберите номера и укажите дедлайн.",
    assignFailed: "Не удалось выдать ДЗ.",
    assigned: "ДЗ выдано. Посмотреть его можно во вкладке «Проверка ДЗ».",
    // Со ссылкой на карточку выданного ДЗ в «Проверке ДЗ» (QA 09.12.2026).
    assignedShort: "ДЗ выдано.",
    openAssigned: "Открыть ДЗ",
    topic: "Тема",
    topicOption: "{title} · {count}",
    // {label} — строка темы из topicOption, {n} — сколько её номеров выбрано в это ДЗ.
    topicOptionSelected: "{label} · выбрано {n}",
    numberForms: ["{n} номер", "{n} номера", "{n} номеров"],
    selected: "Выбрано: {n}",
    selectedAcrossTopics: "Выбрано: {n} · тем: {topics}",
    titlePlaceholder: "Название (необязательно)",
    deadlinePlaceholder: "Дедлайн",
    assigning: "Выдаем…",
    assign: "Выдать ДЗ",
    pickWithAi: "Подобрать ИИ",
    clearSelection: "Снять выбор",
    steps: "1. Кликните по номерам ниже, чтобы выбрать их — можно в нескольких темах, выбор сохраняется · 2. Задайте дедлайн · 3. Нажмите «Выдать ДЗ».",
    alreadyAssigned: "Уже в ДЗ до {date}"
  },
  // Вкладка «Занятия».
  lessons: {
    title: "Занятия и итоги",
    description:
      "Проведённые и запланированные занятия ученика. Отмечайте итоги светофором, правьте наборы и пересобирайте подбор.",
    status: {
      PLANNED: "Запланировано",
      ACTIVE: "Идёт",
      FINISHED: "Завершено"
    },
    errors: {
      saveResult: "Не удалось сохранить итог.",
      saveItems: "Не удалось сохранить набор.",
      regenerate: "Не удалось запустить пересборку."
    },
    // Пустой список; учителю видны только занятия, которые ведёт он сам.
    emptyOwn: "Ваших занятий с учеником пока нет. Занятия с другими учителями здесь не показаны.",
    empty: "Занятий с учеником пока не было.",
    pastLessons: "Прошедшие занятия ({n})",
    composeHint: "Пустое занятие: ИИ-подбор или ручной выбор номеров.",
    number: "№ {n}",
    removeAria: "Убрать № {n} из набора",
    removeTitle: "Убрать из набора",
    minutes: "{n} мин",
    aiPicking: "ИИ подбирает задания…",
    stalePlan: "План не собрался: задача, похоже, потерялась при перезапуске сервера. Нажмите «Повторить» — соберём заново.",
    retry: "Повторить",
    mainPart: "Основная часть",
    howSolved: "Как решил на занятии?",
    extraPart: "Дополнительно — если успел",
    emptySet: "Набор задач пуст — добавьте номера вручную или запустите пересборку.",
    assignFromResults: "Выдать ДЗ по итогам",
    downloadPdf: "Скачать PDF",
    openLesson: "Открыть занятие",
    hideAdd: "Скрыть добавление",
    addNumber: "Добавить номер"
  },
  // Страница «Составить занятие».
  compose: {
    title: "Составить занятие",
    description: "По умолчанию задания подбирает ИИ; кнопкой можно переключиться на ручной выбор номеров.",
    noTopics: "Темы пока не добавлены"
  },
  // Кнопки итога урока «решил / с ошибками / не решил / не успел».
  lessonResult: {
    aria: "Итог занятия",
    SOLVED: "решил",
    PARTIAL: "с ошибками",
    NOT_SOLVED: "не решил",
    SKIPPED: "не успел"
  },
  // Форма «Добавить ученика» (учитель).
  createForm: {
    firstName: "Имя",
    // Не настоящие имена: «Мария» / «Смирнова» путали с учениками из списка (QA 09.12.2026).
    firstNamePlaceholder: "Имя",
    lastName: "Фамилия",
    lastNamePlaceholder: "Фамилия",
    login: "Логин",
    password: "Пароль",
    // Форма учителя: логин и пароль подставляются сами по имени и фамилии.
    autoPlaceholder: "подставится сам",
    anotherPassword: "Другой пароль",
    // Форма разработчика (components/account-create-form.tsx): поля заполняются вручную.
    namePlaceholder: "Мария Смирнова",
    loginPlaceholder: "maria@example.com",
    passwordPlaceholder: "Минимум 8 символов",
    passwordOk: "Пароль подходит.",
    autoHint: "Достаточно имени и фамилии: логин и пароль подставятся сами, их можно поправить.",
    creating: "Создаём…",
    submit: "Добавить ученика",
    createdTitle: "Аккаунт ученика создан"
  },
  // Окно с логином и паролем после создания аккаунта.
  credentials: {
    kicker: "Аккаунт создан",
    intro: "{name} уже может входить на платформу. Пароль показывается только сейчас — восстановить его позже нельзя, можно только задать новый.",
    messageTitle: "Сообщение для передачи",
    site: "Сайт",
    login: "Логин",
    password: "Пароль",
    copyLineTitle: "Скопировать: {label}",
    copiedMessage: "Скопировано — можно вставлять в мессенджер.",
    copiedLine: "{label} скопирован — можно вставлять.",
    copied: "Скопировано",
    copy: "Скопировать",
    done: "Готово"
  },
  // Меню с предложенным паролем.
  passwordSuggest: {
    aria: "Предложенный пароль",
    title: "Предлагаем пароль",
    pickHint: "Нажмите, чтобы подставить",
    another: "Другой вариант",
    custom: "Ввести свой"
  },
  // Модалка «Сменить пароль» для ученика и учителя.
  passwordReset: {
    button: "Сменить пароль",
    kicker: "Смена пароля",
    heading: "Новый пароль для «{name}»",
    student: {
      dialogLabel: "Сменить пароль ученика",
      consequences:
        "Все активные сессии ученика будут завершены — войти можно будет только с новым паролем. Прогресс, ДЗ и история проверок не изменятся."
    },
    teacher: {
      dialogLabel: "Сменить пароль учителя",
      consequences:
        "Все активные сессии учителя будут завершены — войти можно будет только с новым паролем. Его ученики, темы и история проверок не изменятся."
    },
    newPassword: "Новый пароль",
    newPasswordPlaceholder: "От 8 символов, буквы и цифры",
    passwordOk: "Пароль подходит. Запишите его — после сохранения он больше нигде не показывается.",
    cancel: "Отмена",
    saving: "Сохраняем…",
    submit: "Сменить пароль"
  },
  // Шапка списков учеников: область (избранные / все) и поиск.
  scope: {
    tabsAria: "Какие ученики показаны",
    favorites: "Избранные",
    // «Звонки»: избранные плюс ученики занятий учителя на ближайшие 7 дней.
    favoritesWithLessons: "Избранные и занятия на неделе",
    favoritesHint:
      "Ученики со звёздочкой — ваши. Созданные вами попадают сюда сами; звёздочку можно поставить или снять у любого ученика.",
    favoritesEmptyTitle: "В избранном пока никого",
    favoritesEmptyHint:
      "Созданные вами ученики попадают сюда сами. Любого другого найдите поиском или на вкладке «Все ученики» и нажмите звёздочку рядом с ним.",
    all: "Все ученики",
    tabWithCount: "{label} · {n}",
    searchAria: "Поиск ученика по имени или логину",
    searchPlaceholder: "Имя или логин ученика",
    searchSubmit: "Найти",
    // {query} — что искали; поиск идёт по всем ученикам платформы.
    found: "По запросу «{query}» найдено: {n}.",
    reset: "Сбросить поиск",
    notFoundTitle: "Никого не нашли",
    notFoundHint: "Проверьте запрос — поиск идёт по имени и логину ученика, «е» и «ё» не различаются, раскладку можно не переключать.",
    shownOf: "Показано {shown} из {total}",
    showMore: "Показать ещё",
    refineSearch: "Уточните запрос, чтобы найти нужного ученика."
  },
  // Вкладка «Занятия» ученика: подсказки ИИ-подбору (скорость и заметка учителя).
  aiProfile: {
    speedNotSet: "Не указана",
    speedOf: "{n} из 10",
    speed: "Скорость",
    speedAria: "Скорость ученика",
    aiNote: "Заметка",
    aiNotePlaceholder: "Например: теряется в длинных выкладках"
  },
  // /teacher/accounts — вкладка разработчика «аккаунты».
  accounts: {
    kicker: "Аккаунты",
    title: "Создание аккаунтов",
    newAccount: "Новый аккаунт",
    directory: "Учителя и ученики",
    notices: {
      studentCreated: "Аккаунт ученика создан. Ему уже можно входить в систему.",
      teacherCreated: "Аккаунт учителя создан. Ему уже можно входить в систему.",
      invalid: "Укажите роль, имя, логин и пароль: минимум 8 символов, обязательно буквы и цифры.",
      exists: "Аккаунт с таким логином уже существует.",
      save: "Не удалось создать аккаунт. Проверьте подключение к PostgreSQL и повторите попытку.",
      rateLimited: "Слишком много попыток создать аккаунты за короткое время. Подождите несколько минут.",
      passwordReset: "Пароль ученика обновлён, все его сессии завершены. Передайте ученику новый пароль.",
      passwordInvalid: "Новый пароль не подходит: минимум 8 символов, обязательно буквы и цифры.",
      passwordMissing: "Такого ученика уже нет в системе.",
      passwordSave: "Не удалось сменить пароль. Повторите попытку ещё раз.",
      passwordRateLimited: "Слишком много смен пароля за короткое время. Подождите несколько минут.",
      teacherDeleted: "Учитель удалён.",
      studentDeleted: "Ученик удалён вместе со всеми его ДЗ, фото решений и историей проверок.",
      studentDeleteMissing: "Такого ученика уже нет в системе. Обновите страницу.",
      studentDelete: "Не удалось удалить ученика. Повторите попытку ещё раз.",
      teacherMissing: "Такого учителя уже нет в системе. Обновите страницу.",
      teacherDelete: "Не удалось удалить учителя. Повторите попытку ещё раз.",
      teacherPasswordReset: "Пароль учителя обновлён, все его сессии завершены. Передайте учителю новый пароль.",
      teacherPasswordInvalid: "Новый пароль не подходит: минимум 8 символов, обязательно буквы и цифры.",
      teacherPasswordMissing: "Такого учителя уже нет в системе.",
      teacherPasswordSave: "Не удалось сменить пароль учителя. Повторите попытку ещё раз.",
      teacherPasswordRateLimited: "Слишком много смен пароля за короткое время. Подождите несколько минут."
    }
  },
  // Форма создания аккаунта разработчиком.
  accountForm: {
    roleAria: "Роль нового аккаунта",
    roleStudent: "Ученик",
    roleTeacher: "Учитель",
    nameStudent: "Имя ученика",
    nameTeacher: "Имя учителя",
    loginStudent: "Логин ученика",
    loginTeacher: "Логин учителя",
    creating: "Создаём…",
    createTeacher: "Создать учителя",
    createStudent: "Создать ученика"
  },
  // Блок «Учителя и ученики»: вкладки и поиск.
  // Список «Учителя и ученики» в «Аккаунтах» разработчика — тот же поиск, что у учителя.
  directory: {
    teachers: "Учителя",
    students: "Ученики",
    searchTeachers: "Имя или логин",
    searchStudents: "Имя или логин",
    searchAria: "Поиск по имени или логину",
    panelTitle: "Какие аккаунты показаны",
    studentsScope: "Какие ученики",
    lessons: "Занятия",
    lessonsAny: "Любые",
    lessonsHas: "Ведёт занятия на неделе",
    lessonsNone: "Нет занятий на неделе",
    // {date} — ближайшее занятие учителя: «5 дек., 18:00».
    nextLesson: "занятие {date}",
    filteredEmptyHint: "Ослабьте фильтры или сбросьте их."
  },
  // Список учеников разработчика: смена учителя-владельца.
  studentsManager: {
    loginLabel: "Логин",
    delete: "Удалить",
    deleteTitle: "Удалить ученика?",
    // «Аккаунт «Кирилл Савченко», логин kirill.savchenko, будет удалён…»: логин различает тёзок.
    deleteBefore: "Аккаунт «",
    deleteLogin: "», логин ",
    deleteAfter: ", будет удалён вместе со всеми ДЗ, фото решений, проверками и отметками. Это действие нельзя отменить.",
    // Что именно произойдёт — строками, пустые не показываются.
    deleteHomeworks: "ДЗ: {n} — сотрутся",
    deletePhotos: "Фото решений: {n} — сотрутся",
    deleteUpcoming: "Предстоящие индивидуальные занятия: {n} — исчезнут из расписания",
    deleteHeld: "Прошедшие занятия: {n} — останутся, часы учителей не изменятся",
    empty: "Пока ни одного ученика не создано.",
    notFound: "Никого не нашли.",
    notFoundHint: "Проверьте запрос — поиск идёт по имени и логину ученика."
  },
  // Список учителей разработчика: удаление без передачи занятий.
  teachersManager: {
    loginLabel: "Логин",
    lessonForms: ["{n} занятие", "{n} занятия", "{n} занятий"],
    testForms: ["{n} тест", "{n} теста", "{n} тестов"],
    noResources: "Без занятий",
    delete: "Удалить",
    dialogAria: "Удалить учителя",
    kicker: "Удаление аккаунта",
    heading: "Удалить учителя «{name}»?",
    description:
      "Аккаунт и все его сессии будут удалены безвозвратно. Ученики остаются на платформе: они общие и к учителю не привязаны. Загруженные им файлы и история проверок ДЗ сохранятся.",
    // {lessons} — «12 занятий» по lessonForms.
    lessonsStay:
      "Его занятия не удаляются ({lessons}): учитель просто снимается с них, посещаемость и итоги сохранятся. Открытые занятия останутся в календаре без ведущего — их сможет взять другой учитель.",
    cascadeBefore: "Вместе с учителем удалятся его ",
    cascadeAfter: ". Это действие нельзя отменить.",
    cancel: "Отмена",
    deleting: "Удаляем…",
    confirm: "Удалить учителя",
    empty: "Пока ни одного учителя не создано.",
    notFound: "Никого не нашли.",
    notFoundHint: "Проверьте запрос — поиск идёт по имени и логину учителя."
  },
  // Ответы server actions, которые форма показывает напрямую.
  actions: {
    createStudent: {
      invalid: "Укажите имя, логин и пароль: минимум 8 символов, обязательно буквы и цифры.",
      rateLimited: "Слишком много попыток создать учеников за короткое время. Подождите несколько минут.",
      save: "Не удалось создать ученика. Проверьте подключение к PostgreSQL и повторите попытку.",
      exists: "Ученик с таким логином уже существует.",
      created: "Ученик создан. Ему уже можно входить в систему."
    },
    createAccount: {
      invalid: "Укажите роль, имя, логин и пароль: минимум 8 символов, буквы и цифры.",
      rateLimited: "Слишком много попыток создать аккаунты. Подождите несколько минут.",
      save: "Не удалось создать аккаунт. Проверьте подключение к PostgreSQL и повторите попытку.",
      exists: "Аккаунт с таким логином уже существует.",
      teacherCreated: "Аккаунт учителя создан.",
      studentCreated: "Аккаунт ученика создан."
    }
  }
};

export const studentsEn: typeof studentsRu = {
  favorites: {
    add: "Add to favourites: {name}",
    remove: "Remove from favourites: {name}",
    failed: "That didn't work — check your connection and tap again."
  },
  toolbar: {
    searchPlaceholder: "Name or login",
    panelTitle: "Which students are shown",
    show: "Show",
    activity: "Activity",
    activityActive: "Active this week",
    activityInactive: "Inactive 2+ weeks",
    homework: "Homework",
    homeworkHas: "Has homework in progress",
    homeworkNone: "No homework in progress",
    sort: "Order",
    sortName: "By name",
    sortNew: "Newest first",
    any: "Any",
    anyHomework: "Any",
    resetAll: "Clear filters",
    done: "Done",
    filtersOn: "Filters on: {n}",
    removeFilter: "Remove the “{label}” filter",
    found: "Found: {n}",
    emptyTitle: "No one matches the filters",
    emptyHint: "Loosen the filters or clear them."
  },
  row: {
    lastActive: { male: "active {when}", female: "active {when}", unknown: "active {when}" },
    neverActive: "not active yet",
    today: "today",
    yesterday: "yesterday",
    daysAgo: ["{n} day ago", "{n} days ago"],
    homeworkInWork: "homework due {date}",
    lessonToday: "lesson today at {time}",
    lessonTomorrow: "lesson tomorrow at {time}",
    lessonOn: "lesson on {date} at {time}",
    notSolved: "not solved: {n}"
  },
  list: {
    kicker: "Students",
    title: "Accounts and progress",
    addStudent: "Add a student",
    currentStudents: "Current students",
    empty: "No students added yet.",
    colStudent: "Student",
    colLogin: "Login",
    colActions: "Actions",
    loginLabel: "Login",
    viewProgress: "View progress",
    delete: "Delete",
    deleteTitle: "Delete this student?",
    notices: {
      studentCreated: "New student added. They can sign in now.",
      studentInvalid: "Enter a name, a login and a password: at least 8 characters with both letters and digits.",
      studentExists: "A student with this login already exists.",
      studentSave: "Could not create the student. Check the PostgreSQL connection and try again.",
      studentRateLimited: "Too many students created in a short time. Wait a few minutes.",
      studentDeleted: "Student deleted. The list and statistics are already up to date.",
      studentDelete: "Could not delete the student. Please try again.",
      studentDeleteMissing: "This student no longer exists.",
      passwordReset: "The student's password has been updated and all their sessions ended. Pass the new password to the student.",
      passwordInvalid: "The new password is not valid: at least 8 characters with both letters and digits.",
      passwordMissing: "This student no longer exists.",
      passwordSave: "Could not change the password. Please try again.",
      passwordRateLimited: "Too many password changes in a short time. Wait a few minutes."
    }
  },
  about: {
    emptyTitle: "Nothing to tell about this student yet",
    emptyHint: "The summary will appear on its own once the student has marked problems, lessons or homework.",
    emptyAssign: "Assign homework",
    emptyCompose: "Compose a lesson",
    today: "today",
    yesterday: "yesterday",
    daysAgoForms: ["{n} day ago", "{n} days ago"],
    portrait: {
      title: "In brief, from the AI",
      updated: "Updated {date}",
      refresh: "Refresh",
      writing: "The AI is writing the summary…",
      failed: "Could not write the summary. Try refreshing later.",
      empty: "No summary yet — press Refresh.",
      waiting: "The summary will appear once the student starts working: after the first marked problems, started homework or a lesson with results.",
      hint: "The summary is written from the facts below and refreshes on its own after new lessons and checks, at most once a day."
    },
    current: {
      title: "What they are working on",
      noTopics: "No marked problems yet.",
      progress: "{percent}% solved · correct {green}, with mistakes {yellow}, not solved {red} of {total}",
      lessons: "Recent lessons",
      noLessons: "No lessons yet.",
      lessonResult: "solved {solved}, with mistakes {partial}, not solved {notSolved}, not reached {skipped} of {total}",
      lessonUnmarked: "results not marked yet · problems: {total}",
      lessonPartlyMarked: "not marked yet {n}",
      untitledLesson: "Lesson",
      homeworks: "Recent homework",
      noHomeworks: "No homework assigned yet.",
      homeworkResult: "{solved} of {total} solved",
      homeworkDeadline: "due {date}",
      noTopicHomework: "Homework",
      state: { done: "done", partial: "in progress", untouched: "not started", overdue: "overdue" }
    },
    level: {
      title: "Level and pace",
      speed: "Speed",
      speedValue: "{n} of 10",
      speedNotSet: "not set",
      clean: "Solves correctly",
      cleanValue: "{percent}% of marked problems",
      counts: "correct {green} · with mistakes {yellow} · not solved {red}",
      noMarks: "no marks yet",
      recent: "Solved",
      recentValue: "in 7 days — {week}, in 30 days — {month}",
      weeks: "By week",
      weeksAria: "Solved by week, oldest to current",
      lesson: "In a lesson",
      lessonValueForms: ["{n} problem on average, {solved} of them solved", "{n} problems on average, {solved} of them solved"],
      noLessons: "no lessons with results yet",
      levels: "Levels",
      topicLevel: "{topic} — solved up to level {level}",
      noLevels: "levels appear after the first solved problems"
    },
    weak: {
      title: "Mistakes and weak spots",
      errors: "Homework mistakes in 30 days",
      noErrors: "No homework mistakes in 30 days.",
      kinds: {
        METHOD: "picks the wrong method",
        FORMULA: "applies a formula incorrectly",
        DOMAIN: "forgets the domain of the expression",
        LOST_ROOT: "loses a root or keeps an extra one",
        ALGEBRA: "slips in algebraic transformations",
        BRACKETS: "slips when expanding brackets",
        SIGN: "mixes up or drops a sign",
        ARITHMETIC: "slips in calculations",
        TRANSCRIPTION: "slips when copying",
        INCOMPLETE: "does not carry the solution through to the answer"
      },
      errorTopics: "Most mistakes in topics",
      redTopics: "Not solved",
      topicCount: "{topic} — {n}",
      noRed: "No unsolved problems.",
      lessonNotSolved: "Problems not solved in recent lessons: {n}",
    },
    discipline: {
      title: "Discipline",
      attendance: "Attendance in 2 months",
      attendanceValue: "present {present} · late {late} · absent {absent} · excused {excused}",
      noAttendance: "no attendance marks",
      homework: "Homework in the last 2 months",
      homeworkValue: "done {done} · partly {partial} · not started {untouched}",
      homeworkOverdue: "unfinished and overdue: {n}",
      noHomework: "no homework assigned",
      activity: "Activity",
      activeDays: "worked on {n} of the last 30 days",
      lastActivity: "last mark — {when}",
      noActivity: "no marks yet"
    },
    notes: {
      title: "Note and speed",
      hint: "Filled in by teachers. The note is read by other teachers and by the AI when picking problems; the student does not see it."
    }
  },
  detail: {
    backToAll: "← All students",
    report: "Report",
    reportAria: "Download the student report (PDF)",
    report7d: "Last 7 days",
    report30d: "Last 30 days",
    reportYear: "School year",
    moreActions: "More actions",
    deleteStudent: "Delete student",
    tabsAria: "Student sections",
    tabAbout: "About",
    tabAboutShort: "About",
    tabReview: "Homework review",
    tabReviewWithCount: "Homework review · {n}",
    tabAssign: "Assign homework",
    tabLessons: "Lessons",
    tabReviewShort: "Review",
    tabReviewShortWithCount: "Review · {n}",
    tabAssignShort: "Assign"
  },
  review: {
    title: "Homework review",
    dbOutdated: "The homework section will appear once the database is updated to the latest version.",
    emptyTitle: "No homework assigned yet",
    emptyHint: "Assign the first homework in the “Assign homework” tab.",
    verdict: {
      CORRECT: { chip: "AI: correct", short: "correct" },
      INCORRECT: { chip: "AI: incorrect", short: "incorrect" },
      UNCERTAIN: { chip: "AI: under review", short: "under review" }
    },
    runForms: ["{n} run", "{n} runs"],
    aiEdit: {
      open: "Edit with AI",
      instructionLabel: "What to change in the homework",
      instructionPlaceholder: "For example: remove 283005, add two problems on percentages",
      instructionRequired: "Write what to change in the homework.",
      submit: "Change the homework",
      submitting: "Sending…",
      cancel: "Cancel",
      note: "The change is applied straight away and the student is notified. Problems the student has already solved or submitted for a check stay.",
      requestFailed: "Could not send the request.",
      pending: "The AI is changing the set on the request “{instruction}”…",
      done: "The AI changed the homework: {added} added, {removed} removed.",
      failedPrefix: "The AI did not change the homework."
    },
    errors: {
      saveStatus: "Could not save the status.",
      cancel: "Could not cancel the homework."
    },
    injectionTitle: "The photo contains an instruction aimed at the AI",
    injectionUnreliable: "The verdicts of this check may be unreliable.",
    completed: "Completed",
    overdue: "Overdue",
    issuedAt: "Assigned {date}",
    deadlineUntil: "due {date}",
    downloadTasks: "Problems · PDF",
    downloadAnswers: "Answers · PDF",
    cancelLabel: "Cancel homework",
    cancelTitle: "Cancel this homework?",
    cancelLine1: "The homework will be deleted and the deadlines removed from its problems.",
    cancelFilesBefore: "Along with it, ",
    cancelFilesStrong: "the files sent by the student will be permanently deleted",
    cancelFilesPhotos: " solution photos — {n}",
    cancelFilesChecks: " AI check results — {n}",
    cancelFilesAfter: ". There will be no way to download them later.",
    cancelLine3: "Problem statuses already set will be kept. This cannot be undone.",
    cancelConfirm: "Yes, cancel",
    cancelPending: "Cancelling…",
    statusSolved: "Solved",
    statusRed: "Red",
    statusUnmarked: "Unmarked",
    statusAria: "Problem statuses",
    deadlineLabel: "Due",
    deadlineToday: "today",
    deadlineTomorrow: "tomorrow",
    deadlineInForms: ["in {n} day", "in {n} days"],
    deadlineOverdueToday: "overdue",
    deadlineOverdueForms: ["{n} day overdue", "{n} days overdue"],
    issuedOn: "assigned {date}",
    issuedBy: {
      female: "assigned by {name} on {date}",
      male: "assigned by {name} on {date}",
      unknown: "assigned by {name} on {date}",
      self: "assigned by you on {date}"
    },
    cancelOnlyIssuer: "Only the teacher who assigned it can cancel",
    pdfTasks: "Problems (PDF)",
    pdfAnswers: "Answers (PDF)",
    moreActions: "More homework actions",
    lastAutoCheck: "Last AI check — {date}",
    noPhotos: "The student has not attached any solution photos to this homework yet.",
    numbers: "Problems",
    number: "No. {n}",
    recognized: "Recognised: {answer}",
    diagnosticsSummary: "Internal diagnostics · visible only to you",
    copySuspected: "Copying suspected",
    injectionNote: "Instruction found in the photo",
    historyTitle: "Check history",
    current: "Current",
    failed: "Failed",
    running: "Running",
    countCorrect: "Correct {n}",
    countIncorrect: "Incorrect {n}",
    countUncertain: "Under review {n}",
    showVerdicts: "Show verdicts by problem",
    attemptPhotos: "Photos from this attempt",
    showDiagnostics: "Show internal diagnostics",
    hideDiagnostics: "Hide diagnostics during the lesson",
    completedHomeworks: "Completed homework ({n})"
  },
  assign: {
    title: "Assign homework",
    dbOutdated: "Homework assignment will appear here once the database is updated to the latest version.",
    noTopics: "No topics added yet",
    selectNumbersAndDeadline: "Select problems and set a deadline.",
    assignFailed: "Could not assign the homework.",
    assigned: "Homework assigned. You can see it in the “Homework review” tab.",
    assignedShort: "Homework assigned.",
    openAssigned: "Open homework",
    topic: "Topic",
    topicOption: "{title} · {count}",
    topicOptionSelected: "{label} · {n} selected",
    numberForms: ["{n} problem", "{n} problems"],
    selected: "Selected: {n}",
    selectedAcrossTopics: "Selected: {n} · topics: {topics}",
    titlePlaceholder: "Title (optional)",
    deadlinePlaceholder: "Deadline",
    assigning: "Assigning…",
    assign: "Assign homework",
    pickWithAi: "Pick with AI",
    clearSelection: "Clear selection",
    steps: "1. Click the problems below to select them — several topics are fine, the selection is kept · 2. Set a deadline · 3. Press “Assign homework”.",
    alreadyAssigned: "Already in homework due {date}"
  },
  lessons: {
    title: "Lessons and results",
    description:
      "The student's past and upcoming lessons. Mark results with the traffic light, edit the problem sets and regenerate the selection.",
    status: {
      PLANNED: "Planned",
      ACTIVE: "In progress",
      FINISHED: "Finished"
    },
    errors: {
      saveResult: "Could not save the result.",
      saveItems: "Could not save the problem set.",
      regenerate: "Could not start regeneration."
    },
    emptyOwn: "You have no lessons with this student yet. Lessons with other teachers are not shown here.",
    empty: "No lessons with this student yet.",
    pastLessons: "Past lessons ({n})",
    composeHint: "Empty lesson: AI selection or manual problem choice.",
    number: "No. {n}",
    removeAria: "Remove No. {n} from the set",
    removeTitle: "Remove from the set",
    minutes: "{n} min",
    aiPicking: "AI is picking problems…",
    stalePlan: "The plan was not built: the job seems to have been lost on a server restart. Press “Retry” to build it again.",
    retry: "Retry",
    mainPart: "Main part",
    howSolved: "How did it go in the lesson?",
    extraPart: "Extra — if there is time",
    emptySet: "The problem set is empty — add problems manually or regenerate it.",
    assignFromResults: "Assign homework from results",
    downloadPdf: "Download PDF",
    openLesson: "Open lesson",
    hideAdd: "Hide adding",
    addNumber: "Add a problem"
  },
  compose: {
    title: "Compose a lesson",
    description: "By default the AI picks the problems; use the button to switch to manual selection.",
    noTopics: "No topics added yet"
  },
  lessonResult: {
    aria: "Lesson result",
    SOLVED: "solved",
    PARTIAL: "with mistakes",
    NOT_SOLVED: "not solved",
    SKIPPED: "not reached"
  },
  createForm: {
    firstName: "First name",
    firstNamePlaceholder: "First name",
    lastName: "Last name",
    lastNamePlaceholder: "Last name",
    login: "Login",
    password: "Password",
    autoPlaceholder: "filled in automatically",
    anotherPassword: "Another password",
    namePlaceholder: "Maria Smirnova",
    loginPlaceholder: "maria@example.com",
    passwordPlaceholder: "At least 8 characters",
    passwordOk: "Password looks good.",
    autoHint: "A first and last name are enough: the login and password are filled in automatically, and you can change them.",
    creating: "Creating…",
    submit: "Add student",
    createdTitle: "Student account created"
  },
  credentials: {
    kicker: "Account created",
    intro: "{name} can sign in now. The password is shown only once — it cannot be recovered later, only replaced with a new one.",
    messageTitle: "Message to pass on",
    site: "Site",
    login: "Login",
    password: "Password",
    copyLineTitle: "Copy: {label}",
    copiedMessage: "Copied — paste it into a messenger.",
    copiedLine: "{label} copied — ready to paste.",
    copied: "Copied",
    copy: "Copy",
    done: "Done"
  },
  passwordSuggest: {
    aria: "Suggested password",
    title: "Suggested password",
    pickHint: "Click to use it",
    another: "Another one",
    custom: "Type my own"
  },
  passwordReset: {
    button: "Reset password",
    kicker: "Password reset",
    heading: "New password for “{name}”",
    student: {
      dialogLabel: "Reset the student's password",
      consequences:
        "All of the student's active sessions will end — they will only be able to sign in with the new password. Progress, homework and check history stay unchanged."
    },
    teacher: {
      dialogLabel: "Reset the teacher's password",
      consequences:
        "All of the teacher's active sessions will end — they will only be able to sign in with the new password. Their students, topics and check history stay unchanged."
    },
    newPassword: "New password",
    newPasswordPlaceholder: "8+ characters, letters and digits",
    passwordOk: "Password looks good. Write it down — it will not be shown anywhere after saving.",
    cancel: "Cancel",
    saving: "Saving…",
    submit: "Reset password"
  },
  scope: {
    tabsAria: "Which students are shown",
    favorites: "Favourites",
    favoritesWithLessons: "Favourites and this week’s lessons",
    favoritesHint:
      "Starred students are yours. Students you create land here automatically; you can star or unstar any student.",
    favoritesEmptyTitle: "No favourites yet",
    favoritesEmptyHint:
      "Students you create land here automatically. Find anyone else with the search or in the “All students” tab and tap the star next to them.",
    all: "All students",
    tabWithCount: "{label} · {n}",
    searchAria: "Search for a student by name or login",
    searchPlaceholder: "Student's name or login",
    searchSubmit: "Search",
    found: "Found for “{query}”: {n}.",
    reset: "Clear search",
    notFoundTitle: "No one found",
    notFoundHint: "Check your query — search covers the student's name and login, and works in either keyboard layout.",
    shownOf: "Showing {shown} of {total}",
    showMore: "Show more",
    refineSearch: "Refine the query to find the student you need."
  },
  aiProfile: {
    speedNotSet: "Not set",
    speedOf: "{n} of 10",
    speed: "Speed",
    speedAria: "Student speed",
    aiNote: "Note",
    aiNotePlaceholder: "For example: gets lost in long derivations"
  },
  accounts: {
    kicker: "Accounts",
    title: "Create accounts",
    newAccount: "New account",
    directory: "Teachers and students",
    notices: {
      studentCreated: "Student account created. They can sign in now.",
      teacherCreated: "Teacher account created. They can sign in now.",
      invalid: "Enter a role, a name, a login and a password: at least 8 characters with both letters and digits.",
      exists: "An account with this login already exists.",
      save: "Could not create the account. Check the PostgreSQL connection and try again.",
      rateLimited: "Too many accounts created in a short time. Wait a few minutes.",
      passwordReset: "The student's password has been updated and all their sessions ended. Pass the new password to the student.",
      passwordInvalid: "The new password is not valid: at least 8 characters with both letters and digits.",
      passwordMissing: "This student no longer exists.",
      passwordSave: "Could not change the password. Please try again.",
      passwordRateLimited: "Too many password changes in a short time. Wait a few minutes.",
      teacherDeleted: "Teacher deleted.",
      studentDeleted: "Student deleted along with all of their homework, solution photos and check history.",
      studentDeleteMissing: "This student no longer exists. Refresh the page.",
      studentDelete: "Could not delete the student. Please try again.",
      teacherMissing: "This teacher no longer exists. Refresh the page.",
      teacherDelete: "Could not delete the teacher. Please try again.",
      teacherPasswordReset: "The teacher's password has been updated and all their sessions ended. Pass the new password to the teacher.",
      teacherPasswordInvalid: "The new password is not valid: at least 8 characters with both letters and digits.",
      teacherPasswordMissing: "This teacher no longer exists.",
      teacherPasswordSave: "Could not change the teacher's password. Please try again.",
      teacherPasswordRateLimited: "Too many password changes in a short time. Wait a few minutes."
    }
  },
  accountForm: {
    roleAria: "Role of the new account",
    roleStudent: "Student",
    roleTeacher: "Teacher",
    nameStudent: "Student's name",
    nameTeacher: "Teacher's name",
    loginStudent: "Student's login",
    loginTeacher: "Teacher's login",
    creating: "Creating…",
    createTeacher: "Create teacher",
    createStudent: "Create student"
  },
  directory: {
    teachers: "Teachers",
    students: "Students",
    searchTeachers: "Name or login",
    searchStudents: "Name or login",
    searchAria: "Search by name or login",
    panelTitle: "Which accounts are shown",
    studentsScope: "Which students",
    lessons: "Lessons",
    lessonsAny: "Any",
    lessonsHas: "Teaching this week",
    lessonsNone: "No lessons this week",
    nextLesson: "lesson {date}",
    filteredEmptyHint: "Loosen the filters or reset them."
  },
  studentsManager: {
    loginLabel: "Login",
    delete: "Delete",
    deleteTitle: "Delete the student?",
    deleteBefore: "The account “",
    deleteLogin: "”, login ",
    deleteAfter: ", will be deleted along with all homework, solution photos, checks and marks. This cannot be undone.",
    deleteHomeworks: "Homework: {n} — will be erased",
    deletePhotos: "Solution photos: {n} — will be erased",
    deleteUpcoming: "Upcoming one-to-one lessons: {n} — will leave the schedule",
    deleteHeld: "Past lessons: {n} — will stay, teachers’ hours will not change",
    empty: "No students created yet.",
    notFound: "No one found.",
    notFoundHint: "Check the query — the search covers the student's name and login."
  },
  teachersManager: {
    loginLabel: "Login",
    lessonForms: ["{n} lesson", "{n} lessons"],
    testForms: ["{n} test", "{n} tests"],
    noResources: "No lessons",
    delete: "Delete",
    dialogAria: "Delete teacher",
    kicker: "Account deletion",
    heading: "Delete teacher “{name}”?",
    description:
      "The account and all its sessions will be deleted permanently. Students stay on the platform: they are shared and not tied to a teacher. Files the teacher uploaded and the homework check history will be kept.",
    lessonsStay:
      "Their lessons are not deleted ({lessons}): the teacher is simply removed from them, attendance and results are kept. Open lessons stay in the calendar without a teacher — another teacher can take them.",
    cascadeBefore: "Deleting the teacher also deletes their ",
    cascadeAfter: ". This cannot be undone.",
    cancel: "Cancel",
    deleting: "Deleting…",
    confirm: "Delete teacher",
    empty: "No teachers created yet.",
    notFound: "No one found.",
    notFoundHint: "Check the query — the search covers the teacher's name and login."
  },
  actions: {
    createStudent: {
      invalid: "Enter a name, a login and a password: at least 8 characters with both letters and digits.",
      rateLimited: "Too many students created in a short time. Wait a few minutes.",
      save: "Could not create the student. Check the PostgreSQL connection and try again.",
      exists: "A student with this login already exists.",
      created: "Student created. They can sign in now."
    },
    createAccount: {
      invalid: "Enter a role, a name, a login and a password: at least 8 characters, letters and digits.",
      rateLimited: "Too many accounts created. Wait a few minutes.",
      save: "Could not create the account. Check the PostgreSQL connection and try again.",
      exists: "An account with this login already exists.",
      teacherCreated: "Teacher account created.",
      studentCreated: "Student account created."
    }
  }
};
